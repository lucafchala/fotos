// Os arquivos que a Cloudflare serve sozinha, sem acordar o Worker (Workers Static Assets, `[assets]`
// do wrangler.toml): os scripts, as fontes e o PhotoSwipe. Não custam requisição, e o Worker tem
// metade do peso.
//
// A pasta `publico/` é montada no build (`npm run build:min`, também no `[build]` do wrangler.toml) e
// não vai para o repositório. O Worker só conhece os endereços (src/content/{min,fonts,vendor}.js).
// Eles levam o hash do conteúdo: arquivo novo é endereço novo, e por isso o cache pode ser de um ano.
//
// No node (testes e roteiros) não há Cloudflare na frente. Quem responde por esses endereços é o
// `servePublico()`, com os mesmos arquivos e os cabeçalhos que vão no `_headers`.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCRIPTS } from '../src/content/min.js';
import { FONTS } from '../src/content/fonts.js';
import { VENDOR } from '../src/content/vendor.js';
import { dataSecurityHeaders } from '../src/security.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLICO = join(ROOT, 'publico');
const TIPOS = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2' };
/** @param {string} path */
const tipoDe = path => TIPOS[/** @type {keyof typeof TIPOS} */ (path.slice(path.lastIndexOf('.') + 1))];

/** Os de sempre do site, mais o cache de um ano. @param {string} path */
const cabecalhos = path => ({ ...dataSecurityHeaders(tipoDe(path), { store: true }), 'Cache-Control': 'public, max-age=31536000, immutable' });

/** O `_headers`, que diz à Cloudflare com que cabeçalhos entregar cada arquivo. */
export function textoDoHeaders() {
  /** @type {Record<string, string>} */
  const comuns = { ...cabecalhos('/x.js') };
  delete comuns['Content-Type'];
  const regra = (/** @type {string} */ caminho, /** @type {Record<string, string>} */ h) => `${caminho}\n${Object.entries(h).map(([k, v]) => `  ${k}: ${v}\n`).join('')}`;
  return regra('/*', comuns) + Object.entries(TIPOS).map(([ext, tipo]) => regra(`/*.${ext}`, { 'Content-Type': tipo })).join('');
}

/**
 * Grava só se mudou: o `wrangler dev` vigia estas pastas, e regravar igual o fazia refazer o build sem
 * parar. Vai ao lado e troca de nome, porque os testes e os roteiros também leem daqui, e outra
 * execução em paralelo leria um pela metade.
 * @param {string} destino @param {string | Uint8Array} corpo
 */
export function gravaSeMudou(destino, corpo) {
  if (existsSync(destino) && readFileSync(destino).equals(Buffer.from(corpo))) return;
  const provisorio = `${destino}.${process.pid}.tmp`;
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(provisorio, corpo);
  renameSync(provisorio, destino);
}

/**
 * Monta a pasta.
 * @param {Record<string, { path: string, js: string }>} scripts o que o build-min.mjs acabou de gerar
 */
export function gravaPublico(scripts) {
  /** @type {Map<string, string | Uint8Array>} */
  const arquivos = new Map([
    ['/_headers', textoDoHeaders()],
    ...Object.values(scripts).map(s => /** @type {[string, string]} */ ([s.path, s.js])),
    ...[...FONTS, ...VENDOR].map(a => /** @type {[string, Uint8Array]} */ ([a.path, readFileSync(join(ROOT, a.source))])),
  ]);
  for (const [path, corpo] of arquivos) gravaSeMudou(join(PUBLICO, path), corpo);
  // O que sobrou de uma versão anterior não pode ser publicado junto.
  for (const e of readdirSync(PUBLICO, { recursive: true, withFileTypes: true })) {
    const path = join(e.parentPath, e.name).slice(PUBLICO.length).replaceAll('\\', '/');
    if (e.isFile() && !arquivos.has(path) && !path.endsWith('.tmp')) rmSync(join(PUBLICO, path), { force: true });
  }
}

const ENDERECOS = new Set([...Object.values(SCRIPTS), ...FONTS, ...VENDOR].map(a => a.path));

/** Monta a pasta se faltar algum arquivo dos endereços de hoje (clone novo, outro branch). */
export function garantePublico() {
  if (![...ENDERECOS, '/_headers'].every(p => existsSync(join(PUBLICO, p)))) execFileSync(process.execPath, [join(ROOT, 'scripts/build-min.mjs')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
}

/** O conteúdo de um arquivo, em texto. @param {string} path */
export const textoPublico = path => { garantePublico(); return readFileSync(join(PUBLICO, path), 'utf8'); };

/**
 * O que a Cloudflare faria antes de chamar o Worker: o arquivo, se o endereço é de um; `null` se não.
 * @param {Request} request
 */
export function servePublico(request) {
  const { pathname } = new URL(request.url);
  if (!ENDERECOS.has(pathname) || !/^(GET|HEAD)$/.test(request.method)) return null;
  garantePublico();
  return new Response(request.method === 'HEAD' ? null : readFileSync(join(PUBLICO, pathname)), { headers: cabecalhos(pathname) });
}
