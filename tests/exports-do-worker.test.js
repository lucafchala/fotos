import { describe, it, expect } from 'vitest';
import * as worker from '../src/index.js';

// O workerd lê cada export do módulo principal como um ponto de entrada: uma
// constante ali impede o `wrangler dev` de subir, e nem os testes nem o deploy
// acusam. Constante se importa do módulo dela.
describe('exports de src/index.js', () => {
  it('fora o default, só funções e classes', () => {
    const outros = Object.entries(worker).filter(([nome, v]) => nome !== 'default' && typeof v !== 'function').map(([nome]) => nome);
    expect(outros).toEqual([]);
  });
});
