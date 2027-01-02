// Páginas públicas fora da galeria: a home, a página do projeto, a espera do
// lançamento e o que os outros sites leem (/api/recentes, /api/destaque).

import { galleryHTML } from './ui/gallery.js';
import { getEvents, getAgenda } from './projetos.js';
import { albumAbertoAoPublico, albumListado, enderecoDoAlbum, albumLancado, albumSurpresa, paiDoAlbum } from './albuns.js';
import { sortEvents, eventYear } from './datas.js';
import { isRestrictedAccess, exigeAprovacao } from './termos.js';
import { verifySession } from './sessao.js';
import { bumpCounter } from './contadores.js';
import { SITE_URL, html, notFound, mintDriveNonce, mintFormToken, redirect } from './respostas.js';
import { dataSecurityHeaders } from './security.js';
import { aguardandoLancamento, esperaHTML, lancamentoICS, nomeDoICS } from './ui/aguarde.js';
import { temApresentacao } from './sitemap.js';
import { temPrevia, temEditora } from './rota-previa.js';
import { indexadorAutorizado } from './busca-regras.js';
import { eventHTML } from './ui/event.js';
import { albumEmDestaque, destaqueParaApi, destaqueEmbedJs } from './ui/destaque.js';
import { controleLigado, validadeDaGaleria } from './controle.js';
import { respondeControle, comFaixaDoProjeto } from './rota-entrada.js';
import { assinadorDeCapas, assinaturasDasCapas } from './foto-copias.js';
import { ROBO_UA_RE } from './config.js';
import { ehDeAntemao, comAvisoDeAbertura, respostaDaAbertura } from './busca-antecipada.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

// ---------------------------------------------------------------------------
// Gallery
// ---------------------------------------------------------------------------
/**
 * @param {Env} env
 * @param {string} nonce
 */
export async function handleGallery(env, nonce) {
  // getAgenda nunca lança (o selo é enfeite): quem decide se a home cai é só
  // o getEvents, como antes.
  const [events, agenda] = await Promise.all([getEvents(env), getAgenda(env)]);
  const assinaturas = await assinaturasDasCapas(env, events);
  const res = html(galleryHTML(events, env.CF_ANALYTICS_TOKEN ?? null, nonce, agenda, assinaturas), 200, nonce);
  // Agent/crawler discovery hints (RFC 8288)
  res.headers.set('Link', `<${SITE_URL}/>; rel="canonical", <${SITE_URL}/sitemap.xml>; rel="sitemap"`);
  return res;
}

// Quantos itens a home mostra. Fixo aqui, não por query string: um parâmetro
// viraria chave de cache nova a cada valor e deixaria qualquer um pedir a
// lista inteira por um endpoint que existe para ser pequeno.
const RECENTES_MAX = 5;

/**
 * Últimas galerias públicas, para a home lucafchala.com mostrar projeto novo
 * sem ninguém editar o HTML de lá. Mesma ordem da galeria (fixados primeiro,
 * depois o mais novo) e mesmo filtro do sitemap: o que o sitemap não anuncia
 * (oculto, private/family) também não sai daqui, senão este virava o atalho
 * que o F1 fechou lá.
 *
 * Só os campos que o widget desenha — nada de link do Drive, capa, tipo de
 * acesso ou contador: um endpoint com CORS aberto é lido por qualquer site, e
 * o que não está aqui não precisa ser defendido depois.
 * @param {Env} env
 */
export async function handleRecentes(env) {
  const events = await getEvents(env);
  const visible = sortEvents(events.filter(e => albumListado(e) && !isRestrictedAccess(e) && !controleLigado(e) && validadeDaGaleria(e).estado !== 'vencida'));
  const galerias = visible
    .filter(e => typeof e.slug === 'string' && e.slug && typeof e.title === 'string' && e.title)
    .slice(0, RECENTES_MAX)
    .map(e => ({
      slug: e.slug,
      titulo: e.title,
      // Só a data no formato que o widget sabe formatar; o resto (vazio, lixo
      // de restore) vira null e o widget esconde a data em vez de mostrar
      // "Invalid Date".
      data: typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : null,
      url: `${SITE_URL}/${encodeURIComponent(e.slug)}`,
      destaque: e.pinned === true,
      emBreve: !albumAbertoAoPublico(e),
    }));
  return new Response(JSON.stringify({ galerias }), {
    headers: {
      ...dataSecurityHeaders('application/json; charset=utf-8', { store: true }),
      'Access-Control-Allow-Origin': '*',
      // same-origin (o padrão de dataSecurityHeaders) é justamente o que este
      // endpoint não pode ter: ele existe para ser lido de outra origem.
      'Cross-Origin-Resource-Policy': 'cross-origin',
      // 5 min: projeto novo aparece na home logo, e a home não bate no KV a
      // cada visita (getEvents já tem o cache do isolate por baixo).
      'Cache-Control': 'public, max-age=300',
    },
  });
}

// ---------------------------------------------------------------------------
// Event page
// ---------------------------------------------------------------------------

/**
 * A tela de espera do lançamento marcado (v6.8, src/ui/aguarde.js), ou null
 * quando a página segue normal: sem lançamento no futuro, projeto já no ar,
 * Entre Nós (domínio próprio e texto de abertura têm tela própria) ou quem
 * olha é o dono, a editora, a prévia com senha ou o indexador. O servidor
 * decide a cada pedido, pelo relógio dele; a resposta nunca fica em cache.
 * @param {Request} request
 * @param {Env} env
 * @param {Evento | undefined} event
 * @param {string} nonce
 * @returns {Promise<Response | null>}
 */
export async function telaDeEspera(request, env, event, nonce) {
  const agora = Date.now();
  const ate = aguardandoLancamento(event, agora);
  if (!event || !ate || temApresentacao(event)) return null;
  if (await verifySession(env, request) || indexadorAutorizado(request, env) || await temPrevia(request, env, event) || await temEditora(request, env, event)) return null;
  const origem = new URL(request.url).origin;
  const res = html(esperaHTML(event, {
    nonce, ate, agora,
    linkICS: event.lancarContagem === true ? `/api/lancamento/${event.slug}.ics` : '',
    ogImage: `${origem}/og-coming-soon.png`,
  }), 200, nonce);
  // Na hora a página tem de ser outra: nada de CDN, nada de bfcache.
  res.headers.set('Cache-Control', 'no-store');
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return res;
}

/**
 * GET /api/lancamento/<slug>.ics: o lembrete do lançamento para a agenda.
 * Só existe enquanto o projeto espera E o dono ligou "Mostrar contagem" (a
 * data é pública só nesse caso); fora disso, o mesmo 404 de rota inexistente.
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 */
export async function handleLancamentoICS(request, env, slug) {
  const event = (await getEvents(env)).find(e => e.slug === slug);
  const ate = aguardandoLancamento(event);
  if (!event || !ate || event.lancarContagem !== true || temApresentacao(event)) return notFound();
  const corpo = lancamentoICS(event, ate, `${new URL(request.url).origin}/${event.slug}`);
  return new Response(corpo, {
    headers: {
      ...dataSecurityHeaders('text/calendar; charset=utf-8'),
      'Content-Disposition': `attachment; filename="${nomeDoICS(event.slug)}"`,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {ExecutionContext} ctx
 * @param {string} nonce
 * @param {boolean} [headOnly]
 */
export async function handleEventPage(request, env, slug, ctx, nonce, headOnly = false) {
  const events = await getEvents(env);
  const event = events.find(e => e.slug === slug);
  if (!event) return notFound();
  // Álbum com domínio próprio antes do lançamento (v3.5): é surpresa — nem o
  // título aparece. O mesmo 404 de projeto inexistente; o dono, logado, vê.
  if (albumSurpresa(event) && !(await verifySession(env, request)) && !(await temPrevia(request, env, event))) return notFound();
  // Lançamento marcado (v6.8): antes da hora, a tela de espera (qualquer projeto).
  const espera = await telaDeEspera(request, env, event, nonce);
  if (espera) return espera;
  // Controle de acesso (#136) e validade (#441): a tela de entrada, ou a
  // página "galeria encerrada", no lugar do projeto.
  const porta = await respondeControle(request, env, event, new URL(request.url), nonce);
  if (porta) return porta;
  // Evento só para aprovados (v6.3.0): esta página mostraria o título, a
  // descrição e as capas a qualquer um, e o portão do Drive. Ela não existe:
  // leva ao endereço do evento no domínio do álbum, onde mora o cookie de
  // acesso (e onde quem não tem acesso vê o pedido).
  if (exigeAprovacao(event)) return redirect(paiDoAlbum(slug) ? enderecoDoAlbum(slug) : `/galeria/${slug}`);
  // Álbum com apresentação (v3.7, pedido do dono): a galeria é a vitrine, mais
  // arrumada que esta página; a página do projeto leva até ela. Lançado, vai
  // para o endereço principal do álbum (o domínio próprio, se houver); antes,
  // fica no mesmo site, onde valem a sessão do dono e a prévia.
  if (temApresentacao(event)) {
    return redirect(albumLancado(event) ? enderecoDoAlbum(slug) : `/galeria/${slug}`);
  }

  // "Não visível" é NÃO LISTADO, não privado: some da galeria/sitemap/
  // auditoria mas segue abrindo por link direto (mantém prévias enviadas a
  // clientes funcionando). Por isso ainda precisa de noindex abaixo.
  const unlisted = event.visible === false;
  // Mesmo raciocínio para 'private'/'family': o gate de declaração já existe
  // para restringir a membro/participante, então a página não deveria aparecer
  // em busca — noindex aqui é o que sobrevive mesmo se o slug vazar por fora
  // do sitemap (link compartilhado, backlink).
  const restricted = isRestrictedAccess(event);

  const year = eventYear(event);

  // Cookie de 1h evita contar a mesma pessoa duas vezes. O incremento em si é
  // exato (Durable Object, ver bumpCounter); o que é aproximado é a noção de
  // "visita" — um navegador por hora, por projeto.
  const cookieName = `fv_${slug}`;
  // HEAD não conta nem seta o cookie: HEAD reexecuta como GET, e monitores de
  // uptime batem por minuto — sem esta exceção, cada sondagem viraria uma
  // "visita", e o GET real seguinte não contaria (o visitante já apareceria
  // como "já contado" pelo cookie de um HEAD).
  const alreadyCounted = (request.headers.get('Cookie') || '').includes(`${cookieName}=1`);
  // Robô conhecido (Googlebot, verificado pelo Cloudflare...) não é visita.
  // Lista conservadora: números do painel PODEM incluir robôs desconhecidos.
  const visita = !alreadyCounted && !headOnly && !ehRobo(request);
  // Buscada antes do clique, ainda é aposta do navegador: a página avisa quando
  // abrir, e a visita conta aí (busca-antecipada.js).
  const antemao = ehDeAntemao(request);
  const counts = visita && !antemao;
  if (counts) {
    // Uma chamada ao Durable Object `Counter` por visita contada, fora do
    // caminho da resposta (waitUntil). Ver bumpCounter() em contadores.js.
    bumpCounter(env, ctx, `views:${slug}`);
  }
  const cookie = `${cookieName}=1; Max-Age=3600; Path=/${slug}; Secure; SameSite=Lax`;
  if (new URL(request.url).searchParams.has('abriu')) return respostaDaAbertura(counts ? [cookie] : []);

  // Nonce assinado para este slug, gasto no /api/drive-link — amarra "pedi o
  // link" a "carreguei esta página", senão um token Turnstile varreria slugs.
  const [driveNonce, removalFormToken, assinaCapa] = await Promise.all([
    mintDriveNonce(env, slug),
    mintFormToken(env, 'remocao'),
    assinadorDeCapas(env, event),
  ]);

  const pagina = eventHTML(event, year, env.CF_ANALYTICS_TOKEN ?? null, nonce, driveNonce, removalFormToken, ((d) => (d && d.slug !== event.slug ? d : null))(albumEmDestaque(events)), assinaCapa);
  const res = html(visita && antemao ? comAvisoDeAbertura(pagina, nonce) : pagina, 200, nonce);
  if (unlisted || restricted || !albumAbertoAoPublico(event) || controleLigado(event) || validadeDaGaleria(event).estado !== 'sem') res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  if (counts) res.headers.append('Set-Cookie', cookie);
  return await comFaixaDoProjeto(res, request, env, event);
}

/**
 * GET /api/destaque (JSON) e /destaque.js (o script do aviso). CORS aberto e
 * recurso cross-origin: os outros sites (inclusive de outro domínio) leem.
 * @param {Env} env
 * @param {'json' | 'js'} tipo
 */
export async function handleDestaque(env, tipo) {
  /** @type {ReturnType<typeof destaqueParaApi> | null} */
  let dados = null;
  try {
    dados = destaqueParaApi(albumEmDestaque(await getEvents(env)));
  } catch (e) {
    // Em JSON o erro segue como erro: quem pergunta é um servidor, que sabe
    // tentar de novo. O script, não: um 500 apareceria no console de todos os
    // outros sites, então ele sai sem dados (não desenha nada) e por 1 min só.
    if (tipo !== 'js') throw e;
    console.error('destaque.js sem a lista de projetos', e);
  }
  return new Response(tipo === 'js' ? destaqueEmbedJs(dados) : JSON.stringify(dados), {
    headers: {
      ...dataSecurityHeaders(tipo === 'js' ? 'text/javascript; charset=utf-8' : 'application/json; charset=utf-8', { store: true }),
      'Access-Control-Allow-Origin': '*',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': dados ? 'public, max-age=300' : 'public, max-age=60',
    },
  });
}

/**
 * Robô conhecido? Duas fontes: o Cloudflare (`request.cf.botManagement
 * .verifiedBot`, só existe em planos com Bot Management — ausente, vale o
 * User-Agent) e uma lista curta e conservadora de nomes de robô no
 * User-Agent (ROBO_UA_RE em config.js). Serve só à CONTAGEM de visitas e
 * aberturas: não bloqueia nada, e um robô desconhecido ainda conta.
 * @param {Request} request
 */
export function ehRobo(request) {
  const cf = /** @type {any} */ (request).cf;
  if (cf && cf.botManagement && cf.botManagement.verifiedBot === true) return true;
  return ROBO_UA_RE.test(request.headers.get('User-Agent') || '');
}
