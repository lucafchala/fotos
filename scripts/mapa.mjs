// O mapa do repositório: cada arquivo e a primeira frase do cabeçalho dele. Substitui
// a árvore mantida à mão em docs/REFERENCIA.md, que envelhecia.
//
//   npm run mapa                 src/, scripts/ e workflows
//   npm run mapa -- remoção      só o que cita o termo no nome ou no cabeçalho
//
// Arquivo novo entra sozinho: basta abrir com um comentário que diga o que ele é.

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PASTAS = ['src', 'src/ui', 'src/content', 'scripts', 'migrations', '.github/workflows', 'tests/helpers'];
const raiz = fileURLToPath(new URL('..', import.meta.url));

/** O primeiro parágrafo de comentário do arquivo, sem as marcas. @param {string} texto */
export function cabecalho(texto) {
  /** @type {string[]} */
  const linhas = [];
  for (const bruta of texto.slice(0, 4000).split('\n')) {
    if (!linhas.length && /^(#!|import |export |@|name:|set |\/\* global |\s*$)/.test(bruta)) continue;
    const m = bruta.match(/^\s*(?:\/\/|\/\*\*?|\*|#|--|""")\s?(.*?)(?:\*\/)?\s*$/);
    if (!m) { if (linhas.length) break; continue; }
    const t = m[1].trim();
    if (/^[-=─]*$/.test(t)) { if (linhas.length) break; continue; }
    linhas.push(t);
  }
  const paragrafo = linhas.join(' ');
  return (paragrafo.match(/^.{20,}?\.(?= [A-ZÀ-Ú`"(]|$)/)?.[0] || paragrafo).replace(/\.$/, '').slice(0, 140);
}

/** @param {string} [termo] @returns {{ arquivo: string, oQue: string, linhas: number }[]} */
export function mapa(termo = '') {
  const sem = (/** @type {string} */ t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return PASTAS.flatMap(p => readdirSync(raiz + p, { withFileTypes: true }).filter(e => e.isFile()).map(e => {
    const texto = readFileSync(`${raiz}${p}/${e.name}`, 'utf8');
    return { arquivo: `${p}/${e.name}`, oQue: cabecalho(texto), linhas: texto.split('\n').length, tudo: texto.slice(0, 4000) };
  })).filter(a => !termo || sem(a.arquivo + a.tudo).includes(sem(termo))).map(({ arquivo, oQue, linhas }) => ({ arquivo, oQue, linhas }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const a of mapa(process.argv.slice(2).join(' '))) console.log(`${a.arquivo} (${a.linhas}) ${a.oQue}`);
}
