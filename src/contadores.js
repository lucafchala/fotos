// Os contadores de visitas, cliques e downloads, todos num Durable Object só.

import { diaMenos, hojeEmSaoPaulo } from './datas.js';
import { errMessage, noteDegraded, umaLinha } from './degradacao.js';

/** @typedef {import('./tipos.js').Env} Env */

// ---------------------------------------------------------------------------
// Contadores: um Durable Object para todos, incremento atômico
// ---------------------------------------------------------------------------
// Substituiu a agregação em memória (mapa de pendentes, piso de 1s, trava de
// flush) que existia porque KV não tem incremento atômico e recusa >1
// escrita/s por chave. DO resolve as duas de graça — porquê da troca em
// src/counters.js. Contagem exata mesmo sob rajada, e nada se perde se o
// isolate morrer com incremento pendente — não há pendente.

// Nome fixo: todos os contadores no MESMO objeto — painel lê tudo de uma vez,
// e chamada de DO é subrequisição (50/invocação no plano gratuito). Ver
// src/counters.js.
const COUNTER_OBJ = 'contadores';

/**
 * Superfície RPC usada do Counter, declarada à mão: a inferência sobre
 * `DurableObjectNamespace<Counter>` estoura a profundidade do tsc. Um `any`
 * aqui esconderia justamente os nomes que quebrariam num rename.
 * @typedef {{
 *   increment: (key: string, by?: number, foto?: { slug: string, id: string }) => Promise<number>,
 *   value: (key: string) => Promise<number>,
 *   snapshot: (keys: string[]) => Promise<{ counts: Record<string, number>, missing: string[] }>,
 *   seed: (map: Record<string, unknown>) => Promise<void>,
 *   remove: (keys: string[]) => Promise<void>,
 *   topFotos: (slug: string, desde: string|null, n?: number) => Promise<{ id: string, n: number }[]>,
 *   serie: (desde: string, totais?: string[]) => Promise<{ serie: Record<string, number>, primeiroDia: string, totais: Record<string, number> }>,
 * }} CounterRPC
 */

/**
 * @param {Env} env
 * @returns {CounterRPC}
 */
export function counterStub(env) {
  return /** @type {any} */ (env.COUNTER.get(env.COUNTER.idFromName(COUNTER_OBJ)));
}

// Nunca lança: chamada do caminho de resposta do visitante, onde uma exceção
// viraria 500 numa página que só queria contar uma visita. Devolve a promessa
// para quem não tem `ctx` conseguir aguardá-la.
/**
 * @param {Env} env
 * @param {{ waitUntil?: (p: Promise<any>) => void }|null} ctx
 * @param {string} key
 * @param {number} [by]
 * @param {{ slug: string, id: string }} [foto] download de foto: conta nela na MESMA chamada (#265)
 */
export function bumpCounter(env, ctx, key, by = 1, foto) {
  const work = (async () => {
    try {
      await counterStub(env).increment(key, by, foto);
    } catch (e) {
      noteDegraded('contador não gravado', `${key} (+${by}) — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    }
  })();
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(work);
  return work;
}

// As mais baixadas do projeto. `dias` ausente/0 = total. Nunca lança.
/**
 * @param {Env} env
 * @param {string} slug
 * @param {number} dias
 * @param {number} [n]
 * @returns {Promise<{ id: string, n: number }[]>}
 */
export async function readTopFotos(env, slug, dias, n = 10) {
  try {
    const desde = dias > 0 ? diaMenos(hojeEmSaoPaulo(), dias - 1) : null;
    return await counterStub(env).topFotos(slug, desde, n);
  } catch (e) {
    noteDegraded('mais baixadas não lidas', `${slug} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return [];
  }
}

/**
 * @param {Env} env
 * @param {string} key
 */
export async function readCounter(env, key) {
  try {
    return toCount(await counterStub(env).value(key));
  } catch (e) {
    noteDegraded('contador não lido', `${key} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return 0;
  }
}

// Leitura em LOTE para o painel: uma subrequisição para todos os projetos, não
// duas por projeto — resolve o "Erro ao carregar métricas" a partir de ~24
// projetos. O assentamento (seed) acontece aqui e não dentro do objeto: ler o
// KV lá dentro gastaria a cota de subrequisição DELE, mesmo erro um nível abaixo.
// `legado: false` é para contador que NASCEU no objeto (os downloads da
// galeria): ausente é zero, sem ler o KV — assentar ali seria uma leitura de
// KV por projeto e por abertura do painel, por nada.
/**
 * @param {Env} env
 * @param {string[]} keys
 * @param {{ legado?: boolean }} [opts]
 * @returns {Promise<Record<string, number>>}
 */
export async function readCounters(env, keys, { legado = true } = {}) {
  if (!keys.length) return {};
  try {
    const stub = counterStub(env);
    const { counts, missing } = await stub.snapshot(keys);

    if (missing.length && !legado) {
      for (const k of missing) counts[k] = 0;
    } else if (missing.length) {
      /** @type {Record<string, unknown>} */
      const doKv = {};
      await Promise.all(missing.map(/** @param {string} k */ async k => {
        try { doKv[k] = await env.FOTOS.get(k); } catch { doKv[k] = null; }
      }));
      await stub.seed(doKv);
      for (const k of missing) counts[k] = toCount(doKv[k]);
    }
    return counts;
  } catch (e) {
    noteDegraded('contadores não lidos', `lote de ${keys.length} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return {};
  }
}

// A série diária inteira desde `desde`, mais os totais pedidos, numa chamada
// só ao objeto (#215). Nunca lança: o painel mostra "sem dados" em vez de 500.
/**
 * @param {Env} env
 * @param {string} desde
 * @param {string[]} [totais]
 * @returns {Promise<{ serie: Record<string, number>, primeiroDia: string, totais: Record<string, number> }>}
 */
export async function readSerie(env, desde, totais = []) {
  try {
    const r = await counterStub(env).serie(desde, totais);
    return { serie: r.serie || {}, primeiroDia: r.primeiroDia || '', totais: r.totais || {} };
  } catch (e) {
    noteDegraded('série diária não lida', umaLinha(errMessage(e)).slice(0, 120), e);
    return { serie: {}, primeiroDia: '', totais: {} };
  }
}

/**
 * @param {Env} env
 * @param {string[]} keys
 */
export async function deleteCounters(env, keys) {
  try {
    await counterStub(env).remove(keys);
  } catch (e) {
    noteDegraded('contadores não apagados', `${keys.join(', ')} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
  }
}

// Contador em KV é string; parseInt puro numa corrompida devolve NaN, e
// `String(NaN)` grava "NaN" de volta — envenenando o contador para sempre.
// Estrito de propósito: parseInt sozinho aceita prefixo ("12abc"->12) e
// negativo ("-5"). Contador é inteiro não-negativo ou é lixo — lixo recomeça
// do 0 em vez de carregar sujeira adiante.
//
/**
 * @param {unknown} v
 * @returns {number}
 */
export function toCount(v) {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 0 ? v : 0;
  if (typeof v !== 'string') return 0;
  const s = v.trim();
  if (!/^\d+$/.test(s)) return 0;
  const n = parseInt(s, 10);
  return Number.isSafeInteger(n) ? n : 0;
}
