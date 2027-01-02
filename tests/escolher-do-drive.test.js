// "Escolher do Drive" (#217): GET /api/pasta-fotos e a janela do painel.
//
//  1. só o dono, e sem sessão nem chega ao Drive;
//  2. só fotos que podem ser capa: sem vídeo e sem foto oculta;
//  3. a chave `k` de cada foto abre mesmo a miniatura em /f/ (senão a janela
//     abriria cheia de quadrados vazios);
//  4. por capítulos, um de cada vez; capítulo inventado é 404;
//  5. o que o painel grava é o endereço de sempre (o do link colado).

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { PASTA_FOTOS_POR_VEZ } from '../src/rota-pastas.js';
import { limpaCacheDrive } from '../src/drive.js';
import { saveEvents } from '../src/projetos.js';
import { withDurableObjects } from './helpers/do.js';
import { dashboardHTML } from './helpers/painel-inline.js';

const SITE = 'https://fotos.lucafchala.com';
const TOKEN = 'e'.repeat(64);
const RAIZ = 'RAIZ_PASTA_0001';
const CAP = 'CAPA_PASTA_0001';
const foto = (id, nome = 'a.jpg') => ({ id, name: nome, mimeType: 'image/jpeg', size: '1000', imageMediaMetadata: { width: 3000, height: 2000 } });
const pasta = (id, nome) => ({ id, name: nome, mimeType: 'application/vnd.google-apps.folder' });

let arvore, chamadas, env;
const fakeKV = inicial => {
  const store = new Map(Object.entries(inicial));
  return {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, v); },
    async delete(k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true, cursor: null }; },
  };
};
const BASE = { id: '1', slug: 'formatura', title: 'Formatura', accessType: 'public', visible: true, driveUrl: `https://drive.google.com/drive/folders/${RAIZ}` };

beforeEach(async () => {
  limpaCacheDrive();
  chamadas = 0;
  arvore = {
    [RAIZ]: [
      foto('FOTO_A1_000001'), foto('FOTO_OCULTA_001'),
      { id: 'VIDEO_00000001', name: 'v.mp4', mimeType: 'video/mp4', size: '9000', videoMediaMetadata: { width: 1920, height: 1080, durationMillis: '5000' } },
      pasta(CAP, 'Noite'),
    ],
    [CAP]: [foto('FOTO_N1_000001', 'n.jpg')],
  };
  vi.stubGlobal('fetch', vi.fn(async input => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.pathname === '/drive/v3/files') {
      chamadas++;
      const q = url.searchParams.get('q') || '';
      const id = q.match(/^'([^']+)' in parents/)?.[1];
      const soPastas = q.includes("mimeType = 'application/vnd.google-apps.folder'");
      if (!arvore[id]) return new Response('{}', { status: 404 });
      return Response.json({ files: arvore[id].filter(f => !soPastas || f.mimeType.endsWith('.folder')) });
    }
    if (url.host === 'lh3.googleusercontent.com') return new Response('JPEG', { headers: { 'Content-Type': 'image/jpeg' } });
    return new Response('nao esperado', { status: 599 });
  }));
  env = withDurableObjects({
    FOTOS: fakeKV({ [`admin_session:${TOKEN}`]: JSON.stringify({ createdAt: Date.now() }) }),
    GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste123',
    SIGNING_SECRET: 's'.repeat(48),
  });
  await saveEvents(env, [{ ...BASE, fotosOcultas: ['FOTO_OCULTA_001'] }]);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const pede = (caminho, dono = true) => worker.fetch(
  new Request(SITE + caminho, { headers: { 'CF-Connecting-IP': '203.0.113.9', ...(dono ? { Cookie: `__Host-session=${TOKEN}` } : {}) } }),
  env, { waitUntil() {} },
);
const api = (query, dono) => pede(`/api/pasta-fotos?${query}`, dono);

describe('GET /api/pasta-fotos', () => {
  it('só o dono, e sem sessão nem chega ao Drive', async () => {
    expect((await api('slug=formatura', false)).status).toBe(401);
    expect(chamadas).toBe(0);
  });

  it('as fotos da pasta e das subpastas, sem vídeo nem oculta, e sem cache', async () => {
    const r = await api('slug=formatura');
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    const j = await r.json();
    expect(j.fotos.map(f => f.id).sort()).toEqual(['FOTO_A1_000001', 'FOTO_N1_000001']);
    expect(j.fotos.find(f => f.id === 'FOTO_N1_000001').nome).toBe('Noite');
    expect(j).toMatchObject({ total: 2, proximo: null, caps: [] });
  });

  it('a chave de cada foto abre a miniatura, e sem ela é 404', async () => {
    const { fotos } = await (await api('slug=formatura')).json();
    expect((await pede(`/f/${fotos[0].id}/400?k=${fotos[0].k}`, false)).status).toBe(200);
    expect((await pede(`/f/${fotos[0].id}/400?k=formatura.errada`, false)).status).toBe(404);
  });

  it('abrir de novo não relê o Drive', async () => {
    await api('slug=formatura');
    const antes = chamadas;
    await api('slug=formatura');
    expect(chamadas).toBe(antes);
  });

  it('pasta grande vem em partes, sem repetir nem pular', async () => {
    const n = PASTA_FOTOS_POR_VEZ + 5;
    arvore[RAIZ] = Array.from({ length: n }, (_, i) => foto(`FOTO_G_${String(i).padStart(8, '0')}`, `${i}.jpg`));
    const a = await (await api('slug=formatura')).json();
    const b = await (await api(`slug=formatura&de=${a.proximo}`)).json();
    expect([a.fotos.length, a.proximo, b.fotos.length, b.proximo]).toEqual([PASTA_FOTOS_POR_VEZ, PASTA_FOTOS_POR_VEZ, 5, null]);
    expect(new Set([...a.fotos, ...b.fotos].map(f => f.id)).size).toBe(n);
  });

  it('por capítulos: primeiro a lista deles, depois as fotos do escolhido; inventado é 404', async () => {
    await saveEvents(env, [{ ...BASE, galeriaCapitulos: true }]);
    limpaCacheDrive();
    const j = await (await api('slug=formatura')).json();
    expect(j).toMatchObject({ caps: [{ slug: 'noite', nome: 'Noite' }], fotos: [], total: 0 });
    expect((await (await api('slug=formatura&cap=noite')).json()).fotos.map(f => f.id)).toEqual(['FOTO_N1_000001']);
    expect((await api('slug=formatura&cap=nao-existe')).status).toBe(404);
    expect((await api('slug=formatura&cap=../x')).status).toBe(400);
  });

  it('projeto desconhecido é 404; pasta que o Drive não abre é 502 com a explicação', async () => {
    expect((await api('slug=nao-existe')).status).toBe(404);
    delete arvore[RAIZ];
    limpaCacheDrive();
    const r = await api('slug=formatura');
    expect(r.status).toBe(502);
    expect((await r.json()).error).toBeTruthy();
  });
});

describe('o painel', () => {
  it('tem o botão, chama a API e grava o mesmo endereço de um link colado', () => {
    const html = dashboardHTML([BASE], [], 'NONCE');
    for (const trecho of ['data-onclick="escolheDoDrive"', "case 'escolheDoDrive'", '/api/pasta-fotos?slug=', "return 'https://lh3.googleusercontent.com/d/' + id"]) expect(html).toContain(trecho);
  });
});
