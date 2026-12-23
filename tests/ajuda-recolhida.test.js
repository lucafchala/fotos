import { describe, it, expect } from 'vitest';
import { dashboardHTML } from '../src/ui/dashboard.js';

// Ajuda recolhida (#459). O que falha em silêncio: um aviso de risco empurrado
// para dentro de "Saiba mais", e um campo que descreve a caixa inteira (o leitor
// de tela então perde o texto recolhido).
const html = dashboardHTML([], [], 'N');
const caixas = [...html.matchAll(/<div class="(?:field-hint|bloco-desc)" id="([^"]+)"[^>]*><span id="\1-curta">/g)].map(m => m[1]);
const recolhido = [...html.matchAll(/<div id="[^"]+-mais">(.*?)<\/div><\/details>/g)].map(m => m[1]).join(' ');

describe('painel: ajuda longa com "Saiba mais"', () => {
  it('cada caixa tem o resumo, o "Saiba mais" e o resto', () => {
    expect(caixas.length).toBeGreaterThan(20);
    expect(html.split('<details class="saiba">').length - 1).toBe(caixas.length);
    for (const id of caixas) expect(html).toContain('<div id="' + id + '-mais">');
  });

  it('quem descreve um campo com a ajuda aponta para os dois pedaços', () => {
    const listas = [...html.matchAll(/aria-describedby="([^"]+)"/g)].map(m => m[1].split(' '));
    let com = 0;
    for (const ids of listas) {
      for (const id of caixas) {
        expect(ids, 'a caixa não serve de descrição').not.toContain(id);
        if (ids.includes(id + '-mais')) { expect(ids).toContain(id + '-curta'); com++; }
      }
    }
    expect(com).toBeGreaterThan(10);
  });

  it('o texto fechado continua na descrição do campo', () => {
    // Sem as duas regras o Chromium tira o recolhido da árvore de acessibilidade.
    expect(html).toContain('.saiba:not([open])::details-content{content-visibility:visible}');
    expect(html).toContain('.saiba:not([open])>div{display:none}');
  });

  it('aviso de risco fica à vista', () => {
    for (const aviso of ['seria vista sem aprovação', 'quem tiver o link do Drive abre', 'Revela a data',
      'A chave aparece na página', 'É dado pessoal de terceiros', 'Nada é apagado', 'fica congelada']) {
      expect(html, aviso).toContain(aviso);
      expect(recolhido, aviso).not.toContain(aviso);
    }
  });
});
