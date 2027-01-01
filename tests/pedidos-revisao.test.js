import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker, { sanitizeRestoredEvent } from '../src/index.js';
import { migraLegado, podaResolvidos, chavePedido, CHAVE_LEGADA } from '../src/pedidos.js';
import { dashboardHTML } from './helpers/painel-inline.js';
import { cotaDeEmail, sendResolvedEmail, sendLoginAlert } from '../src/email.js';
import { sessionRecord } from '../src/sessao.js';
import { resetDegraded, degradedHealth } from '../src/degradacao.js';
import { withDurableObjects } from './helpers/do.js';
import { pedidosGravados, relogioAdiantavel } from './helpers/pedidos.js';

const SITE = 'https://fotos.lucafchala.com';
const ctx = { waitUntil() {}, passThroughOnException() {} };
let emails;

function ambiente(extra = {}) {
  const m = new Map([['events', '[]']]);
  const env = withDurableObjects({
    _m: m,
    FOTOS: {
      async get(k) { return Array.isArray(k) ? new Map(k.map(x => [x, m.get(x) ?? null])) : (m.get(k) ?? null); },
      async getWithMetadata(k) { return { value: m.get(k) ?? null, metadata: null }; },
      async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; },
    },
    TURNSTILE_SECRET_KEY: 't', RESEND_API_KEY: 'k', ADMIN_EMAIL: 'dono@example.com', ...extra,
  });
  m.set('admin_session:' + 'a'.repeat(64), sessionRecord(doDono('/', 'GET')));
  return env;
}
function doDono(path, method, body) {
  return new Request(SITE + path, {
    method, headers: { 'User-Agent': 'x', Cookie: '__Host-session=' + 'a'.repeat(64), 'Content-Type': 'application/json', Origin: SITE },
    body: body && JSON.stringify(body),
  });
}
const pede = (env, extra = {}) => worker.fetch(new Request(SITE + '/api/removal-request', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '9.9.9.9' },
  body: JSON.stringify({ eventSlug: 'festa', method: 'number', value: 'IMG_0042', email: 'ana@example.com', phone: '11999999999', consent: true, turnstileToken: 'z', ...extra }),
}), env, ctx);

beforeEach(() => {
  resetDegraded();
  emails = [];
  relogioAdiantavel();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (url, o) => {
    if (new URL(String(url)).host === 'api.resend.com') { emails.push(JSON.parse(o.body)); return Response.json({ id: '1' }); }
    return Response.json({ success: true });
  }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('e-mail que não saiu diz o motivo certo', () => {
  it('teto do dia gasto: no pedido novo e na resolução', async () => {
    const env = ambiente();
    while (await cotaDeEmail(env));
    expect((await pede(env)).status).toBe(200);
    const [p] = pedidosGravados(env._m);
    expect(p.emailStatus).toMatch(/teto/);
    expect(p.confirmEmailStatus).toMatch(/teto/);
    const r = await worker.fetch(doDono(`/api/removal-requests/${p.id}/resolve`, 'PUT'), env, ctx);
    expect((await r.json()).resolvedEmailStatus).toMatch(/teto/);
    expect(emails).toHaveLength(0);
  });

  it('sem a chave, continua dizendo que é a chave', async () => {
    const env = ambiente({ RESEND_API_KEY: undefined });
    await pede(env);
    expect(pedidosGravados(env._m)[0].emailStatus).toMatch(/RESEND_API_KEY/);
  });
});

describe('o que sai por e-mail', () => {
  it('a confirmação não repete texto livre de quem enviou', async () => {
    const env = ambiente();
    await pede(env, { method: 'url', value: 'https://golpe.example/pague', message: 'Sua conta será bloqueada' });
    const paraQuemPediu = emails.find(m => m.to.includes('ana@example.com'));
    expect(paraQuemPediu.html).not.toMatch(/golpe|bloqueada/);
    emails.length = 0;
    await pede(env, { value: 'IMG_0042' });
    expect(emails.find(m => m.to.includes('ana@example.com')).html).toContain('IMG_0042');
  });

  it('pedido da galeria: a foto "saiu da galeria do site"', async () => {
    const env = ambiente();
    await sendResolvedEmail(env, { email: 'ana@example.com', origem: 'galeria', eventTitle: 'Festa' });
    expect(emails[0].html).toContain('saiu da galeria do site');
    expect(emails[0].html).not.toContain('arquivo público');
    // O que não sai na hora é dito, e o que fica também: o arquivo guardado no Drive (28/12/2026).
    expect(emails[0].html).toContain('mais alguns dias para sumir também da busca do Google. O arquivo original continua guardado no Drive, e quem tem o link da pasta ainda pode vê-lo.');
    expect(emails[0].html).not.toMatch(/limpo à mão|apag/);
    await sendResolvedEmail(env, { email: 'ana@example.com', origem: 'form', eventTitle: 'Festa' });
    expect(emails[1].html).not.toContain('Drive');
  });

  it('alerta de login recusado pelo Resend: tenta de novo, e o healthz sabe', async () => {
    const env = ambiente();
    const info = { ip: '203.0.113.1', attempts: 5, windowMins: 15 };
    fetch.mockImplementationOnce(async () => new Response('fora', { status: 503 }));
    expect(await sendLoginAlert(env, info)).toBe(false);
    expect(env._m.has('login-alert:cooldown')).toBe(false);
    expect(JSON.stringify(degradedHealth())).toContain('alerta de login');
    expect(await sendLoginAlert(env, info)).toBe(true);
    expect(await sendLoginAlert(env, info)).toBe(false);
  });
});

describe('retenção e dado antigo', () => {
  it('array antigo ilegível não é apagado', async () => {
    for (const bruto of ['[{"id":"a1","em', '{"a":1}']) {
      const env = ambiente();
      env._m.set(CHAVE_LEGADA, bruto);
      expect(await migraLegado(env)).toEqual({ migrados: 0, apagouLegado: false });
      expect(env._m.get(CHAVE_LEGADA)).toBe(bruto);
    }
  });

  it('resolvido com data ilegível é podado pela de criação', async () => {
    const env = ambiente();
    env._m.set(chavePedido('a1'), JSON.stringify({ id: 'a1', resolved: true, resolvedAt: 'lixo', createdAt: '2020-01-01T00:00:00Z' }));
    expect(await podaResolvidos(env, Date.now())).toBe(1);
  });

  it('restore passa o projeto pelos limites do painel', () => {
    const e = sanitizeRestoredEvent({ id: 'x', slug: 'x', photoAlts: 'abc', albumPai: {}, visible: 'nao', pinned: 'sim', aparelhosPorPessoa: 'zz', acessoGeracao: 'q', photos: Array(40).fill('https://a.b/c.jpg') });
    expect(e).toMatchObject({ photoAlts: [], albumPai: '', visible: true, pinned: false, aparelhosPorPessoa: 2, acessoGeracao: 0 });
    expect(e.photos).toHaveLength(6);
  });
});

it('o painel avisa que os textos das contas são públicos', () => {
  expect(dashboardHTML([], [], 'n', '')).toContain('não escreva o nome de quem doou');
});
