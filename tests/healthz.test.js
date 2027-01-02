import { describe, it, expect, vi, afterEach } from 'vitest';
import worker, { handleHealthz, handleLogin } from '../src/index.js';
import { hashPassword } from '../src/cripto.js';
import { withDurableObjects } from './helpers/do.js';
import { aboutHTML } from '../src/ui/about.js';
import { gearHTML } from '../src/ui/gear.js';

// These tests exercise the operational surface that keeps the site's uptime
// story honest: the endpoint the deploy smoke test and status.lucafchala.com
// both depend on (/api/healthz), the cron that must never go silently dark,
// and the login gate the dashboard sits behind. Regressions here are exactly
// the kind that don't show up as a 500 to a visitor but do show up as an
// outage nobody was told about.

const SITE = 'https://fotos.lucafchala.com';

function fakeKV(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, v); },
    async delete(k) { store.delete(k); },
    async list({ prefix = '' } = {}) {
      return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true, cursor: null };
    },
    _store: store,
  };
}

// ctx.waitUntil must actually settle here, mirroring the pattern already used
// in drive-gate.test.js — production fires and forgets, tests need to await.
function fakeCtx() {
  const pending = [];
  return { waitUntil: p => pending.push(p), settle: () => Promise.all(pending) };
}

// `useRealTimers` junto: um teste que adianta o relógio e não o devolve
// contamina os seguintes — e o cache de módulo do getEvents é sensível a tempo.
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('handleHealthz', () => {
  it('reports ok:true with a working KV and no D1 binding', async () => {
    const env = { FOTOS: fakeKV({ events: '[]' }) };
    const res = await handleHealthz(new Request(`${SITE}/api/healthz`), env);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.kv).toBe(true);
    expect(body.events).toBe(0);
    // `hashMs` não existe mais: o Workers congela Date.now() durante execução
    // síncrona, então medi-lo de dentro sempre devolvia 0 e alimentava três
    // portões incapazes de reprovar. O hash continua rodando — o que protege é
    // ele estourar a CPU e virar 5xx, não um número medido aqui.
    expect(body).not.toHaveProperty('hashMs');
    expect(body.d1).toBe('absent');
  });

  it('flips ok:false and returns 503 when the KV read fails', async () => {
    const env = { FOTOS: { get: () => Promise.reject(new Error('kv down')) } };
    const res = await handleHealthz(new Request(`${SITE}/api/healthz`), env);
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.kv).toBe(false);
  });

  it('reports d1:"down" (without flipping ok) when CONSENT_DB is bound but the query throws', async () => {
    const env = {
      FOTOS: fakeKV({ events: '[]' }),
      CONSENT_DB: { prepare: () => ({ first: () => Promise.reject(new Error('d1 down')) }) },
    };
    const body = await (await handleHealthz(new Request(`${SITE}/api/healthz`), env)).json();
    expect(body.d1).toBe('down');
    expect(body.ok).toBe(true); // D1 is optional/best-effort — deploy smoke test's contract
  });

  it('reports d1:"ok" when CONSENT_DB is bound and the query succeeds', async () => {
    const env = {
      FOTOS: fakeKV({ events: '[]' }),
      CONSENT_DB: { prepare: () => ({ first: () => Promise.resolve({ 1: 1 }) }) },
    };
    const body = await (await handleHealthz(new Request(`${SITE}/api/healthz`), env)).json();
    expect(body.d1).toBe('ok');
  });

  it('flags a stale cron heartbeat as stale and a recent one as fresh', async () => {
    const staleEnv = { FOTOS: fakeKV({ events: '[]', 'cron:last': new Date(Date.now() - 3 * 86400_000).toISOString() }) };
    const staleBody = await (await handleHealthz(new Request(`${SITE}/api/healthz`), staleEnv)).json();
    expect(staleBody.cron.stale).toBe(true);

    const freshEnv = { FOTOS: fakeKV({ events: '[]', 'cron:last': new Date().toISOString() }) };
    const freshBody = await (await handleHealthz(new Request(`${SITE}/api/healthz`), freshEnv)).json();
    expect(freshBody.cron.stale).toBe(false);
  });

  it('reflects which optional integrations are configured, without leaking their values', async () => {
    const env = { FOTOS: fakeKV({ events: '[]' }), RESEND_API_KEY: 'k', ADMIN_EMAIL: 'a@b.com' };
    const body = await (await handleHealthz(new Request(`${SITE}/api/healthz`), env)).json();
    expect(body.config).toEqual({ resend: true, turnstile: false, consentDb: false, adminEmail: true, signing: false, envio: false });
    // Sem os segredos do Google, o envio pelo site está desligado — e desligado
    // não é problema: não entra no self-test nem derruba `ok` (src/envio.js).
    expect(body.envio).toEqual({ estado: 'desligado', livreGb: null });
  });

  it('surfaces auditSite problems for a live event with a broken Drive link', async () => {
    const events = [{ id: '1', slug: 'x', title: 'X', visible: true, comingSoon: false, driveUrl: '', accessType: 'public' }];
    const env = { FOTOS: fakeKV({ events: JSON.stringify(events) }) };
    const body = await (await handleHealthz(new Request(`${SITE}/api/healthz`), env)).json();
    expect(body.selftest.problems.some(p => p.includes('link do Drive ausente'))).toBe(true);
  });
});

describe('scheduled() — cron de 5 em 5 minutos', () => {
  const KUMA = 'https://kuma.example/api/push/abc';
  const env = (kv) => ({ FOTOS: kv, KUMA_PUSH_URL: KUMA });

  // Às 12:00 UTC sai o lembrete dos pedidos parados: tests/pedidos-lembrete.test.js.
  it('fora das 03:00 UTC só bate no Kuma: nenhuma escrita no KV, nenhuma poda', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
    const kv = fakeKV({});
    const put = vi.spyOn(kv, 'put');
    const get = vi.spyOn(kv, 'get');
    const ctx = fakeCtx();
    for (const hora of ['2026-10-18T03:05:00Z', '2026-10-18T12:05:00Z', '2026-10-18T02:55:00Z']) {
      await worker.scheduled({ scheduledTime: Date.parse(hora) }, env(kv), ctx);
    }
    await ctx.settle();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(String(fetch.mock.calls[0][0])).toContain(KUMA);
    expect(put).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
  });

  it('às 03:00 UTC faz também o carimbo e as podas', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
    const kv = fakeKV({});
    const ctx = fakeCtx();
    await worker.scheduled({ scheduledTime: Date.parse('2026-10-18T03:00:00Z') }, env(kv), ctx);
    await ctx.settle();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await kv.get('cron:last')).not.toBeNull();
  });
});

describe('robots.txt e llms.txt: busca, resposta e treino de IA liberados (v3.11.0)', () => {
  const pede = (caminho) => worker.fetch(new Request(`${SITE}${caminho}`), { FOTOS: fakeKV({}) }, fakeCtx());

  it('todo grupo declara ai-train=yes e nenhum robô fica fora do site', async () => {
    // Decisão do dono (13/11/2026): "quero a galeria indexada em tudo". Até a
    // v3.10 os robôs de treino levavam Disallow: / e o sinal era ai-train=no.
    const txt = await (await pede('/robots.txt')).text();
    expect(txt).not.toContain('ai-train=no');
    const grupos = txt.split('\n\n').filter(g => g.includes('User-agent'));
    expect(grupos.length).toBe(2);
    for (const g of grupos) {
      expect(g).toContain('Content-Signal: search=yes, ai-train=yes, ai-input=yes');
      expect(g).toContain('Allow: /');
      expect(g).not.toMatch(/^Disallow: \/$/m);
    }
    const ia = grupos.find(g => g.includes('User-agent: GPTBot'));
    for (const robo of ['GPTBot', 'ClaudeBot', 'Google-Extended', 'CCBot', 'OAI-SearchBot', 'PerplexityBot']) {
      expect(ia).toContain(`User-agent: ${robo}`);
    }
  });

  it('download da galeria fechado para todo robô (inclusive os de IA); sitemaps das galerias anunciados', async () => {
    // Cada download passa pelo Worker (original pela Drive API, cópia pelo
    // lh3): robô baixando gasta a cota do Drive e do plano gratuito. Um robô
    // com grupo próprio ignora o do `*`, então TODO grupo tem de fechar.
    const txt = await (await pede('/robots.txt')).text();
    const grupos = txt.split('\n\n').filter(g => g.includes('User-agent'));
    for (const g of grupos) expect(g).toMatch(/^Disallow: \/galeria\/\*\/baixar\/$/m);
    expect(txt).toContain('Sitemap: https://fotos.lucafchala.com/sitemap.xml');
    expect(txt).toContain('Sitemap: https://fotos.lucafchala.com/sitemap-galerias.xml');
  });

  it('o llms.txt libera treino nas páginas públicas e não abre o painel nem a API', async () => {
    const txt = await (await pede('/llms.txt')).text();
    expect(txt).not.toContain('Training not allowed');
    expect(txt).toContain('AI training allowed on public pages');
    expect(txt).toContain('Disallow: /dashboard');
    expect(txt).toContain('Disallow: /api');
  });

  it('o llms.txt segue o formato (título, resumo e listas de links) e todo link do site abre', async () => {
    const txt = await (await pede('/llms.txt')).text();
    const linhas = txt.split('\n');
    expect(linhas[0]).toBe('# fotos · Luca F. Chala');
    expect(linhas[2]).toMatch(/^> .*Luca Ferriani Chala \(@lucafchala\)/);
    expect(txt.match(/^# /gm)).toHaveLength(1);
    // Depois do primeiro "## " só há listas de links: "- [nome](endereço): nota".
    const listas = linhas.slice(linhas.findIndex(l => l.startsWith('## '))).filter(l => l && !l.startsWith('## '));
    for (const l of listas) expect(l).toMatch(/^- \[[^\]]+\]\(https:\/\/[^)]+\): \S/);
    const links = listas.map(l => /** @type {RegExpMatchArray} */ (l.match(/\((https:[^)]+)\)/))[1]);
    expect(links).toContain('https://entrenos2026.com/');
    const daqui = links.filter(u => u.startsWith(`${SITE}/`));
    expect(daqui.length).toBeGreaterThan(7);
    for (const u of daqui) expect((await pede(u.slice(SITE.length))).status, u).toBe(200);
  });

  // Revisão final do #313: o teste acima só olhava o llms.txt; com o grupo de
  // IA liberado, nada no robots.txt fechava o painel. A /api/ fica aberta de
  // propósito: a galeria busca /api/galeria no navegador, e o Google precisa
  // dela para renderizar a página.
  it('robots.txt: painel fechado em todo grupo; a API da galeria aberta (renderização)', async () => {
    const txt = await (await pede('/robots.txt')).text();
    const grupos = txt.split('\n\n').filter(g => g.includes('User-agent'));
    expect(grupos.length).toBe(2);
    for (const g of grupos) {
      expect(g).toMatch(/^Disallow: \/dashboard$/m);
      expect(g).not.toMatch(/^Disallow: \/api/m);
    }
  });
});

describe('scheduled() — daily retention cron', () => {
  it('still writes the heartbeat and alerts when one prune task fails (fault isolation)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));

    const kv = fakeKV({});
    const originalGet = kv.get;
    // Simulate a KV outage that only affects the removal-requests read —
    // pruneOldConsent doesn't touch KV at all (no CONSENT_DB bound below), and
    // the heartbeat write uses .put, not .get.
    kv.get = async (k) => { if (k === 'removal_requests') throw new Error('kv down'); return originalGet(k); };

    const env = { FOTOS: kv, RESEND_API_KEY: 'k', ADMIN_EMAIL: 'admin@lucafchala.com' };
    const ctx = fakeCtx();

    await worker.scheduled({}, env, ctx);
    await ctx.settle();

    expect(await kv.get('cron:last')).not.toBeNull(); // heartbeat unaffected by the other task's failure
    expect(fetch).toHaveBeenCalledTimes(1); // sendErrorAlert fired for the failed prune task
  });

  it('o índice de rostos marcado e vencido fica guardado: o cron só registra, sem chamar a AWS nem degradar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
    const kv = fakeKV({ 'rosto-apagar:album': JSON.stringify({ motivo: 'excluido', quando: 1 }) });
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const env = { FOTOS: kv, AWS_ACCESS_KEY_ID: 'AKIDEXAMPLE', AWS_SECRET_ACCESS_KEY: 's' };
    const ctx = fakeCtx();
    await worker.scheduled({}, env, ctx);
    await ctx.settle();
    expect(log.mock.calls.some(c => String(c[0]).includes('ficam guardados'))).toBe(true);
    expect(/** @type {any} */ (fetch).mock.calls.some((/** @type {any[]} */ c) => String(c[0]).includes('rekognition'))).toBe(false);
    expect(await kv.get('rosto-apagar:album')).not.toBeNull();
    log.mockRestore();
  });

  it('never throws out of scheduled() itself even when every task fails', async () => {
    const env = {
      FOTOS: { get: () => Promise.reject(new Error('kv down')), put: () => Promise.reject(new Error('kv down')) },
    };
    const ctx = fakeCtx();
    await expect(worker.scheduled({}, env, ctx)).resolves.toBeUndefined();
    await expect(ctx.settle()).resolves.toBeDefined();
  });
});

describe('handleLogin', () => {
  function loginReq(password, ip = '9.9.9.9') {
    return new Request(`${SITE}/dashboard/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': ip },
      body: `password=${encodeURIComponent(password)}`,
    });
  }

  it('redirects with error when no admin credential is configured', async () => {
    const env = { FOTOS: fakeKV() };
    const res = await handleLogin(loginReq('anything'), env);
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('/dashboard?error=1');
  });

  it('redirects with error on a wrong password, without setting a session cookie', async () => {
    const env = { FOTOS: fakeKV(), ADMIN_PASSWORD: 'correct-horse' };
    const res = await handleLogin(loginReq('wrong-password'), env);
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('/dashboard?error=1');
    expect(res.headers.get('Set-Cookie')).toBeNull();
  });

  it('sets an HttpOnly/Secure/SameSite=Strict session cookie and persists it in KV on success', async () => {
    const env = { FOTOS: fakeKV(), ADMIN_PASSWORD: 'correct-horse' };
    const res = await handleLogin(loginReq('correct-horse'), env);
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('/dashboard');
    const cookie = res.headers.get('Set-Cookie');
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Strict/);
    // O prefixo __Host- é parte do contrato: o browser só grava um cookie com
    // esse nome se ele vier Secure, com Path=/ e SEM Domain — que é o que
    // impede outro host de lucafchala.com de plantar uma sessão aqui.
    expect(cookie).toMatch(/^__Host-session=/);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).not.toMatch(/Domain=/);
    const token = cookie.match(/session=([a-f0-9]{64})/)[1];
    // A sessão deixou de ser a string 'valid' e passou a carregar metadado
    // (criação, último uso, impressão do cliente) — é o que permite expirar por
    // inatividade e invalidar quando o cliente muda.
    const rec = JSON.parse(env.FOTOS._store.get(`admin_session:${token}`));
    expect(rec.v).toBe(1);
    expect(typeof rec.createdAt).toBe('number');
    expect(typeof rec.lastSeen).toBe('number');
    expect(typeof rec.fp).toBe('string');
  });

  it('blocks further attempts once the per-IP login rate limit is spent', async () => {
    // O limite é uma janela FIXA de 600 s alinhada ao relógio (Date.now()). Dez
    // PBKDF2 em sequência levam segundos (dezenas, com a máquina carregada); se
    // a janela virasse no meio, a contagem zerava e a 11ª tentativa passava.
    // Relógio congelado = tudo cai na mesma janela.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-15T15:00:00Z'));
    const stored = await hashPassword('correct-horse');
    const env = withDurableObjects({ FOTOS: fakeKV({ admin_password: stored }) });
    // Gasta as 10 passagens direto no RateLimiter de verdade (mesma chave e
    // mesmo `check` que handleLogin usa), em vez de 10 hashes PBKDF2 pelo
    // handler: o que o teste prova é a 11ª tentativa, e esta é rápida e não
    // depende de a máquina estar folgada.
    const janela = env.RATELIMIT.get(env.RATELIMIT.idFromName('login:5.5.5.5'));
    for (let i = 0; i < 10; i++) expect(await janela.check(10, 600)).toBe(true);
    // The 11th attempt is refused by the rate limiter before the password is even checked.
    const res = await handleLogin(loginReq('correct-horse', '5.5.5.5'), env);
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('/dashboard?error=1');
    expect(res.headers.get('Set-Cookie')).toBeNull();
  });
});

// Lightweight regression net independent of the deploy-time curl smoke test:
// catches a broken template literal in these newer public pages before a
// deploy ever runs, since a stray backtick or `${` here corrupts silently
// (see the project's known template-literal footgun).
describe('public pages render without throwing', () => {
  it('aboutHTML() renders a complete document', () => {
    const html = aboutHTML();
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html.trim().endsWith('</html>')).toBe(true);
  });

  it('gearHTML() renders a complete document', () => {
    const html = gearHTML();
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html.trim().endsWith('</html>')).toBe(true);
  });
});

// Servir da cópia é ótimo para o visitante e péssimo para o painel: sem isto o
// healthz diria `kv: true` no meio de uma queda e nada ficaria vermelho.
describe('healthz quando a lista vem da cópia de sobrevivência', () => {
  function fakeCaches() {
    const store = new Map();
    return { default: {
      async put(k, res) { store.set(String(k), await res.text()); },
      async match(k) { const v = store.get(String(k)); return v === undefined ? undefined : new Response(v); },
    } };
  }

  it('reporta kv:false e diz que as edições não chegam ao visitante', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('caches', fakeCaches());
    const EV = [{ id: '1', slug: 'piauifut-2026', title: 'PiauiFut+ 2026', visible: true,
      driveUrl: 'https://drive.google.com/drive/folders/ok', comingSoon: true }];
    vi.resetModules();
    {
      const u = await import('../src/projetos.js');
      await u.getEvents({ FOTOS: { async get() { return JSON.stringify(EV); }, async put() {} } }, true);
    }
    vi.resetModules();
    const utils = await import('../src/projetos.js');
    const idx = await import('../src/index.js');
    const down = { FOTOS: { async get() { throw new Error('KV GET failed: 503'); }, async put() { throw new Error('nope'); } } };

    // Uma leitura de VISITANTE (fresh=false) cai para a cópia e continua servindo.
    expect((await utils.getEvents(down)).length).toBe(1);

    const res = await idx.handleHealthz(new Request(`${SITE}/api/healthz`), down);
    const body = await res.json();
    // `kv` vem da PRÓPRIA leitura do healthz, que usa fresh e por isso nunca cai
    // para a cópia. Site de pé continua sendo queda de KV, e tem de aparecer.
    expect(body.kv).toBe(false);
    expect(body.ok).toBe(false);
    expect(res.status).toBe(503);
    expect(body.selftest.problems.join(' ')).toMatch(/lista de projetos vindo de cópia/);
    vi.unstubAllGlobals(); vi.restoreAllMocks();
  });

  it('não declara kv:false só porque OUTRA requisição caiu para a cópia', async () => {
    // O sinal já foi um contador de módulo comparado antes/depois. Como o
    // estado é compartilhado por todas as requisições do isolate, a queda de uma
    // requisição concorrente fazia o healthz devolver 503 e reprovar o smoke
    // test do deploy, tendo lido do KV sem problema nenhum.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('caches', fakeCaches());
    const EV = [{ id: '1', slug: 'a', title: 'A', visible: true, driveUrl: 'https://drive.google.com/drive/folders/x' }];
    vi.resetModules();
    const utils = await import('../src/projetos.js');
    const idx = await import('../src/index.js');
    const up = { FOTOS: { async get() { return JSON.stringify(EV); }, async put() {} } };
    await utils.getEvents(up, true);                       // deixa a cópia pronta
    const down = { FOTOS: { async get() { throw new Error('KV GET failed'); }, async put() {} } };
    // Vencer o cache de 30 s do módulo, senão a leitura seguinte nem encosta no
    // KV e não haveria queda nenhuma para registrar.
    vi.setSystemTime(Date.now() + 60_000);
    await utils.getEvents(down);                           // "outra requisição" degradou
    const body = await (await idx.handleHealthz(new Request(`${SITE}/api/healthz`), up)).json();
    expect(body.kv, 'o KV respondeu a ESTA leitura').toBe(true);
    expect(body.ok).toBe(true);
    // O aviso continua aparecendo, como aviso — sem derrubar o ok.
    expect(body.selftest.problems.join(' ')).toMatch(/lista de projetos vindo de cópia/);
    vi.unstubAllGlobals(); vi.restoreAllMocks();
  });
});

describe('memória do healthz por isolate (#195)', () => {
  // Cada pedido fazia 2 leituras de KV, 1 consulta ao D1 e um PBKDF2; as
  // leituras de KV são 100k/dia para a conta inteira. A medição passa a valer
  // 10 s dentro do isolate — mas só quando deu certo.
  const pede = env => handleHealthz(new Request(`${SITE}/api/healthz`), env);
  function kvContado(initial) {
    const kv = fakeKV(initial);
    let leituras = 0;
    const get = kv.get;
    kv.get = k => { leituras++; return get(k); };
    return { kv, leituras: () => leituras };
  }

  it('uma rajada custa uma medição, e hora/colo continuam sendo do pedido', async () => {
    const { kv, leituras } = kvContado({ events: '[]' });
    const env = { FOTOS: kv };
    const primeiro = await pede(env);
    expect(primeiro.headers.get('X-Healthz-Cache')).toBe('miss');
    const depoisDaPrimeira = leituras();
    expect(depoisDaPrimeira).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) {
      const res = await pede(env);
      expect(res.status).toBe(200);
      expect(res.headers.get('X-Healthz-Cache')).toBe('hit');
    }
    expect(leituras(), 'rajada não pode reler o KV').toBe(depoisDaPrimeira);
    const hs = vi.spyOn(crypto.subtle, 'deriveBits');
    const reaproveitado = await (await pede(env)).json();
    expect(hs, 'nem refazer o PBKDF2').not.toHaveBeenCalled();
    expect(Date.parse(reaproveitado.now)).toBeGreaterThan(Date.now() - 2000);
  });

  it('vencidos os 10 s, mede de novo', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { kv, leituras } = kvContado({ events: '[]' });
    const env = { FOTOS: kv };
    await pede(env);
    const antes = leituras();
    vi.advanceTimersByTime(10_001);
    const res = await pede(env);
    expect(res.headers.get('X-Healthz-Cache')).toBe('miss');
    expect(leituras()).toBeGreaterThan(antes);
  });

  it('resposta degradada nunca é guardada: o conserto aparece no pedido seguinte', async () => {
    let fora = true;
    const kv = fakeKV({ events: '[]' });
    const get = kv.get;
    kv.get = k => (fora ? Promise.reject(new Error('kv down')) : get(k));
    const env = { FOTOS: kv };
    expect((await pede(env)).status).toBe(503);
    expect((await pede(env)).headers.get('X-Healthz-Cache')).toBe('miss');
    fora = false;
    expect((await pede(env)).status).toBe(200);
  });

  it('a medição de um env não vaza para outro', async () => {
    await pede({ FOTOS: fakeKV({ events: '[]' }) });
    const outro = await pede({ FOTOS: fakeKV({ events: JSON.stringify([{ id: '1', slug: 'a', title: 'A' }]) }) });
    expect(outro.headers.get('X-Healthz-Cache')).toBe('miss');
    expect((await outro.json()).events).toBe(1);
  });
});
