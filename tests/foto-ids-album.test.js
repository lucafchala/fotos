// Os ids do álbum na memória do isolate (01/12/2026, src/snapshot.js): os
// caminhos em que o conjunto NÃO serve e a conferência segue pela consulta
// exata de antes.
import { describe, it, expect, beforeEach } from 'vitest';
import { fotoNoSnapshot, limpaMemoDoAlbum, semeiaVooDoAlbum } from '../src/snapshot.js';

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
    // Leitura do álbum, consulta exata e a das pastas que saíram dele.
    expect(db.sqls.length).toBe(3);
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
    // O primeiro saiu da memória quando ela recomeçou: perguntar de novo relê.
    expect(await fotoNoSnapshot(env, 'album-0', 'FOTO_000000001')).toBe(true);
    expect(db.sqls.length).toBe(26);
  });
});

// Lançamento do Entre Nós (08/12/2026): a leitura em voo era de um pedido que
// já tinha acabado (miniatura cancelada no meio). O Workers rejeita essa
// promessa em quem a espera, ela nunca mais resolve, e o isolate passava a
// devolver 503 em TODA foto do álbum ("Foto indisponível agora").
describe('leitura em voo de um pedido que já acabou', () => {
  const MSG = 'This promise was created by a request that has since ended, so it can never settle. With the handle_cross_request_promise_resolution compatibility flag, a promise can only settle in the request that created it, and settling it after that request ends is dropped.';
  const morta = () => { const p = Promise.reject(new Error(MSG)); p.catch(() => {}); return p; };

  it('relê no próprio pedido e confere a foto', async () => {
    const db = d1({ dados: [{ dados: '"FOTO_000000001"' }] });
    semeiaVooDoAlbum('festa', morta());
    expect(await fotoNoSnapshot(/** @type {any} */ ({ CONSENT_DB: db }), 'festa', 'FOTO_000000001')).toBe(true);
    expect(db.sqls.filter(s => s.startsWith('SELECT dados')).length).toBe(1);
  });

  it('a promessa morta não fica guardada: os pedidos seguintes não a encontram', async () => {
    const db = d1({ dados: [{ dados: '"FOTO_000000001" "FOTO_000000002"' }] });
    const env = /** @type {any} */ ({ CONSENT_DB: db });
    semeiaVooDoAlbum('festa', morta());
    expect(await fotoNoSnapshot(env, 'festa', 'FOTO_000000001')).toBe(true);
    expect(await fotoNoSnapshot(env, 'festa', 'FOTO_000000002')).toBe(true);
    expect(db.sqls.filter(s => s.startsWith('SELECT dados')).length).toBe(1);
  });

  it('vários pedidos esperando a mesma promessa morta: todos conferem', async () => {
    const db = d1({ dados: [{ dados: '"FOTO_000000001"' }] });
    const env = /** @type {any} */ ({ CONSENT_DB: db });
    semeiaVooDoAlbum('festa', morta());
    const r = await Promise.all(Array.from({ length: 5 }, () => fotoNoSnapshot(env, 'festa', 'FOTO_000000001')));
    expect(r).toEqual([true, true, true, true, true]);
  });

  it('outro erro na promessa em voo: a consulta exata decide (nunca lança)', async () => {
    const db = d1({ tem: 1 });
    const p = Promise.reject(new Error('estranho')); p.catch(() => {});
    semeiaVooDoAlbum('festa', p);
    expect(await fotoNoSnapshot(/** @type {any} */ ({ CONSENT_DB: db }), 'festa', 'FOTO_000000001')).toBe(true);
  });

  it('erro síncrono do D1 não deixa leitura pendurada', async () => {
    let n = 0;
    const db = { sqls: /** @type {string[]} */ ([]), prepare(/** @type {string} */ sql) {
      this.sqls.push(sql);
      if (sql.startsWith('SELECT dados') && ++n === 1) throw new Error('D1 fora');
      return { bind() { return this; }, async all() { return sql.startsWith('SELECT dados') ? { results: [{ dados: '"FOTO_000000001"' }] } : { results: [] }; } };
    } };
    const env = /** @type {any} */ ({ CONSENT_DB: db });
    await fotoNoSnapshot(env, 'festa', 'FOTO_000000001');
    expect(await fotoNoSnapshot(env, 'festa', 'FOTO_000000001')).toBe(true);
    expect(db.sqls.filter(s => s.startsWith('SELECT dados')).length).toBe(2);
  });
});
