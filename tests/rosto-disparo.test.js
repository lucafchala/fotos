// Disparo do indexador pelo Worker (#349): o helper, o cron, a rota "Indexar
// agora" (só dono, limite de 2 min), a rota de progresso e o indicador do painel.
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { saveEvents } from '../src/utils.js';
import { disparaIndexador, disparoDoCron, tokenDeDisparo } from '../src/disparo.js';
import { cardProjetoPainel } from '../src/ui/dashboard.js';
import { ROSTO_FOTOS_POR_DIA } from '../src/config.js';
import { gravaEstadoDoIndexador, gravaVistoDoIndexador } from '../src/busca.js';
import { withDurableObjects } from './helpers/do.js';

const SITE = 'https://fotos.lucafchala.com';
const SESSAO = 'e'.repeat(64);
const TOKEN = 'ghp_SEGREDO_DO_DISPARO_0123456789abcdef';
const ctx = { waitUntil() {} };
const EV = { id: '1', slug: 'album', title: 'Álbum', accessType: 'public', buscaRosto: true, driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001' };

function kv() {
  /** @type {Map<string, { v: string }>} */
  const m = new Map();
  return {
    m,
    async get(/** @type {string} */ k) { return m.has(k) ? /** @type {any} */ (m.get(k)).v : null; },
    async getWithMetadata(/** @type {string} */ k) { const x = m.get(k); return { value: x ? x.v : null, metadata: null }; },
    async put(/** @type {string} */ k, /** @type {string} */ v) { m.set(k, { v }); },
    async delete(/** @type {string} */ k) { m.delete(k); },
    async list(/** @type {{ prefix?: string }} */ o = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(o.prefix || '')).map(name => ({ name })), list_complete: true }; },
  };
}

/** @type {any} */ let env;
/** @type {{ url: string, init: any }[]} */ let chamadas;
let rodando = false;
let logs = '';

beforeEach(async () => {
  chamadas = []; rodando = false; logs = '';
  for (const k of /** @type {const} */ (['log', 'warn', 'error'])) vi.spyOn(console, k).mockImplementation((...a) => { logs += a.join(' ') + '\n'; });
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input, /** @type {any} */ init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    chamadas.push({ url, init });
    if (url.includes('/runs?')) return Response.json({ total_count: rodando ? 1 : 0 });
    if (url.endsWith('/dispatches')) return new Response(null, { status: 204 });
    return new Response('?', { status: 599 });
  }));
  const FOTOS = kv();
  await FOTOS.put(`admin_session:${SESSAO}`, JSON.stringify({ createdAt: Date.now() }));
  env = withDurableObjects({ FOTOS, SIGNING_SECRET: 's'.repeat(48), GH_ACTIONS_TOKEN: TOKEN, ADMIN_PASSWORD: 'x'.repeat(24) });
  await saveEvents(env, [structuredClone(EV)]);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const despachos = () => chamadas.filter(c => c.url.endsWith('/dispatches'));
/** O fim de uma volta do indexador: a conta no estado do projeto e a volta anotada. */
async function conta(/** @type {any} */ estado) {
  await gravaEstadoDoIndexador(env, 'album', { vistas: [], descritas: [], ...estado });
  await gravaVistoDoIndexador(env, 'album', 'a'.repeat(16));
}

describe('o helper', () => {
  it('com token: POST ao workflow com Bearer, ref main, slug, User-Agent genérico; nada de token no resultado', async () => {
    const r = await disparaIndexador(env, { slug: 'album' });
    expect(r).toEqual({ ok: true, motivo: 'pedido' });
    const d = despachos()[0];
    expect(d.url).toBe('https://api.github.com/repos/lucafchala/fotos/actions/workflows/rosto.yml/dispatches');
    expect(d.init.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(d.init.headers['User-Agent']).toBe('fotos-worker');
    expect(JSON.parse(d.init.body)).toEqual({ ref: 'main', inputs: { slug: 'album' } });
    expect(JSON.stringify(r)).not.toContain(TOKEN);
  });
  it('sem token: nada é chamado e nada quebra', async () => {
    delete env.GH_ACTIONS_TOKEN;
    expect(tokenDeDisparo(env)).toBe('');
    expect(await disparaIndexador(env)).toEqual({ ok: false, motivo: 'sem-token' });
    expect(chamadas).toEqual([]);
  });
  it('já rodando: não enfileira outro', async () => {
    rodando = true;
    expect(await disparaIndexador(env)).toEqual({ ok: false, motivo: 'rodando' });
    expect(despachos()).toEqual([]);
  });
  it('recusa do GitHub: erro sem vazar o token no log', async () => {
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ u) => String(u).includes('/runs?') ? Response.json({ total_count: 0 }) : new Response('{"message":"Bad credentials"}', { status: 401 })));
    expect(await disparaIndexador(env)).toEqual({ ok: false, motivo: 'erro' });
    expect(logs).toContain('HTTP 401');
    expect(logs).not.toContain(TOKEN);
  });
});

describe('o cron', () => {
  it('sem pendência (tudo indexado): não dispara', async () => {
    await conta({ progresso: { total: 10, pendentes: 0 } });
    expect(await disparoDoCron(env, [EV])).toMatchObject({ disparou: false, motivo: 'sem-pendencia' });
    expect(chamadas).toEqual([]);
  });
  it('com pendência: dispara uma vez e o seguinte, em 10 min, espera', async () => {
    await conta({ progresso: { total: 10, pendentes: 4 } });
    expect(await disparoDoCron(env, [EV])).toMatchObject({ disparou: true });
    expect(despachos()).toHaveLength(1);
    expect(JSON.parse(despachos()[0].init.body)).toEqual({ ref: 'main' });
    expect(await disparoDoCron(env, [EV])).toMatchObject({ disparou: false, motivo: 'recente' });
    expect(despachos()).toHaveLength(1);
  });
  it('projeto nunca contado conta como pendente; busca desligada, não', async () => {
    expect((await disparoDoCron(env, [EV])).disparou).toBe(true);
    chamadas.length = 0;
    expect(await disparoDoCron(env, [{ ...EV, buscaRosto: false }])).toMatchObject({ disparou: false, motivo: 'nada-ligado' });
  });
  it('teto do dia esgotado: não dispara à toa', async () => {
    const hoje = new Date().toISOString().slice(0, 10);
    await conta({ dia: hoje, noDia: ROSTO_FOTOS_POR_DIA, progresso: { total: 9000, pendentes: 5000 } });
    expect(await disparoDoCron(env, [EV])).toMatchObject({ disparou: false, motivo: 'sem-pendencia' });
  });
  it('sem o token: só avisa no log e não quebra', async () => {
    delete env.GH_ACTIONS_TOKEN;
    expect(await disparoDoCron(env, [EV])).toMatchObject({ disparou: false, motivo: 'sem-token' });
    expect(logs).toContain('GH_ACTIONS_TOKEN');
  });
  it('o scheduled do Worker chama o disparo', async () => {
    const espera = /** @type {Promise<any>[]} */ ([]);
    await worker.scheduled({ scheduledTime: Date.UTC(2026, 11, 17, 12, 0) }, env, { waitUntil: p => { espera.push(p); } });
    await Promise.all(espera);
    expect(despachos().length).toBe(1);
  });
});

describe('as rotas do painel', () => {
  const dono = (/** @type {string} */ caminho, /** @type {RequestInit & { anonimo?: boolean }} */ init = {}) => worker.fetch(new Request(SITE + caminho, {
    ...init, headers: { 'Content-Type': 'application/json', Origin: SITE, 'CF-Connecting-IP': '198.51.100.1', ...(init.anonimo ? {} : { Cookie: `__Host-session=${SESSAO}` }) },
  }), env, ctx);
  const indexar = (/** @type {any} */ extra = {}) => dono('/api/rosto/indexar', { method: 'POST', body: JSON.stringify({ slug: 'album' }), ...extra });

  it('indexar é só do dono', async () => {
    expect((await indexar({ anonimo: true })).status).toBe(401);
    expect(chamadas).toEqual([]);
  });
  it('pede, e um segundo pedido em 2 min é recusado sem nova chamada', async () => {
    const a = await indexar();
    expect(a.status).toBe(200);
    expect(await a.json()).toMatchObject({ ok: true, rodando: false, mensagem: 'Indexação pedida.' });
    expect(JSON.parse(despachos()[0].init.body).inputs).toEqual({ slug: 'album' });
    const b = await indexar();
    expect(b.status).toBe(429);
    expect(despachos()).toHaveLength(1);
  });
  it('já tem uma rodando; sem token; projeto inválido ou com a busca desligada', async () => {
    rodando = true;
    expect(await (await indexar()).json()).toMatchObject({ ok: true, rodando: true, mensagem: expect.stringContaining('ROSTO_SLUGS') });
    rodando = false;
    delete env.GH_ACTIONS_TOKEN;
    const r = await indexar();
    expect(r.status).toBe(503);
    expect(JSON.stringify(await r.json())).toContain('não configurado');
    expect((await dono('/api/rosto/indexar', { method: 'POST', body: JSON.stringify({ slug: '../x' }) })).status).toBe(400);
    env.GH_ACTIONS_TOKEN = TOKEN;
    await saveEvents(env, [{ ...EV, buscaRosto: false }]);
    expect((await indexar()).status).toBe(400);
  });
  it('progresso: só do dono, só projetos com a busca ligada, sem o token na resposta', async () => {
    await conta({ progresso: { total: 1200, pendentes: 380 } });
    expect((await dono('/api/rosto/progresso', { anonimo: true })).status).toBe(401);
    const r = await dono('/api/rosto/progresso');
    const texto = await r.text();
    expect(texto).not.toContain(TOKEN);
    expect(JSON.parse(texto)).toMatchObject({ token: true, projetos: { album: { total: 1200, pendentes: 380 } } });
    delete env.GH_ACTIONS_TOKEN;
    expect(await (await dono('/api/rosto/progresso')).json()).toMatchObject({ token: false, aviso: 'token do indexador não configurado' });
  });
});

describe('o painel', () => {
  const h = new Proxy({}, { get: () => (/** @type {any} */ x) => String(x ?? '') });
  const ajuda = { esc: (/** @type {any} */ x) => String(x), safeUrl: (/** @type {any} */ x) => String(x), rotulo: (/** @type {any} */ x) => String(x), atrasado: () => false, icones: h };
  it('o cartão do projeto com a busca ligada ganha o espaço do indicador; sem a busca, não', () => {
    expect(cardProjetoPainel(EV, /** @type {any} */ (ajuda), null)).toContain('data-rosto-slug="album"');
    expect(cardProjetoPainel({ ...EV, buscaRosto: false }, /** @type {any} */ (ajuda), null)).not.toContain('data-rosto-slug');
  });
  it('a página do painel tem o indicador do topo, o botão e a atualização a cada 20 s', async () => {
    const html = await (await worker.fetch(new Request(SITE + '/dashboard', { headers: { Cookie: `__Host-session=${SESSAO}` } }), env, ctx)).text();
    expect(html).toContain('id="rosto-topo"');
    expect(html).toContain('data-onclick="indexarAgora"');
    // O script do painel vai minificado (build:min); o texto e a cadência dele ficam no fonte.
    const fonte = readFileSync(new URL('../src/ui/dashboard.js', import.meta.url), 'utf8');
    expect(fonte).toContain("'Rostos: tudo indexado'");
    expect(fonte).toMatch(/setTimeout\(carregaRostos,\s*20000\)/);
  });
});

describe('botões do indexador só com a busca ligada', () => {
  it('o painel esconde "Indexar agora" e "Quem saiu da busca" sem busca', async () => {
    const { dashboardHTML } = await import('./helpers/painel-inline.js');
    const h = dashboardHTML(/** @type {any} */ ([]), [], 'N');
    expect(h).toContain("document.getElementById('rosto-indexar-btn').parentElement.hidden = !(algum && editingId)");
    expect(h).toContain("document.getElementById('f-saidas-btn').parentElement.hidden = !rosto");
  });
});
