// O que os buscadores leem: sitemaps, robots.txt, llms.txt, security.txt, GPC
// e o aviso do IndexNow no cron.

import {
  pastaDoDrive, planoPago, DriveError, listaCapitulos, comOrdemDoDono, politicaDaGaleria, listaPasta, ehVideo, semOcultas, normalizaOcultas,
  alvoDaGaleria,
} from './drive.js';
import { isRestrictedAccess, exigeAprovacao } from './termos.js';
import { origemDoAlbum, albumLancado, enderecoDoAlbum, enderecoDoEvento } from './albuns.js';
import { getEvents } from './projetos.js';
import { escape } from './html.js';
import { noteDegraded } from './degradacao.js';
import { LEGAL_DOCS } from './content/legal-docs.js';
import { controleLigado, validadeDaGaleria } from './controle.js';
import { assinadorDeFotos, fotoParaBuscador } from './foto-rota.js';
import { SITE_URL, notFound, signingSecret } from './respostas.js';
import { galeriasVaziasNoSnapshot } from './snapshot.js';
import { dataSecurityHeaders } from './security.js';
import { INDEXNOW_KV, avisaIndexNow } from './indexnow.js';
import { SITEMAP_PROJETOS_COM_CAPITULOS_PAGO } from './config.js';
import { opcoesDaLista } from './sumiram.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

// ---------------------------------------------------------------------------
// SEO: sitemap.xml + robots.txt
// ---------------------------------------------------------------------------
/**
 * Álbum com apresentação: a página do projeto (/<slug>) redireciona para a
 * galeria. Mesma condição de handleEventPage — uma regra só.
 * @param {Evento} e
 */
export function temApresentacao(e) {
  return !!(e.galeriaCapitulos && String(e.galeriaAbertura || '').trim() && pastaDoDrive(e.driveUrl) && !isRestrictedAccess(e));
}

/**
 * A página do projeto (/<slug>) responde com redirecionamento? Então ela fica
 * fora do sitemap: o Search Console acusa "Página com redirecionamento".
 * @param {Evento} e
 */
function paginaDoProjetoRedireciona(e) {
  return exigeAprovacao(e) || temApresentacao(e);
}

/**
 * As páginas do /sitemap.xml: as fixas, a de cada projeto público lançado e a
 * galeria de cada álbum indexável do domínio principal. UMA lista para o
 * sitemap e para o IndexNow (urlsDoIndexNow) — o que um anuncia, o outro avisa.
 * @param {Evento[]} events
 * @param {Set<string>} [vazias] slugs das galerias vazias (galeriasVaziasDoSnapshot): saem do sitemap, como já saem do índice de imagens
 * @returns {{ loc: string, lastmod: string }[]}
 */
function paginasDoSitemap(events, vazias = new Set()) {
  // accessType 'private'/'family' são gate de auto-declaração (não confidencial
  // — SECURITY.md), mas o próprio gate existe para restringir a
  // membro/participante, e um sitemap público é a forma mais barata de um
  // crawler achar o slug sem nem visitar a galeria. Fora do sitemap +
  // X-Robots-Tag na própria página (handleEventPage) — a página continua
  // abrindo por link direto, só some da indexação de busca.
  // "Em breve" também fica de fora: a página ainda não tem o que indexar.
  const visible = events.filter(e => albumLancado(e) && !isRestrictedAccess(e) && !controleLigado(e) && validadeDaGaleria(e).estado !== 'vencida');
  /** @type {{ loc: string, lastmod: string }[]} */
  const paginas = [
    '/', '/sobre', '/equipamentos', '/privacidade', '/termos', '/legal',
    ...LEGAL_DOCS.map(d => `/legal/${d.slug}`),
    '/suporte',
  ].map(c => ({ loc: `${SITE_URL}${c}`, lastmod: '' }));
  for (const e of visible) if (!paginaDoProjetoRedireciona(e)) paginas.push({ loc: `${SITE_URL}/${e.slug}`, lastmod: lastmodOf(e) });
  // A galeria própria de cada álbum público (decisão do dono, 29/10/2026): só a
  // URL e o lastmod — as fotos (image:image) ficam no sitemap de cada galeria
  // (handleSitemapGaleria), para este aqui nunca chamar o Drive.
  // Álbum com domínio próprio (entrenos2026.com) fica de fora: o sitemap dele
  // é anunciado no robots.txt do domínio, com os endereços de lá.
  for (const e of events.filter(galeriaIndexavel).filter(x => origemDoAlbum(x.slug) === SITE_URL && !vazias.has(x.slug))) {
    paginas.push({ loc: `${SITE_URL}/galeria/${e.slug}`, lastmod: lastmodOf(e) });
  }
  return paginas;
}

/**
 * Os slugs das galerias indexáveis que a foto durável (D1) mostra vazias: a
 * página delas é `noindex` e o sitemap de imagens dá 404, então não entram nos
 * sitemaps. Uma consulta ao D1, nenhuma chamada ao Drive. Galeria por
 * capítulos fica de fora (a raiz não guarda fotos; cada capítulo decide).
 * @param {Env} env
 * @param {Evento[]} events
 */
async function galeriasVaziasDoSnapshot(env, events) {
  /** @type {{ slug: string, pasta: string }[]} */
  const galerias = [];
  for (const e of events) {
    const pasta = !e.galeriaCapitulos && galeriaIndexavel(e) ? pastaDoDrive(e.driveUrl) : null;
    if (pasta) galerias.push({ slug: e.slug, pasta: pasta.id });
  }
  return galeriasVaziasNoSnapshot(env, galerias);
}

/**
 * @param {Env} env
 */
export async function handleSitemap(env) {
  // loc e lastmod escapados: um `&` solto (via restore de backup) torna o XML
  // malformado e o Google descarta o sitemap inteiro.
  const events = await getEvents(env);
  const urls = paginasDoSitemap(events, await galeriasVaziasDoSnapshot(env, events))
    .map(p => `  <url><loc>${escape(p.loc)}</loc>${p.lastmod ? `<lastmod>${escape(p.lastmod)}</lastmod>` : ''}</url>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, {
    headers: { ...dataSecurityHeaders('application/xml; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=3600' },
  });
}

/**
 * Tudo o que o IndexNow avisa: as páginas do /sitemap.xml, a galeria dos
 * álbuns de domínio próprio (entrenos2026.com/) e o endereço de cada evento
 * das galerias por capítulos — os mesmos endereços canônicos dos sitemaps.
 * Álbum com a lista de eventos ilegível (Drive fora, pasta sem link): os
 * endereços já avisados dele ficam como estão, para não anunciar como retirado
 * o que só não foi lido, e o resto do site segue. Sem teto de projetos abertos como o do sitemap: roda no cron, a cada
 * 15 min, com a listagem de capítulos em cache.
 * @param {Env} env
 * @param {Evento[]} events
 * @returns {Promise<string[]>}
 */
export async function urlsDoIndexNow(env, events) {
  const urls = paginasDoSitemap(events, await galeriasVaziasDoSnapshot(env, events)).map(p => p.loc);
  /** @type {string[]} */
  const ilegiveis = [];
  for (const e of events.filter(galeriaIndexavel)) {
    if (origemDoAlbum(e.slug) !== SITE_URL) urls.push(enderecoDoAlbum(e.slug));
    if (!e.galeriaCapitulos) continue;
    const caps = await capitulosOuNulo(env, e);
    if (!caps) { ilegiveis.push(String(e.slug)); continue; }
    for (const c of caps.caps) urls.push(enderecoDoEvento(e.slug, c.slug));
  }
  if (ilegiveis.length) {
    noteDegraded('IndexNow: eventos de um álbum ilegíveis; os endereços já avisados dele ficam', ilegiveis.join(', '));
    // Falha de leitura do KV propaga: sem a lista de antes, nada é avisado.
    /** @type {unknown} */
    let antes;
    const guardado = await env.FOTOS.get(INDEXNOW_KV);
    try { antes = JSON.parse(guardado || 'null'); } catch { antes = null; }
    const bases = ilegiveis.map(s => enderecoDoAlbum(s).replace(/\/$/, ''));
    for (const u of Array.isArray(antes) ? antes : []) {
      if (typeof u === 'string' && bases.some(b => u.startsWith(`${b}/`))) urls.push(u);
    }
  }
  return urls;
}

/**
 * A passada do cron: calcula, avisa, e registra no healthz o que falhou (o
 * aviso que não saiu é refeito na próxima passada).
 * @param {Env} env
 */
export async function indexNowDoCron(env) {
  try {
    const r = await avisaIndexNow(env, await urlsDoIndexNow(env, await getEvents(env)));
    if (r.falhas.length) noteDegraded('aviso ao IndexNow falhou', `${r.falhas.join('; ')}; a próxima passada (15 min) tenta de novo`);
    // 429 ("muitos pedidos") não é falha do site: o domínio espera umas horas.
    if (r.adiadas.length) console.log(`IndexNow: ${r.adiadas.join('; ')}; tenta de novo depois da espera`);
  } catch (e) {
    noteDegraded('aviso ao IndexNow falhou', '', e);
  }
}

/** @param {Evento} e */
const lastmodOf = e => String(e.updatedAt || e.date || e.createdAt || '').slice(0, 10);

// Google: até 1000 <image:image> por <url>. A galeria pode ter até
// GALERIA_MAX_FOTOS; o resto o Google acha pela própria página.
const SITEMAP_IMAGENS_POR_URL = 1000;

/**
 * Índice dos sitemaps de imagens das galerias: um por galeria indexável. Só
 * lê a lista de eventos (KV com cache) — nenhuma chamada ao Drive.
 * @param {Env} env
 */
export async function handleSitemapGalerias(env) {
  // Sem os álbuns de domínio próprio (ver handleSitemap).
  const todos = await getEvents(env);
  const vazias = await galeriasVaziasDoSnapshot(env, todos);
  const events = todos.filter(galeriaIndexavel).filter(x => origemDoAlbum(x.slug) === SITE_URL && !vazias.has(x.slug));
  /** @type {string[]} */
  const itens = [];
  const entrada = (/** @type {string} */ loc, /** @type {Evento} */ e) => {
    const lastmod = lastmodOf(e);
    return `  <sitemap><loc>${SITE_URL}/${loc}</loc>${lastmod ? `<lastmod>${escape(lastmod)}</lastmod>` : ''}</sitemap>`;
  };
  // Galeria por capítulos: o sitemap do projeto (índice + capítulos) e um por
  // capítulo. Ler a lista de capítulos custa 1 chamada ao Drive no frio, então
  // só os primeiros SITEMAP_PROJETOS_COM_CAPITULOS projetos são abertos por
  // pedido (a conta do plano gratuito); os demais entram só com o sitemap do
  // projeto, e o Google chega aos capítulos por ele.
  let abertos = 0;
  for (const e of events) {
    itens.push(entrada(`sitemap-galeria-${escape(e.slug)}.xml`, e));
    if (!e.galeriaCapitulos || abertos >= (planoPago(env) ? SITEMAP_PROJETOS_COM_CAPITULOS_PAGO : SITEMAP_PROJETOS_COM_CAPITULOS)) continue;
    abertos++;
    const caps = await capitulosOuNulo(env, e);
    for (const c of caps ? caps.caps : []) itens.push(entrada(`sitemap-galeria-${escape(e.slug)}.${escape(c.slug)}.xml`, e));
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${itens.join('\n')}${itens.length ? '\n' : ''}</sitemapindex>\n`;
  return new Response(xml, {
    headers: { ...dataSecurityHeaders('application/xml; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=3600' },
  });
}

const SITEMAP_PROJETOS_COM_CAPITULOS = 8;

/**
 * A lista de capítulos de um projeto, ou null se o Drive não respondeu (o
 * sitemap segue sem eles, em vez de falhar inteiro).
 * @param {Env} env
 * @param {Evento} e
 */
async function capitulosOuNulo(env, e) {
  const pasta = pastaDoDrive(e.driveUrl);
  if (!pasta) return null;
  try {
    return comOrdemDoDono(await listaCapitulos(env, pasta, { slug: String(e.slug || ''), acerta: e.galeriaCapitulos === true, ...politicaDaGaleria(e) }), e.galeriaOrdem);
  } catch (err) {
    if (!(err instanceof DriveError)) throw err;
    return null;
  }
}

/**
 * Sitemap de imagens de UMA galeria pública: a URL da galeria com as fotos
 * (até 1000) em <image:image>. Um por galeria, e não todas no /sitemap.xml, por
 * causa do plano gratuito: cada listagem fria da pasta custa até
 * GALERIA_MAX_CHAMADAS (26) subrequisições, e o teto é 50 por invocação — dois
 * álbuns frios no mesmo pedido já estourariam. Assim cada pedido custa o mesmo
 * que UMA visita à galeria (a listagem de 10 min do listaPasta, compartilhada
 * com a página). Foto oculta nunca entra (semOcultas), e o lastmod é o do
 * evento — ocultar uma foto o atualiza, então o Google relê.
 * @param {Env} env
 * @param {string} slug
 * @param {string} [capSlug]
 */
export async function handleSitemapGaleria(env, slug, capSlug = '') {
  const event = (await getEvents(env)).find(e => e.slug === slug);
  const pasta = event && galeriaIndexavel(event) ? pastaDoDrive(event.driveUrl) : null;
  if (!event || !pasta) return notFound();
  if (!event.galeriaCapitulos && capSlug) return notFound();
  const lastmod = lastmodOf(event);
  const lm = lastmod ? `<lastmod>${escape(lastmod)}</lastmod>` : '';
  const indisponivel = () => new Response('Drive indisponível.', {
    status: 503,
    headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), 'Retry-After': '3600' },
  });

  // Com capítulos e sem capítulo na rota: as URLs do índice e de cada capítulo
  // (sem fotos — elas ficam no sitemap de cada capítulo).
  if (event.galeriaCapitulos && !capSlug) {
    const caps = await capitulosOuNulo(env, event);
    if (!caps) return indisponivel();
    const urls = [`  <url><loc>${escape(enderecoDoAlbum(event.slug))}</loc>${lm}</url>`,
      // O endereço canônico do evento: no domínio próprio, /galeria/<slug>/<evento>
      // responde 301 para /<evento>, e sitemap com redirecionamento é URL perdida.
      ...caps.caps.map(c => `  <url><loc>${escape(enderecoDoEvento(event.slug, c.slug))}</loc>${lm}</url>`)];
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`, {
      headers: { ...dataSecurityHeaders('application/xml; charset=utf-8', { store: true }), 'Cache-Control': 'no-cache' },
    });
  }

  const alvo = await alvoDaGaleria(env, event, capSlug);
  if (alvo.kind === 'nao') return notFound();
  if (alvo.kind === 'erro' || !alvo.pasta) return indisponivel();
  /** @type {import('./drive.js').ListagemDrive} */
  let listagem;
  try {
    listagem = await listaPasta(env, alvo.pasta, opcoesDaLista(event, alvo.maxChamadas, alvo.capitulo));
  } catch (e) {
    if (!(e instanceof DriveError)) throw e;
    // 503 + Retry-After: o Google mantém a versão anterior e volta depois, em
    // vez de entender que as fotos sumiram.
    return indisponivel();
  }
  // Só fotos: o sitemap de imagens do Google não aceita vídeo (item 1f).
  const fotos = semOcultas(listagem, normalizaOcultas(event.fotosOcultas)).secoes
    .flatMap(s => s.fotos)
    .filter(f => !ehVideo(f))
    .slice(0, SITEMAP_IMAGENS_POR_URL);
  if (!fotos.length) return notFound();
  const pagina = escape(alvo.capitulo ? enderecoDoEvento(event.slug, alvo.capitulo.slug) : enderecoDoAlbum(event.slug));
  // O endereço que a página mostra, no domínio de quem publica a galeria.
  const assina = await assinadorDeFotos(signingSecret(env), slug, fotos.map(f => f[0]));
  const site = origemDoAlbum(slug);
  const imagens = fotos.map(f => `<image:image><image:loc>${escape(fotoParaBuscador(f[0], assina, site))}</image:loc></image:image>`);
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
    + `  <url><loc>${pagina}</loc>${lm}\n    ${imagens.join('\n    ')}\n  </url>\n`
    + '</urlset>\n';
  return new Response(xml, {
    // no-cache: foto oculta sai do sitemap no próximo pedido, não daqui a 1 h.
    headers: { ...dataSecurityHeaders('application/xml; charset=utf-8', { store: true }), 'Cache-Control': 'no-cache' },
  });
}

/**
 * @param {string} [host] o domínio do robots.txt (o de um álbum, ou o principal)
 * @param {string[]} [sitemaps] os sitemaps anunciados
 */
export function handleRobots(host = 'fotos.lucafchala.com', sitemaps = [`${SITE_URL}/sitemap.xml`, `${SITE_URL}/sitemap-galerias.xml`]) {
  // Busca, resposta de IA e treino de modelo: tudo liberado (decisão do dono,
  // 13/11/2026: "quero a galeria indexada em tudo"; até a v3.10 o treino era
  // `ai-train=no` com Disallow para os robôs de treino). O Content-Signal vale
  // em cada grupo (um grupo próprio de um robô ignora o do `*`), por isso os
  // robôs de IA têm grupo próprio com as MESMAS regras do `*`: quem lê só o seu
  // grupo também fica fora do download. robots.txt é aviso, não controle de
  // acesso: o /dashboard tem login e a API limite de taxa. Mesmo assim o
  // painel leva Disallow nos dois grupos (não tem nada a indexar). A /api/
  // NÃO: a página da galeria busca /api/galeria no navegador, e fechar a API
  // impediria o Google de renderizar a página como o visitante a vê.
  // Família e privado não dependem do robots.txt: ficam fora dos sitemaps,
  // levam noindex e o portão pede a declaração de quem abre.
  //
  // O download da galeria (/galeria/<slug>/baixar/<id>) leva Disallow nos dois
  // grupos que podem rastrear: cada pedido dele é um original pela Drive API ou
  // uma cópia pelo lh3, cota do Drive gasta por robô. As fotos que o Google
  // indexa são as de /f/ (sitemap de imagens e a própria página), que saem do
  // R2 e ficam abertas aqui: fechá-las tiraria todas da busca de imagens.
  // O vídeo (/video/<id>) pela mesma conta: é o arquivo inteiro do Drive.
  // O Content-Signal faz o Lighthouse acusar "Unknown directive" (robots-txt);
  // fica assim de propósito — o Google ignora a linha, e declarar o uso é
  // decisão do dono.
  const sinal = 'Content-Signal: search=yes, ai-train=yes, ai-input=yes\n';
  const fechado = 'Disallow: /galeria/*/baixar/\nDisallow: /galeria/*/*/baixar/\nDisallow: /galeria/*/video/\nDisallow: /galeria/*/*/video/\nDisallow: /dashboard\n';
  const robosDeIA = [
    'OAI-SearchBot', 'ChatGPT-User', 'Claude-Web', 'Claude-User', 'Claude-SearchBot', 'PerplexityBot', 'Amazonbot',
    'GPTBot', 'Google-Extended', 'ClaudeBot', 'anthropic-ai', 'CCBot', 'Bytespider', 'Applebot-Extended', 'Meta-ExternalAgent', 'cohere-ai',
  ];
  const body =
    `# robots.txt — ${host}\n` +
    '# RFC 9309 (https://www.rfc-editor.org/rfc/rfc9309).\n' +
    '# Preferências de uso: busca, resposta de IA e treino de IA permitidos (https://contentsignals.org).\n\n' +
    'User-agent: *\n' + sinal + 'Allow: /\n' + fechado + '\n' +
    robosDeIA.map(a => `User-agent: ${a}`).join('\n') + '\n' + sinal + 'Allow: /\n' + fechado + '\n' +
    sitemaps.map(u => `Sitemap: ${u}\n`).join('');
  return new Response(body, {
    headers: { ...dataSecurityHeaders('text/plain; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=86400' },
  });
}

/**
 * O resumo do site para quem lê por IA, no formato de llmstxt.org: título,
 * resumo, observações e listas de links em Markdown, em inglês. Até a 6.18.1
 * era uma cópia das regras do robots.txt, que esse formato não tem: quem
 * perguntasse por "Luca Ferriani Chala" não achava aqui nem o nome inteiro. As
 * regras de robô moram no robots.txt; aqui ficam ditas em texto.
 */
export function handleLlmsTxt() {
  const body = `# fotos · Luca F. Chala

> Photo galleries by Luca Ferriani Chala (@lucafchala), photographer in São Paulo, Brazil: graduations, weddings, portrait sessions, school events and trips. The site is in Brazilian Portuguese.

Luca Ferriani Chala, Luca F. Chala, Luca Chala and @lucafchala are the same person. His home page is https://lucafchala.com/.

Rules for AI tools:

- Search, AI answers and AI training allowed on public pages. Family and private albums are not public.
- Image-use consent required for sensitive content.
- Disallow: /dashboard, Disallow: /api, Disallow: /galeria/*/baixar/ (the same downloads that /robots.txt closes).
- At most 100 requests per hour, one second apart.

## Pages

- [Home](${SITE_URL}/): every public project
- [About](${SITE_URL}/sobre): who he is, how he works and how to ask for a quote
- [Equipment](${SITE_URL}/equipamentos): cameras, lenses and lighting
- [Entre Nós](https://entrenos2026.com/): the photo album of the class of 2026 of Colégio Santa Cruz, in São Paulo

## Rules and help

- [Terms](${SITE_URL}/termos): copyright, what is allowed with the photos and how to have one removed
- [Privacy](${SITE_URL}/privacidade): personal data, under Brazil's LGPD
- [Support](${SITE_URL}/suporte): questions and contact
- [Legal](${SITE_URL}/legal): data protection, security and accessibility documents
- [Security contact](${SITE_URL}/.well-known/security.txt): security@lucafchala.com

## Optional

- [Sitemap](${SITE_URL}/sitemap.xml): every public page
`;
  return new Response(body, {
    headers: { ...dataSecurityHeaders('text/plain; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=86400' },
  });
}

export function handleSecurityTxt() {
  const body =
    'Contact: mailto:security@lucafchala.com\n' +
    'Expires: ' + new Date(Date.now() + 365 * 86400_000).toISOString() + '\n' +
    'Encryption: https://keys.openpgp.org/vks/v1/by-fingerprint/48E73F6FA2871E7B86EFEA648EC4329A369B7B33\n' +
    `Canonical: ${SITE_URL}/.well-known/security.txt\n` +
    'Preferred-Languages: en, pt-BR\n';
  return new Response(body, {
    headers: { ...dataSecurityHeaders('text/plain; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=86400' },
  });
}

export function handleGpc() {
  // This site never sells or shares personal data, so the GPC "do not
  // sell/share" opt-out is honored by default. https://globalprivacycontrol.org
  const body = JSON.stringify({ gpc: true, lastUpdate: '2026-06-16' });
  return new Response(body, {
    headers: { ...dataSecurityHeaders('application/json; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=86400' },
  });
}

/**
 * A galeria deste projeto pode entrar no Google (decisão do dono, 29/10/2026)?
 * Só a de álbum PÚBLICO, listado (visible !== false — "não listado" segue fora
 * de busca, como a página do projeto) e publicado (não "Em breve"), com uma
 * pasta do Drive de verdade. UMA regra para o sitemap, o índice de sitemaps
 * de imagens e o noindex da página — família e privado nunca. A página ainda
 * soma o que só ela sabe (dono logado, prévia de PR, pasta lida com fotos).
 * @param {Evento} event
 */
export function galeriaIndexavel(event) {
  return albumLancado(event) && !isRestrictedAccess(event) && !controleLigado(event) && validadeDaGaleria(event).estado !== 'vencida' && !!pastaDoDrive(event.driveUrl);
}
