// A busca pelo rosto dentro do evento só para aprovados (v6.3.0):
//  - só quem tem o cookie de acesso (ou o dono, ou a editora) busca;
//  - a festa tem coleção própria: a busca do álbum oficial nunca mostra foto
//    da festa, e a da festa nunca mostra foto do álbum;
//  - quem saiu da busca do álbum também fica fora da festa (a marca é
//    conferida na coleção do pai), e sair em um sai dos dois.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker, { mintFormToken } from '../src/index.js';
import { colecoes, MARCA_SAIU } from '../src/rosto.js';
import { cookieDeAcesso, esqueceCancelados } from '../src/acesso.js';
import { saveEvents } from '../src/utils.js';
import { withDurableObjects } from './helpers/do.js';
import { rekognitionFalsa } from './helpers/rekognition.js';

const SITE = 'https://fotos.lucafchala.com';
const SEGREDO = 's'.repeat(48);
const ALBUM = {
  id: '1', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', galeriaCapitulos: true, buscaRosto: true, visible: true, comingSoon: false,
  driveUrl: 'https://drive.google.com/drive/folders/RAIZ_DO_ALBUM_01',
};
const FESTA = {
  id: '2', slug: 'festa-de-teste', title: 'Festa de formatura', accessType: 'aprovacao', albumPai: 'entrenos2026', galeriaCapitulos: true, buscaRosto: true,
  visible: true, comingSoon: false, driveUrl: 'https://drive.google.com/drive/folders/PASTA_DA_FESTA_1',
};
const DA_FESTA = colecoes(FESTA.slug);
const DO_ALBUM = colecoes(ALBUM.slug);
const selfie = (/** @type {string} */ letra) => '/9j/' + letra.repeat(196);
const ctx = { waitUntil() {} };

/** KV de mentira com metadados e lista por prefixo (as saídas usam). */
function kv() {
  /** @type {Map<string, { v: string, m?: any }>} */
  const m = new Map();
  return {
    m,
    async get(/** @type {string} */ k) { return m.has(k) ? /** @type {any} */ (m.get(k)).v : null; },
    async getWithMetadata(/** @type {string} */ k) { const x = m.get(k); return { value: x ? x.v : null, metadata: x ? x.m ?? null : null }; },
    async put(/** @type {string} */ k, /** @type {string} */ v, /** @type {any} */ o = {}) { m.set(k, { v, m: o.metadata }); },
    async delete(/** @type {string} */ k) { m.delete(k); },
    async list(/** @type {{ prefix?: string }} */ o = {}) {
      return { keys: [...m.keys()].filter(k => k.startsWith(o.prefix || '')).sort().map(name => ({ name, metadata: /** @type {any} */ (m.get(name)).m })), list_complete: true, cursor: null };
    },
  };
}

/** @type {any} */ let env;
/** @type {ReturnType<typeof rekognitionFalsa>} */ let aws;
/** @type {string} */ let acesso;

beforeEach(async () => {
  esqueceCancelados();
  aws = rekognitionFalsa();
  for (const l of 'ABZ') aws.imagem(selfie(l), l === 'Z' ? [] : [`pessoa-${l}`]);
  aws.semeia(DO_ALBUM.principal, 'cap:FOTO_DO_ALBUM_0001', ['pessoa-A', 'pessoa-B']);
  aws.semeia(DA_FESTA.principal, 'cap:FOTO_DA_FESTA_0001', ['pessoa-A', 'pessoa-B']);
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input, /** @type {any} */ init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.host === 'challenges.cloudflare.com') return Response.json({ success: true });
    if (url.host === 'api.resend.com') return Response.json({ id: 'x' });
    return aws.atende(input, init) || new Response('nao esperado', { status: 599 });
  }));
  env = withDurableObjects({ FOTOS: kv(), TURNSTILE_SECRET_KEY: 'ts', SIGNING_SECRET: SEGREDO, AWS_ACCESS_KEY_ID: 'AKIDTESTE', AWS_SECRET_ACCESS_KEY: 'segredo' });
  await saveEvents(env, [structuredClone(ALBUM), structuredClone(FESTA)]);
  acesso = (await cookieDeAcesso(SEGREDO, /** @type {any} */ (FESTA), { pessoa: 'a'.repeat(16), aparelho: 'b'.repeat(16) })).split(';')[0];
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** @param {string} slug @param {string} letra @param {'buscar' | 'sair'} acao @param {string} [cookie] */
async function rosto(slug, letra, acao, cookie = '') {
  const corpo = { slug, imagem: selfie(letra), aceite: true, turnstileToken: 'tok', company_website: '', form_token: await mintFormToken(env, 'busca-rosto', { preAged: true }) };
  /** @type {Record<string, string>} */
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' };
  if (cookie) headers.Cookie = cookie;
  return worker.fetch(new Request(`${SITE}/api/rosto/${acao}`, { method: 'POST', headers, body: JSON.stringify(corpo) }), env, ctx);
}
const marcas = (/** @type {string} */ colecao) => /** @type {any[]} */ (aws.rostos(colecao) || []).filter(f => f.ext === MARCA_SAIU);

describe('a busca pelo rosto na festa', () => {
  it('sem o cookie de acesso: 404, e a AWS nem é chamada', async () => {
    expect((await rosto(FESTA.slug, 'A', 'buscar')).status).toBe(404);
    expect((await rosto(FESTA.slug, 'A', 'sair')).status).toBe(404);
    expect(aws.chamadas).toEqual([]);
  });

  it('com o cookie: acha as fotos DA FESTA, e nenhuma do álbum', async () => {
    const r = await rosto(FESTA.slug, 'A', 'buscar', acesso);
    expect(r.status).toBe(200);
    const corpo = await r.json();
    expect(corpo.saiu).toBe(false);
    expect(JSON.stringify(corpo)).toContain('FOTO_DA_FESTA_0001');
    expect(JSON.stringify(corpo)).not.toContain('FOTO_DO_ALBUM');
    // A busca do álbum, por sua vez, não lê a coleção da festa.
    await rosto(ALBUM.slug, 'A', 'buscar');
    expect(aws.chamadas.filter(c => c.op === 'SearchFacesByImage' && c.corpo.CollectionId === DA_FESTA.principal)).toHaveLength(1);
  });

  it('quem saiu da busca do álbum não é achado na festa', async () => {
    aws.semeia(DO_ALBUM.principal, MARCA_SAIU, ['pessoa-A']);
    const a = await (await rosto(FESTA.slug, 'A', 'buscar', acesso)).json();
    expect(a).toMatchObject({ saiu: true, resultados: [] });
    const b = await (await rosto(FESTA.slug, 'B', 'buscar', acesso)).json();
    expect(b.saiu).toBe(false);
    expect(JSON.stringify(b)).toContain('FOTO_DA_FESTA_0001');
  });

  it('sair na festa sai dos dois índices (festa e álbum)', async () => {
    expect((await rosto(FESTA.slug, 'A', 'sair', acesso)).status).toBe(200);
    expect(marcas(DA_FESTA.principal)).toHaveLength(1);
    expect(marcas(DO_ALBUM.principal)).toHaveLength(1);
    expect((await (await rosto(ALBUM.slug, 'A', 'buscar')).json()).saiu).toBe(true);
  });

  it('sair no álbum sai da festa também', async () => {
    expect((await rosto(ALBUM.slug, 'B', 'sair')).status).toBe(200);
    expect(marcas(DO_ALBUM.principal)).toHaveLength(1);
    expect(marcas(DA_FESTA.principal)).toHaveLength(1);
  });

  it('sem rosto na selfie da festa: 422', async () => {
    expect((await rosto(FESTA.slug, 'Z', 'buscar', acesso)).status).toBe(422);
  });
});
