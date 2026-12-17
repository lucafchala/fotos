// Escritor de ZIP "store" (sem compressão) para a galeria (#248). Fica num
// módulo à parte para o teste carregar o MESMO texto que a página roda:
// ZIP_STORE_JS é código-fonte, injetado no script da galeria, que define
// `criaZipStore`. Sem dependência, sem ZIP64 (a galeria limita lote e peso
// abaixo disso) e sem "data descriptor": cada arquivo chega inteiro, então o
// CRC-32 e o tamanho vão no cabeçalho local, como Windows e macOS esperam.
// Nada aqui toca nos bytes: o que entra é exatamente o que sai.
export const ZIP_STORE_JS = String.raw`
function criaZipStore(escreve) {
  const enc = new TextEncoder();
  const tabela = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    tabela[n] = c >>> 0;
  }
  function crc32(u8) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) c = tabela[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  const d = new Date();
  const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dia = (Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const entradas = [];
  const usados = new Set();
  let pos = 0;
  function nomeLivre(nome) {
    let n = String(nome || 'arquivo').replace(/[\\/]+/g, '_');
    if (!usados.has(n.toLowerCase())) { usados.add(n.toLowerCase()); return n; }
    const m = n.match(/^(.*?)([.][^.]*)?$/);
    for (let i = 2; ; i++) {
      const c = m[1] + ' (' + i + ')' + (m[2] || '');
      if (!usados.has(c.toLowerCase())) { usados.add(c.toLowerCase()); return c; }
    }
  }
  async function emite(u8) { pos += u8.length; await escreve(u8); }
  return {
    // Devolve o nome que de fato entrou (repetido ganha " (2)").
    async adiciona(nome, bytes) {
      if (entradas.length >= 65534 || pos + bytes.length > 0xF0000000) throw new Error('ZIP grande demais');
      const nm = nomeLivre(nome);
      const nb = enc.encode(nm);
      const crc = crc32(bytes);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034B50, true);
      h.setUint16(4, 20, true);
      h.setUint16(6, 0x0800, true);
      h.setUint16(8, 0, true);
      h.setUint16(10, hora, true);
      h.setUint16(12, dia, true);
      h.setUint32(14, crc, true);
      h.setUint32(18, bytes.length, true);
      h.setUint32(22, bytes.length, true);
      h.setUint16(26, nb.length, true);
      h.setUint16(28, 0, true);
      entradas.push({ nb, crc, tam: bytes.length, off: pos });
      await emite(new Uint8Array(h.buffer));
      await emite(nb);
      await emite(bytes);
      return nm;
    },
    async fim() {
      const ini = pos;
      for (const e of entradas) {
        const c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014B50, true);
        c.setUint16(4, 20, true);
        c.setUint16(6, 20, true);
        c.setUint16(8, 0x0800, true);
        c.setUint16(10, 0, true);
        c.setUint16(12, hora, true);
        c.setUint16(14, dia, true);
        c.setUint32(16, e.crc, true);
        c.setUint32(20, e.tam, true);
        c.setUint32(24, e.tam, true);
        c.setUint16(28, e.nb.length, true);
        c.setUint32(42, e.off, true);
        await emite(new Uint8Array(c.buffer));
        await emite(e.nb);
      }
      const f = new DataView(new ArrayBuffer(22));
      f.setUint32(0, 0x06054B50, true);
      f.setUint16(8, entradas.length, true);
      f.setUint16(10, entradas.length, true);
      f.setUint32(12, pos - ini, true);
      f.setUint32(16, ini, true);
      await emite(new Uint8Array(f.buffer));
    },
  };
}
`;
