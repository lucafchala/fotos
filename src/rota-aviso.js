// Aviso de fotos novas no celular: a inscrição e a passada do cron. O Web Push
// fica em aviso.js.

import { endpointValido, inscreve, desinscreve, enviaPendentes } from './aviso.js';
import { getEvents } from './projetos.js';
import { validateSlug } from './slug.js';
import { takeToken } from './limites.js';
import { isRestrictedAccess, exigeAprovacao } from './termos.js';
import { enderecoDoAlbum, enderecoDoEvento, albumLancado } from './albuns.js';
import { noteDegraded } from './degradacao.js';
import { controleLigado, validadeDaGaleria } from './controle.js';
import { AVISO_INSCRICAO_IP_BUCKET } from './config.js';
import { tooManyRequests, readJsonBody, jsonOk, jsonErr } from './respostas.js';
import { podeVerGaleria } from './galeria-acesso.js';
import { alvoDaGaleria } from './drive.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 */

// ---------------------------------------------------------------------------
// Aviso de fotos novas no celular (v3.8.4) — ver src/aviso.js
// ---------------------------------------------------------------------------
/**
 * POST /api/aviso/inscrever { slug, sub: { endpoint, keys: { p256dh, auth } } }
 * e /api/aviso/sair { slug, endpoint }. Só quem pode ver o álbum se inscreve;
 * só serviços de entrega conhecidos; teto por IP.
 * @param {Request} request
 * @param {Env} env
 * @param {boolean} sair
 */
export async function handleAviso(request, env, sair) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = body.slug;
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  // A forma do pedido ANTES da ficha (v3.8.9): pedido malformado não gasta o
  // limite do IP, que uma escola inteira divide.
  const sub = body.sub;
  const chaves = sub && sub.keys;
  if (sair ? !endpointValido(body.endpoint) : (!sub || !endpointValido(sub.endpoint) || !chaves || typeof chaves.p256dh !== 'string' || typeof chaves.auth !== 'string'
    || !/^[A-Za-z0-9_-]{80,100}$/.test(chaves.p256dh) || !/^[A-Za-z0-9_-]{16,32}$/.test(chaves.auth))) {
    return jsonErr('Inscrição inválida.', 400);
  }
  const ficha = await takeToken(env, ip, 'aviso', AVISO_INSCRICAO_IP_BUCKET);
  if (!ficha.ok) return tooManyRequests(ficha.retryAfter);
  if (sair) {
    await desinscreve(env, slug, body.endpoint);
    return jsonOk({ ok: true });
  }
  if (!await podeVerGaleria(request, env, slug)) return jsonErr('Não encontrado.', 404);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  // Sem aviso de foto nova no evento só para aprovados (v6.3.0): o aviso
  // chegaria a um celular que pode já não ter acesso.
  if (!evento || isRestrictedAccess(evento) || exigeAprovacao(evento) || !evento.galeriaCapitulos) return jsonErr('Não encontrado.', 404);
  await inscreve(env, slug, { endpoint: sub.endpoint, keys: { p256dh: chaves.p256dh, auth: chaves.auth } });
  const res = jsonOk({ ok: true });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

/**
 * O cron dos avisos: só os álbuns com algo pendente leem a lista de eventos.
 * @param {Env} env
 */
export async function avisosDoCron(env) {
  const evs = (await getEvents(env)).filter(e => e.galeriaCapitulos);
  const albuns = [];
  for (const ev of evs) {
    const tem = (await env.FOTOS.get(`aviso:pendente:${ev.slug}`)) || (await env.FOTOS.get(`aviso:envio:${ev.slug}`));
    if (!tem) continue;
    // Álbum que o público não abre agora (oculto, em breve, restrito, com
    // controle ou vencido): o aviso levaria nome e título a quem não entra. O
    // pendente sai, para não disparar atrasado quando reabrir.
    if (isRestrictedAccess(ev) || exigeAprovacao(ev) || !albumLancado(ev) || controleLigado(ev) || validadeDaGaleria(ev).estado === 'vencida') {
      await env.FOTOS.delete(`aviso:pendente:${ev.slug}`);
      await env.FOTOS.delete(`aviso:envio:${ev.slug}`);
      continue;
    }
    /** @type {Record<string, string>} */
    let nomes = {};
    try {
      const a = await alvoDaGaleria(env, ev, '');
      if (a.kind === 'ok' && a.caps) nomes = Object.fromEntries(a.caps.caps.map(c => [c.slug, c.nome]));
    } catch { nomes = {}; }
    albuns.push({ slug: ev.slug, titulo: String(ev.title || ev.slug), nomes, link: (/** @type {string} */ cap) => (cap ? enderecoDoEvento(ev.slug, cap) : enderecoDoAlbum(ev.slug)) });
  }
  if (!albuns.length) return [];
  const feitos = await enviaPendentes(env, albuns);
  // 403 do serviço de entrega: a inscrição não aceita a chave deste site. Em
  // poucas, é a inscrição (ela sai sozinha depois de AVISO_RECUSAS_MAX). Em
  // muitas de uma vez, é a chave ou a assinatura: o dono precisa saber.
  const recusados = feitos.reduce((n, f) => n + f.recusados, 0);
  if (recusados) noteDegraded('aviso de fotos novas recusado pelo serviço de entrega (403)', `${recusados} inscrições nesta execução`);
  return feitos;
}
