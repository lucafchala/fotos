// A seção Contas do painel: as contas da lista e do aviso de repetido, que
// moram no script da página. Erram caladas: um dia somado errado faria o dono
// conferir com o extrato e não achar a doação que falta.
import { describe, it, expect } from 'vitest';
import { PAINEL_JS } from '../src/ui/painel-js.js';
import { dashboardHTML } from '../src/ui/dashboard.js';
import { centavosDe, TIPOS } from '../src/contas.js';

/** As funções tiradas do script, como em tests/metricas-painel.test.js. */
const NOMES = ['ctCentavos', 'ctIguais', 'ctPorDia', 'ctSoma', 'ctSemana'];
const G = new Function(NOMES.map(n => {
  const m = PAINEL_JS.texto.match(new RegExp(`\\n    function ${n}\\([^)]*\\) \\{(?:[^\\n]*\\}\\n|[\\s\\S]*?\\n    \\})`));
  if (!m) throw new Error(`${n} não encontrada no script do painel`);
  return m[0];
}).join('\n') + `; return { ${NOMES.join(', ')} };`)();

const l = (/** @type {string} */ id, /** @type {string} */ tipo, /** @type {string} */ data, /** @type {number} */ centavos) => ({ id, tipo, data, centavos });
const LIVRO = [
  l('a', 'doacao', '2026-12-19', 2000), l('b', 'doacao', '2026-12-20', 5000), l('c', 'doacao', '2026-12-19', 2000),
  l('d', 'gasto', '2026-12-19', 3724), l('e', 'fixo', '2027-01-19', 3724), l('f', 'previsto', '2027-01-03', 5000),
];
const NOMES_DOS_TIPOS = { doacao: ['doação', 'doações'], gasto: ['gasto', 'gastos'], fixo: ['custo', 'custos'] };

describe('conferir com o extrato', () => {
  it('por dia, do mais novo para o mais velho, e no dia o lançado por último primeiro; o que ainda vem fica à parte', () => {
    const r = G.ctPorDia(LIVRO);
    expect(r.dias.map((/** @type {any} */ d) => [d.data, d.itens.map((/** @type {any} */ x) => x.id).join('')])).toEqual([['2026-12-20', 'b'], ['2026-12-19', 'dca']]);
    expect(r.porVir.map((/** @type {any} */ x) => x.id)).toEqual(['f', 'e']);
    expect(LIVRO.map(x => x.id).join('')).toBe('abcdef');
  });
  it('conta e soma por tipo, sem misturar doação com gasto', () => {
    const soma = (/** @type {any[]} */ ls) => G.ctSoma(ls, NOMES_DOS_TIPOS, (/** @type {number} */ c) => `R$ ${c / 100}`);
    expect(soma(LIVRO.filter(x => x.data === '2026-12-19'))).toBe('2 doações, R$ 40 · 1 gasto, R$ 37.24');
    expect(soma([LIVRO[1]])).toBe('1 doação, R$ 50');
    expect(soma([])).toBe('');
    // Um por mês com um por ano: a soma não quer dizer nada.
    expect(soma([LIVRO[4], LIVRO[4]])).toBe('2 custos');
  });
  it('o dia da semana é o do calendário, em qualquer fuso', () => {
    expect(G.ctSemana('2026-12-20')).toBe('dom');
  });
});

describe('aviso de repetido', () => {
  it('mesmo tipo, dia e valor; o próprio lançamento em edição não conta', () => {
    expect(G.ctIguais(LIVRO, l('', 'doacao', '2026-12-19', 2000))).toHaveLength(2);
    expect(G.ctIguais(LIVRO, l('a', 'doacao', '2026-12-19', 2000))).toHaveLength(1);
    for (const x of [l('', 'gasto', '2026-12-19', 2000), l('', 'doacao', '2026-12-21', 2000), l('', 'doacao', '2026-12-19', 2001)]) expect(G.ctIguais(LIVRO, x)).toEqual([]);
  });
  it('lê o valor digitado como o servidor lê', () => {
    for (const v of ['66,82', '1.330,67', 'R$ 50', '50,5', '11.17', '1.330', '', '0', '-5', '1,234', '12.34.5', '1e3', 'abc', '5,5,5', '1000000', '1000001', ' 20 ']) expect(G.ctCentavos(v), v).toBe(centavosDe(v));
  });
});

describe('a página', () => {
  const html = dashboardHTML([], [], 'n');
  it('o novo lançamento vem antes do resumo e da lista', () => {
    const i = ['id="ct-novo"', 'id="ct-resumo"', 'id="ct-lancados"'].map(s => html.indexOf(s));
    expect(i).toEqual([...i].sort((a, b) => a - b));
    expect(i).not.toContain(-1);
  });
  it('todo tipo de lançamento tem nome no resumo do dia e no filtro', () => {
    for (const v of ['CT_NOMES', 'CT_CHIPS']) {
      const m = PAINEL_JS.texto.match(new RegExp(`var ${v} = (\\{.*\\});`));
      expect(Object.keys(new Function(`return ${m?.[1]}`)()), v).toEqual(Object.keys(TIPOS));
    }
  });
});
