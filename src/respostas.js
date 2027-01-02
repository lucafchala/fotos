// Respostas e portões comuns às rotas: HTML, JSON, redirecionamento, páginas de
// erro, leitura do corpo, sessão do painel, Turnstile e os tokens assinados.
//
// Mora fora do index.js (#255) para os módulos de rota poderem usá-las sem
// importar o index.js de volta, o que seria um ciclo.

import { SIGNING_SECRET_MIN_LENGTH, DRIVE_NONCE_TTL_SECS, FORM_TOKEN_TTL_SECS, ACESSO_TOKEN_TTL_SECS, FORM_TOKEN_MIN_AGE_SECS, CORPO_JSON_MAX } from './config.js';
import { signToken, htmlSecurityHeaders, adminHtmlSecurityHeaders, dataSecurityHeaders } from './security.js';
import { noteDegraded, noteKvFailure } from './degradacao.js';
import { verifySession } from './sessao.js';
import { CorpoGrandeDemais, lerTexto } from './corpo.js';
import { paginaDeErroHTML } from './ui/erro.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 */

export const SITE_URL = 'https://fotos.lucafchala.com';

// ---------------------------------------------------------------------------
// Segredo de assinatura dos tokens sem estado
// ---------------------------------------------------------------------------
// Um único segredo cobre o nonce de página do /api/drive-link, o token dos
// formulários públicos, os cookies de acesso, controle e prévia e o código por
// e-mail; `purpose` no payload separa os usos.
//
// Sem o segredo, cookies e códigos falham fechados (ninguém entra por eles); já
// o nonce e o token dos formulários ficam DESLIGADOS em vez de recusar tudo —
// foge do "fail closed" do resto do arquivo de propósito: um segredo ausente é
// erro de deploy, e fail-closed aqui derrubaria o site inteiro por causa de um
// controle extra, por cima de defesas que continuam de pé (Turnstile, rate
// limit, consentimento). `auditSite()` acusa a falta em /api/healthz até
// alguém rodar `npx wrangler secret put SIGNING_SECRET`.
//
// Piso de TAMANHO na chave: um segredo curto permite varrer o espaço offline a
// partir de um único token assinado e forjar nonce/token à vontade com o
// painel jurando que está protegido. Ver SIGNING_SECRET_MIN_LENGTH em config.js.

// Fonte única da verdade sobre o estado do segredo — `signingSecret()` e o
// relatório do /api/healthz/painel leem daqui, para não divergir.
// `wrangler secret put` aceita valor vazio ou só espaço em branco sem
// reclamar, então cada estado (ausente / vazio / só espaço / curto demais)
// tem mensagem própria: "ausente" e "vazio" pedem ações opostas (criar vs.
// recriar), e o painel da Cloudflare não mostra o valor de um secret — esta
// mensagem é a única forma de distinguir os dois de fora.
/**
 * @param {Partial<Env>} env
 */
export function signingSecretProblem(env) {
  const raw = env?.SIGNING_SECRET;

  if (raw === undefined || raw === null) {
    return 'NÃO EXISTE neste Worker — o binding não chegou (confira se salvou no Worker certo)';
  }
  if (typeof raw !== 'string') {
    return `tipo inesperado (${typeof raw}) — esperado texto`;
  }
  if (raw === '') {
    return 'EXISTE neste Worker, mas o valor está VAZIO — recrie colando o valor';
  }

  const limpo = raw.trim();
  if (!limpo) {
    return `EXISTE, mas só contém espaço em branco (${raw.length} caractere(s)) — recrie colando o valor`;
  }
  if (limpo.length < SIGNING_SECRET_MIN_LENGTH) {
    return `curto demais (${limpo.length} de ${SIGNING_SECRET_MIN_LENGTH} caracteres) — o valor entrou cortado`;
  }
  return null;
}

/**
 * @param {Env} env
 */
export function signingSecret(env) {
  // `?? ''` é inalcançável (signingSecretProblem já garantiu que o segredo
  // existe); só está aqui porque tsc não enxerga essa prova entre as funções.
  return signingSecretProblem(env) ? null : (env.SIGNING_SECRET ?? '').trim();
}

// Janela generosa de propósito: é o último passo de uma leitura de Termos, e
// ninguém deve perder acesso por ter lido com calma. Ver DRIVE_NONCE_TTL_SECS.
/**
 * @param {Env} env
 * @param {string} slug
 */
export async function mintDriveNonce(env, slug) {
  const secret = signingSecret(env);
  if (!secret) return '';
  return signToken(secret, { purpose: 'drive', scope: slug, ttlSecs: DRIVE_NONCE_TTL_SECS });
}

// `preAged` emite um token que já nasce com a idade mínima cumprida, para as
// re-renderizações de erro do formulário: sem isso, corrigir e reenviar em
// poucos segundos levava "envio rápido demais" em cima do erro anterior.
// Funciona porque verifyToken deriva o instante de emissão de `exp - ttlSecs`
// — assinar com TTL menor faz o token parecer mais velho do que é.
/**
 * @param {Env} env
 * @param {string} form
 * @param {{ preAged?: boolean }} [opts]
 */
export async function mintFormToken(env, form, { preAged = false } = {}) {
  const secret = signingSecret(env);
  if (!secret) return '';
  const ttlSecs = form.startsWith('acesso:') ? ACESSO_TOKEN_TTL_SECS : FORM_TOKEN_TTL_SECS;
  return signToken(secret, {
    purpose: 'form',
    scope: form,
    ttlSecs: preAged ? ttlSecs - FORM_TOKEN_MIN_AGE_SECS : ttlSecs,
  });
}

// HEAD deve responder exatamente como GET — mesmo status, mesmos cabeçalhos,
// sem corpo (RFC 9110 §9.3.2). As rotas abaixo só casam `method === 'GET'`,
// então sem isto todo HEAD caía em 404 (monitor de uptime, verificadores de
// link e crawlers usam HEAD para não baixar o corpo). Delega ao roteamento
// normal com um GET equivalente e descarta o corpo — mesmo custo de KV que um
// GET, o que é correto: cabeçalho inventado sem passar pelo handler mentiria.
/**
 * @param {Response} res
 */
export function stripBody(res) {
  return new Response(null, { status: res.status, statusText: res.statusText, headers: res.headers });
}

// Texto de quem chega ao painel com o KV fora. Sem script, sem formulário: não
// há o que o dono possa fazer daqui além de esperar, e dizer isso poupa a
// tentativa de login que falharia de novo pelo mesmo motivo.
export const PAINEL_INDISPONIVEL_MSG =
  'O painel está temporariamente indisponível: o banco de dados do site (KV) não respondeu. ' +
  'Nada foi alterado e o site público segue no ar. Tente de novo em alguns minutos.';

// ---------------------------------------------------------------------------
// Turnstile verification
// ---------------------------------------------------------------------------
// Três respostas, não duas (#167):
//   'ok'           — a Cloudflare aprovou o token;
//   'recusado'     — token ausente, inválido, vencido ou repetido: o que o
//                    CLIENTE controla;
//   'indisponivel' — sem secret, siteverify fora do ar, ou a Cloudflare
//                    recusando a NOSSA chave: o que o cliente não controla.
// Suporte, remoção e portão do Drive tratam as duas últimas igual e falham
// fechado (verifyTurnstile). O login do painel não: lá o Turnstile é camada a
// mais sobre rate limit, PBKDF2 e alerta por e-mail, e uma queda da
// Cloudflare não pode trancar o dono fora do próprio painel.
/**
 * @param {string} token
 * @param {Env} env
 * @returns {Promise<'ok' | 'recusado' | 'indisponivel'>}
 */
export async function checkTurnstile(token, env) {
  const secret = env.TURNSTILE_SECRET_KEY;
  // Secret ausente é erro de deploy — o auditSite já o acusa no healthz.
  if (!secret) return 'indisponivel';
  if (!token) return 'recusado';
  /** @type {any} */
  let data;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }),
    });
    if (!res.ok) throw new Error(`siteverify respondeu HTTP ${res.status}`);
    data = await res.json();
  } catch (e) {
    noteDegraded('Turnstile não respondeu', 'formulários públicos recusam; o login segue com senha e rate limit', e);
    return 'indisponivel';
  }
  if (data && data.success === true) return 'ok';
  const codigos = Array.isArray(data?.['error-codes']) ? data['error-codes'].map(String) : [];
  if (codigos.some(c => c === 'missing-input-secret' || c === 'invalid-input-secret' || c === 'internal-error')) {
    noteDegraded('Turnstile recusou a configuração', `siteverify: ${codigos.join(', ')}`);
    return 'indisponivel';
  }
  // O motivo da recusa (ex.: timeout-or-duplicate = token vencido ou já
  // usado) vai para o log, sem o token: sem ele não dava para saber por que o
  // login do painel recusou o dono em 30/11/2026.
  console.warn(`Turnstile recusou o token: ${codigos.length ? codigos.join(', ') : 'sem código'}`);
  return 'recusado';
}

/**
 * Falha fechado em tudo que não for 'ok' — é o que os formulários públicos
 * querem: sem verificação, sem envio.
 * @param {string} token
 * @param {Env} env
 */
export async function verifyTurnstile(token, env) {
  return (await checkTurnstile(token, env)) === 'ok';
}

/** @param {Record<string, any>} dados */
export function jsonSemCache(dados) {
  const res = jsonOk(dados);
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

// 429 com o tempo de espera: no cabeçalho padrão (Retry-After) e no corpo,
// que é o que o script da página lê para mostrar a contagem e tentar de novo
// sozinho — uma vez, na hora certa, em vez de martelar.
/**
 * @param {number} retryAfter segundos
 */
export function tooManyRequests(retryAfter) {
  const res = jsonOk({ error: 'Muita gente acessando agora. Tentando de novo em instantes.', retryAfter }, 429);
  res.headers.set('Retry-After', String(retryAfter));
  return res;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 */
export async function checkAuth(request, env) {
  // Falha FECHADA também com o KV fora — mas 503, não 401 e não 500. O 401
  // faria o painel achar que a sessão expirou e mandar o dono para um login
  // que falharia pelo mesmo motivo; o 500 dispararia um e-mail de "erro no
  // site" por clique. O 503 vira um aviso na tela, e a sessão segue intacta
  // para quando o KV voltar.
  let authed;
  try {
    authed = await verifySession(env, request);
  } catch (e) {
    noteKvFailure('leitura', e, 'verificação de sessão do painel');
    return jsonErr(PAINEL_INDISPONIVEL_MSG, 503);
  }
  if (!authed) return jsonErr('Não autorizado.', 401);
  return null;
}

/** @type {WeakMap<Request, string>} */
const _corpos = new WeakMap();

// Corpo JSON que os handlers podem indexar sem medo, ou `null`.
//
// `request.json()` só LANÇA quando o texto não é JSON. `null`, `42` e `"oi"`
// são JSON perfeitamente válidos e passavam pelo `catch`, e aí a primeira
// leitura de propriedade (`body.slug`, `body[HONEYPOT_FIELD]`) lançava
// TypeError no corpo do handler — capturado só pelo catch-all do `fetch()`,
// que responde 500 e dispara e-mail de alerta ao dono.
//
// Ou seja: quatro bytes (`null`) num POST anônimo para /api/drive-link viravam
// um 500 e queimavam a janela de 15 min do alerta de erro, escondendo uma falha
// de verdade que acontecesse em seguida. Array também fica de fora: nenhum
// handler espera um, e `[].slug` é `undefined` silencioso.
//
// O corpo tem teto (v5.2.2): `max`, ou CORPO_JSON_MAX. Acima dele,
// CorpoGrandeDemais sobe até o roteador, que responde 413 — de propósito não
// vira `null`, para o visitante não ler "JSON inválido" num JSON válido.
/**
 * @param {Request} request
 * @param {number} [max]
 * @returns {Promise<Record<string, any>|null>}
 */
export async function readJsonBody(request, max = CORPO_JSON_MAX) {
  // O corpo só se lê uma vez, e um pedido pode ser refeito do começo (`insiste`,
  // em gravacao.js). Guarda o texto, não o objeto: o tratador mexe nele.
  let texto = _corpos.get(request);
  if (texto === undefined) {
    try {
      texto = await lerTexto(request, max);
    } catch (e) {
      if (e instanceof CorpoGrandeDemais) throw e;
      return null;
    }
    _corpos.set(request, texto);
  }
  try {
    const body = JSON.parse(texto);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    return /** @type {Record<string, any>} */ (body);
  } catch {
    return null;
  }
}

// Política de cabeçalhos mora em security.js; estes helpers só escolhem o
// perfil (HTML público, painel, ou dado). `nonce` é opcional para páginas de
// erro (404/500), que não têm script.
/** O texto sem cada trecho de `abre` até `fecha`. @param {string} texto @param {string} abre @param {string} fecha */
function semTrechos(texto, abre, fecha) {
  let saida = '', i = 0;
  for (;;) {
    const a = texto.indexOf(abre, i), f = a < 0 ? -1 : texto.indexOf(fecha, a + abre.length);
    if (f < 0) return saida + texto.slice(i);
    saida += texto.slice(i, a);
    i = f + fecha.length;
  }
}

/** O script sem as linhas que são só comentário. @param {string} js */
function semLinhasDeComentario(js) {
  const linhas = js.split('\n'), fica = [];
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i].trim();
    if (l.startsWith('//')) continue;
    if (l.startsWith('/*')) {
      let f = i;
      while (f < linhas.length && !linhas[f].includes('*/')) f++;
      if (f === linhas.length) return fica.concat(linhas.slice(i)).join('\n');
      // Com código depois do fim (`/** @type {any} */ (x).y = 1`), a linha fica.
      if (linhas[f].indexOf('*/') === linhas[f].trimEnd().length - 2) { i = f; continue; }
    }
    fica.push(linhas[i]);
  }
  return fica.join('\n');
}

/**
 * A página sem os comentários do código: eles explicam o script e o estilo a quem mantém, e
 * iam pela rede a cada visita (a página de projeto cai de 36 para 27 KB comprimida).
 *
 * Só mexe em comentário de HTML, em comentário de CSS dentro de <style> e, dentro de
 * <script>, em linha que é toda comentário. Script com `type` (JSON, regras de navegação) ou
 * `src` passa igual. tests/pagina-enxuta.test.js confere, página por página, que o código
 * que sobra é o mesmo.
 * @param {string} pagina
 */
export function semComentarios(pagina) {
  let saida = '', i = 0;
  for (const { 0: abre, index } of pagina.matchAll(/<(?:!--|script\b|style\b)/g)) {
    if (index < i) continue; // dentro do bloco anterior
    const fecha = { '<!--': '-->', '<script': '</script>', '<style': '</style>' }[abre] || '', f = pagina.indexOf(fecha, index);
    if (f < 0) break;
    saida += pagina.slice(i, index);
    i = f + fecha.length;
    if (abre === '<!--') continue;
    const c = pagina.indexOf('>', index) + 1, tag = pagina.slice(index, c), corpo = pagina.slice(c, f);
    saida += tag + (abre === '<style' ? semTrechos(corpo, '/*', '*/') : /\b(?:type|src)=/.test(tag) ? corpo : semLinhasDeComentario(corpo)) + fecha;
  }
  return saida + pagina.slice(i);
}

/**
 * @param {string} content
 * @param {number} [status]
 * @param {string} [nonce]
 * @param {{ driveFrame?: boolean, camera?: boolean }} [opcoes]
 */
export function html(content, status = 200, nonce = '', opcoes) {
  return new Response(semComentarios(content), { status, headers: htmlSecurityHeaders(nonce, opcoes) });
}

/**
 * @param {string} content
 * @param {number} [status]
 * @param {string} [nonce]
 * @param {{ driveFrame?: boolean, camera?: boolean }} [opcoes]
 */
export function adminHtml(content, status = 200, nonce = '', opcoes) {
  return new Response(semComentarios(content), { status, headers: adminHtmlSecurityHeaders(nonce, opcoes) });
}

/**
 * @param {string} location
 */
export function redirect(location) {
  // Mesmo um 302 sai com os cabeçalhos de segurança: é uma resposta da nossa
  // origem e não há motivo para ela ser a exceção da regra.
  return new Response(null, {
    status: 302,
    headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: location },
  });
}

/**
 * @param {any} data
 * @param {number} [status]
 */
export function jsonOk(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: dataSecurityHeaders('application/json; charset=utf-8'),
  });
}

/**
 * @param {string} message
 * @param {number} [status]
 */
export function jsonErr(message, status = 400) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: dataSecurityHeaders('application/json; charset=utf-8'),
  });
}

/**
 * `attachment` com o nome em UTF-8 (RFC 6266/5987) e um ASCII de reserva para
 * quem não lê o `filename*`. O nome é o do Drive, SEM limpeza: o `filename*`
 * o leva inteiro (aspas, barras e controles viram %XX, então nada fecha o
 * cabeçalho nem injeta outro), e só o ASCII de reserva perde aspas e acentos.
 * @param {string} nome
 */
export function contentDisposition(nome) {
  const ascii = nome.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '') || 'foto.jpg';
  const utf8 = encodeURIComponent(nome).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

/**
 * @param {string|number} code
 * @param {string} message
 * @param {number} status
 */
export function errorPage(code, message, status) {
  return html(paginaDeErroHTML(code, message), status);
}

export function notFound() {
  return errorPage('404', 'Página não encontrada.', 404);
}

export function serverError() {
  return errorPage('500', 'Algo deu errado. Tente novamente em instantes.', 500);
}
