// Arquivos servidos de dentro do Worker: manifestos, ícones, fontes, a imagem
// "em breve" e o PhotoSwipe.

import { dataSecurityHeaders } from './security.js';
import { ICONES } from './content/icons.js';
import { ICON_SVG } from './content/icon-svg.js';
import { FONTS } from './content/fonts.js';
import { VENDOR } from './content/vendor.js';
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

// Static social-preview placeholder for events still marked "comingSoon" — a
// branded "em breve" card, so the cover (which is still subject to change)
// never gets baked into a link preview.
const COMING_SOON_OG_IMAGE_B64 = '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yWTy3e9+t1zId21U3NShMtt/rV9fX59Op81m8+jRo4uLi71er1qths/41FNPLSwsjMfjy5cvLy0t1ev1+zgC77zzzttvv12e71IUxfe+971/8A/+wec+97nNzc1Wq3Xw4MFLly7dyKLZ6w7vd77znR3DWxTFr//6r//Wb/1WlmVZln3mM5956aWXbqF/7uzLV61W19fXX3/99V/91V8dDodHjhw5ePDghQsXwhce1pQeO3Zs//794/G42+3++Mc/DvOcN/u9UavVTp48+eKLL173zJ7wzdNoNPzPE0AQAnAviqjT6YQZp+v+Zn+zq0bLDzudTk+dOnXgwIH5+flPfvKTL730UrkZ78SJE0mSTCaT8ID7Oxc0MzPTaDSazWaIk9BFJ0+e/MIXvnBHhrfdbofJse1zpP/u3/27r3zlK7Ozs1mWzc3NXTtXdl9evjiOf/SjH335y1/O87zb7T799NOnT58un1uWZc8991y9Xg9zp6+99totRHJIvnCCa6fTue7s4k3dZgHAg8DF9AC72PRDTCaTcFjoLXzMcFzke++9l6ZpFEXPPfdcOEEky7LZ2dlPfvKTRVGsrq5evnz51qLiDtra2hqPx8PhcDAYDIfDXq9XFMWTTz45nU6TJBmNRhcuXLidA06Ka+y4we/WkvuOv3xh1ejJkyfPnTtXr9fTNH3++efL5aZ5nrdarWeeeWYymTSbzXfeeecGz579sM+VZdmHPXM1CLDrmCEE2K2uncLa/k+hK27h5M+wWPHcuXO9Xm9paempp56an58fjUaTyeSTn/zk4uJipVI5derU5uZmtVpN0/R+fflFURw9ejRJkrJLm83mpz/96c985jN5ns/Pz3/jG99YXl6+2UNltptMJuPxePsM4XQ6/dznPre4uLi1tdXtdi9fvjwej29qD+FdevniON7c3HzllVeefPLJ4XD4xBNP7N27d2VlpV6vj0ajY8eOHTp0aDKZtFqtH/3oR2HL5S3PELZarQ/7kkejkQ2EAIIQgLsuy7KZmZnf+73fu/af8jxvt9t//ud//sd//Me30CrlJYSnT5/eu3fvnj17jh079pOf/KQoihMnToS1o2+88cbN3uhwx2M4TdO/9bf+1vZkCqezTCaTK1eufOtb3/rhD394a6kWBiGO4yNHjoxGozLYkiQ5evTo3/gbfyNN0ziO8zz/wQ9+cGtnqNzxly9s8HvllVe+8pWvFEUxOzt7/PjxCxcuNJvNNE2fffbZcITM1atX33jjjVtb5homXX/5l3/5i1/84rWXHCZJsrW19bWvfS3sOJWFAIIQgLsrjuOFhYXrFkWn05mZmbnlX8qjKMqy7PXXX//85z8fx/Hzzz//7//9vw+3UOR5PhgM3n777c985jP3/Zf+arW6/YjOsJgzFNrRo0cvX758+vTpZrN5C88zz/OZmZl/+A//4fYxCbORYc6w1Wr9q3/1r954441b+/h3/OULc3fnzp07efJkeJmef/757373u2E16YkTJ8IpQS+//PLq6urtdPLMzEyn07n27eEWjXt85CwAghDg0ZVl2fnz56/NhjDF1Ov1bvmm+FAXb7311ubm5szMzNNPP91oNA4cOHDgwIEoik6dOtXr9W55E9odEQrkpZde2n6rRBzHi4uLzzzzzBNPPHH06NFf/uVf/sM//MMf//jHMzMzt7aks9FolPcQltvkKpXK2bNnv/3tb//whz+85RNl7sbLF57kj370o+eeey4cK7q0tLSysvL4448fPnx4Op2Gg2dup9miKOr1euESyGtfjtFolGWZ/2ECCEIA7rokSTY3N//ZP/tn4Yrz63bFrYVQ5YP1hxcvXjx9+vSzzz67tLR08ODBo0ePhvM8f/rTn4Y2uL8jEMfxd77znXfffTes3iyf0uHDh3/3d393YWGhWq3+vb/39957771wtcPNlk+apu+99164cTFN0wMHDuzZsydN02q1GuYGu93uLffP3Xj5wubP119/fW1trdlszs/PHz9+fHl5+cSJE61WazweX7hw4d13363X67f2XZFlWbvd/tM//dM/+ZM/ue4po2GG9sMOTQXgwWRpB8AulmVZ+iFu85fyKIryPH/99dfDhezHjx8/duxYOLnkzTffDMVy37/8VqtVq9U6H2i3291u9+zZs9///vdbrdbW1taePXuOHj163cvfP7Y2R6PRP//n//xrX/va7//+73/ta1/7wz/8w3CmaJIkf+fv/J1Op3P7s2F39uULGb+ysvLmm2+Gqctnn322Uqk888wzaZo2Go1XX311c3MzXDF/y4qi+LCnbXoQQBACcE8lSVKtVpPrieP4dhYHhlNV3nzzzeFwmKbpX/krf+XJJ58siuLMmTPLy8u3dkblHXftcwiThGFhZxRFURTdzl7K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';

export function handleComingSoonOgImage() {
  const bytes = Uint8Array.from(atob(COMING_SOON_OG_IMAGE_B64), c => c.charCodeAt(0));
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
