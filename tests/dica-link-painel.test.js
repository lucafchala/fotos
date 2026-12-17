// O link dentro de uma dica do painel ("escolher na galeria", da Faixa da
// página) não pode ficar no azul padrão do navegador, ilegível no fundo escuro
// (visto no celular, no roteiro scripts/verifica-novidades.mjs).
import { describe, it, expect } from 'vitest';
import { dashboardHTML } from './helpers/painel-inline.js';

describe('link dentro de .field-hint no painel', () => {
  it('tem cor e sublinhado próprios (não o azul padrão)', () => {
    const html = dashboardHTML([], [], 'NONCE');
    expect(html).toMatch(/\.field-hint a\{color:var\(--text2\);text-decoration:underline/);
  });
});
