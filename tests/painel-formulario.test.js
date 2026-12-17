// Formulário do projeto (painel), depois da limpeza do álbum Entre Nós:
//   1. o álbum (apresentação, estilo, recado, Pix, senhas) só aparece ao editar
//      um projeto que já tem Texto de abertura; criar e editar os outros o
//      esconde, e um campo escondido não vai no envio (não apaga o valor salvo);
//   2. "Recursos pagos" é uma seção própria, tudo desligado de início, com o
//      custo de cada leitura de docs/ROSTO.md;
//   3. a busca nas fotos é "buscaLeituras" (texto e/ou coisas) no envio, e um
//      projeto antigo sem buscaLeituras, com busca ligada, marca só "coisas".
import { describe, it, expect } from 'vitest';
import { dashboardHTML } from '../src/ui/dashboard.js';

const html = dashboardHTML(/** @type {any} */ ([]), [], 'N');
const bloco = (id) => {
  const ini = html.indexOf('<details class="bloco-form" id="' + id + '"');
  const fim = html.indexOf('</details>', ini);
  return ini < 0 ? '' : html.slice(ini, fim);
};

describe('formulário do projeto: álbum Entre Nós só no projeto do álbum', () => {
  it('o bloco do álbum nasce escondido e guarda os campos do álbum (e só eles)', () => {
    expect(html).toContain('<details class="bloco-form" id="bf-album" hidden>');
    const album = bloco('bf-album');
    for (const campo of ['f-abertura', 'f-estilo', 'f-recado', 'f-pix-chave', 'f-previa-senha', 'f-editora-senha']) {
      expect(album).toContain('id="' + campo + '"');
    }
    expect(album).not.toContain('f-busca-rosto');
    expect(album).not.toContain('f-lancar-em');
  });

  it('o script liga o bloco só quando o projeto tem Texto de abertura, e omite os campos do álbum sem ele', () => {
    expect(html).toContain("formAlbum = !!(id && e && String(e.galeriaAbertura || '').trim());");
    expect(html).toContain("document.getElementById('bf-album').hidden = !formAlbum;");
    expect(html).toContain('if (!formAlbum) for (const k of ALBUM_CAMPOS) delete');
    for (const k of ['galeriaAbertura', 'galeriaEstilo', 'galeriaRecado', 'pixChave', 'previaSenhaNova', 'editoraSenhaNova', 'editoraRemover']) {
      expect(html).toContain("'" + k + "'");
    }
  });

  it('"Só aprovados" (o álbum por cadeado) só aparece no álbum ou num projeto que já o usa', () => {
    expect(html).toContain("opt.hidden = !(formAlbum || (e && e.accessType === 'aprovacao'));");
  });

  it('o lançamento marcado mora em "Acesso e LGPD", vale para qualquer projeto', () => {
    const acesso = bloco('bf-acesso');
    expect(acesso).toContain('id="f-lancar-em"');
    expect(acesso).toContain('id="f-lancar-contagem"');
    expect(html.indexOf('id="f-lancar-em"')).toBeLessThan(html.indexOf('id="bf-album"'));
  });
});

describe('Recursos pagos: seção própria, tudo desligado', () => {
  const pagos = bloco('bf-pagos');

  it('existe, depois de Acesso e antes do álbum, e tem um atalho', () => {
    expect(pagos).not.toBe('');
    expect(html.indexOf('id="bf-pagos"')).toBeGreaterThan(html.indexOf('id="bf-acesso"'));
    expect(html.indexOf('id="bf-pagos"')).toBeLessThan(html.indexOf('id="bf-album"'));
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
