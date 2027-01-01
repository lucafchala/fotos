// A busca pelo rosto dentro do evento só para aprovados (v6.3.0):
//  - só quem tem o cookie de acesso (ou o dono, ou a editora) busca;
//  - a festa tem coleção própria: a busca do álbum oficial nunca mostra foto
//    da festa, e a da festa nunca mostra foto do álbum;
//  - quem saiu da busca do álbum também fica fora da festa (a marca é
//    conferida na coleção do pai), e sair em um sai dos dois.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker, { mintFormToken } from '../src/index.js';
import { colecoes, MARCA_SAIU, saiuDaBusca } from '../src/rosto.js';
import { aplicaSenhaEditora } from '../src/rota-previa.js';
import { cookieDeAcesso, esqueceCancelados, chaveDaSelfie } from '../src/acesso.js';
import { saveEvents, getEvents } from '../src/projetos.js';
import { ACESSO_CONFERENCIAS_DIA } from '../src/config.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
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
  // Com o D1: é dele que sai a lista de cancelados (sem ele, o acesso falha fechado).
  env = withDurableObjects({ FOTOS: kv(), CONSENT_DB: d1Sqlite(), TURNSTILE_SECRET_KEY: 'ts', SIGNING_SECRET: SEGREDO, AWS_ACCESS_KEY_ID: 'AKIDTESTE', AWS_SECRET_ACCESS_KEY: 'segredo' });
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
  it('sem o cookie de acesso: não busca (404, e a AWS nem é chamada)', async () => {
    expect((await rosto(FESTA.slug, 'A', 'buscar')).status).toBe(404);
    expect(aws.chamadas).toEqual([]);
  });

  it('sem o cookie, "não quero aparecer" vale (direito do titular), sem contar as fotos', async () => {
    const r = await rosto(FESTA.slug, 'A', 'sair');
    expect(r.status).toBe(200);
    expect((await r.json()).removidas).toBe(0);
    expect(marcas(DA_FESTA.principal)).toHaveLength(1);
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

  it('sair no álbum: a resposta conta só as fotos do álbum, nunca as da festa (a festa vai para o painel)', async () => {
    // pessoa-B está numa foto do álbum e numa da festa; a festa ganha mais duas.
    aws.semeia(DA_FESTA.principal, 'cap:FOTO_DA_FESTA_0002', ['pessoa-B']);
    aws.semeia(DA_FESTA.principal, 'cap:FOTO_DA_FESTA_0003', ['pessoa-B']);
    const r = await rosto(ALBUM.slug, 'B', 'sair');
    expect(r.status).toBe(200);
    expect((await r.json()).removidas).toBe(1);
    expect(marcas(DA_FESTA.principal)).toHaveLength(1);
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

// "Procurar nas fotos da festa" (6.3.0): o pedido de acesso NÃO chama a AWS; a
// conferência é de quem aprova, quando ele toca no botão. Uma busca na coleção
// da festa (e a saída no álbum pai), nada indexado, o resultado gravado.
describe('"Procurar nas fotos da festa": a conferência do pedido, só quando quem aprova pede', () => {
  const TOKEN = 'd'.repeat(64);
  const DONO = `__Host-session=${TOKEN}`;
  /** @type {ReturnType<typeof d1Sqlite>} */ let db;
  /** @type {Map<string, Uint8Array>} */ let r2;
  const ID = 'c'.repeat(16);

  beforeEach(async () => {
    db = d1Sqlite();
    r2 = new Map();
    // Um R2 que guarda bytes (o quadro volta à AWS igual ao que foi gravado).
    env.FOTOS_R2 = {
      async get(/** @type {string} */ k) { const v = r2.get(k); return v ? { body: new Response(v).body, async arrayBuffer() { return v.slice().buffer; } } : null; },
      async put(/** @type {string} */ k, /** @type {Uint8Array} */ v) { r2.set(k, new Uint8Array(v)); return {}; },
      async delete(/** @type {string} */ k) { r2.delete(k); },
    };
    env.CONSENT_DB = db;
    await env.FOTOS.put(`admin_session:${TOKEN}`, JSON.stringify({ createdAt: Date.now() }));
  });

  /** Um pedido pendente com o quadro de frente no R2. @param {string} letra @param {string} [id] */
  function novoPedido(letra, id = ID) {
    db.sqlite.prepare("INSERT INTO acesso_pedido (id, slug, nome, status, criado_em, desafio) VALUES (?, ?, 'Fulana de Tal', 'pendente', ?, 'virar-sorrir')").run(id, FESTA.slug, new Date().toISOString());
    r2.set(chaveDaSelfie(FESTA.slug, id), Uint8Array.from(Buffer.from(selfie(letra), 'base64')));
  }
  /** @param {string} [id] @param {{ cookie?: string, ip?: string }} [o] */
  function conferir(id = ID, o = {}) {
    const cookie = o.cookie === undefined ? DONO : o.cookie;
    /** @type {Record<string, string>} */
    const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': o.ip || '203.0.113.9' };
    if (cookie) headers.Cookie = cookie;
    return worker.fetch(new Request(`${SITE}/api/acesso/conferir`, { method: 'POST', headers, body: JSON.stringify({ slug: FESTA.slug, id }) }), env, ctx);
  }
  const gravada = (/** @type {string} */ id = ID) => JSON.parse(/** @type {any} */ (db.sqlite.prepare('SELECT conferencia FROM acesso_pedido WHERE id = ?').get(id)).conferencia || 'null');

  it('sem o dono nem a editora: recusado, e a AWS nem é chamada', async () => {
    novoPedido('A');
    const r = await conferir(ID, { cookie: '' });
    expect([401, 403]).toContain(r.status);
    expect((await conferir(ID, { cookie: acesso })).status).not.toBe(200);
    expect(aws.chamadas).toEqual([]);
  });

  it('o dono pede: uma busca na coleção da festa e a saída no álbum; nada é indexado; o resultado fica no pedido', async () => {
    novoPedido('A');
    const r = await conferir();
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toMatch(/no-store/);
    expect((await r.json()).conferencia).toMatchObject({ fotos: 1, talvez: 0 });
    expect(gravada()).toMatchObject({ fotos: 1, talvez: 0 });
    expect(aws.chamadas.map(c => `${c.op} ${c.corpo.CollectionId}`).sort()).toEqual([`SearchFacesByImage ${DA_FESTA.principal}`, `SearchFacesByImage ${DO_ALBUM.principal}`].sort());
    // Já tem resposta firme: tocar de novo não paga outra busca.
    expect((await (await conferir()).json()).conferencia).toMatchObject({ fotos: 1 });
    expect(aws.chamadas).toHaveLength(2);
    expect(aws.chamadas.every(c => c.op === 'SearchFacesByImage')).toBe(true);
  });

  it('ninguém com este rosto na festa: "nenhuma foto" (0), e aí dá para procurar de novo (chegam fotos)', async () => {
    aws.imagem(selfie('C'), ['pessoa-C']);
    novoPedido('C');
    expect((await (await conferir()).json()).conferencia).toMatchObject({ fotos: 0, talvez: 0 });
    await conferir();
    expect(aws.chamadas.filter(c => c.corpo.CollectionId === DA_FESTA.principal)).toHaveLength(2);
  });

  it('quem saiu da busca do álbum: só "saiu", sem contar foto nenhuma', async () => {
    aws.semeia(DO_ALBUM.principal, MARCA_SAIU, ['pessoa-A']);
    novoPedido('A');
    const c = (await (await conferir()).json()).conferencia;
    expect(c).toMatchObject({ presenca: 'saiu' });
    expect(c.fotos).toBeUndefined();
  });

  it('quem saiu da busca na própria festa: só "saiu", mesmo aparecendo nas fotos', async () => {
    aws.semeia(DA_FESTA.principal, MARCA_SAIU, ['pessoa-A']);
    novoPedido('A');
    const c = (await (await conferir()).json()).conferencia;
    expect(c).toMatchObject({ presenca: 'saiu' });
    expect(c.fotos).toBeUndefined();
  });

  it('a saída antiga (na coleção à parte) continua valendo', async () => {
    aws.semeia(DO_ALBUM.sair, 'pessoa-antiga', ['pessoa-A']);
    const cred = /** @type {any} */ ({ id: 'AKIDTESTE', segredo: 'segredo', regiao: 'us-east-1' });
    expect(await saiuDaBusca(cred, ALBUM.slug, selfie('A'), { temSair: true })).toBe('saiu');
    expect(await saiuDaBusca(cred, ALBUM.slug, selfie('B'), { temSair: true })).toBe('nao');
  });

  it('a saída no álbum não respondeu: nada é contado ("não conferido"), e dá para procurar de novo', async () => {
    novoPedido('A');
    const f = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input, /** @type {any} */ init = {}) => {
      const corpo = String(init.body || '');
      if (corpo.includes(DO_ALBUM.principal)) return Response.json({ __type: 'ThrottlingException' }, { status: 400 });
      return f(input, init);
    }));
    const c = (await (await conferir()).json()).conferencia;
    expect(c).toMatchObject({ presenca: 'nao-conferido' });
    expect(c.fotos).toBeUndefined();
    vi.stubGlobal('fetch', f);
    expect((await (await conferir()).json()).conferencia).toMatchObject({ fotos: 1 });
  });

  it('sem rosto no quadro de frente: "sem-rosto"', async () => {
    novoPedido('Z');
    expect((await (await conferir()).json()).conferencia).toMatchObject({ presenca: 'sem-rosto' });
  });

  it('a busca pelo rosto desligada no projeto, pedido decidido ou sem o quadro: recusado sem chamar a AWS', async () => {
    novoPedido('A');
    await saveEvents(env, [structuredClone(ALBUM), { ...structuredClone(FESTA), buscaRosto: false }]);
    expect((await conferir()).status).toBe(409);
    await saveEvents(env, [structuredClone(ALBUM), structuredClone(FESTA)]);
    r2.clear();
    expect((await conferir()).status).toBe(404);
    // Com o quadro ainda guardado: é o status que barra, não a falta da foto.
    r2.set(chaveDaSelfie(FESTA.slug, ID), Uint8Array.from(Buffer.from(selfie('A'), 'base64')));
    for (const status of ['aprovado', 'recusado']) {
      db.sqlite.prepare('UPDATE acesso_pedido SET status = ?').run(status);
      expect((await conferir()).status, status).toBe(404);
    }
    expect((await conferir('x')).status).toBe(400);
    expect(aws.chamadas).toEqual([]);
  });

  it(`o custo tem teto: 120 por hora por IP e ${ACESSO_CONFERENCIAS_DIA} por dia no site inteiro`, async () => {
    aws.imagem(selfie('C'), ['pessoa-C']);
    novoPedido('C');
    for (let i = 0; i < 120; i++) expect((await conferir(ID, { ip: '198.51.100.1' })).status).toBe(200);
    expect((await conferir(ID, { ip: '198.51.100.1' })).status).toBe(429);
    for (let i = 120; i < ACESSO_CONFERENCIAS_DIA; i++) expect((await conferir(ID, { ip: `198.51.100.${2 + (i % 200)}` })).status).toBe(200);
    const antes = aws.chamadas.length;
    expect((await conferir(ID, { ip: '192.0.2.77' })).status).toBe(429);
    expect(aws.chamadas).toHaveLength(antes);
  }, 60_000);
});

// Aprovação automática (6.6.0, pedido do dono: "aprove automático todo mundo
// que tem fotos no evento", "já libere na hora dizendo o motivo", "me
// notifique caso alguém precise ser liberado" e "guarde as fotos"). O pedido
// da página nova (`busca: true`) procura o quadro de frente nas fotos da festa:
// quem aparece entra na hora (o cookie de acesso vem na resposta) e os quadros
// ficam para quem aprova conferir; quem não aparece fica para quem aprova, e o
// dono recebe um aviso (no máximo um a cada 15 min).
describe('a aprovação automática de quem aparece nas fotos da festa', () => {
  /** @type {ReturnType<typeof d1Sqlite>} */ let db;
  /** @type {Map<string, Uint8Array>} */ let r2;
  /** @type {Promise<any>[]} */ let esperas;
  /** @type {string[]} */ let emails;
  const TOKEN = 'e'.repeat(64);
  const DONO = `__Host-session=${TOKEN}`;
  const DESAFIO = 'virar-sorrir';

  beforeEach(async () => {
    db = d1Sqlite();
    r2 = new Map();
    esperas = [];
    emails = [];
    env.FOTOS_R2 = {
      async get(/** @type {string} */ k) { const v = r2.get(k); return v ? { body: new Response(v).body, async arrayBuffer() { return v.slice().buffer; } } : null; },
      async put(/** @type {string} */ k, /** @type {Uint8Array} */ v) { r2.set(k, new Uint8Array(v)); return {}; },
      async delete(/** @type {string} */ k) { r2.delete(k); },
    };
    env.CONSENT_DB = db;
    env.RESEND_API_KEY = 're_teste';
    env.ADMIN_EMAIL = 'dono@example.com';
    await env.FOTOS.put(`admin_session:${TOKEN}`, JSON.stringify({ createdAt: Date.now() }));
    const antes = /** @type {any} */ (globalThis.fetch);
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input, /** @type {any} */ init = {}) => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      if (url.host === 'api.resend.com') { emails.push(String(init.body || '')); return Response.json({ id: 'x' }); }
      return antes(input, init);
    }));
  });

  /** @param {string} letra @param {Record<string, any>} [extra] */
  async function pedir(letra, extra = {}) {
    const corpo = {
      slug: FESTA.slug, nome: 'Fulana de Tal Exemplo', recado: '', quadros: [selfie(letra), selfie(letra), selfie(letra)], desafio: DESAFIO,
      aceite: true, busca: true, turnstileToken: 'tok', company_website: '', form_token: await mintFormToken(env, `acesso:${FESTA.slug}:${DESAFIO}`, { preAged: true }), ...extra,
    };
    const res = await worker.fetch(new Request('https://entrenos2026.com/api/acesso/pedir', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' }, body: JSON.stringify(corpo) }), env, { waitUntil: (/** @type {Promise<any>} */ p) => { esperas.push(p); } });
    await Promise.all(esperas.splice(0));
    return res;
  }
  const pedido = () => /** @type {any} */ (db.sqlite.prepare('SELECT * FROM acesso_pedido ORDER BY criado_em DESC LIMIT 1').get());
  const quadrosNoR2 = (/** @type {string} */ id) => [1, 2, 3].filter(n => r2.has(chaveDaSelfie(FESTA.slug, id, n))).length;

  it('quem aparece nas fotos da festa entra na hora: a resposta diz quantas fotos e já traz o cookie de acesso; os quadros ficam para conferir', async () => {
    const res = await pedir('A');
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j).toMatchObject({ ok: true, aprovado: true, fotos: 1 });
    // 6.6.1: as fotos da pessoa (a busca pelo rosto) vêm junto, com a chave de cada foto.
    expect(j.minhas.resultados).toEqual([expect.objectContaining({ id: 'FOTO_DA_FESTA_0001', k: expect.stringMatching(new RegExp(`^${FESTA.slug}\\.`)) })]);
    expect(Array.isArray(j.minhas.faces)).toBe(true);
    const cookies = res.headers.getSetCookie();
    expect(cookies.some(c => c.startsWith(`acesso_${FESTA.slug}=`))).toBe(true);
    const p = pedido();
    expect(p).toMatchObject({ status: 'aprovado', auto: 1 });
    expect(JSON.parse(p.conferencia)).toMatchObject({ fotos: 1 });
    expect(quadrosNoR2(p.id)).toBe(3);
    // Buscas na coleção da festa (a conferência e a das fotos da pessoa); nada indexado.
    expect(aws.chamadas.filter(c => c.op === 'SearchFacesByImage' && c.corpo.CollectionId === DA_FESTA.principal).length).toBeGreaterThanOrEqual(1);
    expect(aws.chamadas.some(c => c.op === 'IndexFaces')).toBe(false);
    // Ninguém precisa ser avisado.
    expect(emails).toEqual([]);
    // O aceite gravado é o texto novo, que fala da busca ao enviar.
    const { ACESSO_ACEITE } = await import('../src/ui/acesso.js');
    expect(/** @type {any} */ (db.sqlite.prepare("SELECT consent_text FROM image_use_consent WHERE drive_target = 'acesso'").get()).consent_text).toBe(ACESSO_ACEITE);
  });

  it('quem saiu da busca na festa não entra sozinho: espera quem aprova', async () => {
    aws.semeia(DA_FESTA.principal, MARCA_SAIU, ['pessoa-A']);
    const res = await pedir('A');
    expect(await res.json()).toEqual({ ok: true, aprovado: false });
    expect(pedido()).toMatchObject({ status: 'pendente', auto: 0 });
  });

  it('a foto oculta não vai nas "minhas fotos" de quem entrou na hora', async () => {
    aws.semeia(DA_FESTA.principal, 'cap:FOTO_DA_FESTA_0002', ['pessoa-A']);
    await saveEvents(env, [structuredClone(ALBUM), { ...structuredClone(FESTA), fotosOcultas: ['FOTO_DA_FESTA_0001'] }]);
    const j = await (await pedir('A')).json();
    expect(j.aprovado).toBe(true);
    expect(j.minhas.resultados.map((/** @type {any} */ x) => x.id)).toEqual(['FOTO_DA_FESTA_0002']);
  });

  it('sem o campo do aceite: recusado, sem guardar a selfie nem chamar a AWS', async () => {
    expect((await pedir('A', { aceite: undefined })).status).toBe(400);
    expect(pedido()).toBeUndefined();
    expect(r2.size).toBe(0);
    expect(aws.chamadas).toEqual([]);
  });

  it('quem aprova vê o liberado com as fotos; "Está certo" apaga as fotos', async () => {
    await pedir('A');
    const p = pedido();
    const painel = await (await worker.fetch(new Request(`${SITE}/api/acesso/painel?slug=${FESTA.slug}`, { headers: { Cookie: DONO } }), env, ctx)).json();
    expect(painel.liberados.map((/** @type {any} */ x) => x.id)).toEqual([p.id]);
    expect(painel.pendentes).toEqual([]);
    const ok = await worker.fetch(new Request(`${SITE}/api/acesso/conferido`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: DONO }, body: JSON.stringify({ slug: FESTA.slug, id: p.id }) }), env, ctx);
    expect(ok.status).toBe(200);
    expect(quadrosNoR2(p.id)).toBe(0);
    expect(pedido().auto).toBe(2);
    // Sem o dono: recusado.
    const sem = await worker.fetch(new Request(`${SITE}/api/acesso/conferido`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: FESTA.slug, id: p.id }) }), env, ctx);
    expect(sem.status).not.toBe(200);
  });

  it('quem não aparece fica para quem aprova, e o dono recebe UM aviso a cada 15 min (sem o nome de ninguém)', async () => {
    const res = await pedir('Z');
    expect(await res.json()).toEqual({ ok: true, aprovado: false });
    expect(res.headers.getSetCookie().some(c => c.startsWith(`acesso_${FESTA.slug}=`))).toBe(false);
    expect(pedido()).toMatchObject({ status: 'pendente', auto: 0 });
    expect(quadrosNoR2(pedido().id)).toBe(3);
    expect(emails).toHaveLength(1);
    expect(emails[0]).toContain(`/acesso/${FESTA.slug}`);
    expect(emails[0]).not.toContain('Fulana');
    await pedir('Z', { nome: 'Ciclana Outra Pessoa' });
    expect(emails).toHaveLength(1);
  });

  it('a página antiga (sem `busca`) não procura nada: o pedido fica para quem aprova, com o aceite antigo', async () => {
    const res = await pedir('A', { busca: undefined });
    expect(await res.json()).toEqual({ ok: true, aprovado: false });
    expect(aws.chamadas).toEqual([]);
    expect(pedido()).toMatchObject({ status: 'pendente' });
    const { ACESSO_ACEITE_V1 } = await import('../src/ui/acesso.js');
    expect(/** @type {any} */ (db.sqlite.prepare("SELECT consent_text FROM image_use_consent WHERE drive_target = 'acesso'").get()).consent_text).toBe(ACESSO_ACEITE_V1);
  });

  it('com a busca desligada no projeto, sem as chaves da AWS: fica para quem aprova', async () => {
    await saveEvents(env, [structuredClone(ALBUM), { ...structuredClone(FESTA), buscaRosto: false }]);
    expect((await (await pedir('A')).json()).aprovado).toBe(false);
    await saveEvents(env, [structuredClone(ALBUM), structuredClone(FESTA)]);
    delete env.AWS_ACCESS_KEY_ID;
    expect((await (await pedir('A', { nome: 'Outra Pessoa Teste' })).json()).aprovado).toBe(false);
    expect(aws.chamadas).toEqual([]);
  });

  it('com a Amazon respondendo erro, o pedido é aceito e fica para quem aprova', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // Só a busca das fotos falha (coleção da festa); a conferência da saída no álbum responde.
    let falhou = 0;
    aws.falha('SearchFacesByImage', c => (c.CollectionId === colecoes(FESTA.slug).principal ? (falhou++, aws.erro('InternalServerError')) : null));
    const res = await pedir('A');
    expect(await res.json()).toEqual({ ok: true, aprovado: false });
    expect(falhou).toBeGreaterThan(0);
    expect(pedido()).toMatchObject({ status: 'pendente' });
  });

  it('os quadros de um liberado que ninguém conferiu saem no prazo (cron)', async () => {
    const { podaPedidos } = await import('../src/acesso.js');
    await pedir('A');
    const p = pedido();
    db.sqlite.prepare("UPDATE acesso_pedido SET decidido_em = '2026-01-01T00:00:00.000Z' WHERE id = ?").run(p.id);
    await podaPedidos(env);
    expect(quadrosNoR2(p.id)).toBe(0);
    expect(/** @type {any} */ (db.sqlite.prepare('SELECT auto FROM acesso_pedido WHERE id = ?').get(p.id))?.auto ?? 2).toBe(2);
  });

  /** POST de quem aprova. @param {string} rota @param {Record<string, any>} [corpo] @param {string} [cookie] */
  const aprovador = (rota, corpo = {}, cookie = DONO) => worker.fetch(new Request(`${SITE}/api/acesso/${rota}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ slug: FESTA.slug, ...corpo }) }), env, ctx);
  const painel = async () => (await worker.fetch(new Request(`${SITE}/api/acesso/painel?slug=${FESTA.slug}`, { headers: { Cookie: DONO } }), env, ctx)).json();

  it('quem foi cancelado não volta sozinho: o pedido seguinte espera quem aprova', async () => {
    await pedir('A');
    expect((await aprovador('cancelar', { pessoa: pedido().pessoa })).status).toBe(200);
    expect((await (await pedir('A')).json()).aprovado).toBe(false);
    expect(pedido().status).toBe('pendente');
    // Outro nome segue entrando na hora (a pausa é só a do "Fechar todos").
    expect((await (await pedir('B', { nome: 'Ciclana Outra Pessoa' })).json()).aprovado).toBe(true);
    // Na mão, quem aprova ainda pode deixar entrar.
    db.sqlite.prepare("DELETE FROM acesso_pedido WHERE status != 'pendente'").run();
    expect((await aprovador('decidir', { id: pedido().id, decisao: 'aprovar' })).status).toBe(200);
  });

  it('"Fechar todos" pausa a aprovação automática até o dono religar', async () => {
    expect((await aprovador('fechar-todos', { confirma: 'FECHAR' })).status).toBe(200);
    expect((await (await pedir('A')).json()).aprovado).toBe(false);
    expect(await painel()).toMatchObject({ autoPausada: true, dono: true });
    expect((await aprovador('religar', {}, '')).status).toBe(401);
    // Nem a editora, que aprova e fecha, religa.
    const album = structuredClone(ALBUM);
    await aplicaSenhaEditora({ editoraSenhaNova: 'mag-edita-2026' }, /** @type {any} */ (album));
    const festa = (await getEvents(env, true)).find(e => e.slug === FESTA.slug);
    await saveEvents(env, [album, /** @type {any} */ (festa)]);
    const entrou = await worker.fetch(new Request('https://entrenos2026.com/api/editora/entrar', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': '203.0.113.9' }, body: `slug=${ALBUM.slug}&senha=mag-edita-2026` }), env, ctx);
    const editora = (entrou.headers.get('Set-Cookie') || '').split(';')[0];
    expect((await worker.fetch(new Request(`${SITE}/api/acesso/painel?slug=${FESTA.slug}`, { headers: { Cookie: editora } }), env, ctx)).status).toBe(200);
    expect((await aprovador('religar', {}, editora)).status).toBe(401);
    expect((await aprovador('religar')).status).toBe(200);
    expect(await painel()).toMatchObject({ autoPausada: false });
    expect((await (await pedir('B', { nome: 'Ciclana Outra Pessoa' })).json()).aprovado).toBe(true);
  });

  it('cancelar em "Quem já entrou" apaga os quadros e tira o cartão de "Liberados sozinhos"', async () => {
    await pedir('A');
    const p = pedido();
    expect((await aprovador('cancelar', { pessoa: p.pessoa })).status).toBe(200);
    expect(quadrosNoR2(p.id)).toBe(0);
    expect((await painel()).liberados).toEqual([]);
  });

  it('o cartão que ficou de uma pessoa já cancelada também se resolve em "Cancelar acesso"', async () => {
    await pedir('A');
    const p = pedido();
    db.sqlite.prepare("UPDATE acesso_pessoa SET cancelada_em = '2026-12-01T00:00:00.000Z'").run();
    expect((await aprovador('cancelar', { pessoa: p.pessoa })).status).toBe(200);
    expect(quadrosNoR2(p.id)).toBe(0);
    expect((await aprovador('cancelar', { pessoa: p.pessoa })).status).toBe(404);
  });

  it('"Fechar todos" também apaga os quadros de quem tinha entrado sozinho', async () => {
    await pedir('A');
    const p = pedido();
    await aprovador('fechar-todos', { confirma: 'FECHAR' });
    expect(quadrosNoR2(p.id)).toBe(0);
    expect((await painel()).liberados).toEqual([]);
  });

  it.each([
    ['em "Em breve"', { comingSoon: true }],
    ['com a validade vencida', { disponivelAte: '2026-01-01T00:00:00.000Z' }],
  ])('%s: a aprovação vale, mas nenhum id nem chave de foto vai na resposta', async (_nome, extra) => {
    await saveEvents(env, [structuredClone(ALBUM), { ...structuredClone(FESTA), ...extra }]);
    const corpo = await (await pedir('A')).json();
    expect(corpo).toMatchObject({ aprovado: true, fotos: 1 });
    expect(corpo.minhas).toBeUndefined();
    expect(JSON.stringify(corpo)).not.toContain('FOTO_DA_FESTA');
  });
});
