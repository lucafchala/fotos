// 6.1.12: na home, no celular, o aviso de cookies encosta na borda de baixo e
// fica compacto. A 5rem do fundo ele tapava o relógio do cartão do álbum em
// destaque (rodada N do Cowork, 04/12/2026).
import { describe, it, expect } from 'vitest';
import { galleryHTML } from '../src/ui/gallery.js';

const h = galleryHTML([], '', 'N');

describe('home: aviso de cookies no celular', () => {
  it('abaixo de 560 px: no fundo, de ponta a ponta, com a área segura do iPhone', () => {
    const m = h.match(/@media\(max-width:559px\)\{\.cookie-notice\{([^}]*)\}\}/);
    expect(m).not.toBeNull();
    const r = /** @type {RegExpMatchArray} */ (m)[1];
    expect(r).toContain('left:0;right:0;bottom:0');
    expect(r).toContain('max-width:none');
    expect(r).toContain('env(safe-area-inset-bottom,0px)');
  });

  it('o botão "Entendi" segue com 44 px e o tablet/computador não muda', () => {
    expect(h).toMatch(/\.cookie-notice button\{[^}]*min-height:44px/);
    expect(h).toContain('@media(min-width:560px){.cookie-notice{bottom:1rem}}');
    expect(h).toContain('@media(min-width:900px){.cookie-notice{left:auto;right:1rem;margin:0;max-width:440px}}');
  });
});
