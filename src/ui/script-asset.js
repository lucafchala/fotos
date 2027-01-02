// Script grande servido como ARQUIVO imutável (galeria #252, painel): o nome leva um hash do
// texto, então mudou o script, mudou o endereço, e o cache pode ser de um ano sem nunca
// servir versão velha. FNV-1a de 32 bits basta: é só para trocar o nome, não é segurança.
//
// Isto roda no BUILD e nos testes, nunca no Worker. `npm run build:min` (também no `[build]`
// do wrangler.toml) grava em src/content/min.js o endereço e o texto minificado, e é só isso
// que se publica (`SCRIPTS`). O fonte legível dentro do pacote custava 466 KB, e o hash dele,
// 8 ms a cada cópia nova do Worker. tests/script-min.test.js reprova se o gerado atrasar ou
// se um fonte voltar para o pacote.

/**
 * @param {string} nome prefixo do arquivo: `/<nome>.<hash>.js`
 * @param {string} texto o fonte legível
 */
export function scriptAsset(nome, texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  const hash = h.toString(16).padStart(8, '0') + (texto.length % 256).toString(16).padStart(2, '0');
  return { nome, path: `/${nome}.${hash}.js`, texto };
}
