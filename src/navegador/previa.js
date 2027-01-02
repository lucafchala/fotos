// A prévia borrada no navegador: o ThumbHash vira o fundo da miniatura enquanto ela não chega.
// Os primeiros vêm na página; o resto é buscado depois da primeira tela (src/previa-borrada.js).

import { borraoEmCss, bytesDoHash, somaDosIds } from '../borrao.js';

/** @type {any} */ (window).fotosPrevia = {
  /** @param {string | Uint8Array} hash da página (base64) ou da busca (bytes) */
  css: hash => borraoEmCss(typeof hash === 'string' ? bytesDoHash(hash) : hash),
  /**
   * Os da lista inteira, na ordem. Vazio se a lista do servidor já é outra.
   * @param {string[]} ids @returns {Promise<Uint8Array[]>}
   */
  async busca(ids) {
    const soma = somaDosIds(ids);
    const r = await fetch(`${location.pathname}?previas=${soma.toString(36)}`, /** @type {any} */ ({ credentials: 'same-origin', priority: 'low' }));
    // Sem acesso (a validade venceu, a senha mudou), a resposta é uma página.
    if (!r.ok || !/octet-stream/.test(r.headers.get('Content-Type') || '')) return [];
    const b = new Uint8Array(await r.arrayBuffer()), hashes = [];
    if (b.length < 4 || new DataView(b.buffer).getUint32(0) !== soma) return [];
    for (let i = 4; i < b.length; i += b[i] + 1) hashes.push(b.subarray(i + 1, i + 1 + b[i]));
    return hashes;
  },
};
