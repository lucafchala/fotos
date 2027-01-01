// Quando o indexador de rostos roda (docs/ROSTO.md). Ele mora no GitHub Actions
// (`rosto.yml`) e dá uma volta por chamada. Quem chama é o Worker: a cada passada
// do cron, `pendenciaDoAlbum` compara o álbum de agora com o da última volta, e só
// pede outra se algo mudou. O botão "Indexar agora" do painel pede a de um projeto.
//
// Antes o workflow rodava em laço, 24 h por dia, para perceber foto nova: em 30
// dias foram 5.551 voltas, 161 com foto. Quem percebe agora é a lista guardada no
// D1, que o site já mantém (src/rele-albuns.js a renova quando ninguém visita).
//
// Precisa do segredo GH_ACTIONS_TOKEN (token fino do GitHub, só este
// repositório, "Actions: Read and write"). Sem ele sobra o agendamento de hora em
// hora do próprio workflow. O token vai só no cabeçalho Authorization e NUNCA em
// log, resposta ou erro.
import { leResumoDoIndexador, leVistoDoIndexador, normalizaBuscaLeituras } from './busca.js';
import { ROSTO_FOTOS_POR_DIA } from './config.js';
import { normalizaOcultas } from './drive.js';
import { noteDegraded } from './degradacao.js';
import { sha256Hex } from './cripto.js';

const REPO = 'lucafchala/fotos';
const FLUXO = 'rosto.yml';
const API = `https://api.github.com/repos/${REPO}/actions/workflows/${FLUXO}`;
/** Um disparo por projeto a cada 2 min (o botão); um do cron a cada 10 min. */
export const DISPARO_PROJETO_S = 120;
export const DISPARO_CRON_S = 600;
/**
 * Pedido que não adiantou (a volta falhou, ou o projeto está fora de
 * ROSTO_SLUGS): quanto esperar antes de repetir o mesmo, da 1ª vez em diante.
 * Qualquer avanço (menos fotos pendentes, álbum diferente) zera a conta.
 */
export const DISPARO_ESPERAS_S = [DISPARO_CRON_S, 1800, 6 * 3600];
/** Uma volta completa por dia mesmo sem mudança: é ela que vence os 30 dias da foto que sumiu. */
export const DISPARO_DIARIO_S = 24 * 3600;

/** O segredo existe e tem cara de token? @param {Partial<import('./tipos.js').Env>} env */
export function tokenDeDisparo(env) {
  const t = String(env.GH_ACTIONS_TOKEN || '').trim();
  return t.length >= 20 ? t : '';
}

/** @param {string} token */
const cabecalhos = token => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'fotos-worker',
});

/**
 * Já tem execução do indexador rodando ou na fila? Falha da consulta conta como
 * "não": melhor um disparo a mais (a fila do workflow guarda uma só) do que
 * nenhum.
 * @param {string} token
 */
export async function indexadorRodando(token) {
  try {
    const rs = await Promise.all(['in_progress', 'queued'].map(s =>
      fetch(`${API}/runs?status=${s}&per_page=1`, { headers: cabecalhos(token) })));
    for (const r of rs) {
      if (!r.ok) continue;
      const j = /** @type {any} */ (await r.json());
      if (j && j.total_count > 0) return true;
    }
  } catch { /* sem resposta: segue como se não houvesse */ }
  return false;
}

/**
 * Pede uma execução do workflow. `slug` restringe a rodada a um projeto.
 * Nunca lança e nunca devolve o token.
 * @param {Partial<import('./tipos.js').Env>} env
 * @param {{ slug?: string }} [opcoes]
 * @returns {Promise<{ ok: boolean, motivo: 'pedido'|'sem-token'|'rodando'|'erro' }>}
 */
export async function disparaIndexador(env, opcoes = {}) {
  const token = tokenDeDisparo(env);
  if (!token) return { ok: false, motivo: 'sem-token' };
  if (await indexadorRodando(token)) return { ok: false, motivo: 'rodando' };
  try {
    const inputs = opcoes.slug ? { slug: opcoes.slug } : undefined;
    const r = await fetch(`${API}/dispatches`, {
      method: 'POST',
      headers: { ...cabecalhos(token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: 'main', ...(inputs ? { inputs } : {}) }),
    });
    if (r.status === 204) return { ok: true, motivo: 'pedido' };
    console.error(`rosto: o GitHub recusou o disparo (HTTP ${r.status})`);
  } catch {
    console.error('rosto: o disparo do indexador não chegou ao GitHub');
  }
  return { ok: false, motivo: 'erro' };
}

/** @param {any} e */
const buscaLigada = e => !!e && !!e.slug && (e.buscaRosto === true || e.buscaTexto === true);

/**
 * A conta de um projeto, ou `null` quando o indexador nunca contou. Conta só das
 * leituras não diz nada sobre os rostos de quem ligou a busca pelo rosto depois.
 * @param {import('./tipos.js').Env} env
 * @param {any} e
 */
async function contaDoProjeto(env, e) {
  const { progresso, dia, noDia } = await leResumoDoIndexador(env, e.slug);
  return progresso && !(progresso.semRosto && e.buscaRosto === true) ? { ...progresso, noDia, dia } : null;
}

/**
 * A conta de cada projeto com a busca pelo rosto ligada. Só lê o que está
 * guardado (KV/D1); nada de AWS.
 * @param {import('./tipos.js').Env} env
 * @param {any[]} eventos
 */
export async function progressoDosProjetos(env, eventos) {
  /** @type {Record<string, { total: number, pendentes: number, em: string, noDia: number, dia: string, maxDia?: number } | null>} */
  const out = {};
  for (const e of eventos) if (e && e.slug && e.buscaRosto === true) out[e.slug] = await contaDoProjeto(env, e);
  return out;
}

/**
 * Tudo que muda o trabalho do indexador num projeto, em 16 letras: o hash da lista
 * de cada pasta (D1), as fotos ocultas e as buscas ligadas. '' = não deu para saber.
 * @param {import('./tipos.js').Env} env
 * @param {any} e
 */
export async function assinaturaDoAlbum(env, e) {
  if (!env.CONSENT_DB) return '';
  try {
    const r = await env.CONSENT_DB.prepare('SELECT chave, hash FROM galeria_snapshot WHERE slug = ? ORDER BY chave').bind(e.slug).all();
    const pastas = (r.results || []).map(l => `${l.chave}=${l.hash}`);
    const painel = [normalizaOcultas(e.fotosOcultas).sort(), e.buscaRosto === true, e.buscaTexto === true, normalizaBuscaLeituras(e.buscaLeituras) || null];
    return (await sha256Hex(JSON.stringify([pastas, painel]))).slice(0, 16);
  } catch (err) {
    console.error('rosto: a assinatura do álbum não saiu', err);
    return '';
  }
}

/**
 * O indexador tem o que fazer neste projeto? `porque`:
 *   'sem-conta' nunca leu o álbum inteiro;
 *   'pendente'  sobrou foto da última volta, e o teto do dia deixa;
 *   'mudou'     o álbum não é mais o da última volta;
 *   'diaria'    a última volta completa faz mais de um dia;
 *   ''          nada.
 * @param {import('./tipos.js').Env} env
 * @param {any} e
 * @param {number} [agora]
 * @returns {Promise<{ porque: 'sem-conta'|'pendente'|'mudou'|'diaria'|'', assinatura: string, pendentes: number }>}
 */
export async function pendenciaDoAlbum(env, e, agora = Date.now()) {
  const [conta, visto, assinatura] = await Promise.all([contaDoProjeto(env, e), leVistoDoIndexador(env, e.slug), assinaturaDoAlbum(env, e)]);
  const pendentes = conta ? conta.pendentes : -1;
  const noTeto = !!conta && conta.dia === new Date(agora).toISOString().slice(0, 10) && conta.noDia >= (conta.maxDia || ROSTO_FOTOS_POR_DIA);
  const porque = !conta || !visto ? 'sem-conta'
    : pendentes > 0 && !noTeto ? 'pendente'
      : assinatura && assinatura !== visto.visto ? 'mudou'
        : agora - Date.parse(visto.em) >= DISPARO_DIARIO_S * 1000 ? 'diaria' : '';
  return { porque, assinatura, pendentes };
}

/** @param {string} slug */
const chaveDoPedido = slug => `rosto:pedido:${slug}`;

/**
 * O cron: pede uma volta do indexador se algum projeto com busca precisa dela.
 * @param {import('./tipos.js').Env} env
 * @param {any[]} eventos
 * @param {number} [agora]
 */
export async function disparoDoCron(env, eventos, agora = Date.now()) {
  const ligados = (Array.isArray(eventos) ? eventos : []).filter(buscaLigada);
  if (!ligados.length) return { disparou: false, motivo: 'nada-ligado' };
  if (await env.FOTOS.get('rosto:disparo:cron')) return { disparou: false, motivo: 'recente' };
  /** @type {{ slug: string, s: string, n: number }[]} */
  const pedir = [];
  let esperando = false;
  for (const e of ligados) {
    const { porque, assinatura, pendentes } = await pendenciaDoAlbum(env, e, agora);
    if (!porque) continue;
    const s = `${assinatura}:${pendentes}`;
    /** @type {{ s: string, n: number, em: number } | null} */
    let antes = null;
    try { antes = JSON.parse((await env.FOTOS.get(chaveDoPedido(e.slug))) || 'null'); } catch { /* ilegível: como se não houvesse */ }
    const n = antes && antes.s === s ? antes.n : 0;
    if (antes && n && agora - antes.em < DISPARO_ESPERAS_S[Math.min(n, DISPARO_ESPERAS_S.length) - 1] * 1000) { esperando = true; continue; }
    pedir.push({ slug: e.slug, s, n: n + 1 });
  }
  if (!pedir.length) return { disparou: false, motivo: esperando ? 'recente' : 'sem-pendencia' };
  if (!tokenDeDisparo(env)) {
    console.warn('rosto: há o que indexar, mas o token do indexador (GH_ACTIONS_TOKEN) não está configurado');
    return { disparou: false, motivo: 'sem-token' };
  }
  const r = await disparaIndexador(env);
  await env.FOTOS.put('rosto:disparo:cron', '1', { expirationTtl: DISPARO_CRON_S });
  // Com uma volta já em curso o projeto pode ter ficado de fora dela: não conta como pedido.
  if (r.motivo === 'rodando') return { disparou: false, motivo: 'rodando' };
  for (const { slug, s, n } of pedir) await env.FOTOS.put(chaveDoPedido(slug), JSON.stringify({ s, n, em: agora }), { expirationTtl: 2 * 86400 });
  if (!r.ok) noteDegraded('indexador de rostos: o GitHub não aceitou o pedido', 'confira o segredo GH_ACTIONS_TOKEN do Worker (o token vence); até lá o indexador só roda no agendamento do workflow');
  return { disparou: r.ok, motivo: r.motivo };
}
