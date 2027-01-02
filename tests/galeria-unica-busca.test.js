// Busca pelo rosto e nas fotos na galeria de PÁGINA ÚNICA (6.5.0). Até aqui só
// o índice dos capítulos as tinha, e um projeto de um evento só (a festa de
// formatura, que o dono quer numa galeria só) ficava sem elas. O que estes
// testes prendem:
//  1. a página: botão, diálogo, resultados e os dados da busca, com o evento
//     único (cap '') nomeado pelo título; nada disso em capítulo, em álbum
//     restrito ou sem fotos; o campo-isca não se repete;
//  2. o servidor: o token da busca só sai quando ela vale (busca ligada e as
//     chaves da AWS), e a página de um capítulo não o recebe.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { galeriaHTML } from '../src/ui/galeria.js';
import { limpaCacheDrive } from '../src/drive.js';
import { saveEvents } from '../src/projetos.js';
import { HONEYPOT_FIELD } from '../src/security.js';
import { withDurableObjects } from './helpers/do.js';
import { SCRIPTS } from '../src/content/min.js';
import { d1Sqlite } from './helpers/d1.js';

const SITE = 'https://fotos.lucafchala.com';
const RAIZ = 'RAIZUNICA_PASTA01';
const EVENTO = { id: '1', slug: 'festa', title: 'Festa', accessType: 'public', buscaRosto: true, buscaTexto: true, driveUrl: `https://drive.google.com/drive/folders/${RAIZ}` };
const LISTAGEM = {
  v: 2, pasta: RAIZ, em: '2026-12-13T03:00:00.000Z', truncada: false, total: 2, videos: 0, outros: 0, rk: {},
  aut: ['Luca F. Chala'],
  secoes: [{ nome: '', caminho: '', fotos: [['FOTO_UNICA_000001', 3000, 2000, 'IMG_1.JPG', 1000, 0, 20261212220000], ['FOTO_UNICA_000002', 3000, 2000, 'IMG_2.JPG', 1000, 0, 20261212220100]] }],
};
const dadosDe = (h, id) => JSON.parse(/** @type {RegExpMatchArray} */ (h.match(new RegExp(`<script type="application/json" id="${id}" nonce="N">(.*?)</script>`)))[1]);

describe('galeriaHTML de página única', () => {
  /** @param {Record<string, any>} [o] */
  const pagina = (o = {}) => galeriaHTML({ event: /** @type {any} */ ({ ...EVENTO, ...(o.ev || {}) }), listagem: /** @type {any} */ ('listagem' in o ? o.listagem : LISTAGEM), erro: null, nonce: 'N', dono: false, formToken: 'FT', rosto: 'rosto' in o ? o.rosto : { token: 'TOK', idx: 7 }, busca: 'busca' in o ? o.busca : true, ...(o.capitulo ? { capitulo: o.capitulo, capituloNome: o.capitulo.nome } : {}) });

  it('com as buscas valendo: botão, diálogo, resultados e os dados, com o evento único nomeado pelo título', () => {
    const h = pagina();
    expect(h).toContain('id="rs-abrir" hidden>Achar minhas fotos pelo rosto</button>');
    expect(h).toContain('<dialog class="rs" id="rs"');
    expect(h).toContain('id="rs-res"');
    expect(dadosDe(h, 'rs-dados')).toMatchObject({ slug: 'festa', token: 'TOK', idx: 7, base: '/galeria/festa', caps: { '': 'Festa' }, ordem: [''] });
    expect(h).toContain('id="bf-form"');
    expect(dadosDe(h, 'bf-dados')).toEqual({ slug: 'festa', base: '/galeria/festa', caps: { '': 'Festa' }, ordem: [''] });
    expect(h).toContain(SCRIPTS.visor.path);
    // Os resultados ficam logo abaixo do cabeçalho, não depois de todas as fotos.
    expect(h.indexOf('id="rs-res"')).toBeLessThan(h.indexOf('<main id="g-main"'));
  });

  it('o campo-isca não se repete: a busca usa o do pedido de remoção', () => {
    const h = pagina();
    expect(h.split(`id="${HONEYPOT_FIELD}"`).length - 1).toBe(1);
  });

  it('nada disso na página de um capítulo, em álbum restrito, sem fotos ou sem a busca', () => {
    const casos = [
      pagina({ capitulo: { slug: 'pista', nome: 'Pista', anterior: null, proximo: null } }),
      pagina({ ev: { accessType: 'family' } }),
      pagina({ listagem: { ...LISTAGEM, total: 0, secoes: [] } }),
      pagina({ rosto: null, busca: false }),
    ];
    for (const h of casos) {
      expect(h).not.toContain('rs-abrir');
      expect(h).not.toContain('id="rs-dados"');
      expect(h).not.toContain('id="bf-dados"');
    }
  });

  it('os scripts da busca não usam nada que um template literal estragaria', () => {
    const h = pagina();
    for (const id of ['rs-dados', 'bf-dados']) {
      const m = h.match(new RegExp(`<script nonce="N">(\\(function \\(\\) \\{\\n {2}var el = document\\.getElementById\\('${id}'\\)[\\s\\S]*?)</script>`));
      expect(m, id).toBeTruthy();
      expect(() => new Function(/** @type {RegExpMatchArray} */ (m)[1])).not.toThrow();
    }
  });
});

describe('o servidor', () => {
  /** @type {any} */ let env;
  const arq = (id, nome) => ({ id, name: nome, mimeType: 'image/jpeg', size: '1000', imageMediaMetadata: { width: 3000, height: 2000, time: '2026:12:12 22:00:00' } });
  function kv() {
    const store = new Map();
    return { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); }, async list() { return { keys: [], list_complete: true, cursor: null }; } };
  }
  beforeEach(() => {
    limpaCacheDrive();
    vi.stubGlobal('fetch', vi.fn(async input => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      if (url.pathname === '/drive/v3/files') {
        const q = url.searchParams.get('q') || '';
        if (q.includes("mimeType = 'application/vnd.google-apps.folder'")) return Response.json({ files: [] });
        return Response.json({ files: q.startsWith(`'${RAIZ}'`) ? [arq('FOTO_UNICA_000001', 'IMG_1.JPG'), arq('FOTO_UNICA_000002', 'IMG_2.JPG')] : [] });
      }
      return new Response('nao esperado', { status: 599 });
    }));
    // A busca nas fotos lê o D1 (buscaTextoAtiva pede CONSENT_DB).
    env = withDurableObjects({ FOTOS: kv(), CONSENT_DB: d1Sqlite(), GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste123', SIGNING_SECRET: 's'.repeat(48), AWS_ACCESS_KEY_ID: 'AKIDTESTE', AWS_SECRET_ACCESS_KEY: 'segredo' });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  const abre = async () => {
    const r = await worker.fetch(new Request(`${SITE}/galeria/festa`, { headers: { 'CF-Connecting-IP': '203.0.113.9' } }), env, { waitUntil() {} });
    expect(r.status).toBe(200);
    return r.text();
  };

  it('a galeria de página única entrega o token da busca pelo rosto e a busca nas fotos', async () => {
    await saveEvents(env, [structuredClone(EVENTO)]);
    const h = await abre();
    expect(h).toContain('id="rs-abrir"');
    expect(dadosDe(h.replaceAll(/nonce="[^"]+"/g, 'nonce="N"'), 'rs-dados').token).toMatch(/\S{20,}/);
    expect(h).toContain('id="bf-dados"');
  });

  it('sem as chaves da AWS ou com a busca desligada, nem botão nem token', async () => {
    await saveEvents(env, [{ ...structuredClone(EVENTO), buscaRosto: false, buscaTexto: false }]);
    let h = await abre();
    expect(h).not.toContain('rs-abrir');
    expect(h).not.toContain('id="bf-dados"');
    await saveEvents(env, [structuredClone(EVENTO)]);
    delete env.AWS_ACCESS_KEY_ID;
    limpaCacheDrive();
    h = await abre();
    expect(h).not.toContain('rs-abrir');
  });
});
