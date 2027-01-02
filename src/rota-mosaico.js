// Rotas do mosaico da turma: a página, os pedaços que ela pede e o que o dono faz para montar,
// publicar e tirar do ar (src/mosaico.js).

import { albumLancado, baseDaGaleria } from './albuns.js';
import { buscaRostoAtiva } from './busca-regras.js';
import { lerCorpo } from './corpo.js';
import { alvoDaGaleria } from './drive.js';
import { podeVerGaleria } from './galeria-acesso.js';
import { insiste } from './gravacao.js';
import { alvoDoMosaico, apagaMosaico, confereMosaico, fotosParaMosaico, guardaMosaico, MOSAICO_MAX_BYTES, mosaicoDoProjeto, pedacoDoMosaico, resumoDoMosaico } from './mosaico.js';
import { getEvents, saveEvents } from './projetos.js';
import { adminHtml, checkAuth, html, jsonErr, jsonOk, notFound, redirect } from './respostas.js';
import { liberadoNasBuscas } from './rota-busca.js';
import { semAcesso } from './rota-galeria.js';
import { dataSecurityHeaders } from './security.js';
import { verifySession } from './sessao.js';
import { exigeAprovacao, isRestrictedAccess } from './termos.js';
import { mosaicoHTML } from './ui/mosaico.js';

/** @typedef {import('./tipos.js').Env} Env */
/** @typedef {import('./tipos.js').Evento} Evento */

/** @param {Env} env @param {unknown} slug */
const projeto = async (env, slug) => (await getEvents(env)).find(e => e.slug === slug);

/**
 * A página do mosaico. Sem um publicado, só o dono a vê (é onde ele monta).
 * @param {Request} request @param {Env} env @param {string} slug @param {string} nonce
 */
export async function handleMosaico(request, env, slug, nonce) {
  if (!await podeVerGaleria(request, env, slug)) return await semAcesso(request, env, slug);
  const event = await projeto(env, slug);
  if (!event) return notFound();
  const dono = !!await verifySession(env, request), base = baseDaGaleria(slug, new URL(request.url).hostname);
  const mosaico = await resumoDoMosaico(env, event);
  if (!mosaico && !dono) return redirect(base || '/');
  const rosto = buscaRostoAtiva(env, event, albumLancado(event) ? false : await liberadoNasBuscas(request, env, event));
  const pagina = mosaicoHTML({ event, mosaico, base, dono, rosto, nonce, origem: new URL(request.url).origin });
  const fechada = dono || isRestrictedAccess(event) || exigeAprovacao(event), res = fechada ? adminHtml(pagina, 200, nonce) : html(pagina, 200, nonce);
  if (!fechada) res.headers.set('Cache-Control', 'private, no-cache');
  res.headers.set('X-Robots-Tag', 'noindex');
  return res;
}

/** @param {Request} request @param {Env} env @param {string} slug @param {string} v @param {string} nome */
export async function handleMosaicoPedaco(request, env, slug, v, nome) {
  if (!await podeVerGaleria(request, env, slug)) return await semAcesso(request, env, slug, { arquivo: true });
  const event = await projeto(env, slug), p = event && await pedacoDoMosaico(env, event, v, nome);
  if (!event || !p) return notFound();
  const fechada = isRestrictedAccess(event) || exigeAprovacao(event);
  // Uma hora: foto oculta agora some do mosaico de quem já o abriu nesse prazo.
  return new Response(p.corpo, { headers: { ...dataSecurityHeaders(p.tipo, { store: !fechada }), ...(fechada ? {} : { 'Cache-Control': 'private, max-age=3600' }), ...(p.tamanho ? { 'Content-Length': String(p.tamanho) } : {}), 'X-Robots-Tag': 'noindex' } });
}

/** As fotos que podem entrar, para o navegador do dono comparar as cores. @param {Request} request @param {Env} env @param {URL} url @param {ExecutionContext} ctx */
export async function handleMosaicoFotos(request, env, url, ctx) {
  const erro = await checkAuth(request, env);
  if (erro) return erro;
  const event = await projeto(env, url.searchParams.get('slug'));
  if (!event) return jsonErr('Projeto não encontrado.', 404);
  const r = await fotosParaMosaico(env, event, await pastasDe(env, event, ctx));
  return r ? jsonOk(r) : jsonErr('O banco de dados não respondeu. Tente de novo.', 503);
}

/** @param {Request} request @param {Env} env @param {URL} url @param {ExecutionContext} ctx */
export async function handleMosaicoPublica(request, env, url, ctx) {
  const erro = await checkAuth(request, env);
  if (erro) return erro;
  const slug = String(url.searchParams.get('slug') || ''), event = await projeto(env, slug);
  if (!event) return jsonErr('Projeto não encontrado.', 404);
  const lista = await fotosParaMosaico(env, event, await pastasDe(env, event, ctx));
  if (!lista) return jsonErr('O banco de dados não respondeu. Tente de novo.', 503);
  const m = confereMosaico(await lerCorpo(request, MOSAICO_MAX_BYTES), new Set(lista.fotos.map(f => String(f[0]))));
  if ('erro' in m) return jsonErr(m.erro, 400);
  const novo = await guardaMosaico(env, slug, m.info, m.lista, m.pacote);
  if (!novo) return jsonErr('Não há espaço no R2 para o mosaico.', 507);
  const antigo = await troca(env, ctx, slug, novo);
  if (!antigo) { await apagaMosaico(env, { ...event, mosaico: novo }); return jsonErr('Projeto não encontrado.', 404); }
  ctx.waitUntil(apagaMosaico(env, antigo));
  return jsonOk({ mosaico: novo });
}

/** @param {Request} request @param {Env} env @param {URL} url @param {ExecutionContext} ctx */
export async function handleMosaicoTira(request, env, url, ctx) {
  const erro = await checkAuth(request, env);
  if (erro) return erro;
  const antigo = await troca(env, ctx, String(url.searchParams.get('slug') || ''), null);
  if (!antigo) return jsonErr('Projeto não encontrado.', 404);
  await apagaMosaico(env, antigo);
  return jsonOk({ mosaico: null });
}

/** @param {Request} request @param {Env} env @param {URL} url */
export async function handleMosaicoAlvo(request, env, url) {
  const erro = await checkAuth(request, env);
  if (erro) return erro;
  const event = await projeto(env, url.searchParams.get('slug')), p = event && await alvoDoMosaico(env, event);
  return p ? new Response(p.corpo, { headers: dataSecurityHeaders(p.tipo) }) : notFound();
}

/** @param {Env} env @param {Evento} event @param {ExecutionContext} ctx @returns {Promise<Map<string, [string, string]>>} */
async function pastasDe(env, event, ctx) {
  const alvo = await alvoDaGaleria(env, event, '', false, ctx);
  if (alvo.kind !== 'ok') return new Map();
  return new Map(alvo.caps ? alvo.caps.caps.map(c => [c.id, [c.slug, c.nome]]) : alvo.pasta ? [[alvo.pasta.id, ['', String(event.title || '')]]] : []);
}

/**
 * Põe (ou tira) o mosaico do projeto. Insiste aqui, e não no roteador: refazer a rota inteira
 * mandaria o pacote de novo ao R2.
 * @param {Env} env @param {ExecutionContext} ctx @param {string} slug @param {any} mosaico
 * @returns {Promise<Evento | null>} o projeto como estava, para apagar o mosaico antigo
 */
function troca(env, ctx, slug, mosaico) {
  return insiste(ctx, async () => {
    const events = await getEvents(env, true), i = events.findIndex(e => e.slug === slug);
    if (i < 0) return null;
    const antes = events[i];
    if (!mosaico && !mosaicoDoProjeto(antes)) return antes;
    events[i] = { ...antes, mosaico, updatedAt: new Date().toISOString() };
    if (!mosaico) delete events[i].mosaico;
    await saveEvents(env, events);
    return antes;
  });
}
