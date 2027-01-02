// A foto que sobe de resolução depois de parada na tela. Cópia de subidaDeFoto(), de
// src/ui/subida.js, que vai à galeria e à página de projeto como texto; tests/visor.test.js
// executa as duas.

/** Uma subida por vez: pedir outra, ou largar, cancela a que vinha a caminho. */
export function subidaDeFoto() {
  let em = 0;
  /** @type {HTMLImageElement | null} */
  let maior = null;
  function larga() {
    clearTimeout(em);
    if (!maior) return;
    maior.onload = maior.onerror = null;
    maior.removeAttribute('srcset');
    maior.removeAttribute('src');
    maior = null;
  }
  /**
   * Com a foto parada por 700 ms, `prepara(im)` diz num <img> à parte o que carregar, ou
   * devolve false se não é preciso. `entra(im)` roda com ela inteira: recusada pelo Google, a
   * que está à vista continua.
   * @param {(im: HTMLImageElement) => boolean} prepara @param {(im: HTMLImageElement) => void} entra @param {number} [ms]
   */
  function agenda(prepara, entra, ms) {
    larga();
    em = window.setTimeout(() => {
      const im = new Image();
      im.onload = () => { entra(im); if (maior === im) larga(); };
      im.onerror = larga;
      if (prepara(im)) maior = im;
    }, ms === undefined ? 700 : ms);
  }
  return { agenda, larga };
}
