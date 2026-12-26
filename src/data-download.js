/* global ReadableStream, FixedLengthStream */
// A foto baixada entra no rolo do celular no DIA DO DOWNLOAD (02/12/2026,
// pedido do dono). O Fotos do iPhone e o Google Fotos põem a foto na data de
// captura que vem no EXIF: uma foto de 2023 baixada hoje ia parar lá atrás,
// "na pqp da galeria", e o print (que nasce com a data de hoje) ganhava.
//
// O que muda: os campos de data, no lugar, com o MESMO tamanho, e a posição (GPS),
// que sai (src/sem-posicao.js). O resto do arquivo (câmera, lente, exposição, autor,
// copyright, perfil de cor, miniatura, a imagem) passa byte a byte.
//  - EXIF: DateTime (0x0132), DateTimeOriginal (0x9003), DateTimeDigitized
//    (0x9004) e, se existirem, OffsetTime* (0x9010-0x9012).
//  - XMP: xmp:CreateDate, xmp:ModifyDate, exif:DateTimeOriginal,
//    exif:DateTimeDigitized, photoshop:DateCreated, tiff:DateTime.
// Só JPEG. Em HEIC e RAW só a posição sai; PNG e vídeo passam como vieram. A hora é a de Brasília
// (o Brasil não tem horário de verão desde 2019).
//
// A data de captura original não se perde (02/12/2026, pedido do dono): vai
// num comentário do JPEG (segmento COM, que Lightroom, exiftool e os
// programas de metadados mostram como "Comment"), logo depois dos segmentos
// APP. É o único acréscimo: o arquivo cresce o tamanho do comentário (~150
// bytes) e o Content-Length acompanha. A data original segue também no Drive e
// na galeria.

import { apagaPosicaoDoTiff, apagaPosicaoDoXmp } from './sem-posicao.js';

/** Teto do cabeçalho lido antes de liberar o fluxo (EXIF e XMP vêm no começo). */
export const CABECALHO_MAX = 1 << 20;
const FUSO_MIN = -180;
const FUSO_TXT = '-03:00';

/** @param {number} n */
const dois = n => String(n).padStart(2, '0');

/**
 * A data do download em Brasília, nos dois formatos usados.
 * @param {Date} agora
 */
export function dataDoDownload(agora) {
  const d = new Date(agora.getTime() + FUSO_MIN * 60000);
  const ano = String(d.getUTCFullYear()).padStart(4, '0');
  const dia = `${dois(d.getUTCMonth() + 1)}-${dois(d.getUTCDate())}`;
  const hora = `${dois(d.getUTCHours())}:${dois(d.getUTCMinutes())}:${dois(d.getUTCSeconds())}`;
  const u = agora;
  const utc = `${String(u.getUTCFullYear()).padStart(4, '0')}-${dois(u.getUTCMonth() + 1)}-${dois(u.getUTCDate())}T${dois(u.getUTCHours())}:${dois(u.getUTCMinutes())}:${dois(u.getUTCSeconds())}`;
  return {
    /** "YYYY:MM:DD HH:MM:SS" (EXIF) */
    exif: `${ano}:${dia.replace('-', ':')} ${hora}`,
    /** "YYYY-MM-DDTHH:MM:SS" em Brasília (XMP com fuso ou sem fuso) */
    local: `${ano}-${dia}T${hora}`,
    /** a mesma hora em UTC (XMP terminado em Z) */
    utc,
  };
}

/** @param {Uint8Array} b @param {number} i @param {string} s */
function escreve(b, i, s) {
  for (let k = 0; k < s.length; k++) b[i + k] = s.charCodeAt(k);
}

/**
 * Troca as datas do EXIF dentro do segmento APP1 (TIFF de `t0` a `fim`).
 * @param {Uint8Array} b
 * @param {number} t0
 * @param {number} fim
 * @param {ReturnType<typeof dataDoDownload>} q
 * @param {Original} orig a data de antes, guardada para o comentário
 */
function trocaExif(b, t0, fim, q, orig) {
  if (t0 + 8 > fim) return 0;
  const le = b[t0] === 0x49 && b[t0 + 1] === 0x49;
  if (!le && !(b[t0] === 0x4d && b[t0 + 1] === 0x4d)) return 0;
  const le19 = (/** @type {number} */ v, /** @type {number} */ n) => { let t = ''; for (let k = 0; k < n; k++) t += String.fromCharCode(b[v + k]); return t; };
  const u16 = (/** @type {number} */ i) => (le ? b[i] | (b[i + 1] << 8) : (b[i] << 8) | b[i + 1]);
  const u32 = (/** @type {number} */ i) => (le
    ? (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0
    : ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0);
  let trocas = 0;
  /** @param {number} off @param {boolean} exifIfd */
  const ifd = (off, exifIfd) => {
    const p = t0 + off;
    if (off < 8 || p + 2 > fim) return;
    const n = u16(p);
    for (let k = 0; k < n; k++) {
      const e = p + 2 + k * 12;
      if (e + 12 > fim) return;
      const tag = u16(e);
      const tipo = u16(e + 2);
      const cont = u32(e + 4);
      if (tag === 0x8769 && !exifIfd) { ifd(u32(e + 8), true); continue; }
      if (tipo !== 2) continue;
      const data = tag === 0x0132 || (exifIfd && (tag === 0x9003 || tag === 0x9004));
      const fuso = exifIfd && tag >= 0x9010 && tag <= 0x9012;
      if (data && cont >= 19 && cont > 4) {
        const v = t0 + u32(e + 8);
        if (v >= t0 && v + 19 <= fim) {
          if (tag === 0x9003) orig.exif = le19(v, 19);
          else if (tag === 0x0132) orig.exifDt = le19(v, 19);
          escreve(b, v, q.exif);
          trocas++;
        }
      } else if (fuso && cont >= 6 && cont > 4) {
        const v = t0 + u32(e + 8);
        if (v >= t0 && v + 6 <= fim) {
          if (tag === 0x9011) orig.fuso = le19(v, 6);
          escreve(b, v, FUSO_TXT);
          trocas++;
        }
      }
    }
  };
  ifd(u32(t0 + 4), false);
  return trocas;
}

const XMP_DATAS = /(xmp:CreateDate|xmp:ModifyDate|exif:DateTimeOriginal|exif:DateTimeDigitized|photoshop:DateCreated|tiff:DateTime)(="|>)(\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?)((?:[.,]\d+)?)(Z|[+-]\d{2}:?\d{2})?/g;

/**
 * Troca as datas do XMP, com o mesmo número de caracteres de cada valor.
 * @param {Uint8Array} b
 * @param {number} ini
 * @param {number} fim
 * @param {ReturnType<typeof dataDoDownload>} q
 * @param {Original} orig
 */
function trocaXmp(b, ini, fim, q, orig) {
  let txt = '';
  for (let i = ini; i < fim; i++) txt += String.fromCharCode(b[i]);
  let trocas = 0;
  XMP_DATAS.lastIndex = 0;
  let m;
  while ((m = XMP_DATAS.exec(txt))) {
    const [, nome, sep, valor, fracao, fuso] = m;
    if (!orig.xmp && nome !== 'xmp:ModifyDate' && nome !== 'tiff:DateTime') orig.xmp = valor + (fracao || '') + (fuso || '');
    let pos = ini + m.index + nome.length + sep.length;
    // Terminado em Z: hora UTC. Com fuso: Brasília e o fuso dela (se couber).
    // Sem fuso: Brasília.
    const base = (fuso === 'Z' ? q.utc : q.local).slice(0, valor.length);
    escreve(b, pos, base);
    pos += valor.length;
    if (fracao) { escreve(b, pos + 1, '0'.repeat(fracao.length - 1)); pos += fracao.length; }
    if (fuso && fuso !== 'Z') escreve(b, pos, fuso.length === 6 ? FUSO_TXT : FUSO_TXT.replace(':', ''));
    trocas++;
  }
  return trocas;
}

const XMP_NS = 'http://ns.adobe.com/xap/1.0/\0';

/**
 * Onde acaba o cabeçalho de metadados do JPEG em `b` (até o SOS), -1 se
 * faltam bytes para saber, ou -2 se não é um JPEG que dê para ler.
 * @param {Uint8Array} b
 * @param {number} n bytes válidos em b
 */
export function fimDoCabecalho(b, n) {
  if (n < 2) return -1;
  if (b[0] !== 0xff || b[1] !== 0xd8) return -2;
  let i = 2;
  for (;;) {
    if (i + 4 > n) return -1;
    if (b[i] !== 0xff) return -2;
    const marca = b[i + 1];
    if (marca === 0xff) { i++; continue; }
    if (marca === 0xda || marca === 0xd9) return i;
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2) return -2;
    i += 2 + len;
    if (i > n) return -1;
  }
}

/** @typedef {{ exif?: string, exifDt?: string, fuso?: string, xmp?: string }} Original */

/**
 * O texto do comentário com a data original, só com caracteres de data
 * (nada do arquivo entra cru). Sem data nenhuma no arquivo: ''.
 * @param {Original} o
 */
export function textoDaOriginal(o) {
  const limpa = (/** @type {string | undefined} */ t) => (t && /^[0-9:T .,+\-Z]+$/.test(t) ? t.trim() : '');
  const exif = limpa(o.exif) || limpa(o.exifDt);
  const fuso = limpa(o.fuso);
  const data = exif ? exif + (fuso ? ' ' + fuso : '') : limpa(o.xmp);
  if (!data) return '';
  return `Data original da foto: ${data}. O download em fotos.lucafchala.com troca a data da foto pela do dia em que ela foi baixada.`;
}

/**
 * Troca as datas no cabeçalho (b[0..fim)), no lugar. Devolve quantos campos,
 * a data de antes e onde entra o comentário (depois dos segmentos APP do
 * começo: o EXIF continua logo depois do SOI/JFIF, como os leitores esperam).
 * @param {Uint8Array} b
 * @param {number} fim
 * @param {Date} agora
 */
export function trocaDatasNoCabecalho(b, fim, agora) {
  const q = dataDoDownload(agora);
  /** @type {Original} */
  const original = {};
  let trocas = 0;
  let i = 2;
  let insere = 2;
  let soApp = true;
  let mpf = false;
  while (i + 4 <= fim) {
    const marca = b[i + 1];
    if (marca === 0xff) { i++; continue; }
    const len = (b[i + 2] << 8) | b[i + 3];
    const ini = i + 4;
    const fimSeg = Math.min(i + 2 + len, fim);
    if (marca === 0xe1) {
      if (fimSeg - ini > 6 && b[ini] === 0x45 && b[ini + 1] === 0x78 && b[ini + 2] === 0x69 && b[ini + 3] === 0x66 && b[ini + 4] === 0 && b[ini + 5] === 0) {
        trocas += trocaExif(b, ini + 6, fimSeg, q, original);
        apagaPosicaoDoTiff(b, ini + 6, fimSeg);
      } else {
        let ns = true;
        for (let k = 0; k < XMP_NS.length && ns; k++) ns = b[ini + k] === XMP_NS.charCodeAt(k);
        if (ns) trocas += trocaXmp(b, ini + XMP_NS.length, fimSeg, q, original);
        apagaPosicaoDoXmp(b, ini, fimSeg);
      }
    }
    // APP2 "MPF": o índice das imagens múltiplas (Ultra HDR) aponta por posição.
    if (marca === 0xe2 && String.fromCharCode(...b.subarray(ini, Math.min(ini + 4, fimSeg))) === 'MPF\0') mpf = true;
    i += 2 + len;
    if (soApp && marca >= 0xe0 && marca <= 0xef) insere = Math.min(i, fim);
    else soApp = false;
  }
  return { trocas, original, insere, mpf };
}

/**
 * O segmento COM (0xFFFE) com o texto, em ASCII.
 * @param {string} texto
 */
export function segmentoComentario(texto) {
  const n = texto.length + 2;
  const seg = new Uint8Array(2 + n);
  seg[0] = 0xff; seg[1] = 0xfe; seg[2] = n >> 8; seg[3] = n & 255;
  escreve(seg, 4, texto);
  return seg;
}

/**
 * O corpo do download com a data do dia nas fotos JPEG. Lê o começo do fluxo
 * até o fim dos metadados (no máximo CABECALHO_MAX), troca as datas, põe o
 * comentário com a data original e segue com o resto sem tocar. Não sendo
 * JPEG legível, devolve os bytes como vieram. `extra`: quantos bytes o
 * arquivo ganhou (o comentário), para o Content-Length.
 * @param {ReadableStream<Uint8Array>} corpo
 * @param {Date} [agora]
 * @returns {Promise<{ corpo: ReadableStream<Uint8Array>, extra: number }>}
 */
export async function comDataDoDownload(corpo, agora = new Date()) {
  const leitor = corpo.getReader();
  let buf = new Uint8Array(0);
  let fim = -1;
  let acabou = false;
  while (fim === -1 && buf.length < CABECALHO_MAX) {
    const { done, value } = await leitor.read();
    if (done) { acabou = true; break; }
    const novo = new Uint8Array(buf.length + value.length);
    novo.set(buf);
    novo.set(value, buf.length);
    buf = novo;
    fim = fimDoCabecalho(buf, buf.length);
  }
  /** @type {Uint8Array[]} */
  let cabeca = buf.length ? [buf] : [];
  let extra = 0;
  // Cabeçalho maior que o teto: o EXIF vem no começo dele, e a posição sai igual.
  const ate = fim === -1 && !acabou ? buf.length : fim;
  if (ate > 0) {
    try {
      const { original, insere, mpf } = trocaDatasNoCabecalho(buf, ate, agora);
      // Com MPF nada é inserido: empurraria a segunda imagem (o HDR).
      const texto = mpf || fim < 0 ? '' : textoDaOriginal(original);
      if (texto) {
        const com = segmentoComentario(texto);
        cabeca = [buf.subarray(0, insere), com, buf.subarray(insere)];
        extra = com.length;
      }
    } catch { /* cabeçalho estranho: os bytes seguem como vieram */ }
  }
  let i = 0;
  const saida = new ReadableStream({
    async pull(ctrl) {
      if (i < cabeca.length) { ctrl.enqueue(cabeca[i++]); return; }
      if (acabou) { ctrl.close(); return; }
      const { done, value } = await leitor.read();
      if (done) ctrl.close(); else ctrl.enqueue(value);
    },
    cancel(motivo) {
      return leitor.cancel(motivo);
    },
  });
  return { corpo: saida, extra };
}

/**
 * O corpo com o tamanho declarado (6.35.1). O Workers manda um fluxo feito em JS sem
 * Content-Length, mesmo com o cabeçalho posto: o navegador não mostrava quanto falta, e
 * um arquivo cortado no meio era salvo como se estivesse inteiro. Com o tamanho, o corte
 * vira erro de download.
 * @param {ReadableStream<Uint8Array>} corpo
 * @param {number} bytes o tamanho exato; 0 se não se sabe
 * @returns {ReadableStream<Uint8Array>}
 */
export function comTamanho(corpo, bytes) {
  if (!(bytes > 0) || typeof FixedLengthStream === 'undefined') return corpo;
  const { readable, writable } = new FixedLengthStream(bytes);
  // O erro chega a quem lê pelo próprio fluxo; aqui só não pode ficar solto.
  corpo.pipeTo(writable).catch(() => {});
  return readable;
}

/**
 * Vale trocar a data deste download? Só foto JPEG (pelo tipo ou pelo nome).
 * @param {string} tipo Content-Type
 * @param {string} nome nome do arquivo no Drive
 */
export function ehJpeg(tipo, nome) {
  return tipo === 'image/jpeg' || tipo === 'image/jpg' || (/\.jpe?g$/i.test(nome || '') && !/^(video|audio)\//.test(tipo));
}
