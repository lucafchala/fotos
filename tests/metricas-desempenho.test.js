import { describe, it, expect, afterEach, vi } from 'vitest';
import { withDurableObjects } from './helpers/do.js';

// O bloco "Desempenho para os visitantes" do painel (#134). O que falha em
// silêncio aqui: contar o "-1" (sem dado) como medição, e trocar o token de
// leitura pelo CF_ANALYTICS_TOKEN, que é público e vai no HTML.
const SITE = 'https://fotos.lucafchala.com';
const TOKEN = 'ab'.repeat(32);
const CONTA = '0123456789abcdef'.repeat(2);

async function pede(extra = {}, { logado = true } = {}) {
  // Módulo novo a cada pedido: a memória de 5 min é do isolate.
  vi.resetModules();
  const worker = (await import('../src/index.js')).default;
  const kv = new Map([[`admin_session:${TOKEN}`, JSON.stringify({ createdAt: Date.now() })]]);
  const env = withDurableObjects({
    FOTOS: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); }, list: async () => ({ keys: [], list_complete: true }) },
    ...extra,
  });
  const chama = () => worker.fetch(new Request(`${SITE}/api/metrics/desempenho`, {
    headers: logado ? { Cookie: `__Host-session=${TOKEN}` } : {},
  }), env, { waitUntil() {} });
  return { chama, res: await chama() };
}
const LIGADO = { PERF_LEITURA_TOKEN: 'segredo-de-leitura', PERF_CONTA_ID: CONTA };

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('GET /api/metrics/desempenho', () => {
  it('sem sessão: 401, sem falar com a Cloudflare', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    expect((await pede(LIGADO, { logado: false })).res.status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('sem os secrets, ou só com o CF_ANALYTICS_TOKEN: não configurado, sem pedido', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    for (const e of [{}, { CF_ANALYTICS_TOKEN: 'x', PERF_CONTA_ID: CONTA }, { ...LIGADO, PERF_CONTA_ID: '../../zones' }]) {
      expect(await (await pede(e)).res.json()).toEqual({ configurado: false });
    }
    expect(f).not.toHaveBeenCalled();
  });

  it('lê o p75 sem o "-1", aceita número em texto e guarda por 5 min', async () => {
    const sqls = [];
    const f = vi.fn(async (url, init) => {
      expect(String(url)).toBe(`https://api.cloudflare.com/client/v4/accounts/${CONTA}/analytics_engine/sql`);
      expect(init.headers.Authorization).toBe('Bearer segredo-de-leitura');
      sqls.push(init.body);
      const data = init.body.includes('blob5') ? [{ tipo: 'error', msg: 'x is undefined', n: '3' }]
        : init.body.includes('double2') ? [{ pagina: 'event', p75: '2100', n: '40' }, { pagina: 'outra', p75: 1, n: 1 }] : [];
      return Response.json({ data });
    });
    vi.stubGlobal('fetch', f);
    const { res, chama } = await pede(LIGADO);
    expect(await res.json()).toEqual({
      configurado: true, dias: 7,
      paginas: { event: { lcp: { p75: 2100, n: 40 } } },
      erros: [{ tipo: 'error', msg: 'x is undefined', n: 3 }],
    });
    for (const [col] of [['double2'], ['double7'], ['double8']]) {
      expect(sqls.some(q => q.includes(`(${col}, _sample_interval)`) && q.includes(`${col} >= 0`) && q.includes("index1 != 'error'"))).toBe(true);
    }
    await chama();
    expect(f).toHaveBeenCalledTimes(4);
  });

  it('Cloudflare fora: 502, sem devolver o texto dela nem o token', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', async () => new Response('token segredo-de-leitura inválido', { status: 403 }));
    const { res } = await pede(LIGADO);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('segredo');
  });
});
