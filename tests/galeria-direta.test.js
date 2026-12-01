// O caminho até as fotos (01/12/2026, "o caminho até a galeria é prolixo"):
//  1. o cartão da página inicial abre a galeria direto quando o projeto é
//     público e tem pasta; restrito, "em breve" e sem pasta vão à página do projeto;
//  2. a galeria traz o "Sobre o projeto" (descrição e créditos) recolhido;
//  3. não há mais caminho para o Drive para o visitante;
//  4. o toque/clique duplo no visualizador favorita (o código sai no script).
import { describe, it, expect } from 'vitest';
import { galleryHTML } from '../src/ui/gallery.js';
import { galeriaHTML } from '../src/ui/galeria.js';
import { readFileSync } from 'node:fs';

const PASTA = 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001';
const ev = (o) => ({ id: o.slug, title: o.slug, date: '2026-01-01', accessType: 'public', visible: true, ...o });

describe('cartão da página inicial', () => {
  const html = galleryHTML([
    ev({ slug: 'aberto', driveUrl: PASTA }),
    ev({ slug: 'familia', driveUrl: PASTA, accessType: 'family' }),
    ev({ slug: 'embreve', driveUrl: PASTA, comingSoon: true }),
    ev({ slug: 'sempasta' }),
  ], '', 'N');
  it('público com pasta: direto na galeria', () => {
    expect(html).toContain('href="/galeria/aberto"');
    expect(html).not.toMatch(/href="\/aberto"/);
  });
  it('restrito, em breve e sem pasta: a página do projeto', () => {
    for (const s of ['familia', 'embreve', 'sempasta']) expect(html).toContain(`href="/${s}"`);
    expect(html).not.toContain('href="/galeria/familia"');
  });
});

describe('topo da galeria', () => {
  const listagem = { secoes: [{ nome: '', fotos: [['FOTO_0000000001', 3000, 2000, 'a.jpg', 1]] }], total: 1, atualizadoEm: Date.now() };
  const base = { listagem: /** @type {any} */ (listagem), erro: null, nonce: 'N', dono: false };
  it('"Sobre o projeto" com a descrição, os créditos e o link da página', () => {
    const h = galeriaHTML({ ...base, event: /** @type {any} */ ({ slug: 'osmun', title: 'OsMun', accessType: 'public', driveUrl: PASTA, longDescription: 'Simulação <da> ONU', eventCredits: 'Colégio' }) });
    expect(h).toContain('<details class="g-sobre"><summary>Sobre o projeto</summary><p>Simulação &lt;da&gt; ONU</p><p>Em colaboração com <strong>Colégio</strong></p><p><a href="/osmun">Página do projeto</a></p></details>');
    expect(h).toContain('<a class="g-voltar" href="/"><span aria-hidden="true">‹</span> Todos os projetos</a>');
    expect(h).not.toContain('drive.google.com');
  });
  it('sem descrição nem créditos: nada', () => {
    const h = galeriaHTML({ ...base, event: /** @type {any} */ ({ slug: 'x', title: 'X', accessType: 'public', driveUrl: PASTA }) });
    expect(h).not.toContain('class="g-sobre"');
  });
});

describe('toque duplo favorita', () => {
  const src = readFileSync(new URL('../src/ui/galeria.js', import.meta.url), 'utf8');
  it('o visualizador troca o zoom do toque duplo pelo favoritar, e o clique simples ainda amplia', () => {
    expect(src).toContain("lightbox.on('doubleTapAction'");
    expect(src).toContain("lightbox.on('imageClickAction'");
    expect(src).toMatch(/if \(!fav\.has\(f\.id\)\) \{ alternaFav\(f\); sincronizaFavUi\(\); \}/);
    expect(src).toContain('sl.toggleZoom(');
  });
});
