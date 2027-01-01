import { describe, it, expect } from 'vitest';
import { BAIXAR_MODO_JS } from '../src/ui/baixar-modo.js';
import { GALERIA_JS } from '../src/ui/galeria-js.js';
import { GALERIA_EXTRA_JS } from '../src/ui/galeria-js-extra.js';

// O MESMO texto que a página roda.
const m = new Function(BAIXAR_MODO_JS + '; return { precisaConfirmar, escolheModo, partesDeZip, lotesDeCompartilhar, CONFIRMA_ACIMA, PARTE_ZIP_BYTES, LOTE_COMPARTILHAR_FOTOS };')();
const peso = (f) => f.b;
const fotos = (n, b) => Array.from({ length: n }, (_, i) => ({ id: i, b }));

describe('baixar muitas fotos: confirmação e modo por aparelho', () => {
  it('só pergunta acima de 10 fotos', () => {
    expect(m.CONFIRMA_ACIMA).toBe(10);
    expect([1, 2, 10].map(m.precisaConfirmar)).toEqual([false, false, false]);
    expect([11, 40, 500].map(m.precisaConfirmar)).toEqual([true, true, true]);
  });

  it('escolhe o melhor jeito de cada aparelho', () => {
    const base = { ios: false, salvaNoFotos: false, computador: false, discoZip: false, compartilhaArquivos: false };
    expect(m.escolheModo({ ...base, computador: true, discoZip: true })).toBe('zip-disco');
    expect(m.escolheModo({ ...base, computador: true })).toBe('zip-partes');
    expect(m.escolheModo({ ...base, ios: true, salvaNoFotos: true })).toBe('fotos-lotes');
    expect(m.escolheModo({ ...base, ios: true })).toBe('fila');
    expect(m.escolheModo({ ...base, compartilhaArquivos: true })).toBe('compartilha-lotes');
    expect(m.escolheModo(base)).toBe('fila');
    // iPad "Mac" com toque: ios vence o computador.
    expect(m.escolheModo({ ...base, ios: true, salvaNoFotos: true, computador: true, discoZip: true })).toBe('fotos-lotes');
  });

  it('ZIP sem seletor de arquivo: partes de no máximo 300 MB', () => {
    expect(m.PARTE_ZIP_BYTES).toBe(300e6);
    const partes = m.partesDeZip(fotos(10, 100e6), 'zip-partes', peso);
    expect(partes.map((p) => p.length)).toEqual([3, 3, 3, 1]);
    expect(partes.every((p) => p.reduce((t, f) => t + f.b, 0) <= 300e6)).toBe(true);
    // Um arquivo maior que a parte vai sozinho, nunca é cortado.
    const g = m.partesDeZip([{ b: 50e6 }, { b: 400e6 }, { b: 10e6 }], 'zip-partes', peso);
    expect(g.map((p) => p.length)).toEqual([1, 1, 1]);
    // Tudo cabe: uma parte só, na ordem original.
    expect(m.partesDeZip(fotos(5, 1e6), 'zip-partes', peso)).toHaveLength(1);
  });

  it('ZIP no disco: parte de até 3 GB e 200 arquivos', () => {
    expect(m.partesDeZip(fotos(450, 1e6), 'zip-disco', peso).map((p) => p.length)).toEqual([200, 200, 50]);
    expect(m.partesDeZip(fotos(7, 1e9), 'zip-disco', peso).map((p) => p.length)).toEqual([3, 3, 1]);
  });

  it('compartilhar: lotes de 10 (e 80 MB), na ordem', () => {
    expect(m.LOTE_COMPARTILHAR_FOTOS).toBe(10);
    const l = m.lotesDeCompartilhar(fotos(65, 1e6), peso);
    expect(l.map((x) => x.length)).toEqual([10, 10, 10, 10, 10, 10, 5]);
    expect(l.flat().map((f) => f.id)).toEqual(Array.from({ length: 65 }, (_, i) => i));
    expect(m.lotesDeCompartilhar(fotos(5, 30e6), peso).map((x) => x.length)).toEqual([2, 2, 1]);
  });

  it('a página carrega o módulo, pergunta antes e não usa window.confirm', () => {
    expect((GALERIA_JS.texto + GALERIA_EXTRA_JS.texto)).toContain('function pedeConfirmacao');
    expect((GALERIA_JS.texto + GALERIA_EXTRA_JS.texto)).toContain('precisaConfirmar(lista.length) && !confirmada');
    expect(GALERIA_JS.texto).not.toMatch(/window\.confirm\(/);
  });
});
