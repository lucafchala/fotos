// O que o servidor, a página do mosaico e quem o monta precisam dizer igual: o formato das
// células, o recorte de cada foto e os níveis de zoom (src/mosaico.js, src/navegador/mosaico/).

/** As células são deitadas, 3 por 2, como 4 em cada 5 fotos do álbum. */
export const CELA_PROPORCAO = 1.5;
/** O nível mais fino guardado: cada célula com 72 × 48 pontos. De mais perto, a foto vem do álbum. */
export const CELA_L = 72;
export const CELA_A = 48;
/** O lado de um ladrilho, em todo nível. No mais fino cabem 4 × 6 células; no de trás, 8 × 12. */
export const LADRILHO = 288;
/** Um bloco é um ladrilho do segundo nível: a página pede as fotos das células de bloco em bloco. */
export const BLOCO_X = 8;
export const BLOCO_Y = 12;
/** Nos dois níveis mais finos dá para reconhecer alguém: foto que saiu do álbum apaga o ladrilho dela. */
export const NIVEIS_COM_ROSTO = 2;
export const COLUNAS_MAX = 96;

/**
 * Colunas e linhas para `n` fotos: até 96 × 96, que é mais ponto do que um celular mostra. Com
 * poucas fotos, cada uma se repete até quatro vezes.
 * @param {number} n
 */
export function tamanhoDaGrade(n) {
  const lado = Math.max(24, Math.min(COLUNAS_MAX, Math.floor(Math.sqrt(n * 4))));
  // Múltiplo de 24, para fechar com blocos e ladrilhos inteiros.
  const colunas = Math.round(lado / 24) * 24 || 24;
  return { colunas, linhas: colunas, vezes: Math.max(1, Math.ceil(colunas * colunas / n)) };
}

/** A parte da foto que entra na célula, em frações da largura e da altura. Foto em pé: o alto dela, onde ficam os rostos. @param {number} proporcao largura / altura */
export function recorte(proporcao) {
  const p = proporcao > 0 ? proporcao : CELA_PROPORCAO;
  if (p >= CELA_PROPORCAO) { const w = CELA_PROPORCAO / p; return { x: (1 - w) / 2, y: 0, w, h: 1 }; }
  const h = p / CELA_PROPORCAO;
  return { x: 0, y: (1 - h) * (p < 1 ? 0.15 : 0.4), w: 1, h };
}

/**
 * Os níveis da imagem, do menor para o mais fino. Cada um tem metade do tamanho do seguinte.
 * @param {number} colunas @param {number} linhas
 * @returns {{ w: number, h: number, nx: number, ny: number }[]}
 */
export function niveis(colunas, linhas) {
  const r = [];
  for (let w = colunas * CELA_L, h = linhas * CELA_A; ; w /= 2, h /= 2) {
    r.unshift({ w, h, nx: Math.ceil(w / LADRILHO), ny: Math.ceil(h / LADRILHO) });
    if (w <= LADRILHO && h <= LADRILHO) return r;
  }
}
