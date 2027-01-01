// O que o dono e a editora mudam de dentro da galeria: capa, faixa, data e
// fotos ocultas.

import { idDriveValido, normalizaFaixa, normalizaOcultas, normalizaPendentes } from './drive.js';
import { getEvents, saveEvents } from './projetos.js';
import { verifySession } from './sessao.js';
import { readJsonBody, jsonOk, jsonErr, checkAuth } from './respostas.js';
import { CAP_SLUG_RE } from './galeria-acesso.js';
import { autorizaNoAlbum } from './rota-previa.js';
import { FAIXA_MAX_FOTOS, GALERIA_MAX_OCULTAS } from './config.js';
import { DATA_DO_EVENTO_RE } from './ui/album.js';
import { avisaAutor } from './avisoautor.js';
import { apagaCopiasDasOcultadas } from './foto-copias.js';
import { lugaresDasFotos, ondeAparecem } from './mesma-foto.js';
import { saiuAPedido } from './rota-pedidos.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 */

/**
 * "Usar como capa do evento" (v3.8.0), no visualizador do dono: a foto vira a
 * capa do cartão do evento na página do álbum. `foto: ''` volta à automática
 * (a primeira do evento). Guardado em `capasEventos` { [cap]: id }.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleCapaDoEvento(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const authErr = await autorizaNoAlbum(request, env, body.slug);
  if (authErr) return authErr;
  const cap = typeof body.cap === 'string' && CAP_SLUG_RE.test(body.cap) ? body.cap : '';
  if (!cap) return jsonErr('Evento inválido.', 400);
  const foto = typeof body.foto === 'string' ? body.foto : '';
  if (foto && !idDriveValido(foto)) return jsonErr('Foto inválida.', 400);
  const events = await getEvents(env, true);
  const idx = events.findIndex(e => e.slug === body.slug);
  if (idx === -1) return jsonErr('Projeto não encontrado.', 404);
  const capas = normalizaCapasEventos(events[idx].capasEventos);
  if (foto) capas[cap] = foto; else delete capas[cap];
  events[idx] = { ...events[idx], capasEventos: capas, updatedAt: new Date().toISOString() };
  await saveEvents(env, events);
  return jsonOk({ capas });
}

/**
 * "Na faixa" (#249): o dono marca, na galeria, as fotos que aparecem na faixa
 * da página do projeto, na ordem da marcação. Só o dono logado (checkAuth, não
 * a editora). { slug, foto, on } marca/desmarca uma; { slug, limpar: true }
 * esvazia. Teto: FAIXA_MAX_FOTOS. Guardado em `faixaFotos`.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleFaixaDoProjeto(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  if (typeof body.slug !== 'string') return jsonErr('Projeto inválido.', 400);
  const limpar = body.limpar === true;
  const foto = typeof body.foto === 'string' ? body.foto : '';
  if (!limpar && !idDriveValido(foto)) return jsonErr('Foto inválida.', 400);
  const events = await getEvents(env, true);
  const idx = events.findIndex(e => e.slug === body.slug);
  if (idx === -1) return jsonErr('Projeto não encontrado.', 404);
  let faixa = limpar ? [] : normalizaFaixa(events[idx].faixaFotos);
  if (!limpar) {
    if (body.on === false) faixa = faixa.filter(id => id !== foto);
    else if (!faixa.includes(foto)) {
      if (faixa.length >= FAIXA_MAX_FOTOS) return jsonErr(`A faixa aceita até ${FAIXA_MAX_FOTOS} fotos. Tire alguma antes.`, 400);
      faixa.push(foto);
    }
  }
  const antes = String(events[idx].updatedAt || '');
  const updatedAt = new Date().toISOString();
  events[idx] = { ...events[idx], faixaFotos: faixa, updatedAt };
  await saveEvents(env, events);
  // `revs`: ver carimba() em rota-projetos.js.
  return jsonOk({ faixa, revs: { [String(events[idx].id)]: [antes, updatedAt] } });
}

/**
 * "Ano do evento" (v3.9.0), na faixa do dono na página do evento: a data que
 * vale na linha do tempo quando a das fotos está errada. `data: ''` volta à
 * automática (a das fotos). Guardado em `datasEventos` { [cap]: "AAAA" | "AAAA-MM" }.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleDataDoEvento(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const authErr = await autorizaNoAlbum(request, env, body.slug);
  if (authErr) return authErr;
  const cap = typeof body.cap === 'string' && CAP_SLUG_RE.test(body.cap) ? body.cap : '';
  if (!cap) return jsonErr('Evento inválido.', 400);
  const data = typeof body.data === 'string' ? body.data : '';
  if (data && !DATA_DO_EVENTO_RE.test(data)) return jsonErr('Data inválida: use o ano (2024) ou ano e mês (2024-03).', 400);
  const events = await getEvents(env, true);
  const idx = events.findIndex(e => e.slug === body.slug);
  if (idx === -1) return jsonErr('Projeto não encontrado.', 404);
  const datas = normalizaDatasEventos(events[idx].datasEventos);
  if (data) datas[cap] = data; else delete datas[cap];
  events[idx] = { ...events[idx], datasEventos: datas, updatedAt: new Date().toISOString() };
  await saveEvents(env, events);
  return jsonOk({ datas });
}

/**
 * As datas escolhidas por evento, conferidas: slug de capítulo → "AAAA" ou
 * "AAAA-MM", até 200.
 * @param {unknown} v
 * @returns {Record<string, string>}
 */
export function normalizaDatasEventos(v) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [k, d] of Object.entries(/** @type {Record<string, unknown>} */ (v)).slice(0, 200)) {
    if (CAP_SLUG_RE.test(k) && typeof d === 'string' && DATA_DO_EVENTO_RE.test(d)) out[k] = d;
  }
  return out;
}

/**
 * As capas escolhidas por evento, conferidas: slug de capítulo → ID do Drive,
 * até 200.
 * @param {unknown} v
 * @returns {Record<string, string>}
 */
export function normalizaCapasEventos(v) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [k, id] of Object.entries(/** @type {Record<string, unknown>} */ (v)).slice(0, 200)) {
    if (CAP_SLUG_RE.test(k) && typeof id === 'string' && idDriveValido(id)) out[k] = id;
  }
  return out;
}

/**
 * Oculta (ou mostra de novo) UMA foto da galeria de um projeto — o caminho
 * de um pedido de remoção (LGPD) ou de uma foto que não devia estar lá. O dono
 * e a editora. A foto continua no Drive: ocultar tira da galeria e do download do
 * site; para tirar de vez, apaga-se no Drive. Uma escrita de KV por clique.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} [ctx]
 */
export async function handleOcultarFoto(request, env, ctx) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const authErr = await autorizaNoAlbum(request, env, body.slug);
  if (authErr) return authErr;
  const { slug, foto } = body;
  if (typeof foto !== 'string' || !idDriveValido(foto)) return jsonErr('Foto inválida.', 400);
  // Capítulo da foto (só para o aviso ao autor achá-la): o texto vira slug
  // válido ou é descartado.
  const capOcultar = typeof body.cap === 'string' && CAP_SLUG_RE.test(body.cap) ? body.cap : '';
  if (typeof body.oculta !== 'boolean') return jsonErr('Diga se a foto fica oculta (true) ou visível (false).', 400);

  const ehDono = await verifySession(env, request).catch(() => false);
  // Na galeria nada diz por que uma foto está oculta: mostrar de novo a que saiu a
  // pedido seria um toque por engano (6.26.0, #513).
  if (!body.oculta && await saiuAPedido(env, foto)) {
    return jsonErr('Esta foto foi removida a pedido, e por isso não volta por aqui. ' + (ehDono ? 'Se a pessoa voltou atrás, registre no pedido dela, em Pedidos, no painel.' : 'Fale com o Luca.'), 409);
  }

  const events = await getEvents(env, true);
  const idx = events.findIndex(e => e.slug === slug);
  if (idx === -1) return jsonErr('Projeto não encontrado.', 404);
  const atual = normalizaOcultas(events[idx].fotosOcultas);
  const ja = atual.includes(foto);
  if (ja === body.oculta) return jsonOk({ ocultas: atual });
  if (body.oculta && atual.length >= GALERIA_MAX_OCULTAS) {
    return jsonErr(`Este projeto já tem ${GALERIA_MAX_OCULTAS} fotos ocultas. Apague as que não servem no Drive.`, 409);
  }
  const ocultas = body.oculta ? [...atual, foto] : atual.filter(id => id !== foto);
  // Devolver uma foto à galeria encerra a pendência dela (é o "Devolver à
  // galeria" do painel); ocultar de novo não mexe — a pendência é do pedido.
  const pendentes = normalizaPendentes(events[idx].ocultasPendentes, ocultas);
  events[idx] = { ...events[idx], fotosOcultas: ocultas, ocultasPendentes: pendentes, updatedAt: new Date().toISOString() };
  await saveEvents(env, events);
  // Ocultar tira a foto das páginas, do download e de /f/ (a rota confere a
  // lista a cada pedido); as cópias no R2 são apagadas aqui (v3.8.8).
  await apagaCopiasDasOcultadas(env, atual, ocultas);
  // O autor da foto (se tem e-mail nos créditos) é avisado; sem esperar e sem
  // poder falhar a ação.
  ctx?.waitUntil(avisaAutor(env, events[idx], { fotoId: foto, tipo: body.oculta ? 'oculta' : 'restaurada', capitulo: capOcultar }));
  // Ocultar aqui vale só para este projeto (pode ser só curadoria). O dono fica
  // sabendo onde mais a mesma foto está; a editora cuida só do álbum dela.
  const aindaEm = body.oculta && ehDono
    ? ondeAparecem(events, (await lugaresDasFotos(env, [{ id: foto }]))?.get(foto) || [])
    : [];
  return jsonOk({ ocultas, pendentes: pendentes.map(p => p.id), ...(aindaEm.length ? { aindaEm } : {}) });
}
