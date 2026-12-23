// Achados da revisão nos arquivos entregues e nos avisos: MPF no JPEG baixado,
// corte de emoji no nome, período do e-mail de sumidas e lista cortada.

import { describe, it, expect, vi } from 'vitest';
import { comDataDoDownload } from '../src/data-download.js';
import { nomeAmigavel } from '../src/nomes.js';
import { gravaSnapshot, lerSnapshot, fotosDaListagem } from '../src/snapshot.js';
import { retomaSumidas } from '../src/sumiram.js';
import { contentDisposition } from '../src/respostas.js';
import { d1Sqlite } from './helpers/d1.js';
import { withDurableObjects } from './helpers/do.js';

const b = (/** @type {string} */ t) => [...Buffer.from(t, 'latin1')];
const seg = (/** @type {number} */ marca, /** @type {number[]} */ corpo) => [0xff, marca, (corpo.length + 2) >> 8, (corpo.length + 2) & 255, ...corpo];

describe('JPEG com imagens múltiplas (MPF)', () => {
  const exif = seg(0xe1, [...b('Exif\0\0II*\0\x08\0\0\0'), 1, 0, 0x32, 1, 2, 0, 20, 0, 0, 0, 26, 0, 0, 0, 0, 0, 0, 0, ...b('2025:06:14 21:03:11\0')]);
  const resto = [0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9];
  const baixa = async (/** @type {number[]} */ bytes) => {
    const r = await comDataDoDownload(/** @type {any} */ (new Response(new Uint8Array(bytes)).body), new Date('2026-12-01T12:00:00Z'));
    return { extra: r.extra, n: (await new Response(r.corpo).arrayBuffer()).byteLength };
  };
  it('não ganha comentário (nada muda de posição)', async () => {
    const com = [0xff, 0xd8, ...exif, ...seg(0xe2, b('MPF\0MM\0*')), ...resto];
    expect(await baixa(com)).toEqual({ extra: 0, n: com.length });
    expect((await baixa([0xff, 0xd8, ...exif, ...resto])).extra).toBeGreaterThan(0);
  });
});

describe('emoji no corte do nome', () => {
  it('nunca deixa meio caractere', () => {
    for (let n = 1; n < 200; n++) {
      const l = /** @type {any} */ ({ secoes: [{ nome: `${'a'.repeat(n)}🎉 festa`, fotos: [['X'.repeat(20), 1, 1, 'a.jpg', 1, 0, 20250601101010]] }], aut: ['Mag'] });
      const nome = nomeAmigavel(l, { titulo: 'T' }, 'X'.repeat(20), 'a.jpg') || '';
      expect(() => contentDisposition(nome)).not.toThrow();
    }
  });
});

const lista = (/** @type {string[]} */ ids, truncada = false) => ({ v: 3, em: new Date().toISOString(), truncada, aut: ['Mag'], secoes: [{ nome: '', caminho: '', fotos: ids.map(id => [id, 1, 1, `${id}.jpg`, 1, 0, 0]) }] });

describe('lista cortada por cima de uma completa', () => {
  it('guarda o que ficou de fora, e a lista completa seguinte ainda vê o que sumiu', async () => {
    const env = { CONSENT_DB: d1Sqlite() };
    /** @type {string[][]} */
    const vistas = [];
    const grava = (/** @type {any} */ d) => gravaSnapshot(env, 'PASTA_0000001', 'ctx', d, { slug: 'festa', aoMudar: async a => { vistas.push(fotosDaListagem(a).map(x => x.f[0]).sort()); } });
    const guardadas = async () => fotosDaListagem(JSON.parse(/** @type {any} */ (await lerSnapshot(env, 'PASTA_0000001', 'ctx')).dados)).map(x => x.f[0]).sort();
    await grava(lista(['A', 'B', 'C']));
    await grava(lista(['A', 'N'], true));
    expect(await guardadas()).toEqual(['A', 'B', 'C', 'N']);
    await grava(lista(['A', 'N', 'O'], true));
    expect(await guardadas()).toEqual(['A', 'B', 'C', 'N', 'O']);
    await grava(lista(['A', 'N', 'O']));
    expect(vistas.at(-1)).toEqual(['A', 'B', 'C', 'N', 'O']);
    expect(await guardadas()).toEqual(['A', 'N', 'O']);
  });
});

describe('e-mail de fotos sumidas', () => {
  it('o período vai do começo mais antigo ao fim mais novo, mesmo virando o mês', async () => {
    /** @type {any[]} */
    const emails = [];
    vi.stubGlobal('fetch', async (/** @type {any} */ u, /** @type {any} */ init) => {
      if (String(u).includes('resend')) { emails.push(JSON.parse(init.body)); return Response.json({ id: 'm' }); }
      return new Response('{}', { status: 404 });
    });
    const env = withDurableObjects({ CONSENT_DB: d1Sqlite(), GOOGLE_DRIVE_API_KEY: 'k', RESEND_API_KEY: 'r', ADMIN_EMAIL: 'd@example.com' });
    const q = env.CONSENT_DB.sqlite.prepare("INSERT INTO galeria_sumidas_pendentes (slug, foto_id, nome, autor, capitulo, secao, captura, rk, de, ate, desde) VALUES ('festa', ?, 'a.jpg', 'Mag', '', '', '', '', ?, ?, ?)");
    q.run('FOTO_000001_X', '2026-11-30T12:00:00.000Z', '2026-11-30T13:00:00.000Z', '2026-11-30T13:00:00.000Z');
    q.run('FOTO_000002_X', '2026-12-01T12:00:00.000Z', '2026-12-01T13:00:00.000Z', '2026-12-01T13:00:00.000Z');
    await retomaSumidas(env, [{ slug: 'festa', title: 'Festa' }]);
    vi.unstubAllGlobals();
    expect(emails[0].html).toMatch(/Sumiu entre 30\/11\/2026.* e 01\/12\/2026/);
  });
});
