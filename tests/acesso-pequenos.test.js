// Achados pequenos da revisão de acesso: o tipo no registro do aceite, os
// provedores de e-mail abertos e o que o "sair" do painel limpa.
import { describe, it, expect } from 'vitest';
import worker from '../src/index.js';
import { registraAceite } from '../src/aceite.js';
import { normalizaListaDeEmails } from '../src/controle.js';
import { d1Sqlite } from './helpers/d1.js';

describe('o registro do aceite', () => {
  it('leva o tipo de acesso do projeto, não "public" sempre', async () => {
    const db = d1Sqlite();
    const esperas = /** @type {Promise<any>[]} */ ([]);
    for (const accessType of ['aprovacao', 'family']) {
      registraAceite(new Request('https://fotos.lucafchala.com/x'), /** @type {any} */ ({ CONSENT_DB: db }), /** @type {any} */ ({ waitUntil: (/** @type {Promise<any>} */ p) => esperas.push(p) }),
        /** @type {any} */ ({ slug: accessType, title: 'T', accessType }), { alvo: 'envio', texto: 't', declaracao: null, nome: null, termos: false });
    }
    await Promise.all(esperas);
    const tipos = /** @type {any[]} */ (db.sqlite.prepare('SELECT access_type FROM image_use_consent ORDER BY access_type').all()).map(x => x.access_type);
    expect(tipos).toEqual(['aprovacao', 'family']);
  });
});

describe('domínios de e-mail aberto', () => {
  it.each(['outlook.com.br', 'hotmail.com.br', 'ymail.com', 'mail.com', 'yandex.com', 'tutanota.com', 'hotmail.co.uk', 'yahoo.fr'])('%s não vale como domínio autorizado', dom => {
    expect(normalizaListaDeEmails(`@${dom}`).ok).toBe(false);
  });
  it('o de uma escola ou empresa vale', () => {
    expect(normalizaListaDeEmails('@escola.com.br\n@live.escola.com.br').ok).toBe(true);
  });
});

describe('sair do painel', () => {
  it('limpa o que o navegador guardou, sem "cookies" (valeria para o domínio inteiro)', async () => {
    const res = await worker.fetch(new Request('https://fotos.lucafchala.com/dashboard/logout', { method: 'POST' }),
      /** @type {any} */ ({ FOTOS: { get: async () => null, put: async () => {}, delete: async () => {} } }), /** @type {any} */ ({ waitUntil() {} }));
    expect(res.status).toBe(200);
    expect(res.headers.get('Clear-Site-Data')).toBe('"storage"');
    expect(res.headers.getSetCookie().join('\n')).toContain('__Host-session=;');
  });
});
