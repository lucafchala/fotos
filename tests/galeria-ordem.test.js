// Ordem das subpastas do Drive escolhida pelo dono (`galeriaOrdem`).
import { describe, it, expect } from 'vitest';
import { comOrdemDoDono, comOrdemDasSecoes, opcoesBasicasDaLista, ordemDosAutores } from '../src/drive.js';
import { chipsProntosHTML } from '../src/ui/galeria.js';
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

describe('comOrdemDasSecoes (galeria de página única)', () => {
  const sec = caminho => ({ caminho, fotos: [[caminho + '1']] });
  const lista = { v: 3, pasta: 'p', em: '2026-01-01T00:00:00Z', truncada: false, total: 4, videos: 0, outros: 0, rk: {}, aut: [], ch: 1,
    secoes: [sec(''), sec('Imprensa'), sec('Imprensa/Dia 2'), sec('Minhas fotos')] };
  const caminhos = d => d.secoes.map(s => s.caminho);
  it('a raiz fica primeiro, as citadas depois, e a pasta de primeiro nível leva as filhas', () => {
    expect(caminhos(comOrdemDasSecoes(lista, 'minhas fotos\nimprensa'))).toEqual(['', 'Minhas fotos', 'Imprensa', 'Imprensa/Dia 2']);
  });
  it('devolve a MESMA cópia nas chamadas seguintes (o casamento "para redes" compara por identidade)', () => {
    expect(comOrdemDasSecoes(lista, 'Minhas fotos')).toBe(comOrdemDasSecoes(lista, 'Minhas fotos'));
  });
  it('sem ordem, ou sem pasta que case, devolve a lista como veio; o original não muda', () => {
    expect(comOrdemDasSecoes(lista, '')).toBe(lista);
    expect(comOrdemDasSecoes(lista, 'nada')).toBe(lista);
    expect(caminhos(lista)).toEqual(['', 'Imprensa', 'Imprensa/Dia 2', 'Minhas fotos']);
  });
  it('o projeto manda a ordem à listagem só no modo de página única', () => {
    expect(opcoesBasicasDaLista({ galeriaOrdem: 'A' }, 30).ordem).toBe('A');
    expect(opcoesBasicasDaLista({ galeriaOrdem: 'A', galeriaCapitulos: true }, 30).ordem).toBe('');
  });
});

describe('ordem dos botões de fotógrafo', () => {
  it('quem está nos créditos segue a ordem das linhas; os de fora vão depois', () => {
    const autores = ['Mag', 'Luca', 'Visitante'];
    expect(ordemDosAutores(autores, 'mag = Mag\nluca = Luca')).toEqual([0, 1, 2]);
    expect(ordemDosAutores(autores, 'luca = Luca\nmag = Mag')).toEqual([1, 0, 2]);
    expect(ordemDosAutores(['A', 'B'], '')).toEqual([0, 1]);
  });
  it('o filtro da página sai na ordem pedida', () => {
    const fotos = i => ({ fotos: [[`f${i}`, 10, 10, 'a.jpg', 1, i]] });
    const lista = { secoes: [{ caminho: '', ...fotos(0) }, { caminho: 'x', ...fotos(1) }] };
    const nomes = html => [...html.matchAll(/data-aut="(\d)"/g)].map(m => m[1]);
    expect(nomes(chipsProntosHTML(lista, ['Mag', 'Luca']))).toEqual(['0', '1']);
    expect(nomes(chipsProntosHTML(lista, ['Mag', 'Luca'], [1, 0]))).toEqual(['1', '0']);
  });
});
