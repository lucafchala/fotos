// O cartão "minhas fotos" para os stories fica SÓ no álbum (galeria com texto
// de abertura). A galeria normal e o índice sem abertura não o oferecem, e a
// ajuda só mostra a dúvida do cartão no álbum.
import { describe, it, expect } from 'vitest';
import { rostoHTML, SCRIPT_ROSTO } from '../src/ui/indice-comum.js';
import { galeriaIndiceHTML } from '../src/ui/galeria-indice.js';
import { ajudaHTML } from '../src/ui/ajuda.js';

// O JSON do <script id="rs-dados">, sem regex (CodeQL: regex polinomial em HTML).
/** @param {string} h */
function rsDados(h) {
  const abre = 'id="rs-dados" nonce="N">';
  const ini = h.indexOf(abre);
  expect(ini).toBeGreaterThan(-1);
  const fim = h.indexOf('</script>', ini);
  return JSON.parse(h.slice(ini + abre.length, fim));
}

const PASTA = 'RAIZ_PASTA_0001';
const EVENTO = {
  slug: 'entrenos2026', title: 'Entre Nós', date: '2026-11-06', accessType: 'public', galeriaCapitulos: true,
  driveUrl: `https://drive.google.com/drive/folders/${PASTA}`, galeriaAbertura: 'Oi, turma.',
};
const caps = {
  v: /** @type {1} */ (1), pasta: PASTA, em: '2026-11-06T12:00:00.000Z', truncada: false,
  caps: [1, 2].map(i => ({ id: `CAPITULO000000${i}`, rk: '', bruto: `Cap ${i}`, nome: `Cap ${i}`, slug: `cap-${i}` })),
};
const RESUMO = {
  CAPITULO0000001: { n: 10, capas: ['FOTO_A1_000000'], p: [202609, 202609], a: { 'Luca F. Chala': 8 }, cr: [5, 3] },
  CAPITULO0000002: { n: 20, capas: ['FOTO_B1_000000'], p: [202403, 202606], a: { 'Luca F. Chala': 15 } },
};
/** @param {Record<string, any>} [ev] */
const pagina = (ev = {}) => galeriaIndiceHTML({
  event: /** @type {any} */ ({ ...EVENTO, ...ev }), caps, resumo: RESUMO, ocultas: [], dono: false, indexavel: true, nonce: 'N', rosto: { token: 'TOK' },
});

describe('cartão "minhas fotos": só no álbum', () => {
  it('rostoHTML sem opção não traz o cartão (padrão)', () => {
    const h = rostoHTML('');
    expect(h).toContain('id="rs"');
    expect(h).not.toContain('id="rs-cartao"');
    expect(h).not.toContain('id="rs-cartao-linha"');
    expect(h).not.toContain('id="rs-cartao-abrir"');
  });

  it('rostoHTML({ cartao: true }) traz o cartão e o botão', () => {
    const h = rostoHTML('', { cartao: true });
    expect(h).toContain('<dialog class="rs rs-cartao" id="rs-cartao"');
    expect(h).toContain('id="rs-cartao-linha" hidden');
    expect(h).toContain('id="rs-cartao-abrir"');
    expect(h).toContain('id="rs-cartao-cv"');
  });

  it('o álbum (com texto de abertura) liga o cartão no rs-dados', () => {
    const h = pagina();
    expect(h).toContain('id="rs-cartao"');
    const dados = rsDados(h);
    expect(dados.cartao).toBe(true);
  });

  it('o índice sem texto de abertura não liga o cartão', () => {
    const h = pagina({ galeriaAbertura: '' });
    expect(h).toContain('id="rs-dados"');
    expect(h).not.toContain('id="rs-cartao"');
    const dados = rsDados(h);
    expect(dados.cartao).toBeFalsy();
  });

  it('o script do cartão fica atrás do flag D.cartao e tem o fallback de sem cartão', () => {
    expect(SCRIPT_ROSTO).toContain('if (D.cartao) {');
    expect(SCRIPT_ROSTO).toContain("if (cartaoLinha) cartaoLinha.hidden = !lista.length;");
  });

  it('a ajuda mostra a dúvida do cartão só no álbum', () => {
    const dono = { title: 'Entre Nós', slug: 'entrenos2026', galeriaAbertura: 'Oi' };
    const sem = { title: 'Festa', slug: 'festa', galeriaAbertura: '' };
    expect(ajudaHTML({ event: /** @type {any} */ (dono), tema: 'rosto', base: '', nonce: 'N' })).toContain('cartão para os stories');
    expect(ajudaHTML({ event: /** @type {any} */ (sem), tema: 'rosto', base: '', nonce: 'N' })).not.toContain('cartão para os stories');
  });
});
