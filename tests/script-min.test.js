// Os scripts servidos como arquivo são montados no BUILD (npm run build:min, também no
// `[build]` do wrangler.toml). O Worker só conhece os endereços (src/content/min.js): este teste
// reprova se eles ficarem atrás do fonte, porque a página pediria, calada, um arquivo que não existe; e
// se um script, legível ou não, voltar para dentro do pacote.

import { describe, it, expect } from 'vitest';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { geraScripts } from '../scripts/build-min.mjs';
import { SCRIPTS } from '../src/content/min.js';
import { GALERIA_JS } from '../src/ui/galeria-js.js';
import { GALERIA_EXTRA_JS } from '../src/ui/galeria-js-extra.js';
import { dashboardHTML } from '../src/ui/dashboard.js';
import { PAINEL_JS } from '../src/ui/painel-js.js';
import { textoPublico } from '../scripts/publico.mjs';

const hoje = await geraScripts();

describe.each(Object.keys(hoje))('script %s', nome => {
  it('o gerado é o do fonte de hoje (rode npm run build:min)', () => {
    expect(SCRIPTS[nome]?.path, `${nome} atrasado: rode npm run build:min`).toBe(hoje[nome].path);
    expect(textoPublico(SCRIPTS[nome].path) === hoje[nome].js).toBe(true);
  });
  it('continua sendo JS válido de script clássico', () => {
    expect(() => new Function(hoje[nome].js)).not.toThrow();
  });
});

it.each([GALERIA_JS, GALERIA_EXTRA_JS, PAINEL_JS].map(a => /** @type {const} */ ([a.nome, a])))('%s vai minificado, no endereço do fonte', (nome, a) => {
  expect(SCRIPTS[nome].path).toBe(a.path);
  expect(hoje[nome].js.length).toBeLessThan(a.texto.length * 0.8);
});

describe('o pacote que se publica', () => {
  it('não leva script nenhum, nem fonte, nem o PhotoSwipe: só os endereços', async () => {
    const r = await build({
      entryPoints: [fileURLToPath(new URL('../src/index.js', import.meta.url))],
      bundle: true, write: false, metafile: true, format: 'esm', external: ['cloudflare:workers'], logLevel: 'silent',
    });
    const arquivos = Object.keys(r.metafile.inputs);
    expect(arquivos).toContain('src/content/min.js');
    const pesos = ['min', 'fonts', 'vendor'].map(f => r.metafile.inputs[`src/content/${f}.js`].bytes);
    expect(Math.max(...pesos)).toBeLessThan(4000);
    expect(arquivos.filter(f => /^src\/ui\/(galeria|painel)-js|script-asset|^src\/navegador\/|^node_modules\//.test(f))).toEqual([]);
    expect(Object.keys(SCRIPTS).sort()).toEqual(Object.keys(hoje).sort());
  });
  it('a licença de cada biblioteca vai junto', () => {
    expect(hoje.video.js).toMatch(/Mozilla Public[\s\S]*License, v\. 2\.0/);
  });
});

describe('o painel serve o script como arquivo imutável', () => {
  it('a página leva a tag <script src> com nonce e defer, e só os dados ficam inline', () => {
    const html = dashboardHTML([], [], 'NONCE');
    expect(html).toContain(`<script src="${PAINEL_JS.path}" nonce="NONCE" defer></script>`);
    expect(html).toContain('let events = [];');
    expect(html).not.toContain('function toast(');
    expect(html.indexOf('let events')).toBeLessThan(html.indexOf(PAINEL_JS.path));
  });
  it('o fonte do arquivo é o mesmo para qualquer pedido (não carrega dado nenhum)', () => {
    expect(PAINEL_JS.texto).not.toContain('NONCE');
    expect(PAINEL_JS.path).toMatch(/^\/painel\.[0-9a-f]{10}\.js$/);
  });
});
