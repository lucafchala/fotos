// Limites de uso por IP: janela fixa, balde de fichas e o lease de quem relê o Drive.

import { errMessage, noteDegraded, umaLinha } from './degradacao.js';

/** @typedef {import('./tipos.js').Env} Env */

/**
 * @param {Env} env
 * @param {string} ip
 * @param {string} key
 * @param {number} limit
 * @param {number} windowSecs
 */
export async function checkRateLimit(env, ip, key, limit, windowSecs) {
  try {
    const id = env.RATELIMIT.idFromName(`${key}:${ipParaLimite(ip)}`);
    return await env.RATELIMIT.get(id).check(limit, windowSecs);
  } catch (e) {
    noteDegraded('rate limit indisponível', `${key} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return true;
  }
}

// Só olha o limite, sem contar a passagem (RateLimiter.peek). Mesma política
// de falha: ABERTO, com registro no healthz.
/**
 * @param {Env} env
 * @param {string} ip
 * @param {string} key
 * @param {number} limit
 * @param {number} windowSecs
 */
export async function peekRateLimit(env, ip, key, limit, windowSecs) {
  try {
    const id = env.RATELIMIT.idFromName(`${key}:${ipParaLimite(ip)}`);
    return await env.RATELIMIT.get(id).peek(limit, windowSecs);
  } catch (e) {
    noteDegraded('rate limit indisponível', `${key} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return true;
  }
}

// O mesmo, em balde de fichas (RateLimiter.take): absorve a rajada e devolve
// fichas continuamente, e a recusa diz em quantos segundos tentar de novo.
// Usado onde o público chega junto pelo mesmo IP (o portão do Drive). Mesma
// política de falha: ABERTO, com registro no healthz.
/**
 * @param {Env} env
 * @param {string} ip
 * @param {string} key
 * @param {{ capacity: number, perHour: number }} bucket
 * @returns {Promise<{ ok: boolean, retryAfter: number }>}
 */
export async function takeToken(env, ip, key, bucket) {
  try {
    const id = env.RATELIMIT.idFromName(`${key}:${ipParaLimite(ip)}`);
    return await env.RATELIMIT.get(id).take(bucket.capacity, bucket.perHour);
  } catch (e) {
    noteDegraded('rate limit indisponível', `${key} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return { ok: true, retryAfter: 0 };
  }
}

// Devolve a ficha que `takeToken` tirou (v3.8.8, RateLimiter.devolve): o que
// ela pagaria não aconteceu. Nunca lança — não devolver só deixa o balde um
// pouco mais vazio, e a falha fica no registro de degradações.
/**
 * @param {Env} env
 * @param {string} ip
 * @param {string} key
 * @param {{ capacity: number, perHour: number }} bucket
 */
export async function devolveToken(env, ip, key, bucket) {
  try {
    const id = env.RATELIMIT.idFromName(`${key}:${ipParaLimite(ip)}`);
    await env.RATELIMIT.get(id).devolve(bucket.capacity, bucket.perHour);
  } catch (e) {
    noteDegraded('rate limit indisponível', `${key} (devolução) — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
  }
}

// Lease de releitura (item 1g, ver GALERIA_LEASE_S em config.js): true = este
// chamador pode fazer o trabalho caro. Falha ABERTO (Durable Object fora ->
// lê, como antes do lease; o single-flight do isolate ainda segura o bando).
/**
 * @param {Env} env
 * @param {string} chave
 * @param {number} ms
 * @returns {Promise<boolean>}
 */
export async function tomaLease(env, chave, ms) {
  if (!env || !env.RATELIMIT) return true;
  try {
    const id = env.RATELIMIT.idFromName(`lease:${chave}`);
    return await env.RATELIMIT.get(id).lease(ms);
  } catch (e) {
    noteDegraded('lease indisponível', `${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return true;
  }
}

/** Encurta o lease depois de uma leitura que deu certo (ver RateLimiter.solta). Nunca lança. @param {Env} env @param {string} chave @param {number} ms */
export async function soltaLease(env, chave, ms) {
  if (!env || !env.RATELIMIT) return;
  try {
    await env.RATELIMIT.get(env.RATELIMIT.idFromName(`lease:${chave}`)).solta(ms);
  } catch (e) {
    noteDegraded('lease indisponível', `${umaLinha(errMessage(e)).slice(0, 120)}`, e);
  }
}

/**
 * A chave de limite por IP. Um cliente IPv6 recebe um /64 inteiro do
 * provedor, então contar por endereço completo dava a qualquer um 2^64
 * baldes: o limite do login, do portão do Drive (inclusive o noscript) e dos
 * formulários virava enfeite. O /64 é o que a rede entrega a UM cliente.
 * IPv4 (e IPv4 mapeado em IPv6) segue por endereço.
 * @param {string} ip
 * @returns {string}
 */
export function ipParaLimite(ip) {
  const s = String(ip || '').trim().toLowerCase();
  // Só endereço IPv6 de verdade vira /64. Chave que não é IP e tem ':' (a trava
  // `global:<slug>` da prévia e da editora) passa igual: antes ela virava
  // '0:e::/64' e todos os álbuns que começam parecido dividiam um contador.
  if (!s.includes(':') || !/^[0-9a-f:.]+$/.test(s)) return s;
  const v4 = s.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4) return v4[1];
  const [cabeca, cauda] = s.split('::');
  const a = cabeca ? cabeca.split(':') : [];
  const b = cauda ? cauda.split(':') : [];
  const grupos = cauda === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return grupos.slice(0, 4).map(g => (parseInt(g, 16) || 0).toString(16)).join(':') + '::/64';
}
