// O visor em tela cheia (zoom) e o botão "Avisar quando chegar foto nova",
// rodando num DOM de mentira.
import { describe, it, expect } from 'vitest';
import { SCRIPT_VISOR, SCRIPT_AVISO } from '../src/ui/indice-comum.js';
import { domFalso, assenta } from './helpers/dom-falso.js';

describe('o visor: ampliar pede a foto maior (B14)', () => {
  it('troca o src pela maior largura', async () => {
    const t = domFalso('');
    t.roda(SCRIPT_VISOR);
    t.window.fotosVisor([{ id: 'FOTO_DE_TESTE_1', k: 'a.x' }], 0);
    await assenta();
    const img = t.document.querySelector('.vz-img');
    expect(img.src).not.toContain('/3200');
    img.dispara('dblclick', { clientX: 10, clientY: 10 });
    await assenta();
    expect(img.src).toBe('/f/FOTO_DE_TESTE_1/3200?k=a.x');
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
