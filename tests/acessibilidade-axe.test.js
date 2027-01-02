// O que o axe-core 4.14 acusou nas telas do site, no Worker local com dados de
// teste, a 390 e 1280 px, nos dois temas (revisão de UI/UX de 30/11/2026):
//   - aria-dialog-name (sério): o visualizador de fotos (.pswp, role=dialog do
//     PhotoSwipe) sem nome — o leitor de tela dizia só "diálogo";
//   - landmark-one-main e region: o login do painel sem <main>; o aviso de
//     cookies da home e do evento fora de qualquer região;
//   - scrollable-region-focusable (sério): a tabela de métricas, que rola de
//     lado no celular, não recebia foco — quem usa teclado não a rolava;
//   - color-contrast e link-in-text-block (sérios) na /sobre: o botão do
//     WhatsApp a 4,36:1 e os links no meio do texto só pela cor (1,7:1).
// O contraste dos verdes de "ok" está em tests/contraste-publico.test.js.

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { paginas } from './helpers/paginas.js';

const fonte = (/** @type {string} */ nome) => readFileSync(new URL(`../src/ui/${nome}.js`, import.meta.url), 'utf8');

describe('acessibilidade: o que o axe acusou', () => {
  it('o visualizador de fotos tem nome (aria-label no .pswp)', () => {
    const js = fonte('galeria-js');
    const registra = js.slice(js.indexOf('function registraUi()'), js.indexOf("name: 'g-fav'"));
    expect(registra).toContain("pswp.element.setAttribute('aria-label', 'Fotos em tela cheia')");
  });

  it('toda página que o site monta tem <main>', () => {
    const src = new URL('../src/', import.meta.url);
    const paginas = readdirSync(src, { recursive: true }).map(String)
      .filter(f => f.endsWith('.js') && !f.startsWith('content') && readFileSync(new URL(f, src), 'utf8').includes('<!DOCTYPE html>'));
    expect(paginas.length).toBeGreaterThan(15);
    for (const f of paginas) expect(readFileSync(new URL(f, src), 'utf8'), f).toMatch(/<main\b/);
  });

  it('o login do painel tem <main>', () => {
    const html = paginas().login;
    expect(html).toMatch(/<main class="box">[\s\S]*<h1>Painel administrativo<\/h1>[\s\S]*<\/main>/);
  });

  it('a tabela de métricas, que rola de lado, recebe foco e tem nome', () => {
    expect(paginas().dashboard).toContain('<div class="bloco-tabela" tabindex="0" role="region" aria-label="Tabela de métricas">');
  });

  it.each(['gallery', 'event'])('o aviso de cookies de %s é uma região com nome', nome => {
    const html = paginas()[nome];
    expect(html).toMatch(/<aside class="cookie-notice" id="cookie-notice" aria-label="Aviso de cookies">[\s\S]*?<\/aside>/);
    expect(html).not.toContain('<div class="cookie-notice"');
  });

  it('/sobre: link no meio do texto é sublinhado (não só a cor)', () => {
    expect(paginas().about).toMatch(/main p a,\.note a\{text-decoration:underline/);
  });
});

describe('acessibilidade: regiões da página do evento', () => {
  it('a capa (vídeo/foto e "Todos os projetos") é o <header> da página, não um <div> solto', () => {
    expect(paginas().event).toMatch(/<header class="hero-stage">[\s\S]*?Todos os projetos<\/span>\s*<\/a>\s*<\/header>/);
  });
});
