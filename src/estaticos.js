// Arquivos servidos de dentro do Worker: manifestos, ícones, fontes, a imagem "em breve",
// o PhotoSwipe e os scripts da galeria e do painel.

import { dataSecurityHeaders } from './security.js';
import { ICONES } from './content/icons.js';
import { ICON_SVG } from './content/icon-svg.js';
import { FONTS } from './content/fonts.js';
import { OG_EM_BREVE_B64 } from './content/og-em-breve.js';
import { VENDOR } from './content/vendor.js';
import { SCRIPTS } from './content/min.js';
import { DOMINIOS_DE_ALBUM, PALETA_ALBUM } from './config.js';

export function handleManifest() {
  const manifest = {
    name: 'fotos · Luca F. Chala',
    short_name: 'fotos',
    description: 'Galeria de fotos de Luca F. Chala',
    // A galeria, não o painel: com `/dashboard` aqui, instalar o PWA a partir
    // da galeria abriria o app direto na tela de login do admin.
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0a0a0a',
    theme_color: '#0a0a0a',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    status: 200,
    headers: { ...dataSecurityHeaders('application/manifest+json', { store: true }), 'Cache-Control': 'public, max-age=86400' },
  });
}

export const ICONES_PNG = Object.fromEntries(ICONES.map(i => [i.rota, i]));

/** @param {string} rota */
export function handleIconePng(rota) {
  const icone = ICONES_PNG[rota];
  const bytes = Uint8Array.from(atob(icone.b64), c => c.charCodeAt(0));
  return new Response(bytes, {
    status: 200,
    headers: { ...dataSecurityHeaders('image/png', { store: true }), 'Cache-Control': 'public, max-age=604800' },
  });
}

export function handleIcon() {
  const svg = ICON_SVG;
  return new Response(svg, {
    status: 200,
    headers: { ...dataSecurityHeaders('image/svg+xml', { store: true }), 'Cache-Control': 'public, max-age=604800' },
  });
}

export function handleComingSoonOgImage() {
  const bytes = Uint8Array.from(atob(OG_EM_BREVE_B64), c => c.charCodeAt(0));
  return new Response(bytes, {
    status: 200,
    headers: { ...dataSecurityHeaders('image/png', { store: true }), 'Cache-Control': 'public, max-age=604800' },
  });
}

// Os WOFF2 do Inter, servidos daqui em vez do Google Fonts (#131). O nome leva
// um pedaço do sha256 do arquivo (ver scripts/build-fonts.mjs), então a URL
// muda sempre que o conteúdo muda — daí poder dizer `immutable` por um ano sem
// risco de prender alguém numa fonte velha.
//
// Decodificado uma vez por isolate: o base64 tem ~65 KB por face, e toda
// página pede a fonte. `new Response()` COPIA os bytes que recebe, então
// reaproveitar o mesmo Uint8Array entre respostas é seguro (o teste em
// tests/workers/ prova isso no workerd, não num dublê).
export const FONT_BY_PATH = new Map(FONTS.map(f => [f.path, f]));
/** @type {Map<string, Uint8Array>} */
const fontBytes = new Map();

/** @param {string} path */
export function handleFont(path) {
  let bytes = fontBytes.get(path);
  if (!bytes) {
    const font = /** @type {typeof FONTS[number]} */ (FONT_BY_PATH.get(path));
    // Laço simples, não `Uint8Array.from(str, fn)`: o callback por byte custava
    // ~6–8 ms de CPU por fonte (medido em node, set/2026) — quase todo o
    // orçamento de 10 ms do plano gratuito, pago na 1ª fonte de cada isolate
    // novo. Numa rajada de público a Cloudflare abre muitos isolates de uma vez.
    const bin = atob(font.b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    fontBytes.set(path, bytes);
  }
  return new Response(bytes, {
    status: 200,
    headers: { ...dataSecurityHeaders('font/woff2', { store: true }), 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}

export const VENDOR_BY_PATH = new Map(VENDOR.map(v => [v.path, v]));

/** @param {string} path */
export function handleVendor(path) {
  const v = /** @type {typeof VENDOR[number]} */ (VENDOR_BY_PATH.get(path));
  return new Response(v.texto, {
    status: 200,
    headers: { ...dataSecurityHeaders(v.contentType, { store: true }), 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}

/** Os scripts da galeria e do painel, minificados no build (npm run build:min). */
export const SCRIPT_BY_PATH = new Map(Object.values(SCRIPTS).map(s => [s.path, s.js]));

/** @param {string} path */
export function handleScript(path) {
  return new Response(SCRIPT_BY_PATH.get(path), {
    status: 200,
    headers: { ...dataSecurityHeaders('text/javascript; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}

/**
 * O manifesto do álbum com domínio próprio (v3.8.4): o iPhone só manda aviso
 * para o site adicionado à Tela de Início, e isso pede um manifesto.
 * @param {URL} url
 */
export function handleManifestDoAlbum(url) {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const a = Object.hasOwn(DOMINIOS_DE_ALBUM, host) ? DOMINIOS_DE_ALBUM[host] : null;
  const manifest = {
    name: a ? `${a.titulo} · ${a.linha}` : 'fotos · Luca F. Chala',
    short_name: a ? a.titulo : 'fotos',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: a ? PALETA_ALBUM.bg : '#0a0a0a',
    theme_color: a ? PALETA_ALBUM.bg : '#0a0a0a',
    icons: [
      { src: '/apple-touch-entrenos.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
      { src: '/icon-entrenos.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { ...dataSecurityHeaders('application/manifest+json', { store: true }), 'Cache-Control': 'public, max-age=86400' } });
}
