// #384 (02/12/2026): o super destaque da home (um único projeto fixado).
// No computador, a foto inteira ficava com faixas vazias dos lados e o painel
// bege só tinha a data e o título. Agora a foto fica sobre ela mesma ampliada
// e desfocada (o fundo é decorativo: alt vazio e aria-hidden), e o painel tem
// a data por extenso, o título grande, a descrição (se houver) e "Ver as fotos".
import { describe, it, expect } from 'vitest';
import { galleryHTML } from '../src/ui/gallery.js';

const T = 'https://lh3.googleusercontent.com/d/FOTO_CAPA_000001';
const ev = (/** @type {Record<string, any>} */ x) => ({ id: x.slug, title: x.slug, date: '2026-11-22', visible: true, accessType: 'public', thumbnailUrl: T, ...x });

describe('home: super destaque (#384)', () => {
  it('fixado único: fundo desfocado decorativo, data por extenso, descrição e chamada', () => {
    const h = galleryHTML([ev({ slug: 'osmun', pinned: true, longDescription: 'Três dias de <comitês>.' }), ev({ slug: 'outro' })], null, 'N');
    const card = h.slice(h.indexOf('card-featured'), h.indexOf('</a>', h.indexOf('card-featured')));
    expect(card).toMatch(/<img[^>]*alt="" aria-hidden="true" class="thumb-fundo"/);
    expect(card).toContain('22 de novembro de 2026');
    expect(card).toContain('<p class="feat-desc">Três dias de &lt;comitês&gt;.</p>');
    expect(card).toContain('Ver as fotos');
    // Só o super destaque ganha o fundo e a chamada; os cards da grade, não.
    expect(h.match(/thumb-fundo"/g)).toHaveLength(1);
    expect(h.match(/class="feat-cta"/g)).toHaveLength(1);
  });

  it('a foto do cartão é decorativa: o título já está escrito no mesmo link, e o leitor de tela não o repete', () => {
    const h = galleryHTML([ev({ slug: 'osmun', pinned: true }), ev({ slug: 'outro' }), ev({ slug: 'futuro', comingSoon: true })], null, 'N');
    const cards = [...h.matchAll(/<a href="\/(osmun|outro|futuro)" class="card[\s\S]*?<\/a>/g)];
    expect(cards).toHaveLength(3);
    for (const [card, slug] of cards) {
      for (const [, alt] of card.matchAll(/<img[^>]*? alt="([^"]*)"/g)) expect(alt, slug).toBe('');
      expect(card.replace(/<[^>]*>/g, ' '), slug).toContain(slug);
    }
  });

  it('com dois fixados, nenhum vira super destaque: sem fundo nem chamada', () => {
    const h = galleryHTML([ev({ slug: 'a', pinned: true }), ev({ slug: 'b', pinned: true })], null, 'N');
    expect(h).not.toContain('class="thumb-fundo"');
    expect(h).not.toContain('class="feat-cta"');
  });
});
