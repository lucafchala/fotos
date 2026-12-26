// A busca das cópias (6.20.0, #496) no D1 de verdade: a suíte `unit` roda o mesmo
// SQL no SQLite do Node, que pode ser mais novo e ter outros tetos.
import { describe, it, expect } from 'vitest';
import { env } from 'cloudflare:test';
import { lugaresDasFotos, medidasNoBanco } from '../../src/mesma-foto.js';

const id = (/** @type {string} */ p, /** @type {number} */ i) => '1' + p + String(i).padStart(6, '0') + 'QtZVvK9cUxMkLsYwT0aBq';

describe('lugaresDasFotos no D1', () => {
  it('acha as cópias entre 12 mil fotos, com aspas e acento no nome', async () => {
    await env.CONSENT_DB.exec('CREATE TABLE IF NOT EXISTS galeria_snapshot (chave TEXT PRIMARY KEY, slug TEXT NOT NULL, ctx TEXT NOT NULL, hash TEXT NOT NULL, em TEXT NOT NULL, dados TEXT NOT NULL)');
    const lista = (/** @type {string} */ p, /** @type {number} */ de, /** @type {number} */ n, /** @type {string} */ ev) => JSON.stringify({ v: 3, secoes: [{ nome: '', fotos: Array.from({ length: n }, (_, i) => [id(p, de + i), 6192, 4128, `${ev} "ção"-${i}.jpg`, 10_000_000 + i * 37, 581873, `insta-${i}.jpg`, 0, ' - Mag - 2026-11-04 03h46m39', null, i]) }] });
    const poe = env.CONSENT_DB.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)');
    /** @type {any[]} */
    const linhas = [poe.bind('c:raiz', 'album', 'v1', 'h', 'e', JSON.stringify({ v: 1, caps: Array.from({ length: 40 }, (_, c) => ({ id: 'cap' + c, nome: 'Evento ' + c })) }))];
    for (let c = 0; c < 40; c++) linhas.push(poe.bind('cap' + c, 'album', 'x', 'h', 'e', lista('A', c * 250, 250, 'EV' + c)));
    for (let p = 0; p < 20; p++) linhas.push(poe.bind('proj' + p, 'projeto-' + p, 'x', 'h', 'e', lista('B', p * 100, 100, p < 5 ? 'EV' + p : 'OUTRO' + p)));
    await env.CONSENT_DB.batch(linhas);

    const t0 = Date.now();
    // As três primeiras estão nas pastas; a última já saiu da dela, e só as medidas a acham.
    const medidas = [6192, 4128, 10_000_000 + 7 * 37];
    const r = await lugaresDasFotos(env, [{ id: id('B', 105) }, { id: id('A', 9_999), nome: 'EV39 "ção"-249.jpg', medidas: [6192, 4128, 10_000_000 + 249 * 37] }, { id: id('B', 1_900) }, { id: id('C', 1), nome: 'EV2 "ção"-7.jpg', medidas }]);
    expect(Date.now() - t0).toBeLessThan(3000);
    const doAlbum = (/** @type {number} */ i, /** @type {number} */ c) => ({ slug: 'album', id: id('A', i), evento: 'Evento ' + c });
    const doProjeto = (/** @type {number} */ i, /** @type {number} */ p) => ({ slug: 'projeto-' + p, id: id('B', i), evento: '' });
    const ordem = (/** @type {any[] | undefined} */ l) => [...(l || [])].sort((a, b) => a.id.localeCompare(b.id));
    expect(ordem(r?.get(id('B', 105)))).toEqual([doAlbum(255, 1), doProjeto(105, 1)]);
    expect(ordem(r?.get(id('A', 9_999)))).toEqual([doAlbum(9_999, 39)]);
    expect(ordem(r?.get(id('B', 1_900)))).toEqual([doProjeto(1_900, 19)]);
    expect(ordem(r?.get(id('C', 1)))).toEqual([doAlbum(507, 2), doProjeto(207, 2)]);
    expect(r?.size).toBe(4);

    // Live Photo e vídeo: o índice 7 é uma lista num, um número no outro.
    await poe.bind('live', 'projeto-live', 'x', 'h', 'e', JSON.stringify({ v: 3, secoes: [{ nome: '', fotos: [[id('L', 1), 1, 1, 'a.heic', 5, 0, 0, [id('L', 2), 'a.mov', 3]], [id('L', 3), 1, 1, 'b.mp4', 6, 0, 0, 42]] }] })).run();
    const l = await lugaresDasFotos(env, [{ id: id('L', 1) }, { id: id('L', 3) }]);
    expect(l?.get(id('L', 1))).toEqual([{ slug: 'projeto-live', id: id('L', 1), evento: '', live: id('L', 2) }]);
    expect(l?.get(id('L', 3))).toEqual([{ slug: 'projeto-live', id: id('L', 3), evento: '' }]);

    // As medidas, para completar o pedido antigo (6.27.0, #518); a que não está em pasta nenhuma fica de fora.
    const m = await medidasNoBanco(env, [id('A', 9_999), id('B', 105), id('C', 1)]);
    expect([...m].sort()).toEqual([
      [id('A', 9_999), { nome: 'EV39 "ção"-249.jpg', medidas: [6192, 4128, 10_000_000 + 249 * 37] }],
      [id('B', 105), { nome: 'EV1 "ção"-5.jpg', medidas: [6192, 4128, 10_000_000 + 5 * 37] }],
    ]);
  }, 20_000);
});
