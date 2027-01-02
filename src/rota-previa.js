// Entrar no álbum antes do lançamento: a prévia com senha e a editora.

import { PREVIA_SENHA_MIN, PREVIA_COOKIE_DIAS, PREVIA_TENTATIVAS_POR_IP_HORA, PREVIA_TENTATIVAS_POR_DIA, CORPO_FORMULARIO_MAX } from './config.js';
import { hashSenhaPrevia, marcaDoHash, senhaPreviaConfere } from './senha-previa.js';
import { exigeAprovacao } from './termos.js';
import { getEvents } from './projetos.js';
import { validateSlug } from './slug.js';
import { checkRateLimit, peekRateLimit } from './limites.js';
import { lerTexto } from './corpo.js';
import { verifyToken, signToken, dataSecurityHeaders } from './security.js';
import { signingSecret, readJsonBody, jsonOk, jsonErr, checkAuth } from './respostas.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

/**
 * O painel manda `previaSenhaNova` (texto, só quando o dono digita uma nova) e
 * `previaRemover` (true para tirar). Nunca volta ao navegador nem vai para o
 * rascunho do formulário. Devolve a mensagem de erro, ou ''.
 * @param {Record<string, any>} body
 * @param {Record<string, any>} evento modificado aqui
 */
export async function aplicaSenhaPrevia(body, evento) {
  if (body.previaRemover === true) { evento.previaSenha = ''; return ''; }
  if (typeof body.previaSenhaNova !== 'string' || !body.previaSenhaNova) return '';
  const senha = body.previaSenhaNova.normalize('NFC').trim();
  if (senha.length < PREVIA_SENHA_MIN || senha.length > 100) return `A senha da prévia precisa ter de ${PREVIA_SENHA_MIN} a 100 caracteres.`;
  // Iguais, todo convidado da prévia entraria como editora (a mesma regra do outro lado).
  if (evento.editoraSenha && body.editoraRemover !== true && await senhaPreviaConfere(String(evento.editoraSenha), senha)) return 'A senha da prévia tem de ser diferente da senha da editora.';
  evento.previaSenha = await hashSenhaPrevia(senha);
  return '';
}

/** O pedaço do hash que entra no cookie: trocar a senha derruba as prévias. @param {Evento} e */
const marcaDaSenha = e => marcaDoHash(e.previaSenha);

/**
 * Esta visita tem a prévia (cookie do easter egg) deste projeto?
 * @param {Request} request
 * @param {Env} env
 * @param {Evento} evento
 */
export async function temPrevia(request, env, evento) {
  // O evento só para aprovados não tem prévia por senha, em rota nenhuma (a
  // galeria, /f/, as buscas): quem entra é a editora, o dono ou o aparelho
  // aprovado. Uma senha de prévia esquecida no projeto abriria a festa.
  if (exigeAprovacao(evento)) return false;
  const marca = marcaDaSenha(evento);
  const secret = signingSecret(env);
  if (!marca || !secret) return false;
  const nome = `previa_${String(evento.slug).replace(/[^a-z0-9-]/g, '')}`;
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${nome}=([^;]+)`));
  if (!m) return false;
  return (await verifyToken(secret, m[1], { purpose: 'previa', scope: `${evento.slug}:${marca}` })).ok;
}

/**
 * POST /api/previa {slug, senha} — o campo do easter egg. Senha certa: cookie
 * de PREVIA_COOKIE_DIAS dias e o endereço da galeria. Limites por IP e por dia
 * (o álbum é surpresa: chute não pode virar entrada).
 * @param {Request} request
 * @param {Env} env
 */
export async function handlePrevia(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = body.slug;
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  if (!await checkRateLimit(env, ip, 'previa', PREVIA_TENTATIVAS_POR_IP_HORA, 3600)) return jsonErr('Muitas tentativas. Tente de novo mais tarde.', 429);
  // A trava do dia conta SÓ as erradas: olha antes, e só a errada gasta. Se a
  // certa contasse, 25 IPs com 8 chutes cada trancariam o dono até amanhã.
  if (!await peekRateLimit(env, `global:${slug}`, 'previa-dia', PREVIA_TENTATIVAS_POR_DIA, 86400)) return jsonErr('Muitas tentativas hoje. Tente amanhã.', 429);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  const secret = signingSecret(env);
  const senha = typeof body.senha === 'string' ? body.senha.normalize('NFC').trim().slice(0, 100) : '';
  if (!evento || !secret || !evento.previaSenha || !senha || !(await senhaPreviaConfere(evento.previaSenha, senha))) {
    await checkRateLimit(env, `global:${slug}`, 'previa-dia', PREVIA_TENTATIVAS_POR_DIA, 86400);
    return jsonErr('Senha errada.', 403);
  }
  const ttl = PREVIA_COOKIE_DIAS * 86400;
  const token = await signToken(secret, { purpose: 'previa', scope: `${evento.slug}:${marcaDaSenha(evento)}`, ttlSecs: ttl });
  const res = jsonOk({ ok: true, url: `/galeria/${evento.slug}` });
  res.headers.set('Cache-Control', 'no-store');
  res.headers.append('Set-Cookie', `previa_${evento.slug}=${token}; Path=/; Max-Age=${ttl}; HttpOnly; Secure; SameSite=Lax`);
  return res;
}

// ---------------------------------------------------------------------------
// Editora do álbum (v3.8.1): uma senha à parte, para a Mag. Vale SÓ para o
// álbum dela: ver antes do lançamento como dona, ocultar foto, escolher a
// capa de um evento e "Atualizar agora". Nada do painel. Mesma mecânica da
// prévia (hash com sal; cookie assinado, sem sessão guardada; trocar a senha
// derruba quem estava dentro), com finalidade e cookie próprios.
// ---------------------------------------------------------------------------
const EDITORA_COOKIE_DIAS = 30;

/**
 * Aplica a senha nova da editora (ou a tira) ao evento. '' = ok.
 * @param {any} body
 * @param {Evento} evento
 */
export async function aplicaSenhaEditora(body, evento) {
  if (body.editoraRemover === true) { evento.editoraSenha = ''; return ''; }
  if (typeof body.editoraSenhaNova !== 'string' || !body.editoraSenhaNova) return '';
  const senha = body.editoraSenhaNova.normalize('NFC').trim();
  if (senha.length < 8 || senha.length > 100) return 'A senha da editora precisa ter de 8 a 100 caracteres.';
  if (evento.previaSenha && await senhaPreviaConfere(String(evento.previaSenha), senha)) return 'A senha da editora tem de ser diferente da senha da prévia.';
  evento.editoraSenha = await hashSenhaPrevia(senha);
  return '';
}

/** @param {Evento} e */
const marcaDaEditora = e => marcaDoHash(e.editoraSenha);

/**
 * Esta visita é a editora (cookie da senha da editora) deste álbum?
 * @param {Request} request
 * @param {Env} env
 * @param {Evento | undefined} evento
 */
export async function temEditora(request, env, evento) {
  if (!evento) return false;
  // O evento só para aprovados (v6.3.0) é um evento do álbum: a editora do
  // álbum é a editora dele também (aprova os pedidos, oculta foto, vê antes).
  if (evento.accessType === 'aprovacao' && evento.albumPai && evento.albumPai !== evento.slug) {
    const pai = (await getEvents(env)).find(e => e.slug === evento.albumPai);
    if (pai && await temEditora(request, env, pai)) return true;
  }
  const marca = marcaDaEditora(evento);
  const secret = signingSecret(env);
  if (!marca || !secret) return false;
  const nome = `editora_${String(evento.slug).replace(/[^a-z0-9-]/g, '')}`;
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${nome}=([^;]+)`));
  if (!m) return false;
  return (await verifyToken(secret, m[1], { purpose: 'editora', scope: `${evento.slug}:${marca}` })).ok;
}

/**
 * Dono (sessão do painel) ou editora deste álbum? Para as ações que a editora
 * também pode fazer (ocultar foto, capa do evento).
 * @param {Request} request
 * @param {Env} env
 * @param {unknown} slug
 * @returns {Promise<Response | null>} null = pode
 */
export async function autorizaNoAlbum(request, env, slug) {
  const erro = await checkAuth(request, env);
  if (!erro) return null;
  if (erro.status !== 401 || typeof slug !== 'string') return erro;
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  return (await temEditora(request, env, evento)) ? null : erro;
}

/**
 * POST /api/editora/entrar (formulário da página /entrar do domínio do
 * álbum): senha certa = cookie de EDITORA_COOKIE_DIAS dias e volta ao álbum.
 * Mesmos limites da prévia. Sem JS: responde com redirecionamento.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleEditoraEntrar(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  /** @type {Record<string, string>} */
  let corpo;
  try { corpo = Object.fromEntries(new URLSearchParams(await lerTexto(request, CORPO_FORMULARIO_MAX))); } catch { corpo = {}; }
  const slug = corpo.slug || '';
  const volta = (/** @type {string} */ q) => new Response(null, { status: 303, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: `/entrar?${q}`, 'Cache-Control': 'no-store' } });
  if (!validateSlug(slug)) return volta('erro=1');
  if (!await checkRateLimit(env, ip, 'editora', PREVIA_TENTATIVAS_POR_IP_HORA, 3600)) return volta('erro=muitas');
  if (!await peekRateLimit(env, `global:${slug}`, 'editora-dia', PREVIA_TENTATIVAS_POR_DIA, 86400)) return volta('erro=muitas');
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  const secret = signingSecret(env);
  const senha = typeof corpo.senha === 'string' ? corpo.senha.normalize('NFC').trim().slice(0, 100) : '';
  if (!evento || !secret || !evento.editoraSenha || !senha || !(await senhaPreviaConfere(String(evento.editoraSenha), senha))) {
    await checkRateLimit(env, `global:${slug}`, 'editora-dia', PREVIA_TENTATIVAS_POR_DIA, 86400);
    return volta('erro=1');
  }
  const ttl = EDITORA_COOKIE_DIAS * 86400;
  const token = await signToken(secret, { purpose: 'editora', scope: `${evento.slug}:${marcaDaEditora(evento)}`, ttlSecs: ttl });
  const res = new Response(null, { status: 303, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: '/', 'Cache-Control': 'no-store' } });
  res.headers.append('Set-Cookie', `editora_${evento.slug}=${token}; Path=/; Max-Age=${ttl}; HttpOnly; Secure; SameSite=Lax`);
  return res;
}
