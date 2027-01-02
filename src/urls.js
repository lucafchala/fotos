// Endereços que o dono cola: https, miniatura do Drive, vídeo e playlist do YouTube, tags do topo.

// Request a resized variant of a Google-Drive-hosted thumbnail so the gallery
// grid loads small images instead of full-resolution originals. Non-Drive URLs
// (or URLs we don't recognise) are returned untouched. The original files in
// Drive are never altered.
//
// `webp` acrescenta `-rw`, a opção do lh3 que devolve WebP. Ela NÃO é usada
// sozinha em nenhum `src`: só dentro de um `<source type="image/webp">`, onde
// um navegador sem WebP nunca chega a pedir a URL. Assim o formato não depende
// de o Google acertar a negociação por `Accept` — a decisão é do browser, antes
// da requisição existir.
/**
 * @param {string} url
 * @param {number} width
 * @param {{ webp?: boolean }} [opts]
 */
export function sizedDriveThumb(url, width, { webp = false } = {}) {
  if (!url || typeof url !== 'string') return url || '';
  const m = url.match(/^(https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]+)(=.*)?$/);
  return m ? `${m[1]}=w${width}${webp ? '-rw' : ''}` : url;
}

// Lista de candidatos para `srcset`, uma entrada por largura. O descritor `w`
// bate exatamente com o `=wN` pedido ao lh3, então o browser escolhe sabendo o
// tamanho real do arquivo — sem isso o `sizes` não tem o que comparar.
//
// Devolve STRING VAZIA para URL que não é do lh3, em vez de inventar
// candidatos. Um `srcset` com larguras que o host não respeita faria o browser
// baixar o mesmo arquivo achando que escolheu — pior que não ter `srcset`, que
// é o caso em que o `src` sozinho já está correto. Mesma regra de
// sizedDriveThumb(): o que não reconhecemos passa intacto.
/**
 * @param {string} url
 * @param {number[]} widths
 * @param {{ webp?: boolean }} [opts]
 * @returns {string} `"<url>=w300 300w, <url>=w600 600w"` ou `''`
 */
export function driveSrcset(url, widths, { webp = false } = {}) {
  if (!url || typeof url !== 'string') return '';
  if (!/^https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]+(=.*)?$/.test(url)) return '';
  return widths.map(w => `${sizedDriveThumb(url, w, { webp })} ${w}w`).join(', ');
}

// Coerce a URL to https and reject script-executing schemes. href/src are
// script sinks — drop javascript:/data:/anything non-https.
/**
 * @param {unknown} url
 */
export function toHttps(url) {
  if (typeof url !== 'string') return ''; // was: threw on non-string (e.g. a number from a backup)
  const u = url.startsWith('http://') ? 'https://' + url.slice(7) : url;
  return /^https:\/\//i.test(u) ? u : '';
}

// Render-time guard for href/src values. toHttps() sanitizes on write, but
// stored data can predate that or bypass it (a restored backup merged
// verbatim), and escape() alone does NOT stop `javascript:` in an href — it
// only escapes the surrounding quotes.
//
// ATENÇÃO — allowlist de ESQUEMA, não escape de HTML: a URL crua pode conter
// aspas (`https://x/" onload="alert(1)`). Em atributo HTML componha as duas:
// escape(safeUrl(x)) — safeUrl mata `javascript:`, escape mata a quebra de
// atributo. Em atribuição de propriedade (el.href = x) safeUrl basta.
/**
 * @param {unknown} url
 */
export function safeUrl(url) {
  return toHttps(url);
}

// ID de vídeo do YouTube a partir do que o dono colar no painel: link de
// watch, youtu.be, shorts, embed (inclusive youtube-nocookie) ou o próprio ID.
// Guarda-se só o ID, e as páginas montam as URLs com host fixo — nada do que
// foi colado chega a um href ou src. Qualquer outra coisa vira ''.
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
  'youtu.be', 'www.youtube-nocookie.com', 'youtube-nocookie.com']);
/**
 * @param {unknown} v
 * @returns {string}
 */
export function youtubeIdFrom(v) {
  const s = String(v ?? '').trim();
  if (YT_ID.test(s)) return s;
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`); } catch { return ''; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
  if (!YT_HOSTS.has(u.hostname.toLowerCase())) return '';
  const partes = u.pathname.split('/').filter(Boolean);
  const id = u.hostname.toLowerCase() === 'youtu.be'
    ? partes[0]
    : partes[0] === 'watch' || partes.length === 0
      ? u.searchParams.get('v')
      : ['shorts', 'embed', 'live', 'v'].includes(partes[0]) ? partes[1] : null;
  return id && YT_ID.test(id) ? id : '';
}

// Os vídeos além da capa (#209), em `youtubeMais`: [{ id, vertical }]. Campo
// NOVO ao lado de `youtubeId`, e não uma lista no lugar dele, de propósito: o
// deploy reverte sozinho quando o smoke reprova, e a versão anterior continua
// lendo `youtubeId` e ignorando o resto — com a capa virando lista, uma
// reversão apagaria o vídeo de capa de todo projeto que o tivesse.
//
// Aceita o que o painel manda (links colados, um por linha, com " vertical"
// opcional no fim) e o que já está gravado ({ id, vertical }), então serve
// também ao restore. Link de Shorts é vertical sem precisar dizer: o YouTube
// não informa a proporção sem a API, mas o formato do link informa.
export const MAX_VIDEOS_EXTRAS = 5;

// Playlist do YouTube em `youtubeMais`: { id: <ID da lista>, vertical: false,
// lista: true }. O ID da lista (PL…, UU…, FL…, OL…) tem outro tamanho que o de
// vídeo (11), então uma versão anterior do código — que o deploy pode
// restaurar sozinho — descarta o item em vez de montar um src errado. Só
// entra link que É a lista (`/playlist?list=` ou `/embed/videoseries?list=`)
// ou o próprio ID: `watch?v=X&list=Y` segue sendo o vídeo X, como sempre foi.
// Mix automático (RD…) não entra: o player embutido não o toca.
const YT_LISTA = /^(?:PL|UU|FL|OL)[A-Za-z0-9_-]{10,60}$/;
/**
 * @param {unknown} v
 * @returns {string}
 */
export function youtubeListaIdFrom(v) {
  const s = String(v ?? '').trim().slice(0, 2048);
  if (YT_LISTA.test(s)) return s;
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`); } catch { return ''; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
  const host = u.hostname.toLowerCase();
  if (!YT_HOSTS.has(host) || host === 'youtu.be') return '';
  const partes = u.pathname.split('/').filter(Boolean);
  const ehLista = (partes.length === 1 && partes[0] === 'playlist')
    || (partes.length === 2 && partes[0] === 'embed' && partes[1] === 'videoseries');
  const id = ehLista ? u.searchParams.get('list') : '';
  return id && YT_LISTA.test(id) ? id : '';
}

// Os vídeos além da capa (#209), em `youtubeMais`: [{ id, vertical, lista? }].
// Campo NOVO ao lado de `youtubeId`, e não uma lista no lugar dele, de propósito: o
// deploy reverte sozinho quando o smoke reprova, e a versão anterior continua
// lendo `youtubeId` e ignorando o resto — com a capa virando lista, uma
// reversão apagaria o vídeo de capa de todo projeto que o tivesse.
//
// Aceita o que o painel manda (links colados, um por linha, com " vertical"
// opcional no fim) e o que já está gravado ({ id, vertical, lista? }), então serve
// também ao restore. Link de Shorts é vertical sem precisar dizer: o YouTube
// não informa a proporção sem a API, mas o formato do link informa.
/**
 * @param {unknown} v
 * @returns {{ id: string, vertical: boolean, lista?: true }[]}
 */
export function youtubeMaisFrom(v) {
  const itens = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\r?\n/) : [];
  /** @type {{ id: string, vertical: boolean, lista?: true }[]} */
  const out = [];
  const vistos = new Set();
  for (const item of itens.slice(0, 50)) {
    if (out.length >= MAX_VIDEOS_EXTRAS) break;
    let id = '';
    let vertical = false;
    let lista = false;
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const o = /** @type {Record<string, unknown>} */ (item);
      if (o.lista === true) {
        id = typeof o.id === 'string' && YT_LISTA.test(o.id) ? o.id : '';
        lista = !!id;
      } else {
        id = typeof o.id === 'string' && YT_ID.test(o.id) ? o.id : '';
        vertical = o.vertical === true;
      }
    } else if (typeof item === 'string') {
      let s = item.trim().slice(0, 2048);
      const sufixo = s.match(/\s+vertical$/i);
      if (sufixo) { vertical = true; s = s.slice(0, sufixo.index).trim(); }
      id = youtubeListaIdFrom(s);
      if (id) { lista = true; vertical = false; } else {
        id = youtubeIdFrom(s);
        if (/\/shorts\//i.test(s)) vertical = true;
      }
    }
    if (!id || vistos.has(id)) continue;
    vistos.add(id);
    out.push(lista ? { id, vertical: false, lista: true } : { id, vertical });
  }
  return out;
}

// As tags acima do título da página do projeto (`tagsTopo`, texto, uma por
// linha). Duas são do site: `data` e `vídeos` (a data do projeto e "Com
// vídeos"); qualquer outra linha é uma tag de texto livre. A ordem das linhas
// é a ordem na página, e linha omitida some. Campo vazio = o padrão de sempre
// (data e vídeos), então projeto antigo não muda.
export const TAGS_TOPO_MAX = 8;
/**
 * @param {unknown} v
 * @returns {{ tipo: 'data' | 'videos' | 'texto', texto: string }[]}
 */
export function tagsTopoFrom(v) {
  const linhas = (typeof v === 'string' ? v.split(/\r?\n/) : [])
    .map(l => l.replace(/\p{Cc}/gu, '').trim().slice(0, 40)).filter(Boolean).slice(0, TAGS_TOPO_MAX);
  if (!linhas.length) return [{ tipo: 'data', texto: '' }, { tipo: 'videos', texto: '' }];
  return linhas.map(l => {
    const k = l.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return k === 'data' ? { tipo: /** @type {const} */ ('data'), texto: '' }
      : k === 'videos' || k === 'com videos' ? { tipo: /** @type {const} */ ('videos'), texto: '' }
      : { tipo: /** @type {const} */ ('texto'), texto: l };
  });
}
