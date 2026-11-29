// Ordem das subpastas do Drive escolhida pelo dono (`galeriaOrdem`).
import { describe, it, expect } from 'vitest';
import { comOrdemDoDono } from '../src/drive.js';
import { normalizeEventFields } from '../src/index.js';
import { DEFAULT_EVENT } from '../src/config.js';

const cap = (bruto, nome, slug) => ({ id: slug, rk: '', bruto, nome, slug });
const dados = {
  v: 1, pasta: 'p', em: '2026-01-01T00:00:00Z', truncada: false,
  caps: [cap('Imprensa', 'Imprensa', 'imprensa'), cap('02 - Convidados', 'Convidados', 'convidados'), cap('minhas_fotos', 'minhas fotos', 'minhas-fotos')],
};
const slugs = d => d.caps.map(c => c.slug);

describe('comOrdemDoDono', () => {
  it('as pastas citadas vêm primeiro, na ordem escrita; o resto segue como estava', () => {
    expect(slugs(comOrdemDoDono(dados, 'Minhas fotos\nImprensa'))).toEqual(['minhas-fotos', 'imprensa', 'convidados']);
  });
  it('casa sem maiúscula nem acento, pelo nome exibido ou pelo cru', () => {
    expect(slugs(comOrdemDoDono(dados, 'MINHAS_FOTOS'))).toEqual(['minhas-fotos', 'imprensa', 'convidados']);
    expect(slugs(comOrdemDoDono(dados, '02 - convidados'))[0]).toBe('convidados');
  });
  it('linha sem pasta é ignorada; sem ordem devolve o mesmo objeto; não muda o original', () => {
    expect(comOrdemDoDono(dados, '')).toBe(dados);
    expect(comOrdemDoDono(dados, 'não existe')).toBe(dados);
    comOrdemDoDono(dados, 'Minhas fotos');
    expect(slugs(dados)).toEqual(['imprensa', 'convidados', 'minhas-fotos']);
  });
  it('a pasta repetida na lista entra uma vez só', () => {
    expect(slugs(comOrdemDoDono(dados, 'Imprensa\nImprensa'))).toEqual(['imprensa', 'convidados', 'minhas-fotos']);
  });
});

describe('galeriaOrdem no projeto', () => {
  it('o painel manda o texto e ele é limpo; atualização sem o campo mantém', () => {
    expect(normalizeEventFields({ galeriaOrdem: ' A \r\n\n B\u0000 ' }, DEFAULT_EVENT, []).galeriaOrdem).toBe('A\nB');
    expect(normalizeEventFields({ title: 'x' }, { galeriaOrdem: 'A' }, []).galeriaOrdem).toBe('A');
  });
});
