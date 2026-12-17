// A lista de e-mails do controle de acesso no D1: leitura tolerante a lixo,
// gravação vazia vira DELETE, e as bordas "<(" ">)" saem sem regex (CodeQL).
import { describe, it, expect } from 'vitest';
import { leListaDeEmails, gravaListaDeEmails, normalizaListaDeEmails } from '../src/controle.js';

/** Um D1 de mentira que guarda o SQL e devolve `linha` no first(). @param {any} linha */
function d1(linha) {
  /** @type {{ sql: string, args: unknown[] }[]} */
  const feitos = [];
  const db = {
    prepare(/** @type {string} */ sql) {
      return {
        bind(/** @type {unknown[]} */ ...args) {
          feitos.push({ sql, args });
          return { first: async () => linha, run: async () => ({ success: true }) };
        },
      };
    },
  };
  return { db: /** @type {any} */ (db), feitos };
}

describe('lista de e-mails do controle (D1)', () => {
  it('sem linha, JSON quebrado ou que não é lista: lista vazia', async () => {
    expect(await leListaDeEmails(d1(null).db, 'p')).toEqual([]);
    expect(await leListaDeEmails(d1({ entradas: '{quebrado' }).db, 'p')).toEqual([]);
    expect(await leListaDeEmails(d1({ entradas: '{"k":"a"}' }).db, 'p')).toEqual([]);
  });

  it('descarta itens sem k e t de texto', async () => {
    const entradas = JSON.stringify([{ k: 'a@x.com.br', t: 'a@x.com.br' }, { k: 1, t: 'b' }, null]);
    expect(await leListaDeEmails(d1({ entradas }).db, 'p')).toEqual([{ k: 'a@x.com.br', t: 'a@x.com.br' }]);
  });

  it('gravar a lista vazia apaga a linha do projeto', async () => {
    const { db, feitos } = d1(null);
    await gravaListaDeEmails(db, 'p', []);
    expect(feitos).toHaveLength(1);
    expect(feitos[0].sql).toMatch(/^DELETE FROM controle_email/);
    expect(feitos[0].args).toEqual(['p']);
  });

  it('gravar uma lista faz upsert com o JSON', async () => {
    const { db, feitos } = d1(null);
    await gravaListaDeEmails(db, 'p', [{ k: 'a@x.com.br', t: 'a@x.com.br' }]);
    expect(feitos[0].sql).toMatch(/^INSERT INTO controle_email/);
    expect(feitos[0].args[1]).toBe('[{"k":"a@x.com.br","t":"a@x.com.br"}]');
  });

  it('endereço colado com "<>" ou "()" perde só as bordas', () => {
    const r = normalizaListaDeEmails('<ana@escola.com.br>, (bia@escola.com.br)');
    expect(r.ok).toBe(true);
    expect(r.ok && r.entradas.map(e => e.t)).toEqual(['ana@escola.com.br', 'bia@escola.com.br']);
  });
});
