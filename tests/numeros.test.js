// "Turma em números" (v3.9.1, src/ui/numeros.js). O que estes testes prendem:
//  1. as contas: fotos, eventos, anos (com a data do dono por cima), o maior
//     evento e quem mais fotografou; evento sem foto ou sem resumo não entra;
//  2. a página: números formatados, barras por ano, links dos eventos no
//     domínio do álbum, script com nonce, nada sem escape;
//  3. o portão: antes do lançamento, 404 para o público; "numeros" é reservado.
import { describe, it, expect, vi } from 'vitest';
import { limpaCacheDrive } from '../src/drive.js';
import worker from '../src/index.js';
import { saveEvents } from '../src/projetos.js';
import { validateSlug } from '../src/slug.js';
import { numerosDoAlbum, numerosHTML } from '../src/ui/numeros.js';
import { comDatasDoDono } from '../src/ui/album.js';
import { withDurableObjects } from './helpers/do.js';

const caps = [
  { id: 'A', slug: 'amarelinhos', nome: 'Amarelinhos' },
  { id: 'B', slug: 'gala', nome: '<Gala>' },
  { id: 'C', slug: 'vazio', nome: 'Vazio' },
  { id: 'D', slug: 'sem-resumo', nome: 'Sem resumo' },
];
const resumo = {
  A: { n: 1200, capas: [], pm: 202303, a: { 'Luca F. Chala': 1000, Mag: 200 } },
  B: { n: 300, capas: [], pm: 202611, a: { Mag: 300 } },
  C: { n: 0, capas: [] },
};

describe('numerosDoAlbum', () => {
  it('soma fotos, conta eventos, agrupa por ano e ranqueia', () => {
    const n = numerosDoAlbum(caps, resumo);
    expect(n.fotos).toBe(1500);
    expect(n.eventos).toBe(2);
    expect(n.anos).toEqual([['2023', 1200], ['2026', 300]]);
    expect(n.maiores.map(e => e.slug)).toEqual(['amarelinhos', 'gala']);
    expect(n.autores).toEqual([['Luca F. Chala', 1000], ['Mag', 500]]);
    expect(n.fotografos).toBe(2);
  });
  it('a data escolhida pelo dono vale no "por ano"', () => {
    const n = numerosDoAlbum(caps, comDatasDoDono(resumo, caps, { gala: '2024' }));
    expect(n.anos).toEqual([['2023', 1200], ['2024', 300]]);
  });
});

describe('numerosHTML', () => {
  it('números em pt-BR, links do evento, escape e nonce', () => {
    const h = numerosHTML({ event: { slug: 'x', title: 'Turma <26>' }, numeros: numerosDoAlbum(caps, resumo), base: '', nonce: 'N' });
    expect(h).toContain('<b>1.500</b><span>fotos</span>');
    expect(h).toContain('de 2023 a 2026');
    expect(h).toContain('<b>2</b><span>anos</span>');
    expect(h).toContain('href="/amarelinhos"');
    expect(h).toContain('&lt;Gala&gt;');
    expect(h).not.toContain('<Gala>');
    expect(h).toContain('Turma &lt;26&gt;');
    for (const s of h.match(/<script[^>]*>/gi) || []) expect(s).toContain('nonce="N"');
    expect(h).not.toContain('innerHTML');
  });
  it('diz quantos eventos só para a turma ficaram fora da conta', () => {
    const com = (/** @type {number} */ fechados) => numerosHTML({ event: { slug: 'x' }, numeros: numerosDoAlbum(caps, resumo), base: '', nonce: 'N', fechados });
    expect(com(1)).toContain('O evento só para a turma não entra na conta.');
    expect(com(3)).toContain('Os 3 eventos só para a turma não entram na conta.');
    expect(com(0)).not.toContain('só para a turma');
  });
  it('álbum sem fotos ainda: sem seções vazias', () => {
    const h = numerosHTML({ event: { slug: 'x' }, numeros: numerosDoAlbum(caps, {}), base: '', nonce: 'N' });
    expect(h).toContain('Os números aparecem quando os eventos tiverem fotos.');
    expect(h).not.toContain('class="nu-barras"');
  });
});

describe('a rota', () => {
  const kv = (/** @type {any[]} */ ev) => { const m = new Map([['events', JSON.stringify(ev)]]); return { async get(/** @type {string} */ k) { return m.get(k) ?? null; }, async put(/** @type {string} */ k, /** @type {string} */ v) { m.set(k, v); }, async delete() {}, async list() { return { keys: [], list_complete: true }; } }; };
  const pede = async (/** @type {string} */ u, /** @type {any[]} */ ev) => { const env = withDurableObjects({ FOTOS: kv(ev) }); await saveEvents(env, structuredClone(ev)); return worker.fetch(new Request(u), env, { waitUntil() {} }); };
  it('antes do lançamento, 404 para o público; sem pasta de eventos, 404', async () => {
    expect((await pede('https://entrenos2026.com/numeros', [{ id: '1', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', comingSoon: true, visible: false }])).status).toBe(404);
    expect((await pede('https://entrenos2026.com/numeros', [{ id: '1', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public' }])).status).toBe(404);
  });
  // Sem pasta o 404 sai de qualquer jeito: aqui a pasta tem eventos, e só o
  // portão separa o 404 do 200.
  it('com eventos na pasta: 404 antes do lançamento, 200 depois', async () => {
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ i) => {
      const pai = (new URL(typeof i === 'string' ? i : i.url).searchParams.get('q') || '').match(/^'([^']+)' in parents/)?.[1];
      return Response.json({ files: pai === 'RAIZ_DO_ALBUM_01' ? [{ id: 'CAPITULO0000001', name: 'Cap 1', mimeType: 'application/vnd.google-apps.folder' }] : [] });
    }));
    const ev = { id: '1', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', galeriaCapitulos: true, driveUrl: 'https://drive.google.com/drive/folders/RAIZ_DO_ALBUM_01' };
    const status = async (/** @type {Record<string, any>} */ extra) => {
      const env = withDurableObjects({ FOTOS: kv([]), GOOGLE_DRIVE_API_KEY: 'AIzaTeste' });
      await saveEvents(env, [{ ...ev, ...extra }]);
      limpaCacheDrive();
      return (await worker.fetch(new Request('https://entrenos2026.com/numeros'), env, { waitUntil() {} })).status;
    };
    expect(await status({})).toBe(200);
    expect(await status({ comingSoon: true, visible: false })).toBe(404);
    vi.unstubAllGlobals();
  });
  it('"numeros" é nome reservado', () => {
    expect(validateSlug('numeros')).toBe(false);
  });
});
