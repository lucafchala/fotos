// Turnstile no login do painel (#167 — o #20 que nunca chegou à main).
//
// Três propriedades, e cada uma já teve (ou teria) um jeito silencioso de
// quebrar:
//   1. Sem token válido não se entra, e a resposta é a MESMA com senha certa
//      ou errada — senão o formulário vira oráculo de senha para quem não
//      passa na verificação.
//   2. O PBKDF2 roda antes da verificação: o smoke do deploy posta sem token
//      para medir a CPU do hash, e checar o token primeiro calaria o canário.
//   3. Turnstile INDISPONÍVEL (siteverify fora, chave recusada) não tranca o
//      dono fora do painel: segue com senha e rate limit, e fica registrado.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import worker, { handleLogin } from '../src/index.js';
import { degradedHealth, resetDegraded } from '../src/degradacao.js';
import { hashPassword } from '../src/cripto.js';
import { loginHTML } from '../src/ui/login.js';
import { TURNSTILE_SITE_KEY } from '../src/config.js';
import { withDurableObjects } from './helpers/do.js';
import { varreBlocos } from './helpers/trechos.js';

const SITE = 'https://fotos.lucafchala.com';
const SENHA = 'Senha-Forte-De-Teste-2026!';

function fakeKV() {
  const store = new Map();
  let escritas = 0;
  return {
    async get(/** @type {string} */ k) { return store.has(k) ? store.get(k) : null; },
    async put(/** @type {string} */ k, /** @type {string} */ v) { escritas++; store.set(k, v); },
    async delete(/** @type {string} */ k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true, cursor: null }; },
    get escritas() { return escritas; },
    _store: store,
  };
}

/** @param {string} senha @param {string} [token] */
function loginReq(senha, token) {
  const corpo = new URLSearchParams({ password: senha });
  if (token !== undefined) corpo.set('cf-turnstile-response', token);
  return new Request(`${SITE}/dashboard/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': '9.9.9.9' },
    body: corpo.toString(),
  });
}

/** @param {() => Response | Promise<Response>} resposta */
function siteverify(resposta) {
  const f = vi.fn(async () => resposta());
  vi.stubGlobal('fetch', f);
  return f;
}

const ctx = () => ({ waitUntil: (/** @type {Promise<unknown>} */ p) => p });
/** @param {Record<string, unknown>} [extra] */
const envCom = (extra = {}) => withDurableObjects({ FOTOS: fakeKV(), ADMIN_PASSWORD: SENHA, TURNSTILE_SECRET_KEY: 'segredo', ...extra });

beforeEach(() => resetDegraded());
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('login com Turnstile', () => {
  it('token aprovado + senha certa: entra, e o token vai para o siteverify', async () => {
    const f = siteverify(() => Response.json({ success: true }));
    const res = await handleLogin(loginReq(SENHA, 'tok-bom'), /** @type {any} */ (envCom()), /** @type {any} */ (ctx()));
    expect(res.headers.get('Location')).toBe('/dashboard');
    expect(res.headers.get('Set-Cookie')).toMatch(/^__Host-session=/);
    const corpo = /** @type {any} */ (f.mock.calls[0])?.[1]?.body;
    expect(String(corpo)).toContain('response=tok-bom');
  });

  it('token aprovado + senha errada: "senha incorreta", como antes', async () => {
    siteverify(() => Response.json({ success: true }));
    const res = await handleLogin(loginReq('errada', 'tok-bom'), /** @type {any} */ (envCom()), /** @type {any} */ (ctx()));
    expect(res.headers.get('Location')).toBe('/dashboard?error=1');
    expect(res.headers.get('Set-Cookie')).toBeNull();
  });

  it.each([
    ['sem token', undefined, () => Response.json({ success: true })],
    ['token recusado', 'tok-ruim', () => Response.json({ success: false, 'error-codes': ['invalid-input-response'] })],
    ['token repetido', 'tok-velho', () => Response.json({ success: false, 'error-codes': ['timeout-or-duplicate'] })],
  ])('%s: não entra, e a resposta é a MESMA com senha certa ou errada', async (_nome, token, resposta) => {
    siteverify(resposta);
    const env = envCom();
    const certa = await handleLogin(loginReq(SENHA, token), /** @type {any} */ (env), /** @type {any} */ (ctx()));
    const errada = await handleLogin(loginReq('errada', token), /** @type {any} */ (env), /** @type {any} */ (ctx()));
    expect(certa.headers.get('Location')).toBe('/dashboard?error=ts');
    expect(certa.headers.get('Set-Cookie')).toBeNull();
    expect([errada.status, errada.headers.get('Location'), errada.headers.get('Set-Cookie')])
      .toEqual([certa.status, certa.headers.get('Location'), certa.headers.get('Set-Cookie')]);
  });

  it('sem token não grava nada no KV (tentativa de robô não gasta a cota de escrita)', async () => {
    siteverify(() => Response.json({ success: true }));
    // Hash já gravado: sem isto, a 1ª leitura semeia o ADMIN_PASSWORD no KV —
    // uma escrita legítima que não tem nada a ver com a tentativa.
    const FOTOS = fakeKV();
    FOTOS._store.set('admin_password', await hashPassword(SENHA));
    const env = envCom({ FOTOS });
    for (let i = 0; i < 5; i++) await handleLogin(loginReq('errada'), /** @type {any} */ (env), /** @type {any} */ (ctx()));
    expect(FOTOS.escritas).toBe(0);
    expect(env.RATELIMIT._instances.get('login-fail:9.9.9.9'), 'sem token não conta como falha').toBeUndefined();
    // E o contraponto: com token aprovado, a senha errada É contabilizada
    // (noteFailedLogin) — no Durable Object, sem escrita de KV (#193). Sem
    // isto, o teste acima passaria com a contagem simplesmente desligada.
    siteverify(() => Response.json({ success: true }));
    /** @type {Promise<unknown>[]} */
    const pendentes = [];
    await handleLogin(loginReq('errada', 'tok-bom'), /** @type {any} */ (env), /** @type {any} */ ({ waitUntil: (/** @type {Promise<unknown>} */ p) => pendentes.push(p) }));
    await Promise.all(pendentes);
    expect(FOTOS.escritas).toBe(0);
    expect(env.RATELIMIT._instances.get('login-fail:9.9.9.9').ctx.storage._map.get('w').contagem).toBe(1);
  });

  it('a 5ª senha errada na janela dispara o alerta, sem uma escrita de KV por tentativa (#193)', async () => {
    const FOTOS = fakeKV();
    FOTOS._store.set('admin_password', await hashPassword(SENHA));
    const env = envCom({ FOTOS, RESEND_API_KEY: 're_x', ADMIN_EMAIL: 'dono@example.com' });
    /** @type {string[]} */
    const emails = [];
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ url, /** @type {any} */ init) => {
      if (new URL(String(url)).host === 'api.resend.com') { emails.push(String(init.body)); return new Response('{}'); }
      return Response.json({ success: true });
    }));
    const tenta = async () => {
      /** @type {Promise<unknown>[]} */
      const pendentes = [];
      await handleLogin(loginReq('errada', 'tok'), /** @type {any} */ (env), /** @type {any} */ ({ waitUntil: (/** @type {Promise<unknown>} */ p) => pendentes.push(p) }));
      await Promise.all(pendentes);
    };
    // Relógio parado: a janela de 15 min é fixa e alinhada ao relógio (xx:00,
    // xx:15…), e oito PBKDF2 cruzando a virada zeravam a contagem no meio —
    // a mesma falha que a CI pegou no teste da rajada (security.test.js).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.parse('2026-10-11T12:25:00Z'));
    try {
      for (let i = 0; i < 4; i++) await tenta();
      expect(emails, 'abaixo do piso, nenhum alerta').toHaveLength(0);
      expect(FOTOS.escritas, 'contar falha não escreve no KV').toBe(0);
      await tenta();
      expect(emails).toHaveLength(1);
      expect(emails[0]).toContain('5 ou mais');
      // Depois do alerta, o cooldown (uma escrita, uma vez) segura o flood.
      for (let i = 0; i < 3; i++) await tenta();
      expect(emails).toHaveLength(1);
      expect(FOTOS.escritas).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('o PBKDF2 roda mesmo sem token — é o canário de CPU do smoke', async () => {
    siteverify(() => Response.json({ success: true }));
    // Hash já no KV e espião criado DEPOIS: com o KV vazio, o getAdminHash
    // semeia o ADMIN_PASSWORD fazendo um PBKDF2 próprio, e esse chamado
    // aprovaria o teste mesmo com a verificação posta antes do hash (medido:
    // passou assim com o defeito dentro).
    const FOTOS = fakeKV();
    FOTOS._store.set('admin_password', await hashPassword(SENHA));
    const derive = vi.spyOn(crypto.subtle, 'deriveBits');
    const res = await handleLogin(loginReq('smoke-check-errada'), /** @type {any} */ (envCom({ FOTOS })), /** @type {any} */ (ctx()));
    expect(res.headers.get('Location')).toBe('/dashboard?error=ts');
    expect(derive).toHaveBeenCalled();
  });

  it.each([
    ['siteverify fora do ar', () => { throw new TypeError('network'); }, 'Turnstile não respondeu'],
    ['siteverify com 5xx', () => new Response('oops', { status: 503 }), 'Turnstile não respondeu'],
    ['a Cloudflare recusa a nossa chave', () => Response.json({ success: false, 'error-codes': ['invalid-input-secret'] }), 'Turnstile recusou a configuração'],
  ])('%s: o dono entra com a senha, e o healthz registra', async (_nome, resposta, rotulo) => {
    siteverify(resposta);
    const res = await handleLogin(loginReq(SENHA, 'tok-qualquer'), /** @type {any} */ (envCom()), /** @type {any} */ (ctx()));
    expect(res.headers.get('Location')).toBe('/dashboard');
    expect(degradedHealth().map(d => d.label)).toContain(rotulo);
  });

  it('indisponível não vira passe livre: senha errada continua recusada', async () => {
    siteverify(() => { throw new TypeError('network'); });
    const res = await handleLogin(loginReq('errada', 'tok-qualquer'), /** @type {any} */ (envCom()), /** @type {any} */ (ctx()));
    expect(res.headers.get('Location')).toBe('/dashboard?error=1');
  });
});

describe('página de login', () => {
  it('traz o widget com a chave pública, o script com nonce e o botão desabilitado até o token', () => {
    const html = loginHTML({}, 'NONCE');
    expect(html).toContain(`data-sitekey="${TURNSTILE_SITE_KEY}"`);
    expect(html).toContain('<script nonce="NONCE" src="https://challenges.cloudflare.com/turnstile/v0/api.js"');
    expect(html).toMatch(/<button type="submit" class="btn-primary" id="login-btn" disabled>/);
    expect(html).toContain('.btn-primary:disabled{');
  });

  it('?error=ts mostra o aviso da verificação, sem dizer nada sobre a senha', async () => {
    const env = { FOTOS: fakeKV(), ADMIN_PASSWORD: SENHA };
    const res = await worker.fetch(new Request(`${SITE}/dashboard?error=ts`), /** @type {any} */ (env), /** @type {any} */ (ctx()));
    const html = await res.text();
    expect(html).toContain('a verificação anti-robô não passou');
    expect(html).not.toContain('Senha incorreta');
  });
});

// v5.2.8: o token do widget invisível vencia com a página aberta (gerenciador
// de senhas, aba em segundo plano) e o login recusava o dono. O script da
// página roda aqui com um DOM e um turnstile de mentira.
describe('token velho é trocado antes do envio (v5.2.8)', () => {
  /** @param {number} agora */
  function montaPagina(agora) {
    const html = loginHTML({}, 'NONCE');
    const scripts = varreBlocos(html, 'script').filter(b => b[1] === ' nonce="NONCE"').map(b => b[2]);
    const codigo = scripts[scripts.length - 1];
    /** @type {Record<string, Function>} */
    const ouvintes = {};
    const botao = { disabled: true };
    const form = {
      enviado: 0,
      submit() { this.enviado++; },
      addEventListener(/** @type {string} */ ev, /** @type {Function} */ fn) { ouvintes['form:' + ev] = fn; },
    };
    const doc = {
      visibilityState: 'visible',
      getElementById(/** @type {string} */ id) { return id === 'login-btn' ? botao : id === 'login-form' ? form : { style: {} }; },
      querySelector(/** @type {string} */ sel) { return sel === 'form' ? form : null; },
      addEventListener(/** @type {string} */ ev, /** @type {Function} */ fn) { ouvintes['doc:' + ev] = fn; },
    };
    const relogio = { agora };
    const turnstile = { resets: 0, reset() { this.resets++; } };
    const win = {};
    const fn = new Function('document', 'window', 'turnstile', 'Date', 'setTimeout',
      codigo + '\nreturn { onLoginTs, onLoginTsExpirou };');
    const api = fn(doc, win, turnstile, { now: () => relogio.agora }, () => {});
    return { api, ouvintes, botao, form, turnstile, relogio, doc };
  }

  it('token novo: o envio segue sem trocar', () => {
    const p = montaPagina(1_000_000);
    p.api.onLoginTs();
    p.relogio.agora += 60_000;
    const e = { prevented: false, preventDefault() { this.prevented = true; } };
    p.ouvintes['form:submit'](e);
    expect(e.prevented).toBe(false);
    expect(p.turnstile.resets).toBe(0);
  });

  it('token com mais de 4 min: segura o envio, pede outro e envia quando ele chega', () => {
    const p = montaPagina(1_000_000);
    p.api.onLoginTs();
    p.relogio.agora += 250_000;
    const e = { prevented: false, preventDefault() { this.prevented = true; } };
    p.ouvintes['form:submit'](e);
    expect(e.prevented).toBe(true);
    expect(p.turnstile.resets).toBe(1);
    expect(p.botao.disabled).toBe(true);
    p.api.onLoginTs();
    expect(p.form.enviado).toBe(1);
    expect(p.botao.disabled).toBe(false);
  });

  it('token vencido pelo widget: pede outro em vez de só travar o botão', () => {
    const p = montaPagina(1_000_000);
    p.api.onLoginTs();
    p.api.onLoginTsExpirou();
    expect(p.turnstile.resets).toBe(1);
    expect(p.botao.disabled).toBe(true);
  });

  it('a aba volta para a frente com token velho: pede outro', () => {
    const p = montaPagina(1_000_000);
    p.api.onLoginTs();
    p.relogio.agora += 300_000;
    p.ouvintes['doc:visibilitychange']();
    expect(p.turnstile.resets).toBe(1);
  });

  it('o servidor registra o motivo da recusa, sem o token', async () => {
    siteverify(() => Response.json({ success: false, 'error-codes': ['timeout-or-duplicate'] }));
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const res = await handleLogin(loginReq(SENHA, 'tok-secreto-123'), /** @type {any} */ (envCom()), /** @type {any} */ (ctx()));
    expect(res.headers.get('Location')).toBe('/dashboard?error=ts');
    const linhas = aviso.mock.calls.map(c => c.join(' ')).join('\n');
    expect(linhas).toContain('timeout-or-duplicate');
    expect(linhas).not.toContain('tok-secreto-123');
    aviso.mockRestore();
  });
});

// O Cloudflare Access (segundo fator) cobre só o domínio do site, e o
// `workers.dev` do mesmo Worker segue no ar por causa do smoke do deploy.
describe('por um endereço sem segundo fator', () => {
  const HOSTS = ['fotos.lucafchala.workers.dev', 'abc123-fotos.lucafchala.workers.dev'];
  /** @param {string} host @param {Request} req */
  const noHost = (host, req) => new Request(req.url.replace('fotos.lucafchala.com', host), req);
  const comHash = async () => { const FOTOS = fakeKV(); FOTOS._store.set('admin_password', await hashPassword(SENHA)); return FOTOS; };
  const sessoes = (/** @type {ReturnType<typeof fakeKV>} */ kv) => [...kv._store.keys()].filter(k => k.startsWith('admin_session:'));

  it.each(HOSTS)('%s: a senha certa não entra, com a mesma resposta da errada', async host => {
    siteverify(() => Response.json({ success: true }));
    const FOTOS = await comHash();
    const env = /** @type {any} */ (envCom({ FOTOS }));
    const certa = await handleLogin(noHost(host, loginReq(SENHA, 'tok-1')), env, /** @type {any} */ (ctx()));
    const errada = await handleLogin(noHost(host, loginReq('errada', 'tok-2')), env, /** @type {any} */ (ctx()));
    expect(certa.headers.get('Location')).toBe('/dashboard?error=1');
    expect(certa.headers.get('Set-Cookie')).toBeNull();
    expect([errada.status, errada.headers.get('Location'), errada.headers.get('Set-Cookie')])
      .toEqual([certa.status, certa.headers.get('Location'), certa.headers.get('Set-Cookie')]);
    expect(sessoes(FOTOS)).toEqual([]);
  });

  it('o painel não abre ali nem com uma sessão válida: só o aviso com o endereço certo', async () => {
    siteverify(() => Response.json({ success: true }));
    const FOTOS = await comHash();
    const env = /** @type {any} */ (envCom({ FOTOS }));
    const entrou = await handleLogin(loginReq(SENHA, 'tok'), env, /** @type {any} */ (ctx()));
    const cookie = (entrou.headers.get('Set-Cookie') || '').split(';')[0];
    const abre = (/** @type {string} */ host) => worker.fetch(new Request(`https://${host}/dashboard`, { headers: { Cookie: cookie } }), env, /** @type {any} */ ({ waitUntil() {}, passThroughOnException() {} }));
    const fora = await abre(HOSTS[0]);
    const html = await fora.text();
    expect(fora.status).toBe(200); // o smoke do deploy cobra o 200
    expect(html).toContain('href="https://fotos.lucafchala.com/dashboard"');
    expect(html).not.toContain('<form');
    expect((await (await abre('fotos.lucafchala.com')).text()).length).toBeGreaterThan(html.length * 10);
  });

  it('na prévia (outro ambiente) o login segue valendo no workers.dev', async () => {
    siteverify(() => Response.json({ success: true }));
    const FOTOS = await comHash();
    const res = await handleLogin(noHost(HOSTS[1], loginReq(SENHA, 'tok')), /** @type {any} */ (envCom({ FOTOS, AMBIENTE: 'previa' })), /** @type {any} */ (ctx()));
    expect(res.headers.get('Location')).toBe('/dashboard');
    expect(sessoes(FOTOS)).toHaveLength(1);
  });
});
