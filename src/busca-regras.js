// Em que projeto cada busca está ligada e quem é o indexador. Separado das
// rotas (rota-busca.js) porque a galeria também pergunta.

import { exigeAprovacao, isRestrictedAccess } from './termos.js';
import { filhosDoAlbum, albumLancado } from './albuns.js';
import { timingSafeEqual } from './cripto.js';
import { credAws } from './rosto.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

/**
 * A família da busca pelo rosto (v6.3.0): os OUTROS projetos onde a saída de
 * "não quero aparecer" também vale — o álbum de um evento só para aprovados,
 * ou os eventos só para aprovados de um álbum. Os com a busca ligada e os que já
 * têm índice (`temIndice`): religada a busca, quem saiu não pode voltar.
 * @param {Evento[]} eventos
 * @param {string} slug
 * @param {(slug: string) => boolean} [temIndice]
 * @returns {string[]}
 */
export function familiaDaBusca(eventos, slug, temIndice = () => false) {
  const este = eventos.find(e => e.slug === slug);
  if (!este) return [];
  const comBusca = (/** @type {Evento | undefined} */ e) => !!e && (e.buscaRosto === true || temIndice(String(e.slug)));
  if (exigeAprovacao(este) && este.albumPai && este.albumPai !== slug) {
    const pai = eventos.find(e => e.slug === este.albumPai);
    return comBusca(pai) ? [String(este.albumPai)] : [];
  }
  return filhosDoAlbum(eventos, slug).filter(comBusca).map(e => String(e.slug));
}

/**
 * A busca vale para este projeto? Ligada no painel, álbum público, lançado (ou
 * o dono, logado, testando antes do lançamento) e as chaves da AWS no Worker.
 * Fora disso, as rotas respondem 404 (como se não existissem).
 * @param {Env} env
 * @param {Evento | undefined} evento
 * @param {boolean} [dono]
 */
export function buscaRostoAtiva(env, evento, dono = false) {
  return !!evento && evento.buscaRosto === true && !isRestrictedAccess(evento) && (dono || albumLancado(evento)) && !!credAws(env);
}

/**
 * A busca por texto e "coisas" vale para este projeto? Mesmo portão da busca
 * pelo rosto: álbum público, opção marcada, banco presente, e antes do
 * lançamento só o dono.
 * @param {Env} env
 * @param {Evento | undefined} evento
 * @param {boolean} [dono]
 */
export function buscaTextoAtiva(env, evento, dono = false) {
  return !!evento && evento.buscaTexto === true && !isRestrictedAccess(evento) && (dono || albumLancado(evento)) && !!env.CONSENT_DB;
}

/**
 * Este pedido é do indexador? O token dele (secret ROSTO_INDEXADOR_TOKEN, 32+
 * caracteres) no cabeçalho X-Rosto-Indexador. UM lugar para todas as rotas
 * que o aceitam: as páginas e as fotos do álbum (podeVerGaleria, /f/) e as do
 * próprio indexador em /api/busca/ (estado, indexar, erro).
 * @param {Request} request
 * @param {Env} env
 */
export function indexadorAutorizado(request, env) {
  const token = String(env.ROSTO_INDEXADOR_TOKEN || '');
  const pedido = request.headers.get('X-Rosto-Indexador') || '';
  return token.length >= 32 && !!pedido && timingSafeEqual(pedido, token);
}
