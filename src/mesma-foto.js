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

const SQL_COPIAS = `
WITH todas AS MATERIALIZED (
  SELECT s.slug AS slug, s.chave AS pasta, json_extract(f.value, '$[0]') AS id, json_extract(f.value, '$[1]') AS w, json_extract(f.value, '$[2]') AS h,
         json_extract(f.value, '$[3]') AS nome, json_extract(f.value, '$[4]') AS bytes
  FROM galeria_snapshot s, json_each(s.dados, '$.secoes') c, json_each(c.value, '$.fotos') f
), eventos AS (
  SELECT json_extract(k.value, '$.id') AS pasta, json_extract(k.value, '$.nome') AS nome
  FROM galeria_snapshot s, json_each(s.dados, '$.caps') k
)
SELECT DISTINCT a.id AS foto, t.slug AS slug, t.id AS id, e.nome AS evento
FROM todas a JOIN todas t ON t.bytes = a.bytes AND t.nome = a.nome AND t.w = a.w AND t.h = a.h
LEFT JOIN eventos e ON e.pasta = t.pasta
WHERE a.id IN (SELECT value FROM json_each(?1)) AND a.bytes > 0 AND NOT (t.id = a.id AND t.slug = a.slug)`;

/**
 * As cópias de cada foto, em qualquer projeto (e no mesmo, quando repetida em
 * dois eventos). Foto sem cópia não aparece no mapa.
 * @param {{ CONSENT_DB?: D1Database }} env
 * @param {string[]} ids
 * @returns {Promise<Map<string, Copia[]> | null>} null: não deu para conferir (sem D1, ou fora do ar)
 */
export async function copiasDasFotos(env, ids) {
  /** @type {Map<string, Copia[]>} */
  const mapa = new Map();
  const validos = [...new Set(ids.filter(idDriveValido))];
  if (!validos.length) return mapa;
  if (!env.CONSENT_DB) return null;
  try {
    const { results } = await env.CONSENT_DB.prepare(SQL_COPIAS).bind(JSON.stringify(validos)).all();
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
    if (e && !normalizaOcultas(e.fotosOcultas).includes(c.id)) lugares.add(String(e.title || c.slug) + (c.evento ? ` · ${c.evento}` : ''));
  }
  return [...lugares];
}
