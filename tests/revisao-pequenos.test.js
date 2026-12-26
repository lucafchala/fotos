// Três correções pequenas da revisão de 29/11/2026 (versão 5.2.5):
//  1. galeria vazia (foto durável do D1 com 0 fotos) fora dos sitemaps;
//  2. anel de foco visível nos campos que tinham `outline: none`;
//  3. prazo (`signal`) nas chamadas de saída que não tinham.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { d1Sqlite } from './helpers/d1.js';
import { withDurableObjects } from './helpers/do.js';
import { galleryHTML } from '../src/ui/gallery.js';
import { eventHTML } from '../src/ui/event.js';
import { rekognition } from '../src/aws.js';
import { avisaIndexNow } from '../src/indexnow.js';
import { copiaOriginalParaR2 } from '../src/foto-rota.js';
import { limpaMemoDoR2 } from '../src/r2-limite.js';
import { PRAZO_REDE_CURTO_MS, PRAZO_COPIA_ORIGINAL_MS } from '../src/config.js';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const evento = (/** @type {string} */ slug, /** @type {string} */ pasta) => ({
  id: slug, slug, title: `Galeria ${slug}`, accessType: 'public', galeriaCapitulos: false, comingSoon: false, visible: true,
  driveUrl: `https://drive.google.com/drive/folders/${pasta}`,
});
const VAZIA = evento('vazia', 'PASTA_VAZIA_0001');
const CHEIA = evento('cheia', 'PASTA_CHEIA_0001');
const CORTADA = evento('cortada', 'PASTA_CORTADA_001');

function kv(/** @type {any[]} */ eventos) {
  const store = new Map([['events', JSON.stringify(eventos)]]);
  return { async get(/** @type {string} */ k) { return store.has(k) ? store.get(k) : null; }, async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); },
    async delete() {}, async list() { return { keys: [], list_complete: true, cursor: null }; } };
}
function semeia(/** @type {any} */ d1, /** @type {string} */ chave, /** @type {string} */ slug, /** @type {any} */ dados) {
  d1.sqlite.prepare('INSERT INTO galeria_snapshot (chave, slug, ctx, hash, em, dados) VALUES (?, ?, ?, ?, ?, ?)')
    .run(chave, slug, 'm28#x', 'h', '2026-11-29T00:00:00Z', JSON.stringify({ v: 3, secoes: [], videos: 0, outros: 0, em: '2026-11-29T00:00:00Z', ...dados }));
}
async function pede(/** @type {any} */ d1, /** @type {string} */ caminho) {
  vi.resetModules();
  const w = (await import('../src/index.js')).default;
  const env = withDurableObjects({ FOTOS: kv([VAZIA, CHEIA, CORTADA]), ...(d1 ? { CONSENT_DB: d1 } : {}), GOOGLE_DRIVE_API_KEY: 'CHAVE' });
  const r = await w.fetch(new Request(`https://fotos.lucafchala.com${caminho}`, { headers: { 'CF-Connecting-IP': '203.0.113.7' } }), env, { waitUntil() {} });
  return r.text();
}

describe('galeria vazia fora dos sitemaps', () => {
  function banco() {
    const d1 = d1Sqlite();
    semeia(d1, 'PASTA_VAZIA_0001', 'vazia', { pasta: 'PASTA_VAZIA_0001', total: 0, truncada: false });
    semeia(d1, 'PASTA_CHEIA_0001', 'cheia', { pasta: 'PASTA_CHEIA_0001', total: 7, truncada: false });
    // Lista cortada pelo teto de chamadas antes de achar foto: não conta como vazia.
    semeia(d1, 'PASTA_CORTADA_001', 'cortada', { pasta: 'PASTA_CORTADA_001', total: 0, truncada: true });
    return d1;
  }

  it('/sitemap.xml não lista a galeria vazia, e segue listando as outras (e a página do projeto)', async () => {
    const xml = await pede(banco(), '/sitemap.xml');
    expect(xml).not.toContain('/galeria/vazia');
    expect(xml).toContain('/galeria/cheia');
    expect(xml).toContain('/galeria/cortada');
    expect(xml).toContain('https://fotos.lucafchala.com/vazia');
  });

  it('/sitemap-galerias.xml não aponta para o sitemap que dá 404', async () => {
    const xml = await pede(banco(), '/sitemap-galerias.xml');
    expect(xml).not.toContain('sitemap-galeria-vazia.xml');
    expect(xml).toContain('sitemap-galeria-cheia.xml');
    expect(xml).toContain('sitemap-galeria-cortada.xml');
  });

  it('sem foto durável (sem D1 ou sem linha), tudo segue listado como antes', async () => {
    expect(await pede(d1Sqlite(), '/sitemap-galerias.xml')).toContain('sitemap-galeria-vazia.xml');
    expect(await pede(undefined, '/sitemap-galerias.xml')).toContain('sitemap-galeria-vazia.xml');
  });
});

describe('anel de foco', () => {
  it('a busca da home tem :focus-visible com anel', () => {
    expect(galleryHTML([], null, 'N')).toContain('.search-input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}');
  });
  it('os campos do formulário de remoção têm :focus-visible com anel', () => {
    const html = eventHTML(/** @type {any} */ ({ ...CHEIA, date: '2026-06-01' }), 2026, '', 'N');
    expect(html).toContain('.rem-field input:focus-visible,.rem-field select:focus-visible,.rem-field textarea:focus-visible{outline:2px solid var(--accent);outline-offset:2px}');
  });
});

describe('prazo nas chamadas de saída', () => {
  it('Rekognition e IndexNow passam `signal` com o prazo curto', async () => {
    const espia = vi.spyOn(globalThis.AbortSignal, 'timeout');
    const f = vi.fn(async () => new Response('{}'));
    await rekognition({ chave: 'AKID', segredo: 'x'.repeat(40), regiao: 'sa-east-1' }, 'ListCollections', {}, { fetch: /** @type {any} */ (f) });
    expect(/** @type {any} */ (f.mock.calls[0])[1].signal).toHaveProperty('aborted', false);
    const g = vi.fn(async () => new Response(null, { status: 200 }));
    const store = new Map();
    const env = { FOTOS: { async get(/** @type {string} */ k) { return store.get(k) ?? null; }, async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); } } };
    await avisaIndexNow(/** @type {any} */ (env), ['https://fotos.lucafchala.com/a'], /** @type {any} */ (g));
    expect(/** @type {any} */ (g.mock.calls[0])[1].signal).toHaveProperty('aborted', false);
    expect(espia).toHaveBeenCalledWith(PRAZO_REDE_CURTO_MS);
  });

  it('a cópia de um original para o R2 (até 512 MB) tem prazo longo, não curto', async () => {
    expect(PRAZO_COPIA_ORIGINAL_MS).toBeGreaterThanOrEqual(5 * 60_000);
    const espia = vi.spyOn(globalThis.AbortSignal, 'timeout');
    const f = vi.fn(async () => new Response('ORIGINAL'));
    limpaMemoDoR2();
    const env = { FOTOS: { async get(/** @type {string} */ k) { return k === 'r2:uso' ? JSON.stringify({ bytes: 0, objetos: 0, em: Date.now() }) : null; } }, FOTOS_R2: { async put() {} } };
    await copiaOriginalParaR2(/** @type {any} */ (env), 'ID_ORIGINAL_0001', 'https://drive/x', {}, 8, 'image/jpeg', /** @type {any} */ (f));
    expect(/** @type {any} */ (f.mock.calls[0])[1].signal).toHaveProperty('aborted', false);
    expect(espia).toHaveBeenCalledWith(PRAZO_COPIA_ORIGINAL_MS);
  });
});
