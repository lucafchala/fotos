// GET /f/<id>/<largura>: as miniaturas pelo próprio site. O cache e o R2 ficam
// em foto-rota.js.

import { lerRotaFoto, lerChaveFoto, respondeFoto, assinaturaDaFotoConfere, fotoDeCapaDoEvento } from './foto-rota.js';
import { normalizaOcultas } from './drive.js';
import { fotoNoSnapshot } from './snapshot.js';
import { getEvents } from './projetos.js';
import { verifySession } from './sessao.js';
import { albumAbertoAoPublico } from './albuns.js';
import { noteKvFailure } from './degradacao.js';
import { exigeAprovacao } from './termos.js';
import { temAcesso } from './acesso.js';
import { controleLigado, validadeDaGaleria } from './controle.js';
import { signingSecret } from './respostas.js';
import { temPrevia, temEditora } from './rota-previa.js';
import { indexadorAutorizado } from './busca-regras.js';
import { portaoDoProjeto } from './rota-entrada.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 */

// ---------------------------------------------------------------------------
// As fotos pelo próprio site: /f/<id>/<largura>?k=<álbum>.<assinatura>
// ---------------------------------------------------------------------------
// A conferência que prende a rota aos álbuns do site (v3.8.8; o porquê está no
// topo de src/foto-rota.js). Tudo aqui acontece ANTES de qualquer leitura do
// cache, do R2 ou do Google: quem não passa leva o 404 de rota inexistente,
// e nada é buscado nem gravado.
/** O 404 da rota das fotos: texto curto, nunca guardado. */
function fotoNaoEncontrada() {
  return new Response('Não encontrada.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 * @param {URL} url
 * @param {string} path
 */
export async function handleFoto(request, env, ctx, url, path) {
  const alvo = lerRotaFoto(path);
  const chave = lerChaveFoto(url.searchParams.get('k'));
  if (!alvo || !chave) return fotoNaoEncontrada();
  // 1. A assinatura: só as páginas do site a emitem, para as fotos que listam.
  // Sem o segredo no Worker ela fica desligada (como o nonce do Drive: o
  // /api/healthz acusa); o álbum e a foto oculta continuam conferidos.
  const secret = signingSecret(env);
  if (secret && !(await assinaturaDaFotoConfere(secret, chave.slug, alvo.id, chave.assinatura))) return fotoNaoEncontrada();
  try {
    // 2. O álbum. A lista de projetos vem da memória do isolate (30 s).
    const evento = (await getEvents(env)).find(e => e.slug === chave.slug);
    if (!evento) return fotoNaoEncontrada();
    // 2b. A foto ainda está na listagem do álbum? (v5.2.6) A conferência é
    // contra a foto durável do D1 (snapshot.js), nunca contra o Drive: foto
    // apagada ou movida no Drive (ou de pasta que saiu do álbum) sai da lista
    // na releitura seguinte e daqui deixa de sair, mesmo com o endereço já compartilhado e a cópia no R2.
    // Sem foto durável do projeto (ainda não lida, sem D1, D1 fora) NÃO bloqueia
    // (`null`). Ficam de fora as fotos de capa que o dono escolheu (podem ser de
    // qualquer lugar) e o indexador (aquece o R2 com o token dele).
    if (!fotoDeCapaDoEvento(evento, alvo.id) && !indexadorAutorizado(request, env)
      && await fotoNoSnapshot(env, evento.slug, alvo.id) === false) return fotoNaoEncontrada();
    // A capa não passou pela conferência acima: a cópia dela não se renova
    // (ver R2_PREVIA_VALIDADE_MS), senão a foto apagada do Drive não sairia.
    const renova = !fotoDeCapaDoEvento(evento, alvo.id);
    const oculta = normalizaOcultas(evento.fotosOcultas).includes(alvo.id);
    const aberto = albumAbertoAoPublico(evento);
    // Controle de acesso (#136) e validade (#441): sem a entrada, ou depois da
    // validade, só o dono e a editora (a capa do projeto é pública, como na
    // home). A resposta sai privada: nada de cache compartilhado.
    if (controleLigado(evento) || validadeDaGaleria(evento).estado === 'vencida') {
      if (fotoDeCapaDoEvento(evento, alvo.id) && !oculta && validadeDaGaleria(evento).estado !== 'vencida') return await respondeFoto(request, env, ctx, alvo, { renova });
      if (indexadorAutorizado(request, env) && !oculta) return await respondeFoto(request, env, ctx, alvo, { renova, privado: 'navegador' });
      const passa = await portaoDoProjeto(request, env, evento) === 'ok';
      if (!passa) return fotoNaoEncontrada();
      if (oculta && !(!!(await verifySession(env, request)) || await temEditora(request, env, evento))) return fotoNaoEncontrada();
      return await respondeFoto(request, env, ctx, alvo, { renova, privado: oculta ? 'nunca' : 'navegador' });
    }
    if (!oculta && aberto) return await respondeFoto(request, env, ctx, alvo, { renova });
    // 3. Foto oculta: só o dono e a editora (o visualizador deles mostra as
    // ocultas, marcadas). Álbum ainda fechado: também quem tem a prévia —
    // os mesmos que a galeria deixa entrar (podeVerGaleria).
    const donoOuEditora = !!(await verifySession(env, request)) || await temEditora(request, env, evento);
    if (oculta) return donoOuEditora ? await respondeFoto(request, env, ctx, alvo, { renova, privado: 'nunca' }) : fotoNaoEncontrada();
    // O indexador (com o token dele) também: é ele que aquece o R2 antes do
    // lançamento (v3.8.11, AQUECE_LARGURAS). A resposta sai privada; a cópia
    // guardada é a de sempre.
    if (donoOuEditora || indexadorAutorizado(request, env) || await temPrevia(request, env, evento)) return await respondeFoto(request, env, ctx, alvo, { renova, privado: 'navegador' });
    // Evento só para aprovados (v6.3.0): o cookie de acesso do aparelho
    // aprovado. Mesma resposta privada (nada de cache compartilhado).
    if (exigeAprovacao(evento) && await temAcesso(request, env, evento, signingSecret(env))) return await respondeFoto(request, env, ctx, alvo, { renova, privado: 'navegador' });
    return fotoNaoEncontrada();
  } catch (e) {
    // KV fora e sem cópia da lista: não dá para saber se a foto pode sair.
    // Falha FECHADA, com 503 curto (a rota fica fora do try do roteador: uma
    // miniatura não dispara e-mail de "erro no site").
    noteKvFailure('leitura', e, 'conferência de uma foto (/f/)');
    return new Response('Foto indisponível agora.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '10' } });
  }
}
