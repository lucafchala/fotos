/* global ReadableStream, TransformStream */
// A foto baixada sai sem a posição (GPS) de onde foi tirada (6.35.0). O que falha calado
// aqui: um arquivo que passa sem ser limpo (chegou num pedaço só, a tabela está noutro
// lugar), e um byte fora do lugar, que estraga a imagem.
//
// Os dois arquivos foram escritos por codificadores de verdade (libjpeg e libheif), com
// uma posição INVENTADA, no meio do Atlântico. Na revisão de 26/12/2026 o resultado foi
// lido de volta por outro programa (Pillow): GPS vazio, câmera e data no lugar, pixels iguais.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { apagaPosicaoDoTiff, apagaPosicaoDoXmp, formatoComPosicao, semPosicao, COMECO_MAX } from '../src/sem-posicao.js';
import { comDataDoDownload, CABECALHO_MAX } from '../src/data-download.js';
import { limpaCacheDrive } from '../src/drive.js';
import { saveEvents } from '../src/projetos.js';
import { stripImageMetadata } from '../src/metadados.js';
import { withDurableObjects } from './helpers/do.js';

const HEIC = Uint8Array.from(Buffer.from(
  'AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAAgdtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAAEZpbG9jAAAAAERAAAMAAQAAAAACKwABAAAAAAAAAD0AAgAAAA' +
  'ACaAABAAAAAAAAAVoAAwAAAAADwgABAAAAAAAAAWIAAABiaWluZgAAAAAAAwAAABVpbmZlAgAAAAABAABodmMxAAAAABVpbmZlAgAAAQACAABFeGlmAAAAACppbmZlAgAAAQADAABtaW1lAGFwcGxp' +
  'Y2F0aW9uL3JkZit4bWwAAAAAAA5waXRtAAAAAAABAAAA/GlwcnAAAADcaXBjbwAAAHVodmNDAQNwAAAAkAAAAAAAHvAA/P34+AAADwNgAAEAGEABDAH//wNwAAADAJAAAAMAAAMAHroCQGEAAQApQg' +
  'EBA3AAAAMAkAAAAwAAAwAeoCCBBZbqrprm4CGgwIAAAAyAAAADAIRiAAEABkQBwXPBiQAAABNjb2xybmNseAABAA0ABoAAAAAUaXNwZQAAAAAAAABAAAAAQAAAAChjbGFwAAAAEAAAAAEAAAAQAAAA' +
  'Af///9AAAAAC////0AAAAAIAAAAQcGl4aQAAAAADCAgIAAAAGGlwbWEAAAAAAAAAAQABBYECAwWEAAAAKGlyZWYAAAAAAAAADmNkc2MAAgABAAEAAAAOY2RzYwADAAEAAQAAAwFtZGF0AAAAOSgBrw' +
  'tIXDiQ9f6nzRsAbfd4h0ydXyd1FCDp3USXiq2E6MXVTyiCnTvrWYZ9H7d0gLn9+deQtKMq5gAAAAZFeGlmAABNTQAqAAAACAAFAQ8AAgAAAAsAAABKARAAAgAAABEAAABVATIAAgAAABQAAABmh2kA' +
  'BAAAAAEAAAB6iCUABAAAAAEAAAC3AAAAAEZhYnJpY2FudGUAQ2VsdWxhciBkZSBUZXN0ZQAyMDI2OjEyOjA1IDIxOjMwOjAwAAACkAMAAgAAABQAAACUpDQAAgAAAA8AAACoMjAyNjoxMjowNSAyMT' +
  'ozMDowMABMZW50ZSBkZSBUZXN0ZQAABwAAAAEAAAAEAgMAAAABAAIAAAACUwAAAAACAAUAAAADAAABDQADAAIAAAACVwAAAAAEAAUAAAADAAABJQAGAAUAAAABAAABPQAdAAIAAAALAAABRQAAAAwA' +
  'AAABAAAAIgAAAAEAABYuAAAAZAAAABQAAAABAAAAHgAAAAEAABDhAAAAZAAAHeYAAAAKMjAyNjoxMjowNQA8eDp4bXBtZXRhIHhtbG5zOng9ImFkb2JlOm5zOm1ldGEvIj48cmRmOlJERiB4bWxucz' +
  'pyZGY9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMiPjxyZGY6RGVzY3JpcHRpb24geG1sbnM6ZXhpZj0iaHR0cDovL25zLmFkb2JlLmNvbS9leGlmLzEuMC8iIHht' +
  'bG5zOnhtcD0iaHR0cDovL25zLmFkb2JlLmNvbS94YXAvMS4wLyIgZXhpZjpHUFNMYXRpdHVkZT0iMTIsMzQuOTQ2M1MiIHhtcDpDcmVhdG9yVG9vbD0iQXBwIGRlIFRlc3RlIj48ZXhpZjpHUFNMb2' +
  '5naXR1ZGU+MjAsMzAuNzIwMVc8L2V4aWY6R1BTTG9uZ2l0dWRlPjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4=', 'base64'));
const JPEG = Uint8Array.from(Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/4QFYRXhpZgAATU0AKgAAAAgABQEPAAIAAAALAAAASgEQAAIAAAARAAAAVQEyAAIAAAAUAAAAZodpAAQAAAABAAAAeoglAAQAAAABAAAAtwAAAABGYWJyaWNhbn' +
  'RlAENlbHVsYXIgZGUgVGVzdGUAMjAyNjoxMjowNSAyMTozMDowMAAAApADAAIAAAAUAAAAlKQ0AAIAAAAPAAAAqDIwMjY6MTI6MDUgMjE6MzA6MDAATGVudGUgZGUgVGVzdGUAAAcAAAABAAAABAID' +
  'AAAAAQACAAAAAlMAAAAAAgAFAAAAAwAAAQ0AAwACAAAAAlcAAAAABAAFAAAAAwAAASUABgAFAAAAAQAAAT0AHQACAAAACwAAAUUAAAAMAAAAAQAAACIAAAABAAAWLgAAAGQAAAAUAAAAAQAAAB4AAA' +
  'ABAAAQ4QAAAGQAAB3mAAAACjIwMjY6MTI6MDUA/+EBgWh0dHA6Ly9ucy5hZG9iZS5jb20veGFwLzEuMC8APHg6eG1wbWV0YSB4bWxuczp4PSJhZG9iZTpuczptZXRhLyI+PHJkZjpSREYgeG1sbnM6' +
  'cmRmPSJodHRwOi8vd3d3LnczLm9yZy8xOTk5LzAyLzIyLXJkZi1zeW50YXgtbnMjIj48cmRmOkRlc2NyaXB0aW9uIHhtbG5zOmV4aWY9Imh0dHA6Ly9ucy5hZG9iZS5jb20vZXhpZi8xLjAvIiB4bW' +
  'xuczp4bXA9Imh0dHA6Ly9ucy5hZG9iZS5jb20veGFwLzEuMC8iIGV4aWY6R1BTTGF0aXR1ZGU9IjEyLDM0Ljk0NjNTIiB4bXA6Q3JlYXRvclRvb2w9IkFwcCBkZSBUZXN0ZSI+PGV4aWY6R1BTTG9u' +
  'Z2l0dWRlPjIwLDMwLjcyMDFXPC9leGlmOkdQU0xvbmdpdHVkZT48L3JkZjpEZXNjcmlwdGlvbj48L3JkZjpSREY+PC94OnhtcG1ldGE+/9sAQwAEAwMDAwIEAwMDBAQEBQYKBgYFBQYMCAkHCg4MDw' +
  '4ODA0NDxEWEw8QFRENDRMaExUXGBkZGQ8SGx0bGB0WGBkY/9sAQwEEBAQGBQYLBgYLGBANEBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgY/8AAEQgACAAI' +
  'AwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKC' +
  'kqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5' +
  '+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OT' +
  'pDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/aAAwDAQAC' +
  'EQMRAD8A88/fHwv/AAfat3vv8r+Wc/jiiiiv0XCTtz6dT80lKx//2Q==', 'base64'));

/** @param {Uint8Array} b */
const texto = b => Buffer.from(b).toString('latin1');
// 34 minutos e 56,78 segundos, como o EXIF os guarda; e a mesma latitude no XMP.
const NO_EXIF = '\0\0\0\x22\0\0\0\x01\0\0\x16\x2e\0\0\0\x64', NO_XMP = ['12,34.9463S', '20,30.7201W'];
const FICA = ['Celular de Teste', 'Lente de Teste', 'App de Teste'];
const temPosicao = (/** @type {Uint8Array} */ b) => [NO_EXIF, ...NO_XMP].filter(t => texto(b).includes(t));

/** O arquivo chegando em pedaços de `n` bytes. @param {Uint8Array} b @param {number} n */
const fluxo = (b, n) => { let i = 0; return new ReadableStream({ pull(c) { if (i >= b.length) c.close(); else { c.enqueue(b.slice(i, i + n)); i += n; } } }); };
/** @param {ReadableStream<Uint8Array>} s */
const junta = async s => new Uint8Array(await new Response(s).arrayBuffer());

describe('HEIC', () => {
  it('a posição some do EXIF e do XMP; o resto do arquivo é byte a byte o mesmo', async () => {
    expect(temPosicao(HEIC)).toHaveLength(3);
    const limpo = await junta(await semPosicao(fluxo(HEIC, 500), 'heif'));
    expect(limpo).toHaveLength(HEIC.length);
    expect(temPosicao(limpo)).toEqual([]);
    for (const t of FICA) expect(texto(limpo), t).toContain(t);
    // Só mudam bytes dentro dos dois itens de metadado: antes deles e depois, nada.
    const mudou = [...HEIC.keys()].filter(i => HEIC[i] !== limpo[i]);
    const [exif, xmp] = [texto(HEIC).indexOf('MM\0*'), texto(HEIC).indexOf('<x:xmpmeta')];
    expect(Math.min(exif, xmp)).toBeGreaterThan(0);
    expect(mudou.every(i => (i > exif && i < exif + 700) || (i > xmp && i < xmp + 700))).toBe(true);
  });

  it.each([1, 7, 64, 333, 1315, 5000])('chegando em pedaços de %i bytes, dá no mesmo', async n => {
    expect(await junta(await semPosicao(fluxo(HEIC, n), 'heif'))).toEqual(await junta(await semPosicao(fluxo(HEIC, 500), 'heif')));
  });

  it('num pedaço só, maior que o teto do começo, também é limpo', async () => {
    // Uma caixa "free" no fim, que todo leitor pula.
    const folga = COMECO_MAX + 10_000, grande = new Uint8Array(HEIC.length + folga);
    grande.set(HEIC);
    new DataView(grande.buffer).setUint32(HEIC.length, folga);
    grande.set([0x66, 0x72, 0x65, 0x65], HEIC.length + 4);
    const limpo = await junta(await semPosicao(fluxo(grande, grande.length), 'heif'));
    expect(limpo).toHaveLength(grande.length);
    expect(temPosicao(limpo)).toEqual([]);
  });

  it('EXIF que não dá para ler sai inteiro: não dá para dizer que está sem a posição', async () => {
    const torto = HEIC.slice();
    torto.set([0x58, 0x58], texto(HEIC).indexOf('MM\0*'));
    const limpo = await junta(await semPosicao(fluxo(torto, 500), 'heif'));
    expect(limpo).toHaveLength(HEIC.length);
    expect(temPosicao(limpo)).toEqual([]);
    expect(texto(limpo)).not.toContain('Lente de Teste');
  });

  it('o que não é HEIC, ou acaba no meio, passa como veio, sem travar', async () => {
    const outro = Uint8Array.from({ length: 5000 }, (_, i) => (i * 7) & 255);
    expect(await junta(await semPosicao(fluxo(outro, 999), 'heif'))).toEqual(outro);
    expect(await junta(await semPosicao(fluxo(new Uint8Array(0), 10), 'heif'))).toHaveLength(0);
    // Cortado logo depois da posição: o que não foi conferido inteiro não sai.
    const cortado = HEIC.slice(0, texto(HEIC).indexOf(NO_EXIF) + 30);
    expect(temPosicao(cortado)).toEqual([NO_EXIF]);
    expect(temPosicao(await junta(await semPosicao(fluxo(cortado, 100), 'heif')))).toEqual([]);
  });

  it('a limpeza do anexo do pedido de remoção continua tirando tudo', () => {
    const r = stripImageMetadata(Buffer.from(HEIC).toString('base64'));
    expect(r).toMatchObject({ stripped: true, format: 'heic' });
    const limpo = texto(Uint8Array.from(Buffer.from(r.base64, 'base64')));
    for (const t of [NO_EXIF, ...NO_XMP, ...FICA]) expect(limpo).not.toContain(t);
  });
});

describe('JPEG', () => {
  it('a posição some junto com a troca da data; a câmera fica', async () => {
    expect(temPosicao(JPEG)).toHaveLength(3);
    const { corpo, extra } = await comDataDoDownload(fluxo(JPEG, 400), new Date('2026-12-26T12:00:00Z'));
    const limpo = await junta(corpo);
    expect(limpo).toHaveLength(JPEG.length + extra);
    expect(temPosicao(limpo)).toEqual([]);
    for (const t of [...FICA, '2026:12:26 09:00:00']) expect(texto(limpo), t).toContain(t);
  });

  it('cabeçalho maior que o teto: a posição está no começo dele, e sai igual', async () => {
    // Segmentos APP9 de sobra entre os metadados e a imagem.
    const sos = texto(JPEG).indexOf('\xff\xdb'), seg = new Uint8Array(65535 + 2);
    seg.set([0xff, 0xe9, 0xff, 0xff]);
    const n = Math.ceil(CABECALHO_MAX / seg.length) + 2, grande = new Uint8Array(JPEG.length + n * seg.length);
    grande.set(JPEG.subarray(0, sos));
    for (let i = 0; i < n; i++) grande.set(seg, sos + i * seg.length);
    grande.set(JPEG.subarray(sos), sos + n * seg.length);
    const { corpo, extra } = await comDataDoDownload(fluxo(grande, 65536));
    expect(extra).toBe(0);
    const limpo = await junta(corpo);
    expect(limpo).toHaveLength(grande.length);
    expect(temPosicao(limpo)).toEqual([]);
  });
});

/** Um TIFF com a câmera no IFD0 e a posição num bloco à parte. @param {boolean} le */
function tiff(le, { proximo = 0 } = {}) {
  const b = new Uint8Array(200), v = new DataView(b.buffer);
  const campo = (/** @type {number} */ i, /** @type {number} */ tag, /** @type {number} */ tipo, /** @type {number} */ n, /** @type {number} */ valor) => { v.setUint16(i, tag, le); v.setUint16(i + 2, tipo, le); v.setUint32(i + 4, n, le); v.setUint32(i + 8, valor, le); };
  b.set(le ? [0x49, 0x49] : [0x4d, 0x4d]);
  v.setUint16(2, 42, le); v.setUint32(4, 8, le);
  v.setUint16(8, 2, le);
  campo(10, 0x0110, 2, 8, 120); campo(22, 0x8825, 4, 1, 50);
  v.setUint32(34, proximo, le);
  v.setUint16(50, 2, le);
  campo(52, 1, 2, 2, 0x53000000); campo(64, 2, 5, 3, 140);
  b.set(Buffer.from('Camera1\0'), 120);
  for (let i = 0; i < 6; i++) v.setUint32(140 + i * 4, 11 + i, le);
  // Vizinhos dos dois blocos: qualquer byte a mais apagado aparece.
  b.fill(0xbb, 80, 120);
  b.fill(0xaa, 164);
  return b;
}

describe('formatos feitos de TIFF', () => {
  it.each([[true, 'little-endian'], [false, 'big-endian']])('%s (%s): o bloco fica vazio e válido, e nada em volta muda', async le => {
    const antes = tiff(le), limpo = await junta(await semPosicao(fluxo(antes, 33), 'tiff')), v = new DataView(limpo.buffer);
    expect([v.getUint16(50, le), v.getUint32(52, le)]).toEqual([0, 0]);
    expect([...limpo.subarray(50, 80), ...limpo.subarray(140, 164)].every(x => x === 0)).toBe(true);
    expect(limpo.subarray(0, 50)).toEqual(antes.subarray(0, 50));
    expect(limpo.subarray(80, 140)).toEqual(antes.subarray(80, 140));
    expect(limpo.subarray(164)).toEqual(antes.subarray(164));
  });

  it('arquivo que aponta em círculo ou para fora não trava nem escreve onde não deve', () => {
    const roda = tiff(true, { proximo: 8 });
    expect(apagaPosicaoDoTiff(roda, 0, roda.length)).toBe(true);
    const fora = tiff(true);
    new DataView(fora.buffer).setUint32(30, 5000, true);
    const copia = fora.slice();
    expect(apagaPosicaoDoTiff(fora, 0, fora.length)).toBe(true);
    expect(fora).toEqual(copia);
    expect(apagaPosicaoDoTiff(new Uint8Array(50), 0, 50)).toBe(false);
  });
});

it('no XMP saem os campos exif:GPS, nas duas formas, com o mesmo tamanho', () => {
  const antes = 'a exif:GPSLatitude="12,34.9S" xmp:Rating="5"><exif:GPSAltitude>765/1</exif:GPSAltitude><exif:FNumber>28/10</exif:FNumber>';
  const b = Uint8Array.from(Buffer.from(antes));
  apagaPosicaoDoXmp(b, 0, b.length);
  expect(texto(b)).toBe('a exif:GPSLatitude="        " xmp:Rating="5"><exif:GPSAltitude>     </exif:GPSAltitude><exif:FNumber>28/10</exif:FNumber>');
});

it.each([
  ['image/heif', 'a.HEIC', 'heif'], ['application/octet-stream', 'IMG_1.heic', 'heif'], ['image/avif', 'a', 'heif'], ['image/x-adobe-dng', 'a.DNG', 'tiff'], ['image/x-canon-cr2', 'a.cr2', 'tiff'], ['image/tiff', 'a.tif', 'tiff'],
  ['image/png', 'a.png', ''], ['video/quicktime', 'a.heic', ''], ['image/jpeg', 'a.jpg', ''],
])('%s, %s: %s', (tipo, nome, formato) => expect(formatoComPosicao(tipo, nome)).toBe(formato));

describe('o download da galeria', () => {
  const SITE = 'https://fotos.lucafchala.com', RAIZ = 'RAIZ_PASTA_0001';
  /** @type {any} */
  let env;
  beforeEach(async () => {
    limpaCacheDrive();
    const arquivos = /** @type {Record<string, [string, string, Uint8Array]>} */ ({ FOTO_HEIC_00001: ['a.HEIC', 'image/heif', HEIC], FOTO_JPEG_00001: ['b.jpg', 'image/jpeg', JPEG] });
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ i) => {
      const u = new URL(typeof i === 'string' ? i : i.url);
      if (u.pathname === '/drive/v3/files') return Response.json({ files: Object.entries(arquivos).map(([id, [name, mimeType, b]]) => ({ id, name, mimeType, size: String(b.length), imageMediaMetadata: { width: 16, height: 16 } })) });
      const a = arquivos[u.pathname.split('/').pop() || ''];
      return a ? new Response(a[2], { headers: { 'Content-Type': a[1], 'Content-Length': String(a[2].length) } }) : new Response('x', { status: 599 });
    }));
    const store = new Map();
    env = withDurableObjects({ GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste', FOTOS: { async get(/** @type {string} */ k) { return store.get(k) ?? null; }, async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); }, async delete() {}, async list() { return { keys: [], list_complete: true, cursor: null }; } } });
    await saveEvents(env, /** @type {any[]} */ ([{ id: '1', slug: 'festa', title: 'Festa', accessType: 'public', visible: true, driveUrl: `https://drive.google.com/drive/folders/${RAIZ}` }]));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it.each([['FOTO_HEIC_00001', HEIC], ['FOTO_JPEG_00001', JPEG]])('%s sai sem a posição, com o tamanho certo', async (id, original) => {
    const r = await worker.fetch(new Request(`${SITE}/galeria/festa/baixar/${id}?v=max`, { headers: { 'CF-Connecting-IP': '203.0.113.9' } }), env, /** @type {any} */ ({ waitUntil() {} }));
    expect(r.status).toBe(200);
    const b = new Uint8Array(await r.arrayBuffer());
    expect(temPosicao(b)).toEqual([]);
    for (const t of FICA) expect(texto(b), t).toContain(t);
    expect(Number(r.headers.get('Content-Length'))).toBe(b.length);
    expect(b.length).toBeGreaterThanOrEqual(original.length);
  });

  // No Workers, o corpo feito em JS sai sem Content-Length se o tamanho não for declarado.
  it.each([['FOTO_HEIC_00001', ''], ['FOTO_JPEG_00001', ''], ['FOTO_JPEG_00001', 'gzip']])('%s (%s): o tamanho declarado é o do que sai', async (id, comprimido) => {
    /** @type {number[]} */
    const declarados = [];
    vi.stubGlobal('FixedLengthStream', class extends TransformStream { constructor(/** @type {number} */ n) { super(); declarados.push(n); } });
    if (comprimido) {
      const google = globalThis.fetch;
      vi.stubGlobal('fetch', async (/** @type {any} */ i) => { const r = await google(i); r.headers.set('Content-Encoding', comprimido); return r; });
    }
    const r = await worker.fetch(new Request(`${SITE}/galeria/festa/baixar/${id}?v=max`, { headers: { 'CF-Connecting-IP': '203.0.113.9' } }), env, /** @type {any} */ ({ waitUntil() {} }));
    const b = await r.arrayBuffer();
    // Comprimido no caminho, o tamanho anunciado é outro: não se declara nada.
    expect(declarados).toEqual(comprimido ? [] : [b.byteLength]);
  });
});
