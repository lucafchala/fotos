// A troca da senha do painel pede a senha ATUAL (v5.2.3, revisão de
// 29/11/2026; OWASP ASVS 5.0, V6.2.3).
//
// Antes, PUT /api/settings/password só conferia a sessão: com um cookie
// roubado (válido por até 24 h), bastava mandar `{ password }` — e a troca
// derruba as outras sessões, então quem ficava fora do painel era o dono.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { handleChangePassword } from '../src/index.js';
import { hashPassword, verifyPassword } from '../src/cripto.js';
import { sessionCookie } from '../src/sessao.js';
import { dashboardHTML } from './helpers/painel-inline.js';
import { withDurableObjects } from './helpers/do.js';

const SITE = 'https://fotos.lucafchala.com';
const TOKEN = 'd'.repeat(64);
const UA = 'ua-de-teste';
const ATUAL = 'senha atual de teste 2026';
const NOVA = 'uma frase nova e longa de teste 2026';
const HASH_ATUAL = await hashPassword(ATUAL);

function kv() {
  const store = new Map([
    ['admin_password', HASH_ATUAL],
    [`admin_session:${TOKEN}`, JSON.stringify({ createdAt: Date.now(), lastSeen: Date.now() })],
  ]);
  return {
    async get(/** @type {string} */ k) { return store.has(k) ? store.get(k) : null; },
    async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); },
    async delete(/** @type {string} */ k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true, cursor: null }; },
    _store: store,
  };
}

/** @param {Record<string, unknown>} corpo */
function pedido(corpo, ip = '9.9.9.9') {
  const cookie = sessionCookie(TOKEN).split(';')[0];
  return new Request(`${SITE}/api/settings/password`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: cookie, 'User-Agent': UA, 'CF-Connecting-IP': ip },
    body: JSON.stringify(corpo),
  });
}

function ctx() {
  /** @type {Promise<unknown>[]} */
  const pendentes = [];
  return { waitUntil: (/** @type {Promise<unknown>} */ p) => { pendentes.push(p); }, pendentes };
}

afterEach(() => { vi.restoreAllMocks(); });

describe('troca de senha: a senha atual é obrigatória', () => {
  it('sem a senha atual: 400 e a senha continua a mesma', async () => {
    const FOTOS = kv();
    const res = await handleChangePassword(pedido({ password: NOVA }), /** @type {any} */ (withDurableObjects({ FOTOS })), /** @type {any} */ (ctx()));
    expect(res.status).toBe(400);
    expect((/** @type {any} */ (await res.json())).error).toMatch(/senha atual/i);
    expect(FOTOS._store.get('admin_password')).toBe(HASH_ATUAL);
  });

  it('com a senha atual errada: 403 (não 401, que o painel lê como sessão vencida), nada muda, e conta como tentativa falha', async () => {
    const FOTOS = kv();
    const c = ctx();
    const res = await handleChangePassword(pedido({ atual: 'errada errada errada 1', password: NOVA }), /** @type {any} */ (withDurableObjects({ FOTOS })), /** @type {any} */ (c));
    expect(res.status).toBe(403);
    expect(FOTOS._store.get('admin_password')).toBe(HASH_ATUAL);
    expect(c.pendentes.length, 'noteFailedLogin agendado (alerta de força bruta)').toBeGreaterThan(0);
  });

  it('com a senha atual certa: 200 e a nova passa a valer', async () => {
    const FOTOS = kv();
    const res = await handleChangePassword(pedido({ atual: ATUAL, password: NOVA }), /** @type {any} */ (withDurableObjects({ FOTOS })), /** @type {any} */ (ctx()));
    expect(res.status).toBe(200);
    const gravada = /** @type {string} */ (FOTOS._store.get('admin_password'));
    expect(await verifyPassword(NOVA, gravada)).toBe(true);
    expect(await verifyPassword(ATUAL, gravada)).toBe(false);
  });

  it('os limites do login valem aqui: a 11ª tentativa em 10 min do mesmo IP dá 429', async () => {
    const env = withDurableObjects({ FOTOS: kv() });
    const vistos = [];
    for (let i = 0; i < 11; i++) {
      const res = await handleChangePassword(pedido({ atual: `errada ${i} errada errada`, password: NOVA }, '7.7.7.7'), /** @type {any} */ (env), /** @type {any} */ (ctx()));
      vistos.push(res.status);
    }
    expect(vistos.slice(0, 10).every(s => s === 403)).toBe(true);
    expect(vistos[10]).toBe(429);
  });
});

describe('o painel pede a senha atual', () => {
  it('campo "Senha atual" com autocomplete current-password, e o pedido manda `atual`', () => {
    const html = dashboardHTML([], [], 'n');
    expect(html).toMatch(/<label for="cur-pass">Senha atual<\/label>\s*<input type="password" id="cur-pass"[^>]*autocomplete="current-password"/);
    expect(html).toContain("{ atual: p0, password: p1 }");
  });
});
