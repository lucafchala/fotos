// Contraste AA (4,5:1) dos tokens de texto das páginas públicas, nos dois
// temas, sobre cada fundo em que o token é usado. Mede os valores que estão
// no CSS, não uma tabela à parte.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const PAGINAS = ['event', 'gallery', 'galeria', 'about', 'support', 'privacy', 'terms', 'gear', 'legal', 'doc'];
const TEXTOS = ['text', 'text-2', 'text-muted', 'text-dim', 'text-dim-2', 'text-ph', 'footer-link', 'ok-text', 'ok-text-muted'];
// A galeria tem tokens que só servem de borda (text-dim no :hover) e o dourado
// (accent) usado como COR DE TEXTO na etiqueta "Prévia": nela, só se mede o que
// de fato é usado como `color:`, e o accent entra na conta (o axe pegou os dois
// abaixo de 4,5:1 no tema claro, sobre o cartão #e5e1db).
const SO_OS_USADOS_COMO_TEXTO = new Set(['galeria']);
const FUNDOS = /^(bg-(page|card|card-2|input)|ok-bg)$/;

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

describe('contraste AA dos tokens de texto públicos', () => {
  for (const pagina of PAGINAS) {
    it(`${pagina}: todo texto passa de 4,5:1 sobre os fundos do tema`, () => {
      const css = readFileSync(new URL(`../src/ui/${pagina}.js`, import.meta.url), 'utf8');
      const blocos = [...css.matchAll(/:root\{([^}]*)\}/g)].map(m => m[1]);
      const reprovados = [];
      let medidos = 0;
      for (const [i, bloco] of blocos.entries()) {
        /** @type {Record<string, string>} */
        const v = {};
        for (const m of bloco.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{3,6})\b/g)) v[m[1]] = m[2];
        for (const fundo of Object.keys(v).filter(k => FUNDOS.test(k))) {
          const candidatos = SO_OS_USADOS_COMO_TEXTO.has(pagina)
            ? [...TEXTOS, 'accent'].filter(t => new RegExp(`(?<![-\\w])color:\\s*var\\(--${t}\\)`).test(css))
            : TEXTOS;
          for (const texto of candidatos.filter(t => v[t])) {
            medidos++;
            const r = razao(v[texto], v[fundo]);
            if (r < 4.5) reprovados.push(`bloco ${i}: ${texto} ${v[texto]} sobre ${fundo} ${v[fundo]} = ${r.toFixed(2)}`);
          }
        }
      }
      expect(medidos).toBeGreaterThan(0);
      expect(reprovados).toEqual([]);
    });
  }
});

// WCAG 1.4.1 (axe: link-in-text-block): o link do aviso de cookies tem 1,08:1 de
// contraste com o texto ao redor no tema claro; sem sublinhado, só a cor o
// distinguiria.
describe('link dentro de texto corrido', () => {
  for (const pagina of ['event', 'gallery']) {
    it(`${pagina}: o link do aviso de cookies é sublinhado`, () => {
      const css = readFileSync(new URL(`../src/ui/${pagina}.js`, import.meta.url), 'utf8');
      const regra = css.match(/\.cookie-notice a\{([^}]*)\}/);
      expect(regra).not.toBeNull();
      expect(regra?.[1]).toMatch(/text-decoration:\s*underline/);
    });
  }
});

// O axe mede a página parada. No hover, opacity clareia a letra junto com o fundo,
// e uma regra que perde a cascata troca só metade do par: o botão "As fotos virão em
// breve" ficava creme sobre branco (1,07) ao passar o mouse, e depois do toque no celular.
describe('botão cheio no hover', () => {
  for (const pagina of ['event', 'gallery', 'support']) {
    it(`${pagina}: o hover muda o fundo, nunca a opacidade`, () => {
      const css = readFileSync(new URL(`../src/ui/${pagina}.js`, import.meta.url), 'utf8');
      const cheios = [...css.matchAll(/^ *(\.[\w-]+(?: button)?)\{[^}]*background:var\(--cta-bg\)/gm)].map(m => m[1]);
      expect(cheios.length).toBeGreaterThan(0);
      for (const seletor of cheios) {
        const hover = [...css.matchAll(/^ *([^\n{}]*:hover[^\n{}]*)\{([^}]*)\}/gm)].filter(m => m[1].split(',').some(s => s.trim().replace(/:[\w-]+(\([^)]*\))?/g, '') === seletor));
        for (const [, regra, corpo] of hover) expect(corpo, regra).not.toMatch(/opacity/);
      }
    });
  }

  it('"As fotos virão em breve" é apagado, parado e no hover: as duas classes ganham de .btn-drive', () => {
    const css = readFileSync(new URL('../src/ui/event.js', import.meta.url), 'utf8');
    expect(css).toMatch(/\.btn-drive\.btn-soon\{background:var\(--bg-card\);color:var\(--text-muted\)/);
    expect(css).toMatch(/\.btn-drive\.btn-soon:hover,\.btn-drive\.btn-soon:active\{background:var\(--bg-card\)/);
    expect(css).not.toMatch(/^ *\.btn-soon/m);
  });
});

// Cores forçadas (alto contraste do Windows): o navegador apaga fundos. Barra
// feita só de fundo some, e botão cheio sem borda vira texto solto.
describe('cores forçadas', () => {
  it('as barras de /numeros e de /contas ficam com as próprias cores', () => {
    for (const [arquivo, seletor] of [['numeros', '.nu-barra'], ['contas', '.ct-prazo progress']]) {
      const css = readFileSync(new URL(`../src/ui/${arquivo}.js`, import.meta.url), 'utf8');
      const regra = css.split('\n').find(l => l.startsWith(`${seletor}{`)) ?? '';
      expect(regra, seletor).toContain('forced-color-adjust:none');
    }
  });

  it('o botão cheio tem borda, transparente', () => {
    for (const arquivo of ['event', 'gallery', 'support', 'contas', 'destaque']) {
      const css = readFileSync(new URL(`../src/ui/${arquivo}.js`, import.meta.url), 'utf8');
      const cheios = css.split('\n').filter(l => /^ *(\.btn-drive|\.btn-drive-go|\.btn-rem-submit|\.sticky-cta|\.cookie-notice button|\.submit-btn|\.ct-bt|\.dq-btn)\{display|^ *(\.btn-rem-submit|\.cookie-notice button|\.submit-btn)\{/.test(l) && /background:/.test(l));
      expect(cheios.length, arquivo).toBeGreaterThan(0);
      for (const l of cheios) expect(l, l.trim().slice(0, 40)).toContain('border:1px solid transparent');
    }
  });
});

// No celular com o texto ampliado (o "aA" do iPhone, a letra grande do
// Android) o que não quebra linha sai da tela. "fotografaram" saía do cartão
// até no tamanho normal, em 390 px.
describe('texto ampliado', () => {
  const regra = (/** @type {string} */ arquivo, /** @type {string} */ seletor) =>
    readFileSync(new URL(`../src/ui/${arquivo}.js`, import.meta.url), 'utf8').split('\n').map(l => l.trim()).filter(l => l.startsWith(`${seletor}{`)).join('');
  it('os cartões de /numeros e os valores de /contas descem de linha', () => {
    expect(regra('numeros', '.nu-grandes')).toContain('display:flex;flex-wrap:wrap');
    expect(regra('contas', '.ct-conta div')).toContain('display:flex;flex-wrap:wrap');
    expect(regra('contas', '.ct-conta dt')).toContain('flex:1 1 8em');
    expect(regra('contas', '.ct-conta dd')).not.toMatch(/^$|nowrap/);
  });
  it('a data e o título dos cartões da página inicial não são cortados', () => {
    expect(regra('gallery', '.date')).not.toMatch(/^$|nowrap/);
    expect(regra('gallery', '.info h2')).toContain('overflow-wrap:anywhere');
  });
});
