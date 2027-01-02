// Fotos ocultas num projeto que ainda aparecem em outro (6.25.0, #507).
//
// Ocultar pelo olho da galeria vale só para aquele projeto, de propósito: pode ser
// só escolha de quais mostrar. O dono vê na hora onde mais a foto está; a editora
// do álbum, não, porque cuida só do álbum dela. Se alguém pediu a ela para tirar uma
// foto, a mesma foto seguia no projeto do evento e ninguém ficava sabendo.
//
// Aqui o dono vê todas, em Pedidos, e decide uma a uma. Não conta no selo nem manda
// e-mail. As de um pedido de remoção ficam de fora: já têm o "Ainda no ar".

import { idDriveValido, normalizaOcultas } from './drive.js';
import { getEvents } from './projetos.js';
import { listaPedidos, mandouRemover } from './pedidos.js';
import { aindaVisiveis, lugaresDasFotos, nomeDoLugar, ondeAparecem } from './mesma-foto.js';
import { aplicaDesfechoDaFoto } from './rota-pedidos.js';
import { checkAuth, jsonOk, jsonErr, readJsonBody } from './respostas.js';

/** @typedef {import('./tipos.js').Env} Env */
/** @typedef {{ slug: string, id: string, oculta: string, aparece: string[] }} OcultaFora o projeto em que está oculta, a foto, o nome desse lugar e os lugares em que aparece */

// As que o dono olhou e deixou assim: ids de foto. Cabe tudo numa chave.
const CHAVE_SO_AQUI = 'ocultas:so-aqui';
const SO_AQUI_MAX = 5000;

/** @param {Env} env @returns {Promise<string[]>} */
async function leSoAqui(env) {
  try {
    const v = JSON.parse(await env.FOTOS.get(CHAVE_SO_AQUI) || '[]');
    return Array.isArray(v) ? v.filter(idDriveValido) : [];
  } catch { return []; }
}

/**
 * @param {Env} env
 * @returns {Promise<OcultaFora[] | null>} null: não deu para procurar (D1 fora do ar)
 */
export async function ocultasQueAparecem(env) {
  const events = await getEvents(env, true);
  const ocultas = events.flatMap(e => normalizaOcultas(e.fotosOcultas).map(id => ({ slug: String(e.slug), id })));
  if (!ocultas.length) return [];
  const lugares = await lugaresDasFotos(env, ocultas);
  if (!lugares) return null;
  const pedidos = (await listaPedidos(env)).filter(r => r.fotoId && mandouRemover(r));
  // Uma cópia já mostrada, tratada num pedido ou deixada assim não volta por outra.
  const vistas = new Set([...await leSoAqui(env), ...pedidos.flatMap(r => [r.fotoId, ...(lugares.get(r.fotoId) || []).map(c => c.id)])]);
  /** @type {OcultaFora[]} */
  const lista = [];
  for (const { slug, id } of ocultas) {
    if (vistas.has(id)) continue;
    const dela = lugares.get(id) || [];
    const fora = aindaVisiveis(events, dela).filter(c => !vistas.has(c.id) || c.id === id);
    if (!fora.length) continue;
    for (const c of fora) vistas.add(c.id);
    const e = events.find(x => x.slug === slug);
    lista.push({ slug, id, oculta: e ? nomeDoLugar(e, dela.find(c => c.id === id && c.slug === slug) || { slug, id }) : slug, aparece: ondeAparecem(events, fora) });
  }
  return lista;
}

/**
 * GET /api/galeria/ocultas-fora
 * @param {Request} request
 * @param {Env} env
 */
export async function handleOcultasFora(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const lista = await ocultasQueAparecem(env);
  return lista ? jsonOk(lista) : jsonErr('Não deu para procurar as cópias agora. Tente de novo em alguns minutos.', 503);
}

/**
 * POST /api/galeria/ocultas-fora { slug, foto, ocultar }: `true` oculta a foto
 * também nos outros projetos; `false` a deixa como está e não pergunta de novo.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleOcultaTambem(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request);
  if (!body || typeof body.ocultar !== 'boolean' || typeof body.foto !== 'string' || !idDriveValido(body.foto)) return jsonErr('Diga qual foto, e se ela sai também dos outros projetos.', 400);
  const { slug, foto } = body;
  const e = (await getEvents(env, true)).find(x => x.slug === slug);
  // Só o que já está oculto: esta rota estende uma decisão, não toma outra.
  if (!e || !normalizaOcultas(e.fotosOcultas).includes(foto)) return jsonErr('Essa foto não está mais oculta nesse projeto.', 404);
  if (!body.ocultar) {
    await env.FOTOS.put(CHAVE_SO_AQUI, JSON.stringify([...new Set([...await leSoAqui(env), foto])].slice(-SO_AQUI_MAX)));
    return jsonOk({ foto });
  }
  /** @type {Record<string, [string, string]>} ver carimba() em rota-projetos.js */
  const revs = {};
  const { motivo, ...feito } = await aplicaDesfechoDaFoto(env, { eventSlug: slug, fotoId: foto }, 'removida', revs);
  return motivo ? jsonErr(motivo, 409) : jsonOk({ foto, ...feito, revs });
}
