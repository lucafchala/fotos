// A prévia borrada, no que o servidor e o navegador fazem igual: virar fundo de CSS e conferir
// que os dois falam da mesma lista de fotos. Quem calcula é src/previa-borrada.js.

/** @type {Map<number, Float32Array[]>} */
const tabelas = new Map();
/** cos(π/n · c · (x + ½)) para c de 0 a 6. @param {number} n */
function cossenos(n) {
  let t = tabelas.get(n);
  if (!t) tabelas.set(n, t = Array.from({ length: 7 }, (_, c) => Float32Array.from({ length: n }, (__, x) => Math.cos(Math.PI / n * c * (x + 0.5)))));
  return t;
}

/**
 * Os pontos de um ThumbHash (sem transparência) num quadro de `lado`. É a conta do `thumbHashToRGBA`
 * da biblioteca, com os cossenos em tabela: a grade desenha várias por quadro, e no celular lento
 * cada uma levava 1,3 ms. tests/previa-borrada.test.js compara as duas.
 * @param {ArrayLike<number>} hash @param {number} lado pontos no lado maior
 */
export function pontosDoBorrao(hash, lado) {
  const a = hash[0] | hash[1] << 8 | hash[2] << 16, b = hash[3] | hash[4] << 8, deitada = b >> 15;
  const nx = deitada ? 7 : b & 7, ny = deitada ? b & 7 : 7;
  const w = Math.max(1, Math.round(nx > ny ? lado : lado * nx / ny)), h = Math.max(1, Math.round(nx > ny ? lado * ny / nx : lado));
  const cx = cossenos(w), cy = cossenos(h);
  let k = 0;
  /** Um canal: o valor médio e as ondas somadas. @param {number} media @param {number} escala @param {number} mx @param {number} my */
  const canal = (media, escala, mx, my) => {
    const c = new Float32Array(w * h).fill(media);
    for (let v = 0; v < my; v++) for (let u = v ? 0 : 1; u * my < mx * (my - v); u++, k++) {
      const f = ((hash[5 + (k >> 1)] >> ((k & 1) << 2) & 15) / 7.5 - 1) * escala * 2, ux = cx[u], vy = cy[v];
      for (let y = 0, i = 0; y < h; y++) for (let x = 0, fy = f * vy[y]; x < w; x++, i++) c[i] += fy * ux[x];
    }
    return c;
  };
  const l = canal((a & 63) / 63, (a >> 18 & 31) / 31, Math.max(3, nx), Math.max(3, ny));
  const p = canal((a >> 6 & 63) / 31.5 - 1, (b >> 3 & 63) / 63 * 1.25, 3, 3), q = canal((a >> 12 & 63) / 31.5 - 1, (b >> 9 & 63) / 63 * 1.25, 3, 3);
  const rgb = new Uint8ClampedArray(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const azul = l[i] - 2 / 3 * p[i], vermelho = (3 * l[i] - azul + q[i]) / 2;
    rgb[i * 3] = 255 * vermelho;
    rgb[i * 3 + 1] = 255 * (vermelho - q[i]);
    rgb[i * 3 + 2] = 255 * azul;
  }
  return { w, h, rgb };
}

/**
 * O borrão como `background-image`: um BMP de poucos pontos, que o navegador amplia suavizando.
 * @param {ArrayLike<number>} hash o ThumbHash @param {number} [lado] pontos no lado maior
 */
export function borraoEmCss(hash, lado = 16) {
  const { w, h, rgb } = pontosDoBorrao(hash, lado), linha = (w * 3 + 3) & ~3;
  const b = new Uint8Array(54 + linha * h), v = new DataView(b.buffer);
  v.setUint16(0, 0x424d); // "BM"
  v.setUint32(2, b.length, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, w, true);
  v.setInt32(22, h, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  // Azul, verde, vermelho, de baixo para cima.
  for (let y = 0, i = 0; y < h; y++) for (let x = 0, o = 54 + (h - 1 - y) * linha; x < w; x++, i += 3, o += 3) {
    b[o] = rgb[i + 2];
    b[o + 1] = rgb[i + 1];
    b[o + 2] = rgb[i];
  }
  return `url("data:image/bmp;base64,${btoa(String.fromCharCode(...b))}")`;
}

/** @param {string} base64 */
export const bytesDoHash = base64 => Uint8Array.from(atob(base64), c => c.charCodeAt(0));

/** Uma soma (FNV-1a) dos ids, na ordem: listas diferentes dão somas diferentes. @param {string[]} ids */
export function somaDosIds(ids) {
  let s = 0x811c9dc5;
  for (const id of ids) for (let i = 0; i < id.length; i++) s = Math.imul(s ^ id.charCodeAt(i), 0x01000193);
  return s >>> 0;
}
