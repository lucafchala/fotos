import { env } from 'cloudflare:test';
import { describe, it, expect } from 'vitest';
import { esquecePrevias, pontosDoPng, previasDaPasta, previasDoCron } from '../../src/previa-borrada.js';

// O PNG é aberto pelo DecompressionStream e a passada escreve no D1: as duas coisas são da
// plataforma, então se provam aqui. O arquivo é da libpng: 12 × 8, verde, com um canto amarelo.
const PNG = Uint8Array.from(globalThis.atob('iVBORw0KGgoAAAANSUhEUgAAAAwAAAAICAIAAABChommAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAJElEQVQYlWNUWpXGgAruKt1DE2FC42MF1FPEgimkfE9pYN0EAP6pBERK7Ew6AAAAAElFTkSuQmCC'), c => c.charCodeAt(0));

describe('a prévia borrada no runtime de verdade', () => {
  it('abre o PNG', async () => {
    const p = /** @type {any} */ (await pontosDoPng(PNG));
    const ponto = (/** @type {number} */ x, /** @type {number} */ y) => [...p.rgba.subarray((y * p.w + x) * 4, (y * p.w + x) * 4 + 4)];
    expect([p.w, p.h, ponto(0, 0), ponto(11, 0), ponto(11, 7)]).toEqual([12, 8, [0x22, 0xaa, 0x66, 255], [0xff, 0xcc, 0x44, 255], [0x22, 0xaa, 0x66, 255]]);
  });

  it('a passada do cron calcula, grava no D1, e a página lê', async () => {
    const db = /** @type {any} */ (env).CONSENT_DB;
    for (const c of ['CREATE TABLE IF NOT EXISTS galeria_snapshot (chave TEXT PRIMARY KEY, slug TEXT NOT NULL, ctx TEXT NOT NULL, hash TEXT NOT NULL, em TEXT NOT NULL, dados TEXT NOT NULL)', "CREATE TABLE IF NOT EXISTS foto_previa (chave TEXT PRIMARY KEY, lista TEXT NOT NULL DEFAULT '', dados TEXT NOT NULL DEFAULT '{}')"]) await db.prepare(c).run();
    await db.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').bind('PASTA_PREVIA', 'festa', 'x', 'h1', '2027-01-01T00:00:00Z', JSON.stringify({ secoes: [{ fotos: [['FOTO_UM_0000001'], ['FOTO_DOIS_00001']] }] })).run();
    const google = /** @type {any} */ (async () => new Response(PNG));
    expect(await previasDoCron({ CONSENT_DB: db }, google)).toEqual({ feitas: 2, faltam: 0 });
    expect(await previasDoCron({ CONSENT_DB: db }, google)).toBe(null);
    esquecePrevias();
    const m = await previasDaPasta({ CONSENT_DB: db }, 'PASTA_PREVIA');
    expect(Object.keys(m)).toEqual(['FOTO_UM_0000001', 'FOTO_DOIS_00001']);
    expect(globalThis.atob(m.FOTO_UM_0000001).length).toBeGreaterThan(15);
  });
});
