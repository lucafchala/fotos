// A busca pelo rosto em ETAPAS (servidor): a 1ª selfie procura sozinha; a
// próxima só entra se o que já se achou é pouco (ROSTO_ETAPAS_MINIMO) ou se a
// 1ª não tinha rosto. Estes testes prendem:
//  1. para cedo com ≥ ROSTO_ETAPAS_MINIMO fotos (uma chamada à AWS, uma ficha);
//  2. segue com menos (a 2ª selfie, com as fichas dela), e a união não repete foto;
//  3. a 1ª sem rosto manda a 2ª, e o que achar vale;
//  4. sem ficha para a etapa extra (IP ou teto global): devolve o que já achou,
//     sem 429, e devolve a ficha do IP que a etapa não usou;
//  5. as fichas contam por etapa (não por selfie enviada de uma vez).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker, { mintFormToken } from '../src/index.js';
import { saveEvents } from '../src/projetos.js';
import { ROSTO_BUSCA_IP_BUCKET, ROSTO_BUSCA_GLOBAL_BUCKET, ROSTO_ETAPAS_MINIMO } from '../src/config.js';

// n ids de foto no formato dos testes (FOTO_ + 8 letras + 2 dígitos).
const fotos = (/** @type {string} */ l, /** @type {number} */ n) => Array.from({ length: n }, (_, i) => `FOTO_${l.repeat(8)}${String(i + 1).padStart(2, '0')}`);
import { precisaOutraEtapa } from '../src/rosto.js';
import { withDurableObjects } from './helpers/do.js';

const SITE = 'https://fotos.lucafchala.com';
const IP = '203.0.113.9';
const EVENTO = { id: '1', slug: 'album', title: 'Álbum', accessType: 'public', galeriaCapitulos: true, buscaRosto: true, driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001' };
const ctx = { waitUntil() {} };
const GLOBAL = 'rosto-buscar-global:global';
const DO_IP = `rosto-buscar:${IP}`;
// Quatro selfies distintas, todas com a forma de um JPEG em base64 aceita.
const S = { A: '/9j/' + 'A'.repeat(196), B: '/9j/' + 'B'.repeat(196), C: '/9j/' + 'C'.repeat(196) };
const SEM_ROSTO = 'sem-rosto';

function kv() {
  const store = new Map();
  return { async get(/** @type {string} */ k) { return store.has(k) ? store.get(k) : null; }, async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); },
    async delete(/** @type {string} */ k) { store.delete(k); }, async list() { return { keys: [], list_complete: true, cursor: null }; } };
}

/** O que a AWS devolve para cada selfie: a lista de ids de fotos, ou SEM_ROSTO. @type {Record<string, string[] | typeof SEM_ROSTO>} */
let porSelfie;
let awsChamadas;
/** @type {any} */ let env;

beforeEach(async () => {
  porSelfie = {};
  awsChamadas = 0;
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input, /** @type {any} */ init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.host === 'challenges.cloudflare.com') {
      return Response.json({ success: true });
    }
    if (url.host === 'rekognition.sa-east-1.amazonaws.com') {
      awsChamadas++;
      const corpo = JSON.parse(String(init.body));
      const dona = Object.keys(S).find(k => S[/** @type {keyof typeof S} */ (k)] === corpo.Image.Bytes);
      const resp = dona ? porSelfie[dona] : undefined;
      if (resp === SEM_ROSTO) return new Response(JSON.stringify({ __type: 'InvalidParameterException', message: 'no face' }), { status: 400 });
      const ids = resp || [];
      return Response.json({ FaceMatches: ids.map(id => ({ Similarity: 90, Face: { FaceId: `face-${id}`, ExternalImageId: `a:${id}` } })) });
    }
    return new Response('nao esperado', { status: 599 });
  }));
  env = withDurableObjects({ FOTOS: kv(), TURNSTILE_SECRET_KEY: 'ts', SIGNING_SECRET: 's'.repeat(48), AWS_ACCESS_KEY_ID: 'AKIDTESTE', AWS_SECRET_ACCESS_KEY: 'segredo' });
  await saveEvents(env, [structuredClone(EVENTO)]);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** @param {string[]} selfies */
async function busca(selfies) {
  const corpo = { slug: 'album', imagens: selfies, aceite: true, turnstileToken: `tok-${Math.random()}`, company_website: '', form_token: await mintFormToken(env, 'busca-rosto', { preAged: true }) };
  return worker.fetch(new Request(SITE + '/api/rosto/buscar', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': IP }, body: JSON.stringify(corpo) }), env, ctx);
}
/** As fichas que restam num balde (o registro do Durable Object), ou a capacidade se ele nem nasceu. */
function fichas(/** @type {string} */ nome, /** @type {number} */ capacidade) {
  const obj = env.RATELIMIT._instances.get(nome);
  const b = obj ? obj.ctx.storage._map.get('b') : null;
  return b ? Math.round(b.fichas) : capacidade;
}
/** Deixa um balde com N fichas (depois de a busca já tê-lo criado). */
async function deixa(/** @type {string} */ nome, /** @type {number} */ n) {
  const obj = env.RATELIMIT._instances.get(nome);
  const b = obj.ctx.storage._map.get('b');
  obj.ctx.storage._map.set('b', { ...b, fichas: n });
}
const CHEIO_IP = ROSTO_BUSCA_IP_BUCKET.capacity;
const CHEIO_GLOBAL = ROSTO_BUSCA_GLOBAL_BUCKET.capacity;

describe('precisaOutraEtapa: quando a próxima selfie entra', () => {
  const ok = (/** @type {number} */ n) => ({ tipo: /** @type {const} */ ('ok'), resultados: Array.from({ length: n }, (_, i) => ({ cap: 'a', id: `FOTO_X${i}`, sim: 90 })) });
  it('para cedo com ROSTO_ETAPAS_MINIMO fotos', () => {
    expect(precisaOutraEtapa(ok(ROSTO_ETAPAS_MINIMO), ok(ROSTO_ETAPAS_MINIMO))).toBe(false);
  });
  it('segue com menos fotos que o mínimo', () => {
    expect(precisaOutraEtapa(ok(ROSTO_ETAPAS_MINIMO - 1), ok(ROSTO_ETAPAS_MINIMO - 1))).toBe(true);
  });
  it('segue quando a 1ª selfie não tem rosto, mesmo com fotos achadas', () => {
    expect(precisaOutraEtapa(ok(9), { tipo: 'sem-rosto' })).toBe(true);
  });
  it('não segue quando alguém saiu ou não há índice', () => {
    expect(precisaOutraEtapa({ tipo: 'saiu' }, ok(0))).toBe(false);
    expect(precisaOutraEtapa({ tipo: 'sem-indice' }, { tipo: 'sem-indice' })).toBe(false);
  });
});

describe('a busca em etapas no servidor', () => {
  it('1ª selfie com fotos suficientes: para cedo, uma chamada e uma ficha de cada balde', async () => {
    porSelfie = { A: fotos('A', ROSTO_ETAPAS_MINIMO), B: ['FOTO_BBBBBBBB01'] };
    const res = await busca([S.A, S.B]);
    expect(res.status).toBe(200);
    expect((await res.json()).resultados).toHaveLength(ROSTO_ETAPAS_MINIMO);
    expect(awsChamadas).toBe(1);
    expect(fichas(DO_IP, CHEIO_IP)).toBe(CHEIO_IP - 1);
    expect(fichas(GLOBAL, CHEIO_GLOBAL)).toBe(CHEIO_GLOBAL - 1);
  });

  it('1ª com pouco: segue para a 2ª selfie e une sem repetir foto; uma ficha por etapa', async () => {
    porSelfie = { A: ['FOTO_AAAAAAAA01', 'FOTO_AAAAAAAA02'], B: ['FOTO_AAAAAAAA02', ...fotos('B', ROSTO_ETAPAS_MINIMO)] };
    const res = await busca([S.A, S.B, S.C]);
    const j = await res.json();
    expect(res.status).toBe(200);
    expect(j.resultados.map((/** @type {{id: string}} */ r) => r.id).sort()).toEqual(['FOTO_AAAAAAAA01', 'FOTO_AAAAAAAA02', ...fotos('B', ROSTO_ETAPAS_MINIMO)].sort());
    expect(awsChamadas).toBe(2);
    expect(fichas(DO_IP, CHEIO_IP)).toBe(CHEIO_IP - 2);
    expect(fichas(GLOBAL, CHEIO_GLOBAL)).toBe(CHEIO_GLOBAL - 2);
  });

  it('1ª sem rosto: a 2ª selfie é procurada e o que achar vale', async () => {
    porSelfie = { A: SEM_ROSTO, B: ['FOTO_BBBBBBBB01', 'FOTO_BBBBBBBB02'] };
    const res = await busca([S.A, S.B]);
    expect(res.status).toBe(200);
    expect((await res.json()).resultados).toHaveLength(2);
    expect(awsChamadas).toBe(2);
    expect(fichas(DO_IP, CHEIO_IP)).toBe(CHEIO_IP - 2);
  });

  it('ainda pouco depois da 2ª: vai à 3ª, e para no máximo de três', async () => {
    porSelfie = { A: ['FOTO_AAAAAAAA01'], B: ['FOTO_BBBBBBBB01'], C: ['FOTO_CCCCCCCC01'] };
    const res = await busca([S.A, S.B, S.C]);
    expect((await res.json()).resultados).toHaveLength(3);
    expect(awsChamadas).toBe(3);
    expect(fichas(DO_IP, CHEIO_IP)).toBe(CHEIO_IP - 3);
    expect(fichas(GLOBAL, CHEIO_GLOBAL)).toBe(CHEIO_GLOBAL - 3);
  });

  it('sem ficha do IP para a etapa extra: devolve o que já achou, sem 429', async () => {
    porSelfie = { A: ['FOTO_AAAAAAAA01', 'FOTO_AAAAAAAA02'], B: ['FOTO_BBBBBBBB01'] };
    await busca([S.A]); // cria os baldes
    await deixa(DO_IP, 1);
    const globalAntes = fichas(GLOBAL, CHEIO_GLOBAL);
    awsChamadas = 0;
    const res = await busca([S.A, S.B]);
    expect(res.status).toBe(200);
    expect((await res.json()).resultados).toHaveLength(2);
    expect(awsChamadas).toBe(1);
    expect(fichas(DO_IP, CHEIO_IP)).toBe(0);
    expect(fichas(GLOBAL, CHEIO_GLOBAL)).toBe(globalAntes - 1);
  });

  it('sem ficha do teto global para a etapa extra: devolve a ficha do IP que a etapa não usou', async () => {
    porSelfie = { A: ['FOTO_AAAAAAAA01'], B: ['FOTO_BBBBBBBB01'] };
    await busca([S.A]);
    await deixa(GLOBAL, 1); // a 1ª etapa leva a última ficha; a 2ª fica sem
    const ipAntes = fichas(DO_IP, CHEIO_IP);
    awsChamadas = 0;
    const res = await busca([S.A, S.B]);
    expect(res.status).toBe(200);
    expect((await res.json()).resultados).toHaveLength(1);
    expect(awsChamadas).toBe(1);
    expect(fichas(DO_IP, CHEIO_IP)).toBe(ipAntes - 1);
  });
});
