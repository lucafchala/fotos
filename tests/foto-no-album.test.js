// A rota /f/ confere se a foto AINDA está na listagem do álbum (v5.2.6).
//
// Até a 5.2.5 ela conferia só a assinatura, o álbum e as ocultas. Uma foto
// apagada do Drive sem ser ocultada continuava saindo pelo endereço já
// compartilhado: a cópia `w/` do R2 era renovada a cada pedido. Agora a rota
// pergunta à foto durável da galeria (D1, `galeria_snapshot`), sem chamar o
// Drive. O que estes testes prendem:
//  1. foto fora da lista durável do projeto: 404, sem ir ao Google e sem tocar no R2;
//  2. foto que está nela: serve;
//  3. projeto SEM foto durável ainda (ou sem D1, ou D1 fora): não bloqueia;
//  4. foto nova que entrou no Drive e ainda não foi lida: não se perde para
//     sempre (o "fora da lista" não é lembrado) e o "está na lista" vale por
//     FOTO_ALBUM_MEM_S, para a rota quente não ir ao D1 a cada miniatura;
//  5. as capas escolhidas pelo dono e o indexador não dependem da lista;
//  6. as consultas vão pelo índice (`slug`): os ids do álbum uma vez por
//     FOTO_ALBUM_MEM_S no isolate (01/12/2026), e a consulta exata só para o
//     id que não está neles (a foto nova, a apagada).

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { saveEvents } from '../src/projetos.js';
import { verifySession } from '../src/sessao.js';
import { assinadorDeFotos, urlFoto } from '../src/foto-rota.js';
import { limpaMemoDoAlbum } from '../src/snapshot.js';
import { limpaMemoDoR2 } from '../src/r2-limite.js';
import { FOTO_ALBUM_MEM_S } from '../src/config.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite, d1Contado } from './helpers/d1.js';
import { r2Falso } from './helpers/r2.js';

const SITE = 'https://fotos.lucafchala.com';
const SEGREDO = 's'.repeat(48);
const NA_LISTA = 'FOTO_NA_LISTA_01';
const FORA = 'FOTO_FORA_LISTA_1';
const NOVA = 'FOTO_NOVA_0000001';
const CAPA = 'FOTO_CAPA_0000001';
const EVENTO = { id: '1', slug: 'festa', title: 'Festa', accessType: 'public', driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001', photos: [`https://lh3.googleusercontent.com/d/${CAPA}=w1200`] };

/** @type {any} */ let env;
/** @type {any} */ let d1;
/** @type {ReturnType<typeof r2Falso>} */ let r2;
/** @type {string[]} */ let aoGoogle;

function fakeKV() {
  const store = new Map([['r2:uso', JSON.stringify({ bytes: 0, objetos: 0, em: Date.now() })]]);
  return {
    async get(/** @type {string} */ k) { return store.has(k) ? store.get(k) : null; },
    async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); },
    async delete(/** @type {string} */ k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true, cursor: null }; },
  };
}

/** A foto durável de uma pasta, no formato da galeria (só o que a conferência lê: o id entre aspas). */
function guarda(/** @type {string} */ chave, /** @type {string[]} */ ids, slug = 'festa') {
  const dados = JSON.stringify({ v: 3, em: '2026-11-29T10:00:00.000Z', secoes: [{ nome: '', caminho: '', fotos: ids.map(id => [id, 3000, 2000, `${id}.jpg`]) }] });
  d1.sqlite.prepare('INSERT OR REPLACE INTO galeria_snapshot (chave, slug, ctx, hash, em, dados) VALUES (?, ?, ?, ?, ?, ?)')
    .run(chave, slug, 'm12#x', 'h', '2026-11-29T10:00:00.000Z', dados);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-30T12:00:00Z'));
  limpaMemoDoAlbum();
  limpaMemoDoR2();
  aoGoogle = [];
  r2 = r2Falso({ [`w/${NA_LISTA}/480.webp`]: 'R2-A', [`w/${FORA}/480.webp`]: 'R2-FORA', [`w/${NOVA}/480.webp`]: 'R2-NOVA', [`w/${CAPA}/480.webp`]: 'R2-CAPA' });
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.host === 'lh3.googleusercontent.com') { aoGoogle.push(url.pathname); return new Response('IMG', { headers: { 'Content-Type': 'image/webp' } }); }
    return new Response('nao esperado', { status: 599 });
  }));
  d1 = d1Sqlite();
  env = withDurableObjects({ FOTOS: fakeKV(), SIGNING_SECRET: SEGREDO, FOTOS_R2: r2, CONSENT_DB: d1 });
  await saveEvents(env, [structuredClone(EVENTO)]);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** @param {string} id @param {{ headers?: Record<string, string> }} [o] */
async function pede(id, o = {}) {
  const assina = await assinadorDeFotos(SEGREDO, 'festa', [id]);
  return worker.fetch(new Request(SITE + urlFoto(id, 480, assina), { headers: { 'CF-Connecting-IP': '203.0.113.9', ...(o.headers || {}) } }), env, { waitUntil() {} });
}

describe('foto fora da lista durável do álbum', () => {
  it('404 pelo endereço já compartilhado, sem ir ao Google e sem tocar no R2 (reprova na 5.2.5: servia e renovava a cópia)', async () => {
    guarda('RAIZ_PASTA_0001', [NA_LISTA]);
    const res = await pede(FORA);
    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(aoGoogle).toEqual([]);
    expect(r2.gravadas).toEqual([]);
  });

  it('a que está na lista serve', async () => {
    guarda('RAIZ_PASTA_0001', [NA_LISTA]);
    const res = await pede(NA_LISTA);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('R2-A');
  });

  it('vale para o dono também (a conferência não depende de quem pede)', async () => {
    guarda('RAIZ_PASTA_0001', [NA_LISTA]);
    expect((await pede(FORA, { headers: { Cookie: `__Host-session=${'e'.repeat(64)}` } })).status).toBe(404);
  });

  // O caso acima não grava a sessão no KV: aquele pedido é anônimo.
  it('vale para o dono logado de verdade', async () => {
    guarda('RAIZ_PASTA_0001', [NA_LISTA]);
    const cookie = `__Host-session=${'e'.repeat(64)}`;
    await env.FOTOS.put(`admin_session:${'e'.repeat(64)}`, JSON.stringify({ createdAt: Date.now() }));
    expect(await verifySession(env, new Request(SITE, { headers: { Cookie: cookie } })), 'a sessão do teste tem de valer').toBe(true);
    expect((await pede(FORA, { headers: { Cookie: cookie } })).status).toBe(404);
  });

  it('com capítulos: está em QUALQUER pasta do projeto; a linha da lista de capítulos (c:) não conta', async () => {
    guarda('PASTA_CAP_A_0001', [NA_LISTA]);
    guarda('PASTA_CAP_B_0001', [NOVA]);
    d1.sqlite.prepare('INSERT INTO galeria_snapshot (chave, slug, ctx, hash, em, dados) VALUES (?, ?, ?, ?, ?, ?)')
      .run('c:RAIZ_PASTA_0001', 'festa', 'v1', 'h', '2026-11-29T10:00:00.000Z', JSON.stringify({ v: 1, caps: [{ id: FORA }] }));
    expect((await pede(NA_LISTA)).status).toBe(200);
    expect((await pede(NOVA)).status).toBe(200);
    expect((await pede(FORA)).status).toBe(404);
  });

  it('a foto de OUTRO projeto não vale para este', async () => {
    guarda('PASTA_OUTRA_0001', [FORA], 'outro-projeto');
    guarda('RAIZ_PASTA_0001', [NA_LISTA]);
    expect((await pede(FORA)).status).toBe(404);
  });
});

describe('quando a conferência NÃO bloqueia (falha aberta, só nestes casos)', () => {
  it('projeto sem nenhuma foto durável ainda (primeira leitura não terminou): serve', async () => {
    expect((await pede(NA_LISTA)).status).toBe(200);
    // Só a linha da lista de capítulos: também não é "o álbum".
    d1.sqlite.prepare('INSERT INTO galeria_snapshot (chave, slug, ctx, hash, em, dados) VALUES (?, ?, ?, ?, ?, ?)')
      .run('c:RAIZ_PASTA_0001', 'festa', 'v1', 'h', '2026-11-29T10:00:00.000Z', '{}');
    expect((await pede(NA_LISTA)).status).toBe(200);
  });

  it('sem o binding do D1: serve', async () => {
    delete env.CONSENT_DB;
    expect((await pede(NA_LISTA)).status).toBe(200);
  });

  it('D1 falhou: serve (e não derruba a galeria)', async () => {
    guarda('RAIZ_PASTA_0001', [NA_LISTA]);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    env.CONSENT_DB = { prepare() { throw new Error('D1 fora'); } };
    expect((await pede(FORA)).status).toBe(200);
  });

  it('capa escolhida pelo dono ("Fotos de capa") pode estar fora da lista', async () => {
    guarda('RAIZ_PASTA_0001', [NA_LISTA]);
    expect((await pede(CAPA)).status).toBe(200);
  });

  it('a cópia velha da capa é servida mas não renovada: apagada do Drive, ela sai; a da lista renova', async () => {
    guarda('RAIZ_PASTA_0001', [NA_LISTA]);
    const get = r2.get.bind(r2);
    r2.get = async (/** @type {any} */ k) => { const o = await get(k); return o && { uploaded: new Date('2026-11-24T12:00:00Z'), body: o.body, arrayBuffer: () => new Response(o.body).arrayBuffer() }; };
    expect(await (await pede(CAPA)).text()).toBe('R2-CAPA');
    expect(r2.gravadas).toEqual([]);
    expect(await (await pede(NA_LISTA)).text()).toBe('R2-A');
    expect(r2.gravadas).toEqual([`w/${NA_LISTA}/480.webp`]);
  });

  it('indexador (token dele) aquece o R2 sem depender da lista', async () => {
    guarda('RAIZ_PASTA_0001', [NA_LISTA]);
    env.ROSTO_INDEXADOR_TOKEN = 'i'.repeat(48);
    expect((await pede(FORA, { headers: { 'X-Rosto-Indexador': 'i'.repeat(48) } })).status).not.toBe(404);
  });
});

describe('foto nova e rota quente', () => {
  it('a foto que acabou de entrar no Drive: 404 só até a lista ser relida, sem ficar "negada" para sempre', async () => {
    guarda('RAIZ_PASTA_0001', [NA_LISTA]);
    expect((await pede(NOVA)).status).toBe(404);
    // A releitura da galeria grava a lista nova: o mesmo endereço passa a servir.
    guarda('RAIZ_PASTA_0001', [NA_LISTA, NOVA]);
    expect((await pede(NOVA)).status).toBe(200);
  });

  it('o "está na lista" vale por FOTO_ALBUM_MEM_S no isolate: a miniatura seguinte não vai ao D1; depois do prazo, confere de novo', async () => {
    const c = d1Contado();
    d1 = c.db;
    env.CONSENT_DB = d1;
    guarda('RAIZ_PASTA_0001', [NA_LISTA]);
    const antes = c.n();
    expect((await pede(NA_LISTA)).status).toBe(200);
    expect(c.n() - antes).toBe(1); // uma consulta por pedido que não está na memória
    for (let i = 0; i < 5; i++) expect((await pede(NA_LISTA)).status).toBe(200);
    expect(c.n() - antes).toBe(1);
    // A foto sai da lista: dentro do prazo ainda vale; passado o prazo, 404.
    d1.sqlite.prepare('DELETE FROM galeria_snapshot').run();
    guarda('RAIZ_PASTA_0001', [FORA]);
    expect((await pede(NA_LISTA)).status).toBe(200);
    vi.setSystemTime(new Date(Date.now() + (FOTO_ALBUM_MEM_S + 1) * 1000));
    expect((await pede(NA_LISTA)).status).toBe(404);
  });

  it('as consultas usam o índice por `slug`: os ids do álbum uma vez, e a exata só para o id que não está neles', async () => {
    guarda('RAIZ_PASTA_0001', [NA_LISTA]);
    /** @type {string[]} */
    const sqls = [];
    const prepare = d1.prepare.bind(d1);
    env.CONSENT_DB = { ...d1, prepare: (/** @type {string} */ sql) => { sqls.push(sql); return prepare(sql); } };
    expect((await pede(NA_LISTA)).status).toBe(200);
    expect((await pede(FORA)).status).toBe(404);
    const q = sqls.filter(s => /galeria_snapshot/.test(s));
    expect(q.length).toBe(2);
    expect(q[0]).toMatch(/^SELECT dados FROM galeria_snapshot WHERE slug = \?/);
    expect(q[1]).toMatch(/^SELECT instr\(dados, \?\) > 0 AS tem FROM/);
    for (const [sql, args] of [[q[0], ['festa']], [q[1], ['"x"', 'festa']]]) {
      const plano = d1.sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...args).map((/** @type {any} */ r) => r.detail).join(' ');
      expect(plano).toMatch(/idx_galeria_snapshot_slug/);
    }
  });

  // 01/12/2026: no ensaio de carga com os 25 capítulos lidos, a consulta por
  // foto fazia fila no D1 (mediana das miniaturas de ~195 ms para ~706 ms).
  it('uma rajada de miniaturas diferentes do álbum é UMA ida ao D1 no isolate', async () => {
    const c = d1Contado();
    d1 = c.db;
    env.CONSENT_DB = d1;
    const ids = Array.from({ length: 40 }, (_, i) => `FOTO_RAJADA_${String(i).padStart(4, '0')}`);
    guarda('RAIZ_PASTA_0001', ids.slice(0, 20));
    guarda('RAIZ_PASTA_0002', ids.slice(20));
    const antes = c.n();
    const st = await Promise.all(ids.map(id => pede(id).then(r => r.status)));
    expect(st.every(x => x === 200)).toBe(true);
    expect(c.n() - antes).toBe(1);
  });
});
