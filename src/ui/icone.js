// Os ícones do site, em linha no HTML: nenhum pedido a mais, e na cor do texto. São da Lucide
// (src/content/lucide.js, gerado): para usar um novo, `npm run build:lucide`.

import * as LUCIDE from '../content/lucide.js';

/** @typedef {keyof typeof LUCIDE} NomeDeIcone */

/**
 * @param {NomeDeIcone} nome
 * @param {{ tam?: number, traco?: number, classe?: string, cheio?: boolean }} [o] `tam` em px (sem
 *   ele, quem decide é o CSS); `traco` mais fino só em ícone grande; `cheio` pinta por dentro
 */
export function icone(nome, { tam = 0, traco = 2, classe = '', cheio = false } = {}) {
  return `<svg${classe ? ` class="${classe}"` : ''}${tam ? ` width="${tam}" height="${tam}"` : ''} viewBox="0 0 24 24" fill="${cheio ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${traco}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LUCIDE[nome]}</svg>`;
}

/** Como fundo em CSS: um desenho só para centenas de elementos. @param {NomeDeIcone} nome @param {string} cor @param {boolean} [cheio] */
export function iconeEmCss(nome, cor, cheio = false) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='${cheio ? cor : 'none'}' stroke='${cor}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>${LUCIDE[nome].replace(/"/g, "'")}</svg>`;
  return `url("data:image/svg+xml,${svg.replace(/[%#<>]/g, encodeURIComponent)}")`;
}

/** A Lucide não desenha marcas. @param {{ tam?: number }} [o] */
export const iconeInstagram = ({ tam = 0 } = {}) => `<svg${tam ? ` width="${tam}" height="${tam}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/></svg>`;

// ---- Os botões do PhotoSwipe, que são desenhados em 32 × 32 sobre a foto. O contorno escuro
// os deixa legíveis em foto clara.
/** @param {string} corpo @param {string} [caixa] @param {number} [tam] */
export const quadroNoVisor = (corpo, caixa = '-4 -4 32 32', tam = 32) => `<svg aria-hidden="true" class="pswp__icn g-traco" viewBox="${caixa}" width="${tam}" height="${tam}"><g class="g-sombra">${corpo}</g>${corpo}</svg>`;
/** @param {NomeDeIcone} nome */
export const iconeNoVisor = nome => quadroNoVisor(LUCIDE[nome]);
/** Os que o PhotoSwipe já traz, no traço do site. A seta da direita é esta, virada pelo CSS dele. */
export function botoesDoVisor() {
  const seta = quadroNoVisor(LUCIDE.chevronLeft, '3 0 24 24', 60);
  return {
    closeSVG: quadroNoVisor(LUCIDE.x), arrowPrevSVG: seta, arrowNextSVG: seta,
    // Ampliada, o PhotoSwipe esconde o traço em pé do "+".
    zoomSVG: quadroNoVisor(LUCIDE.zoomIn.replace('<line x1="11" x2="11"', '<line class="pswp__zoom-icn-bar-v" x1="11" x2="11"')),
  };
}
export const CSS_DOS_BOTOES_DO_VISOR = '.pswp__icn.g-traco{fill:none;stroke:var(--pswp-icon-color);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.g-sombra{fill:none;stroke:#000;stroke-opacity:.5;stroke-width:4}.pswp__button--arrow .g-traco{stroke-width:1.5}.pswp__button--arrow .g-sombra{stroke-width:2.75}';
