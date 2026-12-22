// A chave de uma foto no site e as cópias dela no R2: assinar o endereço,
// apagar as cópias do que foi ocultado e a faxina diária.

import { apagaCopiasDaFoto, assinadorDeFotos } from './foto-rota.js';
import { normalizaOcultas } from './drive.js';
import { getEvents, noteDegraded } from './utils.js';
import { signingSecret } from './respostas.js';

/**
 * @typedef {import('./utils.js').Env} Env
 */

/**
 * Uma vez por dia (o cron das 03:00 UTC): apaga do R2 as cópias de TODA foto
 * que está oculta, em todos os projetos. É a rede de segurança de
 * `apagaCopiasDasOcultadas`, que roda na hora de ocultar e pode falhar (o R2
 * fora por um instante), e é o que limpa as cópias de fotos ocultadas antes
 * da v3.8.8, quando nada as apagava. A foto oculta já não sai pelo site (a
 * rota confere a lista a cada pedido); isto é para a cópia não ficar guardada.
 * Custa uma listagem por foto oculta e, quase sempre, nenhuma exclusão.
 * @param {Env} env
 * @returns {Promise<number>} quantos objetos foram apagados
 */
export async function faxinaDasOcultasNoR2(env) {
  if (!env.FOTOS_R2) return 0;
  /** @type {Set<string>} */
  const ocultas = new Set();
  for (const e of await getEvents(env)) for (const id of normalizaOcultas(e.fotosOcultas)) ocultas.add(id);
  if (!ocultas.size) return 0;
  // `apagaCopiasDaFoto` conta também a chave do original, exista ou não: o
  // que interessa aqui é só se sobrou miniatura (o que a rota servia).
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
 * As cópias no R2 das fotos que ACABARAM de ser ocultadas (as que estão em
 * `depois` e não estavam em `antes`): miniaturas e original. Um lugar só para
 * os quatro caminhos que escondem foto (o olho do visualizador, o desfecho de
 * um pedido de remoção, a moderação do indexador e o formulário do painel).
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
