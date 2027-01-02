// Estados vazios que não são erro. Revisão de UI/UX de 30/11/2026: um capítulo
// do álbum ainda sem fotos (ou uma galeria com a pasta vazia) aparecia na caixa
// vermelha de ERRO, com texto de técnico ("O Drive respondeu, mas não há
// imagens nesta pasta (nem nas subpastas lidas)"). Para quem chega pelo link,
// "ainda não chegou foto" é um estado normal, não uma falha. Na home, a busca
// sem resultado dizia "0 projetos encontrados" e, logo abaixo, "Nenhum projeto
// encontrado" — dois nomes para a mesma coisa e nenhuma saída.

import { describe, it, expect } from 'vitest';
import { galeriaHTML } from '../src/ui/galeria.js';
import { paginas } from './helpers/paginas.js';

const VAZIA = { v: 2, pasta: 'RAIZ_PASTA_0001', em: '2026-10-10T12:00:00.000Z', truncada: false, total: 0, videos: 0, outros: 0, rk: {}, aut: [], secoes: [] };
const evento = { slug: 'formatura', title: 'Formatura 2026', driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001', galeriaCapitulos: true };
const capitulo = { slug: 'festa', nome: 'Festa', anterior: { slug: 'cerimonia', nome: 'Cerimônia' }, proximo: null };

describe('galeria ou capítulo sem fotos', () => {
  for (const [nome, extra] of [['galeria de página única', {}], ['capítulo do álbum', { capituloNome: 'Festa', capitulo }]]) {
    it(`${nome}: mensagem neutra e em português de gente, não a caixa de erro`, () => {
      const html = galeriaHTML({ event: evento, listagem: VAZIA, listagemBruta: VAZIA, erro: null, nonce: 'NONCE', dono: false, formToken: '', ...extra });
      expect(html).toContain('<section class="g-vazio" aria-labelledby="g-vazio-titulo"><h2 id="g-vazio-titulo">Ainda não há fotos aqui</h2>');
      expect(html).not.toContain('<section class="g-erro"');
      expect(html).not.toMatch(/O Drive respondeu|subpastas lidas/);
    });
  }

  it('o estado vazio não usa as cores de erro', () => {
    const html = galeriaHTML({ event: evento, listagem: VAZIA, listagemBruta: VAZIA, erro: null, nonce: 'NONCE', dono: false, formToken: '' });
    const regra = html.match(/\.g-vazio\{[^}]*\}/);
    expect(regra && regra[0]).toBeTruthy();
    expect(regra && regra[0]).not.toMatch(/--err-/);
  });
});

describe('home: busca sem resultado', () => {
  it('um nome só ("projeto") e uma saída', () => {
    const html = paginas().gallery;
    const vazio = html.match(/<p class="empty" id="no-results"[^>]*>([^<]*)<\/p>/);
    expect(vazio && vazio[1]).toBe('Nenhum projeto com essa busca. Confira a grafia ou toque em “Limpar filtros”.');
    expect(html).not.toContain('Nenhum projeto encontrado');
    expect(html).toContain("matchCount + ' projeto' + s + (achados && achados.parecido ? ' parecido' : ' encontrado') + s");
  });
});
