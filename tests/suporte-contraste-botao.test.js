// #383: o botão "Enviar mensagem" de /suporte nasce desabilitado. O estado
// desabilitado precisa ter texto com 4,5:1 sobre o próprio fundo, nos dois
// temas, sem depender de opacity (que misturava o texto com o fundo da página).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/ui/support.js', import.meta.url), 'utf8');

const lum = (/** @type {string} */ hex) => {
  let h = hex.replace('#', '');
  if (h.length === 3) h = [...h].map(c => c + c).join('');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const razao = (/** @type {string} */ a, /** @type {string} */ b) => {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

describe('botão desabilitado de /suporte (#383)', () => {
  const blocos = [...css.matchAll(/:root\{([^}]*)\}/g)].map(m => m[1]);

  it('tem o par --cta-off-* definido nos dois temas', () => {
    expect(blocos.length).toBeGreaterThanOrEqual(2);
    for (const bloco of blocos) {
      expect(bloco).toMatch(/--cta-off-bg:\s*#[0-9a-fA-F]{3,6}/);
      expect(bloco).toMatch(/--cta-off-text:\s*#[0-9a-fA-F]{3,6}/);
    }
  });

  it('o texto desabilitado passa de 4,5:1 sobre o fundo desabilitado, nos dois temas', () => {
    for (const [i, bloco] of blocos.entries()) {
      /** @type {Record<string, string>} */
      const v = {};
      for (const m of bloco.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{3,6})\b/g)) v[m[1]] = m[2];
      const r = razao(v['cta-off-text'], v['cta-off-bg']);
      expect(r, `bloco ${i}: ${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('o estado desabilitado não usa opacity (texto não se mistura com o fundo)', () => {
    expect(css).toMatch(/\.submit-btn:disabled\{[^}]*background:var\(--cta-off-bg\)/);
    expect(css).not.toMatch(/\.submit-btn:disabled\{[^}]*opacity/);
  });
});
