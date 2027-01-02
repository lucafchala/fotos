/* global ReadableStream, TransformStream */
// A foto baixada sai SEM a posição de onde foi tirada (6.35.0). O celular grava o GPS
// dentro do arquivo, e o download do original o entregava a qualquer visitante: numa
// foto de festa na casa de alguém, é o endereço de um menor.
//
// Só a posição sai. A câmera, a lente, a exposição, o autor, o perfil de cor e a imagem
// passam byte a byte. Tudo é apagado NO LUGAR, com o mesmo tamanho: nenhum outro ponto
// do arquivo muda de endereço, e o Content-Length vale.
//
// Onde ela mora:
//  - EXIF: o bloco apontado por 0x8825 (GPSInfo). Vira um bloco vazio e válido.
//  - XMP: os campos exif:GPS*. O valor vira espaços.
// JPEG (src/data-download.js chama as duas), HEIC/AVIF (o EXIF é um item no meio do
// arquivo) e os formatos feitos de TIFF (DNG do iPhone, CR2, NEF, ARW). As versões
// menores, de /f/, já vêm do Google sem ela.
//
// O arquivo no Drive continua com a posição: o site não escreve lá.

import { EXIF_VAZIO, metadadoNoComecoDoHeif } from './metadados.js';

/** Teto do começo do arquivo lido antes de liberar o fluxo. */
export const COMECO_MAX = 1 << 20;
/** Um item de metadado maior que isto não é EXIF nem XMP de foto. */
const ITEM_MAX = 4 << 20;
/** Bytes de cada tipo do TIFF, pelo número dele. */
const TAMANHO = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4];

/**
 * Apaga o bloco de GPS de um TIFF que começa em `t0`. Devolve false se não é um TIFF.
 * @param {Uint8Array} b
 * @param {number} t0
 * @param {number} fim
 */
export function apagaPosicaoDoTiff(b, t0, fim) {
  if (t0 < 0 || t0 + 8 > fim) return false;
  const le = b[t0] === 0x49 && b[t0 + 1] === 0x49;
  if (!le && !(b[t0] === 0x4d && b[t0 + 1] === 0x4d)) return false;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u16 = (/** @type {number} */ i) => v.getUint16(i, le), u32 = (/** @type {number} */ i) => v.getUint32(i, le);
  const cabe = (/** @type {number} */ i, /** @type {number} */ n) => i >= t0 && i + n <= fim;
  let p = t0 + u32(t0 + 4);
  // IFD0 e os seguintes (a miniatura); o teto é contra um arquivo que aponte em círculo.
  for (let volta = 0; volta < 8 && p > t0 && cabe(p, 2); volta++) {
    const n = u16(p);
    for (let k = 0; k < n && cabe(p + 2 + k * 12, 12); k++) {
      const e = p + 2 + k * 12;
      if (u16(e) !== 0x8825) continue;
      const g = t0 + u32(e + 8);
      if (!cabe(g, 2)) continue;
      const m = u16(g);
      for (let j = 0; j < m && cabe(g + 2 + j * 12, 12); j++) {
        const campo = g + 2 + j * 12, bytes = (TAMANHO[u16(campo + 2)] || 0) * u32(campo + 4);
        const valor = t0 + u32(campo + 8);
        if (bytes > 4 && cabe(valor, 1)) b.fill(0, valor, Math.min(valor + bytes, fim));
      }
      // Zero campos, sem bloco seguinte: um bloco de GPS vazio, que todo leitor aceita.
      b.fill(0, g, Math.min(g + 2 + m * 12 + 4, fim));
    }
    const prox = p + 2 + n * 12;
    p = cabe(prox, 4) && u32(prox) ? t0 + u32(prox) : 0;
  }
  return true;
}

/**
 * Apaga os valores de exif:GPS* de um XMP, nas duas formas (atributo e elemento).
 * @param {Uint8Array} b
 * @param {number} ini
 * @param {number} fim
 */
export function apagaPosicaoDoXmp(b, ini, fim) {
  let txt = '';
  for (let i = ini; i < fim; i++) txt += String.fromCharCode(b[i]);
  for (const m of txt.matchAll(/(exif:GPS\w+(?:="|>))([^"<]+)/g)) {
    const de = ini + m.index + m[1].length;
    b.fill(0x20, de, de + m[2].length);
  }
}

/** Um item de metadado do HEIC, inteiro. @param {Uint8Array} b @param {string} tipo */
function limpaItem(b, tipo) {
  if (tipo !== 'Exif') { apagaPosicaoDoXmp(b, 0, b.length); return; }
  // Os 4 primeiros bytes dizem quanto pular até o TIFF.
  const pula = b.length > 12 ? new DataView(b.buffer, b.byteOffset).getUint32(0) : 0;
  if (apagaPosicaoDoTiff(b, 4 + pula, b.length)) return;
  // Não deu para ler: não dá para dizer que está sem a posição. Sai o EXIF inteiro.
  b.fill(0);
  if (b.length >= EXIF_VAZIO.length) b.set(EXIF_VAZIO);
}

/**
 * Que tipo de arquivo é este, para saber onde a posição mora.
 * @param {string} tipo Content-Type
 * @param {string} nome nome do arquivo no Drive
 * @returns {'heif' | 'tiff' | ''} '' = JPEG (outro caminho) ou formato sem posição a tirar
 */
export function formatoComPosicao(tipo, nome) {
  if (/^(video|audio)\//.test(tipo)) return '';
  if (/^image\/(?:heic|heif|avif)/.test(tipo) || /\.(?:heic|heif|avif)$/i.test(nome || '')) return 'heif';
  return /^image\/(?:tiff|x-adobe-dng|x-canon-cr2|x-nikon-nef|x-sony-arw)/.test(tipo) || /\.(?:dng|cr2|nef|arw|tiff?)$/i.test(nome || '') ? 'tiff' : '';
}

/**
 * Lê o fluxo até `basta` aceitar o começo, ou até COMECO_MAX.
 * @param {ReadableStreamDefaultReader<Uint8Array>} leitor
 * @param {(b: Uint8Array) => boolean} basta
 */
async function leComeco(leitor, basta) {
  let buf = new Uint8Array(0);
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) return { buf, acabou: true };
    const novo = new Uint8Array(buf.length + value.length);
    novo.set(buf);
    novo.set(value, buf.length);
    buf = novo;
    // Conferir vem antes do teto: um pedaço só pode já passar dele.
    if (basta(buf) || buf.length >= COMECO_MAX) return { buf, acabou: false };
  }
}

/**
 * Deixa passar o fluxo, segurando só as faixas pedidas: cada uma é juntada, limpa e
 * solta. As faixas vêm em ordem e não se cruzam.
 * @param {{ de: number, ate: number, tipo: string }[]} faixas
 */
function segura(faixas) {
  let pos = 0, k = 0;
  /** @type {Uint8Array | null} */
  let guarda = null;
  return new TransformStream({
    transform(/** @type {Uint8Array} */ pedaco, ctrl) {
      let resto = pedaco;
      while (resto.length && k < faixas.length && pos + resto.length > faixas[k].de) {
        const f = faixas[k];
        if (pos < f.de) { ctrl.enqueue(resto.subarray(0, f.de - pos)); resto = resto.subarray(f.de - pos); pos = f.de; }
        if (!guarda) guarda = new Uint8Array(f.ate - f.de);
        const parte = resto.subarray(0, f.ate - pos);
        guarda.set(parte, pos - f.de);
        pos += parte.length;
        resto = resto.subarray(parte.length);
        if (pos === f.ate) { limpaItem(guarda, f.tipo); ctrl.enqueue(guarda); guarda = null; k++; }
      }
      if (resto.length) { ctrl.enqueue(resto); pos += resto.length; }
    },
    // O arquivo acabou no meio de uma faixa: ela não sai, porque não foi conferida.
    flush() { guarda = null; },
  });
}

/**
 * O corpo do download sem a posição, num HEIC/AVIF ou num formato feito de TIFF. O que
 * não der para ler passa como veio: o tamanho e a imagem são sempre os do arquivo.
 * @param {ReadableStream<Uint8Array>} corpo
 * @param {'heif' | 'tiff'} formato
 * @returns {Promise<ReadableStream<Uint8Array>>}
 */
export async function semPosicao(corpo, formato) {
  const leitor = corpo.getReader();
  /** @type {ReturnType<typeof metadadoNoComecoDoHeif>} */
  let achado = 'falta';
  const { buf, acabou } = await leComeco(leitor, b => formato === 'heif' && (achado = metadadoNoComecoDoHeif(b)) !== 'falta');
  if (formato === 'tiff') apagaPosicaoDoTiff(buf, 0, buf.length);
  let saiu = false;
  const inteiro = /** @type {ReadableStream<Uint8Array>} */ (new ReadableStream({
    async pull(ctrl) {
      if (!saiu) { saiu = true; if (buf.length) { ctrl.enqueue(buf); return; } }
      const { done, value } = acabou ? { done: true, value: undefined } : await leitor.read();
      if (done) ctrl.close(); else ctrl.enqueue(value);
    },
    cancel(motivo) { return leitor.cancel(motivo); },
  }));
  if (!Array.isArray(achado)) return inteiro;
  let livre = 0;
  const faixas = achado.map(([de, ate, tipo]) => ({ de, ate, tipo })).sort((a, b) => a.de - b.de)
    .filter(f => { const serve = f.de >= livre && f.ate > f.de && f.ate - f.de <= ITEM_MAX; if (serve) livre = f.ate; return serve; });
  return faixas.length ? inteiro.pipeThrough(segura(faixas)) : inteiro;
}
