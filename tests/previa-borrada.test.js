// A prévia borrada (src/previa-borrada.js): o PNG lido sem biblioteca contra o que um codificador
// de verdade fez, o cron que calcula, e quem recebe o quê na página e no `?previas`.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import sharp from 'sharp';
import worker from '../src/index.js';
import { limpaCacheDrive } from '../src/drive.js';
import { saveEvents } from '../src/projetos.js';
import { rgbaToThumbHash, thumbHashToRGBA } from '../vendor/thumbhash/thumbhash.js';
import { borraoEmCss, bytesDoHash, pontosDoBorrao, somaDosIds } from '../src/borrao.js';
import { apagaPreviasSoltas, esquecePrevias, pontosDoPng, PREVIAS_POR_PASSADA, previasDoCron } from '../src/previa-borrada.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';

/** Uma foto de mentira, com cor e desenho diferentes a cada número. @param {number} i @param {number} [w] @param {number} [h] */
const foto = (i, w = 90, h = 60) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x2=".7" y2="1"><stop stop-color="hsl(${i * 47 % 360} 70% 70%)"/><stop offset="1" stop-color="hsl(${(i * 47 + 80) % 360} 60% 25%)"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><circle cx="${w * 0.7}" cy="${h * 0.4}" r="${h * 0.22}" fill="#fc8"/></svg>`));
const png = async (/** @type {number} */ i, /** @type {any} */ o = {}) => new Uint8Array(await foto(i, o.w, o.h).removeAlpha().png(o).toBuffer());

describe('o PNG lido sem biblioteca', () => {
  it.each([['deitada', {}], ['em pé', { w: 40, h: 90 }], ['com os cinco filtros', { adaptiveFiltering: true }], ['sem compressão', { compressionLevel: 0 }], ['com paleta', { palette: true, colours: 64 }]])('%s: os mesmos pontos do codificador', async (_n, o) => {
    const b = await png(3, o), p = /** @type {any} */ (await pontosDoPng(b));
    const certo = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([p.w, p.h]).toEqual([certo.info.width, certo.info.height]);
    expect(Buffer.from(p.rgba).equals(certo.data)).toBe(true);
  });
  it('em cinza e com transparência (que fica de fora)', async () => {
    const cinza = /** @type {any} */ (await pontosDoPng(new Uint8Array(await foto(1).greyscale().png().toBuffer())));
    expect([...cinza.rgba.slice(0, 3)]).toEqual([cinza.rgba[0], cinza.rgba[0], cinza.rgba[0]]);
    const vazado = /** @type {any} */ (await pontosDoPng(new Uint8Array(await sharp({ create: { width: 9, height: 9, channels: 4, background: { r: 200, g: 10, b: 10, alpha: 0.2 } } }).png().toBuffer())));
    expect(vazado.rgba[3]).toBe(255);
  });
  it('o que não é um PNG pequeno de 8 bits não vira prévia', async () => {
    const b = await png(1);
    for (const ruim of [new Uint8Array(0), new Uint8Array(200), new Uint8Array(await foto(1).jpeg().toBuffer()), await png(1, { w: 300, h: 200 }), await png(1, { progressive: true })]) expect(await pontosDoPng(ruim)).toBe(null);
    expect(await pontosDoPng(b.slice(0, b.length - 40)).catch(() => null)).toBe(null);
  });
});

describe('o desenho', () => {
  it('são os mesmos pontos da biblioteca, deitada, em pé e quadrada', async () => {
    for (const [i, w, h] of [[1, 90, 60], [2, 50, 80], [3, 70, 70], [4, 100, 24], [5, 20, 100]]) {
      const p = /** @type {any} */ (await pontosDoPng(await png(i, { w, h }))), hash = rgbaToThumbHash(p.w, p.h, p.rgba);
      const certo = thumbHashToRGBA(hash), meu = pontosDoBorrao(hash, 32);
      expect([meu.w, meu.h]).toEqual([certo.w, certo.h]);
      let pior = 0;
      for (let k = 0; k < certo.w * certo.h; k++) for (let c = 0; c < 3; c++) pior = Math.max(pior, Math.abs(certo.rgba[k * 4 + c] - meu.rgb[k * 3 + c]));
      expect(pior, `${w}×${h}`).toBeLessThanOrEqual(1);
    }
  });
  it('vira um BMP inteiro, que cabe no atributo style', async () => {
    const p = /** @type {any} */ (await pontosDoPng(await png(7))), css = borraoEmCss(rgbaToThumbHash(p.w, p.h, p.rgba), 10);
    const b = Buffer.from(/** @type {RegExpMatchArray} */ (css.match(/^url\("data:image\/bmp;base64,([A-Za-z0-9+/=]+)"\)$/))[1], 'base64');
    expect([b.toString('latin1', 0, 2), b.readUInt32LE(2), b.readInt32LE(18), b.readInt32LE(22)]).toEqual(['BM', b.length, 10, 7]);
    expect(css.length).toBeLessThan(450);
  });
});

/** @type {any} */ let db;
const lista = (/** @type {string[]} */ ids) => JSON.stringify({ secoes: [{ fotos: ids.map(id => [id, 3000, 2000, 'a.jpg', 1]) }] });
const guarda = (/** @type {string} */ chave, /** @type {string[]} */ ids, hash = 'h1', em = '2027-01-01T00:00:00Z') => db.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?) ON CONFLICT(chave) DO UPDATE SET hash = excluded.hash, dados = excluded.dados').run(chave, 'festa', 'x', hash, em, lista(ids));
const linha = (/** @type {string} */ chave) => { const r = db.sqlite.prepare('SELECT lista, dados FROM foto_previa WHERE chave = ?').get(chave); return r && { lista: r.lista, dados: JSON.parse(r.dados) }; };
const ids = (/** @type {number} */ n, letra = 'A') => Array.from({ length: n }, (_, i) => `FOTO_${letra}_${String(i).padStart(5, '0')}`);
const umPng = await png(5);
const google = (/** @type {(id: string, n: number) => Response | null} */ outra = () => null) => { const pedidos = /** @type {string[]} */ ([]); const f = /** @type {any} */ (async (/** @type {string} */ u) => { const id = /** @type {RegExpMatchArray} */ (u.match(/\/d\/([^=]+)=s32-rp$/))[1]; pedidos.push(id); return outra(id, pedidos.length) || new Response(umPng); }); return { f, pedidos }; };

describe('o cron', () => {
  beforeEach(() => { db = d1Sqlite(); esquecePrevias(); });
  const passa = (/** @type {any} */ f) => previasDoCron({ CONSENT_DB: db }, f);

  it('calcula a pasta inteira em passadas, uma pasta por vez, e depois não pede mais nada', async () => {
    guarda('PASTA_GRANDE', ids(PREVIAS_POR_PASSADA + 10));
    guarda('PASTA_PEQUENA', ids(3, 'B'), 'h2', '2026-01-01T00:00:00Z');
    guarda('c:INDICE', ids(2, 'C'));
    const g = google();
    expect(await passa(g.f)).toEqual({ feitas: PREVIAS_POR_PASSADA, faltam: 10 });
    expect(linha('PASTA_GRANDE')?.lista).toBe('');
    expect(await passa(g.f)).toEqual({ feitas: 10, faltam: 0 });
    expect(linha('PASTA_GRANDE')?.lista).toBe('h1');
    expect(await passa(g.f)).toEqual({ feitas: 3, faltam: 0 });
    expect(await passa(g.f)).toBe(null);
    expect(new Set(g.pedidos).size).toBe(PREVIAS_POR_PASSADA + 13);
    const hash = bytesDoHash(linha('PASTA_PEQUENA')?.dados.FOTO_B_00000);
    expect([hash.length > 15, hash.length < 30]).toEqual([true, true]);
  });

  it('foto nova entra, foto que saiu da pasta sai, e as outras não são pedidas de novo', async () => {
    guarda('P', ids(4));
    await passa(google().f);
    guarda('P', [...ids(4).slice(1), 'FOTO_NOVA_0001'], 'h9');
    const g = google();
    expect(await passa(g.f)).toEqual({ feitas: 1, faltam: 0 });
    expect(g.pedidos).toEqual(['FOTO_NOVA_0001']);
    expect(Object.keys(linha('P')?.dados).sort()).toEqual([...ids(4).slice(1), 'FOTO_NOVA_0001'].sort());
  });

  it('o Google pediu calma: para na hora, guarda o que fez e continua na próxima', async () => {
    guarda('P', ids(60));
    const g = google((_id, n) => (n > 12 ? new Response('', { status: 429 }) : null));
    const r = /** @type {any} */ (await passa(g.f));
    expect(r.feitas).toBe(12);
    expect(g.pedidos.length).toBeLessThan(20);
    expect(linha('P')?.lista).toBe('');
    expect(await passa(google().f)).toEqual({ feitas: 48, faltam: 0 });
  });

  it('foto sem prévia no Google é tentada três vezes, e não trava a fila', async () => {
    guarda('P', ids(3));
    const semA1 = () => google(id => (id === 'FOTO_A_00001' ? new Response('', { status: 404 }) : null));
    expect(await passa(semA1().f)).toEqual({ feitas: 3, faltam: 1 });
    expect(await passa(semA1().f)).toEqual({ feitas: 1, faltam: 1 });
    expect(await passa(semA1().f)).toEqual({ feitas: 1, faltam: 0 });
    expect(await passa(semA1().f)).toBe(null);
  });

  it('fotos que nunca respondem (erro 500, demora) não seguram as outras pastas para sempre', async () => {
    guarda('P', ids(8));
    guarda('Q', ids(2, 'B'), 'h2', '2026-01-01T00:00:00Z');
    // Seis de oito dão erro, sempre: sozinhas na fila, pareceriam o Google fora do ar.
    const ruim = () => google(id => { if (!id.startsWith('FOTO_A_') || Number(id.slice(-1)) < 2) return null; if (id.endsWith('5')) throw new TypeError('rede'); return new Response('', { status: 500 }); });
    expect(await passa(ruim().f)).toEqual({ feitas: 2, faltam: 6 });
    let n = 1;
    while (!linha('Q') && n < 40) { await passa(ruim().f); n++; }
    expect([n <= 26, linha('P')?.lista, linha('Q')?.lista]).toEqual([true, 'h1', 'h2']);
  });

  it('o Google fora do ar: para depois de poucas, e as fotos voltam a ser tentadas', async () => {
    guarda('P', ids(60));
    const g = google(() => new Response('', { status: 503 }));
    expect(await passa(g.f)).toEqual({ feitas: 0, faltam: 60 });
    expect(g.pedidos.length).toBeLessThan(12);
    expect(await passa(google().f)).toEqual({ feitas: 60, faltam: 0 });
  });

  it('a prévia de pasta que saiu do site some na faxina do dia', async () => {
    guarda('P', ids(1));
    guarda('Q', ids(1, 'B'));
    await passa(google().f);
    await passa(google().f);
    db.sqlite.prepare("DELETE FROM galeria_snapshot WHERE chave = 'Q'").run();
    await apagaPreviasSoltas({ CONSENT_DB: db });
    expect([!!linha('P'), !!linha('Q')]).toEqual([true, false]);
  });

  it('sem D1, não faz nada', async () => { expect(await previasDoCron({}, google().f)).toBe(null); });
});

describe('a página e o resto delas', () => {
  const RAIZ = 'RAIZPREVIA_PASTA01', SITE = 'https://fotos.lucafchala.com', TODAS = ids(60);
  const EVENTO = { id: '1', slug: 'festa', title: 'Festa', accessType: 'public', visible: true, driveUrl: `https://drive.google.com/drive/folders/${RAIZ}` };
  /** @type {any} */ let env;
  const kv = () => { const m = new Map(); return { async get(/** @type {string} */ k) { return m.has(k) ? m.get(k) : null; }, async put(/** @type {string} */ k, /** @type {any} */ v) { m.set(k, v); }, async delete(/** @type {string} */ k) { m.delete(k); }, async list() { return { keys: [], list_complete: true, cursor: null }; } }; };
  /** @param {string} caminho */
  const abre = async caminho => { const tarefas = /** @type {Promise<any>[]} */ ([]); const r = await worker.fetch(new Request(SITE + caminho), env, /** @type {any} */ ({ waitUntil(/** @type {Promise<any>} */ p) { tarefas.push(p); }, passThroughOnException() {} })); await Promise.allSettled(tarefas); return r; };
  beforeEach(async () => {
    limpaCacheDrive();
    esquecePrevias();
    db = d1Sqlite();
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ i) => { const u = new URL(typeof i === 'string' ? i : i.url); if (u.pathname !== '/drive/v3/files') return new Response('', { status: 404 }); return Response.json({ files: (u.searchParams.get('q') || '').includes('folder') ? [] : TODAS.map(id => ({ id, name: `${id}.jpg`, mimeType: 'image/jpeg', size: '1000', imageMediaMetadata: { width: 3000, height: 2000, time: '2026:12:12 22:00:00' } })) }); }));
    env = withDurableObjects({ FOTOS: kv(), CONSENT_DB: db, GOOGLE_DRIVE_API_KEY: 'AIza', SIGNING_SECRET: 'segredo-de-teste-com-tamanho-bom-32' });
  });
  afterEach(() => vi.unstubAllGlobals());
  /** Abre (a lista vai para o D1), calcula e esquece a memória. @param {Record<string, any>} [mais] */
  const comPrevias = async (mais = {}) => { await saveEvents(env, [{ ...EVENTO, ...mais }]); await abre('/galeria/festa'); await previasDoCron(env, google().f); esquecePrevias(); };

  it('as primeiras vão na página, com o script; as outras, no ?previas, na mesma ordem', async () => {
    await comPrevias();
    const h = await (await abre('/galeria/festa')).text(), d = JSON.parse(/** @type {RegExpMatchArray} */ (h.match(/id="g-dados"[^>]*>(.*?)<\/script>/))[1]);
    expect([d.previas.length, d.previas.every(Boolean), d.previasMais]).toEqual([48, true, true]);
    expect(h).toMatch(/<script src="\/previa\.[0-9a-f]{10}\.js" nonce="[^"]+" defer><\/script>\s*<script src="\/galeria\./);
    const r = await abre('/galeria/festa?previas=x'), b = new Uint8Array(await r.arrayBuffer());
    expect([r.status, r.headers.get('Content-Type'), r.headers.get('Cache-Control')]).toEqual([200, 'application/octet-stream', 'private, max-age=3600']);
    expect(new DataView(b.buffer).getUint32(0)).toBe(somaDosIds(d.secoes.flatMap((/** @type {any} */ s) => s.fotos.map((/** @type {any} */ f) => f[0]))));
    const tamanhos = [];
    for (let i = 4; i < b.length; i += b[i] + 1) tamanhos.push(b[i]);
    expect([tamanhos.length, tamanhos.every(n => n > 15)]).toEqual([60, true]);
    expect([...b.subarray(5, 5 + b[4])]).toEqual([...bytesDoHash(d.previas[0])]);
  });

  it('foto oculta não leva prévia a ninguém, e a soma é a da lista sem ela', async () => {
    await comPrevias({ fotosOcultas: [TODAS[0]] });
    const b = new Uint8Array(await (await abre('/galeria/festa?previas=x')).arrayBuffer());
    expect(new DataView(b.buffer).getUint32(0)).toBe(somaDosIds(TODAS.slice(1)));
  });

  it('galeria que pede acesso: o ?previas responde com o mesmo portão da página', async () => {
    await comPrevias();
    await saveEvents(env, [{ ...EVENTO, accessType: 'family' }]);
    const r = await abre('/galeria/festa?previas=x');
    expect(r.headers.get('Content-Type') || '').not.toContain('octet-stream');
  });

  it('sem nenhuma calculada, a página sai como antes, sem o script', async () => {
    await saveEvents(env, [EVENTO]);
    const h = await (await abre('/galeria/festa')).text();
    expect(h).not.toContain('/previa.');
    expect(h).not.toContain('"previas"');
  });

  it('D1 lento não segura a página', async () => {
    await comPrevias();
    const de = db.prepare;
    db.prepare = (/** @type {string} */ sql) => (/FROM foto_previa/.test(sql) ? { bind: () => ({ first: () => new Promise(() => {}) }) } : de.call(db, sql));
    const t = Date.now(), h = await (await abre('/galeria/festa')).text();
    expect(Date.now() - t).toBeLessThan(1500);
    expect(h).toContain('id="g-dados"');
  });
});
