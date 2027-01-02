import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { getEvents } from '../src/projetos.js';
import { sessionRecord } from '../src/sessao.js';
import { resetDegraded } from '../src/degradacao.js';
import { withDurableObjects } from './helpers/do.js';

// `events` truncado no KV: lido como lista vazia, o próximo salvar apagava
// todos os projetos, e o backup saía vazio com 200.
const SITE = 'https://fotos.lucafchala.com';
const TRUNCADO = '[{"id":"1","slug":"festa","title":"Fes';
const ctx = { waitUntil() {}, passThroughOnException() {} };

function ambiente(valor) {
  const m = new Map([['events', valor]]);
  const env = withDurableObjects({
    _m: m,
    FOTOS: {
      async get(k) { return m.get(k) ?? null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
      async getWithMetadata(k) { return { value: m.get(k) ?? null, metadata: null }; },
      async list({ prefix = '' } = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; },
    },
  });
  m.set('admin_session:' + 'a'.repeat(64), sessionRecord(pedido('/', 'GET')));
  return env;
}
function pedido(path, method, body) {
  return new Request(SITE + path, {
    method, headers: { 'User-Agent': 'x', Cookie: '__Host-session=' + 'a'.repeat(64), 'Content-Type': 'application/json', Origin: SITE },
    body: body && JSON.stringify(body),
  });
}

describe('lista de projetos ilegível', () => {
  beforeEach(() => { resetDegraded(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => vi.restoreAllMocks());

  it('criar projeto é recusado com 503 e o valor fica como estava', async () => {
    const env = ambiente(TRUNCADO);
    const r = await worker.fetch(pedido('/api/events', 'POST', { title: 'Nova', slug: 'nova', driveUrl: 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz0' }), env, ctx);
    expect(r.status).toBe(503);
    expect((await r.json()).error).toMatch(/ilegível/);
    expect(env._m.get('events')).toBe(TRUNCADO);
  });

  it.each(['', '{"a":1}', TRUNCADO])('a leitura fresca lança para %j', async valor => {
    await expect(getEvents(ambiente(valor), true)).rejects.toThrow(/ilegível/);
  });

  it('o backup não sai vazio', async () => {
    const r = await worker.fetch(pedido('/api/backup', 'GET'), ambiente(TRUNCADO), ctx);
    expect(r.status).toBe(503);
  });

  it('o healthz acusa', async () => {
    const r = await worker.fetch(pedido('/api/healthz', 'GET'), ambiente(TRUNCADO), ctx);
    const j = await r.json();
    expect(j.ok).toBe(false);
  });

  it('o site público continua de pé', async () => {
    const r = await worker.fetch(new Request(SITE + '/'), ambiente(TRUNCADO), ctx);
    expect(r.status).toBe(200);
  });
});
