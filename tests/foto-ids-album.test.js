// Os ids do álbum na memória do isolate (01/12/2026, src/snapshot.js): os
// caminhos em que o conjunto NÃO serve e a conferência segue pela consulta
// exata de antes.
import { describe, it, expect, beforeEach } from 'vitest';
import { fotoNoSnapshot, limpaMemoDoAlbum } from '../src/snapshot.js';

/** D1 falso: `dados` para a leitura do álbum, `tem` para a consulta exata. */
function d1(/** @type {{ dados?: any[], tem?: number, erroDados?: boolean }} */ o) {
  const sqls = /** @type {string[]} */ ([]);
  return {
    sqls,
    prepare(/** @type {string} */ sql) {
      sqls.push(sql);
      return { bind() { return this; }, async all() {
        if (sql.startsWith('SELECT dados')) { if (o.erroDados) throw new Error('D1 fora'); return { results: o.dados || [] }; }
        return { results: o.tem === undefined ? [] : [{ tem: o.tem }] };
      } };
    },
  };
}

beforeEach(() => limpaMemoDoAlbum());

describe('ids do álbum na memória', () => {
  it('sem linhas: segue pela consulta exata (null = não bloqueia)', async () => {
    const db = d1({ dados: [] });
    expect(await fotoNoSnapshot(/** @type {any} */ ({ CONSENT_DB: db }), 'festa', 'FOTO_000000001')).toBe(null);
    expect(db.sqls.length).toBe(2);
  });

  it('leitura do álbum falhou: a consulta exata decide', async () => {
    const db = d1({ erroDados: true, tem: 1 });
    expect(await fotoNoSnapshot(/** @type {any} */ ({ CONSENT_DB: db }), 'festa', 'FOTO_000000001')).toBe(true);
  });

  it('álbum grande demais para a memória: não guarda, e a consulta exata decide', async () => {
    const enorme = 'x'.repeat(17 * 1024 * 1024);
    const db = d1({ dados: [{ dados: enorme }, { dados: '"FOTO_000000001"' }], tem: 0 });
    expect(await fotoNoSnapshot(/** @type {any} */ ({ CONSENT_DB: db }), 'festa', 'FOTO_000000001')).toBe(false);
  });

  it('linha sem texto não quebra; o id fora do conjunto vai à consulta exata', async () => {
    const db = d1({ dados: [{ dados: null }, { dados: '["FOTO_000000001",1]' }], tem: 0 });
    const env = /** @type {any} */ ({ CONSENT_DB: db });
    expect(await fotoNoSnapshot(env, 'festa', 'FOTO_000000001')).toBe(true);
    expect(await fotoNoSnapshot(env, 'festa', 'FOTO_000000002')).toBe(false);
    expect(db.sqls.filter(s => s.startsWith('SELECT dados')).length).toBe(1);
  });

  it('muitos álbuns: a memória recomeça em vez de crescer', async () => {
    const db = d1({ dados: [{ dados: '"FOTO_000000001"' }] });
    const env = /** @type {any} */ ({ CONSENT_DB: db });
    for (let i = 0; i < 25; i++) expect(await fotoNoSnapshot(env, `album-${i}`, 'FOTO_000000001')).toBe(true);
    expect(db.sqls.length).toBe(25);
  });
});
