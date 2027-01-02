// Gestos de dedo de verdade (pelo protocolo do Chromium, e não eventos inventados na página) e o
// que se vê do visor de fotos, para os roteiros.
/* global document, innerWidth, scrollY, requestAnimationFrame */

/**
 * Espera a página parar de rolar. Depois de um dedo que desliza ela segue por inércia, e numa
 * máquina lenta por bem mais tempo; o toque seguinte só a pararia.
 * @param {import('playwright-core').Page} page
 */
const parada = page => page.evaluate(() => /** @type {Promise<void>} */ (new Promise(pronto => {
  let y = NaN, desde = 0;
  const olha = (/** @type {number} */ t) => {
    if (scrollY !== y) { y = scrollY; desde = t; } else if (t - desde > 250) { pronto(); return; }
    requestAnimationFrame(olha);
  };
  requestAnimationFrame(olha);
})));

/** @param {import('playwright-core').Page} page */
export async function dedos(page) {
  const cdp = await page.context().newCDPSession(page);
  /** @param {'touchStart' | 'touchMove' | 'touchEnd'} type @param {{ x: number, y: number, id?: number }[]} [touchPoints] */
  const manda = (type, touchPoints = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const toca = async (/** @type {number} */ x, /** @type {number} */ y) => { await manda('touchStart', [{ x, y }]); await manda('touchEnd'); };
  return {
    toca,
    tocaDuas: async (/** @type {number} */ x, /** @type {number} */ y) => { await toca(x, y); await page.waitForTimeout(80); await toca(x, y); await page.waitForTimeout(500); },
    /** De um ponto a outro, em 8 passos. @param {[number, number]} de @param {[number, number]} para */
    desliza: async (de, para) => {
      await manda('touchStart', [{ x: de[0], y: de[1] }]);
      for (let i = 1; i <= 8; i++) { await manda('touchMove', [{ x: de[0] + (para[0] - de[0]) * i / 8, y: de[1] + (para[1] - de[1]) * i / 8 }]); await page.waitForTimeout(12); }
      await manda('touchEnd');
      await page.waitForTimeout(500);
      await parada(page);
    },
    /** Segura em (x, y) e passa por cada ponto, sem soltar. Devolve quem solta. @param {number} x @param {number} y @param {[number, number][]} [caminho] */
    segura: async (x, y, caminho = []) => {
      await manda('touchStart', [{ x, y }]);
      await page.waitForTimeout(550);
      let [a, b] = [x, y];
      for (const [c, d] of caminho) {
        for (let i = 1; i <= 6; i++) { await manda('touchMove', [{ x: a + (c - a) * i / 6, y: b + (d - b) * i / 6 }]); await page.waitForTimeout(16); }
        [a, b] = [c, d];
      }
      return async () => { await manda('touchEnd'); await page.waitForTimeout(250); };
    },
    /** Dois dedos em volta de (x, y): se afastam ou, com `ate` menor que `de`, se juntam. */
    pinca: async (/** @type {number} */ x, /** @type {number} */ y, de = 25, ate = 125) => {
      const em = (/** @type {number} */ d) => [{ x: x - d, y, id: 1 }, { x: x + d, y, id: 2 }];
      await manda('touchStart', em(de));
      for (let i = 1; i <= 5; i++) { await manda('touchMove', em(de + (ate - de) * i / 5)); await page.waitForTimeout(16); }
      await manda('touchEnd');
      await page.waitForTimeout(500);
    },
  };
}

/**
 * O visor como a pessoa o vê: aberto, "2 de 4", a largura da foto em telas, e o endereço da
 * imagem que está à vista.
 * @param {import('playwright-core').Page} page
 */
export const visto = page => page.evaluate(() => {
  const raiz = document.querySelector('.pswp--open'), item = raiz && raiz.querySelector('.pswp__item[aria-hidden="false"]');
  const img = /** @type {HTMLImageElement | null | undefined} */ (item && item.querySelector('img.pswp__img:not(.pswp__img--placeholder)')), r = img && img.getBoundingClientRect();
  return {
    aberto: !!raiz, n: raiz ? (raiz.querySelector('.pswp__counter') || { textContent: '' }).textContent : '',
    telas: r ? Math.round(r.width / innerWidth * 100) / 100 : 0, caixa: r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
    src: img ? img.currentSrc || img.src : '', alt: img ? img.alt : '', carregou: !!img && img.naturalWidth > 0,
  };
});
