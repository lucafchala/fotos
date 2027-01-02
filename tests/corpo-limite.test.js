// Teto do corpo de cada pedido (v5.2.2, revisão de 29/11/2026).
//
// Antes, só a parte de envio conferia tamanho, e só pelo Content-Length:
// `readJsonBody` chamava `request.json()` direto, e login, suporte, CSP e
// editora liam `text()`/`formData()` inteiros. Um POST anônimo de dezenas de
// MB em /api/drive-link era lido e interpretado na memória do isolate (128 MB,
// dividida com os pedidos que ele atende ao mesmo tempo). Sem Content-Length
// (corpo em partes), nem a parte de envio tinha teto.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { lerCorpo, lerTexto, lerFormulario, CorpoGrandeDemais } from '../src/corpo.js';
import { saveEvents } from '../src/projetos.js';
import { CORPO_JSON_MAX, CORPO_FORMULARIO_MAX } from '../src/config.js';
import { withDurableObjects } from './helpers/do.js';

const SITE = 'https://fotos.lucafchala.com';

function fakeKV() {
  const store = new Map();
  return {
    async get(/** @type {string} */ k) { return store.has(k) ? store.get(k) : null; },
    async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); },
    async delete(/** @type {string} */ k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true, cursor: null }; },
  };
}

/** Um corpo em partes (sem Content-Length), que conta quantos pedaços foram lidos. */
function emPartes(/** @type {number} */ pedacos, /** @type {number} */ tamanho) {
  const estado = { lidos: 0, cancelado: false };
  const corpo = new globalThis.ReadableStream({
    pull(c) {
      if (estado.lidos >= pedacos) { c.close(); return; }
      estado.lidos++;
      c.enqueue(new Uint8Array(tamanho).fill(0x20));
    },
    cancel() { estado.cancelado = true; },
  });
  return { corpo, estado };
}

/** @param {BodyInit} body @param {Record<string, string>} [headers] */
function post(caminho, body, headers = {}) {
  return new Request(`${SITE}${caminho}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4', Origin: SITE, ...headers },
    body,
    // @ts-ignore — exigido pelo Node para corpo em ReadableStream
    duplex: 'half',
  });
}

const ctx = () => ({ waitUntil: (/** @type {Promise<unknown>} */ p) => p, passThroughOnException() {} });

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('lerCorpo', () => {
  it('Content-Length acima do teto: recusa sem ler o corpo', async () => {
    const r = post('/x', 'x'.repeat(2000), { 'Content-Length': '2000' });
    await expect(lerCorpo(r, 1000)).rejects.toBeInstanceOf(CorpoGrandeDemais);
    expect(r.bodyUsed).toBe(false);
  });

  it('sem Content-Length: para no primeiro pedaço além do teto e cancela o resto', async () => {
    const { corpo, estado } = emPartes(1000, 64 * 1024); // 64 MB, se lesse tudo
    await expect(lerCorpo(post('/x', corpo), 256 * 1024)).rejects.toBeInstanceOf(CorpoGrandeDemais);
    expect(estado.lidos).toBeLessThanOrEqual(6);
    expect(estado.cancelado).toBe(true);
  });

  it('dentro do teto, com e sem Content-Length, devolve os bytes inteiros', async () => {
    expect(await lerTexto(post('/x', '{"a":1}'), 100)).toBe('{"a":1}');
    const { corpo } = emPartes(3, 10);
    expect((await lerCorpo(post('/x', corpo), 30)).byteLength).toBe(30);
    expect((await lerCorpo(new Request(`${SITE}/x`), 10)).byteLength).toBe(0);
  });

  it('formulário: lê urlencoded com o teto', async () => {
    const fd = await lerFormulario(post('/x', 'nome=Ana&email=a%40b.c', { 'Content-Type': 'application/x-www-form-urlencoded' }), CORPO_FORMULARIO_MAX);
    expect(fd.get('nome')).toBe('Ana');
    expect(fd.get('email')).toBe('a@b.c');
  });
});

describe('o roteador responde 413 a corpo grande demais', () => {
  async function env() {
    const e = withDurableObjects({ FOTOS: fakeKV(), TURNSTILE_SECRET_KEY: 'segredo' });
    await saveEvents(e, [{ id: '1', slug: 'casamento-ana', title: 'Casamento Ana', accessType: 'public', driveUrl: 'https://drive.google.com/drive/folders/ok' }]);
    return e;
  }
  // JSON válido, com o slug certo: o teto é o único motivo para recusar.
  const grande = JSON.stringify({ slug: 'casamento-ana', enchimento: 'x'.repeat(CORPO_JSON_MAX + 1024) });

  it('POST anônimo de 1 MiB+ em /api/drive-link (com Content-Length): 413, sem alerta', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await worker.fetch(post('/api/drive-link', grande, { 'Content-Length': String(grande.length) }), /** @type {any} */ (await env()), /** @type {any} */ (ctx()));
    expect(res.status).toBe(413);
    expect((/** @type {any} */ (await res.json())).error).toMatch(/grande demais/);
    expect(erro).not.toHaveBeenCalled();
  });

  it('o mesmo corpo em partes, sem Content-Length: 413 sem ler tudo', async () => {
    const { corpo, estado } = emPartes(200, 64 * 1024); // 12,5 MiB, se lesse tudo
    const res = await worker.fetch(post('/api/drive-link', corpo), /** @type {any} */ (await env()), /** @type {any} */ (ctx()));
    expect(res.status).toBe(413);
    // O fluxo pede um pedaço adiantado (highWaterMark): o teto mais 2, nunca os 200.
    expect(estado.lidos).toBeLessThanOrEqual(Math.ceil(CORPO_JSON_MAX / (64 * 1024)) + 2);
  });

  it('corpo pequeno segue o caminho de sempre (não é 413)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ success: false })));
    const res = await worker.fetch(post('/api/drive-link', JSON.stringify({ slug: 'casamento-ana' })), /** @type {any} */ (await env()), /** @type {any} */ (ctx()));
    expect(res.status).not.toBe(413);
  });
});

// A regra única: nenhum handler lê o corpo sem passar por lerCorpo. Uma rota
// nova escrita daqui a um ano não pode depender de alguém lembrar do teto.
describe('nenhum código do servidor lê o corpo do pedido sem teto', () => {
  it('request.json/text/formData/arrayBuffer só dentro de lerCorpo (src/corpo.js)', () => {
    const achados = [];
    for (const nome of readdirSync(new URL('../src/', import.meta.url), { recursive: true }).map(String)) {
      if (!nome.endsWith('.js')) continue;
      const linhas = readFileSync(new URL(`../src/${nome}`, import.meta.url), 'utf8').split('\n');
      linhas.forEach((linha, i) => {
        const t = linha.trim();
        if (t.startsWith('//') || t.startsWith('*')) return;
        if (/\b(request|req)(\.clone\(\))?\.(json|text|formData|arrayBuffer|blob)\(\)/.test(linha)) achados.push(`src/${nome}:${i + 1}`);
      });
    }
    expect(achados).toEqual(['src/corpo.js:' + (readFileSync(new URL('../src/corpo.js', import.meta.url), 'utf8').split('\n').findIndex(l => l.includes('await request.arrayBuffer()')) + 1)]);
  });
});
