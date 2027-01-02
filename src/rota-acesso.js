// Rotas do evento só para aprovados: o cadeado, o pedido com selfie e a página
// de quem aprova. As regras e o D1 ficam em acesso.js.

import { paiDoAlbum, marcaDoAlbum, quemFazOAlbum, baseDaGaleria } from './albuns.js';
import { getEvents, saveEvents } from './projetos.js';
import { validateSlug } from './slug.js';
import { aprovacaoLigada, exigeAprovacao } from './termos.js';
import { noteDegraded } from './degradacao.js';
import { checkRateLimit } from './limites.js';
import { sendPedidosDeAcessoAlert } from './email.js';
import { lerFormulario } from './corpo.js';
import {
  DOMINIOS_DE_ALBUM, TURNSTILE_SITE_KEY, ACESSO_TOKEN_TTL_SECS, FORM_TOKEN_MIN_AGE_SECS, ACESSO_PEDIDOS_IP_HORA, ACESSO_PENDENTES_MAX,
  ACESSO_CORPO_MAX, ACESSO_CONFERENCIAS_DIA, ACESSO_CORTE_DIAS, CORPO_FORMULARIO_MAX,
} from './config.js';
import { jsonErr, signingSecret, mintFormToken, redirect, verifyTurnstile, jsonSemCache, readJsonBody, jsonOk, SITE_URL, notFound, checkAuth } from './respostas.js';
import { autorizaNoAlbum } from './rota-previa.js';
import {
  leAcesso, cookieDeAcesso, pedidoDoAparelho, apagaCookieDoPedido, lePedido as lePedidoDeAcesso, entregaAcesso, cookieDoPedido, nomeLimpo,
  recadoLimpo, descreveAparelho, quadrosDoPedido, pedeAcesso, contaPendentes, gravaConferencia, aprova, painelDoAcesso, chaveDaSelfie, idValido,
  recusa, desiste, PEDIDO_SUMIU, quadroDeFrente, confereLiberado, liberaAparelho, cancelaPessoa, normalizaLista, gravaLista, fechaTodosNoD1, nomeDaPessoa, podaPedidos,
  resumoDoDia,
} from './acesso.js';
import { sorteiaDesafio, desafioValido, conferePresenca, leConferencia, podeConferirDeNovo } from './acesso-prova.js';
import { adminHtmlSecurityHeaders, dataSecurityHeaders, verifyToken, HONEYPOT_FIELD, honeypotTripped } from './security.js';
import { paginaDoCadeadoHTML, ACESSO_ACEITE, ACESSO_ACEITE_V1, ACESSO_ACEITE_PROJETO, paginaDosPedidosHTML } from './ui/acesso.js';
import { registraAceite } from './aceite.js';
import { credAws, buscaPorRosto } from './rosto.js';
import { validadeDaGaleria } from './controle.js';
import { normalizaOcultas } from './drive.js';
import { ajusteDoAlbum, comOAlbumDeHoje } from './busca.js';
import { comChaveDaFoto } from './foto-copias.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

// ---------------------------------------------------------------------------
// Evento só para aprovados (v6.3.0) — src/acesso.js, src/ui/acesso.js e o guia
// em docs/ALBUM.md, "Evento só para a turma"
// ---------------------------------------------------------------------------
/**
 * O álbum com domínio próprio onde o evento aparece: `{ dominio, slug, titulo, linha }`, ou null.
 * @param {Evento} event
 */
function albumDoEvento(event) {
  const pai = paiDoAlbum(event.slug) || String(event.albumPai || '');
  const achado = Object.entries(DOMINIOS_DE_ALBUM).find(([, a]) => a.slug === pai);
  return achado ? { dominio: achado[0], ...achado[1] } : null;
}

/**
 * Dono (sessão do painel) ou editora (a do álbum vale) de um evento só para
 * aprovados, com o D1 ligado. Devolve o evento, ou a resposta de erro.
 * @param {Request} request
 * @param {Env} env
 * @param {unknown} slug
 * @returns {Promise<{ event: Evento } | Response>}
 */
async function autorizaNoAcesso(request, env, slug) {
  if (typeof slug !== 'string' || !validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event || !aprovacaoLigada(event)) return jsonErr('Não encontrado.', 404);
  const erro = await autorizaNoAlbum(request, env, slug);
  if (erro) return erro;
  if (!env.CONSENT_DB) return jsonErr('O banco de dados (D1) não está ligado neste Worker.', 503);
  return { event };
}

/**
 * A tela do cadeado: quem chega à galeria do evento sem acesso. Também é aqui
 * que o aparelho aprovado troca o pedido pelo cookie de acesso (e volta para
 * o mesmo endereço, já com ele).
 * @param {Request} request
 * @param {Env} env
 * @param {Evento} event
 * @param {URL} url
 * @param {string} nonce
 */
export async function respondeCadeado(request, env, event, url, nonce) {
  const slug = String(event.slug);
  const album = albumDoEvento(event);
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  // No site principal, leva ao endereço do evento no domínio do álbum: o
  // cookie de acesso mora lá (cookie é por domínio), e um aprovado que abrisse
  // o link de fotos.lucafchala.com pediria acesso de novo. Só nos domínios de
  // produção: no `wrangler dev` (localhost) a página responde ali mesmo.
  if (album && host !== album.dominio && /(^|\.)lucafchala\.com$/.test(host)) {
    const resto = url.pathname.replace(/^\/galeria\/[^/]+/, '');
    return redirect(`https://${album.dominio}/${slug}${resto}${url.search}`);
  }
  const secret = signingSecret(env);
  const db = env.CONSENT_DB;
  const naRaizDoAlbum = !!album && host === album.dominio;
  // O método "Aprovação" de um projeto comum (#136): os textos sem "festa" e
  // "turma", e o "voltar" leva às outras formas de entrar (a mesma página).
  const generico = !exigeAprovacao(event);
  const base = {
    slug, titulo: String(event.title || slug), linha: album ? album.titulo : '', nonce, generico,
    quem: album ? quemFazOAlbum(album) : 'Site de Luca Ferriani Chala.',
    voltar: generico ? url.pathname : naRaizDoAlbum ? '/' : album ? `https://${album.dominio}/` : '/',
    marca: album ? marcaDoAlbum(album.slug) : null,
  };
  /**
   * @param {import('./ui/acesso.js').EstadoDoCadeado} estado
   * @param {Record<string, any>} [extra]
   * @param {string[]} [cookies]
   */
  const responde = (estado, extra = {}, cookies = []) => {
    // Só a tela que pede acesso abre a câmera (a confirmação do rosto, ao vivo).
    const camera = estado === 'pedir' || estado === 'recusado';
    const res = new Response(paginaDoCadeadoHTML({ ...base, estado, ...extra }), { status: 200, headers: adminHtmlSecurityHeaders(nonce, { camera }) });
    for (const c of cookies) res.headers.append('Set-Cookie', c);
    return res;
  };
  if (!secret || !db || !env.FOTOS_R2) return responde('indisponivel');
  if (event.comingSoon && await leAcesso(request, secret, event)) return responde('aprovado-em-breve');
  // O desafio da confirmação do rosto é sorteado AQUI e vai dentro do escopo
  // do token do formulário: o pedido só passa com o mesmo desafio que a
  // página mostrou (handleAcessoPedir).
  const formulario = async () => {
    const desafio = sorteiaDesafio();
    return { formToken: await mintFormToken(env, `acesso:${slug}:${desafio}`), desafio, siteKey: TURNSTILE_SITE_KEY, emBreve: event.comingSoon === true };
  };
  // O que handleAcessoDesistir e handleSair deixaram dito no endereço.
  const dito = url.searchParams.has('saiu') ? 'saiu' : url.searchParams.get('pedido') || '';
  const pedidoId = await pedidoDoAparelho(request, secret, slug);
  if (!pedidoId) return responde('pedir', { ...await formulario(), dito });
  /** @type {import('./acesso.js').PedidoDeAcesso | null} */
  let pedido;
  try {
    pedido = await lePedidoDeAcesso(db, slug, pedidoId);
    if (pedido && pedido.status === 'pendente') return responde('aguardando', { nome: pedido.nome, dito });
    // Entregue antes também: a resposta com o cookie pode ter se perdido (entregaAcesso).
    if (pedido && pedido.status === 'aprovado') {
      const acesso = await entregaAcesso(db, slug, pedidoId);
      if (acesso) {
        const res = new Response(null, { status: 303, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: `${url.pathname}${url.search}`, 'Cache-Control': 'no-store' } });
        res.headers.append('Set-Cookie', await cookieDeAcesso(secret, event, acesso));
        res.headers.append('Set-Cookie', apagaCookieDoPedido(slug));
        return res;
      }
    }
  } catch (e) {
    noteDegraded('acesso: o pedido não pôde ser lido', slug, e);
    return responde('indisponivel');
  }
  return responde(pedido && pedido.status === 'recusado' ? 'recusado' : 'pedir', await formulario(), [apagaCookieDoPedido(slug)]);
}

/**
 * POST /api/acesso/pedir { slug, nome, recado, quadros: [3 JPEG base64],
 * desafio, aceite, busca, form_token, turnstileToken } — o pedido com a
 * confirmação do rosto (os três quadros da câmera ao vivo). A ordem: isca,
 * desafio e token do formulário (o desafio vai no escopo do token: não dá para
 * trocar), limite por IP (generoso: a turma pode pedir toda junta do Wi-Fi da
 * escola), Turnstile, validação, teto de pendentes e a gravação. Com `busca`
 * (a página da 6.6.0, cujo aceite inclui a busca ao enviar), o quadro de
 * frente vai à Rekognition e quem aparece nas fotos da festa entra na hora
 * (aprovaSeAparece): a resposta traz `aprovado` e o cookie de acesso. Sem ela,
 * ou sem achar, o pedido fica para quem aprova, e o dono recebe o aviso.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} [ctx]
 */
export async function handleAcessoPedir(request, env, ctx) {
  const body = await readJsonBody(request, ACESSO_CORPO_MAX);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = body.slug;
  if (typeof slug !== 'string' || !validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  // A isca: robô que preenche tudo leva um "ok" e nada é gravado.
  if (honeypotTripped(body[HONEYPOT_FIELD])) return jsonOk({ ok: true });
  const secret = signingSecret(env);
  if (!secret) return jsonErr('O pedido de acesso está fora do ar agora. Tente mais tarde.', 503);
  const desafio = body.desafio;
  if (!desafioValido(desafio)) return jsonErr('A página ficou aberta muito tempo. Recarregue e tente de novo.', 400);
  const t = await verifyToken(secret, String(body.form_token || ''), {
    purpose: 'form', scope: `acesso:${slug}:${desafio}`, ttlSecs: ACESSO_TOKEN_TTL_SECS, minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
  });
  if (!t.ok) return jsonErr(t.reason === 'too-fast' ? 'Envio rápido demais. Espere um instante e tente de novo.' : 'A página ficou aberta muito tempo. Recarregue e tente de novo.', 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!await checkRateLimit(env, ip, 'acesso-pedir', ACESSO_PEDIDOS_IP_HORA, 3600)) return jsonErr('Muitos pedidos daqui agora. Tente de novo daqui a pouco.', 429);
  if (!await verifyTurnstile(String(body.turnstileToken || ''), env)) return jsonErr('A verificação de segurança não passou. Tente de novo.', 403);
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event || !aprovacaoLigada(event)) return jsonErr('Não encontrado.', 404);
  if (body.aceite !== true) return jsonErr('Marque a autorização das fotos.', 400);
  const nome = nomeLimpo(body.nome);
  if (!nome) return jsonErr('Escreva o seu nome completo.', 400);
  const quadros = quadrosDoPedido(body.quadros);
  if (!quadros) return jsonErr('As fotos do rosto não chegaram direito. Faça a confirmação de novo.', 400);
  if (!env.CONSENT_DB || !env.FOTOS_R2) return jsonErr('O pedido de acesso está fora do ar agora. Tente mais tarde.', 503);
  if (await contaPendentes(env.CONSENT_DB, slug) >= ACESSO_PENDENTES_MAX) return jsonErr('Há pedidos demais esperando agora. Tente de novo mais tarde.', 503);
  const id = await pedeAcesso(env, {
    slug, nome, recado: recadoLimpo(body.recado), aparelho: descreveAparelho(request.headers.get('User-Agent')),
    quadros: quadros.map(q => q.bytes), desafio,
  });
  // A prova do aceite (LGPD, art. 8º, §2º): o texto exato da caixa, que inclui
  // a busca do rosto nas fotos da festa (dado biométrico, art. 11, I), a data,
  // a versão dos Termos e o nome digitado. SEM IP nem rede: o pedido promete
  // não guardar IP (Privacidade 3.4), e o registro segue a mesma promessa.
  // `busca: true` vem da página nova (6.6.0), que mostra o aceite com a busca
  // ao enviar; a página aberta antes mostrou o texto antigo e não ganha busca.
  const comBusca = body.busca === true;
  // Num projeto comum (método "Aprovação", #136) o texto é o do projeto, não o da festa.
  registraAceite(request, env, ctx, event, { alvo: 'acesso', texto: comBusca ? (exigeAprovacao(event) ? ACESSO_ACEITE : ACESSO_ACEITE_PROJETO) : ACESSO_ACEITE_V1, declaracao: null, nome, termos: false, semRede: true });
  const auto = comBusca ? await aprovaSeAparece(env, event, id, quadros[0].b64, secret) : null;
  const res = jsonSemCache(auto ? { ok: true, aprovado: true, fotos: auto.fotos, ...(auto.minhas ? { minhas: auto.minhas } : {}) } : { ok: true, aprovado: false });
  res.headers.append('Set-Cookie', await cookieDoPedido(secret, slug, id));
  if (auto) res.headers.append('Set-Cookie', auto.cookie);
  // Ficou para quem aprova: o dono fica sabendo (no máximo um e-mail a cada 15 min).
  else ctx?.waitUntil(avisaPedidoEsperando(env, event).catch(e => console.error('acesso: aviso do pedido falhou', e)));
  return res;
}

/**
 * POST /api/acesso/desistir (formulário comum: slug) — quem pediu cancela o pedido
 * que ainda espera, e as três fotos do rosto são apagadas na hora: voltar atrás tem
 * de ser tão fácil quanto autorizar (LGPD, art. 8º, §5º; 6.31.0, #528). Funciona sem
 * script; só o aparelho que pediu tem o cookie. Volta à página do evento, que diz o
 * que houve: cancelado, ou a decisão, se ela chegou antes.
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleAcessoDesistir(request, env, url) {
  const dados = await lerFormulario(request, CORPO_FORMULARIO_MAX).catch(() => null);
  const slug = String((dados && dados.get('slug')) || '');
  const event = validateSlug(slug) ? (await getEvents(env)).find(e => e.slug === slug) : undefined;
  if (!event || !aprovacaoLigada(event)) return jsonErr('Não encontrado.', 404);
  const id = await pedidoDoAparelho(request, signingSecret(env), slug);
  let dito = '';
  /** @type {string[]} */
  const cookies = [];
  try {
    if (id && await desiste(env, slug, id)) {
      dito = 'cancelado';
      cookies.push(apagaCookieDoPedido(slug));
    }
  } catch (e) {
    noteDegraded('acesso: quem pediu não conseguiu cancelar', `${slug}: a página pede para tentar de novo`, e);
    dito = 'falhou';
  }
  const q = new URLSearchParams({ ...(exigeAprovacao(event) ? {} : { entrar: 'pedido' }), ...(dito ? { pedido: dito } : {}) }).toString();
  const res = new Response(null, { status: 303, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: `${baseDaGaleria(slug, url.hostname)}${q ? `?${q}` : ''}`, 'Cache-Control': 'no-store' } });
  for (const c of cookies) res.headers.append('Set-Cookie', c);
  return res;
}

/**
 * Aprovação automática (6.6.0, pedido do dono: "aprove automático todo mundo
 * que tem fotos no evento"): o quadro de frente vai à Rekognition (a mesma
 * conferência de "Procurar nas fotos da festa") e, se a pessoa aparece em ao
 * menos uma foto da festa, o pedido é aprovado na hora (a mesma aprovação do
 * dono, respeitando o limite de aparelhos; os quadros ficam para conferência) e o acesso já sai
 * nesta resposta. Qualquer outra coisa (não aparece, saiu da busca, sem
 * índice, AWS fora, teto do dia) deixa o pedido para quem aprova. O dono
 * aceitou o risco de alguém segurar a foto de um formando na frente da
 * câmera ("se alguém estiver segurando o filho, aí é isso").
 * @param {Env} env @param {Evento} event @param {string} id @param {string} frente base64
 * @param {string} secret
 * @returns {Promise<{ fotos: number, cookie: string, minhas?: { resultados: any[], faces: string[] } } | null>}
 */
async function aprovaSeAparece(env, event, id, frente, secret) {
  if (event.buscaRosto !== true) return null;
  const cred = credAws(env);
  if (!cred) return null;
  if (!await checkRateLimit(env, 'site', 'acesso-conferencia', ACESSO_CONFERENCIAS_DIA, 86400)) return null;
  const slug = String(event.slug);
  /** @type {D1Database} */
  const db = /** @type {D1Database} */ (env.CONSENT_DB);
  try {
    const conferencia = await conferePresenca(cred, await alvoDaConferencia(env, event), frente);
    await gravaConferencia(db, slug, id, conferencia);
    if (!('fotos' in conferencia) || conferencia.fotos < 1) return null;
    const r = await aprova(env, event, id, { auto: true });
    if (!r.ok) return null;
    const a = await entregaAcesso(db, slug, id);
    if (!a) return null;
    // Antes do lançamento ou depois de vencida, a aprovação vale, mas nenhum id
    // nem chave de foto sai daqui: a galeria também não os mostraria.
    const fechada = event.comingSoon === true || validadeDaGaleria(event).estado === 'vencida';
    return { fotos: conferencia.fotos, cookie: await cookieDeAcesso(secret, event, a), ...(fechada ? {} : await minhasFotos(env, event, frente, cred)) };
  } catch (e) {
    console.error('acesso: a aprovação automática falhou; o pedido fica para quem aprova', e);
    return null;
  }
}

/**
 * As fotos da pessoa liberada na hora (6.6.1, pedido do dono: "se tiver a
 * cara da pessoa, já mostre as fotos do buscar por rosto"): a mesma busca de
 * "Achar minhas fotos pelo rosto" (buscaPorRosto, com as ocultas e o álbum de
 * hoje), no formato que a galeria guarda no aparelho. A festa já abre em
 * "minhas fotos", sem outra selfie. Falhou: só não vem (o acesso vale igual).
 * @param {Env} env @param {Evento} event @param {string} frente base64
 * @param {NonNullable<ReturnType<typeof credAws>>} cred
 * @returns {Promise<{ minhas?: { resultados: any[], faces: string[] } }>}
 */
async function minhasFotos(env, event, frente, cred) {
  const slug = String(event.slug);
  try {
    let temSair = true;
    try { temSair = (await env.FOTOS.get(`rosto-sair:${slug}`, { cacheTtl: 60 })) !== null; } catch { temSair = true; }
    const ajuste = await ajusteDoAlbum(env, slug);
    const r = await buscaPorRosto(cred, slug, frente, [...normalizaOcultas(/** @type {any} */ (event).fotosOcultas), ...ajuste.fora], { temSair });
    if (r.tipo !== 'ok' || !r.resultados.length) return {};
    return { minhas: { resultados: await comChaveDaFoto(env, slug, comOAlbumDeHoje(r.resultados, ajuste)), faces: (r.faces || []).slice(0, 4) } };
  } catch (e) {
    console.error('acesso: as fotos da pessoa liberada não vieram', e);
    return {};
  }
}

/**
 * O álbum pai da festa entra na conferência (quem saiu da busca lá fica fora
 * aqui) quando ele tem a busca ligada. Uma regra para a conferência pedida
 * por quem aprova e para a automática.
 * @param {Env} env @param {Evento} event
 * @returns {Promise<{ slug: string, pai: string, paiTemSair: boolean }>}
 */
async function alvoDaConferencia(env, event) {
  const slug = String(event.slug);
  const pai = typeof event.albumPai === 'string' ? event.albumPai : '';
  const paiComBusca = !!pai && (await getEvents(env)).some(e => e.slug === pai && e.buscaRosto === true);
  let paiTemSair = true;
  if (paiComBusca) try { paiTemSair = (await env.FOTOS.get(`rosto-sair:${pai}`, { cacheTtl: 60 })) !== null; } catch { paiTemSair = true; }
  return { slug, pai: paiComBusca ? pai : '', paiTemSair };
}

/**
 * Um pedido ficou para quem aprova: e-mail ao dono, no máximo um a cada 15
 * min por evento (o resumo diário segue no cron). Sem nome de ninguém.
 * @param {Env} env @param {Evento} event
 */
async function avisaPedidoEsperando(env, event) {
  const slug = String(event.slug);
  if (!await checkRateLimit(env, 'site', `acesso-aviso:${slug}`, 1, 900)) return;
  const pendentes = await contaPendentes(/** @type {D1Database} */ (env.CONSENT_DB), slug);
  if (!pendentes) return;
  await sendPedidosDeAcessoAlert(env, [{ titulo: String(event.title || slug), novos: 1, pendentes, link: `${SITE_URL}/acesso/${slug}` }], { imediato: true });
}

/**
 * GET /api/acesso/painel?slug= — os pedidos, as pessoas e a lista (dono e editora).
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleAcessoPainel(request, env, url) {
  const a = await autorizaNoAcesso(request, env, url.searchParams.get('slug'));
  if (a instanceof Response) return a;
  // `dono`: só a sessão do painel religa a aprovação automática (a editora não).
  return jsonSemCache({
    ...await painelDoAcesso(/** @type {D1Database} */ (env.CONSENT_DB), a.event),
    autoPausada: a.event.acessoAutoPausado === true, dono: !await checkAuth(request, env),
  });
}

/**
 * GET /api/acesso/selfie/<slug>/<id>[?q=2|3] — um quadro de um pedido (pendente ou
 * liberado sozinho, ainda por conferir), só para o dono e a editora. Sem cache em lugar nenhum.
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {string} id
 */
export async function handleAcessoSelfie(request, env, slug, id) {
  const a = await autorizaNoAcesso(request, env, slug);
  if (a instanceof Response) return a;
  if (!idValido(id) || !env.FOTOS_R2) return jsonErr('Não encontrada.', 404);
  // ?q=2 e ?q=3: os outros quadros da confirmação do rosto.
  const q = new URL(request.url).searchParams.get('q');
  const n = q === '2' ? 2 : q === '3' ? 3 : 1;
  const obj = await env.FOTOS_R2.get(chaveDaSelfie(slug, id, n));
  if (!obj) return jsonErr('Não encontrada.', 404);
  return new Response(obj.body, { headers: { ...dataSecurityHeaders('image/jpeg'), 'Cache-Control': 'no-store, private', 'Cross-Origin-Resource-Policy': 'same-origin' } });
}

/**
 * POST /api/acesso/decidir { slug, id, decisao: 'aprovar' | 'recusar' }.
 * Decidir apaga os três quadros na hora.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoDecidir(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  if (!idValido(body.id)) return jsonErr('Pedido inválido.', 400);
  const r = body.decisao === 'aprovar' ? await aprova(env, a.event, body.id)
    : body.decisao === 'recusar' ? await recusa(env, a.event.slug, body.id)
      : null;
  if (!r) return jsonErr('Decisão inválida.', 400);
  return r.ok ? jsonSemCache({ ok: true }) : jsonErr(r.erro, r.status);
}

/**
 * POST /api/acesso/conferir { slug, id } — "Procurar nas fotos da festa": o
 * quadro de frente do pedido vai à Rekognition (uma busca na coleção da festa
 * e, se o álbum pai tem a busca, a saída lá), só quando o dono ou a editora
 * pedem. Nada fica na AWS. O resultado fica gravado no pedido; pedir de novo
 * só chama a AWS quando a resposta não foi firme (podeConferirDeNovo). Limite
 * por IP e teto diário do site inteiro (ACESSO_CONFERENCIAS_DIA): o custo.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoConferir(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  if (!idValido(body.id)) return jsonErr('Pedido inválido.', 400);
  const slug = String(a.event.slug);
  const pedido = await lePedidoDeAcesso(/** @type {D1Database} */ (env.CONSENT_DB), slug, body.id);
  if (!pedido || pedido.status !== 'pendente') return jsonErr(pedido ? 'Este pedido já foi decidido.' : PEDIDO_SUMIU, 404);
  const antes = leConferencia(pedido.conferencia);
  if (!podeConferirDeNovo(antes)) return jsonSemCache({ conferencia: antes });
  if (a.event.buscaRosto !== true) return jsonErr('A busca pelo rosto está desligada neste projeto. Ligue no painel para procurar nas fotos.', 409);
  const cred = credAws(env);
  if (!cred) return jsonErr('A busca pelo rosto não está configurada neste site.', 503);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!await checkRateLimit(env, ip, 'acesso-conferir', 120, 3600)) return jsonErr('Muitas conferências seguidas. Espere um pouco.', 429);
  if (!await checkRateLimit(env, 'site', 'acesso-conferencia', ACESSO_CONFERENCIAS_DIA, 86400)) return jsonErr('O limite de conferências de hoje acabou. Amanhã volta.', 429);
  const frente = await quadroDeFrente(env, slug, pedido.id);
  if (!frente) return jsonErr('A foto deste pedido não está mais aqui.', 404);
  const conferencia = await conferePresenca(cred, await alvoDaConferencia(env, a.event), frente);
  await gravaConferencia(/** @type {D1Database} */ (env.CONSENT_DB), slug, pedido.id, conferencia);
  return jsonSemCache({ conferencia });
}

/**
 * POST /api/acesso/conferido { slug, id } — "Está certo" num liberado sozinho
 * (6.6.0): quem aprova conferiu os quadros, e eles saem do R2.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoConferido(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  return (await confereLiberado(env, String(a.event.slug), body.id)) ? jsonSemCache({ ok: true }) : jsonErr('Pedido não encontrado.', 404);
}

/**
 * POST /api/acesso/liberar { slug, aparelho } — o aparelho perde o acesso e
 * sai do limite da pessoa (celular novo).
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoLiberar(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  return (await liberaAparelho(env, a.event.slug, body.aparelho)) ? jsonSemCache({ ok: true }) : jsonErr('Aparelho não encontrado.', 404);
}

/**
 * POST /api/acesso/cancelar { slug, pessoa } — a pessoa perde o acesso em
 * todos os aparelhos.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoCancelar(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  return (await cancelaPessoa(env, a.event.slug, body.pessoa)) ? jsonSemCache({ ok: true }) : jsonErr('Pessoa não encontrada.', 404);
}

/**
 * POST /api/acesso/lista { slug, nomes } — a lista de formandos (texto, um
 * nome por linha). Fica no D1, nunca no repositório.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoLista(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  const lista = normalizaLista(body.nomes);
  await gravaLista(/** @type {D1Database} */ (env.CONSENT_DB), a.event.slug, lista);
  return jsonSemCache({ ok: true, lista });
}

/**
 * POST /api/acesso/fechar-todos { slug, confirma: 'FECHAR' } — o botão de
 * emergência: a geração do evento sobe (todo cookie emitido para de valer na
 * hora), todo mundo fica cancelado no D1 e a aprovação automática do evento
 * fica pausada: quem pedir de novo espera quem aprova, até o dono religar.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoFecharTodos(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  if (body.confirma !== 'FECHAR') return jsonErr('Confirme escrevendo FECHAR.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  const events = await getEvents(env, true);
  const ev = events.find(e => e.slug === a.event.slug);
  if (!ev) return jsonErr('Não encontrado.', 404);
  ev.acessoGeracao = (Math.floor(Number(ev.acessoGeracao)) || 0) + 1;
  ev.acessoAutoPausado = true;
  await saveEvents(env, events);
  await fechaTodosNoD1(env, ev.slug);
  return jsonSemCache({ ok: true, geracao: ev.acessoGeracao });
}

/**
 * POST /api/acesso/religar { slug } — o dono volta a deixar entrar sozinho quem
 * aparece nas fotos (pausado por "Fechar todos"). Só o dono: quem fechou pode
 * ter sido ele, por um motivo que a editora não conhece.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoReligar(request, env) {
  const erro = await checkAuth(request, env);
  if (erro) return erro;
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const events = await getEvents(env, true);
  const ev = events.find(e => e.slug === body.slug);
  if (!ev || !aprovacaoLigada(ev)) return jsonErr('Não encontrado.', 404);
  delete ev.acessoAutoPausado;
  await saveEvents(env, events);
  return jsonSemCache({ ok: true });
}

/**
 * GET /acesso/<slug> — a página de quem aprova. No domínio do álbum, quem não
 * é dono nem editora vai para /entrar; no site, para o painel.
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {URL} url
 * @param {string} nonce
 */
export async function handleAcessoPagina(request, env, slug, url, nonce) {
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event || !aprovacaoLigada(event)) return notFound();
  const album = albumDoEvento(event);
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (await autorizaNoAlbum(request, env, slug)) return redirect(album && host === album.dominio ? '/entrar' : '/dashboard');
  const voltar = album && host === album.dominio ? `/${slug}` : `/galeria/${slug}`;
  return new Response(paginaDosPedidosHTML({ slug, titulo: String(event.title || slug), linha: album ? album.linha : '', voltar, nonce, marca: album ? marcaDoAlbum(album.slug) : null, generico: !exigeAprovacao(event) }), { status: 200, headers: adminHtmlSecurityHeaders(nonce) });
}

/**
 * "Você entrou como Fulano" (v6.3.0): o nome da pessoa aprovada deste
 * aparelho, no evento só para aprovados. '' para o dono, a editora, outro tipo
 * de projeto ou se o D1 não responder (a página abre do mesmo jeito).
 * @param {Request} request
 * @param {Env} env
 * @param {Evento} event
 * @param {boolean} dono
 */
export async function quemEntrou(request, env, event, dono) {
  if (dono || !aprovacaoLigada(event) || !env.CONSENT_DB) return '';
  const a = await leAcesso(request, signingSecret(env), event);
  if (!a) return '';
  try { return await nomeDaPessoa(env.CONSENT_DB, String(event.slug), a.pessoa); } catch { return ''; }
}

/**
 * O cron diário: poda os pedidos parados (a selfie sai junto) e manda ao dono
 * no máximo um e-mail por dia com os pedidos novos que esperam decisão.
 * @param {Env} env
 */
export async function acessoDoCron(env) {
  if (!env.CONSENT_DB) return;
  const poda = await podaPedidos(env);
  if (poda.recusados) console.log(`acesso: ${poda.recusados} pedido(s) parados há ${ACESSO_CORTE_DIAS} dias recusados, selfies apagadas`);
  const resumo = await resumoDoDia(env.CONSENT_DB);
  if (!resumo.length) return;
  const eventos = await getEvents(env);
  const itens = resumo.map(r => {
    const ev = eventos.find(e => e.slug === r.slug);
    // O e-mail vai ao dono: o link é o do site principal, onde a sessão dele
    // vale (no domínio do álbum, /acesso pede a senha da editora).
    return { titulo: String(ev?.title || r.slug), novos: r.novos, pendentes: r.pendentes, link: `${SITE_URL}/acesso/${r.slug}` };
  });
  await sendPedidosDeAcessoAlert(env, itens);
}
