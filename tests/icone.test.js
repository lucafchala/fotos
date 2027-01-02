// Os ícones são da Lucide, num arquivo gerado (npm run build:lucide) só com os que o site usa.

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as LUCIDE from '../src/content/lucide.js';
import { geraLucide } from '../scripts/build-lucide.mjs';
import { botoesDoVisor, icone, iconeEmCss, iconeNoVisor } from '../src/ui/icone.js';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
/** @param {string} d @returns {string[]} */
const fontes = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? fontes(p) : [p]; });

describe('ícones', () => {
  it('o arquivo gerado é o do código de hoje (rode npm run build:lucide)', () => {
    expect(readFileSync(join(SRC, 'content/lucide.js'), 'utf8') === geraLucide(), 'lucide.js atrasado: rode npm run build:lucide').toBe(true);
  });

  it('a licença acompanha os desenhos', () => {
    expect(readFileSync(join(SRC, 'content/lucide.js'), 'utf8')).toMatch(/ISC License[\s\S]*Lucide Icons and Contributors/);
  });

  it('página nenhuma desenha ícone de 24 × 24 à mão (o que a Lucide não tem são as marcas)', () => {
    const achados = fontes(SRC).filter(f => f.endsWith('.js') && !f.includes('/content/') && !f.endsWith('/icone.js'))
      .flatMap(f => [...readFileSync(f, 'utf8').matchAll(/<svg[^>]*viewBox="0 0 24 24"[^>]*>\s*<[a-z]+ [^>]{0,60}/g)].map(m => `${f.slice(SRC.length)}: ${m[0].slice(-60)}`));
    expect(achados.filter(a => !/M17\.472 14\.382/.test(a)), 'use icone(nome), de src/ui/icone.js').toEqual([]); // o WhatsApp
  });

  it('em linha: some do leitor de tela e pega a cor do texto', () => {
    const s = icone('heart', { tam: 18, classe: 'x' });
    expect(s).toContain('class="x" width="18" height="18"');
    expect(s).toContain('stroke="currentColor"');
    expect(s).toContain('aria-hidden="true"');
    expect(s).toContain(LUCIDE.heart);
    expect(icone('play', { cheio: true })).toContain('fill="currentColor"');
  });

  it('no CSS: um endereço que não fecha as aspas nem o url()', () => {
    const u = iconeEmCss('heart', '#ff6b86', true);
    expect(u).toMatch(/^url\("data:image\/svg\+xml,[^"<>#]+"\)$/);
    expect(decodeURIComponent(u.slice(5, -2))).toContain("fill='#ff6b86'");
  });

  it('no visor: contorno escuro atrás, e o "+" da lupa que o PhotoSwipe esconde ao ampliar', () => {
    expect(iconeNoVisor('star').split(LUCIDE.star)).toHaveLength(3);
    const b = botoesDoVisor();
    expect(b.zoomSVG.match(/pswp__zoom-icn-bar-v/g)).toHaveLength(2);
    expect(Object.keys(b).sort()).toEqual(['arrowNextSVG', 'arrowPrevSVG', 'closeSVG', 'zoomSVG']);
  });
});
