// Os arquivos pequenos que ainda saem de dentro do Worker: manifestos, ícones e a imagem "em breve".
// Os scripts, as fontes e o PhotoSwipe a Cloudflare serve sozinha, sem passar por aqui (`publico/`).

import { dataSecurityHeaders } from './security.js';
import { ICONES } from './content/icons.js';
import { ICON_SVG } from './content/icon-svg.js';
import { OG_EM_BREVE_B64 } from './content/og-em-breve.js';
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
