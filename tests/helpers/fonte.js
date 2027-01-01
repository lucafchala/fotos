// O código do servidor como texto, para as guardas estruturais.
//
// Lê TODO `src/*.js`, e não só o index.js: desde a #255 as rotas estão sendo
// divididas em módulos, e uma guarda do tipo "isto não aparece no código"
// continuaria verde, sem olhar nada, depois de o trecho mudar de arquivo.
import { readFileSync, readdirSync } from 'node:fs';

const SRC = new URL('../../src/', import.meta.url);

/** @param {string[]} [menos] arquivos fora da varredura */
export function fonteDoServidor(menos = []) {
  return readdirSync(SRC)
    .filter(f => f.endsWith('.js') && !menos.includes(f))
    .map(f => readFileSync(new URL(f, SRC), 'utf8'))
    .join('\n');
}

/** O painel inteiro como texto: dashboard.js, a tela de login e os painel-*.js. */
export function fonteDoPainel() {
  return ['dashboard.js', 'login.js', ...readdirSync(new URL('ui/', SRC)).filter(f => /^painel-.*\.js$/.test(f))]
    .map(f => readFileSync(new URL(`ui/${f}`, SRC), 'utf8'))
    .join('\n');
}
