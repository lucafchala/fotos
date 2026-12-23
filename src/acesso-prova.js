// A confirmação do rosto do pedido de acesso (6.3.0, pedido do dono: "aquele
// esquema de biometria de banco", "sem escolher foto", "avise se a pessoa não
// aparece em nenhuma foto da festa" e "não podemos gastar muito com a AWS").
//
// Como fica:
//   - A pessoa abre a câmera na própria página (sem foto da galeria) e faz
//     três quadros: de frente e os dois desafios (virar o rosto e sorrir), na
//     ordem que o SERVIDOR sorteou e assinou no token do formulário. Uma foto
//     ou um vídeo pronto não sabem a ordem. Os três quadros vão para o R2,
//     privados. ("Abrir a boca" saiu em 13/12/2026, pedido do dono.)
//   - A prova de vida é de quem aprova: a página dos pedidos mostra os três
//     quadros com o desafio de cada um. Isso não custa nada, e ninguém melhor
//     que a Mag para reconhecer um colega.
//   - A AWS entra quando o pedido chega (a aprovação automática) e quando quem
//     aprova toca em "Procurar nas fotos da festa" (POST /api/acesso/conferir):
//     uma busca (SearchFacesByImage) na coleção da
//     festa com o quadro de frente, mais a saída da busca no álbum pai quando
//     ele tem a busca. ~US$ 0,001 a 0,002 por toque; o resultado fica gravado
//     e não se paga duas vezes; teto diário no site inteiro.
//
// O que NÃO acontece, e um teste prende: nenhum quadro vai para uma coleção
// (nada de IndexFaces); a Rekognition compara e esquece. Quem saiu da busca
// pelo rosto não tem as fotos contadas: só "saiu da busca".

import { rekognition, ErroAws } from './aws.js';
import { colecoes, confereSaida, lerIdExterno, saiuDaBusca } from './rosto.js';
import { ROSTO_LIMIAR, ROSTO_LIMIAR_BUSCA } from './config.js';

/** Os desafios, depois do quadro de frente. */
export const DESAFIOS = Object.freeze(['virar', 'sorrir']);
// "boca" (abrir a boca) saiu do sorteio em 13/12/2026, a pedido do dono. Segue
// ACEITO só para a página do pedido aberta antes disso (o token do formulário
// vale 2 h e leva o desafio assinado) e para mostrar os pedidos antigos a quem
// aprova. Nunca é sorteado de novo.
const DESAFIO_SET = new Set([...DESAFIOS, 'boca']);

/**
 * Sorteia a ordem dos dois desafios ("sorrir-virar" ou "virar-sorrir"), com o
 * gerador criptográfico: a ordem não se adivinha de uma página para a outra.
 * @returns {string}
 */
export function sorteiaDesafio() {
  const r = new Uint8Array(1);
  crypto.getRandomValues(r);
  const resto = [...DESAFIOS];
  const a = resto.splice(r[0] % resto.length, 1)[0];
  return `${a}-${resto[0]}`;
}

/** @param {unknown} v @returns {v is string} */
export function desafioValido(v) {
  if (typeof v !== 'string' || v.length > 20) return false;
  const p = v.split('-');
  return p.length === 2 && p[0] !== p[1] && DESAFIO_SET.has(p[0]) && DESAFIO_SET.has(p[1]);
}

/**
 * @typedef {{ fotos: number, talvez: number } | { presenca: 'saiu' | 'sem-indice' | 'sem-rosto' | 'desligada' | 'nao-conferido' }} ResultadoDaPresenca
 * @typedef {ResultadoDaPresenca & { em: string }} Conferencia
 */

/**
 * Em quantas fotos da festa este rosto aparece: `fotos` (a régua certa da
 * busca, ROSTO_LIMIAR) e `talvez` (entre ROSTO_LIMIAR_BUSCA e ROSTO_LIMIAR).
 * Uma chamada. Quem saiu da busca (a marca entre os parecidos): só "saiu".
 * @param {import('./aws.js').CredAws} cred
 * @param {string} slug
 * @param {string} imagem base64 de um JPEG
 * @param {{ fetch?: typeof fetch }} [opcoes]
 * @returns {Promise<ResultadoDaPresenca>}
 */
export async function contaFotosDoRosto(cred, slug, imagem, opcoes = {}) {
  /** @type {any} */
  let r;
  try {
    r = await rekognition(cred, 'SearchFacesByImage', { CollectionId: colecoes(slug).principal, Image: { Bytes: imagem }, MaxFaces: 4096, FaceMatchThreshold: ROSTO_LIMIAR_BUSCA, QualityFilter: 'NONE' }, opcoes);
  } catch (e) {
    if (e instanceof ErroAws && e.tipo === 'InvalidParameterException') return { presenca: 'sem-rosto' };
    if (e instanceof ErroAws && e.tipo === 'ResourceNotFoundException') return { presenca: 'sem-indice' };
    return { presenca: 'nao-conferido' };
  }
  /** @type {any[]} */
  const achados = Array.isArray(r.FaceMatches) ? r.FaceMatches : [];
  if (confereSaida(achados)) return { presenca: 'saiu' };
  /** @type {Map<string, number>} */
  const porFoto = new Map();
  for (const m of achados) {
    const alvo = lerIdExterno(m && m.Face && m.Face.ExternalImageId);
    if (alvo) porFoto.set(alvo.id, Math.max(porFoto.get(alvo.id) || 0, Number(m.Similarity) || 0));
  }
  let fotos = 0, talvez = 0;
  for (const s of porFoto.values()) {
    if (s >= ROSTO_LIMIAR) fotos++;
    else talvez++;
  }
  return { fotos, talvez };
}

/**
 * A conferência de um pedido (ao chegar, ou quando quem aprova pede): as fotos da festa com o
 * rosto e, se o álbum pai tem a busca, a saída da busca lá (quem saiu de um
 * saiu dos dois). Em paralelo; nada é guardado na AWS.
 * @param {import('./aws.js').CredAws} cred
 * @param {{ slug: string, pai: string, paiTemSair: boolean }} alvo `pai`: o
 *   álbum pai com a busca ligada ('' sem isso)
 * @param {string} frente o quadro de frente, base64
 * @param {{ fetch?: typeof fetch, agora?: number }} [opcoes]
 * @returns {Promise<Conferencia>}
 */
export async function conferePresenca(cred, alvo, frente, opcoes = {}) {
  const [presenca, saiu] = await Promise.all([
    contaFotosDoRosto(cred, alvo.slug, frente, opcoes),
    alvo.pai ? saiuDaBusca(cred, alvo.pai, frente, { ...opcoes, temSair: alvo.paiTemSair }).catch(() => 'erro') : Promise.resolve('nao'),
  ]);
  const em = new Date(opcoes.agora || Date.now()).toISOString();
  // "Quem saiu de um saiu dos dois" falha FECHADO: sem saber se a pessoa saiu
  // da busca do álbum, nada é contado (e dá para procurar de novo).
  if (saiu === 'erro') return { presenca: 'nao-conferido', em };
  return { ...(saiu === 'saiu' ? { presenca: /** @type {const} */ ('saiu') } : presenca), em };
}

/** A conferência vale de novo? Só quando não deu resposta firme (ou deu zero: chegam fotos). @param {Conferencia | null} c */
export function podeConferirDeNovo(c) {
  return !c || ('presenca' in c ? c.presenca === 'sem-indice' || c.presenca === 'nao-conferido' : c.fotos === 0);
}

/**
 * A conferência gravada no D1 (JSON), de volta, só com os campos conhecidos.
 * @param {unknown} texto
 * @returns {Conferencia | null}
 */
export function leConferencia(texto) {
  if (typeof texto !== 'string' || !texto) return null;
  /** @type {any} */
  let c;
  try { c = JSON.parse(texto); } catch { return null; }
  if (!c || typeof c !== 'object' || typeof c.em !== 'string') return null;
  const em = c.em.slice(0, 30);
  if (Number.isInteger(c.fotos) && c.fotos >= 0 && Number.isInteger(c.talvez) && c.talvez >= 0) return { fotos: c.fotos, talvez: c.talvez, em };
  if (['saiu', 'sem-indice', 'sem-rosto', 'desligada', 'nao-conferido'].includes(c.presenca)) return { presenca: c.presenca, em };
  return null;
}
