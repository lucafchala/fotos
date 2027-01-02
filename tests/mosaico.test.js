// O mosaico da turma: o encaixe das fotos (src/navegador/mosaico/encaixe.js), o pacote que o dono
// publica e quem recebe cada pedaço dele (src/mosaico.js, src/rota-mosaico.js).

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { rgbaToThumbHash } from '../vendor/thumbhash/thumbhash.js';
import { somaDosIds } from '../src/borrao.js';
import { limpaCacheDrive } from '../src/drive.js';
import { confereMosaico, esqueceMosaicos, limpaMosaicos, mosaicoDoProjeto } from '../src/mosaico.js';
import { niveis, recorte, tamanhoDaGrade } from '../src/mosaico-regras.js';
import { coresDaFoto, encaixa, erroDoEncaixe, K } from '../src/navegador/mosaico/encaixe.js';
import { puxaCores } from '../src/navegador/mosaico/desenho.js';
import { getEvents, saveEvents } from '../src/projetos.js';
import { limpaMemoDoAlbum } from '../src/snapshot.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
import { r2Falso } from './helpers/r2.js';

/** Sorteio que se repete. */
const sorteio = (s = 7) => () => (s = (s * 16807) % 2147483647) / 2147483647;
/** n quadros de K números: um degradê de cor e um desenho diferentes em cada. @param {number} n @param {() => number} r */
const quadros = (n, r) => Float32Array.from({ length: n * K }, (_, i) => i).map((_, i, a) => { if (i % K === 0) for (let c = 0; c < 3; c++) { const base = r() * 200 + 20, dx = (r() - 0.5) * 20, dy = (r() - 0.5) * 20; for (let k = c; k < K; k += 3) a[i + k] = base + dx * ((k / 3 | 0) % 6) + dy * (k / 18 | 0); } return a[i]; });

describe('as regras que o servidor e o navegador dividem', () => {
  it('a grade cresce com o álbum, fecha com os blocos, e só repete foto quando faltam', () => {
    expect(tamanhoDaGrade(12_458)).toEqual({ colunas: 96, linhas: 96, vezes: 1 });
    expect(tamanhoDaGrade(1469)).toEqual({ colunas: 72, linhas: 72, vezes: 4 });
    for (const n of [150, 400, 900, 3000, 9216, 50_000]) { const g = tamanhoDaGrade(n); expect(g.colunas % 24).toBe(0); expect(g.vezes * n).toBeGreaterThanOrEqual(g.colunas * g.linhas); }
  });
  it('o recorte cabe na foto e é sempre 3 por 2; em pé, fica com o alto', () => {
    for (const p of [0.5, 0.667, 0.75, 1, 1.33, 1.5, 1.78, 2.5]) {
      const r = recorte(p);
      expect(r.w * p / r.h).toBeCloseTo(1.5, 5);
      expect([r.x >= 0, r.y >= 0, r.x + r.w <= 1.0001, r.y + r.h <= 1.0001]).toEqual([true, true, true, true]);
    }
    expect(recorte(0.667).y).toBeLessThan(0.1);
  });
  it('os níveis vão de um ladrilho só até a célula de 72 pontos, dobrando', () => {
    const ns = niveis(96, 96);
    expect([ns[0].nx, ns[0].ny, ns[ns.length - 1]]).toEqual([1, 1, { w: 6912, h: 4608, nx: 24, ny: 16 }]);
    for (let i = 1; i < ns.length; i++) expect(ns[i].w).toBe(ns[i - 1].w * 2);
  });
});

describe('o encaixe', () => {
  it('põe cada foto uma vez só, e fica muito melhor que o acaso', async () => {
    const r = sorteio(), fotos = quadros(900, r), alvo = quadros(576, r), de = await encaixa(fotos, alvo, { colunas: 24, vezes: 1, trocas: 200, sorte: r });
    expect(new Set(de).size).toBe(576);
    const acaso = erroDoEncaixe(fotos, alvo, Int32Array.from({ length: 576 }, (_, i) => i));
    expect(erroDoEncaixe(fotos, alvo, de)).toBeLessThan(acaso * 0.35);
  });
  it('as trocas melhoram o que a primeira distribuição deixou', async () => {
    const fotos = quadros(600, sorteio(3)), alvo = quadros(576, sorteio(5)), sem = await encaixa(fotos, alvo, { colunas: 24, vezes: 1, trocas: 0, sorte: sorteio() }), com = await encaixa(fotos, alvo, { colunas: 24, vezes: 1, trocas: 300, sorte: sorteio() });
    expect(erroDoEncaixe(fotos, alvo, com)).toBeLessThan(erroDoEncaixe(fotos, alvo, sem) * 0.97);
  });
  it('com poucas fotos, repete no limite e nunca perto', async () => {
    const r = sorteio(11), fotos = quadros(200, r), alvo = quadros(576, r), de = await encaixa(fotos, alvo, { colunas: 24, vezes: 4, trocas: 100, sorte: r }), usos = new Map();
    for (const p of de) usos.set(p, (usos.get(p) || 0) + 1);
    expect(Math.max(...usos.values())).toBeLessThanOrEqual(4);
    for (let a = 0; a < 576; a++) for (let b = a + 1; b < 576; b++) if (de[a] === de[b]) expect(Math.max(Math.abs(a % 24 - b % 24), Math.abs((a / 24 | 0) - (b / 24 | 0)))).toBeGreaterThan(6);
  });
  it('as cores saem da prévia borrada, no recorte da célula', () => {
    // Metade de cima azul, metade de baixo vermelha, numa foto em pé: a célula fica com o alto.
    const w = 20, h = 32, px = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) px.set(i < w * 16 ? [20, 40, 220, 255] : [220, 40, 20, 255], i * 4);
    const c = new Float32Array(K);
    coresDaFoto(rgbaToThumbHash(w, h, px), w / h, c, 0);
    expect(c[2]).toBeGreaterThan(c[0] + 80);
  });
  it('puxar as cores leva a média da célula até a da turma, sem apagar o desenho', () => {
    const px = new Uint8ClampedArray(6 * 4 * 4).map((_, i) => (i % 4 === 3 ? 255 : i % 8 < 4 ? 60 : 100)), alvo = new Uint8ClampedArray(6 * 4 * 4).fill(180);
    puxaCores(px, alvo, 6, 4, 6, 4, [1, 0]);
    expect([px[0], px[4]]).toEqual([160, 200]);
  });
});

// ---- O servidor ----
const TOKEN = 'a'.repeat(64), SITE = 'https://fotos.lucafchala.com', RAIZ = 'RAIZ_00000000001', N = 24, FOTOS = Array.from({ length: 300 }, (_, i) => `FOTO_${String(i).padStart(5, '0')}_AAAA`);
/** @type {any} */ let env;
/** @type {any} */ let db;
/** @type {any} */ let r2;
const kv = () => { const m = new Map(); return { async get(/** @type {string} */ k) { return m.has(k) ? m.get(k) : null; }, async put(/** @type {string} */ k, /** @type {any} */ v) { m.set(k, v); }, async delete(/** @type {string} */ k) { m.delete(k); }, async list() { return { keys: [], list_complete: true, cursor: null }; } }; };
/** O que o navegador do dono manda: um byte diferente por ladrilho. @param {(c: any) => void} [mexe] @param {number} [corta] */
function corpo(mexe = () => {}, corta = 0) {
  const tamanhos = niveis(N, N).flatMap(n => Array.from({ length: n.nx * n.ny }, (_, i) => 10 + i)), c = { colunas: N, linhas: N, tipo: 'image/webp', eventos: [['', 'Turma']], fotos: FOTOS.map(id => [id, 0]), celas: Array.from({ length: N * N }, (_, i) => i % 300), tamanhos, cartao: 7, mini: 5, alvo: 3, tipoDoAlvo: 'image/jpeg' }, certos = [...tamanhos];
  mexe(c);
  const cab = new TextEncoder().encode(JSON.stringify(c)), resto = [...certos.map((n, i) => new Uint8Array(n).fill(i + 1)), new Uint8Array(7).fill(201), new Uint8Array(5).fill(202), new Uint8Array(3).fill(203)], total = 4 + cab.length + resto.reduce((s, b) => s + b.length, 0), b = new Uint8Array(total);
  new DataView(b.buffer).setUint32(0, cab.length);
  b.set(cab, 4);
  let i = 4 + cab.length;
  for (const p of resto) { b.set(p, i); i += p.length; }
  return b.subarray(0, total - corta);
}
/** @param {string} caminho @param {any} [o] */
const pede = async (caminho, o = {}) => { const tarefas = /** @type {Promise<any>[]} */ ([]), r = await worker.fetch(new Request(SITE + caminho, { method: o.metodo || 'GET', headers: { Origin: SITE, ...(o.dono ? { Cookie: `__Host-session=${TOKEN}` } : {}) }, ...(o.corpo ? { body: o.corpo } : {}) }), env, /** @type {any} */ ({ waitUntil(/** @type {Promise<any>} */ p) { tarefas.push(p); }, passThroughOnException() {} })); await Promise.allSettled(tarefas); return r; };
const bytes = async (/** @type {Response} */ r) => [...new Uint8Array(await r.arrayBuffer())];

describe('publicar e servir', () => {
  const EV = { id: '1', slug: 'turma', title: 'Turma', accessType: 'public', visible: true, galeriaAbertura: 'Oi.', driveUrl: `https://drive.google.com/drive/folders/${RAIZ}` };
  beforeEach(async () => {
    limpaCacheDrive();
    limpaMemoDoAlbum();
    esqueceMosaicos();
    db = d1Sqlite();
    r2 = r2Falso();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ files: [] })));
    env = withDurableObjects({ FOTOS: kv(), CONSENT_DB: db, FOTOS_R2: r2, GOOGLE_DRIVE_API_KEY: 'AIza', SIGNING_SECRET: 'segredo-de-teste-com-tamanho-bom-32' });
    await env.FOTOS.put('r2:uso', JSON.stringify({ bytes: 1, em: Date.now() }));
    await env.FOTOS.put(`admin_session:${TOKEN}`, JSON.stringify({ createdAt: Date.now() }));
    await saveEvents(env, [EV]);
    db.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').run(RAIZ, 'turma', 'x', 'h', new Date().toISOString(), JSON.stringify({ secoes: [{ fotos: FOTOS.map(id => [id, 3000, 2000, 'a.jpg', 1]) }] }));
    db.sqlite.prepare('INSERT INTO foto_previa VALUES (?,?,?)').run(RAIZ, 'h', JSON.stringify(Object.fromEntries(FOTOS.map((id, i) => [id, i === 299 ? '!3' : 'YWJjZGVmZ2hpamtsbW5vcHFy']))));
  });
  afterEach(() => vi.unstubAllGlobals());
  const entrou = async () => (await (await pede('/api/mosaico/fotos?slug=turma', { dono: true })).json());

  it('só o dono vê a lista, publica, tira do ar e pega a foto da turma', async () => {
    for (const [c, m] of [['/api/mosaico/fotos?slug=turma', 'GET'], ['/api/mosaico?slug=turma', 'POST'], ['/api/mosaico?slug=turma', 'DELETE'], ['/api/mosaico/alvo?slug=turma', 'GET']]) expect([c, m, (await pede(c, { metodo: m, ...(m === 'POST' ? { corpo: corpo() } : {}) })).status]).toEqual([c, m, 401]);
  });

  it('a lista leva as fotos à vista que já têm as cores, com a assinatura do endereço', async () => {
    await saveEvents(env, [{ ...EV, fotosOcultas: [FOTOS[0]] }]);
    const l = await entrou();
    expect([l.fotos.length, l.semPrevia, l.eventos]).toEqual([298, 1, [['', 'Turma']]]);
    expect(l.fotos.some((/** @type {any} */ f) => f[0] === FOTOS[0])).toBe(false);
    expect(l.fotos[0][4]).toMatch(/^turma\.[\w-]{8}$/);
  });

  it('publicado: o projeto guarda a versão, e cada pedaço sai no lugar certo', async () => {
    db.sqlite.prepare('UPDATE foto_previa SET dados = ?').run(JSON.stringify(Object.fromEntries(FOTOS.map(id => [id, 'YWJj']))));
    const r = await pede('/api/mosaico?slug=turma', { metodo: 'POST', dono: true, corpo: corpo() }), { mosaico: m } = await r.json();
    expect([r.status, m.colunas, m.fotos, m.vezes]).toEqual([200, 24, 300, 2]);
    expect(mosaicoDoProjeto((await getEvents(env, true))[0])?.v).toBe(m.v);
    const em = (/** @type {string} */ n) => pede(`/galeria/turma/mosaico/${m.v}/${n}`), ns = niveis(N, N), ult = ns.length - 1;
    const antes = ns.slice(0, ult).reduce((s, n) => s + n.nx * n.ny, 0), i = antes + ns[ult].nx * 2 + 1;
    const l = await em(`${ult}-1-2`);
    expect([l.status, l.headers.get('Content-Type'), l.headers.get('Cache-Control')]).toEqual([200, 'image/webp', 'private, max-age=3600']);
    expect(await bytes(l)).toEqual(Array(10 + ns[ult].nx * 2 + 1).fill(i + 1));
    expect(await bytes(await em('cartao'))).toEqual(Array(7).fill(201));
    expect(await bytes(await em('mini'))).toEqual(Array(5).fill(202));
    expect(await bytes(await pede('/api/mosaico/alvo?slug=turma', { dono: true }))).toEqual(Array(3).fill(203));
    const c = await (await em('c1')).json();
    expect([c.length, c[0][0], c[0][2]]).toEqual([96, FOTOS[8], 0]);
    const ind = new DataView(await (await em('indice')).arrayBuffer());
    expect([ind.byteLength, ind.getUint32(4 * 30)]).toEqual([N * N * 4, somaDosIds([FOTOS[30]])]);
    for (const ruim of [`${ult}-99-0`, '9-0-0', 'c99', 'xyz']) expect([ruim, (await em(ruim)).status]).toEqual([ruim, 404]);
    expect((await pede(`/galeria/turma/mosaico/0123456789/${ult}-1-2`)).status).toBe(404);
  });

  it('foto oculta, ou fora do álbum, tira do ar os dois níveis em que se reconhece alguém, e só os ladrilhos dela', async () => {
    db.sqlite.prepare('UPDATE foto_previa SET dados = ?').run(JSON.stringify(Object.fromEntries(FOTOS.map(id => [id, 'YWJj']))));
    const { mosaico: m } = await (await pede('/api/mosaico?slug=turma', { metodo: 'POST', dono: true, corpo: corpo(c => { c.celas = c.celas.map((/** @type {number} */ _, /** @type {number} */ i) => (i === 0 ? 7 : i % 7)); }) })).json();
    const ult = niveis(N, N).length - 1, em = async (/** @type {string} */ n) => (await pede(`/galeria/turma/mosaico/${m.v}/${n}`)).status;
    expect([await em(`${ult}-0-0`), await em(`${ult - 1}-0-0`)]).toEqual([200, 200]);
    const ev = (await getEvents(env, true))[0];
    await saveEvents(env, [{ ...ev, fotosOcultas: [FOTOS[7]] }]);
    expect([await em(`${ult}-0-0`), await em(`${ult - 1}-0-0`), await em(`${ult - 2}-0-0`), await em(`${ult}-1-0`)]).toEqual([404, 404, 200, 200]);
    const c = await (await pede(`/galeria/turma/mosaico/${m.v}/c0`)).json();
    expect([c[0], !!c[1]]).toEqual([0, true]);
    expect(new DataView(await (await pede(`/galeria/turma/mosaico/${m.v}/indice`)).arrayBuffer()).getUint32(0)).toBe(0);
    const h = await (await pede('/galeria/turma/mosaico')).text();
    expect(JSON.parse(/** @type {RegExpMatchArray} */ (h.match(/id="ms-dados"[^>]*>(.*?)<\/script>/))[1]).fora.sort()).toEqual([`${ult - 1}-0-0`, `${ult}-0-0`]);
  });

  it('a faxina do dia apaga do R2 os ladrilhos finos da foto oculta, e o id dela, sem mexer no resto', async () => {
    db.sqlite.prepare('UPDATE foto_previa SET dados = ?').run(JSON.stringify(Object.fromEntries(FOTOS.map(id => [id, 'YWJj']))));
    const { mosaico: m } = await (await pede('/api/mosaico?slug=turma', { metodo: 'POST', dono: true, corpo: corpo(c => { c.celas = c.celas.map((/** @type {number} */ _, /** @type {number} */ i) => (i === 0 ? 7 : i % 7)); }) })).json();
    const pacote = () => r2.objetos.get(`mosaico/turma/${m.v}.pacote`).corpo, antes = pacote().slice(), gravadas = r2.gravadas.length;
    expect([await limpaMosaicos(env), r2.gravadas.length]).toEqual([0, gravadas]);
    await saveEvents(env, [{ ...(await getEvents(env, true))[0], fotosOcultas: [FOTOS[7], 'FOTO_DE_OUTRO_LUGAR'] }]);
    expect(await limpaMosaicos(env)).toBe(1);
    // Os dois ladrilhos do canto viraram zero; todos os outros bytes estão onde estavam.
    const ns = niveis(N, N), ult = ns.length - 1, tam = ns.flatMap(n => Array.from({ length: n.nx * n.ny }, (_, i) => 10 + i)), ate = (/** @type {number} */ k) => ns.slice(0, k).reduce((s, n) => s + n.nx * n.ny, 0), zerados = [ate(ult - 1), ate(ult)];
    let b = 0;
    tam.forEach((n, i) => { const foi = zerados.includes(i); expect([i, [...pacote().slice(b, b + n)]]).toEqual([i, foi ? Array(n).fill(0) : [...antes.slice(b, b + n)]]); b += n; });
    expect([...pacote().slice(b)]).toEqual([...antes.slice(b)]);
    expect(r2.objetos.get(`mosaico/turma/${m.v}.json`).corpo).not.toContain(FOTOS[7]);
    // De novo não regrava; e a foto que volta fica no borrão até o dono montar outra vez.
    const jaFoi = r2.gravadas.length;
    expect([await limpaMosaicos(env), r2.gravadas.length]).toEqual([0, jaFoi]);
    await saveEvents(env, [{ ...(await getEvents(env, true))[0], fotosOcultas: [] }]);
    const em = async (/** @type {string} */ n) => (await pede(`/galeria/turma/mosaico/${m.v}/${n}`)).status;
    expect([await em(`${ult}-0-0`), await em(`${ult}-1-0`), (await (await pede(`/galeria/turma/mosaico/${m.v}/c0`)).json())[0]]).toEqual([404, 200, 0]);
  });

  it('publicar de novo apaga o antigo; tirar do ar e excluir o projeto também', async () => {
    db.sqlite.prepare('UPDATE foto_previa SET dados = ?').run(JSON.stringify(Object.fromEntries(FOTOS.map(id => [id, 'YWJj']))));
    const poe = () => pede('/api/mosaico?slug=turma', { metodo: 'POST', dono: true, corpo: corpo() }), chaves = () => [...r2.objetos.keys()].filter(k => k.startsWith('mosaico/'));
    await poe();
    const primeira = chaves();
    await poe();
    expect([chaves().length, chaves().some(k => primeira.includes(k))]).toEqual([2, false]);
    expect((await pede('/api/mosaico?slug=turma', { metodo: 'DELETE', dono: true })).status).toBe(200);
    expect([chaves(), (await getEvents(env, true))[0].mosaico]).toEqual([[], undefined]);
    await poe();
    await pede('/api/events/1', { metodo: 'DELETE', dono: true });
    expect(chaves()).toEqual([]);
  });

  it('sem mosaico, quem visita volta ao álbum, e o dono vê onde montar', async () => {
    const v = await pede('/galeria/turma/mosaico');
    expect([v.status, v.headers.get('Location')]).toEqual([302, '/galeria/turma']);
    const h = await (await pede('/galeria/turma/mosaico', { dono: true })).text();
    expect([h.includes('id="mt-arquivo"'), h.includes('id="ms-dados"')]).toEqual([true, false]);
  });

  it('álbum que o público não vê não entrega pedaço nenhum', async () => {
    db.sqlite.prepare('UPDATE foto_previa SET dados = ?').run(JSON.stringify(Object.fromEntries(FOTOS.map(id => [id, 'YWJj']))));
    const { mosaico: m } = await (await pede('/api/mosaico?slug=turma', { metodo: 'POST', dono: true, corpo: corpo() })).json(), ev = (await getEvents(env, true))[0];
    for (const mais of [{ comingSoon: true }, { accessType: 'family' }]) {
      await saveEvents(env, [{ ...ev, ...mais }]);
      for (const c of ['', `/${m.v}/0-0-0`, `/${m.v}/c0`, `/${m.v}/cartao`, `/${m.v}/indice`]) expect([c, (await pede(`/galeria/turma/mosaico${c}`)).status]).not.toEqual([c, 200]);
    }
  });
});

describe('o pacote que o servidor aceita', () => {
  const podem = new Set(FOTOS);
  it('o certo passa', () => { expect(confereMosaico(corpo(), podem)).toMatchObject({ info: { colunas: 24, fotos: 300, vezes: 2, tipo: 'image/webp' } }); });
  it.each(/** @type {[string, (c: any) => void][]} */ ([
    ['grade que não fecha', c => { c.colunas = 25; }], ['tipo que não é imagem', c => { c.tipo = 'text/html'; }], ['célula com foto que não existe', c => { c.celas[3] = 300; }], ['células a menos', c => { c.celas.pop(); }],
    ['tamanho negativo', c => { c.tamanhos[0] = -1; }], ['tamanhos que não somam o pacote', c => { c.tamanhos[0]++; }], ['id que não é do Drive', c => { c.fotos[0][0] = '../x'; }], ['endereço de evento com barra', c => { c.eventos[0][0] = '/mal'; }], ['foto de fora do álbum', c => { c.fotos[0][0] = 'OUTRA_FOTO_000001'; }],
  ]))('%s é recusado', (_n, mexe) => { expect(confereMosaico(corpo(mexe), podem)).toHaveProperty('erro'); });
  it('cortado no meio do envio é recusado', () => { for (const c of [1, 50, 5000]) expect(confereMosaico(corpo(() => {}, c), podem)).toHaveProperty('erro'); expect(confereMosaico(new Uint8Array(2), podem)).toHaveProperty('erro'); });
});
