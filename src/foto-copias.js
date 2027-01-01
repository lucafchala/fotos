// A chave de uma foto no site e as cópias dela no R2: assinar o endereço,
// apagar as cópias do que foi ocultado e a faxina diária.

import { apagaCopiasDaFoto, assinadorDeFotos } from './foto-rota.js';
import { comCapasVisiveis, idDaCapa, normalizaOcultas } from './drive.js';
import { albumAbertoAoPublico, albumListado } from './albuns.js';
import { getEvents } from './projetos.js';
import { noteDegraded } from './degradacao.js';
import { signingSecret } from './respostas.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 */

/**
 * Uma vez por dia (o cron das 03:00 UTC): apaga do R2 as cópias de TODA foto
 * que está oculta, em todos os projetos. É a rede de segurança de
 * `apagaCopiasDasOcultadas`, que roda na hora de ocultar e pode falhar (o R2
 * fora por um instante), e é o que limpa as cópias de fotos ocultadas antes
 * da v3.8.8, quando nada as apagava. A foto oculta já não sai pelo site (a
 * rota confere a lista a cada pedido); isto é para a cópia não ficar guardada.
 * Custa três listagens e uma exclusão por foto oculta.
 * @param {Env} env
 * @returns {Promise<number>} quantos objetos foram apagados
 */
export async function faxinaDasOcultasNoR2(env) {
  if (!env.FOTOS_R2) return 0;
  /** @type {Set<string>} */
  const ocultas = new Set();
  for (const e of await getEvents(env)) for (const id of normalizaOcultas(e.fotosOcultas)) ocultas.add(id);
  if (!ocultas.size) return 0;
  // O número conta também a chave do original, exista ou não.
  return apagaCopiasDaFoto(env, ocultas);
}

/**
 * Os achados de uma busca (pelo rosto ou por texto) com o `k` de cada foto: o
 * álbum e a assinatura que o endereço /f/ exige (v3.8.8). A página monta a
 * miniatura e a foto em tela cheia com ele.
 * @template {{ id: string }} T
 * @param {Env} env
 * @param {string} slug
 * @param {T[]} achados
 * @returns {Promise<(T & { k: string })[]>}
 */
export async function comChaveDaFoto(env, slug, achados) {
  const assina = await assinadorDeFotos(signingSecret(env), slug, achados.map(a => a.id));
  return achados.map(a => ({ ...a, k: assina(a.id) }));
}

/**
 * A assinatura das capas de um projeto, para `capaDoSite` (6.13.0, #137), ou
 * null: todas direto do lh3, como antes. Só assina o que a rota /f/ serve ao
 * público: com "Em breve" ela responde 404, e a página faria um pedido perdido
 * antes de cair no lh3 (a foto oculta nem chega à página, `comCapasVisiveis`). `CAPAS_NO_SITE = "0"` desliga.
 * @param {Env} env
 * @param {import('./tipos.js').Evento} evento
 * @returns {Promise<((id: string) => string) | null>}
 */
export async function assinadorDeCapas(env, evento) {
  if (String(env.CAPAS_NO_SITE ?? '').trim() === '0' || !albumAbertoAoPublico(evento)) return null;
  // As duas listas que a rota aceita (`fotoDeCapaDoEvento`): sem as capas de
  // evento, a do Entre Nós na home vinha do lh3, com o IP de quem abre.
  const { photos, capasEventos } = comCapasVisiveis(evento);
  const deEvento = capasEventos && typeof capasEventos === 'object' ? Object.values(capasEventos) : [];
  const ids = new Set([...(Array.isArray(photos) ? photos : []).map(idDaCapa), ...deEvento].filter(id => typeof id === 'string' && id));
  if (!ids.size) return null;
  const assina = await assinadorDeFotos(signingSecret(env), evento.slug, ids);
  // Sem o segredo, `assinadorDeFotos` dá o slug a qualquer ID: a lista vale aqui.
  return id => (ids.has(id) ? assina(id) : '');
}

/**
 * O mesmo para a home inteira (#137): o assinador de cada álbum que tem capa
 * pela rota. Só os das listas entram: os outros nem aparecem na home.
 * @param {Env} env
 * @param {import('./tipos.js').Evento[]} eventos
 * @returns {Promise<Map<string, (id: string) => string>>}
 */
export async function assinaturasDasCapas(env, eventos) {
  /** @type {Map<string, (id: string) => string>} */
  const mapa = new Map();
  const listados = (Array.isArray(eventos) ? eventos : []).filter(e => e && typeof e === 'object' && albumListado(e));
  await Promise.all(listados.map(async e => {
    const assina = await assinadorDeCapas(env, e);
    if (assina) mapa.set(e.slug, assina);
  }));
  return mapa;
}

/**
 * As cópias no R2 das fotos que ACABARAM de ser ocultadas (as que estão em
 * `depois` e não estavam em `antes`): miniaturas e original. Um lugar só para
 * os três caminhos que escondem foto (o olho do visualizador, o desfecho de
 * um pedido de remoção e o formulário do painel).
 * Nunca lança: a foto já saiu do site (a rota confere `fotosOcultas` a cada
 * pedido); o que falhou aqui fica no /api/healthz.
 * @param {Env} env
 * @param {unknown} antes
 * @param {unknown} depois
 */
export async function apagaCopiasDasOcultadas(env, antes, depois) {
  const ja = new Set(normalizaOcultas(antes));
  const novas = normalizaOcultas(depois).filter(id => !ja.has(id));
  if (!novas.length) return;
  try {
    await apagaCopiasDaFoto(env, novas);
  } catch (e) {
    noteDegraded('cópia de foto oculta não apagada do R2', `${novas.length} foto(s): a foto já não sai pelo site, mas o arquivo segue no bucket`, e);
  }
}
