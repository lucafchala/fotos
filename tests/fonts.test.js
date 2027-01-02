// Inter servido pela própria origem (#131).
//
// Três coisas precisam concordar e nenhuma delas quebra de forma visível se
// divergir: os WOFF2 em `fonts/`, os endereços em `src/content/fonts.js` e o
// que as páginas e a CSP declaram. Um WOFF2 trocado sem `npm run build:fonts`
// sairia no endereço da fonte antiga, que os navegadores guardam por um
// ano; um caminho divergente faria o browser cair na fonte do sistema sem
// erro nenhum além de um 404 no console.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { FONTS } from '../src/content/fonts.js';
import { fontFaceCSS, fontFaceAlbumCSS, fontPreloadHTML } from '../src/html.js';
import { contentSecurityPolicy } from '../src/security.js';
import worker from '../src/index.js';
import { servePublico } from '../scripts/publico.mjs';

const sha256 = (/** @type {Uint8Array} */ b) => createHash('sha256').update(b).digest('hex');

// KV só para o caminho do 404: `/fonts` sem arquivo cai na busca de projeto
// por slug, que lê a lista de eventos.
const env = { FOTOS: { async get(/** @type {string} */ k) { return k === 'events' ? '[]' : null; }, async put() {} } };
const ctx = { waitUntil: () => {} };
// Como em produção: os arquivos de `publico/` saem antes de o Worker ser chamado.
const get = async (/** @type {string} */ p, method = 'GET') => {
  const pedido = new Request('https://fotos.lucafchala.com' + p, { method });
  return servePublico(pedido) || worker.fetch(pedido, /** @type {any} */ (env), /** @type {any} */ (ctx));
};

describe('módulo gerado de fontes', () => {
  it('tem o Inter normal e itálico, e as fontes da apresentação do álbum', () => {
    expect(FONTS.map(f => `${f.family} ${f.style}`).sort()).toEqual(['Caveat normal', 'Inter italic', 'Inter normal', 'Open Sans italic', 'Open Sans normal']);
  });

  it.each(FONTS.map(f => [f.source, f]))('%s: o endereço gerado é o do arquivo de hoje', (_s, f) => {
    // É isto que substitui o "a CI regenera e compara" do build:legal: um
    // arquivo trocado sem regenerar reprova aqui, com a instrução de conserto.
    const noDisco = readFileSync(new URL('../' + f.source, import.meta.url));
    expect(f.sha256, `${f.source} mudou — rode npm run build:fonts`).toBe(sha256(noDisco));
    expect(f.bytes).toBe(noDisco.length);
  });

  it.each(FONTS.map(f => [f.path, f]))('%s: é WOFF2 e o nome carrega o hash do conteúdo', (_p, f) => {
    expect(readFileSync(new URL('../' + f.source, import.meta.url)).subarray(0, 4).toString('latin1')).toBe('wOF2');
    // O hash no nome é o que torna `immutable` seguro: conteúdo novo, URL nova.
    expect(f.path).toBe(`/fonts/${f.source.replace(/^fonts\//, '').replace(/\.woff2$/, '')}.${f.sha256.slice(0, 10)}.woff2`);
  });

  it('a licença acompanha a fonte', () => {
    // A SIL OFL exige que o texto da licença vá junto dos arquivos da fonte.
    const ofl = readFileSync(new URL('../fonts/OFL.txt', import.meta.url), 'utf8');
    expect(ofl).toMatch(/SIL OPEN FONT LICENSE Version 1\.1/);
    expect(ofl).toMatch(/The Inter Project Authors/);
    for (const [arq, autores] of [['OFL-OpenSans.txt', /The Open Sans Project Authors/], ['OFL-Caveat.txt', /The Caveat Project Authors/]]) {
      const txt = readFileSync(new URL('../fonts/' + arq, import.meta.url), 'utf8');
      expect(txt).toMatch(/SIL Open Font License, Version 1\.1/);
      expect(txt).toMatch(autores);
    }
  });
});

describe('rota /fonts/', () => {
  it.each(FONTS.map(f => [f.path, f]))('GET %s devolve o arquivo com cache imutável', async (_p, f) => {
    // O corpo é comparado byte a byte com o arquivo, NÃO por sha256: para o
    // CodeQL, o que `worker.fetch` devolve pode ser a resposta da troca de
    // senha (é o mesmo roteador), e hash rápido sobre isso vira alerta alto de
    // "senha com hash fraco" (js/insufficient-password-hash). Já aconteceu
    // neste teste; a comparação direta ainda é a prova mais forte das duas.
    const noDisco = readFileSync(new URL('../' + f.source, import.meta.url));
    const res = await get(f.path);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('font/woff2');
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    const corpo = Buffer.from(await res.arrayBuffer());
    expect(corpo.length).toBe(f.bytes);
    expect(corpo.equals(noDisco), 'bytes diferentes do arquivo').toBe(true);
  });

  it('HEAD tem o status do GET e não leva corpo', async () => {
    const res = await get(FONTS[0].path, 'HEAD');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('');
  });

  it.each([
    '/fonts/inter-latin-wght-normal.woff2',          // sem o hash
    '/fonts/inter-latin-wght-normal.0000000000.woff2', // hash de outra versão
    '/fonts/../wrangler.toml',
    '/fonts/',
  ])('%s não existe', async p => {
    expect((await get(p)).status).toBe(404);
  });
});

describe('páginas e CSP', () => {
  it('o @font-face declara cada arquivo gerado, com a faixa do subset e swap', () => {
    // As páginas comuns só declaram o Inter; a apresentação do álbum, o resto.
    const inter = FONTS.filter(f => f.family === 'Inter');
    expect(fontFaceCSS()).not.toMatch(/Open Sans|Caveat/);
    expect(fontFaceAlbumCSS()).not.toMatch(/'Inter'/);
    const css = fontFaceCSS() + fontFaceAlbumCSS();
    for (const f of FONTS) {
      expect(css).toContain(`font-family:'${f.family}';font-style:${f.style}`);
      expect(css).toContain(`font-style:${f.style}`);
      expect(css).toContain(`src:url(${f.path}) format('woff2')`);
      expect(css).toContain(`unicode-range:${f.unicodeRange}`);
    }
    expect(css.match(/font-display:swap/g)).toHaveLength(FONTS.length);
    expect(inter).toHaveLength(2);
  });

  it('o preload é da face normal, com crossorigin', () => {
    // Sem `crossorigin` o preload fica num pool diferente do da busca real
    // (fonte é sempre CORS) e o arquivo desce duas vezes.
    const normal = FONTS.find(f => f.family === 'Inter' && f.style === 'normal');
    expect(fontPreloadHTML()).toBe(`<link rel="preload" href="${normal?.path}" as="font" type="font/woff2" crossorigin>`);
  });

  it('a CSP só aceita fonte e estilo da própria origem', () => {
    const csp = contentSecurityPolicy('N');
    expect(csp).toContain("font-src 'self';");
    expect(csp).toContain("style-src 'self' 'unsafe-inline';");
    for (const h of ['fonts.googleapis.com', 'fonts.gstatic.com']) expect(csp).not.toContain(h);
  });
});
