// Validade no R2: as miniaturas renovam quando pedidas e somem sem uso; o
// original (`o/…`) entra no primeiro download e fica 30 dias, sem renovar.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { varrePreviasVelhas, respondeFoto, R2_PREVIA_VALIDADE_MS, R2_ORIGINAL_VALIDADE_MS, originalDoR2, originalNoR2, originalVencido, copiaOriginalParaR2, videoDoR2, varreR2 } from '../src/foto-rota.js';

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
      return { uploaded: o.uploaded, httpMetadata: o.meta, body: new Response(o.bytes).body, arrayBuffer: async () => o.bytes.buffer };
    },
    async head(/** @type {string} */ k) { const o = m.get(k); return o ? { uploaded: o.uploaded, size: o.bytes.byteLength, httpMetadata: {} } : null; },
    async put(/** @type {string} */ k, /** @type {any} */ b, /** @type {any} */ o) { puts.push(k); m.set(k, { uploaded: new Date(AGORA), bytes: new Uint8Array(b), meta: o && o.httpMetadata }); },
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


// O original: entra no R2 no primeiro download (sem pré-cópia), é servido de
// lá por 30 dias desde a gravação, não renova, e o vencido não sai do R2.
describe('original sob demanda', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(AGORA); });
  afterEach(() => { vi.useRealTimers(); });
  /** @returns {any} */
  const kv = () => {
    /** @type {Map<string, string>} */
    const m = new Map([['r2:uso', JSON.stringify({ bytes: 0, objetos: 0, em: AGORA })]]);
    return { get: async (/** @type {string} */ k) => m.get(k) ?? null, put: async (/** @type {string} */ k, /** @type {string} */ v) => { m.set(k, v); }, delete: async (/** @type {string} */ k) => { m.delete(k); } };
  };
  const bytesDoDrive = () => async () => ({ ok: true, body: new Response(new Uint8Array([9, 9])).body });

  it('a primeira vez grava no R2 e serve dele depois', async () => {
    const b = r2({});
    const env = { FOTOS_R2: b, FOTOS: kv() };
    expect(await originalDoR2(env, 'ID1')).toBeNull();
    expect(await copiaOriginalParaR2(env, 'ID1', 'https://drive/x', {}, 2, 'image/jpeg', /** @type {any} */ (bytesDoDrive()))).toBe(true);
    expect(b.puts).toEqual(['o/ID1']);
    const d = await originalDoR2(env, 'ID1');
    expect(d && d.tipo).toBe('image/jpeg');
  });

  it('com 29 dias ainda é servido, e não renova (o uploaded não muda)', async () => {
    const b = r2({ 'o/ID2': 29 });
    const antes = b.m.get('o/ID2').uploaded.getTime();
    expect(await originalDoR2({ FOTOS_R2: b }, 'ID2')).not.toBeNull();
    expect(b.m.get('o/ID2').uploaded.getTime()).toBe(antes);
    expect(b.puts).toEqual([]);
  });

  it('vencido (mais de 30 dias): não é servido, nem na sonda nem no vídeo', async () => {
    const b = r2({ 'o/ID3': R2_ORIGINAL_VALIDADE_MS / DIA + 1 });
    expect(originalVencido(b.m.get('o/ID3').uploaded)).toBe(true);
    expect(await originalDoR2({ FOTOS_R2: b }, 'ID3')).toBeNull();
    expect(await originalNoR2({ FOTOS_R2: b }, 'ID3')).toBe(false);
    expect(await videoDoR2({ FOTOS_R2: b }, 'ID3', null)).toBeNull();
    expect(await videoDoR2({ FOTOS_R2: b }, 'ID3', { offset: 0, length: 1 })).toBeNull();
  });

  it('vencido é regravado pelo próximo download que vai ao Drive', async () => {
    const b = r2({ 'o/ID4': 31 });
    const env = { FOTOS_R2: b, FOTOS: kv() };
    expect(await copiaOriginalParaR2(env, 'ID4', 'https://drive/x', {}, 2, 'image/jpeg', /** @type {any} */ (bytesDoDrive()))).toBe(true);
    expect(b.puts).toEqual(['o/ID4']);
    expect(await originalDoR2(env, 'ID4')).not.toBeNull();
  });

  it('a varredura apaga original com mais de 30 dias, e miniatura só com 7', async () => {
    const b = r2({ 'o/VELHO': 31, 'o/NOVO': 29, 'w/A/350.webp': 8, 'w/B/350.webp': 6 });
    /** @type {Map<string, string>} */
    const kvm = new Map();
    const FOTOS = { get: async (/** @type {string} */ k) => kvm.get(k) ?? null, put: async (/** @type {string} */ k, /** @type {string} */ v) => { kvm.set(k, v); }, delete: async (/** @type {string} */ k) => { kvm.delete(k); } };
    const r = await varreR2({ FOTOS_R2: b, FOTOS }, AGORA);
    expect(r.originais).toBe(1);
    expect([...b.m.keys()].sort()).toEqual(['o/NOVO', 'w/B/350.webp']);
  });

  it('varreR2 anda por páginas e guarda o cursor de cada prefixo', async () => {
    /** @type {Record<string, number>} */
    const idades = {};
    for (let i = 0; i < 31 * 1000 + 5; i++) idades[`w/F${String(i).padStart(6, '0')}/350.webp`] = 1;
    const b = r2(idades);
    /** @type {Map<string, string>} */
    const kvm = new Map();
    const FOTOS = { get: async (/** @type {string} */ k) => kvm.get(k) ?? null, put: async (/** @type {string} */ k, /** @type {string} */ v) => { kvm.set(k, v); }, delete: async (/** @type {string} */ k) => { kvm.delete(k); } };
    const r = await varreR2({ FOTOS_R2: b, FOTOS }, AGORA);
    expect(r.vistas).toBe(30 * 1000);
    expect(kvm.has('r2:varredura')).toBe(true);
    await varreR2({ FOTOS_R2: b, FOTOS }, AGORA);
    expect(kvm.has('r2:varredura')).toBe(false);
  });
});

describe('vídeo leve (`v/`)', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(AGORA); });
  afterEach(() => { vi.useRealTimers(); });
  it('não vence com o prazo do original: segue servido depois de 30 dias', async () => {
    const b = r2({ 'v/ID1/720.mp4': R2_ORIGINAL_VALIDADE_MS / DIA + 40 });
    expect(await videoDoR2({ FOTOS_R2: b }, 'ID1', null, 'v/ID1/720.mp4')).not.toBeNull();
    expect(await videoDoR2({ FOTOS_R2: b }, 'ID1', { offset: 0 }, 'v/ID1/720.mp4')).not.toBeNull();
  });
});
