// O domínio próprio do álbum (entrenos2026.com): o que cada endereço curto
// serve.

import { INDEXNOW_CAMINHO, respostaDaChave } from './indexnow.js';
import { getEvents } from './projetos.js';
import { albumAbertoAoPublico, filhosDoAlbum, quemFazOAlbum } from './albuns.js';
import { RESERVED_SLUGS } from './slug.js';
import { escape } from './html.js';
import { emBreveHTML } from './ui/em-breve.js';
import { generateNonce, htmlSecurityHeaders, dataSecurityHeaders } from './security.js';
import { DOMINIOS_DE_ALBUM, PALETA_ALBUM } from './config.js';
import { SITE_URL, redirect, semComentarios } from './respostas.js';
import { handleRobots } from './sitemap.js';
import { temPrevia, temEditora } from './rota-previa.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

/**
 * O desvio de um domínio de álbum, ou null quando a requisição segue o
 * roteamento normal (outro domínio, ou uma rota que responde igual lá).
 * @param {URL} url
 * @param {string} path
 * @param {Env} env
 * @param {Request} [request] para a prévia com senha (cookie)
 * @returns {Promise<Response | { servir: string } | null>} `servir`: a raiz
 *   mostra a galeria do álbum, sem redirecionar (o endereço fica o domínio)
 */
export async function rotaDoDominioDeAlbum(url, path, env, request) {
  const host = url.hostname.toLowerCase();
  const dominio = host.startsWith('www.') ? host.slice(4) : host;
  if (!Object.hasOwn(DOMINIOS_DE_ALBUM, dominio)) return null;
  if (host !== dominio) {
    return new Response(null, {
      status: 301,
      headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: `https://${dominio}${url.pathname}${url.search}` },
    });
  }
  const album = DOMINIOS_DE_ALBUM[dominio];
  if (path === '/') {
    // Projeto ainda não criado (ou oculto): "em breve", não um 404. getEvents
    // tem cache de isolate — a raiz não paga uma leitura de KV por visita.
    let existe;
    /** @type {string} */
    let contagem = '';
    let previa = false;
    /** @type {Evento | undefined} */
    let ev;
    try {
      ev = (await getEvents(env)).find(e => e.slug === album.slug);
      existe = albumAbertoAoPublico(ev);
      // A contagem regressiva só com o interruptor ligado no painel: ela
      // revela a data a quem abrir o endereço (v3.5).
      if (ev && !existe && ev.lancarContagem === true && typeof ev.lancarEm === 'string') contagem = ev.lancarEm;
      // O easter egg da prévia (v3.7) só existe com senha cadastrada.
      previa = !!ev && !existe && !!ev.previaSenha;
    } catch { existe = true; }
    // Quem entrou pela senha da prévia vê o álbum na raiz, como vai ser depois
    // do lançamento.
    if (!existe && request && ev && (await temPrevia(request, env, ev) || await temEditora(request, env, ev))) return { servir: `/galeria/${album.slug}` };
    if (!existe) {
      const nonceEb = contagem || previa ? generateNonce() : '';
      const res = new Response(semComentarios(emBreveHTML({ ...album, contagem, nonce: nonceEb, previa, origem: `https://${dominio}` })), { status: 200, headers: htmlSecurityHeaders(nonceEb) });
      // Com contagem, sem cache: na hora do lançamento a página recarrega e
      // tem de receber o redirecionamento para a galeria, não a cópia antiga.
      res.headers.set('Cache-Control', contagem || previa ? 'no-cache' : 'public, max-age=60');
      res.headers.set('X-Robots-Tag', 'noindex');
      return res;
    }
    // Lançado: a galeria NA RAIZ, sem redirecionar (v3.7.1, pedido do dono: o
    // endereço fica só "entrenos2026.com").
    return { servir: `/galeria/${album.slug}` };
  }
  // O endereço antigo da galeria leva à raiz: um endereço só para o álbum.
  if (path === `/galeria/${album.slug}`) {
    return new Response(null, { status: 301, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: `/${url.search}` } });
  }
  // O robots.txt do domínio anuncia o sitemap do álbum, com os endereços de lá.
  if (path === '/robots.txt') return handleRobots(dominio, [`https://${dominio}/sitemap-galeria-${album.slug}.xml`]);
  // O mesmo mapa no endereço que todo mundo tenta primeiro (6.18.2). Aqui saía
  // o do domínio principal: enviado ao Search Console, só tinha páginas de fora.
  if (path === '/sitemap.xml') return { servir: `/sitemap-galeria-${album.slug}.xml` };
  // A chave do IndexNow também mora aqui: o aviso de entrenos2026.com só vale
  // com a chave publicada no próprio domínio (src/indexnow.js).
  if (path === INDEXNOW_CAMINHO) return respostaDaChave();
  // A editora do álbum (v3.8.1): entrar e sair, no próprio domínio.
  if (path === '/entrar') {
    const erro = url.searchParams.get('erro');
    const res = new Response(semComentarios(paginaDaEditora(album, erro)), { status: 200, headers: htmlSecurityHeaders('') });
    res.headers.set('Cache-Control', 'no-store');
    res.headers.set('X-Robots-Tag', 'noindex');
    return res;
  }
  if (path === '/sair') {
    const res = new Response(null, { status: 303, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: '/', 'Cache-Control': 'no-store' } });
    res.headers.append('Set-Cookie', `editora_${album.slug}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
    return res;
  }
  // Mandar suas fotos (v4.0.0): "entrenos2026.com/enviar".
  if (path === '/enviar') return { servir: `/galeria/${album.slug}/enviar` };
  // O painel mora no domínio principal (é lá que o cookie da sessão vale).
  const ehPainel = path === '/dashboard' || path.startsWith('/dashboard/');
  if (ehPainel) return redirect(`${SITE_URL}/dashboard`);
  // Links curtos (v3.8.3): o evento mora em "entrenos2026.com/piauifut". O
  // endereço longo de antes leva ao curto (o ?foto= e o #foto= vão juntos: o navegador
  // mantém o fragmento no redirecionamento).
  const longo = /^\/galeria\/([a-z0-9-]+)\/([a-z0-9][a-z0-9-]*)$/.exec(path);
  if (longo && longo[1] === album.slug && (!request || request.method === 'GET')) {
    return new Response(null, { status: 301, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: `/${longo[2]}${url.search}` } });
  }
  // As páginas de ajuda (v3.9.0): "entrenos2026.com/ajuda/rosto".
  const ajuda = /^\/ajuda(?:\/([a-z]+))?$/.exec(path);
  if (ajuda) return { servir: `/galeria/${album.slug}/ajuda${ajuda[1] ? `/${ajuda[1]}` : ''}` };
  if (path === '/numeros') return { servir: `/galeria/${album.slug}/numeros` };
  if (/^\/mosaico(?:\/|$)/.test(path)) return { servir: `/galeria/${album.slug}${path}` };
  // Evento só para aprovados (v6.3.0): "entrenos2026.com/<slug>" (e o que vem
  // depois: capítulo, baixar, vídeo) é a galeria DELE, e "/acesso" é a página
  // de quem aprova. Antes do link curto de capítulo: um capítulo do álbum com
  // o mesmo nome do evento ficaria escondido (docs/ALBUM.md avisa).
  const primeiro = /^\/([a-z0-9][a-z0-9-]{0,80})(\/.*)?$/.exec(path);
  if (primeiro) {
    /** @type {Evento[]} */
    const filhos = await getEvents(env).then(l => filhosDoAlbum(l, album.slug), () => []);
    if (primeiro[1] === 'acesso' && !primeiro[2] && filhos.length) return { servir: `/acesso/${filhos[0].slug}` };
    const filho = filhos.find(f => f.slug === primeiro[1]);
    if (filho) return { servir: `/galeria/${filho.slug}${primeiro[2] || ''}` };
  }
  const curto = /^\/([a-z0-9][a-z0-9-]{0,80})$/.exec(path);
  if (curto && !RESERVED_SLUGS.has(curto[1])) return { servir: `/galeria/${album.slug}/${curto[1]}` };
  return null;
}

/**
 * A página /entrar do domínio do álbum: um campo de senha, sem script (o
 * formulário vai direto para POST /api/editora/entrar).
 * @param {{ slug: string, titulo: string, autoria?: string, aviso?: string }} album
 * @param {string | null} erro
 */
function paginaDaEditora(album, erro) {
  const msg = erro === 'muitas' ? 'Muitas tentativas. Espere um pouco e tente de novo.' : erro ? 'Senha errada.' : '';
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex"><meta name="theme-color" content="${PALETA_ALBUM.bg}"><title>Entrar · ${escape(album.titulo)}</title>
<link rel="icon" type="image/svg+xml" href="/icon-entrenos.svg">
<style>*{box-sizing:border-box;margin:0}body{min-height:100vh;display:grid;place-items:center;padding:24px;background:${PALETA_ALBUM.bg};color:${PALETA_ALBUM.txt};font:16px/1.5 system-ui,sans-serif}
main{width:min(22rem,100%)}form{display:flex;flex-direction:column;gap:.8rem}h1{font-size:1.4rem}p{color:${PALETA_ALBUM.txt2};font-size:.92rem}
input{width:100%;min-height:48px;padding:0 1rem;border-radius:12px;border:1px solid ${PALETA_ALBUM.borda};background:${PALETA_ALBUM.card};color:${PALETA_ALBUM.txt};font:inherit;font-size:16px}
button{min-height:48px;border:0;border-radius:999px;background:${PALETA_ALBUM.sol};color:#141a33;font:inherit;font-weight:700;cursor:pointer}
.erro{color:#f0b46a}.ver{display:flex;align-items:center;justify-content:center;min-height:48px;margin-bottom:1.2rem;border:1px solid ${PALETA_ALBUM.borda};border-radius:999px;color:${PALETA_ALBUM.txt};font-weight:700;text-decoration:none}</style></head><body>
<main><form method="post" action="/api/editora/entrar"><h1>${escape(album.titulo)}</h1><p>Para ver as fotos você não precisa de senha.</p><a class="ver" href="/">Ver o álbum</a>
<p>Esta entrada é só de quem cuida do álbum.</p>
<input type="hidden" name="slug" value="${escape(album.slug)}">
<label><span class="sr" style="position:absolute;left:-9999px">Senha</span><input type="password" name="senha" autocomplete="current-password" required minlength="8" maxlength="100" placeholder="Senha" aria-label="Senha"></label>
${msg ? `<p class="erro" role="alert">${msg}</p>` : ''}<button type="submit">Entrar</button><p>${escape(quemFazOAlbum(album))}</p></form></main></body></html>`;
}
