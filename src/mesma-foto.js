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
import { noteDegraded } from './utils.js';

/** @typedef {import('./utils.js').Evento} Evento */
/** @typedef {{ slug: string, id: string, evento?: string }} Copia de que projeto, o identificador dela lá, e o evento do álbum em que está */

/** @typedef {{ id: string, nome?: string, medidas?: number[] }} Procurada a foto; com o nome e [largura, altura, bytes], quando quem procura os guardou */

const SQL_LUGARES = `
WITH todas AS MATERIALIZED (
  SELECT s.slug AS slug, s.chave AS pasta, json_extract(f.value, '$[0]') AS id, json_extract(f.value, '$[1]') AS w, json_extract(f.value, '$[2]') AS h,
         json_extract(f.value, '$[3]') AS nome, json_extract(f.value, '$[4]') AS bytes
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
  SELECT id AS foto, slug, id, pasta FROM todas WHERE id IN (SELECT id FROM pedidas)
  UNION SELECT a.id, t.slug, t.id, t.pasta
  FROM medidas a JOIN todas t ON t.bytes = a.bytes AND t.nome = a.nome AND t.w = a.w AND t.h = a.h
  WHERE a.bytes > 0
)
SELECT DISTINCT l.foto AS foto, l.slug AS slug, l.id AS id, e.nome AS evento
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
    for (const r of /** @type {{ foto: string, slug: string, id: string, evento: string | null }[]} */ (/** @type {unknown} */ (results))) {
      if (!idDriveValido(r.id)) continue;
      const c = { slug: String(r.slug), id: r.id, evento: String(r.evento || '') };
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
 * [largura, altura, bytes] de uma foto da listagem, para guardar no pedido. Sem
 * tamanho conhecido não há como reconhecer uma cópia: undefined.
 * @param {unknown} w @param {unknown} h @param {unknown} bytes
 * @returns {number[] | undefined}
 */
export function medidasDaFoto(w, h, bytes) {
  const m = [w, h, bytes];
  return m.every(n => Number.isSafeInteger(n) && Number(n) >= 0) && Number(bytes) > 0 ? /** @type {number[]} */ (m) : undefined;
}

/** O nome do lugar por extenso: "Entre Nós · Festa Junina". @param {Evento} e @param {Copia} c */
const nomeDoLugar = (e, c) => String(e.title || c.slug) + (c.evento ? ` · ${c.evento}` : '');

/**
 * Os arquivos que ainda estão em alguma pasta do Drive, com o nome de onde. Um
 * arquivo só (a mesma pasta em dois projetos) aparece uma vez, com os dois nomes.
 * @param {Evento[]} eventos
 * @param {Copia[]} lugares
 * @returns {{ id: string, onde: string }[]}
 */
export function arquivosNoDrive(eventos, lugares) {
  /** @type {Map<string, Set<string>>} */
  const porArquivo = new Map();
  for (const c of lugares) {
    const e = eventos.find(x => x.slug === c.slug);
    if (e) porArquivo.set(c.id, (porArquivo.get(c.id) || new Set()).add(nomeDoLugar(e, c)));
  }
  return [...porArquivo].map(([id, onde]) => ({ id, onde: [...onde].join(' e ') }));
}

/**
 * Onde as cópias ainda aparecem, por extenso ("Entre Nós · Festa Junina"): o
 * projeto existe e a foto não está oculta lá. Sem repetição.
 * @param {Evento[]} eventos
 * @param {Copia[]} copias
 * @returns {string[]}
 */
export function ondeAparecem(eventos, copias) {
  /** @type {Set<string>} */
  const lugares = new Set();
  for (const c of copias) {
    const e = eventos.find(x => x.slug === c.slug);
    if (e && !normalizaOcultas(e.fotosOcultas).includes(c.id)) lugares.add(nomeDoLugar(e, c));
  }
  return [...lugares];
}
