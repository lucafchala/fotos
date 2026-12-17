// Os scripts grandes (galeria e painel) vão pela rede minificados, e a
// minificação roda no BUILD (npm run build:min, também no `[build]` do
// wrangler.toml). Este teste reprova se src/content/min.js ficar atrás do
// fonte: o Worker serviria, calado, o texto inteiro (mais pesado, mas igual).

import { describe, it, expect } from 'vitest';
import { transform } from 'esbuild';
import { GALERIA_JS } from '../src/ui/galeria.js';
import { GALERIA_EXTRA_JS } from '../src/ui/galeria-extra.js';
import { PAINEL_JS, dashboardHTML } from '../src/ui/dashboard.js';
import worker from '../src/index.js';

describe.each([['galeria', GALERIA_JS], ['galeria-extra', GALERIA_EXTRA_JS], ['painel', PAINEL_JS]])('script %s minificado', (_n, a) => {
  it('o módulo gerado está em dia com o fonte (rode npm run build:min)', () => {
    expect(a.servido, `${a.path} sem versão minificada — rode npm run build:min`).not.toBe(a.texto);
  });
  it('é o que o esbuild gera hoje a partir do fonte, e é bem menor', async () => {
    const { code } = await transform(a.texto, { minify: true, target: 'es2020', legalComments: 'none', charset: 'utf8' });
    expect(a.servido).toBe(code);
    expect(a.servido.length).toBeLessThan(a.texto.length * 0.8);
  });
  it('continua sendo JS válido de script clássico', () => {
    expect(() => new Function(a.servido)).not.toThrow();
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
  it('a rota serve o arquivo minificado com cache imutável, sem login; outro hash é 404', async () => {
    const env = { EVENTS: { get: async () => null, put: async () => {}, list: async () => ({ keys: [] }) } };
    const ctx = { waitUntil() {}, passThroughOnException() {} };
    const r = await worker.fetch(new Request(`https://fotos.lucafchala.com${PAINEL_JS.path}`), /** @type {any} */ (env), /** @type {any} */ (ctx));
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(await r.text()).toBe(PAINEL_JS.servido);
    const outro = await worker.fetch(new Request('https://fotos.lucafchala.com/painel.0000000000.js'), /** @type {any} */ (env), /** @type {any} */ (ctx));
    expect(outro.status).toBe(404);
  });
});
