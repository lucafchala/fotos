// O ZIP do "Baixar todas", no computador: as fotos num arquivo só, sem compressão e com os
// mesmos bytes. Quem escreve o formato é o client-zip (MIT), que passa de 4 GB. Só é baixado
// quando alguém pede um ZIP; a fila, os avisos e as partes são de galeria-js-extra.js.

import { makeZip } from 'client-zip';

/** Devolve o nome que a foto leva no ZIP: o repetido ganha " (2)", e barra não vira pasta. */
export function nomesLivres() {
  const usados = new Set();
  return (/** @type {string} */ nome) => {
    const limpo = String(nome || 'arquivo').replace(/[\\/]+/g, '_');
    const [, base, ext = ''] = /** @type {RegExpMatchArray} */ (limpo.match(/^(.*?)(\.[^.]*)?$/s));
    let livre = limpo;
    for (let i = 2; usados.has(livre.toLowerCase()); i++) livre = `${base} (${i})${ext}`;
    usados.add(livre.toLowerCase());
    return livre;
  };
}

/**
 * @param {AsyncIterable<File>} arquivos um por vez, conforme o ZIP anda; se lançar, o erro sai
 *   daqui igual e o arquivo do disco é desfeito
 * @param {WritableStream<Uint8Array> | null} disco onde gravar aos poucos; sem ele, sai o Blob
 * @returns {Promise<Blob | null>}
 */
export async function juntaEmZip(arquivos, disco) {
  const nome = nomesLivres();
  const zip = makeZip((async function* () { for await (const a of arquivos) yield { name: nome(a.name), input: a }; })());
  if (disco) { await zip.pipeTo(disco); return null; }
  return new Response(zip, { headers: { 'Content-Type': 'application/zip' } }).blob();
}

if (typeof window !== 'undefined') /** @type {any} */ (window).fotosZip = { juntaEmZip };
