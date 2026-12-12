// A confirmação do rosto do pedido de acesso (6.3.0, src/acesso-prova.js): o
// desafio que o servidor sorteia e o que volta do D1. A conferência pela AWS
// (só quando quem aprova pede) está em tests/acesso-rosto.test.js.
import { describe, it, expect } from 'vitest';
import { DESAFIOS, sorteiaDesafio, desafioValido, leConferencia, podeConferirDeNovo } from '../src/acesso-prova.js';

describe('o desafio da câmera', () => {
  it('sorteia dois desafios diferentes, em ordem, e os seis pares saem', () => {
    const vistos = new Set();
    for (let i = 0; i < 400; i++) {
      const d = sorteiaDesafio();
      expect(desafioValido(d)).toBe(true);
      vistos.add(d);
    }
    expect(vistos.size).toBe(DESAFIOS.length * (DESAFIOS.length - 1));
  });

  it('recusa desafio repetido, desconhecido, com sobra ou de outro tipo', () => {
    for (const d of ['virar-virar', 'piscar-sorrir', 'virar-sorrir-boca', 'virar', '', 'virar-', 7, null, 'x'.repeat(30)]) expect(desafioValido(d)).toBe(false);
    expect(desafioValido('boca-virar')).toBe(true);
  });
});

describe('a conferência gravada no pedido', () => {
  it('volta só com os campos conhecidos', () => {
    expect(leConferencia(JSON.stringify({ fotos: 3, talvez: 1, em: '2026-12-12T09:00:00.000Z', extra: 'x' }))).toEqual({ fotos: 3, talvez: 1, em: '2026-12-12T09:00:00.000Z' });
    expect(leConferencia(JSON.stringify({ presenca: 'saiu', em: 'x' }))).toEqual({ presenca: 'saiu', em: 'x' });
    for (const t of ['', '{', 'null', JSON.stringify({ fotos: 1 }), JSON.stringify({ presenca: 'outra', em: 'x' }), JSON.stringify({ fotos: -1, talvez: 0, em: 'x' }), 5]) expect(leConferencia(t)).toBeNull();
  });

  it('procurar de novo só quando não houve resposta firme, ou deu zero', () => {
    expect(podeConferirDeNovo(null)).toBe(true);
    expect(podeConferirDeNovo({ fotos: 0, talvez: 2, em: '' })).toBe(true);
    expect(podeConferirDeNovo({ fotos: 1, talvez: 0, em: '' })).toBe(false);
    expect(podeConferirDeNovo({ presenca: 'sem-indice', em: '' })).toBe(true);
    expect(podeConferirDeNovo({ presenca: 'nao-conferido', em: '' })).toBe(true);
    expect(podeConferirDeNovo({ presenca: 'saiu', em: '' })).toBe(false);
    expect(podeConferirDeNovo({ presenca: 'sem-rosto', em: '' })).toBe(false);
  });
});
