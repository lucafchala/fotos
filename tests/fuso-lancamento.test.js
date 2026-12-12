// 6.1.13: "Chega em 9 de dezembro, às 16h" é a hora de Brasília. Quem abre de
// outro fuso via "16h" e entendia a hora local; o SCRIPT_FUSO completa o texto
// só nesse caso. O relógio já contava até o instante certo em qualquer fuso.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { chegaEmHTML, SCRIPT_FUSO } from '../src/ui/em-breve.js';
import { cartaoDestaqueHTML, SCRIPT_DESTAQUE_CONTA } from '../src/ui/destaque.js';

const LANCA = '2026-12-09T19:00:00.000Z';

describe('hora do lançamento com o fuso', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('o texto sem JS segue a hora de Brasília, com o instante marcado', () => {
    // O cartão só conta até um lançamento FUTURO (emContagem). Com o relógio
    // de verdade, o teste venceu junto com a data (9/12/2026) e passou a
    // reprovar o main sem nada ter mudado no código: relógio parado antes dela.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.parse('2026-12-01T12:00:00Z'));
    expect(chegaEmHTML(LANCA)).toBe(`Chega em <span data-fuso="${LANCA}">9 de dezembro, às 16h</span>.`);
    const c = cartaoDestaqueHTML({ id: '1', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', destaqueMaximo: true, comingSoon: true, visible: false, lancarEm: LANCA, lancarContagem: true });
    expect(c).toContain(`<p class="dq-quando">Chega em <span data-fuso="${LANCA}">`);
  });

  it('o script é JS válido, sem HTML injetado, e vai junto com o relógio', () => {
    expect(() => new Function(SCRIPT_FUSO)).not.toThrow();
    expect(SCRIPT_FUSO).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write/);
    expect(SCRIPT_FUSO).toContain("timeZone: 'America/Sao_Paulo'");
    expect(SCRIPT_DESTAQUE_CONTA.startsWith(SCRIPT_FUSO)).toBe(true);
  });

  /** Roda o script num DOM mínimo com o fuso do "aparelho" trocado. */
  function roda(/** @type {string} */ fuso) {
    const Antigo = Intl.DateTimeFormat;
    const span = { attrs: /** @type {Record<string,string>} */ ({ 'data-fuso': LANCA }), getAttribute(/** @type {string} */ k) { return this.attrs[k] ?? null; }, setAttribute(/** @type {string} */ k, /** @type {string} */ v) { this.attrs[k] = v; }, nextSibling: null, parentNode: { inseridos: /** @type {string[]} */ ([]), insertBefore(/** @type {{t:string}} */ n) { this.inseridos.push(n.t); } } };
    const doc = { querySelectorAll: () => [span], createTextNode: (/** @type {string} */ t) => ({ t }) };
    // @ts-ignore: o fuso padrão do "aparelho" é o do teste.
    globalThis.Intl.DateTimeFormat = function (/** @type {any} */ l, /** @type {any} */ o) { return new Antigo(l, { timeZone: fuso, ...o }); };
    try { new Function('document', SCRIPT_FUSO)(doc); } finally { globalThis.Intl.DateTimeFormat = Antigo; }
    return span.parentNode.inseridos;
  }

  it('em Brasília nada muda; noutro fuso, a hora local; virando o dia, a data também', () => {
    expect(roda('America/Sao_Paulo')).toEqual([]);
    expect(roda('America/Manaus')).toEqual([' (horário de Brasília · 15h no seu fuso)']);
    expect(roda('Europe/Lisbon')).toEqual([' (horário de Brasília · 19h no seu fuso)']);
    expect(roda('Asia/Tokyo')).toEqual([' (horário de Brasília · 10 de dezembro, às 4h no seu fuso)']);
  });
});
