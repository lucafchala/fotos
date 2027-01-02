// A lista de projetos mora numa chave só do KV, que não guarda versões. Uma cópia
// por dia, feita pelo cron e com validade, é a volta de um estrago (6.24.0, #505).
// O que falha calado aqui: a cópia que não sai, a cópia do estrago por cima da boa, e
// dado de terceiro guardado além do prazo.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import worker from '../src/index.js';
import { guardaCopiaDoDia } from '../src/copia-diaria.js';
import { COPIA_DIAS } from '../src/config.js';
import { resetDegraded, degradedHealth } from '../src/degradacao.js';
import { sessionRecord } from '../src/sessao.js';
import { withDurableObjects } from './helpers/do.js';
import { painel } from './helpers/painel-dom.js';

const SITE = 'https://fotos.lucafchala.com', T = 'a'.repeat(64);
const projeto = (/** @type {number} */ i, x = {}) => ({ id: String(i), slug: 'p' + i, title: 'Projeto ' + i, accessType: 'public', visible: true, driveUrl: 'https://drive.google.com/drive/folders/PASTA_000000000' + i, updatedAt: '2026-12-01T00:00:00.000Z', ...x });
const CONTAS = { rev: 3, publicado: true, lancamentos: [{ id: 'd1', tipo: 'doacao', descricao: '', categoria: '', centavos: 12345, data: '2026-12-20' }] };

function ambiente(/** @type {any} */ extra = {}) {
  /** @type {Map<string, { v: string, o: any }>} */
  const m = new Map(Object.entries({
    events: JSON.stringify([projeto(1), projeto(2)]), categories: '["Formatura"]', contas: JSON.stringify(CONTAS),
    ['admin_session:' + T]: sessionRecord(new Request(SITE, { headers: { 'User-Agent': 'x' } })),
    ['removal_request:' + 'c'.repeat(16)]: JSON.stringify({ id: 'c'.repeat(16), eventSlug: 'p1', method: 'number', value: '1', email: 'pessoa@example.com', resolved: false, createdAt: new Date().toISOString() }),
    ...extra,
  }).map(([k, v]) => [k, { v: /** @type {string} */ (v), o: null }]));
  const env = withDurableObjects({
    FOTOS: {
      async get(/** @type {any} */ k) { return Array.isArray(k) ? new Map(k.map(x => [x, m.get(x)?.v ?? null])) : (m.get(k)?.v ?? null); },
      async getWithMetadata(/** @type {string} */ k) { return { value: m.get(k)?.v ?? null, metadata: m.get(k)?.o?.metadata ?? null }; },
      async put(/** @type {string} */ k, /** @type {string} */ v, /** @type {any} */ o) { m.set(k, { v, o }); }, async delete(/** @type {string} */ k) { m.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name, metadata: m.get(name)?.o?.metadata })), list_complete: true, cursor: null }; },
    },
  });
  return { env, m, copia: (/** @type {string} */ dia) => m.get('copia:' + dia), eventos: () => JSON.parse(String(m.get('events')?.v)) };
}
/** @type {Promise<any>[]} */
let pend;
const ctx = /** @type {any} */ ({ waitUntil: (/** @type {Promise<any>} */ p) => pend.push(p) });
const pede = async (/** @type {any} */ a, /** @type {string} */ caminho, /** @type {any} */ corpo = undefined, cookie = '__Host-session=' + T) => {
  const r = await worker.fetch(new Request(SITE + caminho, { method: corpo ? 'POST' : 'GET', headers: { Cookie: cookie, 'User-Agent': 'x', Origin: SITE, 'Content-Type': 'application/json' }, body: corpo && JSON.stringify(corpo) }), a.env, ctx);
  return { status: r.status, headers: r.headers, json: /** @type {any} */ (await r.json()) };
};
const cron = async (/** @type {any} */ a, /** @type {string} */ quando) => {
  vi.setSystemTime(new Date(quando));
  await worker.scheduled(/** @type {any} */ ({ scheduledTime: Date.parse(quando) }), a.env, ctx);
  await Promise.allSettled(pend);
};

beforeEach(() => { resetDegraded(); pend = []; vi.useFakeTimers({ toFake: ['Date'] }); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 599 }))); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('a cópia do dia', () => {
  it('sai uma vez por dia, com o dia de São Paulo, e some sozinha no prazo', async () => {
    const a = ambiente();
    await cron(a, '2026-12-26T12:00:02Z');
    await cron(a, '2026-12-26T03:05:02Z');
    expect([...a.m.keys()].filter(k => k.startsWith('copia:'))).toEqual([]);
    await cron(a, '2026-12-26T03:00:02Z');
    expect([...a.m.keys()].filter(k => k.startsWith('copia:'))).toEqual(['copia:2026-12-26']);
    expect(a.copia('2026-12-26')?.o).toEqual({ expirationTtl: COPIA_DIAS * 86400, metadata: { projetos: 2 } });
  });

  it('leva projetos, categorias e contas; dado de quem pediu remoção ou aceitou, não', async () => {
    const a = ambiente();
    await guardaCopiaDoDia(a.env, new Date('2026-12-26T03:00:02Z'));
    const c = JSON.parse(String(a.copia('2026-12-26')?.v));
    expect(Object.keys(c).sort()).toEqual(['automatica', 'backupAt', 'categories', 'contas', 'eventCount', 'events', 'version']);
    expect(c.events.map((/** @type {any} */ e) => e.slug)).toEqual(['p1', 'p2']);
    expect(c.contas.lancamentos).toHaveLength(1);
    expect(a.copia('2026-12-26')?.v).not.toContain('pessoa@example.com');
  });

  it('lista vazia não vira cópia: a de ontem continua sendo a boa', async () => {
    const a = ambiente({ events: '[]' });
    expect(await guardaCopiaDoDia(a.env, new Date('2026-12-26T03:00:02Z'))).toBe('');
    expect(a.copia('2026-12-26')).toBeUndefined();
  });

  it('sem conseguir ler as contas, a cópia sai sem elas e a saúde do site acusa', async () => {
    const a = ambiente();
    for (const ler of /** @type {const} */ (['get', 'getWithMetadata'])) {
      const antes = a.env.FOTOS[ler];
      a.env.FOTOS[ler] = async (/** @type {any} */ k) => { if (String(k) === 'contas') throw new Error('KV fora'); return antes(k); };
    }
    expect(await guardaCopiaDoDia(a.env, new Date('2026-12-26T03:00:02Z'))).toBe('2026-12-26');
    expect(JSON.parse(String(a.copia('2026-12-26')?.v)).contas).toBeUndefined();
    expect(JSON.stringify(degradedHealth())).toContain('cópia automática sem a prestação de contas');
  });

  it('o KV recusou: o dono é avisado, e as outras tarefas do dia seguem', async () => {
    const a = ambiente();
    a.env.RESEND_API_KEY = 're_x';
    a.env.ADMIN_EMAIL = 'dono@example.com';
    const put = a.env.FOTOS.put;
    a.env.FOTOS.put = async (/** @type {string} */ k, /** @type {any} */ v, /** @type {any} */ o) => { if (k.startsWith('copia:')) throw new Error('KV PUT failed'); return put(k, v, o); };
    await cron(a, '2026-12-26T03:00:02Z');
    const corpos = /** @type {any} */ (fetch).mock.calls.filter((/** @type {any[]} */ c) => c[0] === 'https://api.resend.com/emails').map((/** @type {any[]} */ c) => c[1].body);
    expect(corpos.join()).toContain('cron:guardaCopiaDoDia');
    expect(a.m.has('cron:last')).toBe(true);
  });
});

describe('ver, baixar e restaurar', () => {
  it('só o dono', async () => {
    const a = ambiente({ 'copia:2026-12-26': '{}' });
    for (const c of ['/api/backup/copias', '/api/backup/copias/2026-12-26']) expect((await pede(a, c, undefined, '')).status, c).toBe(401);
  });

  it('a lista vem do dia mais novo para o mais velho; o arquivo, sem cache', async () => {
    const a = ambiente();
    for (const d of ['24', '26', '25']) await guardaCopiaDoDia(a.env, new Date(`2026-12-${d}T03:00:02Z`));
    a.m.set('copia:lixo', { v: '{}', o: null });
    expect((await pede(a, '/api/backup/copias')).json).toEqual(['26', '25', '24'].map(d => ({ dia: '2026-12-' + d, projetos: 2 })));
    const r = await pede(a, '/api/backup/copias/2026-12-25');
    expect(r.json.eventCount).toBe(2);
    expect(r.headers.get('Cache-Control')).toContain('no-store');
    expect(r.headers.get('Content-Disposition')).toBe('attachment; filename="fotos-copia-2026-12-25.json"');
    for (const ruim of ['2026-12-01', 'lixo']) expect((await pede(a, '/api/backup/copias/' + ruim)).status, ruim).toBe(404);
  });

  it('o projeto excluído por engano volta, inteiro, pelo caminho de sempre; o editado depois fica como está', async () => {
    const a = ambiente({ events: JSON.stringify([projeto(1, { fotosOcultas: ['1' + 'x'.repeat(32)] }), projeto(2)]) });
    await guardaCopiaDoDia(a.env, new Date('2026-12-26T03:00:02Z'));
    a.m.set('events', { v: JSON.stringify([projeto(2, { title: 'Editado', updatedAt: '2026-12-26T10:00:00.000Z' })]), o: null });
    const { json: copia } = await pede(a, '/api/backup/copias/2026-12-26');
    expect((await pede(a, '/api/backup/restore', copia)).json).toMatchObject({ ok: true, added: 1, updated: 0 });
    const volta = a.eventos();
    expect(volta.find((/** @type {any} */ e) => e.id === '1').fotosOcultas).toEqual(['1' + 'x'.repeat(32)]);
    expect(volta.find((/** @type {any} */ e) => e.id === '2').title).toBe('Editado');
  });
});

describe('restaurar uma cópia de antes de uma remoção (6.26.1)', () => {
  const FOTO = '1' + 'f'.repeat(32), pedido = (x = {}) => JSON.stringify({ id: 'e'.repeat(16), origem: 'galeria', method: 'galeria', eventId: '1', eventSlug: 'p1', fotoId: FOTO, resolved: true, desfecho: 'removida', createdAt: '2026-12-26T12:00:00Z', ...x });
  const restaura = async (/** @type {string} */ registro) => {
    const a = ambiente();
    await guardaCopiaDoDia(a.env, new Date('2026-12-26T03:00:02Z'));
    // Depois da cópia: a foto saiu a pedido, e o projeto foi excluído por engano.
    a.m.set('removal_request:' + 'e'.repeat(16), { v: registro, o: null });
    a.m.set('events', { v: JSON.stringify([projeto(2)]), o: null });
    const { json: copia } = await pede(a, '/api/backup/copias/2026-12-26');
    const r = await pede(a, '/api/backup/restore', copia);
    return { json: r.json, volta: a.eventos().find((/** @type {any} */ e) => e.id === '1') };
  };

  it('a foto que saiu a pedido volta oculta', async () => {
    const { json, volta } = await restaura(pedido());
    expect(json).toMatchObject({ added: 1, removidas: 1 });
    expect(volta.fotosOcultas).toEqual([FOTO]);
  });

  it('pedido em aberto, ou de quem voltou atrás, não oculta nada', async () => {
    for (const x of [{ resolved: false, desfecho: undefined }, { desfecho: 'mantida_na_galeria' }]) {
      const { json, volta } = await restaura(pedido(x));
      expect(json.removidas).toBeUndefined();
      expect(volta.fotosOcultas || []).toEqual([]);
    }
  });
});

describe('em Ajustes', () => {
  const abre = async (/** @type {any} */ api) => {
    const p = painel([projeto(1)], api, ['loadCopias', 'pegaCopia', 'restauraCopia']);
    await p.g.loadCopias();
    return p;
  };

  it('mostra os dias; sem nenhuma, diz quando sai a primeira e desliga os botões', async () => {
    const cheio = await abre(() => [200, [{ dia: '2026-12-26', projetos: 38 }, { dia: '2026-12-25', projetos: 1 }]]);
    expect(cheio.el('copia-dia').innerHTML).toBe('<option value="2026-12-26">26/12/2026 · 38 projetos</option><option value="2026-12-25">25/12/2026 · 1 projeto</option>');
    expect(cheio.el('copia-restaura').disabled).toBe(false);
    const vazio = await abre(() => [200, []]);
    expect(vazio.el('copia-nota').textContent).toContain('próxima meia-noite');
    expect(vazio.el('copia-restaura').disabled).toBe(true);
    const caiu = await abre(() => [503, { error: 'KV fora.' }]);
    expect(caiu.el('copia-nota').textContent).toContain('KV fora.');
    expect(caiu.el('copia-baixa').disabled).toBe(true);
  });

  it('ao restaurar, diz quantas fotos removidas a pedido continuam ocultas (#516)', async () => {
    const aviso = async (/** @type {number | undefined} */ removidas) => {
      const p = painel([projeto(1)], (_m, url) => [200, url.endsWith('/restore') ? { ok: true, added: 1, updated: 0, skipped: 0, total: 2, removidas } : { events: [projeto(2)] }], ['restauraCopia', 'toast', 'confirmDialog']);
      /** @type {string[]} */
      const avisos = [];
      p.g.toast = (/** @type {string} */ m) => avisos.push(m);
      p.g.confirmDialog = async () => true;
      p.el('copia-dia').value = '2026-12-26';
      await p.g.restauraCopia();
      return avisos;
    };
    expect(await aviso(undefined)).toEqual(['Restaurado: 1 adicionados, 0 atualizados.']);
    expect(await aviso(1)).toEqual(['Restaurado: 1 adicionados, 0 atualizados. 1 foto removida a pedido continua oculta.']);
    expect(await aviso(3)).toEqual(['Restaurado: 1 adicionados, 0 atualizados. 3 fotos removidas a pedido continuam ocultas.']);
  });
});
