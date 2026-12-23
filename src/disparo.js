// Disparo do indexador de rostos pelo Worker (#349). O cron do GitHub Actions
// não cumpre os 10 min (na prática ~3 execuções por dia); o Worker, que já
// acorda a cada 5 min, chama o workflow `rosto.yml` quando há foto por indexar,
// e o botão "Indexar agora" do painel faz o mesmo para um projeto.
//
// Precisa do segredo GH_ACTIONS_TOKEN (token fino do GitHub, só este
// repositório, "Actions: Read and write"). Sem ele nada quebra: o cron só não
// dispara e o painel diz "token do indexador não configurado". O token vai só
// no cabeçalho Authorization e NUNCA em log, resposta ou erro.
import { leEstadoDoIndexador } from './busca.js';
import { ROSTO_FOTOS_POR_DIA } from './config.js';

const REPO = 'lucafchala/fotos';
const FLUXO = 'rosto.yml';
const API = `https://api.github.com/repos/${REPO}/actions/workflows/${FLUXO}`;
/** Um disparo por projeto a cada 2 min (o botão); um do cron a cada 10 min. */
export const DISPARO_PROJETO_S = 120;
export const DISPARO_CRON_S = 600;
/**
 * Projeto que o indexador nunca contou (fora de ROSTO_SLUGS, álbum vazio ou
 * ilegível): o cron tenta de novo só depois deste prazo, e não a cada 10 min.
 */
export const DISPARO_SEM_CONTA_S = 6 * 3600;

/** O segredo existe e tem cara de token? @param {Partial<import('./utils.js').Env>} env */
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
 * @param {Partial<import('./utils.js').Env>} env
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

/**
 * A conta de cada projeto com busca ligada: `null` quando o indexador nunca
 * contou. Só lê o estado guardado (KV/D1); nada de AWS.
 * @param {import('./utils.js').Env} env
 * @param {any[]} eventos
 * @param {(e: any) => boolean} [filtro]
 */
export async function progressoDosProjetos(env, eventos, filtro = e => e.buscaRosto === true) {
  /** @type {Record<string, { total: number, pendentes: number, em: string, noDia: number, dia: string, maxDia?: number } | null>} */
  const out = {};
  for (const e of eventos) {
    if (!e || !e.slug || !filtro(e)) continue;
    const s = await leEstadoDoIndexador(env, e.slug);
    // Conta só das leituras não diz nada sobre os rostos de quem ligou a busca depois.
    out[e.slug] = s.progresso && !(s.progresso.semRosto && e.buscaRosto === true) ? { ...s.progresso, noDia: s.noDia, dia: s.dia } : null;
  }
  return out;
}

/**
 * O cron: dispara só se algum projeto com busca pelo rosto ou nas fotos tem
 * foto pendente (ou nunca foi contado) e o teto do dia não esgotou.
 * @param {import('./utils.js').Env} env
 * @param {any[]} eventos
 * @param {number} [agora]
 */
export async function disparoDoCron(env, eventos, agora = Date.now()) {
  const ligados = (Array.isArray(eventos) ? eventos : []).filter(e => e && (e.buscaRosto === true || e.buscaTexto === true));
  if (!ligados.length) return { disparou: false, motivo: 'nada-ligado' };
  const hoje = new Date(agora).toISOString().slice(0, 10);
  const mapa = await progressoDosProjetos(env, ligados, () => true);
  const comFoto = Object.values(mapa).some(p => !!p && p.pendentes > 0 && !(p.dia === hoje && p.noDia >= (p.maxDia || ROSTO_FOTOS_POR_DIA)));
  /** @type {string[]} */
  const semConta = [];
  for (const [slug, p] of Object.entries(mapa)) if (!p && !await env.FOTOS.get(`rosto:disparo:sem-conta:${slug}`)) semConta.push(slug);
  if (!comFoto && !semConta.length) return { disparou: false, motivo: 'sem-pendencia' };
  if (!tokenDeDisparo(env)) {
    console.warn('rosto: há fotos por indexar, mas o token do indexador (GH_ACTIONS_TOKEN) não está configurado');
    return { disparou: false, motivo: 'sem-token' };
  }
  if (await env.FOTOS.get('rosto:disparo:cron')) return { disparou: false, motivo: 'recente' };
  const r = await disparaIndexador(env);
  if (r.motivo === 'pedido' || r.motivo === 'rodando') await env.FOTOS.put('rosto:disparo:cron', '1', { expirationTtl: DISPARO_CRON_S });
  // Só o que este pedido cobre: com um já rodando, o projeto novo pode ter ficado de fora.
  if (r.motivo === 'pedido') for (const slug of semConta) await env.FOTOS.put(`rosto:disparo:sem-conta:${slug}`, '1', { expirationTtl: DISPARO_SEM_CONTA_S });
  return { disparou: r.ok, motivo: r.motivo };
}
