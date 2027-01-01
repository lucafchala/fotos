// A mesma foto em outro lugar do site (6.20.0, #496).
//
// Um evento pode estar publicado duas vezes: como projeto no fotos e como evento
// do álbum Entre Nós, cada um com a sua pasta no Drive. O arquivo é o mesmo, mas
// o Drive dá a cada cópia um identificador próprio, e ocultar vale por projeto e
// por identificador. Removida a pedido em um, a foto seguia no ar no outro.
//
// Cópia = o mesmo nome, a mesma medida e o mesmo tamanho em bytes. Só o nome não
// serve: a câmera repete "LFC00001.jpg" em fotos diferentes. Uma versão
// reexportada (outro tamanho) não é achada.
//
// A comparação sai das listas guardadas no D1 (`galeria_snapshot`, uma linha por
// pasta), numa passada só: ~40 ms com 16 mil fotos.

import { idDriveValido, normalizaOcultas } from './drive.js';
import { noteDegraded } from './degradacao.js';

/** @typedef {import('./tipos.js').Evento} Evento */
/** @typedef {{ slug: string, id: string, evento?: string, live?: string }} Copia de que projeto, o identificador dela lá, o evento do álbum em que está e, no Live Photo, o do vídeo */

/** @typedef {{ id: string, nome?: string, medidas?: number[] }} Procurada a foto; com o nome e [largura, altura, bytes], quando quem procura os guardou */

const SQL_LUGARES = `
WITH todas AS MATERIALIZED (
  SELECT s.slug AS slug, s.chave AS pasta, json_extract(f.value, '$[0]') AS id, json_extract(f.value, '$[1]') AS w, json_extract(f.value, '$[2]') AS h,
         json_extract(f.value, '$[3]') AS nome, json_extract(f.value, '$[4]') AS bytes, json_extract(f.value, '$[7][0]') AS live
  FROM galeria_snapshot s, json_each(s.dados, '$.secoes') c, json_each(c.value, '$.fotos') f
), eventos AS (
  SELECT json_extract(k.value, '$.id') AS pasta, json_extract(k.value, '$.nome') AS nome
  FROM galeria_snapshot s, json_each(s.dados, '$.caps') k
), pedidas AS (
  SELECT json_extract(value, '$[0]') AS id, json_extract(value, '$[1]') AS w, json_extract(value, '$[2]') AS h,
         json_extract(value, '$[3]') AS nome, json_extract(value, '$[4]') AS bytes
  FROM json_each(?1)
), medidas AS (
  SELECT id, w, h, nome, bytes FROM todas WHERE id IN (SELECT id FROM pedidas)
  UNION SELECT id, w, h, nome, bytes FROM pedidas
), lugares AS (
  SELECT id AS foto, slug, id, pasta, live FROM todas WHERE id IN (SELECT id FROM pedidas)
  UNION SELECT a.id, t.slug, t.id, t.pasta, t.live
  FROM medidas a JOIN todas t ON t.bytes = a.bytes AND t.nome = a.nome AND t.w = a.w AND t.h = a.h
  WHERE a.bytes > 0
)
SELECT DISTINCT l.foto AS foto, l.slug AS slug, l.id AS id, l.live AS live, e.nome AS evento
FROM lugares l LEFT JOIN eventos e ON e.pasta = l.pasta
ORDER BY l.id <> l.foto, l.slug, e.nome`;

/**
 * Em que pastas do Drive cada foto está, de qualquer projeto: ela mesma primeiro,
 * depois as cópias. A que não está em pasta nenhuma não aparece no mapa.
 *
 * Com `nome` e `medidas`, a cópia é achada mesmo que a foto procurada já tenha
 * saído da pasta dela (6.22.0, #501): quem apaga do Drive antes de decidir o
 * pedido deixava a cópia no ar.
 * @param {{ CONSENT_DB?: D1Database }} env
 * @param {Procurada[]} fotos
 * @returns {Promise<Map<string, Copia[]> | null>} null: não deu para conferir (sem D1, ou fora do ar)
 */
export async function lugaresDasFotos(env, fotos) {
  /** @type {Map<string, Copia[]>} */
  const mapa = new Map();
  const validas = fotos.filter(f => idDriveValido(f.id));
  if (!validas.length) return mapa;
  if (!env.CONSENT_DB) return null;
  try {
    const pedidas = validas.map(f => [f.id, ...(f.nome && f.medidas ? [f.medidas[0], f.medidas[1], f.nome, f.medidas[2]] : [])]);
    const { results } = await env.CONSENT_DB.prepare(SQL_LUGARES).bind(JSON.stringify(pedidas)).all();
    for (const r of /** @type {{ foto: string, slug: string, id: string, live: string | null, evento: string | null }[]} */ (/** @type {unknown} */ (results))) {
      if (!idDriveValido(r.id)) continue;
      const c = { slug: String(r.slug), id: r.id, evento: String(r.evento || ''), ...(r.live && idDriveValido(r.live) ? { live: r.live } : {}) };
      const lista = mapa.get(r.foto);
      if (lista) lista.push(c); else mapa.set(r.foto, [c]);
    }
    return mapa;
  } catch (e) {
    noteDegraded('cópias de uma foto: a busca nos outros projetos falhou', 'a remoção vale só no projeto do pedido', e);
    return null;
  }
}

/**
 * O código da foto num link colado: o `?foto=` da galeria (os 10 primeiros
 * caracteres do identificador, ou ele inteiro; o `#foto=` antigo também), o
 * endereço da imagem ou do download no site, e o do Drive.
 * @param {unknown} texto
 * @returns {string} vazio se não há nenhum
 */
export function codigoDoLink(texto) {
  const t = String(texto || '');
  const m = t.match(/[?&#]foto=([\w-]{10,80})/) || t.match(/\/(?:f|baixar|video|d)\/([\w-]{20,80})/) || t.match(/[?&]id=([\w-]{20,80})/);
  return m ? m[1] : '';
}

const SQL_DO_CODIGO = `
SELECT s.slug AS slug, json_extract(f.value, '$[0]') AS id, json_extract(f.value, '$[1]') AS w, json_extract(f.value, '$[2]') AS h,
       json_extract(f.value, '$[3]') AS nome, json_extract(f.value, '$[4]') AS bytes, k.nome AS capitulo, k.slug AS capSlug
FROM galeria_snapshot s, json_each(s.dados, '$.secoes') c, json_each(c.value, '$.fotos') f
LEFT JOIN (SELECT json_extract(x.value, '$.id') AS pasta, json_extract(x.value, '$.nome') AS nome, json_extract(x.value, '$.slug') AS slug
           FROM galeria_snapshot r, json_each(r.dados, '$.caps') x) k ON k.pasta = s.chave
WHERE instr(s.dados, ?1) > 0 AND substr(json_extract(f.value, '$[0]'), 1, length(?1)) = ?1
ORDER BY s.slug <> ?2 LIMIT 20`;

/** @typedef {{ slug: string, id: string, nome: string, medidas?: number[], capSlug: string, capitulo: string }} FotoDoLink */

/**
 * A foto de um link, em qualquer projeto que exista; se está em mais de um, a do
 * projeto `slug`. Código curto que serve a fotos diferentes não é adivinhado.
 * @param {{ CONSENT_DB?: D1Database }} env
 * @param {Evento[]} eventos
 * @param {unknown} link
 * @param {string} slug
 * @returns {Promise<FotoDoLink | null>} null: não é link de foto, a foto não está em galeria nenhuma, ou não deu para procurar
 */
export async function fotoDoLink(env, eventos, link, slug) {
  const codigo = codigoDoLink(link);
  if (!codigo || !env.CONSENT_DB) return null;
  try {
    const { results } = await env.CONSENT_DB.prepare(SQL_DO_CODIGO).bind(codigo, slug).all();
    const achadas = /** @type {Record<string, any>[]} */ (results).filter(r => idDriveValido(r.id) && eventos.some(e => e.slug === r.slug));
    const r = achadas[0];
    if (!r || achadas.some(x => x.id !== r.id)) return null;
    const medidas = medidasDaFoto(r.w, r.h, r.bytes);
    return { slug: String(r.slug), id: r.id, nome: String(r.nome || ''), ...(medidas ? { medidas } : {}), capSlug: String(r.capSlug || ''), capitulo: String(r.capitulo || '') };
  } catch (e) {
    noteDegraded('pedido de remoção: a foto do link não foi procurada', 'o pedido chegou ao painel só com o link', e);
    return null;
  }
}

/**
 * A foto dentro de um pedido de remoção. Com estes campos, o pedido vale o mesmo que o
 * feito com a foto aberta: miniatura, "Remover da galeria", as cópias, o Drive e o Google.
 * @param {FotoDoLink} foto
 * @param {boolean} ocultada
 */
export const fotoNoPedido = (foto, ocultada) => ({
  origem: 'galeria',
  fotoId: foto.id,
  fotoNome: foto.nome.slice(0, 200),
  ...(foto.medidas ? { fotoMedidas: foto.medidas } : {}),
  ...(foto.capSlug ? { capSlug: foto.capSlug, capitulo: foto.capitulo.slice(0, 80) } : {}),
  ocultada,
});

/**
 * [largura, altura, bytes] de uma foto da listagem, para guardar no pedido. Sem
 * tamanho conhecido não há como reconhecer uma cópia: undefined.
 * @param {unknown} w @param {unknown} h @param {unknown} bytes
 * @returns {number[] | undefined}
 */
export function medidasDaFoto(w, h, bytes) {
  const m = [w, h, bytes];
  return m.every(n => Number.isSafeInteger(n) && Number(n) >= 0) && Number(bytes) > 0 ? /** @type {number[]} */ (m) : undefined;
}

const SQL_DAS_MEDIDAS = `
SELECT DISTINCT json_extract(f.value, '$[0]') AS id, json_extract(f.value, '$[1]') AS w, json_extract(f.value, '$[2]') AS h,
       json_extract(f.value, '$[3]') AS nome, json_extract(f.value, '$[4]') AS bytes
FROM galeria_snapshot s, json_each(s.dados, '$.secoes') c, json_each(c.value, '$.fotos') f
WHERE json_extract(f.value, '$[0]') IN (SELECT value FROM json_each(?1))`;

/**
 * O nome e as medidas de cada foto que ainda está em alguma pasta.
 * @param {{ CONSENT_DB?: D1Database }} env
 * @param {string[]} ids
 * @returns {Promise<Map<string, { nome: string, medidas: number[] }>>}
 */
export async function medidasNoBanco(env, ids) {
  const mapa = new Map();
  if (!env.CONSENT_DB || !ids.length) return mapa;
  const { results } = await env.CONSENT_DB.prepare(SQL_DAS_MEDIDAS).bind(JSON.stringify(ids)).all();
  for (const r of /** @type {Record<string, any>[]} */ (results)) {
    const medidas = medidasDaFoto(r.w, r.h, r.bytes);
    if (medidas) mapa.set(r.id, { nome: String(r.nome || ''), medidas });
  }
  return mapa;
}

/** O nome do lugar por extenso: "Entre Nós · Festa Junina". @param {Evento} e @param {Copia} c */
export const nomeDoLugar = (e, c) => String(e.title || c.slug) + (c.evento ? ` · ${c.evento}` : '');

/**
 * Os arquivos que ainda estão em alguma pasta do Drive, com o nome de onde. Um
 * arquivo só (a mesma pasta em dois projetos) aparece uma vez, com os dois nomes. O
 * vídeo do Live Photo é outro arquivo: sozinho na pasta, ele viraria item da galeria.
 * @param {Evento[]} eventos
 * @param {Copia[]} lugares
 * @returns {{ id: string, onde: string }[]}
 */
export function arquivosNoDrive(eventos, lugares) {
  /** @type {Map<string, Set<string>>} */
  const porArquivo = new Map();
  for (const c of lugares) {
    const e = eventos.find(x => x.slug === c.slug);
    if (!e) continue;
    porArquivo.set(c.id, (porArquivo.get(c.id) || new Set()).add(nomeDoLugar(e, c)));
    if (c.live) porArquivo.set(c.live, (porArquivo.get(c.live) || new Set()).add(nomeDoLugar(e, c) + ' (vídeo do Live Photo)'));
  }
  return [...porArquivo].map(([id, onde]) => ({ id, onde: [...onde].join(' e ') }));
}

/**
 * As que ainda aparecem: o projeto existe e a foto não está oculta lá.
 * @param {Evento[]} eventos
 * @param {Copia[]} copias
 */
export const aindaVisiveis = (eventos, copias) => copias.filter(c => {
  const e = eventos.find(x => x.slug === c.slug);
  return !!e && !normalizaOcultas(e.fotosOcultas).includes(c.id);
});

/**
 * Onde elas ainda aparecem, por extenso ("Entre Nós · Festa Junina"), sem repetição.
 * @param {Evento[]} eventos
 * @param {Copia[]} copias
 * @returns {string[]}
 */
export function ondeAparecem(eventos, copias) {
  return [...new Set(aindaVisiveis(eventos, copias).map(c => nomeDoLugar(/** @type {Evento} */ (eventos.find(x => x.slug === c.slug)), c)))];
}
