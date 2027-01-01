// Foto oculta que também é "Foto de capa" (6.13.1). Ocultar é o que o dono faz
// quando alguém pede para tirar uma foto: ela não pode seguir de capa em lugar
// nenhum que o público veja. Cada superfície é aberta pelo Worker duas vezes:
// sem a foto oculta (prova que o teste enxerga a foto ali) e com ela oculta.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { saveEvents } from '../src/projetos.js';
import { bumpCounter } from '../src/contadores.js';
import { limpaCacheDrive } from '../src/drive.js';
import { withDurableObjects } from './helpers/do.js';

const SITE = 'https://fotos.lucafchala.com';
const TOKEN = 'e'.repeat(64);
const LH3 = 'https://lh3.googleusercontent.com/d/';
const RAIZ = 'RAIZ_PASTA_0001';
const CAP = 'CAPA_PASTA_0001';
const VAZIO = 'CAPV_PASTA_0001';
const OCULTA = 'FOTO_OCULTA_0001';
const OUTRA = 'FOTO_OUTRA_00002';
const DO_ALBUM = 'FOTO_ALBUM_00003';

const pasta = (/** @type {string} */ id, /** @type {string} */ name) => ({ id, name, mimeType: 'application/vnd.google-apps.folder' });
const arq = (/** @type {string} */ id) => ({ id, name: `${id}.jpg`, mimeType: 'image/jpeg', size: '1000', imageMediaMetadata: { width: 3000, height: 2000 } });
/** @type {Record<string, any[]>} */
let arvore;

const BASE = {
  id: '1', slug: 'formatura', title: 'Formatura', date: '2026-09-20', accessType: 'public', visible: true,
  driveUrl: `https://drive.google.com/drive/folders/${RAIZ}`,
  photos: [LH3 + OCULTA, LH3 + OUTRA], thumbnailUrl: LH3 + OCULTA, photoAlts: ['alt da oculta', 'alt da outra'],
};

function fakeKV(/** @type {Record<string, string>} */ inicial = {}) {
  const store = new Map(Object.entries(inicial));
  return {
    async get(/** @type {string} */ k) { return store.has(k) ? store.get(k) : null; },
    async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); },
    async delete(/** @type {string} */ k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true, cursor: null }; },
  };
}

/** @type {any} */
let env;
/** @type {Promise<any>[]} */
let pend;

beforeEach(() => {
  limpaCacheDrive();
  pend = [];
  arvore = { [RAIZ]: [arq(OCULTA), arq(OUTRA), arq(DO_ALBUM)] };
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.pathname === '/drive/v3/files') {
      const q = url.searchParams.get('q') || '';
      const id = q.match(/^'([^']+)' in parents/)?.[1] || '';
      const soPastas = q.includes("mimeType = 'application/vnd.google-apps.folder'");
      return Response.json({ files: (arvore[id] || []).filter(f => !soPastas || f.mimeType.endsWith('.folder')) });
    }
    return new Response('nao esperado', { status: 599 });
  }));
  env = withDurableObjects({
    FOTOS: fakeKV({ [`admin_session:${TOKEN}`]: JSON.stringify({ createdAt: Date.now() }) }),
    GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste123',
    SIGNING_SECRET: 's'.repeat(48),
    ADMIN_PASSWORD: 'uma-senha-de-teste-comprida',
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** @param {string} path @param {any[]} eventos @param {boolean} [dono] */
async function abre(path, eventos, dono = false) {
  await saveEvents(env, structuredClone(eventos));
  const res = await worker.fetch(new Request(SITE + path, { headers: dono ? { Cookie: `__Host-session=${TOKEN}` } : {} }), env, /** @type {any} */ ({ waitUntil: (/** @type {Promise<any>} */ p) => { pend.push(p); } }));
  const corpo = (await res.text()).replace(/&amp;/g, '&');
  await Promise.all(pend.splice(0));
  expect(res.status, path).toBe(200);
  return corpo;
}
// Resposta curta quando falha: `toContain` numa página imprime a página inteira.
const tem = (/** @type {string} */ h, /** @type {string} */ texto) => h.includes(texto);
const og = (/** @type {string} */ h) => (h.match(/<meta property="og:image" content="([^"]*)"/) || [])[1] || '';
/** Tira o que muda a cada pedido (nonces e assinaturas de formulário). */
const semSorteio = (/** @type {string} */ h) => h.replace(/[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_.-]{16,}/g, 'T').replace(/nonce="[^"]+"/g, 'nonce');

const EM_ESPERA = { comingSoon: true, lancarEm: '2099-12-20T23:00:00.000Z', lancarContagem: true };
const POR_CAPITULOS = { galeriaCapitulos: true };
/** Superfície → [caminho, o que muda no evento, a capa que assume o lugar]. */
const SUPERFICIES = /** @type {[string, string, any, string][]} */ ([
  ['home: o cartão, o superdestaque e o og:image', '/', { pinned: true }, OUTRA],
  ['home: o cartão "Em breve" (borrado)', '/', { comingSoon: true }, OUTRA],
  ['home: destaque máximo (cartão grande)', '/', { destaqueMaximo: true }, OUTRA],
  ['home: destaque máximo, só com capa de evento escolhida', '/', { destaqueMaximo: true, galeriaAbertura: 'Oi, turma.', thumbnailUrl: '', photos: [], capasEventos: { a: OCULTA, b: OUTRA } }, OUTRA],
  ['home: álbum com abertura, sem miniatura', '/', { galeriaAbertura: 'Oi, turma.', thumbnailUrl: '' }, OUTRA],
  ['home: álbum com abertura, só com capa de evento escolhida', '/', { galeriaAbertura: 'Oi, turma.', thumbnailUrl: '', photos: [], capasEventos: { a: OCULTA, b: OUTRA } }, OUTRA],
  ['página do projeto: carrossel, visualizador, og:image e JSON-LD', '/formatura', {}, OUTRA],
  ['página do projeto "Em breve"', '/formatura', { comingSoon: true }, OUTRA],
  ['espera do lançamento', '/formatura', EM_ESPERA, OUTRA],
  ['galeria de página única: og:image e JSON-LD', '/galeria/formatura', {}, OUTRA],
  ['índice de capítulos: og:image', '/galeria/formatura', POR_CAPITULOS, OUTRA],
  ['abertura do álbum: mosaico e og:image', '/galeria/formatura', { ...POR_CAPITULOS, galeriaAbertura: 'Oi, turma.' }, OUTRA],
  ['capítulo sem foto: og:image', '/galeria/formatura/vazio', POR_CAPITULOS, OUTRA],
]);

describe('foto oculta não aparece de capa para o público', () => {
  for (const [nome, path, extra, assume] of SUPERFICIES) {
    it(nome, async () => {
      if (extra.galeriaCapitulos) arvore = { [RAIZ]: [pasta(CAP, 'Evento A'), pasta(VAZIO, 'Vazio')], [CAP]: [arq(DO_ALBUM)], [VAZIO]: [] };
      const ev = { ...BASE, ...extra };
      expect(tem(await abre(path, [ev]), OCULTA), 'sem ocultar, a foto está nesta página').toBe(true);
      limpaCacheDrive();
      const h = await abre(path, [{ ...ev, fotosOcultas: [OCULTA] }]);
      expect(tem(h, OCULTA)).toBe(false);
      expect(tem(h, assume), 'a próxima capa assume').toBe(true);
    });
  }

  it('sem capa sobrando, a página é a de um projeto sem capa', async () => {
    // Relógio parado: os tokens da página levam o segundo em que saíram.
    vi.useFakeTimers({ toFake: ['Date'] });
    const so = { ...BASE, photos: [LH3 + OCULTA], photoAlts: [], fotosOcultas: [OCULTA] };
    const sem = { ...so, photos: [], thumbnailUrl: '' };
    for (const [path, extra] of /** @type {[string, any][]} */ ([['/', {}], ['/', { destaqueMaximo: true }], ['/formatura', {}], ['/formatura', { comingSoon: true }], ['/galeria/formatura', {}]])) {
      const h = semSorteio(await abre(path, [{ ...so, ...extra }]));
      expect(tem(h, OCULTA), path).toBe(false);
      expect(h === semSorteio(await abre(path, [{ ...sem, ...extra }])), path).toBe(true);
    }
  });

  it('registro antigo, só com a miniatura: ela sai', async () => {
    for (const path of ['/', '/formatura']) {
      expect(tem(await abre(path, [{ ...BASE, photos: [], fotosOcultas: [OCULTA] }]), OCULTA), path).toBe(false);
    }
  });

  it('o endereço da capa em outro formato (http, link do Drive) também é reconhecido', async () => {
    for (const url of [`http://lh3.googleusercontent.com/d/${OCULTA}=w800`, `https://drive.google.com/file/d/${OCULTA}/view?usp=sharing`, `https://drive.google.com/thumbnail?id=${OCULTA}&sz=w800`, `https://drive.google.com/file/u/0/d/${OCULTA}/view`]) {
      expect(tem(await abre('/formatura', [{ ...BASE, photos: [url, LH3 + OUTRA], thumbnailUrl: url, fotosOcultas: [OCULTA] }]), OCULTA), url).toBe(false);
    }
  });

  it('o texto alternativo continua com a foto certa', async () => {
    const h = await abre('/formatura', [{ ...BASE, fotosOcultas: [OCULTA] }]);
    expect(tem(h, 'alt="alt da outra"')).toBe(true);
    expect(tem(h, 'alt da oculta')).toBe(false);
  });

  it('o og:image do projeto passa à próxima capa, e a foto volta se for mostrada de novo', async () => {
    expect(og(await abre('/formatura', [{ ...BASE, fotosOcultas: [OCULTA] }]))).toMatch(new RegExp(`/f/${OUTRA}/og\\?k=formatura\\.[\\w-]+$`));
    expect(og(await abre('/formatura', [{ ...BASE, fotosOcultas: [] }]))).toMatch(new RegExp(`/f/${OCULTA}/og\\?k=formatura\\.[\\w-]+$`));
  });

  it('o relatório para o cliente não leva a foto oculta, nem de capa nem entre as mais baixadas', async () => {
    for (const id of [OCULTA, OCULTA, OUTRA]) await bumpCounter(env, /** @type {any} */ (null), 'baixar_max:formatura', 1, { slug: 'formatura', id });
    expect(tem(await abre('/dashboard/relatorio/formatura', [BASE], true), OCULTA)).toBe(true);
    const h = await abre('/dashboard/relatorio/formatura', [{ ...BASE, fotosOcultas: [OCULTA] }], true);
    expect(tem(h, OCULTA)).toBe(false);
    expect(tem(h, OUTRA)).toBe(true);
  });

  it('o que nunca levou a capa continua sem ela: /api/recentes, /api/destaque, sitemaps e a faixa das outras páginas', async () => {
    const ev = { ...BASE, destaqueMaximo: true, fotosOcultas: [OCULTA] };
    for (const path of ['/api/recentes', '/api/destaque', '/destaque.js', '/sitemap.xml', '/sitemap-galeria-formatura.xml', '/suporte', '/llms.txt']) {
      expect(tem(await abre(path, [ev]), OCULTA), path).toBe(false);
    }
  });

  it('o painel do dono continua mostrando a capa que ele escolheu', async () => {
    expect(tem(await abre('/dashboard', [{ ...BASE, fotosOcultas: [OCULTA] }], true), LH3 + OCULTA)).toBe(true);
  });
});
