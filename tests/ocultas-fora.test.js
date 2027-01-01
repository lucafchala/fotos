// Ocultar pelo olho da galeria vale só para aquele projeto. A editora do álbum não
// sabe que a mesma foto está no projeto do evento, e quem pediu a ela achava que a
// foto tinha saído (6.25.0, #507). O dono vê essas fotos em Pedidos e decide.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import worker from '../src/index.js';
import { resetDegraded } from '../src/degradacao.js';
import { sessionRecord } from '../src/sessao.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
import { painel } from './helpers/painel-dom.js';

const SITE = 'https://fotos.lucafchala.com', T = 'a'.repeat(64);
const id = (/** @type {string} */ n) => '1' + n.padEnd(32, 'x');
const ALBUM = id('Album'), EVENTO = id('Evento'), SO = id('SoNoAlbum'), TERCEIRO = id('Terceiro');
const f = (/** @type {string} */ i, nome = 'LFC-222.jpg', bytes = 12_875_810) => [i, 5707, 3804, nome, bytes];
const projeto = (/** @type {string} */ i, /** @type {string} */ slug, /** @type {string} */ title, x = {}) => ({ id: i, slug, title, accessType: 'public', visible: true, driveUrl: 'https://drive.google.com/drive/folders/PASTA_000000000' + i, updatedAt: 'a' + i, ...x });

function ambiente(/** @type {Record<string, any>} */ ocultas = { entrenos2026: [ALBUM, SO] }) {
  const eventos = [projeto('1', 'fnusc', 'FNUSC'), projeto('2', 'entrenos2026', 'Entre Nós'), projeto('3', 'melhores', 'Melhores <b>')].map(e => ({ ...e, ...(ocultas[e.slug] ? { fotosOcultas: ocultas[e.slug] } : {}) }));
  const m = new Map([['events', JSON.stringify(eventos)], ['admin_session:' + T, sessionRecord(new Request(SITE, { headers: { 'User-Agent': 'x' } }))]]);
  const db = d1Sqlite();
  const guarda = (/** @type {string} */ chave, /** @type {string} */ slug, /** @type {any} */ dados) => db.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').run(chave, slug, 'x', 'h', 'e', JSON.stringify(dados));
  guarda('p1', 'fnusc', { v: 3, secoes: [{ nome: '', fotos: [f(EVENTO)] }] });
  guarda('c:raiz', 'entrenos2026', { v: 1, caps: [{ id: 'capA', nome: 'Fórum', slug: 'forum' }] });
  guarda('capA', 'entrenos2026', { v: 3, secoes: [{ nome: '', fotos: [f(ALBUM), f(SO, 'LFC-9.jpg', 7)] }] });
  const env = withDurableObjects({
    CONSENT_DB: db,
    FOTOS: {
      async get(/** @type {any} */ k) { return Array.isArray(k) ? new Map(k.map(x => [x, m.get(x) ?? null])) : (m.get(k) ?? null); },
      async put(/** @type {string} */ k, /** @type {string} */ v) { m.set(k, v); }, async delete(/** @type {string} */ k) { m.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true, cursor: null }; },
    },
  });
  return { env, m, guarda, ocultasDe: (/** @type {string} */ slug) => JSON.parse(String(m.get('events'))).find((/** @type {any} */ e) => e.slug === slug).fotosOcultas };
}
const pede = async (/** @type {any} */ a, /** @type {any} */ corpo = undefined, cookie = '__Host-session=' + T) => {
  const r = await worker.fetch(new Request(SITE + '/api/galeria/ocultas-fora', { method: corpo ? 'POST' : 'GET', headers: { Cookie: cookie, 'User-Agent': 'x', Origin: SITE, 'Content-Type': 'application/json' }, body: corpo && JSON.stringify(corpo) }), a.env, /** @type {any} */ ({ waitUntil() {} }));
  return { status: r.status, json: /** @type {any} */ (await r.json()) };
};

beforeEach(() => { resetDegraded(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe('fotos ocultas num projeto que aparecem em outro', () => {
  it('oculta no álbum e no ar no projeto do evento: aparece, com os dois nomes; ocultada também lá, some', async () => {
    const a = ambiente();
    expect((await pede(a)).json).toEqual([{ slug: 'entrenos2026', id: ALBUM, oculta: 'Entre Nós · Fórum', aparece: ['FNUSC'] }]);
    const r = await pede(a, { slug: 'entrenos2026', foto: ALBUM, ocultar: true });
    expect(r).toMatchObject({ status: 200, json: { tambem: ['FNUSC'], revs: { 1: ['a1', expect.any(String)] } } });
    expect(a.ocultasDe('fnusc')).toEqual([EVENTO]);
    expect(a.ocultasDe('entrenos2026')).toEqual([ALBUM, SO]);
    expect((await pede(a)).json).toEqual([]);
  });

  it('"Deixar assim" não mexe em nada e não pergunta de novo por aquela foto', async () => {
    const a = ambiente();
    expect((await pede(a, { slug: 'entrenos2026', foto: ALBUM, ocultar: false })).status).toBe(200);
    expect(a.ocultasDe('fnusc')).toBeUndefined();
    expect((await pede(a)).json).toEqual([]);
    // Outra foto continua aparecendo.
    a.guarda('p3', 'melhores', { v: 3, secoes: [{ nome: '', fotos: [f(TERCEIRO, 'LFC-9.jpg', 7)] }] });
    expect((await pede(a)).json.map((/** @type {any} */ o) => o.id)).toEqual([SO]);
  });

  it('a de um pedido de remoção fica de fora: já tem o "Ainda no ar"', async () => {
    const a = ambiente();
    const pedido = { id: 'c'.repeat(16), origem: 'galeria', method: 'galeria', eventId: '2', eventSlug: 'entrenos2026', fotoId: ALBUM, resolved: true, desfecho: 'removida', createdAt: new Date().toISOString() };
    a.m.set('removal_request:' + pedido.id, JSON.stringify(pedido));
    expect((await pede(a)).json).toEqual([]);
    // Decidida para ficar, não é remoção: volta a valer.
    a.m.set('removal_request:' + pedido.id, JSON.stringify({ ...pedido, desfecho: 'mantida_na_galeria' }));
    expect((await pede(a)).json).toHaveLength(1);
  });

  it('oculta em dois lugares e no ar num terceiro: uma linha só', async () => {
    const a = ambiente({ entrenos2026: [ALBUM], fnusc: [EVENTO] });
    a.guarda('p3', 'melhores', { v: 3, secoes: [{ nome: '', fotos: [f(TERCEIRO)] }] });
    expect((await pede(a)).json).toEqual([{ slug: 'fnusc', id: EVENTO, oculta: 'FNUSC', aparece: ['Melhores <b>'] }]);
    await pede(a, { slug: 'fnusc', foto: EVENTO, ocultar: true });
    expect(a.ocultasDe('melhores')).toEqual([TERCEIRO]);
  });

  it('só o dono; só foto que já está oculta; e com o banco fora diz que não sabe', async () => {
    const a = ambiente();
    expect((await pede(a, undefined, '')).status).toBe(401);
    expect((await pede(a, { slug: 'entrenos2026', foto: ALBUM, ocultar: true }, '')).status).toBe(401);
    expect((await pede(a, { slug: 'fnusc', foto: EVENTO, ocultar: true })).status).toBe(404);
    for (const ruim of [{ slug: 'entrenos2026', foto: 'x', ocultar: true }, { slug: 'entrenos2026', foto: ALBUM, ocultar: 'sim' }]) expect((await pede(a, ruim)).status).toBe(400);
    expect(a.ocultasDe('fnusc')).toBeUndefined();
    a.env.CONSENT_DB.prepare = () => { throw new Error('D1 fora'); };
    expect((await pede(a)).status).toBe(503);
  });
});

describe('em Pedidos', () => {
  const abre = async (/** @type {any} */ resposta) => {
    const p = painel([projeto('1', 'fnusc', 'FNUSC')], (_, url) => (url === '/api/galeria/ocultas-fora' ? resposta : [200, []]), ['loadOcultasFora', 'ocultaTambem']);
    await p.g.loadOcultasFora();
    return p;
  };

  it('nada oculto só num lugar, ou busca que falhou: o bloco não existe', async () => {
    for (const r of [[200, []], [503, { error: 'x' }]]) expect((await abre(r)).el('ocultas-fora').innerHTML).toBe('');
  });

  it('diz onde está oculta e onde aparece, e manda a decisão', async () => {
    const p = await abre([200, [{ slug: 'entrenos2026', id: ALBUM, oculta: 'Entre Nós · Fórum', aparece: ['FNUSC', 'Melhores <b>'] }]]);
    const html = p.el('ocultas-fora').innerHTML;
    expect(html).toContain('1 foto oculta num projeto aparece em outro');
    expect(html).toContain('<strong>Aparece em:</strong> FNUSC, Melhores &lt;b&gt;');
    await p.g.ocultaTambem({ dataset: { slug: 'entrenos2026', foto: ALBUM, ocultar: '0' }, disabled: false });
    expect(p.pedidos.find(x => x.metodo === 'POST')).toMatchObject({ url: '/api/galeria/ocultas-fora', corpo: { slug: 'entrenos2026', foto: ALBUM, ocultar: false } });
  });
});
