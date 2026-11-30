// As setas de capítulo seguem a mesma ordem do contador "N de 25" (a faixa,
// por ano). Achado do Cowork, 30/11/2026: "Festa Junina" era o 25 de 25 e
// tinha próximo; "Shows no recreio" era o 2 e ficava na posição 24.
import { describe, it, expect } from 'vitest';
import { vizinhosNaFaixa } from '../src/index.js';

const ev = (/** @type {string} */ s) => ({ slug: s, nome: s.toUpperCase() });
const pastas = { anterior: ev('pasta-ant'), proximo: ev('pasta-prox') };

describe('vizinhosNaFaixa', () => {
  const faixa = [ev('shows'), ev('gala'), ev('festa-junina')];
  it('o primeiro da faixa não tem anterior; o último não tem próximo', () => {
    expect(vizinhosNaFaixa(faixa, 'shows', pastas.anterior, pastas.proximo)).toEqual({ anterior: null, proximo: ev('gala') });
    expect(vizinhosNaFaixa(faixa, 'festa-junina', pastas.anterior, pastas.proximo)).toEqual({ anterior: ev('gala'), proximo: null });
  });
  it('no meio, os vizinhos da faixa, não os das pastas', () => {
    expect(vizinhosNaFaixa(faixa, 'gala', pastas.anterior, pastas.proximo)).toEqual({ anterior: ev('shows'), proximo: ev('festa-junina') });
  });
  it('só leva slug e nome', () => {
    const r = vizinhosNaFaixa([{ slug: 'a', nome: 'A', ano: '2025' }, { slug: 'b', nome: 'B', ano: '2026' }], 'a', null, null);
    expect(r).toEqual({ anterior: null, proximo: { slug: 'b', nome: 'B' } });
  });
  it('sem faixa (um evento só) ou capítulo fora dela: a ordem das pastas', () => {
    expect(vizinhosNaFaixa([ev('a')], 'a', pastas.anterior, pastas.proximo)).toEqual(pastas);
    expect(vizinhosNaFaixa([ev('a'), ev('b')], 'oculto', pastas.anterior, pastas.proximo)).toEqual(pastas);
    expect(vizinhosNaFaixa([], 'a', null, null)).toEqual({ anterior: null, proximo: null });
  });
});
