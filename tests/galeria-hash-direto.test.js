// Links diretos por hash na galeria de PÁGINA ÚNICA (/galeria/<slug>), como o
// álbum especial já aceita. Quem decide é a presença da função na página, não
// o endereço: #rosto e #busca=<palavra> (e #buscar) só têm onde cair quando a
// busca pelo rosto e a busca nas fotos estão na página; #avisar, #apoiar e
// #enviar não têm função nesta galeria (ela não tem o aviso, o Pix nem a janela
// de envio), então o endereço é ignorado sem erro. Os scripts vêm do mesmo
// indice-comum.js que o álbum usa; este teste prende só o que a página escolhe.

import { describe, it, expect } from 'vitest';
import { galeriaHTML } from '../src/ui/galeria.js';

const RAIZ = 'RAIZHASH_PASTA01';
const EVENTO = { id: '1', slug: 'festa', title: 'Festa', accessType: 'public', buscaRosto: true, buscaTexto: true, driveUrl: `https://drive.google.com/drive/folders/${RAIZ}` };
const LISTAGEM = {
  v: 2, pasta: RAIZ, em: '2026-12-13T03:00:00.000Z', truncada: false, total: 1, videos: 0, outros: 0, rk: {},
  aut: ['Luca F. Chala'],
  secoes: [{ nome: '', caminho: '', fotos: [['FOTO_HASH_000001', 3000, 2000, 'IMG_1.JPG', 1000, 0, 20261212220000]] }],
};

/** @param {Record<string, any>} [o] */
const pagina = (o = {}) => galeriaHTML(/** @type {any} */ ({
  event: { ...EVENTO, ...(o.ev || {}) },
  listagem: LISTAGEM,
  erro: null,
  nonce: 'N',
  dono: false,
  formToken: 'FT',
  rosto: 'rosto' in o ? o.rosto : { token: 'TOK', idx: 7 },
  busca: 'busca' in o ? o.busca : true,
  ...(o.capitulo ? { capitulo: o.capitulo, capituloNome: o.capitulo.nome } : {}),
}));

describe('links diretos por hash na galeria de página única', () => {
  it('com a busca pelo rosto e a busca nas fotos: #rosto, #sair-da-busca, #busca= e #buscar têm função', () => {
    const h = pagina();
    expect(h).toContain('id="rs-abrir"');
    expect(h).toContain('id="bf-form"');
    expect(h).toContain("h !== '#rosto'");
    expect(h).toContain("'#busca='");
    expect(h).toContain("'#buscar'");
  });

  it('sem a busca pelo rosto nem a busca nas fotos: nenhum desses hashes tem onde cair', () => {
    const h = pagina({ rosto: null, busca: false });
    expect(h).not.toContain('id="rs-abrir"');
    expect(h).not.toContain('id="bf-form"');
    expect(h).not.toContain("'#rosto'");
    expect(h).not.toContain("'#busca='");
    expect(h).not.toContain("'#buscar'");
  });

  it('#avisar, #apoiar e #enviar são ignorados: a galeria não tem o aviso, o Pix nem a janela de envio', () => {
    for (const h of [pagina(), pagina({ rosto: null, busca: false })]) {
      expect(h).not.toContain("'#avisar'");
      expect(h).not.toContain('id="apoiar"');
      expect(h).not.toContain("'#enviar'");
      expect(h).not.toContain('id="enviar"');
    }
  });

  it('em capítulo, nenhum hash de busca ou de rosto tem função (a página do capítulo não os tem)', () => {
    const h = pagina({ capitulo: { slug: 'pista', nome: 'Pista', anterior: null, proximo: null } });
    expect(h).not.toContain('id="rs-abrir"');
    expect(h).not.toContain('id="bf-form"');
  });
});
