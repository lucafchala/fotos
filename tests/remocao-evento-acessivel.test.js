// Formulário "Solicitar remoção de foto" da página do evento: um diálogo que o
// teclado e o leitor de tela conseguem usar. Revisão de UI/UX de 30/11/2026:
// os <label> não tinham `for` (o leitor de tela lia só o placeholder), a caixa
// de erro não era anunciada, o diálogo tinha nome fixo em vez do título, o foco
// não entrava nele ao abrir e um toque fora apagava o que já fora digitado.
// O comportamento no navegador está em scripts/verifica-evento.mjs (cenário 7b).

import { describe, it, expect } from 'vitest';
import { paginas } from './helpers/paginas.js';

const html = () => paginas().event;
const formulario = () => {
  const h = html();
  const i = h.indexOf('id="rem-modal"');
  return h.slice(i, h.indexOf('id="soon-modal"', i) > 0 ? h.indexOf('id="soon-modal"', i) : undefined);
};

describe('remoção na página do evento: diálogo acessível', () => {
  it.each(['rem-number', 'rem-url', 'rem-file', 'rem-motivo', 'rem-email', 'rem-phone', 'rem-message'])('o campo %s tem <label for>', id => {
    expect(formulario()).toContain(`<label for="${id}"`);
  });

  it('o grupo "Identificar a foto por" é um radiogroup com nome', () => {
    expect(formulario()).toMatch(/role="radiogroup" aria-labelledby="rem-method-lbl"/);
    expect(formulario()).toMatch(/id="rem-method-lbl"[^>]*>Identificar a foto por</);
  });

  it('o diálogo tem o nome do título visível (aria-labelledby) e o título recebe foco', () => {
    expect(formulario()).toMatch(/role="dialog" aria-modal="true" aria-labelledby="rem-titulo"/);
    expect(formulario()).toMatch(/<h2 id="rem-titulo" tabindex="-1">Solicitar remoção de foto<\/h2>/);
    const js = html();
    const abre = js.slice(js.indexOf('function openRemModal()'), js.indexOf('function remTemDados()'));
    expect(abre).toMatch(/getElementById\('rem-titulo'\)[\s\S]*\.focus\(\)/);
  });

  it('o erro é anunciado e o campo errado fica marcado como inválido', () => {
    expect(formulario()).toContain('<div id="rem-error" class="form-error" role="alert"');
    expect(html()).toMatch(/f\.setAttribute\('aria-invalid', 'true'\)/);
  });

  it('a confirmação recebe o foco e diz o prazo e por onde vem a resposta', () => {
    expect(formulario()).toMatch(/id="rem-success" class="rem-success" tabindex="-1"/);
    expect(formulario()).toContain('Respondemos em até 15 dias, no e-mail que você informou.');
    expect(html()).toMatch(/ok\.focus\(\)/);
  });

  it('tocar fora só fecha se nada foi digitado', () => {
    expect(html()).toContain("if (t.id === 'rem-modal') { if (!remTemDados()) closeRemModal(); return; }");
  });

  it('sem cor fixa no asterisco: segue o tema (claro e escuro)', () => {
    expect(formulario()).not.toContain('color:#c0392b');
  });
});
