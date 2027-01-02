// Arrastar para mudar a ordem, no painel (as capas de um projeto). É o SortableJS (MIT), que
// resolve o que dá trabalho: o dedo no celular, a rolagem no meio do arrasto, a animação.

import Sortable from 'sortablejs/modular/sortable.core.esm.js';

/**
 * @param {HTMLElement} lista @param {string} pega o seletor de onde se segura
 * @param {(de: number, para: number) => void} aoSoltar
 */
function ordena(lista, pega, aoSoltar) {
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  Sortable.create(lista, {
    handle: pega, animation: calmo ? 0 : 160, forceFallback: true, fallbackTolerance: 4, ghostClass: 'arrastando',
    onEnd: e => { if (e.oldIndex !== undefined && e.newIndex !== undefined && e.oldIndex !== e.newIndex) aoSoltar(e.oldIndex, e.newIndex); },
  });
}

/** @type {any} */ (window).fotosOrdena = ordena;
