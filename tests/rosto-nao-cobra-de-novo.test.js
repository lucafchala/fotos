// O indexador não paga a AWS duas vezes pela mesma coisa.
//
// 1. A conta do dia (`dia`/`noDia`, o teto ROSTO_FOTOS_POR_DIA) só sobe no
//    mesmo dia: um POST do estado com `noDia: 0`, com um dia passado ou com um
//    dia no futuro não devolve o teto inteiro ao indexador.
// 2. Uma foto cujo IndexFaces respondeu fica "vista" mesmo que uma leitura da
//    busca nas fotos (DetectLabels etc.) falhe: a próxima execução não paga o
//    IndexFaces de novo. A foto sem rosto não aparece no ListFaces, então só a
//    marca `vistas` a protege.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { gravaEstadoDoIndexador } from '../src/busca.js';
import { AQUECE_LARGURAS } from '../src/config.js';
import { rekognitionFalsa } from './helpers/rekognition.js';

const SITE = 'https://site.test';
const SLUG = 'album-teste';
const hoje = () => new Date().toISOString().slice(0, 10);
const diaMais = (/** @type {number} */ n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

function kv() {
  /** @type {Map<string, string>} */
  const m = new Map();
  return { FOTOS: { get: async (/** @type {string} */ k) => m.get(k) ?? null, put: async (/** @type {string} */ k, /** @type {string} */ v) => { m.set(k, v); }, delete: async (/** @type {string} */ k) => { m.delete(k); } } };
}
const conta = async (/** @type {any} */ env) => JSON.parse(await env.FOTOS.get(`rosto-estado:${SLUG}`));

describe('1. a conta do dia só sobe', () => {
  it('noDia 0 no mesmo dia não zera a conta', async () => {
    const env = kv();
    await gravaEstadoDoIndexador(env, SLUG, { dia: hoje(), noDia: 300 });
    const r = await gravaEstadoDoIndexador(env, SLUG, { dia: hoje(), noDia: 0 });
    expect(r.noDia).toBe(300);
    expect((await conta(env)).noDia).toBe(300);
  });

  it('um dia passado não apaga a conta de hoje', async () => {
    const env = kv();
    await gravaEstadoDoIndexador(env, SLUG, { dia: hoje(), noDia: 300 });
    const r = await gravaEstadoDoIndexador(env, SLUG, { dia: diaMais(-1), noDia: 5 });
    expect([r.dia, r.noDia]).toEqual([hoje(), 300]);
  });

  it('um dia no futuro não vale', async () => {
    const env = kv();
    const r = await gravaEstadoDoIndexador(env, SLUG, { dia: diaMais(2), noDia: 1 });
    expect([r.dia, r.noDia]).toEqual(['', 0]);
    await gravaEstadoDoIndexador(env, SLUG, { dia: hoje(), noDia: 40 });
    const r2 = await gravaEstadoDoIndexador(env, SLUG, { dia: diaMais(1), noDia: 0 });
    expect([r2.dia, r2.noDia]).toEqual([hoje(), 40]);
  });

  it('a conta sobe normalmente, e um dia novo começa do que o indexador mandar', async () => {
    const env = kv();
    await gravaEstadoDoIndexador(env, SLUG, { dia: hoje(), noDia: 10 });
    expect((await gravaEstadoDoIndexador(env, SLUG, { dia: hoje(), noDia: 25 })).noDia).toBe(25);
    const env2 = kv();
    await env2.FOTOS.put(`rosto-estado:${SLUG}`, JSON.stringify({ v: 1, dia: diaMais(-1), noDia: 900 }));
    expect((await gravaEstadoDoIndexador(env2, SLUG, { dia: hoje(), noDia: 3 })).noDia).toBe(3);
  });

  it('estado guardado ilegível: grava o que veio', async () => {
    const env = kv();
    await env.FOTOS.put(`rosto-estado:${SLUG}`, '{quebrado');
    expect((await gravaEstadoDoIndexador(env, SLUG, { dia: hoje(), noDia: 7 })).noDia).toBe(7);
  });
});

describe('2. IndexFaces não é pago de novo quando a descrição falha', () => {
  /** @type {any} */ let estado;
  /** @type {ReturnType<typeof rekognitionFalsa>} */ let aws;
  const FOTO = 'FOTO_SEM_ROSTO_0001';
  const pagina = `<html><script type="application/json" id="g-dados" nonce="n">${JSON.stringify({ slug: SLUG, cap: 'evento-a', secoes: [{ nome: '', fotos: [[FOTO, 3000, 2000, `${FOTO}.jpg`, 1000]] }], autores: ['Fulano'] })}</script></html>`;
  beforeEach(() => {
    for (const nivel of /** @type {const} */ (['log', 'warn', 'error', 'info'])) vi.spyOn(console, nivel).mockImplementation(() => {});
    vi.stubEnv('ROSTO_PASSO_MS', '0');
    vi.stubEnv('ROSTO_SLUGS', SLUG);
    vi.stubEnv('ROSTO_SITE', SITE);
    vi.stubEnv('ROSTO_INDEXADOR_TOKEN', 't'.repeat(40));
    vi.stubEnv('ROSTO_AQUECE', '0');
    vi.stubEnv('AWS_ACCESS_KEY_ID', 'AKIDTESTE');
    vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'segredo');
    vi.stubEnv('GITHUB_ACTIONS', 'true');
    aws = rekognitionFalsa();
    estado = { vistas: [], descritas: [], qualidade: '', geracao: 0, geracaoPedida: 0, limpar: false, quentesLarguras: AQUECE_LARGURAS.join(','), origem: 'vazio', rosto: true };
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input, /** @type {any} */ init = {}) => {
      const daAws = aws.atende(input, init);
      if (daAws) return daAws;
      const url = new URL(typeof input === 'string' ? input : input.url);
      if (url.host === 'lh3.googleusercontent.com') return new Response('BYTES-sem-ninguem');
      if (url.pathname === '/api/busca/estado') {
        if (init.method === 'POST') { estado = { ...estado, ...JSON.parse(init.body), origem: 'guardado' }; return Response.json({ ok: true }); }
        return Response.json({ ...estado, ocultas: [] });
      }
      if (url.pathname === '/api/busca/erro' || url.pathname === '/api/busca/indexar') return Response.json({ ok: true, marcadas: 0, escondidas: 0 });
      if (url.pathname === `/galeria/${SLUG}`) return new Response(`<html><a class="ix-card" href="/galeria/${SLUG}/evento-a"><span class="ix-nome">evento-a</span></a></html>`);
      if (url.pathname === `/galeria/${SLUG}/evento-a`) return new Response(pagina);
      return new Response('nao esperado', { status: 599 });
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  const indexa = async () => { vi.resetModules(); await (await import('../scripts/rosto-indexa.mjs')).principal(); };

  // O dublê responde na hora; a AWS não. A leitura falha antes de o
  // IndexFaces voltar, e a marca de "vista" não pode se perder por isso.
  it('IndexFaces mais lento que a leitura que falhou: a foto não é paga de novo', async () => {
    const base = globalThis.fetch;
    vi.stubGlobal('fetch', async (/** @type {any} */ i, /** @type {any} */ init = {}) => {
      const lenta = JSON.stringify(init.headers || {}).includes('.IndexFaces');
      const r = await base(i, init);
      if (lenta) await new Promise(ok => setTimeout(ok, 100));
      return r;
    });
    aws.falha('DetectText', () => aws.erro('InvalidImageFormatException'));
    await indexa();
    expect(estado.vistas).toEqual([`evento-a:${FOTO}`]);
    aws.semFalhas();
    await indexa();
    expect(aws.ops('IndexFaces')).toHaveLength(1);
  });

  for (const op of ['DetectText', 'DetectLabels', 'DetectModerationLabels']) {
    it(`${op} falhou: na execução seguinte a foto sem rosto só refaz a descrição`, async () => {
      aws.falha(op, () => aws.erro('InvalidImageFormatException'));
      await indexa();
      expect(aws.ops('IndexFaces')).toHaveLength(1);
      expect(estado.vistas).toEqual([`evento-a:${FOTO}`]);
      aws.semFalhas();
      await indexa();
      expect(aws.ops('IndexFaces')).toHaveLength(1);
      expect(aws.ops(op)).toHaveLength(2);
      expect(estado.descritas).toEqual([FOTO]);
      await indexa();
      expect(aws.ops('IndexFaces')).toHaveLength(1);
      expect(aws.ops(op)).toHaveLength(2);
    });
  }
});
