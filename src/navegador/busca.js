// A busca que perdoa erro: na home, na ajuda e no painel. Primeiro vale o que a pessoa
// escreveu (sem acento, em qualquer ordem). A palavra que ninguém tem é trocada pelas mais
// parecidas entre as que existem na página: "fromatura" acha "Formatura". Quem mede a
// parecença é o Fuse.js (Apache-2.0). Vem à parte, quando alguém toca no campo de busca.

import Fuse from 'fuse.js/basic';

/** Sem acento e em minúsculas. @param {unknown} s */
const limpa = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * @param {string[]} textos o que cada item tem para ser achado
 * @returns {(q: string) => { achou: boolean[], parecido: boolean }} na ordem dos textos;
 *   `parecido`: nada era igual, e valeu o parecido
 */
export function criaBusca(textos) {
  const limpos = textos.map(limpa);
  const palavras = [...new Set(limpos.flatMap(t => t.split(/[^\p{L}\p{N}]+/u)))].filter(p => p.length > 3);
  const fuse = new Fuse(palavras, { includeScore: true, threshold: .3, distance: 20 });
  /** @param {string} termo */
  const proximas = termo => {
    if (termo.length < 4) return [];
    // Duas letras fora de ordem, o erro mais comum no celular: o Fuse conta como dois erros.
    for (let i = 1; i < termo.length; i++) {
      const certa = termo.slice(0, i - 1) + termo[i] + termo[i - 1] + termo.slice(i + 1);
      if (palavras.some(p => p.startsWith(certa))) return [certa];
    }
    // Só palavra de tamanho parecido, ou que comece igual (quem ainda está escrevendo).
    const folga = termo.length < 6 ? 1 : 2;
    const r = fuse.search(termo).filter(x => Math.abs(x.item.length - termo.length) <= folga || (x.item.length > termo.length && x.item.startsWith(termo.slice(0, 2))));
    return r.filter(x => /** @type {number} */ (x.score) <= /** @type {number} */ (r[0].score) + .05).slice(0, 4).map(x => x.item);
  };
  return q => {
    let parecido = false;
    const todos = limpa(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    // "de", "do" e "o" só contam quando são tudo o que há.
    const longos = todos.filter(p => p.length > 2 || /\d/.test(p));
    const termos = (longos.length ? longos : todos).map(termo => {
      if (limpos.some(t => t.includes(termo))) return [termo];
      parecido = true;
      return proximas(termo);
    });
    // A palavra rara vale mais: em "privacidade do rosto", a primeira é que diz o assunto.
    const quem = termos.map(opcoes => limpos.map(t => opcoes.some(p => t.includes(p))));
    const peso = quem.map(q => Math.log(1 + limpos.length / Math.max(1, q.filter(Boolean).length)));
    const todas = limpos.map((_, i) => quem.every(q => q[i]));
    if (todas.includes(true)) return { achou: todas, parecido };
    // Ninguém tem todas: valem os que têm as mais importantes. Se é metade da lista, a
    // pergunta não diz nada, e é melhor responder que não achou.
    const nota = limpos.map((_, i) => quem.reduce((s, q, k) => s + (q[i] ? peso[k] : 0), 0)), melhor = Math.max(0, ...nota);
    const achou = nota.map(n => n > 0 && n >= melhor * .8);
    return achou.filter(Boolean).length * 2 > limpos.length ? { achou: achou.fill(false), parecido: false } : { achou, parecido: achou.includes(true) };
  };
}

if (typeof window !== 'undefined') /** @type {any} */ (window).fotosBusca = criaBusca;
