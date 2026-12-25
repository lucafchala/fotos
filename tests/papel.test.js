// O que sai na impressora ou no "Salvar como PDF". O navegador não imprime o
// fundo: sem trocar as cores, a letra clara do tema escuro saía cinza no papel.
import { describe, it, expect } from 'vitest';
import { aboutHTML } from '../src/ui/about.js';
import { gearHTML } from '../src/ui/gear.js';
import { legalHTML } from '../src/ui/legal.js';
import { docHTML } from '../src/ui/doc.js';
import { privacyHTML } from '../src/ui/privacy.js';
import { termsHTML } from '../src/ui/terms.js';
import { contasHTML } from '../src/ui/contas.js';
import { numerosDoAlbum, numerosHTML } from '../src/ui/numeros.js';
import { ajudaHTML } from '../src/ui/ajuda.js';
import { DESTAQUE_CSS } from '../src/ui/destaque.js';
import { contasVazias, visaoPublica } from '../src/contas.js';
import { LEGAL_DOCS, findDoc } from '../src/content/legal-docs.js';

const estilo = (/** @type {string} */ h) => [...h.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');

describe('páginas de texto no papel', () => {
  it('no papel vale a paleta clara, seja qual for o tema do aparelho', () => {
    const doc = /** @type {any} */ (findDoc(LEGAL_DOCS[0].slug));
    for (const h of [aboutHTML(), gearHTML(), legalHTML(), docHTML(doc), privacyHTML(), termsHTML()]) {
      expect(estilo(h)).toMatch(/@media print, \(prefers-color-scheme: light\) \{\s*:root\{\s*--bg-page:#f0ece8/);
    }
  });

  it('nas páginas do álbum, sempre escuras, a paleta do papel é a última regra', () => {
    const event = /** @type {any} */ ({ slug: 'x', title: 'Turma' });
    for (const h of [
      contasHTML({ v: visaoPublica(contasVazias(), '2026-12-25'), previa: false, noAlbum: true }),
      numerosHTML({ event, numeros: numerosDoAlbum([], {}), base: '', nonce: 'N' }),
      /** @type {string} */ (ajudaHTML({ event, tema: '', base: '', nonce: 'N' })),
    ]) {
      const css = estilo(h);
      expect(css).toMatch(/@media print\{:root:root\{--bg:#fff;[^}]*--txt:#141414;[^}]*\}\}$/);
    }
  });

  it('a lista de gastos sai no papel mesmo fechada na tela', () => {
    const css = estilo(contasHTML({ v: visaoPublica(contasVazias(), '2026-12-25'), previa: false, noAlbum: true }));
    expect(css).toMatch(/@media print\{[\s\S]*details:not\(\[open\]\)::details-content\{content-visibility:visible;block-size:auto\}/);
  });

  it('a faixa do álbum não vai para o papel', () => {
    expect(DESTAQUE_CSS).toContain('@media print{.dq-faixa{display:none}}');
  });
});
