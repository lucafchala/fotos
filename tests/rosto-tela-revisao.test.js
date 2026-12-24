/* global queueMicrotask */
// A busca pelo rosto na tela (SCRIPT_ROSTO) rodando num DOM de mentira:
// verificação bloqueada, câmera depois de cancelar, saída e o que fica guardado.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { rostoHTML, SCRIPT_ROSTO } from '../src/ui/indice-comum.js';
import { domFalso, assenta } from './helpers/dom-falso.js';

const D = { slug: 'g', token: 'ft', ts: 'k', certo: 75, tentativas: 4, base: '/galeria/g', caps: { '': 'T' }, ordem: [''], idx: 0 };
const UM = { resultados: [{ id: 'IDDAFOTO_DE_TESTE_00', cap: '', sim: 99, k: 'g.x' }], faces: ['11111111-2222-3333-4444-555555555555'] };
afterEach(() => vi.useRealTimers());

/** @param {{ bloqueado?: boolean, resposta?: (rota: string) => { status?: number, corpo: any }, guardado?: boolean, antes?: (dom: any) => void }} [o] */
function monta({ bloqueado = false, resposta = () => ({ corpo: UM }), guardado = false, antes = () => {} } = {}) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  /** @type {{ rota: string, corpo: any }[]} */ const pedidos = [];
  let bloq = bloqueado;
  const dom = domFalso(`<button id="rs-abrir" hidden>Achar</button>${rostoHTML('/galeria/g')}<script type="application/json" id="rs-dados">${JSON.stringify(D)}</script>`, {
    createImageBitmap: async () => ({ width: 10, height: 10 }),
    navigator: { userAgent: 'Teste', platform: '', maxTouchPoints: 0, mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } },
    fetch: async (/** @type {string} */ rota, /** @type {any} */ init) => {
      pedidos.push({ rota, corpo: JSON.parse(init.body) });
      const r = resposta(rota);
      return new Response(JSON.stringify(r.corpo), { status: r.status || 200 });
    },
  });
  if (guardado) {
    const dado = JSON.stringify({ em: Date.now(), j: UM });
    dom.window.localStorage.setItem('rs-res:g', dado);
    dom.window.sessionStorage.setItem('rs-res:g', dado);
    dom.window.sessionStorage.setItem('rs-ult:g', 'x');
    dom.window.localStorage.setItem('rs-ult:g', 'x');
  }
  antes(dom);
  dom.el('rs-video').videoWidth = 100;
  dom.el('rs-video').videoHeight = 100;
  dom.roda(SCRIPT_ROSTO);
  let carregados = 0;
  /** Deixa o relógio andar e responde o <script> do Turnstile (ou o bloqueia). */
  async function passa(ms = 0) {
    for (let t = 0; t <= ms; t += 100) {
      while (dom.scripts.length > carregados) {
        const sc = dom.scripts[carregados++];
        if (bloq) { sc.onerror(); continue; }
        /** @type {any} */ let opcoes;
        dom.window.turnstile = { render: (/** @type {any} */ _s, /** @type {any} */ o) => { opcoes = o; queueMicrotask(() => o.callback('t')); return 'w'; }, reset: () => queueMicrotask(() => opcoes.callback('t2')) };
        sc.onload();
      }
      await vi.advanceTimersByTimeAsync(100);
      await assenta(3);
    }
  }
  const aceita = () => { dom.el('rs-aceite').checked = true; dom.el('rs-aceite').dispara('change'); };
  const erro = () => dom.el('rs-erro').textContent;
  return { dom, pedidos, passa, aceita, erro, desbloqueia: () => { bloq = false; }, scripts: () => carregados };
}

describe('verificação bloqueada (M2)', () => {
  it('a janela diz o que houve e dá o e-mail, também no "Não quero aparecer"', async () => {
    const t = monta({ bloqueado: true });
    await t.passa(2000);
    t.dom.el('rs-abrir').click();
    await t.passa();
    expect(t.erro()).toContain('A verificação de segurança não carregou');
    expect(t.erro()).toContain('privacidade@lucafchala.com');
    t.dom.el('rs-modo').click();
    t.aceita();
    await t.passa(6000);
    expect(t.erro()).toContain('privacidade@lucafchala.com');
    expect(t.dom.el('rs-tirar').textContent).toBe('Enviar selfie e sair');
  });

  it('abrir de novo sem o bloqueio carrega e libera o botão', async () => {
    const t = monta({ bloqueado: true });
    await t.passa(2000);
    t.desbloqueia();
    t.dom.el('rs-abrir').click();
    t.aceita();
    await t.passa(6000);
    expect(t.erro()).toBe('');
    expect(t.dom.el('rs-tirar').disabled).toBe(false);
  });
});

describe('a câmera', () => {
  it('depois de cancelar uma busca, a sequência seguinte espera a pessoa de novo (M3, B3)', async () => {
    /** @type {any} */ let solta;
    const t = monta();
    t.dom.window.fetch = (/** @type {string} */ rota, /** @type {any} */ init) => {
      t.pedidos.push({ rota, corpo: JSON.parse(init.body) });
      return new Promise(ok => { solta = () => ok(new Response(JSON.stringify(UM))); });
    };
    t.dom.el('rs-abrir').click();
    t.aceita();
    await t.passa(1000);
    t.dom.el('rs-tirar').click();
    await t.passa(12000);
    expect(t.pedidos).toHaveLength(1);
    // Durante a busca, a linha do "Muita gente" fica vazia.
    expect(t.dom.el('rs-espera-vis').textContent).toBe('');
    t.dom.el('rs').close(); // Cancelar
    solta();
    await t.passa(500);
    t.dom.el('rs-abrir').click();
    t.aceita();
    await t.passa(1000);
    t.dom.el('rs-tirar').click();
    await t.passa(3000);
    expect(t.pedidos).toHaveLength(1);
    await t.passa(9000);
    expect(t.pedidos).toHaveLength(2);
  });
});

describe('o que a resposta mostra e o que fica no aparelho', () => {
  async function busca(/** @type {ReturnType<typeof monta>} */ t, sair = false) {
    await t.passa(1000);
    t.dom.el('rs-abrir').click();
    if (sair) t.dom.el('rs-modo').click();
    t.aceita();
    await t.passa(500);
    t.dom.el('rs-tirar').click();
    await t.passa(12000);
  }

  it('429 sem retryAfter (teto do dia) não insiste (B4)', async () => {
    const t = monta({ resposta: () => ({ status: 429, corpo: { error: 'Muitos pedidos hoje. Escreva.' } }) });
    await busca(t, true);
    expect(t.pedidos).toHaveLength(1);
    expect(t.erro()).toBe('Muitos pedidos hoje. Escreva.');
  });

  it('rosto que saiu da busca não é convidado a tentar outra selfie (B2)', async () => {
    const t = monta({ resposta: () => ({ corpo: { saiu: true, resultados: [], faces: [] } }) });
    await busca(t);
    expect(t.dom.el('rs-res-t').textContent).toBe('Este rosto não aparece na busca deste álbum');
    expect(t.dom.el('rs-res-sub').textContent).toBe('Se quiser voltar, fale com privacidade@lucafchala.com.');
  });

  const sobrou = (/** @type {any} */ t) => [...t.dom.window.localStorage.m.keys(), ...t.dom.window.sessionStorage.m.keys()];

  it('sair da busca apaga o que estava guardado neste aparelho (B5)', async () => {
    const t = monta({ guardado: true, resposta: () => ({ corpo: { removidas: 2 } }) });
    expect(t.dom.el('rs-minhas')).toBeTruthy();
    await busca(t, true);
    expect(sobrou(t)).toEqual([]);
    expect(t.dom.el('rs-minhas')).toBeFalsy();
  });

  it('lista guardada há mais de 30 dias sai do aparelho ao abrir o álbum', () => {
    const velho = JSON.stringify({ em: Date.now() - 31 * 86400000, j: UM });
    const t = monta({ antes: (/** @type {any} */ d) => d.window.localStorage.setItem('rs-res:g', velho) });
    expect(t.dom.el('rs-minhas')).toBeFalsy();
    expect(sobrou(t)).toEqual([]);
  });

  it('"Esquecer neste aparelho" limpa as duas chaves nos dois armazenamentos (B5)', () => {
    const t = monta({ guardado: true });
    t.dom.el('rs-esquecer').click();
    expect(sobrou(t)).toEqual([]);
  });
});

describe('o "Baixar todas" do resultado', () => {
  it('avisa a folha de que não há nome para mostrar (B10)', () => {
    expect(SCRIPT_ROSTO).toContain('semNome: true');
  });
});
