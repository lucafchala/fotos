// Pasta que sai do álbum (capítulo removido, pasta do projeto trocada): as
// fotos dela deixam de sair por /f/, passam pela fila de sumidas e voltam
// sozinhas se a pasta voltar. Lista vazia, cortada ou com erro não tira nada.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { limpaCacheDrive } from '../src/drive.js';
import { saveEvents } from '../src/projetos.js';
import { assinadorDeFotos, urlFoto } from '../src/foto-rota.js';
import { limpaMemoDoAlbum } from '../src/snapshot.js';
import { limpaMemoDoR2 } from '../src/r2-limite.js';
import { ctxColetor } from './helpers/ctx.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';

const SITE = 'https://fotos.lucafchala.com';
const SEGREDO = 's'.repeat(48);
const TOKEN = 'e'.repeat(64);
const RAIZ = 'RAIZ_PASTA_0001', OUTRA = 'RAIZ_PASTA_0002';
const C1 = 'CAP_UM_00000001', C2 = 'CAP_DOIS_000001';
const A = 'FOTO_000001_X', B = 'FOTO_000002_X', N = 'FOTO_000003_X';
const FOLDER = 'application/vnd.google-apps.folder';
const arq = (/** @type {string} */ id) => ({ id, name: `${id}.jpg`, mimeType: 'image/jpeg', size: '1000', imageMediaMetadata: { width: 3000, height: 2000, time: '2026:10:30 15:04:05' } });
const pasta = (/** @type {string} */ id, /** @type {string} */ n) => ({ id, name: n, mimeType: FOLDER });
const EVENTO = { id: '1', slug: 'festa', title: 'Festa', accessType: 'public', galeriaCapitulos: true, driveUrl: `https://drive.google.com/drive/folders/${RAIZ}` };

/** @type {any} */ let env;
/** @type {any} */ let d1;
/** @type {Record<string, any[]>} */ let arvore;
/** @type {'' | 'erro' | 'truncada'} */ let falha;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-05T12:00:00Z'));
  limpaCacheDrive(); limpaMemoDoAlbum(); limpaMemoDoR2();
  falha = '';
  arvore = { [RAIZ]: [pasta(C1, 'Um'), pasta(C2, 'Dois')], [C1]: [arq(A)], [C2]: [arq(B)], [OUTRA]: [pasta(C1, 'Um')] };
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.host === 'lh3.googleusercontent.com') return new Response('IMG', { headers: { 'Content-Type': 'image/webp' } });
    if (url.pathname === '/drive/v3/files') {
      const q = url.searchParams.get('q') || '';
      const id = q.match(/^'([^']+)' in parents/)?.[1] || '';
      const soPastas = q.includes(`mimeType = '${FOLDER}'`);
      if (soPastas && falha === 'erro') return new Response('x', { status: 500 });
      /** @type {any} */
      const r = { files: (arvore[id] || []).filter(f => !soPastas || f.mimeType === FOLDER) };
      if (soPastas && falha === 'truncada') r.nextPageToken = 'mais';
      return Response.json(r);
    }
    return new Response('{}', { status: 404 });
  }));
  d1 = d1Sqlite();
  const store = new Map([[`admin_session:${TOKEN}`, JSON.stringify({ createdAt: Date.now() })], ['r2:uso', JSON.stringify({ bytes: 0, objetos: 0, em: Date.now() })]]);
  env = withDurableObjects({
    FOTOS: {
      async get(/** @type {string} */ k) { return store.get(k) ?? null; },
      async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); },
      async delete(/** @type {string} */ k) { store.delete(k); },
      async list() { return { keys: [], list_complete: true, cursor: null }; },
    },
    GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste123', SIGNING_SECRET: SEGREDO, CONSENT_DB: d1,
  });
  await saveEvents(env, [structuredClone(EVENTO)]);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** @param {string} caminho @param {any} [init] */
async function pede(caminho, init = {}) {
  const ctx = ctxColetor();
  const r = await worker.fetch(new Request(SITE + caminho, { ...init, headers: { 'CF-Connecting-IP': '203.0.113.9', ...init.headers } }), env, ctx);
  await r.text();
  await ctx.drena();
  return r.status;
}
/** @param {string} id */
async function foto(id) {
  limpaMemoDoAlbum();
  return pede(urlFoto(id, 480, await assinadorDeFotos(SEGREDO, 'festa', [id])));
}
// Passa o período e relê o índice e os capítulos pedidos.
async function rele(/** @type {string[]} */ ...caps) {
  vi.setSystemTime(new Date(Date.now() + 11 * 60_000));
  limpaCacheDrive(); limpaMemoDoAlbum();
  await pede('/galeria/festa');
  for (const c of caps) await pede(`/galeria/festa/${c}`);
}
const fila = () => d1.sqlite.prepare('SELECT foto_id FROM galeria_sumidas_pendentes ORDER BY foto_id').all().map((/** @type {any} */ r) => r.foto_id);
const atualiza = (/** @type {any} */ corpo) => pede('/api/events/1', {
  method: 'PUT', body: JSON.stringify(corpo),
  headers: { Cookie: `__Host-session=${TOKEN}`, Origin: SITE, 'Content-Type': 'application/json' },
});

describe('capítulo que sai do álbum', () => {
  beforeEach(async () => { await rele('um', 'dois'); });

  it('a foto dele deixa de sair, entra na fila de sumidas, e volta quando a pasta volta', async () => {
    expect(await foto(B)).toBe(200);
    arvore[RAIZ] = [pasta(C1, 'Um')];
    await rele('um');
    expect(await foto(B)).toBe(404);
    expect(await foto(A)).toBe(200);
    expect(fila()).toEqual([B]);
    // Só o índice é relido: o capítulo não precisa ser aberto de novo.
    arvore[RAIZ] = [pasta(C1, 'Um'), pasta(C2, 'Dois')];
    await rele();
    expect(await foto(B)).toBe(200);
  });

  it.each(/** @type {const} */ ([['vazia', ''], ['truncada', 'truncada'], ['com erro', 'erro']]))('lista %s: nada sai', async (nome, f) => {
    arvore[RAIZ] = nome === 'vazia' ? [] : [pasta(C1, 'Um')];
    falha = f;
    await rele();
    expect(await foto(B)).toBe(200);
    expect(fila()).toEqual([]);
  });
});

describe('pasta do projeto trocada no painel', () => {
  it('as fotos da pasta antiga deixam de sair; voltar o link traz tudo de volta', async () => {
    await saveEvents(env, [{ ...EVENTO, galeriaCapitulos: false }]);
    arvore = { [RAIZ]: [arq(A)], [OUTRA]: [arq(N)] };
    await rele();
    expect(await foto(A)).toBe(200);
    expect(await atualiza({ driveUrl: `https://drive.google.com/drive/folders/${OUTRA}` })).toBe(200);
    expect(await foto(A)).toBe(404);
    expect(fila()).toEqual([A]);
    // A pasta nova ainda não foi lida: não bloqueia.
    expect(await foto(N)).toBe(200);
    expect(await atualiza({ driveUrl: EVENTO.driveUrl })).toBe(200);
    expect(await foto(A)).toBe(200);
  });

  it('ligar os capítulos: a lista antiga da raiz não segura foto apagada', async () => {
    await saveEvents(env, [{ ...EVENTO, galeriaCapitulos: false }]);
    arvore[RAIZ] = [arq(N)];
    await rele();
    expect(await atualiza({ galeriaCapitulos: true })).toBe(200);
    expect(fila()).toEqual([]);
    arvore[RAIZ] = [pasta(C1, 'Um')];
    await rele('um');
    expect(await foto(N)).toBe(404);
  });
});
