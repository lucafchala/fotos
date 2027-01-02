// Que foto vai em cada célula do mosaico. Compara as cores (6 × 4 pontos de cada foto, tirados da
// prévia borrada, contra 6 × 4 da foto da turma), dá a cada célula a melhor foto ainda livre, e
// depois melhora o conjunto por trocas: a primeira distribuição deixa o pior para as últimas.

import { pontosDoBorrao } from '../../borrao.js';
import { recorte } from '../../mosaico-regras.js';

export const FX = 6, FY = 4, PONTOS = FX * FY, K = PONTOS * 3;
/** Peso de cada cor (o olho vê mais o verde), da média e do desenho dentro da célula. */
const COR = [0.9, 1.3, 0.7], SOMA_COR = 2.9, MEDIA = 0.55, DESENHO = 0.45;

/** As cores de uma foto na célula, a partir da prévia borrada dela. @param {ArrayLike<number>} hash @param {number} proporcao @param {Float32Array} para @param {number} i onde começa */
export function coresDaFoto(hash, proporcao, para, i) {
  const { w, h, rgb } = pontosDoBorrao(hash, 24), r = recorte(proporcao);
  for (let y = 0; y < FY; y++) for (let x = 0; x < FX; x++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (const [a, b] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      const px = Math.min(w - 1, Math.floor((r.x + r.w * (x + a) / FX) * w)), py = Math.min(h - 1, Math.floor((r.y + r.h * (y + b) / FY) * h));
      s += rgb[(py * w + px) * 3 + c];
    }
    para[i + (y * FX + x) * 3 + c] = s / 4;
  }
}

/** Separa a cor média do desenho. @param {Float32Array} cores n × K @returns {{ n: number, media: Float32Array, desenho: Float32Array, luz: Float32Array }} */
function separa(cores) {
  const n = cores.length / K, media = new Float32Array(n * 3), desenho = new Float32Array(n * K), luz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < K; k++) media[i * 3 + k % 3] += cores[i * K + k] / PONTOS;
    for (let k = 0; k < K; k++) desenho[i * K + k] = cores[i * K + k] - media[i * 3 + k % 3];
    for (let c = 0; c < 3; c++) luz[i] += COR[c] * media[i * 3 + c] / SOMA_COR;
  }
  return { n, media, desenho, luz };
}

/**
 * @param {Float32Array} coresDasFotos n × K (coresDaFoto)
 * @param {Float32Array} coresDoAlvo colunas × linhas × K, célula por célula
 * @param {{ colunas: number, vezes: number, trocas?: number, sorte?: () => number, aoAndar?: (fracao: number) => void }} o
 *   `vezes`: quantas cada foto pode aparecer; `aoAndar` é chamada a cada pedaço, para a tela não travar
 * @returns {Promise<Int32Array>} a foto de cada célula
 */
export async function encaixa(coresDasFotos, coresDoAlvo, { colunas, vezes, trocas = 400, sorte = Math.random, aoAndar }) {
  const F = separa(coresDasFotos), A = separa(coresDoAlvo), nF = F.n, nC = A.n;
  /** Quanto a foto p destoa da célula c; desiste ao passar de `teto`. @param {number} c @param {number} p @param {number} teto */
  const custo = (c, p, teto) => {
    let s = 0;
    for (let q = 0; q < 3; q++) { const d = A.media[c * 3 + q] - F.media[p * 3 + q]; s += COR[q] * d * d; }
    s *= MEDIA * PONTOS;
    const a = c * K, f = p * K;
    for (let k = 0; k < K && s < teto; k += 3) {
      const r = A.desenho[a + k] - F.desenho[f + k], g = A.desenho[a + k + 1] - F.desenho[f + k + 1], b = A.desenho[a + k + 2] - F.desenho[f + k + 2];
      s += DESENHO * (COR[0] * r * r + COR[1] * g * g + COR[2] * b * b);
    }
    return s;
  };
  const de = new Int32Array(nC).fill(-1), usos = new Uint16Array(nF);
  /** A mesma foto a menos de sete células daqui? @param {number} c @param {number} p */
  const perto = (c, p) => {
    if (vezes < 2) return false;
    const x = c % colunas, y = Math.floor(c / colunas), linhas = nC / colunas;
    for (let j = Math.max(0, y - 6); j <= Math.min(linhas - 1, y + 6); j++) for (let i = Math.max(0, x - 6); i <= Math.min(colunas - 1, x + 6); i++) if (de[j * colunas + i] === p && j * colunas + i !== c) return true;
    return false;
  };

  // As fotos em ordem de luz, numa lista de que as já gastas vão saindo. A diferença de luz dá um
  // custo mínimo: procura-se da mais parecida para fora, até nem esse mínimo valer a pena.
  const ordem = Int32Array.from({ length: nF }, (_, i) => i).sort((a, b) => F.luz[a] - F.luz[b]);
  const antes = Int32Array.from({ length: nF + 2 }, (_, i) => i - 1), depois = Int32Array.from({ length: nF + 2 }, (_, i) => i + 1);
  /** Quantas fotos são mais escuras que isto. @param {number} luz */
  const lugar = luz => { let a = 0, b = nF; while (a < b) { const m = (a + b) >> 1; if (F.luz[ordem[m]] < luz) a = m + 1; else b = m; } return a; };
  const minimo = (/** @type {number} */ c, /** @type {number} */ p) => { const d = A.luz[c] - F.luz[p]; return MEDIA * PONTOS * SOMA_COR * d * d; };
  /** Quanto a célula tem de desenho: as mais difíceis escolhem primeiro. */
  const detalhe = new Float32Array(nC);
  for (let c = 0; c < nC; c++) for (let k = 0; k < K; k++) detalhe[c] += A.desenho[c * K + k] ** 2;
  const fila = Int32Array.from({ length: nC }, (_, i) => i).sort((a, b) => detalhe[b] - detalhe[a]);
  let folga = Date.now();
  const respira = async (/** @type {number} */ fracao) => { if (Date.now() - folga < 40) return; if (aoAndar) aoAndar(fracao); await new Promise(ok => setTimeout(ok)); folga = Date.now(); };
  for (let n = 0; n < nC; n++) {
    const c = fila[n], meio = lugar(A.luz[c]);
    let melhor = -1, menor = Infinity, longe = -1;
    // Posições 1 a nF na lista; 0 e nF + 1 são as pontas. Uma já retirada aponta para a viva mais próxima.
    let e = meio, d = meio + 1;
    while (e > 0 && depois[antes[e]] !== e) e = antes[e];
    while (d <= nF && antes[depois[d]] !== d) d = depois[d];
    while (e > 0 || d <= nF) {
      const pe = e > 0 ? ordem[e - 1] : -1, pd = d <= nF ? ordem[d - 1] : -1;
      const me = pe < 0 ? Infinity : minimo(c, pe), md = pd < 0 ? Infinity : minimo(c, pd);
      if (Math.min(me, md) >= menor) break;
      const p = me <= md ? pe : pd;
      if (p === pe) e = antes[e]; else d = depois[d];
      const s = custo(c, p, menor);
      if (s >= menor) continue;
      if (perto(c, p)) { if (longe < 0) longe = p; continue; }
      menor = s;
      melhor = p;
    }
    if (melhor < 0) melhor = longe;
    de[c] = melhor;
    if (++usos[melhor] >= vezes) { const q = posicao(melhor); depois[antes[q]] = depois[q]; antes[depois[q]] = antes[q]; }
    if (n % 32 === 0) await respira(n / nC * 0.6);
  }

  // Trocas: uma célula experimenta a foto que tem a luz dela, esteja livre ou em outra célula.
  /** @type {Map<number, number>} */
  const celaDe = new Map();
  for (let c = 0; c < nC; c++) celaDe.set(de[c], c);
  const total = nC * trocas, alcance = Math.max(20, nF * 0.06);
  for (let n = 0; n < total; n++) {
    const a = Math.floor(sorte() * nC), i = Math.round(lugar(A.luz[a]) + (sorte() + sorte() - 1) * alcance);
    if (i < 0 || i >= nF) continue;
    const p = ordem[i], q = de[a];
    if (p === q) continue;
    const atual = custo(a, q, Infinity), novo = custo(a, p, Infinity), b = celaDe.get(p);
    if (usos[p] < vezes) {
      if (novo < atual && !perto(a, p)) { de[a] = p; usos[p]++; usos[q]--; if (celaDe.get(q) === a) celaDe.delete(q); celaDe.set(p, a); }
    } else if (b !== undefined && de[b] === p && novo + custo(b, q, Infinity) < atual + custo(b, p, Infinity)) {
      de[a] = p;
      de[b] = q;
      if (perto(a, p) || perto(b, q)) { de[a] = q; de[b] = p; } else { celaDe.set(p, a); celaDe.set(q, b); }
    }
    if (n % 2048 === 0) await respira(0.6 + n / total * 0.4);
  }
  return de;

  /** O lugar de uma foto na lista (1 a nF). @param {number} p */
  function posicao(p) {
    let i = lugar(F.luz[p]);
    while (ordem[i] !== p) i++;
    return i + 1;
  }
}

/** O quanto o mosaico destoa da foto da turma: menor é melhor. Para os testes e para comparar ajustes. @param {Float32Array} coresDasFotos @param {Float32Array} coresDoAlvo @param {Int32Array} de */
export function erroDoEncaixe(coresDasFotos, coresDoAlvo, de) {
  let s = 0;
  for (let c = 0; c < de.length; c++) for (let k = 0; k < K; k++) s += (coresDoAlvo[c * K + k] - coresDasFotos[de[c] * K + k]) ** 2;
  return Math.sqrt(s / de.length / K);
}
