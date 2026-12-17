// Script grande servido como ARQUIVO imutável (galeria #252, painel): o nome
// leva um hash do texto-fonte, então mudou o script, mudou a URL, e o cache
// pode ser `immutable` por um ano sem nunca servir versão velha. FNV-1a de 32
// bits basta: é só para trocar o nome, não é segurança (o arquivo sai da
// própria origem, e a CSP já aceita 'self').
//
// `texto` é sempre o fonte LEGÍVEL (os testes leem nomes internos dele).
// `servido` é o que vai pela rede: a versão minificada gerada por
// `npm run build:min` (scripts/build-min.mjs → src/content/min.js, chaveada
// pelo `path`), ou o próprio `texto` se o build ainda não rodou para esse
// fonte (seguro, só mais pesado — tests/script-min.test.js reprova o atraso).
import { MIN } from '../content/min.js';

/**
 * @param {string} nome prefixo do arquivo: `/<nome>.<hash>.js`
 * @param {string} texto
 */
export function scriptAsset(nome, texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  const hash = h.toString(16).padStart(8, '0') + (texto.length % 256).toString(16).padStart(2, '0');
  const path = `/${nome}.${hash}.js`;
  return { path, texto, servido: /** @type {Record<string, string>} */ (MIN)[path] ?? texto };
}
