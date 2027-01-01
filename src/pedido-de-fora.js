// O pedido de remoção que chega ao painel sem a foto (6.34.0, #535): o que veio por
// WhatsApp, e-mail ou pessoalmente, que o dono registra; e o do formulário só com o
// número ou um arquivo, em que ele indica qual é.
//
// Sem a foto no pedido, sobrava esconder pelo olho da galeria: vale só num projeto,
// nada mostra onde ela está no Drive, e o mesmo arquivo pode voltar pela pasta. Com ela,
// o pedido segue o caminho de todos (src/rota-pedidos.js), com prazo e lembrete.

import { generateId } from './slug.js';
import { getEvents } from './projetos.js';
import { hojeEmSaoPaulo } from './datas.js';
import { noteKvFailure } from './degradacao.js';
import { EMAIL_RE, GALERIA_REMOCAO_MOTIVOS } from './config.js';
import { checkAuth, jsonErr, jsonOk, readJsonBody } from './respostas.js';
import { gravaPedido, lePedido } from './pedidos.js';
import { fotoDoLink, fotoNoPedido } from './mesma-foto.js';
import { normalizaOcultas } from './drive.js';

/** @typedef {import('./tipos.js').Env} Env */

/** O pedido mais antigo que dá para registrar. Antes disto, é erro de digitação. */
export const PEDIDO_DE_FORA_DIAS = 90;

const SEM_FOTO = 'Não achei essa foto em nenhuma galeria do site. Abra a foto, toque em compartilhar, copie o link e cole aqui.';
const SEM_KV = 'O pedido não foi gravado: o banco de dados do site não respondeu. Tente de novo em alguns minutos.';

/**
 * O projeto e a foto de um link colado, como o pedido os guarda; null se a foto não
 * está em galeria nenhuma.
 * @param {Env} env @param {unknown} link @param {string} slug o projeto do pedido, se há
 */
async function fotoPeloLink(env, link, slug) {
  const events = await getEvents(env, true);
  const foto = await fotoDoLink(env, events, link, slug);
  const ev = foto && events.find(e => e.slug === foto.slug);
  if (!foto || !ev) return null;
  return { eventSlug: foto.slug, eventId: ev.id, eventTitle: ev.title || foto.slug, ...fotoNoPedido(foto, normalizaOcultas(ev.fotosOcultas).includes(foto.id)) };
}

/**
 * Quando o pedido chegou: é daí que o prazo conta. '' se o dia não serve.
 * @param {string} dia "AAAA-MM-DD"; vazio é hoje
 * @param {Date} agora
 */
function chegouEm(dia, agora) {
  const hoje = hojeEmSaoPaulo(agora);
  if (!dia || dia === hoje) return agora.toISOString();
  const d = new Date(`${dia}T12:00:00-03:00`);
  // A volta confere o formato e recusa o dia que não existe (31/02).
  if (Number.isNaN(d.getTime()) || hojeEmSaoPaulo(d) !== dia || dia > hoje) return '';
  return Date.parse(hoje) - Date.parse(dia) > PEDIDO_DE_FORA_DIAS * 86400_000 ? '' : d.toISOString();
}

/** Grava o pedido e o devolve. @param {Env} env @param {import('./pedidos.js').Pedido} pedido */
async function grava(env, pedido) {
  try {
    await gravaPedido(env, pedido);
  } catch (e) {
    noteKvFailure('escrita', e, 'pedido de remoção registrado pelo dono');
    return jsonErr(SEM_KV, 503);
  }
  return jsonOk(pedido);
}

/**
 * POST /api/removal-requests {link, motivo, recebidoEm, email, telefone, mensagem}: o
 * dono registra o pedido que chegou por fora do site. Nenhum e-mail sai agora: a pessoa
 * já falou com ele. O contato é opcional; com o e-mail, a resposta sai sozinha.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleRegistraPedido(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const campo = (/** @type {string} */ k, /** @type {number} */ max) => (typeof body[k] === 'string' ? body[k] : '').trim().slice(0, max);
  const motivo = campo('motivo', 20), email = campo('email', 200).toLowerCase(), phone = campo('telefone', 50);
  if (!/** @type {readonly string[]} */ (GALERIA_REMOCAO_MOTIVOS).includes(motivo)) return jsonErr('Diga quem pediu.', 400);
  const createdAt = chegouEm(campo('recebidoEm', 10), new Date());
  if (!createdAt) return jsonErr('Confira o dia em que o pedido chegou.', 400);
  if (email && !EMAIL_RE.test(email)) return jsonErr('Esse e-mail está incompleto.', 400);
  const foto = await fotoPeloLink(env, campo('link', 500), '');
  if (!foto) return jsonErr(SEM_FOTO, 400);
  return grava(env, {
    id: generateId(), method: 'fora', value: null, ...foto, motivo, prioridade: motivo === 'menor',
    email, phone, message: campo('mensagem', 1000), fileName: null, fileBase64: null, resolved: false, createdAt,
  });
}

/**
 * PUT /api/removal-requests/<id>/qual {link}: "Indicar a foto" num pedido que chegou
 * sem ela. O projeto passa a ser o da foto.
 * @param {Request} request
 * @param {Env} env
 * @param {string} id
 */
export async function handleIndicaFoto(request, env, id) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const pedido = await lePedido(env, id);
  if (!pedido) return jsonErr('Solicitação não encontrada.', 404);
  if (pedido.resolved || pedido.fotoId) return jsonErr('Este pedido já foi resolvido ou já tem a foto. Atualize a página.', 409);
  const foto = await fotoPeloLink(env, body.link, String(pedido.eventSlug || ''));
  if (!foto) return jsonErr(SEM_FOTO, 400);
  return grava(env, { ...pedido, ...foto });
}
