// A remoção a pedido vale para as cópias da foto em outros projetos (6.20.0,
// #496). Um evento pode estar publicado no fotos e no álbum da turma, cada um com
// a sua pasta: o arquivo é o mesmo, o identificador não. Ver src/mesma-foto.js.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import worker, { aplicaSenhaEditora } from '../src/index.js';
import { arquivosNoDrive, lugaresDasFotos, medidasDaFoto, ondeAparecem } from '../src/mesma-foto.js';
import { sanitizeRestoredRequest } from '../src/backup.js';
import { podaResolvidos } from '../src/pedidos.js';
import { foiRemovido } from '../src/voltaram.js';
import { GALERIA_MAX_OCULTAS } from '../src/config.js';
import { resetDegraded, degradedHealth, getEvents, saveEvents, sessionRecord } from '../src/utils.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
import { painel } from './helpers/painel-dom.js';
import { paginas } from './helpers/paginas.js';

const SITE = 'https://fotos.lucafchala.com', T = 'a'.repeat(64);
const id = (/** @type {string} */ n) => '1' + n.padEnd(32, 'x');
const NO_FNUSC = id('Fnusc'), NO_ALBUM = id('Album'), REPETIDA = id('AlbumDeNovo'), OUTRA = id('Outra'), HOMONIMA = id('Homonima');
/** Uma foto como a lista do Drive a guarda: id, medidas, nome, bytes. */
const so = (/** @type {string[]} */ ...ids) => ids.map(i => ({ id: i }));
const f = (/** @type {string} */ i, nome = 'FNUSC-222 "ção".jpg', bytes = 12_875_810, w = 5707, h = 3804) => [i, w, h, nome, bytes];
const eventos = () => [
  { id: '1', slug: 'fnusc', title: 'FNUSC', accessType: 'public', visible: true, driveUrl: 'https://drive.google.com/drive/folders/PASTA_FNUSC_01', updatedAt: 'a1' },
  { id: '2', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', visible: true, galeriaCapitulos: true, driveUrl: 'https://drive.google.com/drive/folders/PASTA_ALBUM_01', updatedAt: 'a2' },
  { id: '3', slug: 'carros', title: 'Carros', accessType: 'public', visible: true, driveUrl: 'https://drive.google.com/drive/folders/PASTA_CARROS_1', updatedAt: 'a3' },
];

function ambiente({ banco = true } = {}) {
  /** @type {Map<string, { v: string, m: any }>} */
  const m = new Map([['events', { v: JSON.stringify(eventos()), m: { rev: 1 } }], ['admin_session:' + T, { v: sessionRecord(new Request(SITE, { headers: { 'User-Agent': 'x' } })), m: null }]]);
  const apagadas = /** @type {string[]} */ ([]);
  const env = withDurableObjects({
    SIGNING_SECRET: 's'.repeat(48),
    FOTOS: {
      async get(/** @type {any} */ k) { return Array.isArray(k) ? new Map(k.map(x => [x, m.get(x)?.v ?? null])) : (m.get(k)?.v ?? null); },
      async getWithMetadata(/** @type {string} */ k) { const x = m.get(k); return { value: x?.v ?? null, metadata: x?.m ?? null }; },
      async put(/** @type {string} */ k, /** @type {string} */ v, /** @type {any} */ o) { m.set(k, { v, m: o?.metadata ?? null }); },
      async delete(/** @type {string} */ k) { m.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true, cursor: null }; },
    },
    ...(banco ? { CONSENT_DB: d1Sqlite() } : {}),
  });
  if (banco) {
    const guarda = (/** @type {string} */ chave, /** @type {string} */ slug, /** @type {any} */ dados) => env.CONSENT_DB.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').run(chave, slug, 'x', 'h', 'e', JSON.stringify(dados));
    guarda('p1', 'fnusc', { v: 3, secoes: [{ nome: '', fotos: [f(NO_FNUSC), f(OUTRA, 'FNUSC-223.jpg', 15_499_420)] }] });
    guarda('c:raiz', 'entrenos2026', { v: 1, caps: [{ id: 'capA', nome: 'Fórum' }, { id: 'capB', nome: 'Melhores' }] });
    guarda('capA', 'entrenos2026', { v: 3, secoes: [{ nome: 'Dia 1', fotos: [f(NO_ALBUM)] }] });
    guarda('capB', 'entrenos2026', { v: 3, secoes: [{ nome: '', fotos: [f(REPETIDA)] }] });
    guarda('p3', 'carros', { v: 3, secoes: [{ nome: '', fotos: [f(HOMONIMA, 'FNUSC-222 "ção".jpg', 9_005_240)] }] });
  }
  const saiDaPasta = (/** @type {string} */ chave, /** @type {any[]} */ ficam) => env.CONSENT_DB.sqlite.prepare('UPDATE galeria_snapshot SET dados = ? WHERE chave = ?').run(JSON.stringify({ v: 3, secoes: [{ nome: '', fotos: ficam }] }), chave);
  return { env, m, apagadas, saiDaPasta, lista: () => JSON.parse(String(m.get('events')?.v)), pedido: (/** @type {any} */ p) => m.set(`removal_request:${p.id}`, { v: JSON.stringify(p), m: null }), gravado: (/** @type {string} */ i) => JSON.parse(String(m.get(`removal_request:${i}`)?.v)) };
}
const pedido = (/** @type {any} */ extra = {}) => ({ id: 'c'.repeat(16), origem: 'galeria', method: 'galeria', eventId: '1', eventSlug: 'fnusc', eventTitle: 'FNUSC', fotoId: NO_FNUSC, fotoNome: 'x', motivo: 'eu', email: '', createdAt: '2026-12-01T00:00:00.000Z', resolved: false, ...extra });
const pede = async (/** @type {any} */ a, /** @type {string} */ caminho, metodo = 'GET', /** @type {any} */ corpo = undefined, cookie = '__Host-session=' + T) => {
  const r = await worker.fetch(new Request(SITE + caminho, { method: metodo, headers: { Cookie: cookie, 'User-Agent': 'x', Origin: SITE, 'Content-Type': 'application/json' }, body: corpo && JSON.stringify(corpo) }), a.env, /** @type {any} */ ({ waitUntil() {} }));
  return { status: r.status, json: await r.json() };
};
const decide = (/** @type {any} */ a, /** @type {string} */ desfecho, i = 'c'.repeat(16)) => pede(a, `/api/removal-requests/${i}/resolve`, 'PUT', { desfecho });

beforeEach(() => { resetDegraded(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe('achar onde a foto está', () => {
  it('mesmo nome, medida e bytes: é cópia, com o evento do álbum; só o nome igual não é', async () => {
    const { env } = ambiente();
    const c = await lugaresDasFotos(env, so(NO_FNUSC, OUTRA, 'não é id'));
    expect([...(c?.keys() || [])].sort()).toEqual([NO_FNUSC, OUTRA].sort());
    expect(c?.get(OUTRA)).toEqual([{ slug: 'fnusc', id: OUTRA, evento: '' }]);
    expect(c?.get(NO_FNUSC)).toHaveLength(3);
    expect(c?.get(NO_FNUSC)).toEqual(expect.arrayContaining([
      { slug: 'fnusc', id: NO_FNUSC, evento: '' },
      { slug: 'entrenos2026', id: NO_ALBUM, evento: 'Fórum' }, { slug: 'entrenos2026', id: REPETIDA, evento: 'Melhores' },
    ]));
  });

  it('a mesma pasta em dois projetos: o identificador é igual, e ainda assim é outro lugar', async () => {
    const { env } = ambiente();
    env.CONSENT_DB.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').run('p9', 'carros', 'x', 'h', 'e', JSON.stringify({ v: 3, secoes: [{ nome: '', fotos: [f(OUTRA, 'FNUSC-223.jpg', 15_499_420)] }] }));
    expect((await lugaresDasFotos(env, so(OUTRA)))?.get(OUTRA)?.map(c => c.slug).sort()).toEqual(['carros', 'fnusc']);
  });

  it('mesma medida e mesmos bytes com outro nome é coincidência: entre milhares de fotos acontece', async () => {
    const { env } = ambiente();
    env.CONSENT_DB.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').run('p7', 'carros', 'x', 'h', 'e', JSON.stringify({ v: 3, secoes: [{ nome: '', fotos: [f(id('Coincide'), 'LFC-900.jpg', 15_499_420)] }] }));
    expect((await lugaresDasFotos(env, so(OUTRA)))?.get(OUTRA)?.map(c => c.slug)).toEqual(['fnusc']);
  });

  it('sem banco, ou com ele fora do ar: diz que não sabe, e deixa registrado', async () => {
    expect(await lugaresDasFotos({}, so(NO_FNUSC))).toBeNull();
    expect(await lugaresDasFotos(/** @type {any} */ ({ CONSENT_DB: { prepare() { throw new Error('D1 fora'); } } }), so(NO_FNUSC))).toBeNull();
    expect(JSON.stringify(degradedHealth())).toContain('cópias de uma foto');
    expect((await lugaresDasFotos({}, []))?.size).toBe(0);
  });

  it('lista ilegível ou de tamanho desconhecido não vira cópia de todo mundo', async () => {
    const { env } = ambiente();
    const semTamanho = [id('SemA'), id('SemB')];
    env.CONSENT_DB.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').run('p8', 'carros', 'x', 'h', 'e', JSON.stringify({ v: 3, secoes: [{ nome: '', fotos: semTamanho.map(i => f(i, 'a.jpg', 0)) }] }));
    const c = await lugaresDasFotos(env, so(...semTamanho));
    expect(semTamanho.map(i => c?.get(i))).toEqual(semTamanho.map(i => [{ slug: 'carros', id: i, evento: '' }]));
    // Nem com as medidas do pedido: sem bytes, só o identificador vale.
    expect((await lugaresDasFotos(env, [{ id: id('Sumiu'), nome: 'a.jpg', medidas: [5707, 3804, 0] }]))?.size).toBe(0);
  });

  it('a foto já saiu da pasta dela: as medidas guardadas no pedido acham a cópia', async () => {
    const a = ambiente();
    a.saiDaPasta('p1', [f(OUTRA, 'FNUSC-223.jpg', 15_499_420)]);
    expect((await lugaresDasFotos(a.env, so(NO_FNUSC)))?.size).toBe(0);
    const achou = await lugaresDasFotos(a.env, [{ id: NO_FNUSC, nome: 'FNUSC-222 "ção".jpg', medidas: [5707, 3804, 12_875_810] }]);
    expect(achou?.get(NO_FNUSC)?.map(c => c.id).sort()).toEqual([NO_ALBUM, REPETIDA].sort());
  });

  it('as medidas: três números, e bytes conhecidos', () => {
    expect(medidasDaFoto(5707, 3804, 12_875_810)).toEqual([5707, 3804, 12_875_810]);
    for (const ruim of [[1, 2, 0], ['1', 2, 3], [1, 2, undefined], [1.5, 2, 3], [-1, 2, 3], [NaN, 2, 3]]) expect(medidasDaFoto(ruim[0], ruim[1], ruim[2]), String(ruim)).toBeUndefined();
  });

  it('os arquivos no Drive: um por identificador, com o nome de cada lugar', () => {
    const evs = /** @type {any[]} */ (eventos());
    expect(arquivosNoDrive(evs, [
      { slug: 'fnusc', id: OUTRA }, { slug: 'carros', id: OUTRA }, { slug: 'entrenos2026', id: NO_ALBUM, evento: 'Fórum' }, { slug: 'sumiu', id: HOMONIMA },
    ])).toEqual([{ id: OUTRA, onde: 'FNUSC e Carros' }, { id: NO_ALBUM, onde: 'Entre Nós · Fórum' }]);
  });

  it('ondeAparecem: só projeto que existe e foto que não está oculta, sem repetir', () => {
    const evs = /** @type {any[]} */ (eventos());
    evs[2].fotosOcultas = [OUTRA];
    expect(ondeAparecem(evs, [
      { slug: 'entrenos2026', id: NO_ALBUM, evento: 'Fórum' }, { slug: 'entrenos2026', id: REPETIDA, evento: 'Fórum' },
      { slug: 'carros', id: OUTRA }, { slug: 'sumiu', id: OUTRA }, { slug: 'fnusc', id: NO_FNUSC },
    ])).toEqual(['Entre Nós · Fórum', 'FNUSC']);
  });
});

describe('decidir o pedido', () => {
  it('"Remover" oculta a foto e as cópias, numa gravação só, e conta onde', async () => {
    const a = ambiente();
    a.pedido(pedido());
    const grava = vi.spyOn(a.env.FOTOS, 'put');
    const { status, json } = await decide(a, 'removida');
    expect(status).toBe(200);
    expect(json.tambem).toEqual(['Entre Nós']);
    expect(json.revs).toEqual({ 1: ['a1', expect.any(String)], 2: ['a2', expect.any(String)] });
    const [fnusc, album, carros] = a.lista();
    expect(fnusc.fotosOcultas).toEqual([NO_FNUSC]);
    expect([...album.fotosOcultas].sort()).toEqual([NO_ALBUM, REPETIDA].sort());
    expect(carros.fotosOcultas).toBeUndefined();
    expect(grava.mock.calls.filter(c => c[0] === 'events')).toHaveLength(1);
    // O registro do pedido não ganha campo: onde ela está é calculado na hora.
    expect(Object.keys(a.gravado('c'.repeat(16)))).not.toContain('tambem');
  });

  it('"Manter" não mexe nos outros projetos, nem traz de volta a cópia removida por outro pedido', async () => {
    const a = ambiente();
    a.pedido(pedido());
    expect((await decide(a, 'mantida_na_galeria')).status).toBe(200);
    expect(a.lista().every((/** @type {any} */ e) => !(e.fotosOcultas || []).length)).toBe(true);

    const b = ambiente();
    b.pedido(pedido());
    b.pedido(pedido({ id: 'd'.repeat(16), eventId: '2', eventSlug: 'entrenos2026', fotoId: NO_ALBUM }));
    expect((await decide(b, 'removida')).status).toBe(200);
    expect((await pede(b, '/api/removal-requests')).json.find((/** @type {any} */ r) => r.id === 'd'.repeat(16)).removidaPorOutro).toBe(true);
    const r = await decide(b, 'mantida_na_galeria', 'd'.repeat(16));
    expect(r.status).toBe(409);
    expect(b.lista()[1].fotosOcultas).toContain(NO_ALBUM);
  });

  it('"Manter" devolve a foto só no projeto do pedido: a cópia que o dono escondeu noutro fica escondida', async () => {
    const a = ambiente();
    const evs = /** @type {any[]} */ (eventos());
    evs[0].fotosOcultas = [NO_FNUSC];
    evs[1].fotosOcultas = [NO_ALBUM];
    a.m.set('events', { v: JSON.stringify(evs), m: { rev: 1 } });
    a.pedido(pedido());
    expect((await decide(a, 'mantida_na_galeria')).status).toBe(200);
    expect(a.lista().slice(0, 2).map((/** @type {any} */ e) => e.fotosOcultas)).toEqual([[], [NO_ALBUM]]);
  });

  it('sem poder procurar as cópias, remove no projeto do pedido e avisa', async () => {
    const a = ambiente({ banco: false });
    a.pedido(pedido());
    const { status, json } = await decide(a, 'removida');
    expect(status).toBe(200);
    expect(json.semConferirCopias).toBe(true);
    expect(a.lista()[0].fotosOcultas).toEqual([NO_FNUSC]);
  });

  it('o outro projeto no teto de fotos ocultas: a do pedido sai, e o aviso diz onde ela ficou', async () => {
    const a = ambiente();
    const evs = eventos();
    /** @type {any} */ (evs[1]).fotosOcultas = Array.from({ length: 499 }, (_, i) => id('Velha' + i));
    a.m.set('events', { v: JSON.stringify(evs), m: { rev: 1 } });
    a.pedido(pedido());
    const { json } = await decide(a, 'removida');
    expect(json.semVaga).toEqual(['Entre Nós']);
    expect(a.lista()[0].fotosOcultas).toEqual([NO_FNUSC]);
    expect(a.lista()[1].fotosOcultas).toHaveLength(499);
  });
});

describe('o arquivo que continua no Drive (6.22.0, #501)', () => {
  const NO_DRIVE = [{ id: NO_ALBUM, onde: 'Entre Nós · Fórum' }, { id: REPETIDA, onde: 'Entre Nós · Melhores' }, { id: NO_FNUSC, onde: 'FNUSC' }];
  const porNome = (/** @type {any[]} */ l) => [...l].sort((a, b) => a.onde.localeCompare(b.onde));

  it('removida: a resposta e a lista dizem em que pastas apagar, até o arquivo sair de cada uma', async () => {
    const a = ambiente();
    a.pedido(pedido());
    expect((await pede(a, '/api/removal-requests')).json[0].noDrive).toBeUndefined();
    const { json } = await decide(a, 'removida');
    expect(porNome(json.noDrive)).toEqual(NO_DRIVE);
    expect(json.noDrive[0].onde, 'a do pedido vem primeiro').toBe('FNUSC');
    // Calculado na hora: não fica no registro do pedido.
    expect(Object.keys(a.gravado('c'.repeat(16)))).not.toContain('noDrive');
    const lista = async () => (await pede(a, '/api/removal-requests')).json[0];
    expect(porNome((await lista()).noDrive)).toEqual(NO_DRIVE);
    expect((await lista()).noAr).toBeUndefined();
    a.saiDaPasta('capA', []);
    a.saiDaPasta('capB', []);
    expect((await lista()).noDrive).toEqual([{ id: NO_FNUSC, onde: 'FNUSC' }]);
    a.saiDaPasta('p1', []);
    expect((await lista()).noDrive).toBeUndefined();
  });

  it('mantida: nada a apagar', async () => {
    const a = ambiente();
    a.pedido(pedido());
    expect((await decide(a, 'mantida_na_galeria')).json.noDrive).toBeUndefined();
    expect((await pede(a, '/api/removal-requests')).json[0].noDrive).toBeUndefined();
  });

  it('apagada do Drive antes de decidir: "Remover" ainda tira a cópia do ar, e ela segue vigiada', async () => {
    const guardado = { fotoNome: 'FNUSC-222 "ção".jpg', fotoMedidas: [5707, 3804, 12_875_810] };
    const a = ambiente();
    a.saiDaPasta('p1', []);
    a.pedido(pedido(guardado));
    const { json } = await decide(a, 'removida');
    expect(json.tambem).toEqual(['Entre Nós']);
    expect(porNome(json.noDrive)).toEqual(NO_DRIVE.slice(0, 2));
    expect([...a.lista()[1].fotosOcultas].sort()).toEqual([NO_ALBUM, REPETIDA].sort());

    const b = ambiente();
    b.saiDaPasta('p1', []);
    b.pedido(pedido({ ...guardado, resolved: true, desfecho: 'removida' }));
    expect((await pede(b, '/api/removal-requests')).json[0].noAr).toEqual(expect.arrayContaining(['Entre Nós · Fórum', 'Entre Nós · Melhores']));
  });

  it('o backup leva as medidas, e só três números de verdade voltam', () => {
    const volta = (/** @type {any} */ fotoMedidas) => sanitizeRestoredRequest({ id: 'ab12', fotoId: NO_FNUSC, fotoMedidas })?.fotoMedidas;
    expect(volta([5707, 3804, 12_875_810])).toEqual([5707, 3804, 12_875_810]);
    for (const ruim of ['5707', [1, 2], [1, 2, '3'], { 0: 1, 1: 2, 2: 3 }, null]) expect(volta(ruim), JSON.stringify(ruim)).toBeUndefined();
  });
});

describe('fotos removidas a pedido que ainda aparecem', () => {
  const resolvido = { resolved: true, desfecho: 'removida' };

  it('o que foi decidido antes: a lista diz onde a foto ainda está; ocultada, para de dizer', async () => {
    const a = ambiente();
    const evs = eventos();
    /** @type {any} */ (evs[0]).fotosOcultas = [NO_FNUSC];
    a.m.set('events', { v: JSON.stringify(evs), m: { rev: 1 } });
    a.pedido(pedido({ ...resolvido, resolvedEmailStatus: 'sent' }));
    a.pedido(pedido({ id: 'd'.repeat(16), resolved: true, desfecho: 'mantida_na_galeria', fotoId: OUTRA }));
    const antes = (await pede(a, '/api/removal-requests')).json;
    expect(antes.map((/** @type {any} */ r) => r.noAr)).toEqual([['Entre Nós · Fórum', 'Entre Nós · Melhores'], undefined]);

    const r = await pede(a, `/api/removal-requests/${'c'.repeat(16)}/foto`, 'POST', { ocultar: true });
    expect(r).toMatchObject({ status: 200, json: { tambem: ['Entre Nós'] } });
    expect((await pede(a, '/api/removal-requests')).json[0].noAr).toBeUndefined();
    expect(a.gravado('c'.repeat(16)).resolvedEmailStatus).toBe('sent');
  });

  it('a própria foto mostrada de novo na galeria também aparece, com o evento do pedido', async () => {
    const a = ambiente();
    a.pedido(pedido({ ...resolvido, fotoId: OUTRA, capitulo: 'Sábado' }));
    expect((await pede(a, '/api/removal-requests')).json[0].noAr).toEqual(['FNUSC · Sábado']);
    // Sem o banco não há lista de pastas, e a do próprio projeto ainda conta.
    const b = ambiente({ banco: false });
    b.pedido(pedido({ ...resolvido, fotoId: OUTRA, capitulo: 'Sábado' }));
    expect((await pede(b, '/api/removal-requests')).json[0].noAr).toEqual(['FNUSC · Sábado']);
  });

  it('a pessoa voltou atrás: "Deixar" registra e para de avisar, sem mexer na foto', async () => {
    const a = ambiente();
    a.pedido(pedido(resolvido));
    expect((await pede(a, `/api/removal-requests/${'c'.repeat(16)}/foto`, 'POST', { ocultar: false })).status).toBe(200);
    expect(a.gravado('c'.repeat(16)).desfecho).toBe('mantida_na_galeria');
    expect((await pede(a, '/api/removal-requests')).json[0].noAr).toBeUndefined();
    expect(a.lista()[0].fotosOcultas).toBeUndefined();
  });

  it('só o dono, só pedido resolvido como removido, e só com sim ou não', async () => {
    const a = ambiente();
    const url = `/api/removal-requests/${'c'.repeat(16)}/foto`;
    a.pedido(pedido());
    expect((await pede(a, url, 'POST', { ocultar: true }, '')).status).toBe(401);
    expect((await pede(a, url, 'POST', { ocultar: true })).status).toBe(404);
    expect((await pede(a, url, 'POST', { ocultar: 'sim' })).status).toBe(400);
    expect(a.lista()[0].fotosOcultas).toBeUndefined();
  });

  it('projetos ilegíveis não derrubam a lista de pedidos', async () => {
    const a = ambiente();
    a.pedido(pedido(resolvido));
    a.m.set('events', { v: '{quebrado', m: { rev: 1 } });
    const r = await pede(a, '/api/removal-requests');
    expect(r.status).toBe(200);
    expect(r.json).toHaveLength(1);
  });
});

describe('ocultar pela galeria', () => {
  it('vale só para aquele projeto, e o dono fica sabendo onde mais ela está', async () => {
    const a = ambiente();
    const r = await pede(a, '/api/galeria/ocultar', 'POST', { slug: 'fnusc', foto: NO_FNUSC, oculta: true });
    expect(r.json.aindaEm).toEqual(['Entre Nós · Fórum', 'Entre Nós · Melhores']);
    expect(a.lista()[1].fotosOcultas).toBeUndefined();
    expect((await pede(a, '/api/galeria/ocultar', 'POST', { slug: 'fnusc', foto: NO_FNUSC, oculta: false })).json.aindaEm).toBeUndefined();
    expect((await pede(a, '/api/galeria/ocultar', 'POST', { slug: 'fnusc', foto: OUTRA, oculta: true })).json.aindaEm).toBeUndefined();
  });
});

describe('mostrar de novo pela galeria o que saiu a pedido (6.26.0, #513)', () => {
  const mostra = (/** @type {any} */ a, /** @type {string} */ slug, /** @type {string} */ foto) => pede(a, '/api/galeria/ocultar', 'POST', { slug, foto, oculta: false });

  it('recusa, para a foto do pedido e para a cópia; quando a pessoa volta atrás, libera', async () => {
    const a = ambiente();
    a.pedido(pedido());
    await decide(a, 'removida');
    for (const [slug, foto] of /** @type {const} */ ([['fnusc', NO_FNUSC], ['entrenos2026', NO_ALBUM]])) {
      const r = await mostra(a, slug, foto);
      expect(r.status, slug).toBe(409);
      expect(r.json.error).toMatch(/removida a pedido.*Se a pessoa voltou atrás, registre no pedido dela, em Pedidos/);
    }
    expect(a.lista()[0].fotosOcultas).toEqual([NO_FNUSC]);
    expect((await pede(a, `/api/removal-requests/${'c'.repeat(16)}/foto`, 'POST', { ocultar: false })).status).toBe(200);
    expect((await mostra(a, 'fnusc', NO_FNUSC)).json.ocultas).toEqual([]);
    expect((await mostra(a, 'entrenos2026', NO_ALBUM)).json.ocultas).toEqual([REPETIDA]);
  });

  it('ocultar pelo olho continua valendo, mesmo a que saiu a pedido e voltou a aparecer', async () => {
    const a = ambiente();
    a.pedido(pedido({ resolved: true, desfecho: 'removida' }));
    expect((await pede(a, '/api/galeria/ocultar', 'POST', { slug: 'fnusc', foto: NO_FNUSC, oculta: true })).json.ocultas).toEqual([NO_FNUSC]);
  });

  it('pedido em aberto, ou de outra foto, não prende: mostrar e ocultar seguem livres', async () => {
    const a = ambiente();
    a.pedido(pedido({ resolved: false }));
    a.pedido(pedido({ id: 'd'.repeat(16), resolved: true, desfecho: 'removida', fotoId: OUTRA }));
    await pede(a, '/api/galeria/ocultar', 'POST', { slug: 'fnusc', foto: NO_FNUSC, oculta: true });
    expect((await mostra(a, 'fnusc', NO_FNUSC)).status).toBe(200);
  });

  it('com o banco fora, a foto do próprio pedido continua presa', async () => {
    const a = ambiente({ banco: false });
    a.pedido(pedido());
    await decide(a, 'removida');
    expect((await mostra(a, 'fnusc', NO_FNUSC)).status).toBe(409);
  });
});

describe('restaurar um backup de antes da remoção (6.26.1, #516)', () => {
  const doArquivo = (/** @type {any} */ x = {}) => ({ events: eventos().map(e => ({ ...e, updatedAt: '2099-01-01T00:00:00.000Z', ...x })) });
  const ocultas = (/** @type {any} */ a) => Object.fromEntries(a.lista().map((/** @type {any} */ e) => [e.slug, e.fotosOcultas || []]));

  it('os projetos do arquivo entram, e a foto e as cópias dela continuam ocultas', async () => {
    const a = ambiente();
    a.pedido(pedido());
    await decide(a, 'removida');
    const r = await pede(a, '/api/backup/restore', 'POST', doArquivo());
    // Os dois mudados pela remoção têm data de hoje, e o do arquivo é mais novo.
    expect(r.json).toMatchObject({ ok: true, updated: 2, removidas: 3 });
    expect(ocultas(a)).toEqual({ fnusc: [NO_FNUSC], entrenos2026: expect.arrayContaining([NO_ALBUM, REPETIDA]), carros: [] });
    // De novo: nada a ocultar, e nada repetido na lista.
    expect((await pede(a, '/api/backup/restore', 'POST', doArquivo())).json.removidas).toBeUndefined();
    expect(ocultas(a).entrenos2026).toHaveLength(2);
  });

  it('no teto de fotos ocultas, não conta o que não coube', async () => {
    const a = ambiente({ banco: false });
    a.pedido(pedido());
    await decide(a, 'removida');
    const cheio = Array.from({ length: GALERIA_MAX_OCULTAS }, (_, i) => id('Cheia' + i));
    expect((await pede(a, '/api/backup/restore', 'POST', doArquivo({ fotosOcultas: cheio }))).json.removidas).toBeUndefined();
    expect(ocultas(a).fnusc).toEqual(cheio);
  });
});

describe('180 dias depois da resposta (6.28.0, #519)', () => {
  const passaram180Dias = async () => {
    const a = ambiente();
    a.pedido(pedido({ email: 'mae@exemplo.com', message: 'É a minha filha.', fotoNome: 'FNUSC-222 "ção".jpg', fotoMedidas: [5707, 3804, 12_875_810] }));
    await decide(a, 'removida');
    expect(await podaResolvidos(a.env, Date.now() + 1000)).toBe(1);
    return a;
  };

  it('o pedido sai do painel, e a foto continua sem poder voltar', async () => {
    const a = await passaram180Dias();
    expect((await pede(a, '/api/removal-requests')).json).toEqual([]);
    expect((await pede(a, '/api/galeria/ocultar', 'POST', { slug: 'entrenos2026', foto: NO_ALBUM, oculta: false })).status).toBe(409);
    expect(await foiRemovido(a.env, 'FNUSC-222 "ção".jpg', 12_875_810)).toBe(true);
  });

  it('se ela reaparece, volta ao painel como "Ainda no ar", sem nada de quem pediu', async () => {
    const a = await passaram180Dias();
    const lista = await getEvents(a.env, true);
    lista.forEach((/** @type {any} */ e, /** @type {number} */ i) => { lista[i] = { ...e, fotosOcultas: [] }; });
    await saveEvents(a.env, lista);
    const { json } = await pede(a, '/api/removal-requests');
    expect(json).toHaveLength(1);
    expect(json[0].noAr).toEqual(['FNUSC', 'Entre Nós · Fórum', 'Entre Nós · Melhores']);
    expect(JSON.stringify(json)).not.toMatch(/mae@|minha filha/);
    // Registrado que a pessoa voltou atrás, o que restava sai na poda seguinte.
    expect((await pede(a, `/api/removal-requests/${'c'.repeat(16)}/foto`, 'POST', { ocultar: false })).status).toBe(200);
    expect(await podaResolvidos(a.env, Date.now() + 1000)).toBe(1);
    expect([...a.m.keys()].filter(k => k.startsWith('removal_request'))).toEqual([]);
  });

  it('um backup não traz de volta os dados que já tinham saído', () => {
    const limpo = sanitizeRestoredRequest({ ...pedido({ email: 'mae@exemplo.com' }), resolved: true, desfecho: 'removida', soFoto: true });
    expect(limpo).toMatchObject({ fotoId: NO_FNUSC, soFoto: true, resolved: true });
    expect(JSON.stringify(limpo)).not.toContain('mae@');
  });
});

describe('ocultar pela galeria, como editora', () => {
  it('ela cuida só do álbum dela: não recebe o nome dos outros projetos', async () => {
    const a = ambiente();
    const evs = /** @type {any[]} */ (eventos());
    expect(await aplicaSenhaEditora({ editoraSenhaNova: 'mag-edita-2026' }, evs[1])).toBe('');
    a.m.set('events', { v: JSON.stringify(evs), m: { rev: 1 } });
    // O cache do isolate ainda tem a lista do teste anterior: o healthz o renova.
    await worker.fetch(new Request(SITE + '/api/healthz'), a.env, /** @type {any} */ ({ waitUntil() {} }));
    const entrou = await worker.fetch(new Request('https://entrenos2026.com/api/editora/entrar', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': '203.0.113.9' }, body: 'slug=entrenos2026&senha=mag-edita-2026',
    }), a.env, /** @type {any} */ ({ waitUntil() {} }));
    const cookie = String(entrou.headers.get('Set-Cookie')).split(';')[0];
    expect(cookie).toMatch(/^editora_/);
    const r = await pede(a, '/api/galeria/ocultar', 'POST', { slug: 'entrenos2026', cap: 'forum', foto: NO_ALBUM, oculta: true }, cookie);
    expect(r).toMatchObject({ status: 200, json: { ocultas: [NO_ALBUM] } });
    expect(r.json.aindaEm).toBeUndefined();
    // Saiu a pedido: ela não mostra de novo, e a mensagem não fala no painel, que ela não tem.
    a.pedido(pedido({ resolved: true, desfecho: 'removida' }));
    const volta = await pede(a, '/api/galeria/ocultar', 'POST', { slug: 'entrenos2026', cap: 'forum', foto: NO_ALBUM, oculta: false }, cookie);
    expect(volta.status).toBe(409);
    expect(volta.json.error).toBe('Esta foto foi removida a pedido, e por isso não volta por aqui. Fale com o Luca.');
  });
});

describe('a aba Pedidos', () => {
  const abre = async (/** @type {any[]} */ dados, /** @type {any} */ api = undefined) => {
    const p = painel(eventos(), (metodo, url, corpo) => (url === '/api/removal-requests' ? [200, dados] : api ? api(metodo, url, corpo) : [200, {}]), ['loadRequests', 'fotoRemovidaNoAr', 'ocultaTodasNoAr', 'pedidosNoAr', 'textoDasCopias']);
    await p.g.loadRequests();
    return p;
  };
  const noAr = (/** @type {string} */ i) => pedido({ id: i.repeat(16), resolved: true, desfecho: 'removida', noAr: ['Entre Nós <b>'] });

  it('a foto que ainda aparece conta como pendente, fica à vista e tem os dois botões', async () => {
    const p = await abre([noAr('c'), pedido({ id: 'd'.repeat(16), resolved: true, desfecho: 'removida' })]);
    expect(p.el('requests-badge').textContent).toBe('1');
    const html = p.el('requests-body').innerHTML;
    expect(html).toContain('Ainda no ar');
    expect(html).toContain('ainda aparece em: Entre Nós &lt;b&gt;<');
    expect(html.split('foto removida da galeria')).toHaveLength(2); // só no outro, que saiu mesmo
    // Os dois do que ainda aparece, e o "voltou atrás" do que saiu mesmo (#513).
    expect(html.match(/data-action="fotoNoAr" data-ocultar="[01]" data-id/g)).toHaveLength(2);
    expect(html.match(/data-ocultar="0" data-fora="1"[^>]*>A pessoa voltou atrás</g)).toHaveLength(1);
    expect(html).toContain('1 resolvida<');
    expect(html).not.toContain('ocultaTodasNoAr');
  });

  it('removida e fora do ar: o cartão leva aos arquivos no Drive, e só fica apagado quando não falta nada', async () => {
    const noDrive = [{ id: NO_FNUSC, onde: 'FNUSC <b>' }, { id: NO_ALBUM, onde: 'Entre Nós · Fórum' }];
    const p = await abre([pedido({ resolved: true, desfecho: 'removida', noDrive }), pedido({ id: 'd'.repeat(16), resolved: true, desfecho: 'removida' })]);
    const html = p.el('requests-body').innerHTML;
    expect(html).toContain(`O arquivo continua no Drive: <a href="https://drive.google.com/file/d/${NO_FNUSC}/view" target="_blank" rel="noopener noreferrer">FNUSC &lt;b&gt;</a> · <a href="https://drive.google.com/file/d/${NO_ALBUM}/view"`);
    expect(html).toContain('▶ 2 resolvidas · 1 com arquivo no Drive<');
    expect(html).toMatch(/class="req-item " id="req-c/);
    expect(html).toMatch(/class="req-item resolved" id="req-d/);
    expect(p.el('requests-badge').hidden).toBe(true);
    // Sem cor própria, o link sai no azul do navegador, ilegível no fundo escuro.
    expect(paginas().dashboard).toContain('.req-foto a,.req-body a{color:inherit}');
  });

  it('passados os 180 dias, o cartão diz que os dados saíram, e não mostra campo vazio', async () => {
    const p = await abre([{ id: 'c'.repeat(16), origem: 'galeria', eventId: '1', eventSlug: 'fnusc', eventTitle: 'FNUSC', fotoId: NO_FNUSC, resolved: true, desfecho: 'removida', createdAt: '2026-01-10T12:00:00Z', soFoto: true, noAr: ['FNUSC'] }]);
    const html = p.el('requests-body').innerHTML;
    expect(html).toContain('Os dados de quem pediu foram apagados 180 dias depois da resposta.');
    expect(html).toContain('Ocultar agora');
    expect(html).not.toMatch(/undefined|Tipo:|Motivo:|E-mail:/);
  });

  it('ainda no ar vem antes: enquanto não sai do site, o cartão não fala em Drive', async () => {
    const p = await abre([{ ...noAr('c'), noDrive: [{ id: NO_ALBUM, onde: 'Entre Nós' }] }]);
    expect(p.el('requests-body').innerHTML).not.toContain('continua no Drive');
  });

  it('com duas ou mais, um botão oculta todas, uma de cada vez', async () => {
    const p = await abre([noAr('c'), noAr('d')]);
    expect(p.el('requests-body').innerHTML).toContain('2 fotos removidas a pedido ainda aparecem no site');
    await p.g.ocultaTodasNoAr({ disabled: false, textContent: '' });
    expect(p.pedidos.filter(x => x.metodo === 'POST').map(x => [x.url, x.corpo])).toEqual(['c', 'd'].map(i => [`/api/removal-requests/${i.repeat(16)}/foto`, { ocultar: true }]));
  });

  it('o texto diz o que saiu junto e o que não deu para fazer', async () => {
    const p = await abre([]);
    expect(p.g.textoDasCopias({})).toBe('');
    expect(p.g.textoDasCopias({ tambem: ['Entre Nós'] })).toMatch(/saiu também de: Entre Nós\./);
    expect(p.g.textoDasCopias({ semVaga: ['Entre Nós'], semConferirCopias: true })).toMatch(/Em Entre Nós ela continua.*Não deu para conferir/);
  });
});
