// Gravar sem apagar o que o outro gravou (6.19.10, #494).
//
// A lista de projetos e a prestação de contas são, cada uma, um texto só no KV:
// mudar qualquer coisa é ler tudo, mexer e gravar tudo. O KV não protege isso:
// não compara antes de gravar, e cada local da Cloudflare guarda uma cópia por
// até 30 s. Duas mudanças quase juntas (duas pessoas, ou o celular e o
// computador) e a segunda levava a primeira embora, com "salvo" nas duas telas.
// Uma foto ocultada por um pedido de remoção podia voltar ao ar assim.
//
// Quem resolve é um Durable Object por chave (RateLimiter, `versao:<chave>`),
// que atende um de cada vez. Ele sabe o número da última versão gravada e guarda
// uma cópia dela:
//   1. ler: KV e objeto ao mesmo tempo; vale o mais novo dos dois;
//   2. gravar: pede a vez dizendo de que versão partiu. Partiu de uma velha, ou
//      há alguém gravando agora: MudouNoMeio, e nada foi gravado;
//   3. com a vez na mão, grava no KV (o número vai no metadata) e confirma.
//
// O KV segue sendo o dado de verdade e o que o site público lê; o objeto só
// confere. Sem ele (fora do ar, ou sem o binding), grava-se como antes, com
// registro na saúde do site: parar o painel por causa da conferência seria pior.

import { COPIA_VERSAO_MAX, KV_MESMA_CHAVE_MS, VEZ_DE_GRAVAR_MS, VEZ_SUMIDA_MS, INSISTE_MS } from './config.js';

/** @typedef {{ FOTOS: any, RATELIMIT?: any }} EnvDoKv */
/**
 * De onde partiu quem vai gravar. `rev`: o número que o texto tinha (null: gravado
 * sem número, antes da 6.19.10 ou à mão no painel da Cloudflare). `visto`: em que
 * número o objeto estava na mesma hora (null: não deu para perguntar).
 * @typedef {{ rev: number | null, visto: number | null }} Versao
 */
/** @typedef {(rotulo: string, detalhe?: string, erro?: unknown) => void} Nota registro na saúde do site (noteDegraded) */

const dorme = (/** @type {number} */ ms) => new Promise(ok => setTimeout(ok, ms));

/** Outra gravação passou na frente (ou está passando). Nada foi gravado: é só refazer. */
export class MudouNoMeio extends Error {
  /** @param {string} motivo 'velha' (partiu de uma versão antiga) ou 'ocupada' (alguém está gravando) */
  constructor(motivo) {
    super('Nada foi salvo: outra mudança estava sendo gravada ao mesmo tempo. Espere um minuto e tente de novo.');
    this.name = 'MudouNoMeio';
    this.motivo = motivo;
  }
}

/** @param {EnvDoKv} env @param {string} chave */
const objeto = (env, chave) => (env.RATELIMIT ? env.RATELIMIT.get(env.RATELIMIT.idFromName(`versao:${chave}`)) : null);

/**
 * O texto de uma chave, o mais novo entre o KV e a cópia do objeto, e a versão
 * dele. Texto sem número no KV vale como está: a gravação seguinte põe o número.
 * @param {EnvDoKv} env @param {string} chave
 * @param {{ cacheTtl?: number, nota: Nota }} o
 * @returns {Promise<{ texto: string | null, versao: Versao }>}
 */
export async function leVersionado(env, chave, { cacheTtl, nota }) {
  const daCopia = async () => {
    try { return await objeto(env, chave)?.leVersao() ?? null; } catch (e) { nota('conferência de versão: leitura falhou', chave, e); return null; }
  };
  const [{ texto, rev }, copia] = await Promise.all([leDoKv(env, chave, cacheTtl), daCopia()]);
  const visto = copia ? copia.rev : null;
  if (copia && copia.texto && rev !== null && rev < copia.rev) return { texto: copia.texto, versao: { rev: copia.rev, visto } };
  return { texto, versao: { rev, visto } };
}

/** @param {EnvDoKv} env @param {string} chave @param {number} [cacheTtl] */
async function leDoKv(env, chave, cacheTtl) {
  const o = cacheTtl ? { cacheTtl } : undefined;
  if (typeof env.FOTOS.getWithMetadata !== 'function') return { texto: await env.FOTOS.get(chave, o), rev: null };
  const { value, metadata } = await env.FOTOS.getWithMetadata(chave, o);
  const rev = /** @type {any} */ (metadata)?.rev;
  return { texto: value, rev: Number.isSafeInteger(rev) ? rev : null };
}

/**
 * Grava o texto que `monta` devolver, se ninguém gravou desde a versão `de`.
 * `monta` roda com a vez já garantida: é o lugar do que precisa acontecer antes
 * da gravação e não pode acontecer duas vezes. Devolvendo null, nada é gravado.
 * @param {EnvDoKv} env @param {string} chave
 * @param {Versao | null | undefined} de a versão de onde se partiu (sem ela, não se confere)
 * @param {() => string | null | Promise<string | null>} monta
 * @param {Nota} nota
 * @returns {Promise<{ gravou: boolean, versao: Versao }>}
 */
export async function gravaVersionado(env, chave, de, monta, nota) {
  const obj = objeto(env, chave);
  /** @type {{ ok: boolean, rev: number, motivo?: string } | null} */
  let vez = null;
  if (obj) {
    try { vez = await obj.reservaVersao(de || { rev: null, visto: null }, VEZ_DE_GRAVAR_MS, VEZ_SUMIDA_MS); } catch (e) { nota('conferência de versão: gravou sem conferir', chave, e); }
    if (vez && !vez.ok) throw new MudouNoMeio(String(vez.motivo));
  }
  const rev = vez ? vez.rev : null;
  const solta = async () => { if (rev !== null) await Promise.resolve(obj.soltaVersao(rev)).catch(() => {}); };
  /** @type {string | null} */
  let texto;
  try {
    texto = await monta();
    if (texto !== null) await poeNoKv(env, chave, texto, rev);
  } catch (e) {
    await solta();
    throw e;
  }
  const versao = { rev, visto: rev };
  if (texto === null) { await solta(); return { gravou: false, versao }; }
  if (rev !== null) {
    // O KV já aceitou: a confirmação que falha não desfaz nada, só deixa a vez
    // presa até vencer (VEZ_DE_GRAVAR_MS).
    try { await obj.confirmaVersao(rev, texto.length <= COPIA_VERSAO_MAX ? texto : ''); } catch (e) { nota('conferência de versão: confirmação falhou', chave, e); }
  }
  return { gravou: true, versao };
}

// O KV aceita uma gravação por segundo em cada chave e recusa a mais com 429.
// Dois cliques seguidos caíam nisso; esperar o segundo resolve.
/** @param {EnvDoKv} env @param {string} chave @param {string} texto @param {number | null} rev */
async function poeNoKv(env, chave, texto, rev) {
  const grava = () => (rev === null ? env.FOTOS.put(chave, texto) : env.FOTOS.put(chave, texto, { metadata: { rev } }));
  try { await grava(); } catch (e) {
    if (!/\b429\b/.test(String(e))) throw e;
    await dorme(KV_MESMA_CHAVE_MS);
    await grava();
  }
}

/**
 * Roda de novo, do começo, o pedido que perdeu a vez: relê a lista e refaz a
 * mudança em cima da versão nova. Só serve a quem não faz nada que fique antes
 * de gravar (as rotas de `src/index.js` que passam por aqui).
 *
 * `waitUntil`: no celular é comum tocar em "ocultar" e fechar a aba. Sem ele, o
 * pedido podia morrer entre gravar e apagar as cópias da foto.
 * @template T
 * @param {{ waitUntil?: (p: Promise<unknown>) => void } | null | undefined} ctx
 * @param {() => Promise<T>} tratador
 * @returns {Promise<T>}
 */
export async function insiste(ctx, tratador) {
  const tudo = (async () => {
    const ate = Date.now() + INSISTE_MS;
    for (let vez = 1; ; vez++) {
      try { return await tratador(); } catch (e) {
        if (!(e instanceof MudouNoMeio) || Date.now() >= ate) throw e;
        await dorme(vez === 1 && e.motivo === 'velha' ? 20 : 200 + Math.random() * 200);
      }
    }
  })();
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(tudo.then(() => {}, () => {}));
  return tudo;
}
