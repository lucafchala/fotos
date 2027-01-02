/* global atob */
import { env } from 'cloudflare:test';
import { describe, it, expect, beforeAll } from 'vitest';
import m3 from '../../migrations/0003_galeria_snapshot.sql?raw';
import m10 from '../../migrations/0010_foto_previa.sql?raw';
import { esqueceMosaicos, fotosParaMosaico, guardaMosaico, limpaMosaicos, pedacoDoMosaico } from '../../src/mosaico.js';
import { niveis } from '../../src/mosaico-regras.js';
import { previasDoCron } from '../../src/previa-borrada.js';
import { saveEvents } from '../../src/projetos.js';

// O mosaico da turma e as cores das fotos no runtime de verdade, no tamanho do álbum: a lista de
// 12.500 fotos sai do D1 com todas assinadas, o R2 devolve só o trecho de cada ladrilho, e o cron
// lê um PNG com o DecompressionStream do workerd.

const PASTAS = 25, POR_PASTA = 500, id = (/** @type {number} */ p, /** @type {number} */ i) => `FOTO_${String(p).padStart(2, '0')}_${String(i).padStart(5, '0')}_${'A'.repeat(18)}`;
const comandos = (/** @type {string} */ sql) => sql.replace(/--.*$/gm, '').split(';').map(s => s.trim()).filter(Boolean);
const lista = (/** @type {string[]} */ ids) => JSON.stringify({ secoes: [{ fotos: ids.map(x => [x, 6000, 4000, 'IMG_0001.jpg', 9000000]) }] });
const EV = { id: '1', slug: 'turma', title: 'Turma', accessType: 'public', visible: true };

beforeAll(async () => {
  const db = env.CONSENT_DB;
  for (const s of [...comandos(m3), ...comandos(m10)]) await db.prepare(s).run();
  for (let p = 0; p < PASTAS; p++) {
    const ids = Array.from({ length: POR_PASTA }, (_, i) => id(p, i));
    await db.batch([
      db.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').bind(`PASTA_${p}`, 'turma', 'x', `h${p}`, '2027-01-01T00:00:00Z', lista(ids)),
      db.prepare('INSERT INTO foto_previa VALUES (?,?,?)').bind(`PASTA_${p}`, `h${p}`, JSON.stringify(Object.fromEntries(ids.map(x => [x, '2fcZFIB3iId/h3iJh4aIYJ2V8g'])))),
    ]);
  }
});

describe('mosaico da turma no workerd', () => {
  it('a lista do álbum inteiro: 12.500 fotos, cada uma com o evento, as cores e a assinatura', async () => {
    const pastas = new Map(Array.from({ length: PASTAS }, (_, p) => /** @type {[string, [string, string]]} */ ([`PASTA_${p}`, [`evento-${p}`, `Evento ${p}`]])));
    const r = /** @type {any} */ (await fotosParaMosaico({ ...env, SIGNING_SECRET: 'segredo-de-teste-com-tamanho-bom-32' }, EV, pastas));
    expect([r.fotos.length, r.semPrevia, r.eventos.length]).toEqual([PASTAS * POR_PASTA, 0, PASTAS]);
    expect(new Set(r.fotos.map((/** @type {any} */ f) => f[4])).size).toBe(PASTAS * POR_PASTA);
    expect(r.fotos[7][4]).toMatch(/^turma\.[\w-]{8}$/);
  }, 30_000);

  it('o R2 devolve o trecho de cada ladrilho, e a faxina apaga só o da foto oculta', async () => {
    const ns = niveis(24, 24), tamanhos = ns.flatMap(n => Array.from({ length: n.nx * n.ny }, (_, i) => 1000 + i)), ids = Array.from({ length: 300 }, (_, i) => id(0, i));
    const pacote = new Uint8Array(tamanhos.reduce((s, n) => s + n, 0) + 30);
    let b = 0;
    tamanhos.forEach((n, i) => { pacote.fill(i + 1, b, b + n); b += n; });
    pacote.fill(250, b);
    const quais = { fotos: ids.map(x => /** @type {[string, number]} */ ([x, 0])), eventos: /** @type {[string, string][]} */ ([['', 'Turma']]), celas: Array.from({ length: 576 }, (_, i) => i % 300), tamanhos, cartao: 10, mini: 10, alvo: 10, tipoDoAlvo: 'image/jpeg' };
    await env.FOTOS.put('r2:uso', JSON.stringify({ bytes: 1, em: Date.now() }));
    const info = await guardaMosaico(env, 'turma', { colunas: 24, linhas: 24, fotos: 300, vezes: 2, tipo: 'image/webp' }, quais, pacote);
    const ev = /** @type {any} */ ({ ...EV, mosaico: info }), ult = ns.length - 1, primeiro = ns.slice(0, ult).reduce((s, n) => s + n.nx * n.ny, 0);
    const le = async (/** @type {any} */ e, /** @type {string} */ nome) => { const p = await pedacoDoMosaico({ ...env, CONSENT_DB: undefined }, e, e.mosaico.v, nome); return p && new Uint8Array(await new Response(p.corpo).arrayBuffer()); };
    const um = /** @type {Uint8Array} */ (await le(ev, `${ult}-2-1`)), i = primeiro + ns[ult].nx + 2;
    expect([um.length, new Set(um)]).toEqual([tamanhos[i], new Set([i + 1])]);
    expect([...new Set(await le(ev, 'cartao'))]).toEqual([250]);

    const oculta = { ...ev, fotosOcultas: [ids[0]] };
    await saveEvents(env, [oculta]);
    expect(await limpaMosaicos(env)).toBe(1);
    esqueceMosaicos();
    const o = /** @type {any} */ (await /** @type {any} */ (env.FOTOS_R2).get(`mosaico/turma/${ev.mosaico.v}.pacote`)), guardado = new Uint8Array(await o.arrayBuffer());
    expect([guardado.length, new Set(guardado.subarray(tamanhos.slice(0, primeiro).reduce((s, n) => s + n, 0)).subarray(0, tamanhos[primeiro]))]).toEqual([pacote.length, new Set([0])]);
    expect([await le({ ...ev, fotosOcultas: [] }, `${ult}-0-0`), (await le(oculta, `${ult}-2-1`))?.length]).toEqual([null, tamanhos[i]]);
  }, 30_000);

  it('as cores de uma foto, a partir do PNG do Google', async () => {
    await env.CONSENT_DB.prepare("INSERT INTO galeria_snapshot VALUES ('PASTA_NOVA','turma','x','hn','2027-01-02T00:00:00Z',?)").bind(lista(['FOTO_NOVA_00001'])).run();
    // 2 x 2: vermelho, verde, azul e branco.
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGP4z8DAAMIM/4EAAB/uBfsL2WiLAAAAAElFTkSuQmCC'), c => c.charCodeAt(0));
    const r = await previasDoCron(env, /** @type {any} */ (async () => new Response(png)));
    const dados = JSON.parse(String((await env.CONSENT_DB.prepare("SELECT dados FROM foto_previa WHERE chave = 'PASTA_NOVA'").first())?.dados));
    expect([r, dados.FOTO_NOVA_00001[0] !== '!']).toEqual([{ feitas: 1, faltam: 0 }, true]);
  });
});
