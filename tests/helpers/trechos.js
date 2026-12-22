// Trechos de HTML lidos por posição (indexOf), sem regex.
//
// O CodeQL marca como "polynomial regular expression" o formato
// `<tag atributos[^>]*>` seguido de captura preguiçosa (`[\s\S]*?`, `.*?`):
// o motor pode recuar por cada posição do atributo. Aqui não há o que recuar:
// acha-se a abertura pelo texto literal, anda-se até o primeiro `>` (como o
// tokenizador) e procura-se o fechamento a partir daí.
//
// Convenções:
//  - `abre` é o começo LITERAL da tag, sem o `>` (ex. `<div class="al-slides"`).
//    Se termina em letra, a tag não pode continuar com caractere de nome
//    (`<script` não casa `<scripts`).
//  - `fecha` é o nome de fechamento sem `>` (ex. `</div`). O trecho vai até o
//    primeiro `>` depois dele, inclusive.
//  - `ci` compara sem caixa (tags de HTML são case-insensitive).

/** @typedef {{ ci?: boolean }} Opcoes */

/**
 * @param {string} alvo
 * @param {string} lit
 * @param {number} de
 */
function achaLiteral(alvo, lit, de) {
  let i = alvo.indexOf(lit, de);
  while (i !== -1) {
    const depois = alvo.charAt(i + lit.length);
    if (!/\w$/.test(lit) || !/[\w-]/.test(depois)) return i;
    i = alvo.indexOf(lit, i + 1);
  }
  return -1;
}

/**
 * Localiza um trecho inteiro: abertura + conteúdo + fechamento.
 * @param {string} html
 * @param {string} abre
 * @param {string} fecha
 * @param {Opcoes} [opcoes]
 * @param {number} [de]
 */
function localiza(html, abre, fecha, opcoes = {}, de = 0) {
  const alvo = opcoes.ci ? html.toLowerCase() : html;
  const a = opcoes.ci ? abre.toLowerCase() : abre;
  const f = opcoes.ci ? fecha.toLowerCase() : fecha;
  const ini = achaLiteral(alvo, a, de);
  if (ini === -1) return null;
  const gt = alvo.indexOf('>', ini + a.length);
  if (gt === -1) return null;
  const j = achaLiteral(alvo, f, gt + 1);
  if (j === -1) return null;
  const k = alvo.indexOf('>', j + f.length);
  const fim = k === -1 ? html.length : k + 1;
  return { ini, gt, conteudoFim: j, fim };
}

/**
 * Conteúdo entre a abertura e o fechamento; null se não houver.
 * @param {string} html
 * @param {string} abre
 * @param {string} fecha
 * @param {Opcoes} [opcoes]
 * @returns {string|null}
 */
export function entreTags(html, abre, fecha, opcoes) {
  const t = localiza(html, abre, fecha, opcoes);
  return t ? html.slice(t.gt + 1, t.conteudoFim) : null;
}

/** Igual a entreTags, mas falha com mensagem clara se o trecho não existir. @returns {string} */
export function entreTagsOuErro(html, abre, fecha, opcoes) {
  const c = entreTags(html, abre, fecha, opcoes);
  if (c === null) throw new Error(`trecho ausente: ${abre}`);
  return c;
}

/**
 * Trecho inteiro, da abertura ao fim do fechamento; null se não houver.
 * @param {string} html
 * @param {string} abre
 * @param {string} fecha
 * @param {Opcoes} [opcoes]
 * @returns {string|null}
 */
export function trechoEntre(html, abre, fecha, opcoes) {
  const t = localiza(html, abre, fecha, opcoes);
  return t ? html.slice(t.ini, t.fim) : null;
}

/** Igual a trechoEntre, mas falha com mensagem clara se o trecho não existir. @returns {string} */
export function trechoEntreOuErro(html, abre, fecha, opcoes) {
  const c = trechoEntre(html, abre, fecha, opcoes);
  if (c === null) throw new Error(`trecho ausente: ${abre}`);
  return c;
}

/**
 * O que vem depois da abertura (sem o `>`), e a própria tag. Null se não achar.
 * @param {string} html
 * @param {string} abre
 * @param {Opcoes} [opcoes]
 * @returns {{ tag: string, resto: string } | null}
 */
export function aposAbertura(html, abre, opcoes = {}) {
  const alvo = opcoes.ci ? html.toLowerCase() : html;
  const a = opcoes.ci ? abre.toLowerCase() : abre;
  const ini = achaLiteral(alvo, a, 0);
  if (ini === -1) return null;
  const gt = alvo.indexOf('>', ini + a.length);
  if (gt === -1) return null;
  return { tag: html.slice(ini, gt), resto: html.slice(gt + 1) };
}

/**
 * Todos os blocos <nome ...>...</nome ...> da página, no formato de um
 * matchAll: [inteiro, atributos, conteúdo] com `.index`.
 * @param {string} html
 * @param {string} nome  `script` ou `style`
 * @returns {Array<string[] & { index: number }>}
 */
export function varreBlocos(html, nome) {
  /** @type {Array<string[] & { index: number }>} */
  const out = [];
  let de = 0;
  for (;;) {
    const t = localiza(html, `<${nome}`, `</${nome}`, { ci: true }, de);
    if (!t) break;
    const atributos = html.slice(t.ini + nome.length + 1, t.gt);
    const conteudo = html.slice(t.gt + 1, t.conteudoFim);
    out.push(Object.assign([html.slice(t.ini, t.fim), atributos, conteudo], { index: t.ini }));
    de = t.fim;
  }
  return out;
}

/**
 * Verdadeiro se as partes aparecem no texto, uma depois da outra (com o que
 * houver entre elas).
 * @param {string} texto
 * @param {...string} partes
 */
export function emOrdem(texto, ...partes) {
  let de = 0;
  for (const p of partes) {
    const i = texto.indexOf(p, de);
    if (i === -1) return false;
    de = i + p.length;
  }
  return true;
}
