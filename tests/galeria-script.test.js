// #252: o script da galeria sai como arquivo com nome de hash e cache de um
// ano, não dentro do HTML de cada visita.
import { describe, it, expect } from 'vitest';
import worker from '../src/index.js';
import { galeriaHTML } from '../src/ui/galeria.js';
import { GALERIA_JS } from '../src/ui/galeria-js.js';
import { SCRIPTS } from '../src/content/min.js';
import { GALERIA_EXTRA_JS } from '../src/ui/galeria-js-extra.js';
import { EVENTO } from './helpers/paginas.js';

const listagem = {
  v: 1, pasta: 'RAIZ', em: '2026-11-14T12:00:00.000Z', truncada: false, total: 1, videos: 0, outros: 0, rk: {},
  secoes: [{ nome: '', caminho: '', fotos: [['FOTO_AAAAAAAAAA', 6000, 4000, 'a.jpg', 1000]] }],
};

describe('script da galeria como arquivo', () => {
  it('a página aponta para o arquivo, com nonce e defer, e não leva o texto', () => {
    const html = galeriaHTML({ event: EVENTO, listagem, erro: null, nonce: 'N', dono: false });
    expect(GALERIA_JS.path).toMatch(/^\/galeria\.[0-9a-f]{10}\.js$/);
    // Com o endereço do que ela só busca no toque (o vídeo das favoritas, o ZIP e a escolha de várias).
    expect(html).toContain(`<script src="${GALERIA_JS.path}" data-retro="${SCRIPTS.retro.path}" data-zip="${SCRIPTS.zip.path}" data-selecao="${SCRIPTS.selecao.path}" data-grade="${SCRIPTS.grade.path}" data-barra="${SCRIPTS.barra.path}" nonce="N" defer></script>`);
    expect(html).not.toContain('function linkDireto');
    // Os dados continuam no HTML, ANTES do script (defer roda depois deles).
    expect(html.indexOf('id="g-dados"')).toBeLessThan(html.indexOf(GALERIA_JS.path));
  });

  it('a rota serve o texto com cache imutável; outro hash é 404', async () => {
    const env = { EVENTS: { get: async () => null, put: async () => {}, list: async () => ({ keys: [] }) } };
    const ctx = { waitUntil() {}, passThroughOnException() {} };
    const r = await worker.fetch(new Request(`https://fotos.lucafchala.com${GALERIA_JS.path}`), /** @type {any} */ (env), /** @type {any} */ (ctx));
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toMatch(/^text\/javascript/);
    expect(r.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(await r.text()).toBe(SCRIPTS.galeria.js);
    const outro = await worker.fetch(new Request('https://fotos.lucafchala.com/galeria.0000000000.js'), /** @type {any} */ (env), /** @type {any} */ (ctx));
    expect(outro.status).toBe(404);
  });

  it('os downloads vêm num segundo arquivo imutável, citado pelo principal e fora do HTML (#254)', async () => {
    expect(GALERIA_EXTRA_JS.path).toMatch(/^\/galeria-extra\.[0-9a-f]{10}\.js$/);
    expect(GALERIA_JS.texto).toContain(GALERIA_EXTRA_JS.path);
    expect(GALERIA_JS.texto).not.toContain('function baixaZip');
    expect(GALERIA_EXTRA_JS.texto).toContain('function baixaZip');
    const html = galeriaHTML({ event: EVENTO, listagem, erro: null, nonce: 'N', dono: false });
    expect(html).not.toContain(GALERIA_EXTRA_JS.path);
    const env = { EVENTS: { get: async () => null, put: async () => {}, list: async () => ({ keys: [] }) } };
    const ctx = { waitUntil() {}, passThroughOnException() {} };
    const r = await worker.fetch(new Request(`https://fotos.lucafchala.com${GALERIA_EXTRA_JS.path}`), /** @type {any} */ (env), /** @type {any} */ (ctx));
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(await r.text()).toBe(SCRIPTS['galeria-extra'].js);
  });
});
