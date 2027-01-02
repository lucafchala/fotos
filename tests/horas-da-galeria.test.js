// A hora ao longo da galeria, que vai na página para a barra lateral (src/navegador/barra.js).
import { describe, it, expect } from 'vitest';
import { horasDaGaleria } from '../src/ui/galeria.js';

/** @param {...number[]} secoes a hora de cada foto (AAAAMMDDHHMMSS), por seção */
const galeria = (...secoes) => /** @type {any} */ ({ secoes: secoes.map(s => ({ nome: '', fotos: s.map((h, i) => (h ? [`F${i}`, 6000, 4000, 'a.jpg', 1, 0, h] : [`F${i}`, 6000, 4000, 'a.jpg', 1])) })) });

describe('horasDaGaleria', () => {
  it('um ponto a cada cinco minutos, com a posição da foto na galeria inteira', () => {
    expect(horasDaGaleria(galeria([20261004140000, 20261004140259, 20261004140500, 20261004141200], [20261004183000]))).toEqual({ dia: '20261004', p: [0, 840, 2, 845, 3, 850, 4, 1110] });
  });
  it('vários dias contam da meia-noite do primeiro, também na virada do ano', () => {
    expect(horasDaGaleria(galeria([20261231233000, 20270101001000, 20270102090000]))).toEqual({ dia: '20261231', p: [0, 1410, 1, 1450, 2, 3420] });
  });
  it('a seção seguinte pode voltar no tempo, e foto sem hora fica com a de antes', () => {
    expect(horasDaGaleria(galeria([20261004200000, 0, 20261004210000], [20261004150000]))).toEqual({ dia: '20261004', p: [0, 1200, 2, 1260, 3, 900] });
  });
  it('fotos que não dizem a hora, ou todas da mesma: sem barra', () => {
    expect(horasDaGaleria(galeria([0, 0, 0, 20261004200000]))).toBe(null);
    expect(horasDaGaleria(galeria([20261004200000, 20261004200100, 20261004200200]))).toBe(null);
  });
  it('pesa pouco: um dia inteiro de evento, 2,6 KB', () => {
    const dia = Array.from({ length: 2000 }, (_, i) => 20261004000000 + Math.floor(i * 0.7 / 60) * 10000 + Math.floor(i * 0.7 % 60) * 100);
    expect(JSON.stringify(horasDaGaleria(galeria(dia))).length).toBeLessThan(2600);
  });
});
