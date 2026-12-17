// Formulário do projeto (painel em abas), depois da limpeza do álbum Entre Nós:
//   1. a aba "Entre Nós" (apresentação, estilo, recado, Pix, senhas) só aparece
//      ao editar um projeto que já tem Texto de abertura; nos outros ela some, e
//      um campo escondido não vai no envio (não apaga o valor salvo);
//   2. "Lançamento marcado" e "Contagem regressiva" ficam na aba Acesso;
//   3. "Recursos com custo": tudo desligado de início, com o custo de cada
//      leitura de docs/ROSTO.md;
//   4. a busca nas fotos é "buscaLeituras" (texto e/ou coisas) no envio, e um
//      projeto antigo sem buscaLeituras, com busca ligada, marca só "coisas".
import { describe, it, expect } from 'vitest';
import { dashboardHTML } from './helpers/painel-inline.js';

const html = dashboardHTML(/** @type {any} */ ([]), [], 'N');
const painel = (id) => {
  const ini = html.indexOf('<div class="bloco-form" role="tabpanel" id="' + id + '"');
  const fim = html.indexOf('<div class="bloco-form" role="tabpanel"', ini + 10);
  return ini < 0 ? '' : html.slice(ini, fim < 0 ? html.indexOf('<script', ini) : fim);
};

describe('formulário do projeto: aba Entre Nós só no projeto do álbum', () => {
  it('a aba tem os campos do álbum (e só eles)', () => {
    const album = painel('bf-album');
    for (const campo of ['f-abertura', 'f-estilo', 'f-recado', 'f-pix-chave', 'f-previa-senha', 'f-editora-senha']) {
      expect(album).toContain('id="' + campo + '"');
    }
    expect(album).not.toContain('f-busca-rosto');
    expect(album).not.toContain('f-lancar-em');
  });

  it('o script mostra a aba só com Texto de abertura e omite os campos do álbum sem ele', () => {
    expect(html).toContain("formAlbum = !!(id && e && String(e.galeriaAbertura || '').trim());");
    expect(html).toContain("document.getElementById('ftab-album').hidden = !formAlbum;");
    expect(html).toContain('if (!formAlbum) for (const k of ALBUM_CAMPOS) delete');
    for (const k of ['galeriaAbertura', 'galeriaEstilo', 'galeriaRecado', 'pixChave', 'pixNome', 'pixCidade', 'previaSenhaNova', 'previaRemover', 'editoraSenhaNova', 'editoraRemover']) {
      expect(html).toContain("'" + k + "'");
    }
  });

  it('"Só aprovados" segue visível para todos os projetos', () => {
    expect(painel('bf-acesso')).toContain('<option value="aprovacao">Só aprovados</option>');
    expect(html).not.toContain('opt.hidden');
  });

  it('o lançamento marcado e a contagem moram na aba Acesso, valem para qualquer projeto', () => {
    const acesso = painel('bf-acesso');
    expect(acesso).toContain('id="f-lancar-em"');
    expect(acesso).toContain('id="f-lancar-contagem"');
  });
});

describe('Recursos com custo: tudo desligado', () => {
  const pagos = painel('bf-pagos');

  it('mantém o aviso de custo e o atalho', () => {
    expect(pagos).toContain('Ligar aqui gera custo na Amazon (AWS) por foto e por busca. Nada é cobrado do cliente.');
    expect(html).toContain('data-alvo="bf-pagos"');
  });

  it('cada recurso vem sem "checked" (desligado) e tem o seu custo', () => {
    for (const id of ['f-busca-rosto', 'f-busca-leitura-texto', 'f-busca-leitura-coisas']) {
      expect(pagos).toMatch(new RegExp('<input type="checkbox" id="' + id + '"(?![^>]*checked)'));
    }
    expect(pagos).toContain('US$ 0,001 a 0,004');
    expect(pagos).toContain('3 consultas');
    expect(pagos).toContain('cerca de US$ 3');
    expect(pagos).toContain('Palavras e números');
    expect(pagos).toContain('Objetos e cenas');
  });

  it('o campo antigo f-busca-texto saiu do formulário', () => {
    expect(html).not.toContain('f-busca-texto');
  });
});

describe('buscaLeituras: contrato com o servidor', () => {
  it('o envio manda buscaLeituras e deriva buscaTexto dela', () => {
    expect(html).toContain("buscaLeituras: [\n          document.getElementById('f-busca-leitura-texto').checked && 'texto',\n          document.getElementById('f-busca-leitura-coisas').checked && 'coisas',\n        ].filter(Boolean),");
    expect(html).toContain("buscaTexto: document.getElementById('f-busca-leitura-texto').checked || document.getElementById('f-busca-leitura-coisas').checked,");
  });

  it('a leitura legada: sem buscaLeituras e com buscaTexto, marca só "Objetos e cenas"', () => {
    const inicio = html.indexOf('    function leiturasDe(e) {');
    expect(inicio).toBeGreaterThan(-1);
    const fim = html.indexOf('\n    }\n', inicio) + 7;
    const leiturasDe = new Function(html.slice(inicio, fim).trim() + '\nreturn leiturasDe;')();
    expect(leiturasDe({ buscaTexto: true })).toEqual(['coisas']);
    expect(leiturasDe({ buscaTexto: false })).toEqual([]);
    expect(leiturasDe({})).toEqual([]);
    expect(leiturasDe({ buscaTexto: true, buscaLeituras: ['texto', 'coisas'] })).toEqual(['texto', 'coisas']);
    expect(leiturasDe({ buscaTexto: true, buscaLeituras: [] })).toEqual([]);
    expect(leiturasDe({ buscaLeituras: ['texto', 'lixo'] })).toEqual(['texto']);
  });
});
