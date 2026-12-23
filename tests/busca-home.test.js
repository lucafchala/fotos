// A busca da home ignora acento. Roda a função do próprio script da página.
import { describe, it, expect } from 'vitest';
import { galleryHTML } from '../src/ui/gallery.js';

const html = galleryHTML([], '', 'n');
const de = html.indexOf("      var activeCat");
const ini = html.indexOf('      // "aniversario"', de) >= 0 ? html.indexOf('      // "aniversario"', de) : html.indexOf('      function matches(card, q)', de);
const fim = html.indexOf('      function syncHeadings()', ini);
const matches = new Function("var activeCat = 'all';" + html.slice(ini, fim) + 'return matches;')();
/** @param {string} titulo */
const cartao = titulo => ({ getAttribute: (/** @type {string} */ a) => a === 'data-title' ? titulo : 'festa' });

describe('busca da home', () => {
  it('com ou sem acento, dos dois lados', () => {
    expect(matches(cartao('aniversário da júlia'), 'aniversario')).toBe(true);
    expect(matches(cartao('formatura'), 'formaturá')).toBe(true);
    expect(matches(cartao('formatura'), 'casamento')).toBe(false);
  });
});
