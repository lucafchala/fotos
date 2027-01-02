// Um bucket R2 de mentira, só com o que o site usa: get, head, put, delete (uma
// chave ou uma lista) e list por prefixo. Guarda os objetos num Map, para o
// teste conferir o que ficou e o que foi apagado.

/**
 * @param {Record<string, string>} [inicial] chave → conteúdo
 */
export function r2Falso(inicial = {}) {
  /** `corpo`: texto, ou os bytes quando foi gravado em bytes. @type {Map<string, { corpo: any, tipo: string, uploaded?: Date }>} */
  const objetos = new Map(Object.entries(inicial).map(([k, v]) => [k, { corpo: v, tipo: 'image/webp' }]));
  /** @type {string[]} */
  const gravadas = [];
  /** @type {string[]} */
  const apagadas = [];
  /** @type {Map<string, Map<number, string>>} */
  const multipartes = new Map();
  return {
    objetos,
    gravadas,
    apagadas,
    // Com { range: { offset, length } }, só o trecho (como o R2 de verdade).
    async get(/** @type {string} */ k, /** @type {any} */ opcoes = {}) {
      const o = objetos.get(k);
      if (!o) return null;
      const r = opcoes.range;
      const corpo = r ? o.corpo.slice(r.offset, r.length === undefined ? undefined : r.offset + r.length) : o.corpo;
      return { body: new Response(corpo).body, text: () => new Response(corpo).text(), arrayBuffer: () => new Response(corpo).arrayBuffer(), size: o.corpo.length, httpMetadata: { contentType: o.tipo } };
    },
    async head(/** @type {string} */ k) {
      const o = objetos.get(k);
      return o ? { size: o.corpo.length, httpMetadata: { contentType: o.tipo } } : null;
    },
    async put(/** @type {string} */ k, /** @type {any} */ corpo, /** @type {any} */ opcoes = {}) {
      const conteudo = typeof corpo === 'string' ? corpo : corpo instanceof Uint8Array || corpo instanceof ArrayBuffer ? new Uint8Array(corpo).slice() : await new Response(corpo).text();
      objetos.set(k, { corpo: conteudo, tipo: (opcoes.httpMetadata && opcoes.httpMetadata.contentType) || '', uploaded: new Date() });
      gravadas.push(k);
      return {};
    },
    async delete(/** @type {string | string[]} */ k) {
      for (const chave of Array.isArray(k) ? k : [k]) { objetos.delete(chave); apagadas.push(chave); }
    },
    // Envio em partes (src/video-leve.js): as partes ficam até o `complete`.
    async createMultipartUpload(/** @type {string} */ k, /** @type {any} */ opcoes = {}) {
      return { uploadId: `u-${k}`, key: k, tipo: (opcoes.httpMetadata && opcoes.httpMetadata.contentType) || '' };
    },
    resumeMultipartUpload(/** @type {string} */ k, /** @type {string} */ u) {
      /** @type {Map<number, string>} */
      const partes = multipartes.get(u) || new Map();
      multipartes.set(u, partes);
      return {
        async uploadPart(/** @type {number} */ n, /** @type {any} */ corpo) {
          partes.set(n, typeof corpo === 'string' ? corpo : await new Response(corpo).text());
          return { partNumber: n, etag: `e${n}` };
        },
        async complete(/** @type {{ partNumber: number, etag: string }[]} */ lista) {
          const corpo = lista.map(p => partes.get(p.partNumber) || '').join('');
          objetos.set(k, { corpo, tipo: 'video/mp4' });
          gravadas.push(k);
          multipartes.delete(u);
          return { size: corpo.length };
        },
        async abort() { multipartes.delete(u); },
      };
    },
    // Como o R2: páginas de `limit` (1000), com `cursor`, e o tamanho de cada um.
    async list(/** @type {{ prefix?: string, limit?: number, cursor?: string }} */ o = {}) {
      const prefixo = o.prefix || '';
      const todas = [...objetos.keys()].filter(k => k.startsWith(prefixo));
      const ini = Number(o.cursor) || 0;
      const fim = ini + (o.limit || 1000);
      return {
        objects: todas.slice(ini, fim).map(key => ({ key, size: objetos.get(key)?.corpo.length || 0, uploaded: objetos.get(key)?.uploaded })),
        truncated: fim < todas.length,
        ...(fim < todas.length ? { cursor: String(fim) } : {}),
      };
    },
  };
}
