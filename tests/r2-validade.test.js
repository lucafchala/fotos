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

// 01/12/2026: o original baixado renova a cópia (do R2 para o R2).
describe('renovaOriginal', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(AGORA); });
  afterEach(() => { vi.useRealTimers(); });
  it('passou da metade da validade: regrava; nova: não mexe', async () => {
    const { renovaOriginal, R2_ORIGINAL_VALIDADE_MS } = await import('../src/foto-rota.js');
    const b = r2({ 'o/VELHO': R2_ORIGINAL_VALIDADE_MS / DIA, 'o/NOVO': 1 });
    expect(await renovaOriginal({ FOTOS_R2: b }, 'VELHO', b.m.get('o/VELHO')?.uploaded)).toBe(true);
    expect(await renovaOriginal({ FOTOS_R2: b }, 'NOVO', b.m.get('o/NOVO')?.uploaded)).toBe(false);
    expect(b.puts).toEqual(['o/VELHO']);
  });
  it('sem R2, sumiu ou falhou: false, sem lançar', async () => {
    const { renovaOriginal, R2_ORIGINAL_VALIDADE_MS } = await import('../src/foto-rota.js');
    const velho = new Date(AGORA - R2_ORIGINAL_VALIDADE_MS);
    expect(await renovaOriginal({}, 'X', velho)).toBe(false);
    expect(await renovaOriginal({ FOTOS_R2: r2({}) }, 'X', velho)).toBe(false);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const quebrado = { get: async () => { throw new Error('R2 fora'); } };
    expect(await renovaOriginal({ FOTOS_R2: quebrado }, 'X', velho)).toBe(false);
  });
  it('varreR2 anda por páginas e guarda o cursor de cada prefixo', async () => {
    const { varreR2 } = await import('../src/foto-rota.js');
    /** @type {Record<string, number>} */
    const idades = {};
    for (let i = 0; i < 31 * 1000 + 5; i++) idades[`w/F${String(i).padStart(6, '0')}/350.webp`] = 1;
    const b = r2(idades);
    /** @type {Map<string, string>} */
    const kvm = new Map();
    const FOTOS = { get: async (/** @type {string} */ k) => kvm.get(k) ?? null, put: async (/** @type {string} */ k, /** @type {string} */ v) => { kvm.set(k, v); }, delete: async (/** @type {string} */ k) => { kvm.delete(k); } };
    const r = await varreR2({ FOTOS_R2: b, FOTOS }, AGORA, null);
    expect(r.vistas).toBe(30 * 1000);
    expect(kvm.has('r2:varredura')).toBe(true);
    await varreR2({ FOTOS_R2: b, FOTOS }, AGORA, null);
    expect(kvm.has('r2:varredura')).toBe(false);
  });
});
