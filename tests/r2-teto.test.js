// O teto do R2 (src/r2-limite.js): a medição soma o bucket INTEIRO, e o healthz
// avisa a partir de 90%. Os dois quebram sem sintoma até a conta chegar.
import { describe, it, expect, beforeEach } from 'vitest';
import { handleHealthz } from '../src/index.js';
import { medeUsoDoR2, limpaMemoDoR2 } from '../src/r2-limite.js';
import { r2Falso } from './helpers/r2.js';

const GB = 1024 ** 3;
const kv = (/** @type {Record<string, string>} */ inicial = {}) => {
  const m = new Map(Object.entries({ events: '[]', ...inicial }));
  return { async get(/** @type {string} */ k) { return m.get(k) ?? null; }, async put(/** @type {string} */ k, /** @type {string} */ v) { m.set(k, v); }, async delete() {}, async list() { return { keys: [], list_complete: true }; } };
};
beforeEach(() => limpaMemoDoR2());

describe('a medição', () => {
  it('soma todas as páginas do bucket, não só as primeiras 1.000 chaves', async () => {
    const r2 = r2Falso(Object.fromEntries(Array.from({ length: 2500 }, (_, i) => [`w/F${i}/350.webp`, 'ab'])));
    expect(await medeUsoDoR2({ FOTOS_R2: r2, FOTOS: kv() })).toMatchObject({ objetos: 2500, bytes: 5000 });
  });
});

describe('o aviso no healthz', () => {
  const problemas = async (/** @type {number} */ gb) => {
    limpaMemoDoR2();
    const env = /** @type {any} */ ({ R2_LIMITE_GB: '100', FOTOS_R2: r2Falso(), FOTOS: kv({ 'r2:uso': JSON.stringify({ bytes: gb * GB, objetos: 1, em: Date.now() }) }) });
    const corpo = await (await handleHealthz(new Request('https://fotos.lucafchala.com/api/healthz'), env)).json();
    return /** @type {string[]} */ (corpo.selftest.problems).filter(p => p.startsWith('R2 em'));
  };

  it('a 89% não avisa; a 91% avisa; cheio, diz que as cópias pararam', async () => {
    expect(await problemas(89)).toEqual([]);
    expect(await problemas(91)).toEqual(['R2 em 91 GB de 100 GB (teto R2_LIMITE_GB)']);
    expect((await problemas(100))[0]).toContain('cheio, cópias paradas');
  });
});
