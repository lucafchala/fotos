// O pedido de remoção que chega sem a foto (6.34.0, #535): o de WhatsApp, e-mail ou
// pessoalmente, que o dono registra, e o do formulário só com o número. O que falha
// calado aqui: o prazo contado do dia errado, um e-mail que a pessoa não esperava, e o
// pedido que continua valendo só num projeto.
// Contatos FICTÍCIOS.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import worker from '../src/index.js';
import { PEDIDO_DE_FORA_DIAS } from '../src/pedido-de-fora.js';
import { lembraPedidosParados } from '../src/rota-pedidos.js';
import { sanitizeRestoredRequest } from '../src/backup.js';
import { resetDegraded } from '../src/degradacao.js';
import { sessionRecord } from '../src/sessao.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
import { pedidosGravados } from './helpers/pedidos.js';

const SITE = 'https://fotos.lucafchala.com', T = 'a'.repeat(64);
const FOTO = '1AbCdEfGh_-2xyzXYZ0123456789abcd', COPIA = '1ZzYyXxWwV_copia_no_album_0123456';
const LINK = `${SITE}/galeria/fnusc?foto=${FOTO.slice(0, 10)}`;
const eventos = () => [
  { id: '1', slug: 'fnusc', title: 'FNUSC', accessType: 'public', visible: true, driveUrl: 'https://drive.google.com/drive/folders/PASTA_FNUSC_01' },
  { id: '2', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', visible: true, galeriaCapitulos: true, driveUrl: 'https://drive.google.com/drive/folders/PASTA_ALBUM_01' },
];
const f = (/** @type {string} */ id) => [id, 5707, 3804, 'LFC-222.jpg', 12_875_810];

/** @type {any} */
let env;
/** @type {any[]} */
let emails;
/** @type {Promise<any>[]} */
let pend;
const ctx = /** @type {any} */ ({ waitUntil: (/** @type {Promise<any>} */ p) => pend.push(p) });

beforeEach(() => {
  resetDegraded(); emails = []; pend = [];
  vi.useFakeTimers({ now: new Date('2026-12-26T18:40:00Z'), toFake: ['Date'] });
  const store = new Map([['events', JSON.stringify(eventos())], ['admin_session:' + T, sessionRecord(new Request(SITE, { headers: { 'User-Agent': 'x' } }))]]);
  const db = d1Sqlite();
  const guarda = (/** @type {string} */ chave, /** @type {string} */ slug, /** @type {any} */ dados) => db.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').run(chave, slug, 'x', 'h', 'e', JSON.stringify(dados));
  guarda('p1', 'fnusc', { v: 3, secoes: [{ nome: '', fotos: [f(FOTO)] }] });
  guarda('c:raiz', 'entrenos2026', { v: 1, caps: [{ id: 'capA', nome: 'Fórum FNUSC', slug: 'forum-fnusc' }] });
  guarda('capA', 'entrenos2026', { v: 3, secoes: [{ nome: 'Dia 1', fotos: [f(COPIA)] }] });
  env = withDurableObjects({
    RESEND_API_KEY: 're_x', ADMIN_EMAIL: 'dono@example.com', CONSENT_DB: db,
    FOTOS: {
      _store: store,
      async get(/** @type {any} */ k) { return Array.isArray(k) ? new Map(k.map(x => [x, store.get(x) ?? null])) : (store.get(k) ?? null); },
      async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); }, async delete(/** @type {string} */ k) { store.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true, cursor: null }; },
    },
  });
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ url, /** @type {any} */ o) => {
    if (url === 'https://api.resend.com/emails') { emails.push(JSON.parse(o.body)); return Response.json({ id: 'm' }); }
    return new Response('fora do teste', { status: 599 });
  }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** @param {string} metodo @param {string} caminho @param {any} corpo @param {Record<string, string>} [cab] */
const chama = async (metodo, caminho, corpo, cab = {}) => {
  const r = await worker.fetch(new Request(SITE + caminho, { method: metodo, headers: { Cookie: '__Host-session=' + T, 'User-Agent': 'x', Origin: SITE, 'Content-Type': 'application/json', ...cab }, body: JSON.stringify(corpo) }), env, ctx);
  await Promise.allSettled(pend.splice(0));
  return { status: r.status, json: /** @type {any} */ (await r.json()) };
};
const registra = (/** @type {any} */ extra = {}, cab = {}) => chama('POST', '/api/removal-requests', { link: LINK, motivo: 'eu', recebidoEm: '2026-12-26', ...extra }, cab);
const guardados = () => pedidosGravados(env.FOTOS._store);
const ocultas = () => JSON.parse(String(env.FOTOS._store.get('events'))).map((/** @type {any} */ e) => e.fotosOcultas || []);

describe('registrar o pedido que chegou por fora', () => {
  it('vira um pedido como os da galeria, com a foto, e nenhum e-mail sai', async () => {
    const { status, json } = await registra({ motivo: 'menor', email: ' Mae@Example.com ', telefone: '11 90000-0000', mensagem: 'Pediu no WhatsApp.' });
    expect(status).toBe(200);
    expect(guardados()).toEqual([json]);
    expect(json).toMatchObject({
      method: 'fora', origem: 'galeria', eventId: '1', eventSlug: 'fnusc', eventTitle: 'FNUSC', fotoId: FOTO, fotoNome: 'LFC-222.jpg', fotoMedidas: [5707, 3804, 12_875_810], ocultada: false,
      motivo: 'menor', prioridade: true, email: 'mae@example.com', phone: '11 90000-0000', message: 'Pediu no WhatsApp.', resolved: false, createdAt: '2026-12-26T18:40:00.000Z',
    });
    expect(json.id).toMatch(/^[a-f0-9]+$/);
    expect(emails).toEqual([]);
  });

  it('"Remover" vale em todos os projetos; sem e-mail no pedido, nenhum sai', async () => {
    const { json } = await registra();
    const r = await chama('PUT', `/api/removal-requests/${json.id}/resolve`, { desfecho: 'removida' });
    expect(r.json).toMatchObject({ desfecho: 'removida', tambem: ['Entre Nós'], resolvedEmailStatus: null });
    expect(ocultas()).toEqual([[FOTO], [COPIA]]);
    expect(emails).toEqual([]);
  });

  it('com o e-mail, a resposta sai para a pessoa quando o dono decide', async () => {
    const { json } = await registra({ email: 'ana@example.com' });
    await chama('PUT', `/api/removal-requests/${json.id}/resolve`, { desfecho: 'removida' });
    expect(emails.map(e => e.to)).toEqual([['ana@example.com']]);
  });

  it('o prazo conta do dia em que chegou, e o lembrete o inclui', async () => {
    const { json } = await registra({ recebidoEm: '2026-12-16' });
    expect(json.createdAt).toBe('2026-12-16T15:00:00.000Z');
    expect(await lembraPedidosParados(env, new Date('2026-12-26T12:00:00Z'))).toBe(true);
    expect(emails[0].html).toContain('31/12');
  });

  it.each(/** @type {[string, any, string][]} */ ([
    ['sem dizer quem pediu', { motivo: '' }, 'Diga quem pediu.'], ['motivo que não existe', { motivo: 'x' }, 'Diga quem pediu.'],
    ['dia no futuro', { recebidoEm: '2026-12-27' }, 'Confira o dia em que o pedido chegou.'], ['dia que não existe', { recebidoEm: '2026-11-31' }, 'Confira o dia em que o pedido chegou.'],
    ['ano errado', { recebidoEm: '2025-12-26' }, 'Confira o dia em que o pedido chegou.'], ['texto no lugar do dia', { recebidoEm: 'ontem' }, 'Confira o dia em que o pedido chegou.'],
    ['e-mail incompleto', { email: 'ana@' }, 'Esse e-mail está incompleto.'],
    ['link que não é de foto', { link: `${SITE}/galeria/fnusc` }, 'Não achei essa foto'], ['foto que não está em galeria nenhuma', { link: `${SITE}/galeria/fnusc?foto=1NaoExiste9` }, 'Não achei essa foto'], ['sem link', { link: '' }, 'Não achei essa foto'],
  ]))('%s: não grava, e diz por quê', async (_, extra, erro) => {
    const r = await registra(extra);
    expect(r.status).toBe(400);
    expect(r.json.error).toContain(erro);
    expect(guardados()).toEqual([]);
  });

  it(`o dia mais antigo é o de ${PEDIDO_DE_FORA_DIAS} dias atrás`, async () => {
    expect((await registra({ recebidoEm: '2026-09-27' })).status).toBe(200);
    expect((await registra({ recebidoEm: '2026-09-26' })).status).toBe(400);
  });

  it('KV fora: diz que não gravou, em vez de sumir com o pedido', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { put } = env.FOTOS;
    env.FOTOS.put = async (/** @type {string} */ k, /** @type {string} */ v) => { if (k.startsWith('removal_request:')) throw new Error('KV fora'); return put(k, v); };
    const r = await registra();
    expect(r.status).toBe(503);
    expect(r.json.error).toContain('não foi gravado');
  });

  it('só o dono, e só pelo próprio site', async () => {
    for (const [cab, status] of /** @type {[Record<string, string>, number][]} */ ([[{ Cookie: '' }, 401], [{ 'Sec-Fetch-Site': 'cross-site' }, 403]])) expect((await registra({}, cab)).status).toBe(status);
    expect(guardados()).toEqual([]);
  });

  it('volta inteiro de um backup', async () => {
    const { json } = await registra({ email: 'ana@example.com' });
    expect(sanitizeRestoredRequest(json)).toMatchObject({ method: 'fora', origem: 'galeria', fotoId: FOTO, fotoMedidas: [5707, 3804, 12_875_810], motivo: 'eu', createdAt: json.createdAt });
  });
});

describe('indicar a foto de um pedido que veio sem ela', () => {
  const antigo = { id: 'abc123', eventSlug: 'fnusc', eventTitle: 'FNUSC', method: 'number', value: '42', motivo: 'eu', email: 'ana@example.com', phone: '11900000000', message: 'A de camisa azul.', resolved: false, createdAt: '2026-12-20T10:00:00.000Z' };
  const guarda = (x = {}) => env.FOTOS._store.set('removal_request:abc123', JSON.stringify({ ...antigo, ...x }));
  const indica = (/** @type {any} */ corpo = { link: LINK }, id = 'abc123', cab = {}) => chama('PUT', `/api/removal-requests/${id}/qual`, corpo, cab);

  it('o pedido fica como era e ganha a foto; "Remover" passa a valer em todos os projetos', async () => {
    guarda();
    const { status, json } = await indica();
    expect(status).toBe(200);
    expect(json).toMatchObject({ ...antigo, origem: 'galeria', eventId: '1', fotoId: FOTO, fotoNome: 'LFC-222.jpg' });
    expect(guardados()).toEqual([json]);
    await chama('PUT', '/api/removal-requests/abc123/resolve', { desfecho: 'removida' });
    expect(ocultas()).toEqual([[FOTO], [COPIA]]);
  });

  it('a foto é de outro projeto: o pedido vai para ele, com o evento', async () => {
    guarda();
    expect((await indica({ link: `https://entrenos2026.com/forum-fnusc?foto=${COPIA}` })).json).toMatchObject({ eventSlug: 'entrenos2026', eventTitle: 'Entre Nós', fotoId: COPIA, capSlug: 'forum-fnusc', capitulo: 'Fórum FNUSC' });
  });

  it('o que já foi resolvido, já tem foto, não existe ou veio com link errado: nada muda', async () => {
    for (const [x, corpo, id, status] of /** @type {[any, any, string, number][]} */ ([[{ resolved: true }, { link: LINK }, 'abc123', 409], [{ fotoId: COPIA }, { link: LINK }, 'abc123', 409], [{}, { link: LINK }, 'fff', 404], [{}, { link: 'a azul' }, 'abc123', 400], [{}, {}, 'abc123', 400]])) {
      guarda(x);
      const antes = env.FOTOS._store.get('removal_request:abc123');
      expect((await indica(corpo, id)).status, JSON.stringify([x, corpo, id])).toBe(status);
      expect(env.FOTOS._store.get('removal_request:abc123')).toBe(antes);
    }
    guarda();
    expect((await indica({ link: LINK }, 'abc123', { Cookie: '' })).status).toBe(401);
  });
});
