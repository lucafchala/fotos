// A retrospectiva (src/ui/retro-js.js, mp4-js.js, retro.js): o arquivo de vídeo por dentro, o
// roteiro da história e o que a busca pelo rosto devolve para o zoom. O que só o navegador
// prova (tocar, pausar, compartilhar, o vídeo tocável) está em scripts/verifica-retro.mjs.

import { describe, it, expect, vi } from 'vitest';
import { MP4_JS } from '../src/ui/mp4-js.js';
import { RETRO_JS } from '../src/ui/retro-js.js';
import { buscaPorRosto } from '../src/rosto.js';

describe('o MP4 feito no aparelho', () => {
  const { mp4 } = new Function(`${MP4_JS}; return { mp4 };`)();
  const quadros = [[1, 2, 3, 4, 5], [6, 7], [8, 9, 10], [11, 12, 13, 14]].map((d, i) => ({ dados: Uint8Array.from(d), chave: i % 2 === 0 }));
  const le = async () => new Uint8Array(await mp4(1080, 1920, quadros, Uint8Array.from([1, 66, 0, 40])).arrayBuffer());
  const u32 = (/** @type {Uint8Array} */ b, /** @type {number} */ i) => new DataView(b.buffer, b.byteOffset).getUint32(i);
  /** As caixas de um trecho: nome → [início do conteúdo, fim]. @param {Uint8Array} b @param {number} i @param {number} f */
  function caixas(b, i, f) {
    /** @type {Record<string, [number, number]>} */
    const r = {};
    while (i < f) { const n = u32(b, i); expect(n).toBeGreaterThanOrEqual(8); r[String.fromCharCode(...b.slice(i + 4, i + 8))] = [i + 8, i + n]; i += n; }
    expect(i).toBe(f);
    return r;
  }

  it('o índice vem antes dos dados e aponta para o primeiro quadro', async () => {
    const b = await le(), topo = caixas(b, 0, b.length);
    expect(Object.keys(topo)).toEqual(['ftyp', 'moov', 'mdat']);
    const trak = caixas(b, ...caixas(b, ...topo.moov).trak), minf = caixas(b, ...caixas(b, ...trak.mdia).minf), stbl = caixas(b, ...minf.stbl);
    expect(u32(b, stbl.stco[0] + 8)).toBe(topo.mdat[0]);
    expect([...b.slice(...topo.mdat)]).toEqual(quadros.flatMap(q => [...q.dados]));
    // Tamanho de cada quadro, e quais são os inteiros (é por eles que o player avança).
    expect(u32(b, stbl.stsz[0] + 8)).toBe(4);
    expect([0, 1, 2, 3].map(i => u32(b, stbl.stsz[0] + 12 + i * 4))).toEqual([5, 2, 3, 4]);
    expect([u32(b, stbl.stss[0] + 4), u32(b, stbl.stss[0] + 8), u32(b, stbl.stss[0] + 12)]).toEqual([2, 1, 3]);
  });

  it('diz a duração e o tamanho certos', async () => {
    const b = await le(), moov = caixas(b, ...caixas(b, 0, b.length).moov), trak = caixas(b, ...moov.trak);
    const escala = u32(b, moov.mvhd[0] + 12), dur = u32(b, moov.mvhd[0] + 16);
    expect(dur / escala).toBeCloseTo(4 / 30);
    expect([u32(b, trak.tkhd[1] - 8) / 65536, u32(b, trak.tkhd[1] - 4) / 65536]).toEqual([1080, 1920]);
  });
});

describe('o roteiro da história', () => {
  // O script roda com o mínimo de navegador: só o monta(), que escolhe cenas e fotos.
  /** @type {any} */
  const janela = {};
  new Function('window', 'document', 'matchMedia', 'navigator', 'addEventListener', RETRO_JS.texto)(janela, { createElement: () => ({ getContext: () => null }) }, () => ({ matches: false }), {}, () => {});
  const monta = janela.fotosRetro.monta;
  const evento = (/** @type {string} */ nome, /** @type {string} */ ano, /** @type {number} */ n, extra = {}) => ({ nome, ano, fotos: Array.from({ length: n }, (_, i) => ({ id: `${nome}-${i}`, k: 'k', sim: 97, ...extra })) });
  const base = { titulo: 'Álbum', selo: 'Selo', endereco: 'album.test' };
  const grupos = (/** @type {any} */ r) => r.cenas.map((/** @type {any} */ c) => c.grupo).filter((/** @type {string} */ g, /** @type {number} */ i, /** @type {string[]} */ a) => a[i - 1] !== g);

  it('as cenas se emendam sem buraco, e o total é a soma', () => {
    const r = monta({ ...base, pessoal: true, total: 30, nEventos: 8, eventos: Array.from({ length: 8 }, (_, i) => evento(`E${i}`, '2026', 3)) });
    let t = 0;
    for (const c of r.cenas) { expect(c.ini).toBeCloseTo(t); t += c.dur; }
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
