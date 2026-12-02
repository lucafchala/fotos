/* global ReadableStream */
import { describe, expect, it } from 'vitest';
import { comDataDoDownload, dataDoDownload, ehJpeg, fimDoCabecalho, textoDaOriginal, trocaDatasNoCabecalho } from '../src/data-download.js';

// A foto baixada entra no rolo do celular no DIA DO DOWNLOAD (02/12/2026,
// pedido do dono): os campos de data mudam, no lugar; a data original vai num
// comentário do JPEG (segmento COM); o resto passa byte a byte.

const AGORA = new Date('2026-12-02T22:15:07Z'); // 19:15:07 em Brasília

/** Um JPEG mínimo: SOI, APP1 Exif (IFD0 + Exif IFD), APP1 XMP, SOS e dados. */
function jpeg({ le = true, xmp = '', semExifIfd = false } = {}) {
  const ascii = s => [...s].map(c => c.charCodeAt(0));
  const u16 = n => (le ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const u32 = n => (le ? [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24] : [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
  const D = '2023:07:12 14:33:21\0';
  const F = '+02:00\0';
  const MODELO = 'Canon EOS R6\0';
  // TIFF: cabeçalho (8) + IFD0 com 3 entradas (Modelo, DateTime, ExifIFD).
  const ifd0 = 8;
  const n0 = semExifIfd ? 2 : 3;
  const ifd0Tam = 2 + n0 * 12 + 4;
  const exifIfd = ifd0 + ifd0Tam;
  const n1 = 4; // DateTimeOriginal, DateTimeDigitized, OffsetTimeOriginal, ExposureTime (não-data)
  const exifTam = semExifIfd ? 0 : 2 + n1 * 12 + 4;
  let dados = exifIfd + exifTam;
  const valores = [];
  const poe = bytes => { const off = dados; valores.push(...bytes); dados += bytes.length; return off; };
  const offModelo = poe(ascii(MODELO));
  const offDt = poe(ascii(D));
  const offDto = poe(ascii(D));
  const offDtd = poe(ascii(D));
  const offFuso = poe(ascii(F));
  const ent = (tag, tipo, cont, val) => [...u16(tag), ...u16(tipo), ...u32(cont), ...u32(val)];
  const tiff = [
    ...(le ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(ifd0),
    ...u16(n0), ...ent(0x0110, 2, MODELO.length, offModelo), ...ent(0x0132, 2, 20, offDt),
    ...(semExifIfd ? [] : ent(0x8769, 4, 1, exifIfd)), ...u32(0),
    ...(semExifIfd ? [] : [...u16(n1), ...ent(0x9003, 2, 20, offDto), ...ent(0x9004, 2, 20, offDtd), ...ent(0x9011, 2, 7, offFuso), ...ent(0x829a, 5, 1, 0x1234), ...u32(0)]),
    ...valores,
  ];
  const exif = [...ascii('Exif\0\0'), ...tiff];
  const seg = (marca, corpo) => [0xff, marca, (corpo.length + 2) >> 8, (corpo.length + 2) & 255, ...corpo];
  const partes = [0xff, 0xd8, ...seg(0xe0, ascii('JFIF\0\x01\x01\0\0\x01\0\x01\0\0')), ...seg(0xe1, exif)];
  if (xmp) partes.push(...seg(0xe1, ascii('http://ns.adobe.com/xap/1.0/\0' + xmp)));
  partes.push(...seg(0xdb, Array.from({ length: 65 }, (_, i) => i)), 0xff, 0xda, 0, 8, 1, 1, 0, 0x3f, 0, 0x12, 0x34, 0x56, 0xff, 0xd9);
  return Uint8Array.from(partes);
}
const texto = b => String.fromCharCode(...b);
async function tudo(stream) {
  const r = new Response(stream);
  return new Uint8Array(await r.arrayBuffer());
}

describe('data do download na foto', () => {
  it('formatos: EXIF em Brasília, XMP local e UTC', () => {
    expect(dataDoDownload(AGORA)).toEqual({ exif: '2026:12:02 19:15:07', local: '2026-12-02T19:15:07', utc: '2026-12-02T22:15:07' });
    // Virada do dia: 01h UTC ainda é o dia anterior em Brasília.
    expect(dataDoDownload(new Date('2026-12-03T01:00:00Z')).exif).toBe('2026:12:02 22:00:00');
  });

  for (const le of [true, false]) {
    it(`EXIF ${le ? 'little' : 'big'}-endian: DateTime, Original, Digitized e o fuso mudam; o resto fica igual, mesmo tamanho`, () => {
      const antes = jpeg({ le });
      const b = antes.slice();
      const fim = fimDoCabecalho(b, b.length);
      expect(fim).toBeGreaterThan(0);
      expect(trocaDatasNoCabecalho(b, fim, AGORA).trocas).toBe(4);
      expect(b.length).toBe(antes.length);
      const t = texto(b);
      expect(t).not.toContain('2023:07:12');
      expect(t.split('2026:12:02 19:15:07').length - 1).toBe(3);
      expect(t).toContain('-03:00\0');
      expect(t).toContain('Canon EOS R6\0');
      // Byte a byte, só as posições das datas e do fuso mudaram.
      const diferentes = [...b].map((x, i) => (x !== antes[i] ? i : -1)).filter(i => i >= 0);
      expect(diferentes.length).toBeLessThanOrEqual(3 * 19 + 6);
      expect(texto(b.slice(fim))).toBe(texto(antes.slice(fim)));
    });
  }

  it('sem Exif IFD: troca só o DateTime do IFD0', () => {
    const b = jpeg({ semExifIfd: true });
    expect(trocaDatasNoCabecalho(b, fimDoCabecalho(b, b.length), AGORA).trocas).toBe(1);
    expect(texto(b)).toContain('2026:12:02 19:15:07');
  });

  it('XMP: cada data com o mesmo número de caracteres (Z em UTC, com fuso em Brasília, sem fuso em Brasília, só o dia)', () => {
    const xmp = '<x:xmpmeta><rdf:Description xmp:CreateDate="2023-07-12T14:33:21.45+02:00" xmp:ModifyDate="2024-01-02T03:04:05Z" photoshop:DateCreated="2023-07-12" xmp:MetadataDate="2024-01-02T03:04:05+01:00"><exif:DateTimeOriginal>2023-07-12T14:33:21</exif:DateTimeOriginal></rdf:Description></x:xmpmeta>';
    const antes = jpeg({ xmp });
    const b = antes.slice();
    expect(trocaDatasNoCabecalho(b, fimDoCabecalho(b, b.length), AGORA).trocas).toBe(4 + 4);
    expect(b.length).toBe(antes.length);
    const t = texto(b);
    expect(t).toContain('xmp:CreateDate="2026-12-02T19:15:07.00-03:00"');
    expect(t).toContain('xmp:ModifyDate="2026-12-02T22:15:07Z"');
    expect(t).toContain('photoshop:DateCreated="2026-12-02"');
    expect(t).toContain('<exif:DateTimeOriginal>2026-12-02T19:15:07</exif:DateTimeOriginal>');
    // MetadataDate não é data da foto: fica.
    expect(t).toContain('xmp:MetadataDate="2024-01-02T03:04:05+01:00"');
  });

  it('a data original: do EXIF com o fuso; sem EXIF, do XMP; sem nada, sem comentário', () => {
    const b = jpeg();
    expect(textoDaOriginal(trocaDatasNoCabecalho(b, fimDoCabecalho(b, b.length), AGORA).original)).toBe('Data original da foto: 2023:07:12 14:33:21 +02:00. O download em fotos.lucafchala.com troca a data da foto pela do dia em que ela foi baixada.');
    expect(textoDaOriginal({ xmp: '2023-07-12T14:33:21.45+02:00' })).toContain('Data original da foto: 2023-07-12T14:33:21.45+02:00.');
    expect(textoDaOriginal({})).toBe('');
    // Nada do arquivo entra cru no comentário: lixo no campo é ignorado.
    expect(textoDaOriginal({ exif: '<script>alert(1)</s' })).toBe('');
  });

  it('em fluxo, com o cabeçalho partido em pedaços de 7 bytes: datas trocadas, comentário com a original depois dos APP, o resto igual', async () => {
    const antes = jpeg({ xmp: '<a xmp:CreateDate="2023-07-12T14:33:21"/>' });
    const trocado = antes.slice();
    const { insere, original } = trocaDatasNoCabecalho(trocado, fimDoCabecalho(trocado, trocado.length), AGORA);
    const fonte = new ReadableStream({
      start(c) { for (let i = 0; i < antes.length; i += 7) c.enqueue(antes.slice(i, i + 7)); c.close(); },
    });
    const { corpo, extra } = await comDataDoDownload(fonte, AGORA);
    const saiu = await tudo(corpo);
    const com = textoDaOriginal(original);
    expect(extra).toBe(com.length + 4);
    expect(saiu.length).toBe(antes.length + extra);
    expect(saiu.slice(0, insere)).toEqual(trocado.slice(0, insere));
    expect([...saiu.slice(insere, insere + 4)]).toEqual([0xff, 0xfe, (com.length + 2) >> 8, (com.length + 2) & 255]);
    expect(texto(saiu.slice(insere + 4, insere + 4 + com.length))).toBe(com);
    expect(saiu.slice(insere + extra)).toEqual(trocado.slice(insere));
    // O comentário vem depois dos dois APP1 (EXIF e XMP), antes da tabela de quantização.
    expect([...saiu.slice(insere + extra, insere + extra + 2)]).toEqual([0xff, 0xdb]);
    // E o arquivo continua lendo como JPEG até o SOS.
    expect(fimDoCabecalho(saiu, saiu.length)).toBeGreaterThan(0);
  });

  it('o que não é JPEG passa intacto (todos os 256 valores), sem comentário', async () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    const { corpo, extra } = await comDataDoDownload(new Response(bytes).body, AGORA);
    expect(extra).toBe(0);
    expect(await tudo(corpo)).toEqual(bytes);
  });

  it('JPEG truncado ou estranho não quebra: os bytes saem como vieram', async () => {
    for (const b of [Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0x00]), Uint8Array.from([0xff, 0xd8, 0x12, 0x34, 0x56])]) {
      const { corpo, extra } = await comDataDoDownload(new Response(b).body, AGORA);
      expect(extra).toBe(0);
      expect(await tudo(corpo)).toEqual(b);
    }
  });

  it('ehJpeg: pelo tipo ou pela extensão; vídeo nunca', () => {
    expect(ehJpeg('image/jpeg', 'x')).toBe(true);
    expect(ehJpeg('application/octet-stream', 'IMG_1.JPG')).toBe(true);
    expect(ehJpeg('image/heic', 'IMG_1.HEIC')).toBe(false);
    expect(ehJpeg('video/mp4', 'x.jpg')).toBe(false);
  });
});
