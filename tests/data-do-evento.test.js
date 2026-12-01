// O ano de cada evento escolhido pelo dono (v3.9.0, comDatasDoDono). O que
// estes testes prendem:
//  1. a data do dono passa por cima da data das fotos: ordem da linha do tempo,
//     ano da grade e o rótulo do cartão ("2024" ou "mar 2024");
//  2. só o ano: o mês das fotos fica, para ordenar os eventos do mesmo ano;
//  3. data inválida, evento sem resumo ou sem escolha: nada muda;
//  4. a faixa do dono na página do evento tem o seletor "Ano do evento".
import { describe, it, expect } from 'vitest';
import { comDatasDoDono, ordemDaLinha, mesDoEvento, anoNoNome } from '../src/ui/album.js';
import { galeriaHTML } from '../src/ui/galeria.js';
import { normalizaDatasEventos } from '../src/index.js';

const caps = [{ id: 'A', slug: 'gala', nome: 'Gala' }, { id: 'B', slug: 'piauifut', nome: 'PiauiFut' }, { id: 'C', slug: 'novo', nome: 'Novo' }];
const resumo = {
  A: { n: 10, capas: [], p: /** @type {[number, number]} */ ([202611, 202611]), pm: 202611 },
  B: { n: 5, capas: [], p: /** @type {[number, number]} */ ([202403, 202404]), pm: 202403 },
};

describe('comDatasDoDono', () => {
  it('a data do dono vale na ordem, no ano e no rótulo', () => {
    const r = comDatasDoDono(resumo, caps, { gala: '2023' });
    expect(mesDoEvento(r.A)).toBe(202311);
    expect(r.A.rotulo).toBe('2023');
    expect(ordemDaLinha(caps, r).map(c => c.slug)).toEqual(['gala', 'piauifut', 'novo']);
    expect(ordemDaLinha(caps, resumo).map(c => c.slug)).toEqual(['piauifut', 'gala', 'novo']);
    const m = comDatasDoDono(resumo, caps, { piauifut: '2025-02' });
    expect(mesDoEvento(m.B)).toBe(202502);
    expect(m.B.rotulo).toBe('fev 2025');
    // O resumo original não muda.
    expect(resumo.A.pm).toBe(202611);
  });

  it('inválido, sem resumo ou sem escolha: nada muda', () => {
    expect(comDatasDoDono(resumo, caps, null)).toBe(resumo);
    const r = comDatasDoDono(resumo, caps, { gala: '24', piauifut: '2024-13', novo: '2024' });
    expect(r.A).toBe(resumo.A);
    expect(r.B).toBe(resumo.B);
    expect(r.C).toBeUndefined();
  });

  it('normalizaDatasEventos guarda só slug válido com data válida', () => {
    expect(normalizaDatasEventos({ gala: '2024', 'X!': '2024', piauifut: '2024-1', novo: '2024-01' })).toEqual({ gala: '2024', novo: '2024-01' });
    expect(normalizaDatasEventos('lixo')).toEqual({});
  });
});

describe('o seletor na faixa do dono', () => {
  const listagem = { secoes: [{ nome: '', fotos: [['FOTO_0000000001', 'a.jpg', 3000, 2000]] }], total: 1, atualizadoEm: Date.now() };
  const base = { event: /** @type {any} */ ({ slug: 'formatura', title: 'Formatura', accessType: 'public' }), listagem: /** @type {any} */ (listagem), erro: null, nonce: 'N', capitulo: { slug: 'gala', nome: 'Gala', anterior: null, proximo: null } };
  it('o dono vê "Ano do evento" com o automático e o escolhido marcado', () => {
    const h = galeriaHTML({ ...base, dono: true, dataDoEvento: { atual: '2024', auto: '2026' } });
    expect(h).toContain('id="g-ano"');
    expect(h).toContain('<option value="">Automático (2026)</option>');
    expect(h).toContain('<option value="2024" selected>2024</option>');
    expect(h).toMatch(/<script nonce="N">\(function \(\) \{\s*var s = document.getElementById\('g-ano'\)/);
  });
  it('visitante não vê', () => {
    expect(galeriaHTML({ ...base, dono: false })).not.toContain('id="g-ano"');
  });
});

describe('o ano no nome da pasta (01/12/2026)', () => {
  const capsAno = [
    { id: 'T', slug: 'tribo-2025', nome: 'Dia da Tribo 2025' },
    { id: 'F', slug: 'fest', nome: 'PiauíFest2025' },
    { id: 'J', slug: 'junina', nome: 'Festa Junina 2026' },
    { id: 'S', slug: 'sem', nome: 'Sem foto datada 2024' },
    { id: 'D', slug: 'dois', nome: 'Viagem 2024-2025' },
  ];
  const r0 = {
    T: { n: 9, capas: [], p: /** @type {[number, number]} */ ([202611, 202611]), pm: 202611 },
    F: { n: 9, capas: [], p: /** @type {[number, number]} */ ([202610, 202610]), pm: 202610 },
    J: { n: 9, capas: [], p: /** @type {[number, number]} */ ([202606, 202606]), pm: 202606 },
    S: { n: 3, capas: [] },
    D: { n: 3, capas: [], pm: 202611 },
  };
  it('fotos de outro ano ou sem data: vale o ano do nome, com o mês das fotos', () => {
    const r = comDatasDoDono(r0, capsAno, undefined);
    expect(mesDoEvento(r.T)).toBe(202511);
    expect(r.T.rotulo).toBe('2025');
    expect(mesDoEvento(r.F)).toBe(202510);
    expect(mesDoEvento(r.S)).toBe(202401);
    expect(r.J).toBe(r0.J);
    expect(r.D).toBe(r0.D);
    expect(r0.T.pm).toBe(202611);
  });
  it('a escolha do dono passa por cima do nome', () => {
    expect(mesDoEvento(comDatasDoDono(r0, capsAno, { 'tribo-2025': '2023-04' }).T)).toBe(202304);
  });
  it('anoNoNome', () => {
    expect(anoNoNome('Carnaval terceiro 2025')).toBe(2025);
    expect(anoNoNome('Fantasia do terceiro 2025 + Colônia')).toBe(2025);
    expect(anoNoNome('Banda do Clovis show recreio 28-08-26')).toBe(0);
    expect(anoNoNome('Turma de 12345')).toBe(0);
    expect(anoNoNome(undefined)).toBe(0);
  });
});
