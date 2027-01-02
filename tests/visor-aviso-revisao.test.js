/* global queueMicrotask */
// O visor em tela cheia e o botão "Avisar quando chegar foto nova",
// rodando num DOM de mentira.
import { describe, it, expect } from 'vitest';
import { AQUECE_LARGURAS } from '../src/config.js';
import { SCRIPT_VISOR, SCRIPT_AVISO } from '../src/ui/indice-comum.js';
import { domFalso, assenta } from './helpers/dom-falso.js';

describe('o visor dos resultados das buscas', () => {
  // Quem mostra é o PhotoSwipe (src/navegador/visor.js; os gestos, em scripts/verifica-celular.mjs).
  const grade = `<script type="application/json" id="rs-dados">{"slug":"album"}</script><div id="rs-grade">
    <section class="rs-ev"><h3>Festa Junina<span>2 fotos</span></h3><a data-id="FOTO_UM" data-cap="festa-junina" data-k="album.assina" href="/galeria/album/festa-junina?foto=FOTO_UM"><img src="/f/FOTO_UM/400"></a><a data-id="FOTO_DOIS" data-cap="festa-junina" data-k="album.assina" href="/x"><img></a></section>
    <section class="rs-ev"><h3>Gala</h3><a data-id="FOTO_TRES" data-cap="" data-k="" href="/y"><img></a></section></div>`;
  const toca = async (/** @type {any} */ t, /** @type {string} */ id) => { t.document.querySelector(`a[data-id="${id}"]`).click(); await assenta(); };

  it('leva todas as fotos do resultado, de todos os eventos, com o endereço assinado', async () => {
    const t = domFalso(grade);
    /** @type {any[]} */
    const aberto = [];
    t.document.aoInserir = (/** @type {any} */ n) => { if (n.tagName === 'SCRIPT') { t.window.fotosVisor = { prepara: async () => {}, abre: async (/** @type {any[]} */ ...a) => { aberto.push(a); } }; queueMicrotask(() => n.onload()); } };
    t.roda(SCRIPT_VISOR);
    await toca(t, 'FOTO_DOIS');
    const [fotos, i, o] = aberto[0];
    expect([fotos.length, i, !!o.ciclo]).toEqual([3, 1, false]);
    expect(fotos[0].url(2048)).toBe('/f/FOTO_UM/2048?k=album.assina');
    expect(fotos[2].url(800)).toBe('/f/FOTO_TRES/800');
    expect(fotos.map((/** @type {any} */ f) => f.baixar)).toEqual(['/galeria/album/festa-junina/baixar/FOTO_UM', '/galeria/album/festa-junina/baixar/FOTO_DOIS', '/galeria/album/baixar/FOTO_TRES']);
    // Abre no que o indexador já deixou no R2; acima disso, só parada na tela ou ampliada.
    expect(o.leves).toEqual(AQUECE_LARGURAS.filter(w => w >= 800));
    expect(o.maiores[0]).toBeGreaterThan(o.leves.at(-1));
    expect(o.maiores.at(-1)).toBe(6400);
    // A última vista fica marcada quando a pessoa volta.
    o.aoTrocar(2);
    expect(t.window.sessionStorage.getItem('rs-ult:album')).toBe('FOTO_TRES');
  });

  it('sem rede, o toque segue o link da foto', async () => {
    const t = domFalso(grade);
    t.document.aoInserir = (/** @type {any} */ n) => { if (n.tagName === 'SCRIPT') queueMicrotask(() => n.onerror()); };
    t.roda(SCRIPT_VISOR);
    await toca(t, 'FOTO_TRES');
    expect(String(t.window.location.href)).toContain('/y');
  });
});

describe('o aviso de foto nova é por álbum (B1)', () => {
  /** Um navegador: o armazenamento e a assinatura valem para o site inteiro. */
  function navegador() {
    /** @type {any} */ let assinatura = null;
    let guardado = /** @type {any} */ (null);
    /** @type {string[]} */ const pedidos = [];
    const estado = { recusa: false };
    async function abre(/** @type {string} */ slug) {
      const t = domFalso(`<div id="av" data-slug="${slug}" hidden><button id="av-btn"><span id="av-txt"></span></button><p id="av-msg"></p></div>`, {
        atob: (/** @type {string} */ s) => Buffer.from(s, 'base64').toString('latin1'),
        PushManager: class {},
        Notification: { requestPermission: async () => 'granted' },
        navigator: {
          userAgent: 'Teste', platform: '', maxTouchPoints: 0,
          serviceWorker: { register: async () => ({ pushManager: {
            getSubscription: async () => assinatura,
            subscribe: async () => (assinatura = assinatura || { endpoint: 'https://push.example/1', toJSON: () => ({ endpoint: 'https://push.example/1', keys: {} }), unsubscribe: async () => { assinatura = null; return true; } }),
          } }) },
        },
        fetch: async (/** @type {string} */ rota) => {
          if (rota === '/api/aviso/chave') return Response.json({ chave: 'QUJD' });
          pedidos.push(rota + ' ' + slug);
          return new Response('{}', { status: estado.recusa ? 429 : 200 });
        },
      });
      if (guardado) t.window.localStorage = guardado; else guardado = t.window.localStorage;
      t.roda(SCRIPT_AVISO);
      await assenta();
      const toca = async () => { t.el('av-btn').click(); await assenta(); };
      return { toca, texto: () => t.el('av-txt').textContent, msg: () => t.el('av-msg').textContent };
    }
    return { abre, pedidos, estado, assinado: () => !!assinatura, esqueceLista: () => guardado.m.clear() };
  }

  it('o servidor recusou: a assinatura do navegador é desfeita e não diz "ligados"', async () => {
    const n = navegador();
    n.estado.recusa = true;
    const a = await n.abre('a');
    await a.toca();
    expect(n.assinado()).toBe(false);
    expect((await n.abre('a')).texto()).toBe('Avisar quando chegar foto nova');
  });

  it('ligado no álbum A não aparece ligado no B; desligar um não mata o outro', async () => {
    const n = navegador();
    await (await n.abre('a')).toca();
    const b = await n.abre('b');
    expect(b.texto()).toBe('Avisar quando chegar foto nova');
    await b.toca();
    expect(n.pedidos.at(-1)).toBe('/api/aviso/inscrever b');
    await b.toca();
    expect(n.assinado()).toBe(true);
    const a = await n.abre('a');
    expect(a.texto()).toContain('ligados');
    await a.toca();
    expect(n.assinado()).toBe(false);
  });

  it('assinatura de antes desta lista (não se sabe de que álbum) nunca é cancelada', async () => {
    const n = navegador();
    const a = await n.abre('a');
    await a.toca();
    n.esqueceLista();
    const b = await n.abre('b');
    expect(b.texto()).toBe('Avisar quando chegar foto nova');
    await b.toca();
    await b.toca();
    expect(n.assinado()).toBe(true);
  });

  it('falha ao desligar diz "desligar"', async () => {
    const n = navegador();
    await (await n.abre('a')).toca();
    n.estado.recusa = true;
    const a = await n.abre('a');
    await a.toca();
    expect(a.msg()).toBe('Não deu para desligar os avisos agora. Tente de novo.');
    expect(n.assinado()).toBe(true);
  });
});
