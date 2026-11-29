// Validade das miniaturas no R2: o que é pedido se renova, o que ninguém pede
// some na varredura, o original (`o/…`) nunca.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { varrePreviasVelhas, respondeFoto, R2_PREVIA_VALIDADE_MS } from '../src/foto-rota.js';

const DIA = 24 * 3600 * 1000;
const AGORA = Date.parse('2026-12-20T12:00:00Z');
function r2(/** @type {Record<string, number>} */ idades) {
  /** @type {Map<string, { uploaded: Date, bytes: Uint8Array }>} */
  const m = new Map();
  for (const [k, dias] of Object.entries(idades)) m.set(k, { uploaded: new Date(AGORA - dias * DIA), bytes: new Uint8Array([1, 2, 3]) });
  /** @type {any[]} */ const puts = [];
  return {
    m, puts,
    async list(/** @type {any} */ op) {
      const todas = [...m.keys()].filter(k => k.startsWith(op.prefix || '')).sort();
      const ini = op.cursor ? Number(op.cursor) : 0, lim = op.limit || 1000;
      const fatia = todas.slice(ini, ini + lim);
      return { objects: fatia.map(k => ({ key: k, uploaded: m.get(k)?.uploaded, size: 3 })), truncated: ini + lim < todas.length, cursor: String(ini + lim) };
    },
    async delete(/** @type {string | string[]} */ ks) { for (const k of [].concat(/** @type {any} */ (ks))) m.delete(k); },
    async get(/** @type {string} */ k) {
      const o = m.get(k); if (!o) return null;
      return { uploaded: o.uploaded, body: new Response(o.bytes).body, arrayBuffer: async () => o.bytes.buffer };
    },
    async put(/** @type {string} */ k, /** @type {any} */ b) { puts.push(k); m.set(k, { uploaded: new Date(AGORA), bytes: new Uint8Array(b) }); },
  };
}

describe('varrePreviasVelhas', () => {
  it('apaga só as miniaturas além da validade, e nunca o original', async () => {
    const b = r2({ 'w/A/350.webp': 31, 'w/B/350.webp': 5, 'o/A': 400 });
    const r = await varrePreviasVelhas({ FOTOS_R2: b }, AGORA);
    expect(r).toEqual({ apagadas: 1, vistas: 2 });
    expect([...b.m.keys()].sort()).toEqual(['o/A', 'w/B/350.webp']);
  });
  it('sem R2 não faz nada', async () => {
    expect(await varrePreviasVelhas({}, AGORA)).toEqual({ apagadas: 0, vistas: 0 });
  });
});

describe('miniatura pedida', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(AGORA); });
  afterEach(() => { vi.useRealTimers(); });
  const alvo = { id: 'ABCDEFGHIJKLMNOP', w: 350, jpeg: false };
  const pede = (/** @type {any} */ b) => {
    /** @type {Promise<any>[]} */ const espera = [];
    const ctx = { waitUntil: (/** @type {Promise<any>} */ p) => { espera.push(p); } };
    return respondeFoto(new Request('https://x.test/f/a/350'), { FOTOS_R2: b }, ctx, alvo, { cache: null }).then(async res => { await Promise.all(espera); return res; });
  };
  it('com mais da metade da validade, é servida e regravada', async () => {
    const b = r2({ [`w/${alvo.id}/350.webp`]: R2_PREVIA_VALIDADE_MS / DIA / 2 + 1 });
    const res = await pede(b);
    expect(res.status).toBe(200);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(b.puts).toEqual([`w/${alvo.id}/350.webp`]);
  });
  it('recente, é servida sem regravar', async () => {
    const b = r2({ [`w/${alvo.id}/350.webp`]: 2 });
    const res = await pede(b);
    expect(res.status).toBe(200);
    expect(b.puts).toEqual([]);
  });
});
