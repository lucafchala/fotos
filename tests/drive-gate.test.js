import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { handleDriveLink, handleDriveCode, handlePerfBeacon, handleTrackDrive, toCount, mintDriveNonce } from '../src/index.js';
import { signToken } from '../src/security.js';
import { saveEvents } from '../src/projetos.js';
import { ACCESS_DECLARATIONS, nomeDeConsentimento, NOME_CONSENTIMENTO_MIN } from '../src/termos.js';
import { readCounter } from '../src/contadores.js';
import { degradedHealth, resetDegraded } from '../src/degradacao.js';
import { eventHTML } from '../src/ui/event.js';
import { withDurableObjects, brokenDONamespace } from './helpers/do.js';
import { DRIVE_GATE_BUCKET, DRIVE_GATE_NOSCRIPT_BUCKET, EMAIL_CODE_VERIFY_BUCKET, DRIVE_CLICK_BUCKET, EMAIL_CODE_DAILY_CAP, EMAIL_CODE_PER_IP_PER_DAY, EMAIL_CODE_PER_ADDRESS_PER_HOUR, EMAIL_CODE_TTL_SECS } from '../src/config.js';

// The Drive gate is the one endpoint that hands out the real Drive URLs. Every
// refusal below is a security control, not a UX nicety: a regression that turns
// any of these into a 200 leaks the links the whole gate exists to protect.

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

// Records what would have been INSERTed, so the audit assertions can check the
// bound values without a real D1.
function fakeD1() {
  const rows = [];
  return {
    rows,
    prepare(sql) {
      return { bind: (...vals) => ({ async run() { rows.push({ sql, vals }); return { success: true }; } }) };
    },
  };
}

// ctx.waitUntil must actually await here: the D1 insert is fire-and-forget in
// production, but a test that does not settle it would assert on an empty array.
function fakeCtx() {
  const pending = [];
  return { waitUntil: p => pending.push(p), settle: () => Promise.all(pending) };
}

const EVENTS = [
  { id: '1', slug: 'casamento-ana', title: 'Casamento Ana', accessType: 'public', driveUrl: 'https://drive.google.com/drive/folders/ok', driveUrlInstagram: '' },
  { id: '2', slug: 'familia-silva', title: 'Família Silva', accessType: 'family', driveUrl: 'https://drive.google.com/drive/folders/fam', driveUrlInstagram: '' },
  { id: '3', slug: 'em-breve', title: 'Em Breve', accessType: 'public', comingSoon: true, driveUrl: 'https://drive.google.com/drive/folders/soon', driveUrlInstagram: '' },
];

function req(body, { ip = '1.2.3.4', raw = null } = {}) {
  return new Request(`${SITE}/api/drive-link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
    body: raw ?? JSON.stringify(body),
  });
}

// Turnstile is a network call; stub siteverify so the tests never leave the box.
function stubTurnstile(success) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success }), { status: 200 })));
}

let env;

beforeEach(async () => {
  env = withDurableObjects({ FOTOS: fakeKV(), TURNSTILE_SECRET_KEY: 'secret' });
  // Seeds KV *and* the isolate-local cache in src/projetos.js, which would
  // otherwise leak the previous test's events into this one.
  await saveEvents(env, structuredClone(EVENTS));
});

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

// Os limites de taxa leem Date.now(): o balde devolve fichas com o tempo
// (DRIVE_GATE_BUCKET = 1 ficha a cada 2,4 s). Um teste que esvazia o balde com
// centenas de requisições leva segundos com a máquina carregada, e nesse tempo
// o balde ENCHE de novo — a última requisição voltava 200 em vez de 429, só na
// suíte inteira. Congelar só o Date (os timers reais seguem) torna o teste
// independente de quanto a máquina demora.
function congelaRelogio() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-06-15T15:00:00Z'));
}

describe('handleDriveLink — refusals', () => {
  it('rejects a malformed body before touching anything else', async () => {
    stubTurnstile(true);
    const res = await handleDriveLink(req(null, { raw: '{not json' }), env, fakeCtx());
    expect(res.status).toBe(400);
  });

  it('rejects an invalid slug shape', async () => {
    stubTurnstile(true);
    const res = await handleDriveLink(req({ slug: '../../etc/passwd', turnstileToken: 't', consent: true }), env, fakeCtx());
    expect(res.status).toBe(400);
  });

  it('404s an unknown slug without leaking whether it ever existed', async () => {
    stubTurnstile(true);
    const res = await handleDriveLink(req({ slug: 'nao-existe', turnstileToken: 't', consent: true }), env, fakeCtx());
    expect(res.status).toBe(404);
    expect(await res.json()).not.toHaveProperty('driveUrl');
  });

  it('refuses a coming-soon event even with a valid token and consent', async () => {
    stubTurnstile(true);
    const res = await handleDriveLink(req({ slug: 'em-breve', turnstileToken: 't', consent: true }), env, fakeCtx());
    expect(res.status).toBe(403);
    expect(await res.text()).not.toContain('drive.google.com');
  });

  it('403s and returns no link when Turnstile fails', async () => {
    stubTurnstile(false);
    const res = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 'bad', consent: true }), env, fakeCtx());
    expect(res.status).toBe(403);
    expect(await res.text()).not.toContain('drive.google.com');
  });

  it('fails closed when TURNSTILE_SECRET_KEY is missing (deploy error, not a bypass)', async () => {
    stubTurnstile(true); // siteverify would say yes — the missing secret must still refuse
    const res = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent: true }), { ...env, TURNSTILE_SECRET_KEY: undefined }, fakeCtx());
    expect(res.status).toBe(403);
  });

  it('fails closed when siteverify itself throws (network/timeout)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network down'); }));
    const res = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent: true }), env, fakeCtx());
    expect(res.status).toBe(403);
  });

  it('refuses when the Terms checkbox was not ticked', async () => {
    stubTurnstile(true);
    const res = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent: false }), env, fakeCtx());
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain('drive.google.com');
  });

  it('rejects a truthy-but-not-true consent value (no coercion)', async () => {
    stubTurnstile(true);
    for (const consent of ['true', 1, 'yes', {}]) {
      const res = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent }), env, fakeCtx());
      expect(res.status).toBe(400);
    }
  });

  it('requires the extra declaration on a family/private event', async () => {
    stubTurnstile(true);
    const res = await handleDriveLink(req({ slug: 'familia-silva', turnstileToken: 't', consent: true }), env, fakeCtx());
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain('drive.google.com');
  });

  it('429s once the per-IP bucket is empty — and says how long to wait', async () => {
    congelaRelogio();
    stubTurnstile(true);
    const body = { slug: 'casamento-ana', turnstileToken: 't', consent: true };
    // Esvazia o balde até restar UMA ficha, direto no RateLimiter de verdade
    // (a mesma chave e o mesmo `take` que o portão usa): mil e quinhentas
    // passadas pelo handler eram o que deixava este teste lento. O que o teste
    // afirma continua passando pelo handler: a última ficha dá 200, a seguinte
    // dá 429 com Retry-After.
    const balde = env.RATELIMIT.get(env.RATELIMIT.idFromName('drive-gate:1.2.3.4'));
    for (let i = 0; i < DRIVE_GATE_BUCKET.capacity - 1; i++) {
      expect((await balde.take(DRIVE_GATE_BUCKET.capacity, DRIVE_GATE_BUCKET.perHour)).ok).toBe(true);
    }
    const ultima = await handleDriveLink(req(body), env, fakeCtx());
    expect(ultima.status).toBe(200);
    const last = await handleDriveLink(req(body), env, fakeCtx());
    expect(last.status).toBe(429);
    // Espera em SEGUNDOS, não "até a hora cheia": é o que o balde muda.
    const espera = Number(last.headers.get('Retry-After'));
    expect(espera).toBeGreaterThanOrEqual(1);
    expect(espera).toBeLessThanOrEqual(Math.ceil(3600 / DRIVE_GATE_BUCKET.perHour));
    expect((await last.json()).retryAfter).toBe(espera);
  });

  it('rate-limits the noscript path far tighter than the verified one', async () => {
    congelaRelogio();
    const body = { slug: 'casamento-ana', turnstileToken: 'noscript', consent: true };
    const codes = [];
    for (let i = 0; i < DRIVE_GATE_NOSCRIPT_BUCKET.capacity + 2; i++) codes.push((await handleDriveLink(req(body), env, fakeCtx())).status);
    expect(codes.filter(c => c === 200)).toHaveLength(DRIVE_GATE_NOSCRIPT_BUCKET.capacity);
    expect(codes.at(-1)).toBe(429);
    expect(DRIVE_GATE_NOSCRIPT_BUCKET.capacity).toBeLessThan(DRIVE_GATE_BUCKET.capacity);
  });

  it('a confirmação do código por e-mail usa o balde dela, bem menor que o do portão', async () => {
    congelaRelogio();
    stubTurnstile(true);
    const body = { slug: 'casamento-ana', turnstileToken: 'email', consent: true };
    let ultima = 0, tentativas = 0;
    while (ultima !== 429 && tentativas <= DRIVE_GATE_BUCKET.capacity) {
      ultima = (await handleDriveLink(req(body), env, fakeCtx())).status;
      tentativas++;
    }
    expect(tentativas).toBe(EMAIL_CODE_VERIFY_BUCKET.capacity + 1);
    expect(EMAIL_CODE_VERIFY_BUCKET.capacity).toBeLessThan(DRIVE_GATE_BUCKET.capacity);
  });

  // Um Wi-Fi de evento é UM IPv4 para o público inteiro. Com 60/h, 750
  // pessoas no mesmo local viravam 60 com fotos e 690 com 429 até virar a hora.
  it('cabe o público de um evento grande atrás de um NAT só', async () => {
    stubTurnstile(true);
    const body = { slug: 'casamento-ana', turnstileToken: 't', consent: true };
    const codes = [];
    for (let i = 0; i < 750; i++) codes.push((await handleDriveLink(req(body, { ip: '200.1.2.3' }), env, fakeCtx())).status);
    expect(codes.filter(c => c !== 200)).toEqual([]);
  });

  it('o balde devolve fichas com o tempo — esvaziar não tranca por uma hora', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      stubTurnstile(true);
      const body = { slug: 'casamento-ana', turnstileToken: 'noscript', consent: true };
      for (let i = 0; i < DRIVE_GATE_NOSCRIPT_BUCKET.capacity; i++) await handleDriveLink(req(body), env, fakeCtx());
      const vazio = await handleDriveLink(req(body), env, fakeCtx());
      expect(vazio.status).toBe(429);
      vi.setSystemTime(Date.now() + Number(vazio.headers.get('Retry-After')) * 1000);
      expect((await handleDriveLink(req(body), env, fakeCtx())).status, 'passado o Retry-After, entra').toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('handleDriveLink — grants', () => {
  it('returns the link when Turnstile passes and the Terms are accepted', async () => {
    stubTurnstile(true);
    const res = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent: true }), env, fakeCtx());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, driveUrl: 'https://drive.google.com/drive/folders/ok' });
  });

  it('unlocks a family event once the declaration is also ticked', async () => {
    stubTurnstile(true);
    const res = await handleDriveLink(req({ slug: 'familia-silva', turnstileToken: 't', consent: true, declaration: true }), env, fakeCtx());
    expect(res.status).toBe(200);
    expect((await res.json()).driveUrl).toBe('https://drive.google.com/drive/folders/fam');
  });

  // Documented, deliberate weaker path for ad-blocked visitors (README/SECURITY).
  // Pinned so it stays a *conscious* hole: no captcha, but still consent-gated,
  // separately rate-limited, and audited as unverified.
  it('grants on the noscript path without ever calling siteverify', async () => {
    const spy = vi.fn();
    vi.stubGlobal('fetch', spy);
    const res = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 'noscript', consent: true }), env, fakeCtx());
    expect(res.status).toBe(200);
    expect(spy).not.toHaveBeenCalled();
  });

  it('still requires consent on the noscript path', async () => {
    vi.stubGlobal('fetch', vi.fn());
    const res = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 'noscript', consent: false }), env, fakeCtx());
    expect(res.status).toBe(400);
  });

  // safeUrl at the sink: a javascript: value that reached KV through a restored
  // backup must not survive into the client's href.
  it('strips a script-executing URL that reached KV', async () => {
    stubTurnstile(true);
    await saveEvents(env, [{ id: '9', slug: 'poison', title: 'P', accessType: 'public', driveUrl: 'javascript:alert(1)', driveUrlInstagram: 'data:text/html,<script>', driveUrlVideos: 'javascript:alert(2)' }]);
    const res = await handleDriveLink(req({ slug: 'poison', turnstileToken: 't', consent: true }), env, fakeCtx());
    const body = await res.json();
    expect(body.driveUrl).toBe('');
    expect(body.driveUrlInstagram).toBe('');
    expect(body.driveUrlVideos).toBe('');
  });
});

// Dia de lançamento: a cota de escrita do KV (1000/dia, plano free) estoura no
// meio do público. Antes, a exceção da escrita recusada subia de checkRateLimit
// e virava 500 no portão do Drive — as fotos paravam de sair exatamente na hora
// de maior movimento, e nada no código dizia que era a cota.
describe('handleDriveLink — cota de escrita do KV estourada', () => {
  it('continua entregando o link (a escrita recusada não pode virar 500)', async () => {
    stubTurnstile(true);
    const events = await env.FOTOS.get('events');
    const broken = fakeKV({ events });
    broken.put = async () => { throw new Error('KV PUT failed: 429 Too Many Requests'); };
    const res = await handleDriveLink(
      req({ slug: 'casamento-ana', turnstileToken: 't', consent: true }),
      { ...env, FOTOS: broken },
      fakeCtx()
    );
    expect(res.status).toBe(200);
    expect((await res.json()).driveUrl).toBe('https://drive.google.com/drive/folders/ok');
  });

  it('e nenhuma das recusas do portão vira 200 por causa disso', async () => {
    // O fail-open é só do contador. Consentimento, Turnstile e "em breve"
    // continuam recusando, senão a cota estourada viraria um bypass.
    stubTurnstile(true);
    const events = await env.FOTOS.get('events');
    const broken = fakeKV({ events });
    broken.put = async () => { throw new Error('KV PUT failed: 429 Too Many Requests'); };
    const brokenEnv = { ...env, FOTOS: broken };
    const semConsentimento = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent: false }), brokenEnv, fakeCtx());
    expect(semConsentimento.status).toBe(400);
    const emBreve = await handleDriveLink(req({ slug: 'em-breve', turnstileToken: 't', consent: true }), brokenEnv, fakeCtx());
    expect(emBreve.status).toBe(403);
    stubTurnstile(false);
    const turnstileRuim = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 'bad', consent: true }), brokenEnv, fakeCtx());
    expect(turnstileRuim.status).toBe(403);
  });
});

describe('handleDriveLink — consent audit', () => {
  it('writes the audit row with the server texts, ignoring client-supplied ones', async () => {
    stubTurnstile(true);
    const db = fakeD1();
    const ctx = fakeCtx();
    await handleDriveLink(
      req({ slug: 'familia-silva', turnstileToken: 't', consent: true, declaration: true, name: 'Ana', consent_text: 'EU MANDEI ISTO', terms_version: 'forjada' }),
      { ...env, CONSENT_DB: db }, ctx,
    );
    await ctx.settle();

    expect(db.rows).toHaveLength(1);
    const { vals } = db.rows[0];
    expect(vals).toContain(ACCESS_DECLARATIONS.family);
    expect(vals).not.toContain('EU MANDEI ISTO');
    expect(vals).not.toContain('forjada');
    expect(vals).toContain('Ana');
    expect(vals).toContain(1); // turnstile_ok
  });

  it('page_url é montada no servidor, sem confiar no corpo nem levar query', async () => {
    stubTurnstile(true);
    const db = fakeD1();
    const ctx = fakeCtx();
    await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent: true, pageUrl: 'https://outro.example/?eu=x' }), { ...env, CONSENT_DB: db }, ctx);
    await ctx.settle();
    expect(db.rows[0].vals.at(-1)).toBe(`${SITE}/casamento-ana`);
  });

  it('records the noscript grant as unverified', async () => {
    const db = fakeD1();
    const ctx = fakeCtx();
    vi.stubGlobal('fetch', vi.fn());
    await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 'noscript', consent: true }), { ...env, CONSENT_DB: db }, ctx);
    await ctx.settle();
    expect(db.rows[0].vals).toContain(0); // turnstile_ok = 0
  });

  it('still releases the link when D1 is not provisioned (audit is best-effort)', async () => {
    stubTurnstile(true);
    const res = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent: true }), { ...env, CONSENT_DB: undefined }, fakeCtx());
    expect(res.status).toBe(200);
  });
});

// Métricas v2: o painel mostra COMO as pessoas passam pelo portão — quantas
// precisam do caminho sem script (bloqueador) ou do código por e-mail. É o
// número que faltava para calibrar os baldes depois de um evento (#230). Só a
// contagem por modo: a chave não leva slug, IP nem nada da pessoa.
describe('handleDriveLink — contagem do modo de entrada', () => {
  const chavesDoContador = () => [...env.COUNTER._instances.get('contadores').ctx.storage._map.keys()];

  it('cada acesso liberado soma 1 no modo dele', async () => {
    stubTurnstile(true);
    const ctx = fakeCtx();
    expect((await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent: true }), env, ctx)).status).toBe(200);
    expect((await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent: true }), env, ctx)).status).toBe(200);
    expect((await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 'noscript', consent: true }, { ip: '5.6.7.8' }), env, ctx)).status).toBe(200);
    await ctx.settle();
    expect(await readCounter(env, 'gate:turnstile')).toBe(2);
    expect(await readCounter(env, 'gate:noscript')).toBe(1);
    expect(await readCounter(env, 'gate:email')).toBe(0);
  });

  it('a chave não leva slug nem nada da pessoa — só o modo (e o dia, na série)', async () => {
    stubTurnstile(true);
    const ctx = fakeCtx();
    await handleDriveLink(req({ slug: 'familia-silva', turnstileToken: 't', consent: true, declaration: true, name: 'Ana' }), env, ctx);
    await ctx.settle();
    const chaves = chavesDoContador();
    expect(chaves.length).toBeGreaterThan(0);
    for (const k of chaves) expect(k).toMatch(/^(d:\d{4}-\d{2}-\d{2}:)?gate:(noscript|turnstile|email)$/);
  });

  it('recusa não conta: sem aceite, Turnstile recusado, projeto em breve', async () => {
    const ctx = fakeCtx();
    stubTurnstile(true);
    expect((await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent: false }), env, ctx)).status).toBe(400);
    expect((await handleDriveLink(req({ slug: 'em-breve', turnstileToken: 't', consent: true }), env, ctx)).status).toBe(403);
    stubTurnstile(false);
    expect((await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 'ruim', consent: true }), env, ctx)).status).toBe(403);
    await ctx.settle();
    expect(env.COUNTER._instances.size, 'o contador nem foi endereçado').toBe(0);
  });
});

describe('toCount', () => {
  it('reads back a well-formed counter', () => {
    expect(toCount('42')).toBe(42);
    expect(toCount('0')).toBe(0);
    expect(toCount(7)).toBe(7);
  });

  it('never returns NaN for the poison values KV can hold', () => {
    for (const v of ['NaN', 'abc', '', '   ', null, undefined, {}, [], NaN, Infinity, 'null']) {
      const n = toCount(v);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBe(0);
    }
  });

  it('refuses partially-corrupted values instead of salvaging a prefix', () => {
    expect(toCount('12abc')).toBe(0);
    expect(toCount('3.9')).toBe(0);
    expect(toCount('-5')).toBe(0);
    expect(toCount('1e3')).toBe(0);
  });

  it('keeps an increment safe to write back as a string', () => {
    expect(String(toCount('NaN') + 1)).toBe('1');
    expect(String(toCount('99') + 1)).toBe('100');
  });
});

describe('handlePerfBeacon', () => {
  const beacon = (body, headers = {}) => new Request(`${SITE}/api/perf`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

  it('answers 204 with no body, as sendBeacon expects', async () => {
    const res = await handlePerfBeacon(beacon({ page: 'gallery', lcp: 1200 }), {});
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
  });

  it('swallows garbage instead of erroring (fire-and-forget must never 500)', async () => {
    for (const b of ['{broken', '"a string"', 'null', '[]']) {
      expect((await handlePerfBeacon(beacon(b), {})).status).toBe(204);
    }
  });

  it('drops implausible numbers so one forged beacon cannot skew the average', async () => {
    const points = [];
    const env2 = { PERF: { writeDataPoint: d => points.push(d) } };
    await handlePerfBeacon(beacon({ page: 'event', lcp: 9e12, fcp: -1, imgCount: 'x', ttfb: 800 }), env2);
    expect(points).toHaveLength(1);
    // lcp/fcp rejected -> the -1 sentinel; nothing absurd reaches the dataset.
    expect(points[0].doubles[0]).toBe(-1);
    expect(points[0].doubles[1]).toBe(-1);
    expect(points[0].doubles.every(d => d >= -1 && d <= 300000)).toBe(true);
  });

  it('normalizes an unknown page label to gallery', async () => {
    const points = [];
    await handlePerfBeacon(beacon({ page: '<script>' }), { PERF: { writeDataPoint: d => points.push(d) } });
    expect(points[0].blobs[0]).toBe('gallery');
  });

  it('ignores a cross-origin beacon but still answers 204', async () => {
    const points = [];
    const env2 = { PERF: { writeDataPoint: d => points.push(d) } };
    const res = await handlePerfBeacon(beacon({ page: 'event', lcp: 900 }, { Origin: 'https://evil.example' }), env2);
    expect(res.status).toBe(204);
    expect(points).toHaveLength(0);
  });

  it('accepts a same-origin beacon and one with no Origin at all', async () => {
    const points = [];
    const env2 = { PERF: { writeDataPoint: d => points.push(d) } };
    await handlePerfBeacon(beacon({ page: 'event', lcp: 900 }, { Origin: SITE }), env2);
    await handlePerfBeacon(beacon({ page: 'event', lcp: 900 }), env2);
    expect(points).toHaveLength(2);
  });

  it('does not require the PERF binding to exist', async () => {
    expect((await handlePerfBeacon(beacon({ page: 'event' }), {})).status).toBe(204);
  });
});

// ---------------------------------------------------------------------------
// Nonce de página (amarra a chamada a uma visita real da página do evento)
// ---------------------------------------------------------------------------
// O gate já falhava fechado no Turnstile, mas o token do Turnstile não diz PARA
// QUAL página foi emitido. Sem o nonce, um script com um token válido na mão
// pedia o link de um slug atrás do outro sem nunca abrir uma página. Estes
// testes fixam justamente isso: o link só sai para quem apresenta um nonce
// assinado por nós, para aquele slug, dentro do prazo.
// A cota de escrita do KV é o recurso que decide se o site aguenta um dia de
// lançamento. Este endpoint é público e aceita corpo qualquer, então gastar
// escrita antes de saber que há um clique real para contar é um ralo direto.
// Este endpoint é público e aceita corpo qualquer. Validar antes de contar
// continua certo depois da migração para Durable Object — não mais por causa da
// cota de escrita do KV, e sim porque contar clique de lixo é métrica errada e
// porque escrita continua custando (linhas escritas, no envelope novo).
describe('handleTrackDrive — nada é contado antes de haver clique real', () => {
  const post = (body, ip = '9.9.9.9') => new Request(`${SITE}/api/track-drive`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

  it('não toca em contador nenhum com corpo inválido, slug inválido ou evento inexistente', async () => {
    // `_instances` vazio é a afirmação forte: nenhum objeto chegou a ser
    // endereçado, então não houve leitura nem escrita para contar.
    for (const body of ['{nao json', {}, { slug: '../../etc/passwd' }, { slug: 'nao-existe' }]) {
      const res = await handleTrackDrive(post(body), env);
      expect(res.status).toBe(200);
    }
    expect(env.COUNTER._instances.size).toBe(0);
  });

  it('ignora um projeto "em breve" — a página dele nem desenha o botão do Drive', async () => {
    const res = await handleTrackDrive(post({ slug: 'em-breve' }), env);
    expect(res.status).toBe(200);
    expect(env.COUNTER._instances.size).toBe(0);
  });

  it('conta os cliques sem perder nenhum', async () => {
    const ctx = fakeCtx();
    for (let i = 0; i < 10; i++) {
      const res = await handleTrackDrive(post({ slug: 'casamento-ana' }), env, ctx);
      expect(res.status).toBe(200);
    }
    await ctx.settle();
    expect(await readCounter(env, 'drive_clicks:casamento-ana')).toBe(10);
  });

  it('o rate limit por IP continua barrando um flood', async () => {
    // Balde (DRIVE_CLICK_BUCKET): a rajada de um evento inteiro no mesmo
    // Wi-Fi cabe, mas o ritmo sustentado é baixo. O contador atômico tirou o
    // custo por requisição, não o teto — e é o volume sustentado que um
    // atacante controla, contra a franquia de escrita do Durable Object.
    const ctx = fakeCtx();
    for (let i = 0; i < DRIVE_CLICK_BUCKET.capacity + 5; i++) await handleTrackDrive(post({ slug: 'casamento-ana' }), env, ctx);
    await ctx.settle();
    expect(await readCounter(env, 'drive_clicks:casamento-ana')).toBe(DRIVE_CLICK_BUCKET.capacity);
    expect(DRIVE_CLICK_BUCKET.perHour, 'o ritmo sustentado fica bem abaixo da rajada').toBeLessThan(DRIVE_CLICK_BUCKET.capacity);
  });

  it('adota a contagem que já estava no KV, sem perder o histórico', async () => {
    env.FOTOS._store.set('drive_clicks:casamento-ana', '42');
    await handleTrackDrive(post({ slug: 'casamento-ana' }), env);
    expect(await readCounter(env, 'drive_clicks:casamento-ana')).toBe(43);
  });

  it('recomeça do zero se o valor herdado estiver corrompido, em vez de guardar NaN', async () => {
    env.FOTOS._store.set('drive_clicks:casamento-ana', '12abc');
    await handleTrackDrive(post({ slug: 'casamento-ana' }), env);
    expect(await readCounter(env, 'drive_clicks:casamento-ana')).toBe(1);
  });

  it('não vira 500 quando o contador não pode ser gravado', async () => {
    const res = await handleTrackDrive(post({ slug: 'casamento-ana' }), { ...env, COUNTER: brokenDONamespace() });
    expect(res.status).toBe(200);
  });
});

// O que o site promete é entregar foto. O KV é a única dependência no caminho
// crítico: sem a lista de eventos não há slug, não há evento e não há link. Uma
// queda de LEITURA do KV derrubava galeria, página do projeto e portão de uma
// vez, com 500.
describe('handleDriveLink — KV de leitura totalmente fora', () => {
  function fakeCaches() {
    const store = new Map();
    return { _store: store, default: {
      async put(k, res) { store.set(String(k), await res.text()); },
      async match(k) { const v = store.get(String(k)); return v === undefined ? undefined : new Response(v); },
    } };
  }
  const kvDown = () => ({
    FOTOS: { async get() { throw new Error('KV GET failed: 503'); },
             async put() { throw new Error('KV PUT failed: 503'); } },
    TURNSTILE_SECRET_KEY: 'secret',
  });

  // Isolate frio com a cópia já deixada por outro: é o caso comum numa queda —
  // tráfego novo cai em isolate novo, sem nada em memória.
  async function coldWithMirror(caches) {
    vi.resetModules();
    {
      const u = await import('../src/projetos.js');
      await u.getEvents({ FOTOS: fakeKV({ events: JSON.stringify(EVENTS) }) }, true);
    }
    vi.resetModules();
    return import('../src/index.js');
  }

  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('continua entregando o link do Drive', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('caches', fakeCaches());
    const idx = await coldWithMirror();
    stubTurnstile(true);
    const res = await idx.handleDriveLink(
      req({ slug: 'casamento-ana', turnstileToken: 't', consent: true }), kvDown(), fakeCtx());
    expect(res.status).toBe(200);
    expect((await res.json()).driveUrl).toBe('https://drive.google.com/drive/folders/ok');
  });

  it('e nenhuma recusa do portão vira 200 por causa disso', async () => {
    // Servir de cópia não pode virar bypass: o que o portão recusa com o KV são,
    // recusa com o KV fora.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('caches', fakeCaches());
    const idx = await coldWithMirror();
    const env = kvDown();
    stubTurnstile(true);
    expect((await idx.handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent: false }), env, fakeCtx())).status).toBe(400);
    expect((await idx.handleDriveLink(req({ slug: 'em-breve', turnstileToken: 't', consent: true }), env, fakeCtx())).status).toBe(403);
    expect((await idx.handleDriveLink(req({ slug: 'nao-existe', turnstileToken: 't', consent: true }), env, fakeCtx())).status).toBe(404);
    stubTurnstile(false);
    expect((await idx.handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 'x', consent: true }), env, fakeCtx())).status).toBe(403);
  });
});

// O registro de consentimento é a peça de não-repúdio da conformidade LGPD, e
// era a gravação mais silenciosa do site: o INSERT é best-effort de propósito
// (recusar as fotos por um problema nosso puniria o visitante), mas "best-effort"
// nunca deveria ter significado "e ninguém fica sabendo".
describe('handleDriveLink — o consentimento não pode falhar calado', () => {
  function d1Quebrado() {
    return { prepare: () => ({ bind: () => ({ run: async () => { throw new Error('D1_ERROR: no such table'); } }) }) };
  }

  it('entrega as fotos, avisa o dono por e-mail e acusa no healthz', async () => {
    resetDegraded();
    const emails = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      // Host exato: `includes('api.resend.com')` casaria também com
      // `api.resend.com.exemplo.com`. Ver a mesma regra no SECURITY.md, em
      // resolveDocHref — comparar URL como string é o erro que vira open
      // redirect quando alguém copia o trecho para fora do teste.
      let host;
      try { host = new URL(String(url?.url || url)).hostname; } catch { host = ''; }
      if (host === 'api.resend.com') { emails.push(init); return new Response('{}', { status: 200 }); }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const ctx = fakeCtx();
    const env2 = { ...env, CONSENT_DB: d1Quebrado(), RESEND_API_KEY: 'k', ADMIN_EMAIL: 'dono@example.com' };
    const res = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent: true }), env2, ctx);
    await ctx.settle();

    // 1) O visitante não é punido por um problema nosso.
    expect(res.status).toBe(200);
    expect((await res.json()).driveUrl).toBe('https://drive.google.com/drive/folders/ok');
    // 2) O dono é avisado (push).
    expect(emails.length, 'o dono precisa receber e-mail').toBe(1);
    // 3) E fica no healthz (pull), para o painel de status virar alerta.
    const d = degradedHealth();
    expect(d.some(x => /consentimento/.test(x.label)), 'o healthz precisa acusar').toBe(true);
    vi.restoreAllMocks();
  });

  it('quando o D1 aceita, nada disso dispara', async () => {
    resetDegraded();
    stubTurnstile(true);
    const ctx = fakeCtx();
    const db = fakeD1();
    const res = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 't', consent: true }), { ...env, CONSENT_DB: db }, ctx);
    await ctx.settle();
    expect(res.status).toBe(200);
    expect(db.rows).toHaveLength(1);
    expect(degradedHealth()).toEqual([]);
  });
});

describe('handleDriveLink — nonce de página', () => {
  let env, ctx;
  beforeEach(async () => {
    env = withDurableObjects({ FOTOS: fakeKV(), TURNSTILE_SECRET_KEY: 'secret', SIGNING_SECRET: 'assinatura-de-teste-longa-o-suficiente' });
    await saveEvents(env, EVENTS);
    ctx = fakeCtx();
    stubTurnstile(true);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('hands out the link when the nonce matches the slug', async () => {
    const nonce = await mintDriveNonce(env, 'casamento-ana');
    const res = await handleDriveLink(
      req({ slug: 'casamento-ana', turnstileToken: 'ok', consent: true, driveNonce: nonce }), env, ctx);
    expect(res.status).toBe(200);
    expect((await res.json()).driveUrl).toBe('https://drive.google.com/drive/folders/ok');
  });

  it('refuses a request with no nonce at all', async () => {
    const res = await handleDriveLink(
      req({ slug: 'casamento-ana', turnstileToken: 'ok', consent: true }), env, ctx);
    expect(res.status).toBe(403);
    expect(await res.text()).not.toContain('drive.google.com');
  });

  it('refuses a nonce minted for a DIFFERENT event — the enumeration case', async () => {
    // Este é o ataque que o nonce existe para impedir: carregar uma página
    // qualquer, guardar o nonce e usá-lo para varrer os outros slugs.
    const nonce = await mintDriveNonce(env, 'familia-silva');
    const res = await handleDriveLink(
      req({ slug: 'casamento-ana', turnstileToken: 'ok', consent: true, driveNonce: nonce }), env, ctx);
    expect(res.status).toBe(403);
    expect(await res.text()).not.toContain('drive.google.com');
  });

  it('refuses a forged nonce', async () => {
    const res = await handleDriveLink(
      req({ slug: 'casamento-ana', turnstileToken: 'ok', consent: true, driveNonce: 'zzzz.forjado' }), env, ctx);
    expect(res.status).toBe(403);
  });

  it('answers 410 for an expired page, so the client can just reload', async () => {
    // Distinção deliberada: 410 faz o JS da página recarregar sozinho (aba
    // aberta desde ontem), 403 é tratado como tentativa de burlar. Trocar os
    // dois transforma um caso normal em tela de erro.
    const expired = await signToken(env.SIGNING_SECRET, { purpose: 'drive', scope: 'casamento-ana', ttlSecs: -60 });
    const res = await handleDriveLink(
      req({ slug: 'casamento-ana', turnstileToken: 'ok', consent: true, driveNonce: expired }), env, ctx);
    expect(res.status).toBe(410);
  });

  it('stays disabled — not fail-closed — when SIGNING_SECRET is absent', async () => {
    // Escolha consciente e documentada: um segredo ausente é erro de deploy, e
    // recusar tudo aqui derrubaria a entrega das fotos por causa de uma camada
    // ADICIONAL. As defesas de baixo (Turnstile fail-closed, rate limit,
    // consentimento) continuam valendo, e auditSite() acusa a falta.
    const envNoSecret = withDurableObjects({ FOTOS: fakeKV(), TURNSTILE_SECRET_KEY: 'secret' });
    await saveEvents(envNoSecret, EVENTS);
    const res = await handleDriveLink(
      req({ slug: 'casamento-ana', turnstileToken: 'ok', consent: true }), envNoSecret, fakeCtx());
    expect(res.status).toBe(200);
  });

  it('still refuses a bad Turnstile token even with a valid nonce', async () => {
    // O nonce soma, não substitui: as duas checagens têm que valer juntas.
    stubTurnstile(false);
    const nonce = await mintDriveNonce(env, 'casamento-ana');
    const res = await handleDriveLink(
      req({ slug: 'casamento-ana', turnstileToken: 'ruim', consent: true, driveNonce: nonce }), env, ctx);
    expect(res.status).toBe(403);
    expect(await res.text()).not.toContain('drive.google.com');
  });
});

// ---------------------------------------------------------------------------
// Código por e-mail — o último recurso do portão do Drive
// ---------------------------------------------------------------------------
// Quem não passa pelo Turnstile (VPN, bloqueador que quebra o desafio) ou
// esgotou as fichas recebe um código de 6 dígitos. Nada é guardado: o token
// devolvido é um HMAC sobre (slug, código, prazo) que não contém o código.
describe('código por e-mail', () => {
  const SECRET = 'assinatura-de-teste-longa-o-suficiente';
  /** @type {{ to: string[], subject: string, html: string }[]} */
  let enviados;
  let resendStatus;

  beforeEach(async () => {
    env = withDurableObjects({ FOTOS: fakeKV(), TURNSTILE_SECRET_KEY: 'secret', SIGNING_SECRET: SECRET, RESEND_API_KEY: 'k' });
    await saveEvents(env, structuredClone(EVENTS));
    enviados = [];
    resendStatus = 200;
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      if (new URL(String(url)).host === 'api.resend.com') {
        enviados.push(JSON.parse(init.body));
        return new Response('{}', { status: resendStatus });
      }
      return new Response(JSON.stringify({ success: false }), { status: 200 }); // Turnstile sempre recusando
    }));
  });

  function codeReq(body, { ip = '1.2.3.4' } = {}) {
    return new Request(`${SITE}/api/drive-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
      body: JSON.stringify(body),
    });
  }
  async function pedeCodigo(slug = 'casamento-ana', email = 'ana@exemplo.com', opts) {
    const driveNonce = await mintDriveNonce(env, slug);
    const res = await handleDriveCode(codeReq({ slug, email, driveNonce }, opts), env, fakeCtx());
    const data = await res.json();
    const codigo = enviados.at(-1)?.subject.slice(0, 6);
    return { res, data, codigo, driveNonce };
  }

  it('manda o código e o link sai com ele, mesmo com o Turnstile recusando', async () => {
    const { res, data, codigo, driveNonce } = await pedeCodigo();
    expect(res.status).toBe(200);
    expect(codigo).toMatch(/^\d{6}$/);
    expect(enviados[0].to).toEqual(['ana@exemplo.com']);
    expect(enviados[0].html).not.toContain('drive.google.com'); // o link só sai pelo portão
    expect(data.token).not.toContain(codigo); // o token não carrega o código

    const db = fakeD1();
    const ctx = fakeCtx();
    const ok = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 'email', emailToken: data.token, emailCode: codigo, driveNonce, consent: true }), { ...env, CONSENT_DB: db }, ctx);
    await ctx.settle();
    expect(ok.status).toBe(200);
    expect((await ok.json()).driveUrl).toContain('drive.google.com');
    expect(db.rows[0].vals).toContain(2); // turnstile_ok = 2: verificado por e-mail
    expect(db.rows[0].vals).not.toContain('ana@exemplo.com'); // o e-mail não vai para o registro
    expect(await readCounter(env, 'gate:email'), 'o painel conta o modo de entrada').toBe(1);
  });

  it('álbum restrito pelo código por e-mail: o nome segue opcional, e o teto do noscript não vale (#146)', async () => {
    // O código prova uma caixa de e-mail; é o caminho que o teto oferece.
    // Um D1 de mentira cuja contagem diria "teto estourado": se o caminho do
    // e-mail consultasse o teto, a resposta seria 403.
    const db = {
      ...fakeD1(),
      prepare: (/** @type {string} */ sql) => /^\s*SELECT/i.test(sql)
        ? { bind: () => ({ first: async () => ({ slugs: 9, total: 9, restritos: 9, outrosRestritos: 9 }) }) }
        : fakeD1().prepare(sql),
    };
    const { data, codigo, driveNonce } = await pedeCodigo('familia-silva');
    const res = await handleDriveLink(req({ slug: 'familia-silva', turnstileToken: 'email', emailToken: data.token, emailCode: codigo, driveNonce, consent: true, declaration: true }), { ...env, CONSENT_DB: db }, fakeCtx());
    expect(res.status).toBe(200);
  });

  it('código errado, token de outro projeto ou sem aceite: nada de link', async () => {
    const { data, codigo, driveNonce } = await pedeCodigo();
    const errado = String((Number(codigo) + 1) % 1_000_000).padStart(6, '0');
    const base = { slug: 'casamento-ana', turnstileToken: 'email', emailToken: data.token, driveNonce, consent: true };
    expect((await handleDriveLink(req({ ...base, emailCode: errado }), env, fakeCtx())).status).toBe(403);
    expect((await handleDriveLink(req({ ...base, emailCode: codigo, consent: false }), env, fakeCtx())).status).toBe(400);
    const outroNonce = await mintDriveNonce(env, 'familia-silva');
    const outro = await handleDriveLink(req({ ...base, slug: 'familia-silva', driveNonce: outroNonce, emailCode: codigo, declaration: true }), env, fakeCtx());
    expect(outro.status, 'o código vale para o projeto em que foi pedido').toBe(403);
  });

  it('código vencido pede um novo', async () => {
    const { data, codigo } = await pedeCodigo();
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(Date.now() + (EMAIL_CODE_TTL_SECS + 5) * 1000);
      const res = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 'email', emailToken: data.token, emailCode: codigo, driveNonce: await mintDriveNonce(env, 'casamento-ana'), consent: true }), env, fakeCtx());
      expect(res.status).toBe(403);
      expect((await res.json()).error).toMatch(/expirou/);
    } finally {
      vi.useRealTimers();
    }
  });

  it('recusa e-mail inválido, página sem nonce e projeto em breve — sem mandar nada', async () => {
    expect((await pedeCodigo('casamento-ana', 'nao-e-email')).res.status).toBe(400);
    expect((await handleDriveCode(codeReq({ slug: 'casamento-ana', email: 'a@b.com', driveNonce: 'x.y' }), env, fakeCtx())).status).toBe(403);
    expect((await pedeCodigo('em-breve')).res.status).toBe(403);
    expect(enviados).toHaveLength(0);
  });

  it('sem SIGNING_SECRET ou sem Resend, o caminho fica indisponível (503), não aberto', async () => {
    const semSegredo = withDurableObjects({ ...env, SIGNING_SECRET: '' });
    expect((await handleDriveCode(codeReq({ slug: 'casamento-ana', email: 'a@b.com' }), semSegredo, fakeCtx())).status).toBe(503);
    const semResend = withDurableObjects({ ...env, RESEND_API_KEY: '' });
    expect((await handleDriveCode(codeReq({ slug: 'casamento-ana', email: 'a@b.com' }), semResend, fakeCtx())).status).toBe(503);
    const link = await handleDriveLink(req({ slug: 'casamento-ana', turnstileToken: 'email', emailToken: 'x.y', emailCode: '123456', consent: true }), semSegredo, fakeCtx());
    expect(link.status).toBe(503);
  });

  it('o mesmo endereço não vira alvo de enxurrada', async () => {
    const codes = [];
    for (let i = 0; i < EMAIL_CODE_PER_ADDRESS_PER_HOUR + 1; i++) {
      codes.push((await pedeCodigo('casamento-ana', 'alvo@exemplo.com', { ip: `10.0.0.${i}` })).res.status);
    }
    expect(codes.at(-1)).toBe(429);
    expect(enviados).toHaveLength(EMAIL_CODE_PER_ADDRESS_PER_HOUR);
  });

  it('apelido com +etiqueta é recusado com a saída, sem gastar envio', async () => {
    for (const apelido of ['ana+fotos@gmail.com', 'ana+1@outlook.com', 'x+y@icloud.com']) {
      const { res, data } = await pedeCodigo('casamento-ana', apelido);
      expect(res.status, apelido).toBe(400);
      expect(data.error).toMatch(/sem o "\+…"/);
    }
    expect(enviados).toHaveLength(0);
  });

  it('pontos do Gmail e googlemail contam como o MESMO endereço no limite', async () => {
    // Todas entregam na caixa de ana@gmail.com: sem canonizar, cada variante
    // ganhava o próprio limite e a caixa enchia do mesmo jeito.
    const variantes = ['ana@gmail.com', 'a.na@gmail.com', 'a.n.a@googlemail.com', 'an.a@gmail.com'];
    const codes = [];
    for (let i = 0; i < variantes.length; i++) {
      codes.push((await pedeCodigo('casamento-ana', variantes[i], { ip: `10.2.0.${i}` })).res.status);
    }
    expect(codes).toEqual([...Array(EMAIL_CODE_PER_ADDRESS_PER_HOUR).fill(200), 429]);
    // Ponto fora do Gmail é endereço diferente de verdade — não junta.
    expect((await pedeCodigo('casamento-ana', 'a.na@outlook.com', { ip: '10.2.1.1' })).res.status).toBe(200);
  });

  it('o teto do dia protege a franquia de e-mail dividida com suporte e remoção', async () => {
    for (let i = 0; i < EMAIL_CODE_DAILY_CAP; i++) {
      expect((await pedeCodigo('casamento-ana', `p${i}@exemplo.com`, { ip: `10.1.${i >> 8}.${i & 255}` })).res.status).toBe(200);
    }
    const depois = await pedeCodigo('casamento-ana', 'mais-um@exemplo.com', { ip: '10.9.9.9' });
    expect(depois.res.status).toBe(503);
    expect(depois.data.error).toMatch(/WhatsApp/);
    expect(enviados).toHaveLength(EMAIL_CODE_DAILY_CAP);
  });

  it('um IP só não gasta o dia inteiro dos códigos', async () => {
    const status = [];
    for (let i = 0; i <= EMAIL_CODE_PER_IP_PER_DAY; i++) status.push((await pedeCodigo('casamento-ana', `r${i}@exemplo.com`, { ip: '10.3.0.1' })).res.status);
    expect(status).toEqual([...Array(EMAIL_CODE_PER_IP_PER_DAY).fill(200), 429]);
    expect((await pedeCodigo('casamento-ana', 'outra@exemplo.com', { ip: '10.3.0.2' })).res.status).toBe(200);
  });

  it('Resend recusando vira 502 com mensagem para a pessoa, não 500', async () => {
    resendStatus = 500;
    const { res, data } = await pedeCodigo();
    expect(res.status).toBe(502);
    expect(data.token).toBeUndefined();
  });
});

// A regra do nome (#146) vive em dois lugares: nomeDeConsentimento() no
// servidor e nomeOk() no script da página, que decide quando pedir o link.
// Se a página aceitar um nome que o servidor recusa, o visitante toma um 400
// a cada tentativa; se recusar um que o servidor aceita, fica preso sem link.
describe('nome do consentimento: servidor × página (#146)', () => {
  const EVENTO = { id: 'x', slug: 'familia-silva', title: 'Família', accessType: 'family', driveUrl: 'https://drive.google.com/drive/folders/f', photos: [] };
  const html = eventHTML(/** @type {any} */ (EVENTO), 2026, null, 'n0nce', 'drive-nonce', '');
  const fn = html.match(/function nomeOk\(v\) \{[\s\S]*?\n {4}\}/);
  const minimo = html.match(/const NOME_MIN = (\d+);/);

  it('a página recebe o mesmo mínimo do servidor, e só álbum restrito liga a exigência', () => {
    expect(minimo?.[1]).toBe(String(NOME_CONSENTIMENTO_MIN));
    expect(html).toContain('const NOME_SEM_VERIFICACAO = true;');
    const publico = eventHTML(/** @type {any} */ ({ ...EVENTO, accessType: 'public' }), 2026, null, 'n0nce', 'drive-nonce', '');
    expect(publico).toContain('const NOME_SEM_VERIFICACAO = false;');
  });

  it('as duas cópias dão a mesma resposta para cada nome', () => {
    expect(fn, 'nomeOk sumiu do script da página').not.toBeNull();
    const nomeOk = new Function('NOME_MIN', `${/** @type {RegExpMatchArray} */ (fn)[0]}; return nomeOk;`)(NOME_CONSENTIMENTO_MIN);
    const nomes = ['', ' ', 'A', 'Jo', ' Jo ', '42', '1 2', '!!', 'Ana', 'José da Silva', 'Ñ7', '李', '李明', 'Ana-Maria', '  ', '\t\n'];
    const discordam = nomes.filter(n => nomeOk(n) !== nomeDeConsentimento(n));
    expect(discordam).toEqual([]);
    // Âncoras: duas cópias erradas do mesmo jeito não passam.
    expect(nomes.filter(n => nomeDeConsentimento(n))).toEqual(['Jo', ' Jo ', 'Ana', 'José da Silva', 'Ñ7', '李明', 'Ana-Maria']);
  });
});

describe('passe da galeria própria', () => {
  it('portão aprovado em álbum de família com pasta e chave: devolve galeriaUrl e o cookie preso ao álbum', async () => {
    env.SIGNING_SECRET = 's'.repeat(48);
    env.GOOGLE_DRIVE_API_KEY = 'AIzaX';
    await saveEvents(env, [{ id: '1', slug: 'gala', title: 'Gala', accessType: 'family', driveUrl: 'https://drive.google.com/drive/folders/PASTA_GALA_0001' }]);
    stubTurnstile(true);
    const nonce = await mintDriveNonce(env, 'gala');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 120000);
    try {
      const res = await handleDriveLink(req({ slug: 'gala', turnstileToken: 't', consent: true, declaration: true, driveNonce: nonce }), env, fakeCtx());
      const corpo = await res.json();
      expect(res.status, JSON.stringify(corpo)).toBe(200);
      expect(corpo.galeriaUrl).toBe('/galeria/gala');
      const ck = res.headers.get('Set-Cookie') || '';
      expect(ck).toMatch(/^galeria=[^;]+; Path=\/galeria\/gala; /);
      expect(ck).toContain('HttpOnly');
      expect(ck).toContain('Secure');
    } finally {
      vi.useRealTimers();
    }
  });
});
