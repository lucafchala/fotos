// O índice de rostos nunca é apagado sozinho (v6.0.0).
//
// Regra do dono, 30/11/2026: "nunca pode ocorrer de refazer a indexação de
// imagem porque apagou sozinho". Reindexar o álbum de 5.013 fotos são cerca de
// 17 dias de busca quase vazia (o teto do dia) e cada foto paga de novo. Antes
// da 6.0.0, quatro caminhos apagavam rostos de fotos que continuavam no álbum,
// e a execução seguinte pagava para indexá-las de novo:
//   1. `qualidade` guardada diferente da do script: apagava o índice inteiro;
//   2. `geracaoPedida` acima da `geracao` (o dono desfez uma saída, ou um
//      estado gravado com o token): apagava o índice inteiro;
//   3. pasta de capítulo renomeada (o capítulo vem do nome da pasta): a chave
//      `capítulo:id` mudava, e o capítulo inteiro era apagado e reindexado;
//   4. foto que sumia de uma lista dada como "inteira" (a subpasta de um autor
//      perdeu o compartilhamento, falha do Drive): os rostos eram apagados na
//      hora, e a foto era reindexada quando voltava.
// Cada teste abaixo reprova o código anterior.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker, { mintFormToken } from '../src/index.js';
import { colecoes, MARCA_SAIU } from '../src/rosto.js';
import { desfazUmaSaida, registraSaida } from '../src/saidas.js';
import { gravaEstadoDoIndexador, ajusteDoAlbum, comOAlbumDeHoje } from '../src/busca.js';
import { saveEvents } from '../src/projetos.js';
import { AQUECE_LARGURAS, ROSTO_AUSENTE_DIAS, ROSTO_AUSENTES_AVISO } from '../src/config.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
import { rekognitionFalsa } from './helpers/rekognition.js';

const SITE = 'https://site.test';
const SLUG = 'album-teste';
const TOKEN = 't'.repeat(40);
const C = colecoes(SLUG);
const F = (/** @type {number} */ n) => `FOTO_DO_ALBUM_${String(n).padStart(4, '0')}`;
const hoje = () => new Date().toISOString().slice(0, 10);
const diasAtras = (/** @type {number} */ n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

/** @param {string} cap @param {string[]} ids */
const paginaDoEvento = (cap, ids) => `<html><script type="application/json" id="g-dados" nonce="n">${JSON.stringify({ slug: SLUG, cap, secoes: [{ nome: '', fotos: ids.map(id => [id, 3000, 2000, `${id}.jpg`, 1000]) }], autores: ['Fulano'] })}</script></html>`;
/** @param {string[]} caps */
const paginaDoIndice = caps => `<html>${caps.map(c => `<a class="ix-card" href="/galeria/${SLUG}/${c}"><span class="ix-nome">${c}</span></a>`).join('')}</html>`;

/**
 * O mundo do indexador: o site (estado, envios, erros e páginas do álbum), o
 * lh3 e uma Rekognition em memória. Cada foto tem um rosto, de uma pessoa só
 * dela. `album`: capítulo → IDs; `null` = página sem a lista (o Drive falhou).
 */
function mundo() {
  const aws = rekognitionFalsa();
  const w = {
    aws,
    /** @type {Record<string, string[] | null>} */
    album: {},
    /** @type {string[]} */
    ocultas: [],
    /** @type {any} */
    estado: { vistas: [], descritas: [], qualidade: '', geracao: 0, geracaoPedida: 0, limpar: false, quentesLarguras: AQUECE_LARGURAS.join(','), origem: 'vazio', rosto: true },
    /** @type {any[]} */ gravados: [],
    /** @type {any[]} */ envios: [],
    /** @type {any[]} */ erros: [],
    /** O site recusa a gravação do estado, ou o envio da busca (503)? */
    semEstado: () => false,
    semEnvio: false,
    /** As chaves (capítulo:id) que têm rosto no índice agora. */
    noIndice: () => /** @type {any[]} */ (aws.rostos(C.principal) || []).filter(f => f.ext !== MARCA_SAIU).map(f => f.ext).sort(),
    /** Quantas vezes cada foto foi indexada. @param {string} id */
    indexacoes: (/** @type {string} */ id) => aws.ops('IndexFaces').filter(c => String(c.corpo.ExternalImageId).endsWith(`:${id}`)).length,
    apagados: () => aws.ops('DeleteFaces').flatMap(c => c.corpo.FaceIds),
  };
  for (let n = 1; n <= 60; n++) aws.imagemDeBytes(`BYTES-${F(n)}`, [`pessoa-${n}`]);
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input, /** @type {any} */ init = {}) => {
    const daAws = aws.atende(input, init);
    if (daAws) return daAws;
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.host === 'lh3.googleusercontent.com') return new Response(`BYTES-${url.pathname.replace('/d/', '').split('=')[0]}`);
    if (url.origin !== SITE) return new Response('nao esperado', { status: 599 });
    if (url.pathname === '/api/busca/estado') {
      if (init.method === 'POST') {
        if (w.semEstado()) return new Response('fora', { status: 503 });
        const corpo = JSON.parse(init.body);
        w.gravados.push(corpo);
        w.estado = { ...w.estado, ...corpo, origem: 'guardado' };
        return Response.json({ ok: true });
      }
      return Response.json({ ...w.estado, ocultas: w.ocultas });
    }
    if (url.pathname === '/api/busca/erro') { w.erros.push(JSON.parse(init.body)); return Response.json({ ok: true }); }
    if (url.pathname === '/api/busca/indexar' && w.semEnvio) return new Response('fora', { status: 503 });
    if (url.pathname === '/api/busca/indexar') { w.envios.push(JSON.parse(init.body)); return Response.json({ ok: true, marcadas: 0, escondidas: 0 }); }
    if (url.pathname === `/galeria/${SLUG}`) return new Response(paginaDoIndice(Object.keys(w.album)));
    const ids = w.album[url.pathname.replace(`/galeria/${SLUG}/`, '')];
    if (ids === undefined) return new Response('nao ha', { status: 404 });
    return new Response(ids === null ? '<html>O Google Drive não respondeu agora.</html>' : paginaDoEvento(url.pathname.split('/').pop() || '', ids));
  }));
  return w;
}

/** @type {string[]} */
let log;
beforeEach(() => {
  log = [];
  for (const nivel of /** @type {const} */ (['log', 'warn', 'error', 'info'])) vi.spyOn(console, nivel).mockImplementation((...a) => { log.push(a.map(String).join(' ')); });
  vi.stubEnv('ROSTO_PASSO_MS', '0');
  vi.stubEnv('ROSTO_SLUGS', SLUG);
  vi.stubEnv('ROSTO_SITE', SITE);
  vi.stubEnv('ROSTO_INDEXADOR_TOKEN', TOKEN);
  vi.stubEnv('ROSTO_AQUECE', '0');
  vi.stubEnv('AWS_ACCESS_KEY_ID', 'AKIDTESTE');
  vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'segredo');
  vi.stubEnv('GITHUB_ACTIONS', 'true');
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

async function indexa() {
  vi.resetModules();
  await (await import('../scripts/rosto-indexa.mjs')).principal();
}

/** Um álbum de dois capítulos já indexado: 4 fotos, 4 rostos. */
async function albumIndexado() {
  const w = mundo();
  w.album = { 'evento-a': [F(1), F(2)], 'evento-b': [F(3), F(4)] };
  await indexa();
  expect(w.noIndice()).toEqual([`evento-a:${F(1)}`, `evento-a:${F(2)}`, `evento-b:${F(3)}`, `evento-b:${F(4)}`]);
  expect(w.aws.ops('IndexFaces')).toHaveLength(4);
  return w;
}

describe('1. o índice nunca é apagado de uma vez', () => {
  it('filtro de qualidade diferente guardado no estado: nenhum rosto apagado, nenhuma foto indexada de novo', async () => {
    const w = await albumIndexado();
    w.estado = { ...w.estado, qualidade: 'LOW' };
    await indexa();
    expect(w.apagados()).toEqual([]);
    expect(w.aws.ops('IndexFaces')).toHaveLength(4);
    expect(w.noIndice()).toHaveLength(4);
  });

  it('pedido de refazer pendente (geracaoPedida acima da geracao): nenhum rosto apagado, nenhuma foto indexada de novo', async () => {
    const w = await albumIndexado();
    w.estado = { ...w.estado, geracao: 0, geracaoPedida: 7 };
    await indexa();
    expect(w.apagados()).toEqual([]);
    expect(w.aws.ops('IndexFaces')).toHaveLength(4);
    expect(log.join('\n')).not.toMatch(/refazer o índice|indexar de novo: \d+ rostos apagados/);
  });

  it('estado estragado ou forjado, em 48 combinações: nenhuma foto que está no álbum perde rosto, nenhuma é indexada de novo', async () => {
    const qualidades = ['', 'NONE', 'LOW', 'HIGH'];
    const geracoes = [[0, 0], [0, 1], [3, 9], [9, 3]];
    const origens = ['guardado', 'banco', 'vazio'];
    for (const qualidade of qualidades) {
      for (const [geracao, geracaoPedida] of geracoes) {
        for (const origem of origens) {
          const w = await albumIndexado();
          // Um estado que sabe menos do que devia (perdido, ou vindo do banco) e marcas quaisquer.
          w.estado = { ...w.estado, qualidade, geracao, geracaoPedida, origem, ...(origem === 'vazio' ? { vistas: [], descritas: [] } : {}) };
          await indexa();
          const caso = JSON.stringify({ qualidade, geracao, geracaoPedida, origem });
          expect(w.apagados(), caso).toEqual([]);
          expect(w.aws.ops('IndexFaces'), caso).toHaveLength(4);
          vi.unstubAllGlobals();
        }
      }
    }
  }, 120_000);
});

describe('2. foto que só sumiu da lista não perde os rostos', () => {
  it('a subpasta de um autor perdeu o compartilhamento (a lista vem "inteira", sem as fotos dele) e voltou: nada apagado, nada indexado de novo', async () => {
    const w = await albumIndexado();
    w.album = { 'evento-a': [F(1), F(2)], 'evento-b': [F(3)] };
    await indexa();
    expect(w.apagados()).toEqual([]);
    expect(w.envios.flatMap(e => e.remover || [])).toEqual([]);
    expect(w.estado.ausentes).toEqual([`${F(4)}@${hoje()}`]);
    // O compartilhamento voltou.
    w.album = { 'evento-a': [F(1), F(2)], 'evento-b': [F(3), F(4)] };
    await indexa();
    expect(w.apagados()).toEqual([]);
    expect(w.indexacoes(F(4))).toBe(1);
    expect(w.estado.ausentes).toEqual([]);
    expect(w.noIndice()).toHaveLength(4);
  });

  it('a pasta de um capítulo foi renomeada: nada apagado, nada indexado de novo, e o site recebe o capítulo novo', async () => {
    const w = await albumIndexado();
    w.album = { 'evento-a': [F(1), F(2)], 'evento-b-formatura': [F(3), F(4)] };
    await indexa();
    expect(w.apagados()).toEqual([]);
    expect(w.aws.ops('IndexFaces')).toHaveLength(4);
    expect([...w.estado.movidas].sort()).toEqual([`evento-b-formatura:${F(3)}`, `evento-b-formatura:${F(4)}`]);
    expect(w.estado.ausentes).toEqual([]);
    // E de novo: continua sem refazer nada, e sem repetir o aviso no log.
    const linhas = log.filter(l => l.includes('noutro capítulo')).length;
    await indexa();
    expect(w.aws.ops('IndexFaces')).toHaveLength(4);
    expect(log.filter(l => l.includes('noutro capítulo')).length).toBe(linhas);
  });

  it(`fora do álbum há ${ROSTO_AUSENTE_DIAS} dias: aí os rostos saem, e a busca nas fotos a esquece`, async () => {
    const w = await albumIndexado();
    w.album = { 'evento-a': [F(1), F(2)], 'evento-b': [F(3)] };
    w.estado = { ...w.estado, ausentes: [`${F(4)}@${diasAtras(ROSTO_AUSENTE_DIAS - 1)}`] };
    await indexa();
    expect(w.apagados()).toEqual([]);
    w.estado = { ...w.estado, ausentes: [`${F(4)}@${diasAtras(ROSTO_AUSENTE_DIAS)}`] };
    await indexa();
    expect(w.noIndice()).toEqual([`evento-a:${F(1)}`, `evento-a:${F(2)}`, `evento-b:${F(3)}`]);
    expect(w.envios.flatMap(e => e.remover || [])).toEqual([F(4)]);
    expect(w.estado.ausentes).toEqual([]);
    expect(w.estado.vistas).not.toContain(`evento-b:${F(4)}`);
  });

  it('o site não recebeu a retirada: ela fica anotada, e a execução seguinte manda de novo', async () => {
    const w = await albumIndexado();
    w.album = { 'evento-a': [F(1), F(2)], 'evento-b': [F(3)] };
    const desde = diasAtras(ROSTO_AUSENTE_DIAS);
    w.estado = { ...w.estado, ausentes: [`${F(4)}@${desde}`] };
    w.semEnvio = true;
    await indexa();
    expect(w.estado.ausentes).toEqual([`${F(4)}@${desde}`]);
    expect(w.estado.descritas).toContain(F(4));
    w.semEnvio = false;
    await indexa();
    expect(w.envios.flatMap(e => e.remover || [])).toEqual([F(4)]);
    expect(w.estado.ausentes).toEqual([]);
    expect(w.estado.descritas).not.toContain(F(4));
  });

  it('o site parou de guardar o estado no meio: nenhuma foto nova é começada (seria pagar sem anotar)', async () => {
    const w = mundo();
    w.album = { 'evento-a': Array.from({ length: 200 }, (_, i) => F(i + 1)) };
    w.semEstado = () => w.aws.ops('IndexFaces').length >= 50;
    await indexa().catch(() => {});
    const pagas = w.aws.ops('IndexFaces').length;
    expect(pagas).toBeGreaterThanOrEqual(50);
    expect(pagas).toBeLessThan(130);
  });

  it('a marca de quem saiu não é foto: não entra em "vistas" nem é apagada', async () => {
    const w = await albumIndexado();
    w.aws.semeia(C.principal, MARCA_SAIU, ['outra-pessoa']);
    await indexa();
    expect(w.estado.vistas).not.toContain(MARCA_SAIU);
    expect(/** @type {any[]} */ (w.aws.rostos(C.principal)).filter(f => f.ext === MARCA_SAIU)).toHaveLength(1);
    expect(w.apagados()).toEqual([]);
  });

  it('foto OCULTA no painel sai do índice na hora, mesmo com uma página do álbum sem a lista', async () => {
    const w = await albumIndexado();
    w.ocultas = [F(2)];
    w.album = { 'evento-a': [F(1)], 'evento-b': null };
    await indexa();
    expect(w.noIndice()).toEqual([`evento-a:${F(1)}`, `evento-b:${F(3)}`, `evento-b:${F(4)}`]);
    expect(w.envios.flatMap(e => e.remover || [])).toEqual([F(2)]);
    // As do capítulo que não veio não viram ausentes (a leitura foi incompleta).
    expect(w.estado.ausentes || []).toEqual([]);
  });

  it(`${ROSTO_AUSENTES_AVISO} fotos ou mais sumindo de uma vez: aviso no painel, e nada apagado`, async () => {
    const w = mundo();
    const muitas = Array.from({ length: ROSTO_AUSENTES_AVISO + 2 }, (_, i) => F(i + 1));
    w.album = { 'evento-a': muitas.slice(0, 2), 'evento-b': muitas.slice(2) };
    await indexa();
    w.album = { 'evento-a': muitas.slice(0, 2), 'evento-b': [] };
    await indexa();
    expect(w.apagados()).toEqual([]);
    const aviso = w.erros.flatMap(e => e.erros).find(e => e.tipo === 'fotos sumiram do álbum');
    expect(aviso).toMatchObject({ vezes: ROSTO_AUSENTES_AVISO });
    expect(aviso.mensagem).toContain(`${ROSTO_AUSENTE_DIAS} dias`);
    // O log público só leva a contagem.
    expect(log.join('\n')).toContain(`${ROSTO_AUSENTES_AVISO} fotos sumiram do álbum`);
    expect(log.join('\n')).not.toContain('FOTO_DO_ALBUM');
  });
});

describe('3. o site', () => {
  const EVENTO = { id: '1', slug: SLUG, title: 'Álbum', accessType: 'public', galeriaCapitulos: true, buscaRosto: true, buscaTexto: true, fotosOcultas: [F(9)], driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001' };
  function kv() {
    /** @type {Map<string, { v: string, m?: any }>} */
    const m = new Map();
    return {
      m,
      async get(/** @type {string} */ k) { return m.has(k) ? /** @type {any} */ (m.get(k)).v : null; },
      async getWithMetadata(/** @type {string} */ k) { const x = m.get(k); return { value: x ? x.v : null, metadata: x ? x.m ?? null : null }; },
      async put(/** @type {string} */ k, /** @type {string} */ v, /** @type {any} */ o = {}) { m.set(k, { v, m: o.metadata }); },
      async delete(/** @type {string} */ k) { m.delete(k); },
      async list(/** @type {{ prefix?: string }} */ o = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(o.prefix || '')).sort().map(name => ({ name, metadata: /** @type {any} */ (m.get(name)).m })), list_complete: true, cursor: null }; },
    };
  }
  /** @type {any} */ let env;
  /** @type {ReturnType<typeof rekognitionFalsa>} */ let aws;
  const selfie = '/9j/' + 'A'.repeat(196);
  const ctx = { waitUntil() {} };
  beforeEach(async () => {
    aws = rekognitionFalsa();
    aws.imagem(selfie, ['ana']);
    // A Ana está em três fotos: uma no lugar, uma que sumiu, uma de um capítulo renomeado.
    aws.semeia(C.principal, `evento-a:${F(1)}`, ['ana']);
    aws.semeia(C.principal, `evento-a:${F(2)}`, ['ana']);
    aws.semeia(C.principal, `evento-b:${F(3)}`, ['ana']);
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input, /** @type {any} */ init = {}) => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      if (url.host === 'challenges.cloudflare.com') return Response.json({ success: true });
      return aws.atende(input, init) || new Response('nao esperado', { status: 599 });
    }));
    env = withDurableObjects({ FOTOS: kv(), CONSENT_DB: d1Sqlite(), TURNSTILE_SECRET_KEY: 'ts', SIGNING_SECRET: 's'.repeat(48), AWS_ACCESS_KEY_ID: 'AKIDTESTE', AWS_SECRET_ACCESS_KEY: 'segredo', ROSTO_INDEXADOR_TOKEN: TOKEN });
    await saveEvents(env, [structuredClone(EVENTO)]);
  });

  it('desfazer uma saída não pede para refazer o índice (só a marca sai)', async () => {
    const [marca] = aws.semeia(C.principal, MARCA_SAIU, ['ana']);
    await registraSaida(env, SLUG, marca, 3);
    const o = { fetch: /** @type {any} */ ((/** @type {any} */ i, /** @type {any} */ init) => Promise.resolve(aws.atende(i, init))) };
    expect(await desfazUmaSaida(env, { chave: 'AKIDTESTE', segredo: 'segredo', regiao: 'sa-east-1' }, SLUG, marca, o)).toBe(true);
    expect(await env.FOTOS.get(`rosto-geracao:${SLUG}`)).toBe(null);
    expect(aws.ops('DeleteFaces').map(c => c.corpo.FaceIds)).toEqual([[marca]]);
    expect(/** @type {any[]} */ (aws.rostos(C.principal)).map(f => f.ext).sort()).toEqual([`evento-a:${F(1)}`, `evento-a:${F(2)}`, `evento-b:${F(3)}`]);
  });

  it('GET /api/busca/estado manda as ocultas, e a geração atendida nunca fica abaixo da pedida (nem para um indexador antigo)', async () => {
    await env.FOTOS.put(`rosto-geracao:${SLUG}`, '4');
    await env.FOTOS.put(`rosto-estado:${SLUG}`, JSON.stringify({ vistas: [`evento-a:${F(1)}`], geracao: 1 }));
    const res = await worker.fetch(new Request(`https://fotos.lucafchala.com/api/busca/estado?slug=${SLUG}`, { headers: { 'X-Rosto-Indexador': TOKEN } }), env, ctx);
    const j = /** @type {any} */ (await res.json());
    expect(j.ocultas).toEqual([F(9)]);
    expect(j.geracao).toBeGreaterThanOrEqual(j.geracaoPedida);
  });

  it('as duas buscas tiram as fotos ausentes e mostram a movida no capítulo de hoje', async () => {
    // O indexador gravou: F(2) sumiu, F(3) está agora em "evento-b-formatura".
    await gravaEstadoDoIndexador(env, SLUG, { vistas: [`evento-a:${F(1)}`, `evento-a:${F(2)}`, `evento-b:${F(3)}`], ausentes: [`${F(2)}@${hoje()}`], movidas: [`evento-b-formatura:${F(3)}`] });
    const ajuste = await ajusteDoAlbum(env, SLUG);
    expect([...ajuste.fora]).toEqual([F(2)]);
    expect(comOAlbumDeHoje([{ cap: 'evento-a', id: F(2) }, { cap: 'evento-b', id: F(3), sim: 99 }], ajuste)).toEqual([{ cap: 'evento-b-formatura', id: F(3), sim: 99 }]);

    // Busca pelo rosto, pela rota.
    const corpo = { slug: SLUG, imagem: selfie, aceite: true, turnstileToken: 'tok', company_website: '', form_token: await mintFormToken(env, 'busca-rosto', { preAged: true }) };
    const r = await worker.fetch(new Request('https://fotos.lucafchala.com/api/rosto/buscar', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' }, body: JSON.stringify(corpo) }), env, ctx);
    expect(r.status).toBe(200);
    const achados = /** @type {any} */ (await r.json()).resultados.map((/** @type {any} */ x) => `${x.cap}:${x.id}`).sort();
    expect(achados).toEqual([`evento-a:${F(1)}`, `evento-b-formatura:${F(3)}`]);

    // Busca nas fotos (texto), pela rota.
    await env.CONSENT_DB.batch([F(1), F(2), F(3)].map((id, i) => env.CONSENT_DB.prepare('INSERT INTO busca_foto (slug, foto, cap, autor, texto, coisas, moderacao, escondida, em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(SLUG, id, i < 2 ? 'evento-a' : 'evento-b', '', 'bolo', '', '', 0, new Date().toISOString())));
    const t = await worker.fetch(new Request(`https://fotos.lucafchala.com/api/busca?slug=${SLUG}&q=bolo`, { headers: { 'CF-Connecting-IP': '203.0.113.9' } }), env, ctx);
    expect(t.status).toBe(200);
    const doTexto = /** @type {any} */ (await t.json()).resultados.map((/** @type {any} */ x) => `${x.cap}:${x.id}`).sort();
    expect(doTexto).toEqual([`evento-a:${F(1)}`, `evento-b-formatura:${F(3)}`]);
  });

  it('o ajuste só é regravado quando muda', async () => {
    const put = vi.spyOn(env.FOTOS, 'put');
    const estado = { vistas: [`evento-a:${F(1)}`], ausentes: [`${F(2)}@${hoje()}`] };
    await gravaEstadoDoIndexador(env, SLUG, estado);
    await gravaEstadoDoIndexador(env, SLUG, estado);
    expect(put.mock.calls.filter(c => c[0] === `rosto-album:${SLUG}`)).toHaveLength(1);
  });
});
