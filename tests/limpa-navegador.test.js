// Quem sai leva embora o que o site guardou no navegador (6.35.2). O Safari ignora o
// `Clear-Site-Data` de um redirecionamento, e nenhum teste local vê: as fotos achadas pelo
// rosto ficavam no iPhone emprestado. Aqui fica preso o formato da resposta; a limpeza de
// verdade é conferida no Chromium (scripts/verifica-novidades.mjs, item 2).
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import { respondeLimpando, SCRIPT_LIMPA } from '../src/limpa-navegador.js';
import worker from '../src/index.js';

/** @param {string} dir @returns {string[]} */
const arquivos = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? (d.name === 'min' ? [] : arquivos(`${dir}/${d.name}`)) : d.name.endsWith('.js') ? [`${dir}/${d.name}`] : []);
const FONTES = arquivos('src').map(f => ({ f, t: readFileSync(f, 'utf8') }));

describe('a resposta de quem sai', () => {
  it('é uma página comum (200), com a ordem de limpar, os cookies e para onde ir', async () => {
    const r = respondeLimpando('/festa?saiu=1&x="1"', ['a=; Max-Age=0', 'b=; Max-Age=0']);
    expect(r.status).toBe(200);
    expect(r.headers.get('Location')).toBeNull();
    // Sem o cache: com ele, a saída esperava o navegador percorrer tudo o que tem guardado.
    expect(r.headers.get('Clear-Site-Data')).toBe('"storage"');
    expect(r.headers.getSetCookie()).toEqual(['a=; Max-Age=0', 'b=; Max-Age=0']);
    expect(r.headers.get('Cache-Control')).toContain('no-store');
    const corpo = await r.text(), nonce = (corpo.match(/<script nonce="([^"]+)">/) || [])[1];
    expect(r.headers.get('Content-Security-Policy')).toContain(`'nonce-${nonce}'`);
    expect(corpo).toContain('<a id="segue" href="/festa?saiu=1&amp;x=&quot;1&quot;">Continuar</a>');
    // Sem script não há nada guardado, mas a pessoa também segue.
    expect(corpo).toContain('<noscript><meta http-equiv="refresh" content="0;url=/festa?saiu=1&amp;x=&quot;1&quot;"></noscript>');
  });

  it('o cache sai à parte, por uma rota que outro site não consegue chamar', async () => {
    const pede = (/** @type {string} */ method, origem = 'same-origin') => worker.fetch(new Request('https://entrenos2026.com/api/limpa-cache', { method, headers: { 'Sec-Fetch-Site': origem, 'CF-Connecting-IP': '203.0.113.7' } }), /** @type {any} */ ({ FOTOS: { get: async () => null, put: async () => {} } }), /** @type {any} */ ({ waitUntil() {} }));
    const r = await pede('POST');
    expect([r.status, r.headers.get('Clear-Site-Data'), r.headers.get('Cache-Control')]).toEqual([204, '"cache"', 'no-store']);
    expect((await pede('POST', 'cross-site')).status).toBe(403);
    expect((await pede('GET')).headers.get('Clear-Site-Data')).toBeNull();
  });

  it('nenhum outro lugar manda o cabeçalho por conta própria', () => {
    expect(FONTES.filter(({ t }) => /['"]Clear-Site-Data['"]/.test(t)).map(({ f }) => f)).toEqual(['src/limpa-navegador.js']);
  });
});

describe('o script, para o Safari que não conhece o cabeçalho', () => {
  /** @param {{ guarda?: boolean, bd?: 'responde' | 'preso' | 'nenhum', avisos?: boolean, rede?: boolean }} [p] `rede`: falhando */
  function roda({ guarda = true, bd = 'responde', avisos = true, rede = false } = {}) {
    const local = new Map([['gal-ultima:festa', '1']]), sessao = new Map([['minhas-fotos', '1']]), saiu = vi.fn(), foi = vi.fn(), busca = vi.fn(() => rede ? Promise.reject(new Error('sem rede')) : Promise.resolve());
    /** @type {string[]} */ const apagados = [];
    /** @type {{ f: () => void, ms: number }[]} */ const relogio = [];
    /** @type {any} */ let pedido;
    new Function('document', 'localStorage', 'sessionStorage', 'navigator', 'indexedDB', 'location', 'setTimeout', 'fetch', SCRIPT_LIMPA)(
      { getElementById: (/** @type {string} */ id) => id === 'segue' ? { href: 'https://x/festa?saiu=1' } : null },
      guarda ? local : { clear() { throw new Error('bloqueado'); } }, sessao,
      avisos ? { serviceWorker: { getRegistrations: () => ({ then: (/** @type {(rs: any[]) => void} */ f) => f([{ unregister: saiu }]) }) } } : {},
      bd === 'nenhum' ? undefined : { deleteDatabase: (/** @type {string} */ n) => { apagados.push(n); pedido = {}; return pedido; } },
      { replace: foi }, (/** @type {() => void} */ f, /** @type {number} */ ms) => { relogio.push({ f, ms }); }, busca,
    );
    if (bd === 'responde') pedido.onsuccess();
    return { local, sessao, saiu, foi, apagados, relogio, busca };
  }

  it('esvazia o que está guardado, tira o aviso no aparelho e segue uma vez só', () => {
    const r = roda();
    expect([r.local.size, r.sessao.size]).toEqual([0, 0]);
    expect(r.saiu).toHaveBeenCalledTimes(1);
    expect(r.foi).toHaveBeenCalledWith('https://x/festa?saiu=1');
    // O pedido do cache sobrevive à troca de página, e ninguém espera por ele.
    expect(r.busca).toHaveBeenCalledWith('/api/limpa-cache', { method: 'POST', keepalive: true });
    r.relogio.forEach(x => x.f());
    expect(r.foi).toHaveBeenCalledTimes(1);
  });

  it('com o banco preso por outra aba, segue sozinho em menos de 1 s', () => {
    const r = roda({ bd: 'preso' });
    expect(r.foi).not.toHaveBeenCalled();
    expect(r.relogio.map(x => x.ms)).toEqual([800]);
    r.relogio[0].f();
    expect(r.foi).toHaveBeenCalledTimes(1);
  });

  it('com o armazenamento bloqueado, ou sem banco nem avisos, ninguém fica preso na passagem', () => {
    expect(roda({ guarda: false }).foi).toHaveBeenCalledTimes(1);
    expect(roda({ bd: 'nenhum', avisos: false }).foi).toHaveBeenCalledTimes(1);
    expect(roda({ rede: true }).foi).toHaveBeenCalledTimes(1);
  });

  it('conhece todo banco que as páginas criam no aparelho', () => {
    const criados = FONTES.flatMap(({ t }) => [...t.matchAll(/\bidb\.open\('([^']+)'|indexedDB\.open\('([^']+)'/g)].map(m => m[1] || m[2]));
    expect(criados.length).toBeGreaterThan(0);
    expect([...new Set(criados)]).toEqual(roda().apagados);
  });
});
