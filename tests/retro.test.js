// A retrospectiva (src/navegador/retro/, src/ui/retro.js): o roteiro da história, o compasso da
// música e o que a busca pelo rosto devolve para o zoom. O que só o navegador prova (tocar,
// pausar, compartilhar, o vídeo tocável) está em scripts/verifica-retro.mjs.

import { describe, it, expect, vi } from 'vitest';
import { buscaPorRosto } from '../src/rosto.js';
import { SUBIDA_JS } from '../src/ui/subida.js';

// O mínimo de navegador para carregar os módulos: aqui só se escolhem cenas, não se pinta.
vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { monta } = await import('../src/navegador/retro/cenas.js');
const { BATIDA } = await import('../src/navegador/retro/trilha.js');
const { redeLenta } = await import('../src/navegador/rede.js');

describe('a rede lenta tem uma definição só', () => {
  it('a do módulo e a que vai à página como texto respondem igual', () => {
    const casos = [undefined, {}, { saveData: true }, { effectiveType: '4g' }, { effectiveType: '3g' }, { effectiveType: 'slow-2g' }, { effectiveType: '4g', saveData: true }];
    for (const connection of casos) {
      const daPagina = new Function('navigator', `${SUBIDA_JS}; return redeLenta();`)({ connection });
      vi.stubGlobal('navigator', { connection });
      expect(redeLenta(), JSON.stringify(connection)).toBe(daPagina);
    }
    vi.stubGlobal('navigator', {});
  });
});

describe('o roteiro da história', () => {
  const evento = (/** @type {string} */ nome, /** @type {string} */ ano, /** @type {number} */ n, extra = {}) => ({ nome, ano, fotos: Array.from({ length: n }, (_, i) => ({ id: `${nome}-${i}`, k: 'k', sim: 97, ...extra })) });
  const base = { titulo: 'Álbum', selo: 'Selo', endereco: 'album.test' };
  const grupos = (/** @type {any} */ r) => r.cenas.map((/** @type {any} */ c) => c.grupo).filter((/** @type {string} */ g, /** @type {number} */ i, /** @type {string[]} */ a) => a[i - 1] !== g);

  it('as cenas se emendam sem buraco, no compasso da música', () => {
    const r = monta({ ...base, pessoal: true, total: 30, nEventos: 8, eventos: Array.from({ length: 8 }, (_, i) => evento(`E${i}`, '2026', 3)) });
    let t = 0;
    for (const c of r.cenas) { expect(c.ini).toBeCloseTo(t); t += c.dur; }
    // A foto troca na batida: toda cena começa em meia batida inteira.
    for (const c of r.cenas) expect(Math.abs(c.ini / BATIDA * 2 - Math.round(c.ini / BATIDA * 2)), c.grupo).toBeLessThan(1e-6);
    expect(r.total).toBeCloseTo(t);
    // Cabe num story (60 s), com folga.
    expect(r.total).toBeLessThan(35);
  });

  it('a da pessoa: começo, montagem, campeão e fim; o zoom só quando há rosto pequeno e certo', () => {
    const evs = [evento('Primeiro', '2024', 2), evento('Meio', '2025', 2), evento('Campeão', '2025', 9), evento('Fim', '2026', 1)];
    const sem = monta({ ...base, pessoal: true, total: 14, nEventos: 4, eventos: evs });
    expect(grupos(sem)).toEqual(['abertura', 'numeros', 'comeco', 'montagem', 'campeao', 'fim']);
    expect(sem.cenas.filter((/** @type {any} */ c) => c.grupo === 'montagem').map((/** @type {any} */ c) => c.fotos[0].ev.nome)).toEqual(['Meio', 'Fim']);
    const com = (/** @type {any} */ b, sim = 97) => grupos(monta({ ...base, pessoal: true, total: 14, nEventos: 4, eventos: [...evs.slice(0, 3), evento('Fim', '2026', 1, { b, sim })] })).includes('achei');
    expect(com([0.4, 0.3, 0.06, 0.1])).toBe(true);
    // Rosto que já enche a foto, longe demais, ou de quem só parece: sem zoom.
    expect(com([0.2, 0.1, 0.5, 0.7])).toBe(false);
    expect(com([0.4, 0.3, 0.01, 0.02])).toBe(false);
    expect(com([0.4, 0.3, 0.06, 0.1], 85)).toBe(false);
  });

  it('a da turma passa por todos os eventos, com um cartão a cada ano novo', () => {
    const evs = Array.from({ length: 44 }, (_, i) => evento(`E${i}`, String(2023 + Math.floor(i / 11)), 1));
    const r = monta({ ...base, pessoal: false, nEventos: 44, anos: 'de 2023 a 2026', capa: { id: 'CAPA', k: 'k' }, eventos: evs });
    const montagem = r.cenas.filter((/** @type {any} */ c) => c.grupo === 'montagem');
    expect(montagem.filter((/** @type {any} */ c) => c.fotos.length).map((/** @type {any} */ c) => c.fotos[0].ev.nome)).toEqual(evs.map(e => e.nome));
    expect(montagem.filter((/** @type {any} */ c) => !c.fotos.length).map((/** @type {any} */ c) => c.fala)).toEqual(['2023', '2024', '2025', '2026']);
    expect(r.cenas.at(-1).fotos).toHaveLength(12);
    expect(r.total).toBeLessThan(60);
  });

  it('a das favoritas mostra cada foto marcada, e para de crescer antes de um minuto', () => {
    const favoritas = (/** @type {number} */ n) => monta({ ...base, melhores: true, eventos: [evento('', '', n)] });
    const dez = favoritas(10);
    const vistas = new Set(dez.cenas.flatMap((/** @type {any} */ c) => c.fotos.map((/** @type {any} */ v) => v.ev.fotos[v.i % v.ev.fotos.length].id)));
    expect(vistas.size).toBe(10);
    expect(favoritas(4).total).toBeGreaterThan(8);
    expect(favoritas(300).total).toBeLessThan(60);
  });
});

describe('a busca pelo rosto diz onde o rosto está', () => {
  const cred = { chave: 'A', segredo: 'B', regiao: 'sa-east-1' };
  const acha = async (/** @type {any[]} */ matches) => {
    const f = vi.fn(async () => Response.json({ FaceMatches: matches }));
    const r = /** @type {any} */ (await buscaPorRosto(/** @type {any} */ (cred), 'album', 'aW1hZ2Vt', [], { fetch: /** @type {any} */ (f), temSair: false }));
    return r.resultados;
  };
  const face = (/** @type {number} */ n, /** @type {any} */ caixa, sim = 99) => ({ Similarity: sim - n / 100, Face: { ExternalImageId: `evento:FOTO_${String(n).padStart(8, '0')}`, BoundingBox: caixa } });

  it('arredonda, prende entre 0 e 1 e não inventa caixa que não veio', async () => {
    const r = await acha([face(1, { Left: 0.123456, Top: -0.02, Width: 0.05, Height: 0.0789 }), face(2, undefined), face(3, { Left: 0.1, Top: 0.1, Width: 0, Height: 0.1 })]);
    expect(r).toHaveLength(3);
    expect(r[0].b).toEqual([0.123, 0, 0.05, 0.079]);
    expect('b' in r[1] || 'b' in r[2]).toBe(false);
  });

  it('só as 80 mais parecidas levam a caixa', async () => {
    const r = await acha(Array.from({ length: 100 }, (_, i) => face(i, { Left: 0.1, Top: 0.1, Width: 0.1, Height: 0.1 })));
    expect(r.filter((/** @type {any} */ x) => x.b)).toHaveLength(80);
    expect(r.slice(0, 80).every((/** @type {any} */ x) => x.b)).toBe(true);
  });
});
