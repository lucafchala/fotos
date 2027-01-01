import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker, { mergeRestore } from '../src/index.js';
import { sessionRecord } from '../src/sessao.js';
import { resetDegraded } from '../src/degradacao.js';
import { withDurableObjects } from './helpers/do.js';
import { dashboardHTML } from './helpers/painel-inline.js';

const SITE = 'https://fotos.lucafchala.com';
const ctx = { waitUntil() {}, passThroughOnException() {} };

function ambiente(extra = {}) {
  const m = new Map([['events', '[]']]);
  const meta = new Map();
  const env = withDurableObjects({
    _m: m,
    _meta: meta,
    FOTOS: {
      async get(k) {
        if (k === extra.quebrada) throw new Error('KV fora');
        return Array.isArray(k) ? new Map(k.map(x => [x, m.get(x) ?? null])) : (m.get(k) ?? null);
      },
      async getWithMetadata(k) { return { value: await this.get(k), metadata: meta.get(k) ?? null }; },
      async put(k, v, o) { m.set(k, v); if (o?.metadata) meta.set(k, o.metadata); }, async delete(k) { m.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name, metadata: meta.get(name) })), list_complete: true }; },
    },
  });
  m.set('admin_session:' + 'a'.repeat(64), sessionRecord(req('/', 'GET')));
  return env;
}
function req(path, method, body) {
  return new Request(SITE + path, {
    method, headers: { 'User-Agent': 'x', Cookie: '__Host-session=' + 'a'.repeat(64), 'Content-Type': 'application/json', Origin: SITE },
    body: body && JSON.stringify(body),
  });
}
const chama = async (env, path, method = 'GET', body) => worker.fetch(req(path, method, body), env, ctx);
const json = async (...a) => (await chama(...a)).json();
const doacao = { tipo: 'doacao', data: '2026-01-10', valor: '1000,00' };

beforeEach(() => { resetDegraded(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe('restaurar um backup', () => {
  it('não traz de volta um lançamento apagado depois dele', async () => {
    const env = ambiente();
    const c1 = await json(env, '/api/contas', 'POST', { acao: 'salvar', rev: 0, lancamento: doacao });
    const backup = await json(env, '/api/backup');
    await json(env, '/api/contas', 'POST', { acao: 'apagar', rev: c1.rev, id: c1.lancamentos[0].id });
    const r = await json(env, '/api/backup/restore', 'POST', backup);
    expect(r.contasAdded).toBe(0);
    expect((await json(env, '/api/contas')).lancamentos).toEqual([]);
  });

  it('em banco vazio, traz também o registro de mudanças', async () => {
    const de = ambiente();
    await json(de, '/api/contas', 'POST', { acao: 'salvar', rev: 0, lancamento: doacao });
    const backup = await json(de, '/api/backup');
    const para = ambiente();
    expect((await json(para, '/api/backup/restore', 'POST', backup)).contasAdded).toBe(1);
    expect((await json(para, '/api/contas')).historico.map(h => h.texto)).toEqual(expect.arrayContaining([expect.stringMatching(/^Lançou/)]));
  });

  it('acima de 500 pedidos, diz quantos ficaram de fora', async () => {
    const removalRequests = Array.from({ length: 600 }, (_, i) => ({ id: i.toString(16).padStart(16, '0'), eventSlug: 'festa', createdAt: '2026-01-01T00:00:00Z' }));
    const r = await json(ambiente(), '/api/backup/restore', 'POST', { events: [], removalRequests });
    expect(r).toMatchObject({ removalRequestsAdded: 500, removalRequestsLeft: 100 });
  });

  it('não cria dois projetos no mesmo endereço', () => {
    const r = mergeRestore([{ id: 'novo', slug: 'festa', title: 'Nova' }], [{ id: 'velho', slug: 'festa', title: 'Velha' }]);
    expect(r).toMatchObject({ added: 0, skipped: 1, slugsRepetidos: ['festa'] });
    expect(r.events).toHaveLength(1);
  });
});

describe('o backup avisa quando sai sem as contas', () => {
  it('cabeçalho "ausente" com a leitura falhando, "completo" sem contas lançadas', async () => {
    expect((await chama(ambiente({ quebrada: 'contas' }), '/api/backup')).headers.get('X-Backup-Contas')).toBe('ausente');
    expect((await chama(ambiente(), '/api/backup')).headers.get('X-Backup-Contas')).toBe('completo');
  });

  it('o painel transforma o cabeçalho em aviso, e mostra o que o restore contou', () => {
    const h = dashboardHTML([], [], 'n', '');
    const fonte = /function avisoDoBackup\(consentimento, contas, saidas\) \{[\s\S]*?\n {4}\}/.exec(h)[0];
    const aviso = new Function(`${fonte}; return avisoDoBackup;`)();
    expect(aviso('completo', 'ausente')).toMatchObject({ tipo: 'err', texto: expect.stringMatching(/prestação de contas/) });
    expect(aviso('completo', 'completo').tipo).toBe('ok');
    expect(h).toContain('res.contasAdded');
    expect(h).toContain('res.removalRequestsLeft');
  });
});

describe('quem saiu da busca pelo rosto', () => {
  const ID = '0f0f0f0f-1111-2222-3333-444444444444';

  it('vai no backup e volta, sem apagar nem trocar marca existente', async () => {
    const de = ambiente();
    await de.FOTOS.put(`rosto-saiu:festa:${ID}`, '1', { metadata: { t: 111, n: 3 } });
    await de.FOTOS.put('rosto-sair:festa', '1');
    await de.FOTOS.put('rosto-sair:outra', 'novo');
    const backup = await json(de, '/api/backup');
    const para = ambiente();
    await para.FOTOS.put('rosto-sair:outra', 'ja-estava');
    await para.FOTOS.put('rosto-sair:so-aqui', '1');
    const r = await json(para, '/api/backup/restore', 'POST', backup);
    expect(r.saidasAdded).toBe(2);
    expect(para._meta.get(`rosto-saiu:festa:${ID}`)).toEqual({ t: 111, n: 3 });
    expect(para._m.get('rosto-sair:festa')).toBe('1');
    expect(para._m.get('rosto-sair:outra')).toBe('ja-estava');
    expect(para._m.get('rosto-sair:so-aqui')).toBe('1');
  });

  it('o restore não grava outra chave pela seção', async () => {
    const env = ambiente();
    await json(env, '/api/backup/restore', 'POST', { events: [], saidas: [{ chave: 'events', valor: 'x' }, { chave: 'admin_hash', valor: 'x' }] });
    expect(env._m.get('admin_hash')).toBeUndefined();
    expect(env._m.get('events')).toBe('[]');
  });

  it('o painel lista o que entra e o que não entra', () => {
    const h = dashboardHTML([], [], 'n', '');
    expect(h).not.toContain('cópia completa');
    expect(h).toContain('Não entram:');
  });
});
