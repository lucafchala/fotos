// Faixa de fotos da página do projeto (#249), escolhidas à mão pelo dono:
//  1. o endpoint só atende o dono logado (visitante: 401), grava na ordem da
//     marcação, sem repetir, com teto, e "limpar" esvazia;
//  2. a sanitização (ids válidos, teto, duplicatas) vale no PUT e no restore,
//     e o campo está no DEFAULT_EVENT;
//  3. a página do projeto mostra a faixa só quando há fotos marcadas e a
//     galeria é pública, nunca com foto oculta;
//  4. a galeria entrega a lista (e o botão) só ao dono.
import { entreTags } from './helpers/trechos.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker, { sanitizeRestoredEvent, normalizeEventFields } from '../src/index.js';
import { normalizaFaixa } from '../src/drive.js';
import { saveEvents, getEvents } from '../src/projetos.js';
import { DEFAULT_EVENT, FAIXA_MAX_FOTOS } from '../src/config.js';
import { withDurableObjects } from './helpers/do.js';
import { eventHTML } from '../src/ui/event.js';
import { GALERIA_JS } from '../src/ui/galeria-js.js';
import { galeriaHTML } from '../src/ui/galeria.js';

const SITE = 'https://fotos.lucafchala.com';
const TOKEN = 'e'.repeat(64);
const id = (/** @type {number} */ n) => `FOTO_${String(n).padStart(6, '0')}_X`;
const EVENTO = { id: '1', slug: 'festa', title: 'Festa', accessType: 'public', driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001' };

function fakeKV(/** @type {Record<string, string>} */ inicial = {}) {
  const store = new Map(Object.entries(inicial));
  return {
    async get(/** @type {string} */ k) { return store.has(k) ? store.get(k) : null; },
    async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); },
    async delete(/** @type {string} */ k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true, cursor: null }; },
  };
}
/** @type {any} */ let env;
beforeEach(async () => {
  env = withDurableObjects({ FOTOS: fakeKV({ [`admin_session:${TOKEN}`]: JSON.stringify({ createdAt: Date.now() }) }), SIGNING_SECRET: 's'.repeat(48) });
  await saveEvents(env, [structuredClone(EVENTO)]);
});
afterEach(() => { vi.restoreAllMocks(); });

const post = (/** @type {any} */ json, dono = true) => worker.fetch(new Request(`${SITE}/api/galeria/faixa`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(dono ? { Cookie: `__Host-session=${TOKEN}` } : {}) }, body: JSON.stringify(json),
}), env, { waitUntil() {} });
const faixaSalva = async () => ((await getEvents(env)).find(e => e.slug === 'festa') || {}).faixaFotos;

describe('POST /api/galeria/faixa', () => {
  it('visitante recebe 401 e nada é gravado', async () => {
    expect((await post({ slug: 'festa', foto: id(1), on: true }, false)).status).toBe(401);
    expect(await faixaSalva()).toBeUndefined();
  });

  it('marca na ordem, não repete, desmarca e limpa', async () => {
    await post({ slug: 'festa', foto: id(2), on: true });
    await post({ slug: 'festa', foto: id(1), on: true });
    const r = await post({ slug: 'festa', foto: id(2), on: true });
    expect(await r.json()).toEqual({ faixa: [id(2), id(1)], revs: expect.any(Object) });
    await post({ slug: 'festa', foto: id(3), on: true });
    expect(await (await post({ slug: 'festa', foto: id(2), on: false })).json()).toEqual({ faixa: [id(1), id(3)], revs: expect.any(Object) });
    expect(await faixaSalva()).toEqual([id(1), id(3)]);
    expect(await (await post({ slug: 'festa', limpar: true })).json()).toEqual({ faixa: [], revs: expect.any(Object) });
    expect(await faixaSalva()).toEqual([]);
  });

  it('recusa foto inválida, projeto inexistente e passar do teto', async () => {
    expect((await post({ slug: 'festa', foto: 'x/../y', on: true })).status).toBe(400);
    expect((await post({ slug: 'festa', on: true })).status).toBe(400);
    expect((await post({ slug: 'nao-existe', foto: id(1), on: true })).status).toBe(404);
    for (let i = 0; i < FAIXA_MAX_FOTOS; i++) expect((await post({ slug: 'festa', foto: id(i), on: true })).status).toBe(200);
    expect((await post({ slug: 'festa', foto: id(99), on: true })).status).toBe(400);
    expect((await faixaSalva())?.length).toBe(FAIXA_MAX_FOTOS);
    expect((await post({ slug: 'festa', foto: id(0), on: false })).status).toBe(200);
  });
});

describe('sanitização', () => {
  it('normalizaFaixa: só ids válidos, sem repetição, na ordem, até o teto', () => {
    expect(normalizaFaixa('x')).toEqual([]);
    expect(normalizaFaixa([id(2), 5, '../x', id(1), id(2), '<b>'])).toEqual([id(2), id(1)]);
    expect(normalizaFaixa(Array.from({ length: 60 }, (_, i) => id(i))).length).toBe(FAIXA_MAX_FOTOS);
  });

  it('está no DEFAULT_EVENT, passa pelo PUT e pelo restore saneada', () => {
    expect(DEFAULT_EVENT.faixaFotos).toEqual([]);
    const cats = /** @type {any} */ ([]);
    expect(normalizeEventFields({ faixaFotos: [id(1), 'lixo', id(1)] }, DEFAULT_EVENT, cats).faixaFotos).toEqual([id(1)]);
    expect(normalizeEventFields({}, { ...DEFAULT_EVENT, faixaFotos: [id(4)] }, cats).faixaFotos).toEqual([id(4)]);
    expect(sanitizeRestoredEvent({ id: '1', slug: 'festa', faixaFotos: [id(3), 7, id(3)] }).faixaFotos).toEqual([id(3)]);
  });
});

describe('página do projeto', () => {
  const pagina = (/** @type {any} */ extra) => eventHTML({ ...EVENTO, date: '2026-01-01', photos: ['https://lh3.googleusercontent.com/d/CAPA0000000001'], ...extra }, '2026', null, 'N', 'dn', 'ft');

  it('sem fotos na faixa, nada muda', () => {
    expect(pagina({})).not.toContain('class="faixa"');
    expect(pagina({ faixaFotos: [] })).not.toContain('faixa-lista"');
  });

  it('com fotos: miniaturas com tamanho fixo, lazy, levando à galeria naquela foto', () => {
    const h = pagina({ faixaFotos: [id(1), id(2)] });
    expect(h).toContain('class="faixa"');
    expect(h).toContain(`href="/galeria/festa?foto=${id(1)}"`);
    expect(h).toContain(`src="https://lh3.googleusercontent.com/d/${id(2)}=w240-h240-c" width="120" height="120" alt="" loading="lazy"`);
  });

  it('nunca mostra foto oculta, nem em projeto restrito', () => {
    const h = pagina({ faixaFotos: [id(1), id(2)], fotosOcultas: [id(1)] });
    expect(h).not.toContain(`foto=${id(1)}`);
    expect(h).toContain(`foto=${id(2)}`);
    expect(pagina({ faixaFotos: [id(1)], accessType: 'private' })).not.toContain('class="faixa"');
  });
});

describe('galeria', () => {
  const listagem = { secoes: [{ nome: '', fotos: [[id(1), 'a.jpg', 3000, 2000]] }], total: 1, atualizadoEm: Date.now() };
  const gal = (/** @type {boolean} */ dono) => galeriaHTML({ event: /** @type {any} */ ({ ...EVENTO, faixaFotos: [id(1)] }), listagem: /** @type {any} */ (listagem), erro: null, nonce: 'N', dono });
  const dados = (/** @type {string} */ h) => JSON.parse(entreTags(h, 'id="g-dados"', '</script') || '{}');

  it('o dono recebe a faixa e o botão; o visitante, nada', () => {
    expect(dados(gal(true)).faixa).toEqual([id(1)]);
    // O botão nasce no script da galeria, só quando ela é a do dono.
    expect(GALERIA_JS.texto).toMatch(/if \(D\.dono\) \{[\s\S]{0,300}name: 'g-faixa'/);
    expect(dados(gal(false)).faixa).toEqual([]);
    expect(gal(false)).not.toContain(id(1) + '"]');
  });
});
