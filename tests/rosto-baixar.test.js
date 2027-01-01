// "Baixar todas" no resultado da busca pelo rosto: reaproveita a folha, o ZIP,
// os lotes e a fila da galeria (galeria-js-extra.js), sem copiar código. O
// comportamento no navegador (botões, folha, /baixar/ de cada evento) é
// conferido em scripts/verifica-celular.mjs; aqui, a fiação das páginas.
import { describe, it, expect } from 'vitest';
import { rostoHTML, SCRIPT_ROSTO, ROSTO_FOLHA_CSS, ROSTO_CSS } from '../src/ui/indice-comum.js';
import { GALERIA_EXTRA_JS } from '../src/ui/galeria-js-extra.js';
import { FOLHA_HTML } from '../src/ui/folha.js';
import { galeriaIndiceHTML } from '../src/ui/galeria-indice.js';

const PASTA = 'RAIZ_PASTA_0001';
const EVENTO = { slug: 'entrenos2026', title: 'Entre Nós', date: '2026-11-06', accessType: 'public', galeriaCapitulos: true, driveUrl: `https://drive.google.com/drive/folders/${PASTA}` };
const caps = {
  v: /** @type {1} */ (1), pasta: PASTA, em: '2026-11-06T12:00:00.000Z', truncada: false,
  caps: [{ id: 'CAPITULO0000001', rk: '', bruto: 'Cap 1', nome: 'Cap 1', slug: 'cap-1' }],
};
const pagina = () => galeriaIndiceHTML({ event: /** @type {any} */ (EVENTO), caps, resumo: {}, ocultas: [], dono: false, indexavel: true, nonce: 'N', rosto: { token: 'TOK' } });
/** @param {string} h @param {string} t */
const conta = (h, t) => h.split(t).length - 1;

describe('Baixar todas: a fiação das páginas', () => {
  it('o índice com busca pelo rosto traz a barra, a folha e o CSS dela uma vez só', () => {
    const h = pagina();
    expect(conta(h, 'id="rs-baixar"')).toBe(1);
    expect(conta(h, 'id="g-folha"')).toBe(1);
    expect(conta(h, 'id="g-aviso-flut"')).toBe(1);
    expect(h).toContain('.g-folha-c{');
  });

  it('o rs-dados leva o endereço do mesmo arquivo da galeria (hash, CSP: self)', () => {
    const h = pagina();
    expect(h).toContain(JSON.stringify(GALERIA_EXTRA_JS.path).slice(1, -1));
    expect(GALERIA_EXTRA_JS.path).toMatch(/^\/galeria-extra\.[0-9a-f]{10}\.js$/);
    // Nenhum <script src> novo: o arquivo só entra no primeiro toque em baixar.
    expect(h).not.toContain(`<script src="${GALERIA_EXTRA_JS.path}"`);
  });

  it('rostoHTML só traz a folha quando pedida (a galeria já tem a dela)', () => {
    expect(rostoHTML('')).not.toContain('id="g-folha"');
    expect(rostoHTML('', { folha: true })).toContain(FOLHA_HTML);
    expect(rostoHTML('')).toContain('id="rs-baixar" hidden');
  });

  it('o CSS da folha cobre as cores que só a galeria define', () => {
    expect(ROSTO_FOLHA_CSS).toContain('--bg-card-2:var(--bg-card)');
    expect(ROSTO_FOLHA_CSS).toContain('.g-btn{');
    expect(ROSTO_CSS).toContain('.rs-baixar .rs-btn{flex:1 1 12rem;min-height:48px}');
  });
});

describe('Baixar todas: o script', () => {
  it('separa as certas do "Talvez" e usa a folha da galeria-extra', () => {
    expect(SCRIPT_ROSTO).toContain("'Baixar só as certas ('");
    expect(SCRIPT_ROSTO).toContain('Baixar todas, incluindo "Talvez" (');
    expect(SCRIPT_ROSTO).toContain("'Baixar todas ('");
    expect(SCRIPT_ROSTO).toContain('baixaBarra(lista, talvez);');
    expect(SCRIPT_ROSTO).toContain('dl.abreFolha(fotos, true)');
    // Cada foto leva o evento dela (o resultado mistura eventos).
    expect(SCRIPT_ROSTO).toContain("cap: r.cap || ''");
  });

  it('a galeria-extra aceita a ponte no próprio <script> e o capítulo de cada foto', () => {
    expect(GALERIA_EXTRA_JS.texto).toContain('document.currentScript.galeriaX');
    expect(GALERIA_EXTRA_JS.texto).toContain('const cap = f.cap !== undefined ? f.cap : D.cap;');
    expect(GALERIA_EXTRA_JS.texto).toContain('f.pesoEst');
  });
});
