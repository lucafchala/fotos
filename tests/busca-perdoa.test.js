// A busca que perdoa erro (src/navegador/busca.js): home, ajuda e lista do painel. No navegador
// de verdade, ela está em scripts/verifica-celular.mjs e verifica-painel.mjs.

import { describe, it, expect } from 'vitest';
import { criaBusca } from '../src/navegador/busca.js';
import { ajudaHTML } from '../src/ui/ajuda.js';

const TITULOS = ['Formatura Direito 2026', 'Casamento Marina & Otávio', 'Festa Junina da Vila', 'Aniversário de 15 anos da Bia', 'Copa de Futsal', 'Show de Talentos', 'Formatura Engenharia 2025', 'Ensaio no Parque', 'Feira de Ciências', 'Entre Amigos'];
const busca = criaBusca(TITULOS);
/** @param {string} q */
const acha = q => TITULOS.filter((_, i) => busca(q).achou[i]);

describe('a busca que perdoa erro', () => {
  it('o que existe é achado igual, sem acento e em qualquer ordem', () => {
    expect(acha('aniversario')).toEqual([TITULOS[3]]);
    expect(acha('otavio casamento')).toEqual([TITULOS[1]]);
    expect(acha('FORMATURA 2025')).toEqual([TITULOS[6]]);
    expect(busca('formatura').parecido).toBe(false);
    expect(acha('')).toEqual(TITULOS);
    expect(acha('...')).toEqual(TITULOS);
  });

  it.each([
    ['letra a menos', 'formtura', [0, 6]], ['letras trocadas', 'fromatura', [0, 6]], ['letra a mais', 'casammento', [1]], ['outra letra', 'talemtos', [5]],
    ['ainda escrevendo', 'casametn', [1]], ['palavra curta', 'fiera', [8]], ['duas palavras, uma errada', 'festa junnina', [2]],
  ])('%s: "%s"', (_, q, certos) => {
    expect(acha(q)).toEqual(certos.map(i => TITULOS[i]));
    expect(busca(q).parecido).toBe(true);
  });

  it('o que não tem nada a ver não acha nada', () => {
    for (const q of ['xadrez', 'hospital', 'neve', 'zoológico', 'karaokê', 'abc', 'foguete']) expect(acha(q), q).toEqual([]);
  });

  it('palavra que ninguém tem não atrapalha as outras', () => {
    expect(acha('fotos do casamento da marina')).toEqual([TITULOS[1]]);
    expect(busca('fotos do casamento da marina').parecido).toBe(true);
  });

  it('na ajuda, uma pergunta inteira acha a resposta; uma que serve para tudo, nenhuma', () => {
    const html = String(ajudaHTML({ event: { slug: 'a', title: 'Álbum', pixChave: 'x' }, tema: '', base: '/galeria/a', nonce: 'n', contas: true }));
    const itens = [...html.matchAll(/<details data-q="([^"]*)"[^>]*><summary>([^<]*)</g)].map(m => ({ q: m[1], p: m[2] }));
    const b = criaBusca(itens.map(i => i.q));
    const perguntas = (/** @type {string} */ q) => itens.filter((_, i) => b(q).achou[i]).map(i => i.p);
    expect(perguntas('como baixo todas as fotos?')).toContain('Como baixo uma foto?');
    expect(perguntas('quanto custa')).toContain('O álbum custa alguma coisa?');
    expect(perguntas('mandar foto').length).toBeGreaterThan(1);
    expect(perguntas('foto sumiu')).toEqual([]);
  });
});
