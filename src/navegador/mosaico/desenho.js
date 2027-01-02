// O desenho do mosaico: cada célula puxada para a cor da foto da turma. De longe puxa mais, para a
// turma aparecer; de perto, quase nada, para as fotos ficarem como são.

import { pontosDoBorrao } from '../../borrao.js';
import { recorte } from '../../mosaico-regras.js';

/** Do nível mais fino para trás: quanto a cor média da célula anda até a da turma, e quanto da própria foto da turma aparece por cima. */
export const PUXA = [[0.35, 0.06], [0.5, 0.12], [0.62, 0.18], [0.7, 0.24]];
/** @param {number} k quantos níveis para trás do mais fino */
export const puxaDo = k => PUXA[Math.min(k, PUXA.length - 1)];

/** @param {number} w @param {number} h @returns {[HTMLCanvasElement, CanvasRenderingContext2D]} */
export function tela(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }))];
}

/**
 * Puxa as cores de um pedaço do mosaico, no lugar.
 * @param {Uint8ClampedArray} px RGBA do pedaço @param {Uint8ClampedArray} alvo RGBA da foto da turma no mesmo pedaço
 * @param {number} w @param {number} h @param {number} cw largura da célula @param {number} ch altura dela @param {readonly number[]} puxa
 */
export function puxaCores(px, alvo, w, h, cw, ch, [media, mistura]) {
  for (let cy = 0; cy < h; cy += ch) for (let cx = 0; cx < w; cx += cw) {
    const x1 = Math.min(w, Math.round(cx + cw)), y1 = Math.min(h, Math.round(cy + ch)), x0 = Math.round(cx), y0 = Math.round(cy), dif = [0, 0, 0], n = (x1 - x0) * (y1 - y0);
    if (!n) continue;
    for (let y = y0; y < y1; y++) for (let x = x0, i = (y * w + x0) * 4; x < x1; x++, i += 4) for (let q = 0; q < 3; q++) dif[q] += alvo[i + q] - px[i + q];
    for (let q = 0; q < 3; q++) dif[q] = dif[q] / n * media;
    for (let y = y0; y < y1; y++) for (let x = x0, i = (y * w + x0) * 4; x < x1; x++, i += 4) for (let q = 0; q < 3; q++) px[i + q] = (px[i + q] + dif[q]) * (1 - mistura) + alvo[i + q] * mistura;
  }
}

/** A célula desenhada só com a prévia borrada: para ver na hora, e no lugar de foto que não veio. @param {ArrayLike<number>} hash @param {number} proporcao @param {CanvasRenderingContext2D} em @param {number} x @param {number} y @param {number} w @param {number} h */
export function desenhaBorrao(hash, proporcao, em, x, y, w, h) {
  const b = pontosDoBorrao(hash, 24), [c, t] = tela(b.w, b.h), d = t.createImageData(b.w, b.h), r = recorte(proporcao);
  for (let i = 0; i < b.w * b.h; i++) { d.data[i * 4] = b.rgb[i * 3]; d.data[i * 4 + 1] = b.rgb[i * 3 + 1]; d.data[i * 4 + 2] = b.rgb[i * 3 + 2]; d.data[i * 4 + 3] = 255; }
  t.putImageData(d, 0, 0);
  em.drawImage(c, r.x * b.w, r.y * b.h, r.w * b.w, r.h * b.h, x, y, w, h);
}

/** @param {ImageBitmap} im @param {CanvasRenderingContext2D} em @param {number} x @param {number} y @param {number} w @param {number} h */
export function desenhaFoto(im, em, x, y, w, h) {
  const r = recorte(im.width / im.height);
  em.drawImage(im, r.x * im.width, r.y * im.height, r.w * im.width, r.h * im.height, x, y, w, h);
}

/** @param {HTMLCanvasElement} c @param {string} tipo @param {number} qualidade @returns {Promise<Blob>} */
export const emBlob = (c, tipo, qualidade) => new Promise((ok, falha) => c.toBlob(b => (b ? ok(b) : falha(new Error('o navegador não fez a imagem'))), tipo, qualidade));
