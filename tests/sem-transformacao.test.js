// HTML com `no-transform` (6.18.3): sem ele a Cloudflare injeta em toda página
// um script que trava o celular lento. Como o mesmo cabeçalho desliga a
// compressão da borda, o Worker passa a comprimir, e errar a conta aqui é uma
// página ilegível (codificação que o navegador não lê) ou cinco vezes mais pesada.
import { describe, it, expect } from 'vitest';
import { htmlSemTransformacao, htmlSecurityHeaders, adminHtmlSecurityHeaders, dataSecurityHeaders } from '../src/security.js';
import worker from '../src/index.js';
import { withDurableObjects } from './helpers/do.js';

/** Um pedido como a Cloudflare entrega: o Accept-Encoding dela, e o do visitante em `cf`. */
function pedido(/** @type {string | undefined} */ clientAcceptEncoding, url = 'https://fotos.lucafchala.com/') {
  const r = new Request(url, { headers: { 'Accept-Encoding': 'gzip, br' } });
  Object.defineProperty(r, 'cf', { value: { clientAcceptEncoding } });
  return r;
}
const pagina = (/** @type {Record<string, string>} */ mais = {}) => new Response('<!doctype html><p>olá</p>', { headers: { ...htmlSecurityHeaders('N'), ...mais } });
const CHROME = 'gzip, deflate, br, zstd';

describe('htmlSemTransformacao', () => {
  it('HTML sai com no-transform e comprimido aqui, sem perder o que já tinha', async () => {
    const r = htmlSemTransformacao(pedido(CHROME), pagina());
    expect(r.headers.get('Cache-Control')).toBe('no-transform');
    expect(r.headers.get('Content-Encoding')).toBe('br');
    expect(r.headers.get('Vary')).toBe('Accept-Encoding');
    expect(r.headers.get('Content-Security-Policy')).toContain("'nonce-N'");
    // O runtime comprime a partir do cabeçalho; o corpo sai daqui em texto.
    expect(await r.text()).toBe('<!doctype html><p>olá</p>');
  });

  it('o Cache-Control que já existe continua valendo', () => {
    expect(htmlSemTransformacao(pedido(CHROME), pagina({ 'Cache-Control': 'private, no-cache' })).headers.get('Cache-Control')).toBe('private, no-cache, no-transform');
    const painel = htmlSemTransformacao(pedido(CHROME), new Response('x', { headers: adminHtmlSecurityHeaders('N') }));
    expect(painel.headers.get('Cache-Control')).toBe('no-store, no-cache, must-revalidate, max-age=0, no-transform');
  });

  it('a codificação é uma que o navegador disse que lê', () => {
    for (const [aceita, usa] of /** @type {[string, string][]} */ ([[CHROME, 'br'], ['gzip, deflate', 'gzip'], ['GZIP', 'gzip'], ['br;q=0.5, gzip', 'br'], ['br;q=0, gzip;q=1.0', 'gzip'], ['br; q=0.0, gzip', 'gzip']])) {
      expect(htmlSemTransformacao(pedido(aceita), pagina()).headers.get('Content-Encoding'), aceita).toBe(usa);
    }
  });

  it('sem saber o que o visitante lê, ou se ele não lê nenhuma: nada muda, a borda resolve', () => {
    // O Accept-Encoding do pedido diz "gzip, br" sempre: é o da Cloudflare, não o do visitante.
    for (const aceita of [undefined, '', 'identity', 'deflate', 'zstd', 'br;q=0', 'brx, xgzip']) {
      const antes = pagina();
      expect(htmlSemTransformacao(pedido(aceita), antes), String(aceita)).toBe(antes);
    }
    const semCf = pagina();
    expect(htmlSemTransformacao(new Request('https://fotos.lucafchala.com/', { headers: { 'Accept-Encoding': CHROME } }), semCf)).toBe(semCf);
  });

  it('só HTML com corpo: JSON, foto, resposta vazia e a já comprimida passam intactas', () => {
    for (const r of [
      new Response('{}', { headers: dataSecurityHeaders('application/json; charset=utf-8') }),
      new Response('RIFF', { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=14400' } }),
      new Response(null, { headers: htmlSecurityHeaders('N') }),
      pagina({ 'Content-Encoding': 'gzip' }),
    ]) expect(htmlSemTransformacao(pedido(CHROME), r)).toBe(r);
  });

  it('status e cookies continuam, um por um', () => {
    const r = new Response('<p>não achei</p>', { status: 404, headers: htmlSecurityHeaders('N') });
    r.headers.append('Set-Cookie', 'a=1; Path=/');
    r.headers.append('Set-Cookie', 'b=2; Path=/; Expires=Thu, 01 Jan 2026 00:00:00 GMT');
    const s = htmlSemTransformacao(pedido(CHROME), r);
    expect(s.status).toBe(404);
    expect(s.headers.getSetCookie()).toEqual(['a=1; Path=/', 'b=2; Path=/; Expires=Thu, 01 Jan 2026 00:00:00 GMT']);
  });
});

describe('no site', () => {
  const env = withDurableObjects({ FOTOS: { async get() { return null; }, async put() {}, async delete() {}, async list() { return { keys: [], list_complete: true, cursor: null }; } } });
  const ctx = { waitUntil() {} };

  it('home, documento e página que não existe passam por aqui; robots.txt e API, não', async () => {
    for (const c of ['/', '/sobre', '/privacidade', '/nao-existe']) {
      const r = await worker.fetch(pedido(CHROME, 'https://fotos.lucafchala.com' + c), env, /** @type {any} */ (ctx));
      expect(r.headers.get('Cache-Control'), c).toMatch(/(^|, )no-transform$/);
      expect(r.headers.get('Content-Encoding'), c).toBe('br');
    }
    for (const c of ['/robots.txt', '/api/destaque', '/manifest.json']) {
      const r = await worker.fetch(pedido(CHROME, 'https://fotos.lucafchala.com' + c), env, /** @type {any} */ (ctx));
      expect(r.headers.has('Content-Encoding'), c).toBe(false);
    }
  });
});
