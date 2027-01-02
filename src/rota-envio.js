// Rotas do envio de fotos pelo site. A conversa com o Google fica em envio.js.

import { DriveError, alvoDaGaleria, pastasDeEnvio, chavesDeEnvio, lerResumo, parseCreditos, chavePasta, idDriveValido } from './drive.js';
import { getEvents } from './projetos.js';
import { validateSlug } from './slug.js';
import { isRestrictedAccess, exigeAprovacao, CONSENT_LABEL } from './termos.js';
import { baseDaGaleria } from './albuns.js';
import { takeToken, devolveToken } from './limites.js';
import { counterStub, bumpCounter } from './contadores.js';
import { noteDegraded, errMessage } from './degradacao.js';
import { hojeEmSaoPaulo } from './datas.js';
import { CorpoGrandeDemais, lerCorpo } from './corpo.js';
import { jsonOk, jsonErr, mintFormToken, html, errorPage, notFound, signingSecret, verifyTurnstile, tooManyRequests, readJsonBody } from './respostas.js';
import { podeVerGaleria, CAP_SLUG_RE } from './galeria-acesso.js';
import { foiRemovido } from './voltaram.js';
import {
  envioLigado, EnvioError, limpaAssinatura, criaSessao, procuraDuplicata, cabeNoDrive, selaSessao, nomeDeArquivo, tipoDoArquivo, fpValido,
  dataModificada, descricaoDoEnvio, enviaParte, consultaSessao, cancelaSessao, abreSessao, bytesConferem,
} from './envio.js';
import { enviarHTML } from './ui/enviar.js';
import { signToken, verifyToken, HONEYPOT_FIELD, honeypotTripped } from './security.js';
import {
  AUTOR_PADRAO, FORM_TOKEN_TTL_SECS, FORM_TOKEN_MIN_AGE_SECS, ENVIO_PASSE_IP_BUCKET, ENVIO_PASSE_TTL_SECS, ENVIO_DECLARACAO, ENVIO_IP_BUCKET,
  ENVIO_TETO_ARQUIVOS_DIA, ENVIO_TETO_MB_DIA, ENVIO_MAX_BYTES, ENVIO_PARTE_IP_BUCKET, ENVIO_PARTE_MAX_BYTES, ENVIO_PARTE_MULTIPLO,
} from './config.js';
import { registraAceite } from './aceite.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

/**
 * GET /api/galeria/envio?slug= — as pastas de envio de um álbum colaborativo
 * ("Mandar suas fotos", v3.4): evento, ano/banda e o link da pasta no Drive.
 * Só álbum público por capítulos; antes do lançamento, só o dono (o mesmo
 * portão da galeria). Os links são das pastas que a própria pasta pública do
 * álbum já mostra a quem tem o link — nada novo é exposto.
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 * @param {{ waitUntil?: (p: Promise<any>) => void }} [ctx]
 */
export async function handleGaleriaEnvio(request, env, url, ctx) {
  const slug = url.searchParams.get('slug') || '';
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  if (!await podeVerGaleria(request, env, slug)) return jsonErr('Não encontrado.', 404);
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event || isRestrictedAccess(event) || exigeAprovacao(event) || !event.galeriaCapitulos) return jsonErr('Não encontrado.', 404);
  const alvo = await alvoDaGaleria(env, event, '', false, ctx);
  if (alvo.kind !== 'ok' || !alvo.caps) return jsonErr('O Google Drive não respondeu agora. Tente de novo em instantes.', 503);
  /** @type {import('./drive.js').PastaDeEnvio[]} */
  let achadas;
  try {
    achadas = await pastasDeEnvio(env, alvo.caps, event.galeriaCreditos, { ctx });
  } catch (e) {
    if (!(e instanceof DriveError)) throw e;
    return jsonErr('O Google Drive não respondeu agora. Tente de novo em instantes.', 503);
  }
  const pastas = achadas.map(p => ({
    evento: p.evento,
    cap: p.cap,
    rotulo: p.rotulo,
    url: `https://drive.google.com/drive/folders/${p.id}${p.rk ? `?resourcekey=${encodeURIComponent(p.rk)}` : ''}`,
  }));
  const res = jsonOk({ pastas });
  res.headers.set('Cache-Control', 'private, max-age=600');
  return res;
}

// ---------------------------------------------------------------------------
// Envio de fotos pelo site (v4.0.0) — src/envio.js, src/ui/enviar.js, docs/ENVIO.md
// ---------------------------------------------------------------------------
// A turma manda fotos e vídeos pelo próprio álbum, e tudo termina na pasta de
// envio do evento no Google Drive — a mesma que a janela "Mandar suas fotos"
// abria. O Drive segue sendo a fonte da verdade; estas rotas são só a IDA.
//
// As defesas, na ordem em que um pedido as encontra:
//  1. o álbum: as mesmas regras de quem abre a galeria (podeVerGaleria) — antes
//     do lançamento, só o dono, a editora e quem tem a prévia;
//  2. o PASSE: Turnstile + a declaração marcada, uma vez; vale 12 h e é só
//     assinatura (sem estado). O aceite fica no registro de consentimento;
//  3. limite por IP (largo: a turma inteira divide o Wi-Fi da festa) e tetos
//     do DIA por álbum;
//  4. o destino: o ID da pasta tem de estar na lista que o SERVIDOR montou
//     (pastasDeEnvio) — nunca se grava numa pasta que veio do navegador;
//  5. o arquivo: só extensão de foto ou vídeo, tamanho com teto, e os
//     primeiros bytes conferidos na primeira parte;
//  6. o espaço: com o Drive quase cheio, recusa (o Drive cheio pararia também
//     o e-mail da conta).

/**
 * O que um álbum precisa para receber envio pelo site: a credencial do Google
 * no Worker, álbum público por capítulos que este visitante pode ver, e ao
 * menos uma pasta de envio. UMA função para a página e para as rotas.
 * @param {Request} request
 * @param {Env} env
 * @param {unknown} slug
 * @param {{ waitUntil?: (p: Promise<any>) => void }} [ctx]
 * @returns {Promise<{ ok: true, event: Evento, raiz: { id: string, resourceKey: string }, caps: import('./drive.js').CapitulosDrive, destinos: import('./drive.js').PastaDeEnvio[] } | { ok: false, status: 404 | 503 }>}
 */
async function contextoDoEnvio(request, env, slug, ctx) {
  if (!envioLigado(env) || typeof slug !== 'string' || !validateSlug(slug)) return { ok: false, status: 404 };
  if (!await podeVerGaleria(request, env, slug)) return { ok: false, status: 404 };
  const event = (await getEvents(env)).find(e => e.slug === slug);
  // Evento só para aprovados (v6.3.0): sem envio pelo site, para ninguém.
  if (!event || isRestrictedAccess(event) || exigeAprovacao(event) || !event.galeriaCapitulos) return { ok: false, status: 404 };
  // Com `ctx`, lista de capítulos e pastas de envio vencidas são servidas na
  // hora e relidas em segundo plano (v4.2.0): sem ele, a página esperava o
  // Drive inteiro a cada meia hora.
  const alvo = await alvoDaGaleria(env, event, '', false, ctx);
  if (alvo.kind !== 'ok' || !alvo.caps) return { ok: false, status: 503 };
  /** @type {import('./drive.js').PastaDeEnvio[]} */
  let destinos;
  try {
    destinos = await pastasDeEnvio(env, alvo.caps, event.galeriaCreditos, { ctx });
  } catch (e) {
    if (!(e instanceof DriveError)) throw e;
    return { ok: false, status: 503 };
  }
  if (!destinos.length) return { ok: false, status: 404 };
  return { ok: true, event, raiz: alvo.raiz, caps: alvo.caps, destinos };
}

/**
 * Este álbum mostra o botão que leva à página de envio? Sem ler o Drive (a
 * página do álbum não pode esperar por isso): credencial no Worker, álbum
 * público por capítulos e pasta de envio nos créditos.
 * @param {Env} env
 * @param {Evento} event
 */
export function albumRecebeEnvio(env, event) {
  return envioLigado(env) && !isRestrictedAccess(event) && !exigeAprovacao(event) && !!event.galeriaCapitulos && chavesDeEnvio(event.galeriaCreditos).size > 0;
}

/** @param {{ id: string, resourceKey?: string, rk?: string }} p */
export const urlDaPasta = p => `https://drive.google.com/drive/folders/${p.id}${p.resourceKey || p.rk ? `?resourcekey=${encodeURIComponent(String(p.resourceKey || p.rk))}` : ''}`;

/**
 * GET /galeria/<slug>/enviar (no domínio do álbum, /enviar).
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {URL} url
 * @param {string} nonce
 * @param {{ waitUntil?: (p: Promise<any>) => void }} [ctx]
 */
export async function handleEnvioPagina(request, env, slug, url, nonce, ctx) {
  const c = await contextoDoEnvio(request, env, slug, ctx);
  if (!c.ok) return c.status === 503 ? errorPage('503', 'O Google Drive não respondeu agora. Tente de novo em instantes.', 503) : notFound();
  const resumo = await lerResumo(c.raiz.id, env);
  /** @type {Record<string, number[]>} */
  const dias = {};
  for (const cap of c.caps.caps) {
    const r = resumo[cap.id];
    if (r && Array.isArray(r.dd) && r.dd.length) dias[cap.slug] = r.dd;
  }
  const evento = url.searchParams.get('evento') || '';
  const pagina = enviarHTML({
    event: c.event,
    destinos: c.destinos.map(d => ({ p: d.id, cap: d.cap, evento: d.evento, rotulo: d.rotulo, url: urlDaPasta(d) })),
    dias,
    volta: baseDaGaleria(slug, url.hostname) || '/',
    // A raiz do álbum, sem portão: decisão do dono (23/12/2026). Sem JavaScript, é
    // o único jeito de mandar fotos.
    urlPasta: urlDaPasta(c.raiz),
    evento: CAP_SLUG_RE.test(evento) ? evento : '',
    token: await mintFormToken(env, 'envio'),
    nonce,
  });
  const res = html(pagina, 200, nonce);
  // Leva o token do formulário e o nonce: nunca em cache compartilhado.
  res.headers.set('Cache-Control', 'private, no-store');
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return res;
}

/**
 * A resposta de um erro do envio. O texto do Google nunca vai à página; o
 * `codigo` é o que o script lê para decidir (a frase é para a pessoa).
 * @param {unknown} e
 */
function respostaDoErroDeEnvio(e) {
  if (!(e instanceof EnvioError)) throw e;
  /** @param {string} error @param {string} codigo @param {number} status @param {number} [espera] */
  const r = (error, codigo, status, espera = 0) => {
    const res = jsonOk({ error, codigo }, status);
    if (espera) res.headers.set('Retry-After', String(espera));
    return res;
  };
  const FORA = 'O envio pelo site está fora do ar agora.';
  switch (e.codigo) {
    case 'cheio': return r('O álbum está sem espaço para receber fotos agora.', 'cheio', 507);
    case 'sessao': return r('Este envio expirou. Começando de novo.', 'sessao', 410);
    case 'desligado': return r(FORA, 'desligado', 503);
    case 'credencial': return r(FORA, 'credencial', 503);
    case 'pasta': return r(FORA, 'pasta', 503);
    default:
      // Google ocupado ou fora: a página espera e tenta de novo (com teto).
      console.error(`envio: ${e.message}`);
      return r('O Google Drive está ocupado. Tentando de novo em instantes.', 'ocupado', 503, 5);
  }
}

/** @param {string} error @param {string} codigo @param {number} status */
const erroDeEnvio = (error, codigo, status) => jsonOk({ error, codigo }, status);

/**
 * A assinatura serve como crédito NESTE álbum? Não pode ser o nome de um
 * crédito que o álbum já tem (ninguém assina como o fotógrafo oficial).
 * @param {Evento} event @param {string} assinatura já limpa
 */
function assinaturaLivre(event, assinatura) {
  const k = chavePasta(assinatura);
  for (const nome of [...parseCreditos(event.galeriaCreditos).values(), AUTOR_PADRAO]) if (chavePasta(nome) === k) return false;
  return true;
}

/**
 * POST /api/envio/passe { slug, form_token, turnstileToken, aceite, nome }.
 * Turnstile e declaração UMA vez; o passe (HMAC, 12 h, preso ao álbum) abre os
 * `inicia` seguintes. O aceite vai para o registro de consentimento (D1), com
 * o texto exato da declaração.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 */
export async function handleEnvioPasse(request, env, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  // Honeypot: 200 com um passe vazio, que não abre nada.
  if (honeypotTripped(body[HONEYPOT_FIELD])) return jsonOk({ ok: true, passe: '' });
  const secret = signingSecret(env);
  if (!secret || !envioLigado(env)) return jsonErr('Não encontrado.', 404);
  const t = await verifyToken(secret, String(body.form_token || ''), {
    purpose: 'form', scope: 'envio', ttlSecs: FORM_TOKEN_TTL_SECS, minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
  });
  if (!t.ok) {
    return t.reason === 'expired'
      ? jsonErr('A página ficou aberta tempo demais. Recarregue e escolha as fotos de novo: o que já subiu não se perde.', 400)
      : jsonErr('Não foi possível validar o envio. Recarregue a página e tente de novo.', 400);
  }
  if (body.aceite !== true) return jsonErr('Marque a caixa para confirmar que pode publicar essas fotos.', 400);
  const bruta = typeof body.nome === 'string' ? body.nome.trim() : '';
  const assinatura = limpaAssinatura(bruta);
  // Código 'nome': a página reabre o campo. Sem ele, a pessoa lia a recusa
  // com o nome escondido, e "Tentar de novo" repetia o mesmo erro.
  if (bruta && !assinatura) return erroDeEnvio('O nome para o crédito pode ter letras, números, espaço, ponto e hífen (de 2 a 40 caracteres). Ou deixe em branco.', 'nome', 400);
  const limite = await takeToken(env, ip, 'envio-passe', ENVIO_PASSE_IP_BUCKET);
  if (!limite.ok) return tooManyRequests(limite.retryAfter);
  const c = await contextoDoEnvio(request, env, body.slug, ctx);
  if (!c.ok) return c.status === 503 ? erroDeEnvio('O Google Drive não respondeu agora. Tente de novo em instantes.', 'ocupado', 503) : jsonErr('Não encontrado.', 404);
  if (assinatura && !assinaturaLivre(c.event, assinatura)) return erroDeEnvio('Esse nome já é o de um crédito do álbum. Use o seu nome, ou deixe em branco.', 'nome', 400);
  if (!(await verifyTurnstile(body.turnstileToken, env))) {
    return jsonErr('A verificação de segurança não passou. Toque em "Tentar de novo".', 400);
  }
  registraAceite(request, env, ctx, c.event, { alvo: 'envio', texto: CONSENT_LABEL, declaracao: ENVIO_DECLARACAO, nome: assinatura || null, termos: true });
  const passe = await signToken(secret, { purpose: 'envio', scope: c.event.slug, ttlSecs: ENVIO_PASSE_TTL_SECS });
  return jsonOk({ ok: true, passe });
}

/**
 * Soma `by` ao contador do dia (0: só lê) e devolve o total DE HOJE (o objeto Counter
 * guarda a série por dia sozinho). Falha aberta: sem o contador o teto do dia
 * não é conferido — o espaço livre do Drive segue conferido.
 * @param {Env} env @param {string} chave @param {number} by
 */
async function somaDoDia(env, chave, by) {
  try {
    const c = counterStub(env);
    if (by) await c.increment(chave, by);
    return await c.value(`d:${hojeEmSaoPaulo()}:${chave}`);
  } catch (e) {
    noteDegraded('contador não gravado', `${chave} (teto do dia do envio não conferido) — ${errMessage(e).slice(0, 120)}`, e);
    return 0;
  }
}

/**
 * Quanto o álbum já recebeu hoje, em bytes. Conta o que CHEGA (cada parte), não
 * o tamanho declarado em `inicia`: contando a promessa, 40 pedidos de 5 GB sem
 * mandar um byte fechavam o envio de todos até a virada do dia.
 * @param {string} slug
 */
const chaveDosBytes = slug => `envio:bytes:${slug}`;
const ENVIO_TETO_BYTES_DIA = ENVIO_TETO_MB_DIA * 1048576;
const TETO_DO_DIA = 'O álbum já recebeu muitas fotos hoje. Tente de novo amanhã.';

/**
 * POST /api/envio/inicia { slug, passe, pasta, nome, tamanho, modificado, fp, assinatura }
 * → { sessao } (o selo), ou { duplicada: true } se a pasta já tem esse arquivo.
 * @param {Request} request
 * @param {Env} env
 * @param {{ waitUntil?: (p: Promise<any>) => void }} [ctx]
 */
export async function handleEnvioInicia(request, env, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const secret = signingSecret(env);
  if (!secret || !envioLigado(env)) return jsonErr('Não encontrado.', 404);
  const slug = body.slug;
  if (typeof slug !== 'string' || !validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const p = await verifyToken(secret, String(body.passe || ''), { purpose: 'envio', scope: slug });
  if (!p.ok) return erroDeEnvio('A verificação de segurança venceu. Conferindo de novo…', 'passe', 401);

  const nome = nomeDeArquivo(body.nome);
  const tipo = nome ? tipoDoArquivo(nome) : null;
  if (!nome || !tipo) return erroDeEnvio('Só fotos e vídeos (JPG, HEIC, PNG, MP4, MOV…).', 'tipo', 415);
  const tamanho = Number(body.tamanho);
  if (!Number.isSafeInteger(tamanho) || tamanho < 1) return erroDeEnvio('Arquivo vazio.', 'tamanho', 400);
  if (tamanho > ENVIO_MAX_BYTES) return erroDeEnvio('Arquivo grande demais para enviar pelo site.', 'tamanho', 413);
  if (!fpValido(body.fp)) return jsonErr('Pedido inválido. Recarregue a página.', 400);
  if (typeof body.pasta !== 'string' || !idDriveValido(body.pasta)) return jsonErr('Evento inválido. Recarregue a página.', 400);

  const limite = await takeToken(env, ip, 'envio', ENVIO_IP_BUCKET);
  if (!limite.ok) return tooManyRequests(limite.retryAfter);

  const c = await contextoDoEnvio(request, env, slug, ctx);
  if (!c.ok) return c.status === 503 ? erroDeEnvio('O Google Drive não respondeu agora. Tentando de novo em instantes.', 'ocupado', 503) : jsonErr('Não encontrado.', 404);
  // O destino tem de estar na lista do SERVIDOR: o ID veio do navegador.
  const destino = c.destinos.find(d => d.id === body.pasta);
  if (!destino) return jsonErr('Evento inválido. Recarregue a página.', 400);
  // Com o passe já emitido, o nome pode ter mudado: recusa com aviso, em vez
  // de mandar as fotos com o crédito da turma sem a pessoa saber.
  const assinatura = limpaAssinatura(body.assinatura);
  if (typeof body.assinatura === 'string' && body.assinatura.trim() && !(assinatura && assinaturaLivre(c.event, assinatura))) {
    return erroDeEnvio('Esse nome não pode ser usado no crédito: use o seu nome (letras, números, espaço, ponto e hífen), ou deixe em branco.', 'nome', 400);
  }

  try {
    const [removido, repetido] = await Promise.all([foiRemovido(env, nome, tamanho), procuraDuplicata(env, destino.id, destino.rk, body.fp)]);
    // Apagada do Drive depois da remoção, a foto não é mais "repetida": sem isto, quem
    // reenvia o lote inteiro a punha de volta no ar (6.27.0, #518).
    if (removido) return erroDeEnvio('Este arquivo saiu do álbum a pedido de alguém, e por isso não entra de novo.', 'removido', 403);
    if (repetido) {
      await devolveToken(env, ip, 'envio', ENVIO_IP_BUCKET);
      return jsonOk({ ok: true, duplicada: true });
    }
    if (!await cabeNoDrive(env, tamanho)) throw new EnvioError('cheio', 'sem margem de espaço no Drive do envio');
    // Tetos do dia, por álbum: arquivos começados e bytes recebidos.
    if (await somaDoDia(env, `envio:arquivos:${slug}`, 1) > ENVIO_TETO_ARQUIVOS_DIA) return erroDeEnvio(TETO_DO_DIA, 'teto', 429);
    if (await somaDoDia(env, chaveDosBytes(slug), 0) >= ENVIO_TETO_BYTES_DIA) return erroDeEnvio(TETO_DO_DIA, 'teto', 429);
    const uri = await criaSessao(env, {
      pasta: destino.id, rk: destino.rk, nome, mime: tipo.mime, tamanho, fp: body.fp,
      descricao: descricaoDoEnvio(assinatura), modificado: dataModificada(body.modificado),
    });
    return jsonOk({ ok: true, sessao: await selaSessao(secret, { u: uri, n: tamanho, s: slug, x: tipo.ext }), pos: 0 });
  } catch (e) {
    return respostaDoErroDeEnvio(e);
  }
}

/**
 * PUT /api/envio/parte?pos=<n> (cabeçalho X-Envio-Sessao: o selo; corpo: os
 * bytes) → { pos } (até onde o Google recebeu) ou { feito: true }.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 * @param {URL} url
 */
export async function handleEnvioParte(request, env, ctx, url) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const secret = signingSecret(env);
  if (!secret || !envioLigado(env)) return jsonErr('Não encontrado.', 404);
  const s = await abreSessao(secret, request.headers.get('X-Envio-Sessao'));
  // Selo que não é nosso ou vencido: mesma resposta — a página recomeça o arquivo.
  if (!s) return erroDeEnvio('Este envio expirou. Começando de novo.', 'sessao', 410);
  const pos = Number(url.searchParams.get('pos'));
  if (!Number.isSafeInteger(pos) || pos < 0 || pos >= s.n) return jsonErr('Posição inválida.', 400);
  // O tamanho declarado é conferido ANTES de ler o corpo para a memória.
  const declarado = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declarado) && declarado > ENVIO_PARTE_MAX_BYTES) return erroDeEnvio('Parte grande demais.', 'parte', 413);
  const limite = await takeToken(env, ip, 'envio-parte', ENVIO_PARTE_IP_BUCKET);
  if (!limite.ok) return tooManyRequests(limite.retryAfter);
  // Sem Content-Length (corpo em partes), a conferência acima não vale nada:
  // lerCorpo para de ler no primeiro byte além do teto (v5.2.2).
  /** @type {Uint8Array} */
  let bytes;
  try {
    bytes = await lerCorpo(request, ENVIO_PARTE_MAX_BYTES);
  } catch (e) {
    if (e instanceof CorpoGrandeDemais) return erroDeEnvio('Parte grande demais.', 'parte', 413);
    throw e;
  }
  const n = bytes.byteLength;
  if (!n) return jsonErr('Parte vazia.', 400);
  if (n > ENVIO_PARTE_MAX_BYTES) return erroDeEnvio('Parte grande demais.', 'parte', 413);
  // Toda parte, menos a última, em múltiplos de 256 KiB (regra do Drive).
  if (pos + n > s.n || (pos + n < s.n && n % ENVIO_PARTE_MULTIPLO !== 0)) return jsonErr('Parte fora do tamanho.', 400);
  // Os primeiros bytes têm de ser do tipo que a extensão diz. Só agora dá
  // para conferir; recusado, a sessão é cancelada e nada fica no Drive.
  if (pos === 0 && !bytesConferem(s.x, bytes)) {
    ctx.waitUntil(cancelaSessao(s.u));
    return erroDeEnvio('O conteúdo deste arquivo não é o de uma foto ou de um vídeo.', 'tipo', 415);
  }
  // O que já começou pode terminar depois do teto; até o dobro dele, para quem
  // abriu muitas sessões antes não passar sem limite.
  if (await somaDoDia(env, chaveDosBytes(s.s), n) > 2 * ENVIO_TETO_BYTES_DIA) return erroDeEnvio(TETO_DO_DIA, 'teto', 429);
  try {
    /** @type {Awaited<ReturnType<typeof enviaParte>>} */
    let r;
    try {
      r = await enviaParte(s.u, bytes, pos, s.n);
    } catch (e) {
      if (!(e instanceof EnvioError) || e.codigo !== 'desalinhado') throw e;
      // A página e o Google discordam de onde parou: quem manda é o Google.
      r = await consultaSessao(s.u, s.n);
      if (!r.feito) return jsonOk({ error: 'Retomando de onde parou.', codigo: 'pos', pos: r.pos }, 409);
    }
    if (!r.feito) return jsonOk({ pos: r.pos });
    // Chegou inteiro ao Drive. Conta (para o painel de métricas e para o dono
    // saber que há foto nova); o nome do arquivo não vai a log.
    bumpCounter(env, ctx, `envio:feitos:${s.s}`);
    return jsonOk({ feito: true });
  } catch (e) {
    return respostaDoErroDeEnvio(e);
  }
}

/**
 * POST /api/envio/estado { sessao } → { pos } ou { feito: true }: onde o
 * Google parou. É a pergunta de quem volta (rede caiu, página reaberta).
 * @param {Request} request
 * @param {Env} env
 */
export async function handleEnvioEstado(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const secret = signingSecret(env);
  if (!secret || !envioLigado(env)) return jsonErr('Não encontrado.', 404);
  const s = await abreSessao(secret, body.sessao);
  if (!s) return erroDeEnvio('Este envio expirou. Começando de novo.', 'sessao', 410);
  const limite = await takeToken(env, ip, 'envio-parte', ENVIO_PARTE_IP_BUCKET);
  if (!limite.ok) return tooManyRequests(limite.retryAfter);
  try {
    const r = await consultaSessao(s.u, s.n);
    return jsonOk(r.feito ? { feito: true } : { pos: r.pos });
  } catch (e) {
    return respostaDoErroDeEnvio(e);
  }
}
