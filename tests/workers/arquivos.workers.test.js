import { SELF, env } from 'cloudflare:test';
import { describe, it, expect } from 'vitest';
import { SCRIPTS } from '../../src/content/min.js';
import { FONTS } from '../../src/content/fonts.js';
import { VENDOR } from '../../src/content/vendor.js';
import { dataSecurityHeaders } from '../../src/security.js';

// Os scripts, as fontes e o PhotoSwipe saem de `publico/`, pelo servidor de arquivos da Cloudflare, sem
// passar pelo Worker (`[assets]` do wrangler.toml). Quem interpreta o `_headers` é ela: aqui é a dela, e
// não a nossa imitação (scripts/publico.mjs). Que o arquivo vem antes do Worker, quem confere é o smoke.
const TIPOS = /** @type {Record<string, string>} */ ({ js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2' });
/** @param {string} path @returns {Promise<Response>} */
const pega = path => /** @type {any} */ (env).ARQUIVOS.fetch('https://fotos.lucafchala.com' + path);
/** @param {ArrayBuffer} buf */
async function sha256(buf) {
  const d = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

describe('arquivos servidos sem o Worker', () => {
  it.each([...Object.values(SCRIPTS), ...FONTS, ...VENDOR].map(a => [a.path, a]))('%s: o arquivo certo, com o cache de um ano e os cabeçalhos do site', async (path, a) => {
    const res = await pega(path);
    expect(res.status).toBe(200);
    const tipo = TIPOS[path.slice(path.lastIndexOf('.') + 1)];
    for (const [k, v] of Object.entries({ ...dataSecurityHeaders(tipo, { store: true }), 'Cache-Control': 'public, max-age=31536000, immutable' })) expect(res.headers.get(k), k).toBe(v);
    const corpo = await res.arrayBuffer();
    expect(corpo.byteLength).toBeGreaterThan(500);
    if ('sha256' in a) expect(await sha256(corpo)).toBe(a.sha256);
  });

  it('o endereço de outra versão, a pasta e o próprio _headers não são arquivo, e no Worker dão 404', async () => {
    for (const p of ['/galeria.0000000000.js', '/fonts/inter-latin-wght-normal.0000000000.woff2', '/fonts/', '/vendor/photoswipe.js', '/_headers']) {
      expect((await pega(p)).status, p).toBe(404);
      const res = await SELF.fetch('https://fotos.lucafchala.com' + p);
      expect(res.status, p).toBe(404);
      expect(res.headers.get('Cache-Control') || '', p).not.toContain('immutable');
    }
  });
});
