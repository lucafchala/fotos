// Achados da revisão da galeria no servidor: crédito do autor padrão, lista
// velha com período longo, resumo de capítulo vazio, foto oculta (editora e
// cópias no R2), variantes no R2, teto do bucket e cursor da varredura.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker, { aplicaSenhaEditora } from '../src/index.js';
import { percorre, parseCreditos, listaPasta, limpaCacheDrive, registraResumo, limpaCacheCapitulos, RESUMO_VAZIO_MS } from '../src/drive.js';
import { apagaCopiasDaFoto, copiaOriginalParaR2, varreR2 } from '../src/foto-rota.js';
import { r2TemEspaco, limpaMemoDoR2 } from '../src/r2-limite.js';
import { AUTOR_PADRAO } from '../src/config.js';
import { limpaMemoDoAlbum } from '../src/snapshot.js';
import { saveEvents } from '../src/projetos.js';
import { ctxColetor } from './helpers/ctx.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
import { r2Falso } from './helpers/r2.js';

const FOLDER = 'application/vnd.google-apps.folder';
const RAIZ = 'RAIZ_PASTA_0001';
const img = (/** @type {string} */ id, extra = {}) => ({ id, name: `${id}.jpg`, mimeType: 'image/jpeg', size: '9', imageMediaMetadata: { width: 3, height: 2, time: '2025:06:14 21:03:11' }, ...extra });
const vid = (/** @type {string} */ id) => ({ id, name: `${id}.mp4`, mimeType: 'video/mp4', size: '5', videoMediaMetadata: { width: 3, height: 2, durationMillis: '20000' } });
const GB = 1024 ** 3;

/** @param {Record<string, any>} [inicial] */
function kv(inicial = {}) {
  const store = new Map(Object.entries(inicial));
  let puts = 0;
  return {
    store, puts: () => puts,
    async get(/** @type {string} */ k) { return store.get(k) ?? null; },
    async put(/** @type {string} */ k, /** @type {string} */ v) { puts++; store.set(k, v); },
    async delete(/** @type {string} */ k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true, cursor: null }; },
  };
}
const usoZero = () => ({ 'r2:uso': JSON.stringify({ bytes: 0, objetos: 0, em: Date.now() }) });

beforeEach(() => { limpaCacheDrive(); limpaCacheCapitulos(); limpaMemoDoR2(); limpaMemoDoAlbum(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('ninguém assina como o autor padrão', () => {
  it('mesmo quando o nome dele não está escrito nos créditos', async () => {
    vi.stubGlobal('fetch', async (/** @type {string} */ u) => {
      const q = new URL(u).searchParams.get('q') || '';
      return Response.json({ files: q.includes(RAIZ)
        ? [{ id: 'ENVIO_AAAAAAA', name: '!envio', mimeType: FOLDER }]
        : [img('INTRUSA_00001', { description: `Crédito: ${AUTOR_PADRAO}` })] });
    });
    const r = await percorre('k', { id: RAIZ, resourceKey: '' }, 10, parseCreditos('mag = Mag\n!envio = Turma 2026'));
    const [f] = r.secoes.flatMap(s => s.fotos);
    expect(r.aut[f[5] || 0]).toBe('Turma 2026');
  });
});

describe('período de 24 h', () => {
  it('lista vencida há pouco é servida na hora e relida em segundo plano', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-05T12:00:00Z'));
    let id = 'FOTO_ANTIGA_01';
    vi.stubGlobal('fetch', async () => Response.json({ files: [img(id)] }));
    const env = withDurableObjects({ GOOGLE_DRIVE_API_KEY: 'k', CONSENT_DB: d1Sqlite() });
    const pasta = { id: RAIZ, resourceKey: '' };
    const opts = { periodo: 86400, snapshot: true, slug: 'festa' };
    await listaPasta(env, pasta, opts);
    vi.setSystemTime(new Date(Date.now() + 25 * 3600_000));
    limpaCacheDrive();
    id = 'FOTO_NOVA_0001';
    const ctx = ctxColetor();
    const r = await listaPasta(env, pasta, { ...opts, ctx });
    expect(r.secoes[0].fotos[0][0]).toBe('FOTO_ANTIGA_01');
    await ctx.drena();
  });
});

describe('resumo de capítulo vazio', () => {
  it('não grava a cada abertura; renova o instante antes de vencer', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-05T12:00:00Z'));
    const k = kv();
    const env = { WORKERS_PLANO: 'pago', FOTOS: k };
    const vazio = /** @type {any} */ ({ secoes: [], total: 0, truncada: false, aut: [] });
    for (let i = 0; i < 5; i++) { await registraResumo('raizvazia', 'cap', vazio, env); vi.setSystemTime(Date.now() + 1000); }
    expect(k.puts()).toBe(1);
    vi.setSystemTime(Date.now() + RESUMO_VAZIO_MS / 2);
    await registraResumo('raizvazia', 'cap', vazio, env);
    expect(k.puts()).toBe(2);
  });
});

describe('foto oculta', () => {
  const FOTO = 'FOTO_000001_X', VIDEO = 'VIDEO_00001_X';
  const TOKEN = 'e'.repeat(64);
  const SITE = 'https://fotos.lucafchala.com';
  async function monta() {
    vi.stubGlobal('fetch', async (/** @type {any} */ input) => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      if (url.pathname === '/drive/v3/files') return Response.json({ files: [img(FOTO), vid(VIDEO)] });
      return new Response('BYTES', { headers: { 'Content-Type': url.pathname.includes('VIDEO') ? 'video/mp4' : 'image/png', 'Content-Length': '5' } });
    });
    const ev = { id: '1', slug: 'festa', title: 'Festa', accessType: 'public', driveUrl: `https://drive.google.com/drive/folders/${RAIZ}`, fotosOcultas: [FOTO, VIDEO] };
    await aplicaSenhaEditora({ editoraSenhaNova: 'mag-edita-2026' }, ev);
    const r2 = r2Falso();
    const env = withDurableObjects({ FOTOS: kv({ ...usoZero(), [`admin_session:${TOKEN}`]: JSON.stringify({ createdAt: Date.now() }) }), GOOGLE_DRIVE_API_KEY: 'k', SIGNING_SECRET: 's'.repeat(48), CONSENT_DB: d1Sqlite(), FOTOS_R2: r2 });
    await saveEvents(env, [ev]);
    const pede = async (/** @type {string} */ p, /** @type {any} */ o = {}) => {
      const ctx = ctxColetor();
      const r = await worker.fetch(new Request(SITE + p, { method: o.method || 'GET', body: o.body, headers: { 'CF-Connecting-IP': '203.0.113.9', ...o.headers } }), env, ctx);
      await r.arrayBuffer();
      await ctx.drena();
      return r;
    };
    const entrada = await pede('/api/editora/entrar', { method: 'POST', body: 'slug=festa&senha=mag-edita-2026', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    const editora = (entrada.headers.get('Set-Cookie') || '').split(';')[0];
    return { pede, r2, editora, dono: `__Host-session=${TOKEN}` };
  }

  it('a editora baixa e toca o que vê; o visitante não', async () => {
    const { pede, editora } = await monta();
    for (const rota of [`/galeria/festa/baixar/${FOTO}`, `/galeria/festa/video/${VIDEO}`]) {
      expect((await pede(rota)).status).toBe(404);
      expect((await pede(rota, { headers: { Cookie: editora } })).status).toBe(200);
    }
  });

  it('o dono baixar ou tocar a oculta não recria a cópia no R2', async () => {
    const { pede, r2, dono } = await monta();
    expect((await pede(`/galeria/festa/baixar/${FOTO}`, { headers: { Cookie: dono } })).status).toBe(200);
    expect((await pede(`/galeria/festa/video/${VIDEO}`, { headers: { Cookie: dono } })).status).toBe(200);
    expect(r2.gravadas).toEqual([]);
  });
});

describe('variantes de uma foto no R2', () => {
  it('a versão "para redes" ou o vídeo do Live Photo saem junto com a foto', async () => {
    const r2 = r2Falso();
    const env = { FOTOS_R2: r2, FOTOS: kv(usoZero()) };
    const busca = /** @type {any} */ (async () => new Response('x'));
    expect(await copiaOriginalParaR2(env, 'VARIANTE_00001', 'https://drive/x', {}, 1, 'image/jpeg', busca, 'FOTO_000001_X')).toBe(true);
    await apagaCopiasDaFoto(env, ['FOTO_000001_X']);
    expect([...r2.objetos.keys()]).toEqual([]);
  });
});

describe('teto do R2 entre medições', () => {
  it('soma o que o isolate já gravou desde a medição', async () => {
    const env = { R2_LIMITE_GB: '1', FOTOS_R2: r2Falso(), FOTOS: kv(usoZero()) };
    expect(await r2TemEspaco(env, 0.6 * GB)).toBe(true);
    expect(await r2TemEspaco(env, 0.6 * GB)).toBe(false);
    expect(await r2TemEspaco(env, 0.3 * GB)).toBe(true);
    // A folga exigida para a versão leve não é gravada: não conta na soma.
    limpaMemoDoR2();
    env.FOTOS.store.set('r2:uso', JSON.stringify({ bytes: 0, objetos: 0, em: 2 }));
    expect(await r2TemEspaco(env, 0, 0.9 * GB)).toBe(true);
    expect(await r2TemEspaco(env, 0, 0.9 * GB)).toBe(true);
    expect(await r2TemEspaco(env, 0, 2 * GB)).toBe(false);
  });
});

describe('cursor da varredura recusado pelo R2', () => {
  it('recomeça do início em vez de travar todo dia', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r2 = r2Falso({ 'w/a/1.webp': 'x' });
    const list = r2.list.bind(r2);
    r2.list = async (/** @type {any} */ o) => { if (o.cursor) throw new Error('cursor inválido'); return list(o); };
    const k = kv({ 'r2:varredura': 'velho' });
    expect((await varreR2({ FOTOS_R2: r2, FOTOS: k })).vistas).toBe(1);
    expect(k.store.has('r2:varredura')).toBe(false);
  });
});
