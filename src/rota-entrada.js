// Rotas do controle de acesso por projeto (#136): senha, código por e-mail e
// lista. `portaoDoProjeto` é a pergunta única "esta pessoa entra?". As regras
// ficam em controle.js.

import {
  CONTROLE_SENHA_MIN, TURNSTILE_SITE_KEY, FORM_TOKEN_TTL_SECS, FORM_TOKEN_MIN_AGE_SECS, CONTROLE_SENHA_ERROS_IP_HORA, CONTROLE_SENHA_ERROS_DIA, CONTROLE_SENHA_ERROS_APARELHO_HORA,
  EMAIL_CODE_SEND_BUCKET, EMAIL_CODE_PER_ADDRESS_PER_HOUR, ENTRADA_CODE_DAILY_CAP, EMAIL_RE, CONTROLE_CODIGO_TTL_SECS, EMAIL_CODE_VERIFY_BUCKET,
  CONTROLE_CODIGO_TENTATIVAS, CONTROLE_CODIGO_TENTATIVAS_ENDERECO_HORA, CORPO_FORMULARIO_MAX,
} from './config.js';
import { hashSenhaPrevia, senhaPreviaConfere } from './senha-previa.js';
import {
  noteDegraded, verifySession, validateSlug, getEvents, checkRateLimit, peekRateLimit, sha256Hex, takeToken, sendDriveCodeEmail, sendErrorAlert,
  cotaDeEmail, haCotaDeEmail, saveEvents, aprovacaoLigada, lerFormulario, baseDaGaleria,
} from './utils.js';
import {
  normalizaListaDeEmails, leListaDeEmails, gravaListaDeEmails, metodosDoControle, leControle, controleLigado, validadeDaGaleria, cookieDeControle,
  emailNaLista, chaveDoEmail, apagaCookieDeControle,
} from './controle.js';
import { jsonErr, signingSecret, mintFormToken, html, readJsonBody, verifyTurnstile, jsonOk, tooManyRequests, jsonSemCache, checkAuth } from './respostas.js';
import { temAcesso, pedidoDoAparelho, novoId, leAcesso, liberaAparelho, apagaCookieDeAcesso, apagaCookieDoPedido } from './acesso.js';
import { temEditora } from './rota-previa.js';
import { adminHtmlSecurityHeaders, dataSecurityHeaders, verifyToken, HONEYPOT_FIELD, honeypotTripped, signToken } from './security.js';
import { paginaDeEntradaHTML, paginaVencidaHTML, comFaixaNaPagina } from './ui/entrada.js';
import { respondeCadeado } from './rota-acesso.js';

/**
 * @typedef {import('./utils.js').Env} Env
 * @typedef {import('./utils.js').Evento} Evento
 */

// Seis dígitos uniformes. Nada de `x % 1e6`: 2^32 não é múltiplo de 1e6 e o
// resto puxaria para os menores valores (CodeQL js/biased-cryptographic-random).
// Cada dígito sai de 4 bits (0–15, máscara de potência de 2 — sem viés) e
// valores ≥ 10 são descartados.
export function codigoAleatorio() {
  let code = '';
  const buf = new Uint8Array(16);
  while (code.length < 6) {
    crypto.getRandomValues(buf);
    for (const b of buf) {
      for (const d of [b & 0x0f, b >> 4]) {
        if (d < 10 && code.length < 6) code += String(d);
      }
    }
  }
  return code;
}

/** @param {unknown} e */
export function umaLinhaErro(e) {
  return String(e instanceof Error ? e.message : e).replace(/\s+/g, ' ').slice(0, 160);
}

// ---------------------------------------------------------------------------
// Controle de acesso por projeto (#136, src/controle.js) e validade (#441)
// ---------------------------------------------------------------------------
// O dono liga qualquer combinação de senha, código por e-mail (para quem está
// na lista dele) e pedido com aprovação; a pessoa entra por QUALQUER um. Sem
// nenhum ligado, nada muda. Quem decide é `portaoDoProjeto`, UMA função: a
// galeria, a página do projeto, as fotos (/f/), o link do Drive, as buscas e
// todas as APIs da galeria passam por ela (direto, ou por `podeVerGaleria`).
// A validade fecha a galeria para o público sem apagar nada.

/**
 * Senha do controle e as gerações. A senha vem em `controleSenhaNova` (só
 * quando o dono digita uma) ou `controleSenhaRemover`; o hash é o mesmo da
 * prévia (PBKDF2). Desligar o e-mail derruba os cookies dele (a geração
 * sobe), para religar depois não ressuscitar quem já tinha entrado.
 * @param {Record<string, any>} body
 * @param {Record<string, any>} evento modificado aqui
 * @param {Record<string, any> | null} antes o evento antes da edição
 * @returns {Promise<string>} a mensagem de erro, ou ''
 */
export async function aplicaControle(body, evento, antes) {
  if (body.controleSenhaRemover === true) evento.controleSenha = '';
  else if (typeof body.controleSenhaNova === 'string' && body.controleSenhaNova) {
    const senha = body.controleSenhaNova.normalize('NFC').trim();
    if (senha.length < CONTROLE_SENHA_MIN || senha.length > 100) return `A senha de entrada precisa ter de ${CONTROLE_SENHA_MIN} a 100 caracteres.`;
    evento.controleSenha = await hashSenhaPrevia(senha);
  }
  if (antes && antes.controleEmail === true && evento.controleEmail !== true) {
    evento.controleGeracaoEmail = (Math.floor(Number(antes.controleGeracaoEmail)) || 0) + 1;
  }
  return '';
}

/**
 * Grava a lista de e-mails e domínios do projeto (D1) quando o painel a manda
 * (`controleEmails`, texto). Sem o campo, a lista não muda (só acompanha uma
 * troca de endereço). A lista que ENCOLHE sobe a geração do e-mail: quem saiu
 * da lista perde o cookie. Devolve a resposta de erro, ou null.
 * @param {Env} env
 * @param {Record<string, any>} body
 * @param {Record<string, any>} evento o evento novo (a geração pode subir aqui)
 * @param {Record<string, any> | null} antes
 * @returns {Promise<Response | null>}
 */
export async function salvaListaDoControle(env, body, evento, antes) {
  /** @type {D1Database | undefined} */
  const db = env.CONSENT_DB;
  const slugAntigo = antes ? String(antes.slug) : '';
  const trocouSlug = !!antes && slugAntigo !== evento.slug;
  if (body.controleEmails === undefined) {
    if (!trocouSlug || !db) return null;
    try {
      const l = await leListaDeEmails(db, slugAntigo);
      if (l.length) { await gravaListaDeEmails(db, evento.slug, l); await gravaListaDeEmails(db, slugAntigo, []); }
    } catch (e) { noteDegraded('controle: a lista de e-mails não acompanhou a troca de endereço', evento.slug, e); }
    return null;
  }
  const nova = normalizaListaDeEmails(body.controleEmails);
  if (!nova.ok) return jsonErr(nova.erro, 400);
  if (!db) return nova.entradas.length ? jsonErr('O banco de dados (D1) não está ligado neste Worker: a lista de e-mails não pode ser salva.', 503) : null;
  try {
    const velha = await leListaDeEmails(db, slugAntigo || evento.slug);
    const chaves = new Set(nova.entradas.map(x => x.k));
    if (velha.some(x => !chaves.has(x.k))) evento.controleGeracaoEmail = (Math.floor(Number(evento.controleGeracaoEmail)) || 0) + 1;
    await gravaListaDeEmails(db, evento.slug, nova.entradas);
    if (trocouSlug) await gravaListaDeEmails(db, slugAntigo, []);
  } catch (e) {
    noteDegraded('controle: a lista de e-mails não foi salva', evento.slug, e);
    return jsonErr('Não foi possível salvar a lista de e-mails agora. Tente de novo em instantes.', 503);
  }
  return null;
}

/**
 * Esta visita já entrou no controle de acesso (cookie de senha ou de e-mail
 * válido, ou aparelho aprovado pelo método "Aprovação")?
 * @param {Request} request @param {Env} env @param {Evento} evento
 */
async function entrouNoControle(request, env, evento) {
  const secret = signingSecret(env);
  if (await leControle(request, secret, evento)) return true;
  return metodosDoControle(evento).aprovacao && !!(await temAcesso(request, env, evento, secret));
}

/**
 * A porta do projeto, a pergunta de TODA rota que mostra ou entrega foto:
 * `ok` (passa), `vencida` (a galeria passou da validade) ou `entrada` (o
 * projeto pede senha, código ou aprovação). O dono logado e a editora sempre
 * passam; o indexador da busca não passa por aqui (podeVerGaleria o libera
 * antes, com o token dele).
 * @param {Request} request @param {Env} env @param {Evento | undefined | null} evento
 * @returns {Promise<'ok' | 'vencida' | 'entrada'>}
 */
export async function portaoDoProjeto(request, env, evento) {
  if (!evento) return 'ok';
  const vencida = validadeDaGaleria(evento).estado === 'vencida';
  if (!vencida && !controleLigado(evento)) return 'ok';
  if (await verifySession(env, request) || await temEditora(request, env, evento)) return 'ok';
  if (vencida) return 'vencida';
  return await entrouNoControle(request, env, evento) ? 'ok' : 'entrada';
}

/**
 * A resposta da porta quando ela NÃO deixa passar (a página vencida, ou a tela
 * de entrada); null quando passa. `?entrar=pedido` abre o pedido com a
 * confirmação do rosto (o método Aprovação), na mesma tela do evento só para
 * aprovados.
 * @param {Request} request @param {Env} env @param {Evento | undefined | null} evento @param {URL} url @param {string} nonce
 * @returns {Promise<Response | null>}
 */
export async function respondeControle(request, env, evento, url, nonce) {
  if (!evento) return null;
  const porta = await portaoDoProjeto(request, env, evento);
  if (porta === 'ok') return null;
  const titulo = String(evento.title || evento.slug);
  if (porta === 'vencida') {
    const res = html(paginaVencidaHTML({ titulo, dia: validadeDaGaleria(evento).dia, nonce }), 410, nonce);
    res.headers.set('Cache-Control', 'no-store');
    res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return res;
  }
  const metodos = metodosDoControle(evento);
  if (metodos.aprovacao && url.searchParams.get('entrar') === 'pedido') return await respondeCadeado(request, env, evento, url, nonce);
  const secret = signingSecret(env);
  const temPedido = metodos.aprovacao && !!(await pedidoDoAparelho(request, secret, String(evento.slug)));
  const res = new Response(paginaDeEntradaHTML({
    slug: String(evento.slug), titulo, nonce, metodos,
    formToken: await mintFormToken(env, `entrada:${evento.slug}`), siteKey: TURNSTILE_SITE_KEY,
    saiu: url.searchParams.has('saiu'),
    temPedido, emailIndisponivel: metodos.email && (!secret || !env.RESEND_API_KEY || !env.CONSENT_DB),
  }), { status: 200, headers: adminHtmlSecurityHeaders(nonce) });
  res.headers.set('Cache-Control', 'no-store');
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return res;
}

/**
 * A faixa no alto das páginas do projeto: "Disponível até DD/MM" nos últimos dias da
 * validade, e "Sair deste aparelho" para quem entrou (6.33.0, #533).
 * @param {Response} res @param {Request} request @param {Env} env @param {Evento} evento
 * @returns {Promise<Response>}
 */
export async function comFaixaDoProjeto(res, request, env, evento) {
  if (res.status !== 200 || !/text\/html/.test(res.headers.get('Content-Type') || '')) return res;
  const v = validadeDaGaleria(evento), dia = v.estado === 'aviso' ? v.dia : '';
  const porta = await portaDaVisita(request, env, evento);
  if (!dia && !porta) return res;
  const headers = new Headers(res.headers);
  // A página que não pode ficar no aparelho continua sem poder.
  if (!/no-store/.test(headers.get('Cache-Control') || '')) headers.set('Cache-Control', 'private, no-cache');
  return new Response(comFaixaNaPagina(await res.text(), { dia, porta, slug: String(evento.slug) }), { status: res.status, headers });
}

/**
 * Por onde esta visita entrou: 'a' (aprovação), 's' (senha), 'e' (código por e-mail)
 * ou '' (projeto aberto, quem ainda não entrou, o dono e a editora).
 * @param {Request} request @param {Env} env @param {Evento} evento
 * @returns {Promise<'a' | 's' | 'e' | ''>}
 */
async function portaDaVisita(request, env, evento) {
  if (!aprovacaoLigada(evento) && !controleLigado(evento)) return '';
  if (await verifySession(env, request) || await temEditora(request, env, evento)) return '';
  const secret = signingSecret(env);
  if (aprovacaoLigada(evento) && await temAcesso(request, env, evento, secret)) return 'a';
  return await leControle(request, secret, evento) || '';
}

/**
 * POST /api/acesso/sair (formulário comum: slug) — "Sair deste aparelho" (6.33.0,
 * #533): num celular emprestado, a festa ficava aberta por até um ano, e só quem
 * aprova fechava. Saem os cookies e o que o site guardou no navegador; o aparelho
 * aprovado deixa a vaga, e um cookie copiado dele para de valer.
 * @param {Request} request @param {Env} env @param {URL} url
 */
export async function handleSair(request, env, url) {
  const dados = await lerFormulario(request, CORPO_FORMULARIO_MAX).catch(() => null);
  const slug = String((dados && dados.get('slug')) || '');
  const evento = validateSlug(slug) ? (await getEvents(env)).find(e => e.slug === slug) : undefined;
  if (!evento || (!aprovacaoLigada(evento) && !controleLigado(evento))) return jsonErr('Não encontrado.', 404);
  const acesso = aprovacaoLigada(evento) ? await leAcesso(request, signingSecret(env), evento) : null;
  // Sem o banco, o aparelho sai assim mesmo: o cookie dele é apagado aqui. O que não
  // acontece é a vaga voltar, e quem aprova pode liberá-la.
  if (acesso) await liberaAparelho(env, slug, acesso.aparelho).catch(e => noteDegraded('acesso: a vaga de quem saiu não foi liberada', slug, e));
  const res = new Response(null, { status: 303, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: `${baseDaGaleria(slug, url.hostname)}?saiu=1`, 'Cache-Control': 'no-store' } });
  for (const c of [apagaCookieDeAcesso(slug), apagaCookieDoPedido(slug), apagaCookieDeControle(slug)]) res.headers.append('Set-Cookie', c);
  // Como no sair do painel: sem isto, o botão voltar ainda mostraria as fotos.
  res.headers.set('Clear-Site-Data', '"cache", "storage"');
  return res;
}

/**
 * O que as três rotas públicas da entrada têm em comum: o corpo, o slug e o
 * segredo. O token do formulário é conferido por quem o pede (senha e código).
 * @param {Request} request @param {Env} env
 * @returns {Promise<{ body: Record<string, any>, slug: string, secret: string } | Response>}
 */
async function leEntrada(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = String(body.slug || '').slice(0, 60);
  if (!slug || !validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const secret = signingSecret(env);
  if (!secret) return jsonErr('A entrada está fora do ar agora. Tente mais tarde.', 503);
  return { body, slug, secret };
}

/** @param {string} secret @param {string} slug @param {unknown} formToken */
async function formularioDaEntradaOk(secret, slug, formToken) {
  const t = await verifyToken(secret, String(formToken || ''), { purpose: 'form', scope: `entrada:${slug}`, ttlSecs: FORM_TOKEN_TTL_SECS, minAgeSecs: FORM_TOKEN_MIN_AGE_SECS });
  if (t.ok) return null;
  return jsonErr(t.reason === 'too-fast' ? 'Envio rápido demais. Espere um instante e tente de novo.' : 'A página ficou aberta muito tempo. Recarregue e tente de novo.', 400);
}

// O aparelho que errou a senha: um id nosso, assinado, por 1 h. Não identifica
// ninguém; só separa quem erra de quem está no mesmo Wi-Fi.
const COOKIE_DO_APARELHO = 'entrada_ap';

/** O id do cookie do aparelho, ou ''. @param {Request} request @param {string} secret */
async function aparelhoDaEntrada(request, secret) {
  const m = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)entrada_ap=([a-f0-9]{16})\.([0-9a-z]+\.[A-Za-z0-9_-]+)/);
  if (!m) return '';
  return (await verifyToken(secret, m[2], { purpose: 'entrada-aparelho', scope: m[1] })).ok ? m[1] : '';
}

/**
 * POST /api/entrada/senha { slug, senha, form_token, turnstileToken } — entra
 * pela senha do projeto. Só a senha ERRADA gasta o limite (por aparelho, por IP
 * e por dia do projeto; os números em config.js): o público de um evento é um
 * IP só (RETOMADA §5.12), e quem acerta não pode esbarrar no erro dos outros.
 * @param {Request} request @param {Env} env
 */
export async function handleEntradaSenha(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const lido = await leEntrada(request, env);
  if (lido instanceof Response) return lido;
  const { body, slug, secret } = lido;
  // A isca: robô que preenche tudo recebe a mesma recusa de uma senha errada.
  if (honeypotTripped(body[HONEYPOT_FIELD])) return jsonErr('Senha incorreta.', 403);
  const erroForm = await formularioDaEntradaOk(secret, slug, body.form_token);
  if (erroForm) return erroForm;
  const conhecido = await aparelhoDaEntrada(request, secret);
  if (conhecido && !await peekRateLimit(env, conhecido, 'entrada-senha-aparelho', CONTROLE_SENHA_ERROS_APARELHO_HORA, 3600)) return jsonErr('Muitas tentativas. Tente de novo mais tarde.', 429);
  if (!await peekRateLimit(env, ip, 'entrada-senha-ip', CONTROLE_SENHA_ERROS_IP_HORA, 3600)) return jsonErr('Muitas tentativas. Tente de novo mais tarde.', 429);
  if (!await peekRateLimit(env, `global:${slug}`, 'entrada-senha-dia', CONTROLE_SENHA_ERROS_DIA, 86400)) return jsonErr('Muitas tentativas hoje. Tente amanhã.', 429);
  if (!await verifyTurnstile(String(body.turnstileToken || ''), env)) return jsonErr('A verificação de segurança não passou. Tente de novo.', 403);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  const senha = typeof body.senha === 'string' ? body.senha.normalize('NFC').trim().slice(0, 100) : '';
  const certa = !!evento && metodosDoControle(evento).senha && !!senha && await senhaPreviaConfere(evento.controleSenha, senha);
  if (!certa || !evento) {
    await checkRateLimit(env, ip, 'entrada-senha-ip', CONTROLE_SENHA_ERROS_IP_HORA, 3600);
    await checkRateLimit(env, `global:${slug}`, 'entrada-senha-dia', CONTROLE_SENHA_ERROS_DIA, 86400);
    const aparelho = conhecido || novoId();
    await checkRateLimit(env, aparelho, 'entrada-senha-aparelho', CONTROLE_SENHA_ERROS_APARELHO_HORA, 3600);
    const erro = jsonErr('Senha incorreta.', 403);
    const assinado = await signToken(secret, { purpose: 'entrada-aparelho', scope: aparelho, ttlSecs: 3600 });
    erro.headers.append('Set-Cookie', `${COOKIE_DO_APARELHO}=${aparelho}.${assinado}; Path=/api/entrada; Max-Age=3600; HttpOnly; Secure; SameSite=Lax`);
    return erro;
  }
  const res = jsonOk({ ok: true });
  res.headers.set('Cache-Control', 'no-store');
  res.headers.append('Set-Cookie', await cookieDeControle(secret, evento, 's'));
  return res;
}

/**
 * POST /api/entrada/codigo { slug, email, form_token, turnstileToken } — o
 * código de 6 dígitos por e-mail, só para quem está na lista do dono. A
 * resposta é SEMPRE a mesma, esteja o e-mail na lista ou não (um token que
 * não contém o código): o site não revela quem está na lista. A consulta à
 * lista e o envio acontecem depois da resposta, e os limites e o teto do dia
 * valem para todo mundo, listado ou não. O e-mail digitado não é guardado: só o
 * hash dele dá nome ao limite por endereço.
 * @param {Request} request @param {Env} env @param {ExecutionContext} [ctx]
 */
export async function handleEntradaCodigo(request, env, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const lido = await leEntrada(request, env);
  if (lido instanceof Response) return lido;
  const { body, slug, secret } = lido;
  if (!env.RESEND_API_KEY || !env.CONSENT_DB) return jsonErr('Verificação por e-mail indisponível no momento.', 503);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 254);
  if (!EMAIL_RE.test(email)) return jsonErr('E-mail inválido.', 400);
  const canonico = chaveDoEmail(email);
  if (!canonico.ok) return jsonErr('Use o seu e-mail sem o "+…" (apelido): o código vai para o mesmo lugar.', 400);
  const erroForm = await formularioDaEntradaOk(secret, slug, body.form_token);
  if (erroForm) return erroForm;
  const hash = (await sha256Hex(canonico.chave)).slice(0, 32);
  // A isca responde como se tivesse mandado (e não manda nada).
  const resposta = async (/** @type {string} */ code) => {
    // Duas assinaturas: a do código e, à parte, a de "este token foi emitido
    // para este endereço" — conferível sem saber o código, antes de gastar limite.
    const doCodigo = await signToken(secret, { purpose: 'entrada-email', scope: `${slug}|${hash}|${code}`, ttlSecs: CONTROLE_CODIGO_TTL_SECS });
    const doEndereco = await signToken(secret, { purpose: 'entrada-endereco', scope: `${slug}|${hash}`, ttlSecs: CONTROLE_CODIGO_TTL_SECS });
    const token = `${doCodigo}~${doEndereco}`;
    const res = jsonOk({ ok: true, token, ttl: CONTROLE_CODIGO_TTL_SECS });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  };
  if (honeypotTripped(body[HONEYPOT_FIELD])) return await resposta(codigoAleatorio());
  if (!await verifyTurnstile(String(body.turnstileToken || ''), env)) return jsonErr('A verificação de segurança não passou. Tente de novo.', 403);
  // Do mais barato ao mais caro: IP, endereço, teto do dia (só olhado aqui:
  // quem gasta é o envio de verdade, mas a recusa é igual para todo mundo).
  const porIp = await takeToken(env, ip, 'entrada-code', EMAIL_CODE_SEND_BUCKET);
  if (!porIp.ok) return tooManyRequests(porIp.retryAfter);
  if (!await checkRateLimit(env, hash, 'entrada-code-to', EMAIL_CODE_PER_ADDRESS_PER_HOUR, 3600)) {
    return jsonErr('Já enviamos códigos para este e-mail há pouco. Confira a caixa de entrada e o spam.', 429);
  }
  // As duas cotas do dia são olhadas ANTES de saber se o e-mail está na lista:
  // a recusa é a mesma para todo mundo, e ninguém fica esperando um código que
  // não vai sair.
  if (!await peekRateLimit(env, 'conta', 'entrada-code-dia', ENTRADA_CODE_DAILY_CAP, 86400) || !await haCotaDeEmail(env)) {
    noteDegraded('código por e-mail esgotado hoje', 'teto de e-mails do dia atingido — volta na virada UTC');
    return jsonErr('O envio de códigos está fora do ar por hoje. Use outra forma de entrar ou fale com o fotógrafo pela página /suporte.', 503);
  }
  const code = codigoAleatorio();
  const resposta200 = await resposta(code);
  const trabalho = (async () => {
    try {
      const evento = (await getEvents(env)).find(e => e.slug === slug);
      if (!evento || !metodosDoControle(evento).email) return;
      const lista = await leListaDeEmails(/** @type {D1Database} */ (env.CONSENT_DB), slug);
      if (!emailNaLista(lista, email)) return;
      if (!await checkRateLimit(env, 'conta', 'entrada-code-dia', ENTRADA_CODE_DAILY_CAP, 86400)) { noteDegraded('código por e-mail esgotado hoje', `teto de ${ENTRADA_CODE_DAILY_CAP}/dia atingido`); return; }
      if (!await cotaDeEmail(env)) return;
      await sendDriveCodeEmail(env, { to: email, code, eventTitle: String(evento.title || slug), ttlMin: Math.round(CONTROLE_CODIGO_TTL_SECS / 60) });
    } catch (e) {
      noteDegraded('código de entrada não saiu', umaLinhaErro(e));
      await sendErrorAlert(env, e, { path: 'POST /api/entrada/codigo' }).catch(() => {});
    }
  })();
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(trabalho); else await trabalho;
  return resposta200;
}

/**
 * POST /api/entrada/confirmar { slug, email, code, token } — troca o código
 * pelo cookie do projeto. Poucas tentativas: 5 por código, 15 por endereço em
 * 1 h, e um balde por IP. O mesmo erro para código errado e e-mail fora da lista.
 * @param {Request} request @param {Env} env
 */
export async function handleEntradaConfirmar(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const lido = await leEntrada(request, env);
  if (lido instanceof Response) return lido;
  const { body, slug, secret } = lido;
  const code = String(body.code || '').replace(/[^0-9]/g, '').slice(0, 6);
  if (code.length !== 6) return jsonErr('O código tem 6 números.', 400);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 254);
  const canonico = EMAIL_RE.test(email) ? chaveDoEmail(email) : { ok: false };
  const [token, doEndereco = ''] = String(body.token || '').split('~');
  if (!canonico.ok || !('chave' in canonico)) return jsonErr('Código incorreto. Confira o e-mail e tente de novo.', 403);
  const porIp = await takeToken(env, ip, 'entrada-confirma', EMAIL_CODE_VERIFY_BUCKET);
  if (!porIp.ok) return tooManyRequests(porIp.retryAfter);
  const hash = (await sha256Hex(canonico.chave)).slice(0, 32);
  // Antes de gastar os limites do endereço e do código: sem um token que nós
  // emitimos para ele, qualquer um trancava a entrada de outra pessoa.
  const emitido = await verifyToken(secret, doEndereco, { purpose: 'entrada-endereco', scope: `${slug}|${hash}` });
  if (!emitido.ok) {
    return emitido.reason === 'invalid'
      ? jsonErr('Código incorreto. Confira o e-mail e tente de novo.', 403)
      : jsonErr('O código expirou. Peça um novo.', 410);
  }
  const demais = () => jsonErr('Muitas tentativas com este código. Peça um novo.', 429);
  if (!await checkRateLimit(env, (await sha256Hex(token)).slice(0, 32), 'entrada-codigo-tok', CONTROLE_CODIGO_TENTATIVAS, CONTROLE_CODIGO_TTL_SECS)) return demais();
  if (!await checkRateLimit(env, hash, 'entrada-codigo-email', CONTROLE_CODIGO_TENTATIVAS_ENDERECO_HORA, 3600)) return demais();
  const chk = await verifyToken(secret, token, { purpose: 'entrada-email', scope: `${slug}|${hash}|${code}` });
  if (!chk.ok) return jsonErr('Código incorreto. Confira o e-mail e tente de novo.', 403);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  if (!evento || !metodosDoControle(evento).email) return jsonErr('Código incorreto. Confira o e-mail e tente de novo.', 403);
  if (!env.CONSENT_DB) return jsonErr('Verificação por e-mail indisponível no momento.', 503);
  /** @type {boolean} */
  let naLista;
  try { naLista = emailNaLista(await leListaDeEmails(env.CONSENT_DB, slug), email); } catch (e) {
    noteDegraded('controle: a lista de e-mails não respondeu', slug, e);
    return jsonErr('Verificação por e-mail indisponível no momento.', 503);
  }
  if (!naLista) return jsonErr('Código incorreto. Confira o e-mail e tente de novo.', 403);
  const res = jsonOk({ ok: true });
  res.headers.set('Cache-Control', 'no-store');
  res.headers.append('Set-Cookie', await cookieDeControle(secret, evento, 'e'));
  return res;
}

/**
 * GET /api/controle/lista?slug= — a lista de e-mails e domínios, para o painel
 * (só o dono). O painel a manda de volta em `controleEmails` ao salvar.
 * @param {Request} request @param {Env} env @param {URL} url
 */
export async function handleControleLista(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = url.searchParams.get('slug') || '';
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  if (!env.CONSENT_DB) return jsonErr('O banco de dados (D1) não está ligado neste Worker.', 503);
  try {
    const l = await leListaDeEmails(env.CONSENT_DB, slug);
    return jsonSemCache({ texto: l.map(x => x.t).join('\n'), total: l.length });
  } catch (e) {
    noteDegraded('controle: a lista de e-mails não foi lida', slug, e);
    return jsonErr('Não foi possível ler a lista agora.', 503);
  }
}

/**
 * POST /api/controle/encerrar { slug } — derruba todas as entradas por senha e
 * por e-mail do projeto (a geração sobe). Quem entrou por aprovação é
 * gerenciado em /acesso/<slug>.
 * @param {Request} request @param {Env} env
 */
export async function handleControleEncerrar(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = String(body.slug || '');
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const events = await getEvents(env, true);
  const ev = events.find(e => e.slug === slug);
  if (!ev) return jsonErr('Não encontrado.', 404);
  ev.controleGeracao = (Math.floor(Number(ev.controleGeracao)) || 0) + 1;
  await saveEvents(env, events);
  return jsonSemCache({ ok: true });
}
