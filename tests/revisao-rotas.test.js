// Defeitos das rotas e do cron apontados na revisão de dez/2026, pelo
// comportamento: o que sai no healthz, no IndexNow, no aviso e nas respostas.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker, { mintFormToken } from '../src/index.js';
import { atualizaPorFaces, colecoes } from '../src/rosto.js';
import { rekognitionFalsa } from './helpers/rekognition.js';
import { noteDegraded, resetDegraded } from '../src/degradacao.js';
import { saveEvents } from '../src/projetos.js';
import { ErroAws } from '../src/aws.js';
import { withDurableObjects } from './helpers/do.js';
import { ctxColetor } from './helpers/ctx.js';

const SITE = 'https://fotos.lucafchala.com';
const ehTurnstile = (/** @type {any} */ input) => URL.canParse(String(input)) && new URL(String(input)).hostname === 'challenges.cloudflare.com';
const SESSAO = 'e'.repeat(64);

function kv() {
  /** @type {Map<string, { v: string, metadata?: any }>} */
  const m = new Map();
  return {
    m,
    async get(/** @type {string} */ k) { return m.has(k) ? /** @type {any} */ (m.get(k)).v : null; },
    async getWithMetadata(/** @type {string} */ k) { const x = m.get(k); return { value: x ? x.v : null, metadata: x?.metadata ?? null }; },
    async put(/** @type {string} */ k, /** @type {string} */ v, /** @type {any} */ o = {}) { m.set(k, { v, metadata: o.metadata }); },
    async delete(/** @type {string} */ k) { m.delete(k); },
    async list(/** @type {{ prefix?: string }} */ o = {}) { return { keys: [...m].filter(([k]) => k.startsWith(o.prefix || '')).map(([name, x]) => ({ name, metadata: x.metadata })), list_complete: true, cursor: undefined }; },
  };
}

/** @type {any} */ let env;
beforeEach(() => {
  resetDegraded();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  env = withDurableObjects({ FOTOS: kv(), SIGNING_SECRET: 's'.repeat(48) });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); resetDegraded(); });

const healthz = async (/** @type {Record<string, string>} */ headers = {}) => (await worker.fetch(new Request(`${SITE}/api/healthz`, { headers }), env, ctxColetor())).text();

describe('healthz público', () => {
  const segredo = 'User: arn:aws:iam::123456789012:user/indexador não pode; projeto-oculto';

  it('mostra o rótulo e o tipo do erro, sem a mensagem crua nem o slug', async () => {
    noteDegraded('busca pelo rosto falhou', segredo, new ErroAws('AccessDeniedException', 400, segredo));
    const texto = await healthz();
    expect(texto).toContain('busca pelo rosto falhou');
    expect(texto).toContain('AWS AccessDeniedException');
    for (const s of ['123456789012', 'indexador', 'projeto-oculto', 'arn:aws']) expect(texto).not.toContain(s);
  });

  it('o dono logado segue vendo o detalhe', async () => {
    await env.FOTOS.put(`admin_session:${SESSAO}`, JSON.stringify({ createdAt: Date.now() }));
    noteDegraded('busca nas fotos falhou', 'projeto-oculto');
    expect(await healthz({ Cookie: `__Host-session=${SESSAO}` })).toContain('projeto-oculto');
    expect(await healthz()).not.toContain('projeto-oculto');
  });
});

describe('IndexNow com a pasta de um álbum ilegível', () => {
  it('avisa o resto do site e mantém o que já tinha avisado daquele álbum', async () => {
    const { urlsDoIndexNow } = await import('../src/sitemap.js');
    const { INDEXNOW_KV } = await import('../src/indexnow.js');
    const base = { accessType: 'public', visible: true, comingSoon: false };
    const eventos = [
      { id: '1', slug: 'comum', title: 'Comum', ...base, driveUrl: 'https://drive.google.com/drive/folders/PASTA_COMUM_001' },
      { id: '2', slug: 'quebrado', title: 'Quebrado', ...base, galeriaCapitulos: true, driveUrl: 'https://drive.google.com/drive/folders/PASTA_QUEBRADA_1' },
    ];
    const antigo = `${SITE}/galeria/quebrado/evento-antigo`;
    await env.FOTOS.put(INDEXNOW_KV, JSON.stringify([antigo, `${SITE}/galeria/saiu-do-site`]));
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nao ha', { status: 404 })));
    const urls = await urlsDoIndexNow(env, eventos);
    expect(urls).toContain(`${SITE}/comum`);
    expect(urls).toContain(`${SITE}/galeria/quebrado`);
    expect(urls).toContain(antigo);
    expect(urls).not.toContain(`${SITE}/galeria/saiu-do-site`);
  });
});

describe('aviso de fotos novas', () => {
  const EV = { id: '1', slug: 'album', title: 'Álbum', accessType: 'public', galeriaCapitulos: true, visible: true, comingSoon: false, driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001' };

  for (const [caso, extra] of /** @type {[string, any][]} */ ([
    ['oculto', { visible: false }], ['em breve', { comingSoon: true }],
    ['com controle de acesso', { controleAprovacao: true }], ['vencido', { disponivelAte: '2000-01-01T00:00:00.000Z' }],
  ])) {
    it(`álbum ${caso}: não avisa e apaga o pendente`, async () => {
      const { controleLigado } = await import('../src/controle.js');
      const { avisosDoCron } = await import('../src/rota-aviso.js');
      if (caso === 'com controle de acesso') expect(controleLigado({ ...EV, ...extra })).toBe(true);
      await saveEvents(env, [{ ...EV, ...extra }]);
      await env.FOTOS.put('aviso:pendente:album', JSON.stringify({ n: 1, caps: {}, desde: 0 }));
      expect(await avisosDoCron(env)).toEqual([]);
      expect(env.FOTOS.m.has('aviso:pendente:album')).toBe(false);
      expect(env.FOTOS.m.has('aviso:ultimo:album')).toBe(false);
    });
  }

  it('o KV falhando no meio do envio não perde o aviso', async () => {
    const { enviaPendentes } = await import('../src/aviso.js');
    await env.FOTOS.put('aviso:pendente:album', JSON.stringify({ n: 1, caps: {}, desde: 0 }));
    env.FOTOS.list = async () => { throw new Error('KV list'); };
    await expect(enviaPendentes(env, [{ slug: 'album', titulo: 'Álbum', nomes: {}, link: () => SITE }])).rejects.toThrow('KV list');
    expect(env.FOTOS.m.has('aviso:pendente:album') || env.FOTOS.m.has('aviso:envio:album')).toBe(true);
  });

  it('tocar no aviso abre o link mesmo quando a aba aberta recusa navegar', async () => {
    const { SERVICE_WORKER } = await import('../src/aviso.js');
    /** @type {Record<string, any>} */ const ouvintes = {};
    const abertas = /** @type {string[]} */ ([]);
    const aba = { url: `${SITE}/x`, focus: async () => {}, navigate: async () => { throw new TypeError('não controlada'); } };
    const self = { location: { origin: SITE }, addEventListener: (/** @type {string} */ t, /** @type {any} */ f) => { ouvintes[t] = f; }, clients: { matchAll: async () => [aba], openWindow: async (/** @type {string} */ u) => { abertas.push(u); } } };
    new Function('self', SERVICE_WORKER)(self);
    /** @type {Promise<any> | undefined} */ let espera;
    ouvintes.notificationclick({ notification: { close() {}, data: { u: '/novas' } }, waitUntil: (/** @type {Promise<any>} */ p) => { espera = p; } });
    await espera;
    expect(abertas).toEqual(['/novas']);
  });
});

describe('o painel e os endereços com índice de rostos', () => {
  const EV = { id: '1', slug: 'album', title: 'Álbum', accessType: 'public', driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001' };
  /** @param {string} metodo @param {string} rota @param {any} corpo */
  async function dono(metodo, rota, corpo) {
    await env.FOTOS.put(`admin_session:${SESSAO}`, JSON.stringify({ createdAt: Date.now() }));
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nao ha', { status: 404 })));
    return worker.fetch(new Request(SITE + rota, { method: metodo, headers: { 'Content-Type': 'application/json', Origin: SITE, Cookie: `__Host-session=${SESSAO}`, 'CF-Connecting-IP': '198.51.100.1' }, body: JSON.stringify(corpo) }), env, ctxColetor());
  }

  for (const [caso, ev, chave] of /** @type {[string, any, [string, string] | null][]} */ ([
    ['ligada', { ...EV, buscaRosto: true }, null],
    ['desligada, com o índice marcado', EV, ['rosto-apagar:album', '{"motivo":"desligado","quando":1}']],
    ['desligada, com rostos anotados', EV, ['rosto-estado:album', JSON.stringify({ vistas: [':FOTO_TESTE_0001'] })]],
  ])) {
    it(`busca pelo rosto ${caso}: o endereço não muda`, async () => {
      await saveEvents(env, [ev]);
      if (chave) await env.FOTOS.put(...chave);
      const res = await dono('PUT', '/api/events/1', { ...ev, slug: 'outro' });
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/busca pelo rosto/);
    });
  }

  it('sem índice nenhum, o endereço muda', async () => {
    await saveEvents(env, [EV]);
    expect((await dono('PUT', '/api/events/1', { ...EV, slug: 'outro' })).status).toBe(200);
  });

  it('criar com a busca ligada num endereço já usado tira a marca de apagar antiga', async () => {
    await saveEvents(env, []);
    await env.FOTOS.put('rosto-apagar:album', '{"motivo":"excluido","quando":1}');
    expect((await dono('POST', '/api/events', { ...EV, buscaRosto: true })).status).toBe(201);
    expect(env.FOTOS.m.has('rosto-apagar:album')).toBe(false);
  });

  it('a senha da prévia não pode ser a da editora, em nenhuma ordem', async () => {
    const { aplicaSenhaPrevia, aplicaSenhaEditora } = await import('../src/rota-previa.js');
    const ev = { ...EV };
    expect(await aplicaSenhaEditora({ editoraSenhaNova: 'girassol26' }, ev)).toBe('');
    expect(await aplicaSenhaPrevia({ previaSenhaNova: 'girassol26' }, ev)).toMatch(/diferente da senha da editora/);
    expect(await aplicaSenhaPrevia({ previaSenhaNova: 'girassol26', editoraRemover: true }, ev)).toBe('');
  });
});

describe('erros da AWS na busca', () => {
  const CRED = { chave: 'AKIDEXAMPLE', segredo: 'segredo', regiao: 'sa-east-1' };
  const FACE = '00000001-aaaa-bbbb-cccc-000000000001';
  const responde = (/** @type {string} */ tipo) => async () => new Response(JSON.stringify({ __type: tipo, message: tipo }), { status: 400 });

  it('atualizar: falha da AWS é erro, e não "nenhuma foto nova"', async () => {
    await expect(atualizaPorFaces(CRED, 'album', [FACE], [], { fetch: responde('AccessDeniedException') })).rejects.toThrow('AccessDeniedException');
    // O rosto que já não existe continua valendo como nada.
    expect((await atualizaPorFaces(CRED, 'album', [FACE], [], { fetch: responde('InvalidParameterException') })).resultados).toEqual([]);
  });

  it('atualizar: a marca de quem saiu vale mesmo pouco parecida, e foto só entra na régua dela', async () => {
    // Como a Rekognition: só devolve o que passa do corte pedido.
    const com = (/** @type {[string, number][]} */ achados) => async (/** @type {any} */ _u, /** @type {any} */ init) => {
      const corte = JSON.parse(String(init.body)).FaceMatchThreshold;
      return new Response(JSON.stringify({ FaceMatches: achados.filter(([, sim]) => sim >= corte).map(([ExternalImageId, Similarity]) => ({ Similarity, Face: { FaceId: FACE, ExternalImageId } })) }));
    };
    const ids = async (/** @type {[string, number][]} */ a) => (await atualizaPorFaces(CRED, 'album', [FACE], [], { fetch: /** @type {any} */ (com(a)) })).resultados.map(r => r.id);
    expect(await ids([['cap:FOTO_AAAAAAAA01', 90], ['cap:FOTO_AAAAAAAA02', 60]])).toEqual(['FOTO_AAAAAAAA01']);
    expect(await ids([['cap:FOTO_AAAAAAAA01', 90], ['saiu', 60]])).toEqual([]);
  });

  it('excesso na 2ª selfie: responde com o que a 1ª achou', async () => {
    const aws = rekognitionFalsa();
    const selfie = (/** @type {string} */ l) => '/9j/' + l.repeat(196);
    aws.imagem(selfie('A'), ['ana']);
    aws.imagem(selfie('B'), ['ana']);
    aws.semeia(colecoes('album').principal, 'cap:FOTO_TESTE_0001', ['ana']);
    let buscas = 0;
    aws.falha('SearchFacesByImage', () => (++buscas > 1 ? new Response(JSON.stringify({ __type: 'ThrottlingException' }), { status: 400 }) : null));
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input, /** @type {any} */ init = {}) => {
      if (ehTurnstile(input)) return Response.json({ success: true });
      return aws.atende(input, init) || new Response('x', { status: 599 });
    }));
    Object.assign(env, { TURNSTILE_SECRET_KEY: 'ts', AWS_ACCESS_KEY_ID: CRED.chave, AWS_SECRET_ACCESS_KEY: CRED.segredo });
    await saveEvents(env, [{ id: '1', slug: 'album', title: 'Álbum', accessType: 'public', buscaRosto: true, driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001' }]);
    const corpo = { slug: 'album', imagens: [selfie('A'), selfie('B')], aceite: true, turnstileToken: 'tok', company_website: '', form_token: await mintFormToken(env, 'busca-rosto', { preAged: true }) };
    const res = await worker.fetch(new Request(`${SITE}/api/rosto/buscar`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' }, body: JSON.stringify(corpo) }), env, ctxColetor());
    expect(buscas).toBe(2);
    expect(res.status).toBe(200);
    expect((await res.json()).resultados.map((/** @type {any} */ r) => r.id)).toEqual(['FOTO_TESTE_0001']);
  });
});

describe('a saída em família', () => {
  it('chega ao álbum que já tem índice, mesmo com a busca dele desligada', async () => {
    const aws = rekognitionFalsa();
    const selfie = '/9j/' + 'A'.repeat(196);
    aws.imagem(selfie, ['ana']);
    aws.semeia(colecoes('album').principal, 'cap:FOTO_TESTE_0001', ['ana']);
    aws.semeia(colecoes('festa').principal, 'cap:FOTO_TESTE_0002', ['ana']);
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input, /** @type {any} */ init = {}) => {
      if (ehTurnstile(input)) return Response.json({ success: true });
      return aws.atende(input, init) || new Response('x', { status: 599 });
    }));
    Object.assign(env, { TURNSTILE_SECRET_KEY: 'ts', AWS_ACCESS_KEY_ID: 'AKIDEXAMPLE', AWS_SECRET_ACCESS_KEY: 'segredo' });
    const base = { accessType: 'public', driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001' };
    await saveEvents(env, [{ ...base, id: '1', slug: 'album', title: 'Álbum', buscaRosto: true }, { ...base, id: '2', slug: 'festa', title: 'Festa', accessType: 'aprovacao', albumPai: 'album' }, { ...base, id: '3', slug: 'sem-indice', title: 'Outro', accessType: 'aprovacao', albumPai: 'album' }]);
    await env.FOTOS.put('rosto-apagar:festa', '{"motivo":"desligado","quando":1}');
    const corpo = { slug: 'album', imagem: selfie, aceite: true, turnstileToken: 'tok', company_website: '', form_token: await mintFormToken(env, 'busca-rosto', { preAged: true }) };
    const res = await worker.fetch(new Request(`${SITE}/api/rosto/sair`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' }, body: JSON.stringify(corpo) }), env, ctxColetor());
    expect(res.status).toBe(200);
    expect(/** @type {any[]} */ (aws.rostos(colecoes('festa').principal)).map(f => f.ext)).not.toContain('cap:FOTO_TESTE_0002');
    expect(aws.rostos(colecoes('sem-indice').principal)).toBeNull();
  });
});

describe('o que os robôs e a home recebem', () => {
  it('/api/recentes não lista projeto com controle de acesso nem vencido', async () => {
    const base = { accessType: 'public', visible: true };
    await saveEvents(env, [{ ...base, id: '1', slug: 'aberto', title: 'A' }, { ...base, id: '2', slug: 'com-controle', title: 'B', controleEmail: true }, { ...base, id: '3', slug: 'vencido', title: 'C', disponivelAte: '2000-01-01T00:00:00.000Z' }]);
    const r = await (await worker.fetch(new Request(`${SITE}/api/recentes`), env, ctxColetor())).json();
    expect(r.galerias.map((/** @type {any} */ g) => g.slug)).toEqual(['aberto']);
  });

  it('o robots.txt fecha a rota de vídeo', async () => {
    const t = await (await worker.fetch(new Request(`${SITE}/robots.txt`), env, ctxColetor())).text();
    expect(t).toContain('Disallow: /galeria/*/video/');
    expect(t).toContain('Disallow: /galeria/*/*/video/');
  });
});
