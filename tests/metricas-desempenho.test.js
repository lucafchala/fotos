import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { withDurableObjects, brokenDONamespace } from './helpers/do.js';

// O bloco "Desempenho para os visitantes" do painel (#134), de ponta a ponta:
// o beacon soma no Durable Object 'desempenho' e o painel lê de lá.
const SITE = 'https://fotos.lucafchala.com';
const TOKEN = 'ab'.repeat(32);
let worker, env;

beforeEach(async () => {
  // Módulo novo a cada teste: o teto por minuto é memória do isolate.
  vi.resetModules();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  worker = (await import('../src/index.js')).default;
  const kv = new Map([[`admin_session:${TOKEN}`, JSON.stringify({ createdAt: Date.now() })]]);
  env = withDurableObjects({
    FOTOS: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); }, list: async () => ({ keys: [], list_complete: true }) },
  });
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const visita = corpo => worker.fetch(new Request(`${SITE}/api/perf`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }), env, { waitUntil() {} });
const le = (logado = true) => worker.fetch(new Request(`${SITE}/api/metrics/desempenho`, { headers: logado ? { Cookie: `__Host-session=${TOKEN}` } : {} }), env, { waitUntil() {} });
const guardado = () => env.COUNTER.get('desempenho').ctx.storage._map;

describe('desempenho para os visitantes', () => {
  it('sem sessão: 401', async () => { expect((await le(false)).status).toBe(401); });

  it('sem nenhuma visita medida: vazio, não zero', async () => {
    expect(await (await le()).json()).toEqual({ dias: 7, paginas: {}, erros: [] });
  });

  it('p75 por página, arredondado para cima; medida que faltou não conta como zero', async () => {
    for (const lcp of [900, 1210, 2010, 9000]) await visita({ page: 'event', lcp });
    await visita({ page: 'event', inp: 41, cls: 0.07 });
    await visita({ page: 'gallery', cls: 0 });
    const d = await (await le()).json();
    expect(d.paginas).toEqual({
      event: { lcp: { p75: 2100, n: 4 }, inp: { p75: 50, n: 1 }, cls: { p75: 0.07, n: 1 } },
      gallery: { cls: { p75: 0, n: 1 } },
    });
  });

  it('conta os erros repetidos e devolve os 5 mais comuns', async () => {
    for (let i = 0; i < 7; i++) for (let j = 0; j <= i; j++) await visita({ errs: [{ k: 'error', m: `falha: ${'x'.repeat(i + 1)}` }] });
    const { erros } = await (await le()).json();
    expect(erros).toHaveLength(5);
    expect(erros[0]).toEqual({ tipo: 'error', msg: `falha: ${'x'.repeat(7)}`, n: 7 });
  });

  it('valor forjado tem teto, e mensagem "__proto__" ou "constructor" é só texto', async () => {
    await visita({ page: 'event', lcp: 119000, cls: 99, errs: [{ m: '__proto__' }, { m: 'constructor' }] });
    const d = await (await le()).json();
    expect(d.paginas.event).toEqual({ lcp: { p75: 30000, n: 1 }, cls: { p75: 2, n: 1 } });
    expect(d.erros.map(e => [e.msg, e.n])).toEqual([['__proto__', 1], ['constructor', 1]]);
  });

  it('endereço público: no máximo 120 somas por minuto e 50 mensagens diferentes por dia', async () => {
    for (let i = 0; i < 130; i++) await visita({ page: 'event', lcp: 1000, errs: i < 60 ? [{ m: `m${i}` }] : [] });
    expect((await (await le()).json()).paginas.event.lcp.n).toBe(120);
    const [dia] = [...guardado()].filter(([k]) => k.startsWith('p:')).map(([, v]) => v);
    expect(Object.keys(dia.e)).toHaveLength(50);
  });

  it('o painel olha 7 dias e o objeto guarda 90', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const t0 = Date.parse('2027-01-10T15:00:00Z');
    vi.setSystemTime(t0);
    const obj = env.COUNTER.get('desempenho');
    await obj.somaDesempenho('event', { lcp: 1000 }, []);
    vi.setSystemTime(t0 + 7 * 86400e3);
    await obj.somaDesempenho('event', { lcp: 2000 }, []);
    expect(await obj.desempenho('2027-01-11')).toEqual([{ m: { 'event:lcp': { 2000: 1 } }, e: {} }]);
    vi.setSystemTime(t0 + 90 * 86400e3);
    await obj.somaDesempenho('event', { lcp: 3000 }, []);
    expect([...guardado().keys()].filter(k => k.startsWith('p:'))).toEqual(['p:2027-01-17', 'p:2027-04-10']);
  });

  it('Durable Object fora: a visita segue em 204 e o painel recebe 502', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    env.COUNTER = brokenDONamespace();
    expect((await visita({ page: 'event', lcp: 1000 })).status).toBe(204);
    expect((await le()).status).toBe(502);
  });
});
