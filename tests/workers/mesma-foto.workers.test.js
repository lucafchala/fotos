// A busca das cópias (6.20.0, #496) no D1 de verdade: a suíte `unit` roda o mesmo
// SQL no SQLite do Node, que pode ser mais novo e ter outros tetos.
import { describe, it, expect } from 'vitest';
import { env } from 'cloudflare:test';
import { copiasDasFotos } from '../../src/mesma-foto.js';

const id = (/** @type {string} */ p, /** @type {number} */ i) => '1' + p + String(i).padStart(6, '0') + 'QtZVvK9cUxMkLsYwT0aBq';

describe('copiasDasFotos no D1', () => {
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
    const r = await copiasDasFotos(env, [id('B', 105), id('A', 9_999), id('B', 1_900)]);
    expect(Date.now() - t0).toBeLessThan(3000);
    expect([...(r || [])]).toEqual([[id('B', 105), [{ slug: 'album', id: id('A', 255), evento: 'Evento 1' }]]]);
  }, 20_000);
});
