// O caminho até as fotos:
//  1. o cartão da página inicial abre a PÁGINA DO PROJETO, sempre (02/12/2026,
//     o dono desfez a "galeria direta" de 01/12);
//  2. a galeria não tem "Sobre o projeto": descrição e créditos ficam na
//     página do projeto, e o topo da galeria volta para ela;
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
  it('todo cartão abre a página do projeto, nunca a galeria direto', () => {
    for (const s of ['aberto', 'familia', 'embreve', 'sempasta']) expect(html).toContain(`href="/${s}"`);
    expect(html).not.toContain('href="/galeria/');
  });
});

describe('topo da galeria', () => {
  const listagem = { secoes: [{ nome: '', fotos: [['FOTO_0000000001', 3000, 2000, 'a.jpg', 1]] }], total: 1, atualizadoEm: Date.now() };
  const base = { listagem: /** @type {any} */ (listagem), erro: null, nonce: 'N', dono: false };
  it('sem "Sobre o projeto" (nem a descrição); o topo volta para a página do projeto', () => {
    const h = galeriaHTML({ ...base, event: /** @type {any} */ ({ slug: 'osmun', title: 'OsMun', accessType: 'public', driveUrl: PASTA, longDescription: 'Simulação <da> ONU', eventCredits: 'Colégio' }) });
    expect(h).not.toContain('Sobre o projeto');
    expect(h).not.toContain('g-sobre');
    expect(h).not.toContain('Simulação &lt;da&gt; ONU');
    expect(h).toContain('<a class="g-voltar" href="/osmun"><span aria-hidden="true">‹</span> Página do projeto</a>');
    expect(h).not.toContain('drive.google.com');
  });
});

describe('toque duplo favorita', () => {
  const src = readFileSync(new URL('../src/ui/galeria-js.js', import.meta.url), 'utf8');
  it('o visualizador troca o zoom do toque duplo pelo favoritar, e o clique simples ainda amplia', () => {
    expect(src).toContain("lightbox.on('doubleTapAction'");
    expect(src).toContain("lightbox.on('imageClickAction'");
    // Só entra quem ainda não é favorita: o toque duplo nunca tira.
    expect(src).toMatch(/if \(!fav\.has\(f\.id\)\) \{\s+const entrou = alternaFav\(f\);\s+sincronizaFavUi\(\);/);
    expect(src).toContain('sl.toggleZoom(');
  });
});
