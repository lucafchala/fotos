import { env, SELF } from 'cloudflare:test';
import { describe, it, expect, beforeAll } from 'vitest';
import m5 from '../../migrations/0005_busca_foto.sql?raw';
import { buscaNasFotos, termosDaBusca } from '../../src/busca.js';

// A busca nas fotos contra o D1 de VERDADE (v5.2.4, revisão de 29/11/2026).
//
// O D1 recusa um padrão de LIKE com mais de 50 bytes ("LIKE or GLOB pattern
// too complex"; developers.cloudflare.com/d1/platform/limits). A busca montava
// `% termo %` para cada termo, e um termo aceita até 120 caracteres: uma
// palavra de 47 ou mais, digitada por qualquer visitante, virava 503 e
// marcava "busca nas fotos falhou" no /api/healthz. A suíte `unit` não vê isso,
// porque o SQLite do Node tem o limite padrão (50.000 bytes).

const SITE = 'https://fotos.lucafchala.com';
const SLUG = 'busca-limite';
const F = (/** @type {number} */ n) => `FOTO_${String(n).padStart(6, '0')}_AB`;
const LONGA = 'a'.repeat(60);
// Tira os comentários antes de separar: um deles tem ponto e vírgula.
const comandos = (/** @type {string} */ sql) => sql.replace(/--.*$/gm, '').split(';').map(s => s.trim()).filter(Boolean);

beforeAll(async () => {
  const db = env.CONSENT_DB;
  for (const s of comandos(m5)) await db.prepare(s).run();
  const linha = db.prepare('INSERT OR REPLACE INTO busca_foto (slug, foto, cap, texto, coisas, em) VALUES (?, ?, ?, ?, ?, ?)');
  await db.batch([
    linha.bind(SLUG, F(1), '', `10 ${LONGA}`, 'bola ball', '2026-11-29T00:00:00Z'),
    linha.bind(SLUG, F(2), '', '100', 'bola ball', '2026-11-29T00:00:00Z'),
    linha.bind(SLUG, F(3), '', '', 'bolo cake', '2026-11-29T00:00:00Z'),
  ]);
  await env.FOTOS.put('events', JSON.stringify([{ id: '1', slug: SLUG, title: 'Busca', accessType: 'public', buscaTexto: true, visible: true, driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001', fotosOcultas: [] }]));
});

describe('busca nas fotos no D1 de verdade', () => {
  it('o limite existe: o D1 recusa um padrão de LIKE de 51 bytes', async () => {
    const tenta = (/** @type {number} */ n) => env.CONSENT_DB.prepare('SELECT 1 WHERE ? LIKE ?').bind('x', `%${'a'.repeat(n - 2)}%`).all();
    await expect(tenta(50)).resolves.toBeTruthy();
    await expect(tenta(51)).rejects.toThrow(/pattern too complex/);
  });

  it('um termo de 60 letras não quebra a consulta, e acha a foto que tem a palavra', async () => {
    const termos = termosDaBusca(`bola ${LONGA}`);
    expect(termos).toEqual(['bola', LONGA]);
    expect(await buscaNasFotos(env.CONSENT_DB, SLUG, termos, new Set())).toEqual([{ cap: '', id: F(1) }]);
  });

  it('a busca segue de palavra inteira, com todos os termos', async () => {
    const acha = async (/** @type {string} */ q) => (await buscaNasFotos(env.CONSENT_DB, SLUG, termosDaBusca(q), new Set())).map(r => r.id).sort();
    expect(await acha('10')).toEqual([F(1)]);
    expect(await acha('bola')).toEqual([F(1), F(2)]);
    expect(await acha('bola 100')).toEqual([F(2)]);
    expect(await acha('bol')).toEqual([]);
    expect(await acha('Bolo')).toEqual([F(3)]);
  });

  it('GET /api/busca com uma palavra de 60 letras: 200, não 503', async () => {
    const res = await SELF.fetch(`${SITE}/api/busca?slug=${SLUG}&q=${LONGA}`, { headers: { 'CF-Connecting-IP': '203.0.113.9' } });
    const corpo = /** @type {any} */ (await res.json());
    expect(res.status, JSON.stringify(corpo)).toBe(200);
    expect(corpo.resultados.map((/** @type {any} */ r) => r.id)).toEqual([F(1)]);
  });
});
