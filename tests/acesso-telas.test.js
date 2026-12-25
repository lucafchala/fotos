// Os scripts das telas do acesso e da espera, rodados com um DOM de mentira.
import { describe, it, expect } from 'vitest';
import { paginaDoCadeadoHTML, paginaDosPedidosHTML } from '../src/ui/acesso.js';
import { SCRIPT_ESPERA } from '../src/ui/aguarde.js';

/** O script executável da página (o que não é JSON). @param {string} html */
const scriptDe = html => /** @type {string} */ ([...html.matchAll(/<script nonce="N">([\s\S]*?)<\/script>/g)].at(-1)?.[1]);

/** Um nó qualquer, com o que os scripts usam. */
function no(/** @type {string} */ id = '') {
  return /** @type {any} */ ({
    id, value: '', textContent: '', className: '', hidden: false, checked: true, disabled: false, filhos: [], desenhos: 0, ouvintes: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    getAttribute: (/** @type {string} */ a) => `${id}:${a}`, setAttribute() {}, removeAttribute() {},
    addEventListener(/** @type {string} */ t, /** @type {any} */ f) { this.ouvintes[t] = f; },
    appendChild(/** @type {any} */ f) { this.filhos.push(f); }, replaceChildren() { this.filhos = []; this.desenhos++; },
    focus() {}, querySelector: () => no(), querySelectorAll: () => [], closest: () => null, remove() {},
  });
}

describe('quem pede o nome e o rosto diz quem é', () => {
  // Uma página que pede nome completo e câmera, sem dizer de quem é e comparando com
  // banco, parece golpe: para a pessoa e para a proteção do navegador.
  const texto = (/** @type {Record<string, unknown>} */ extra) => paginaDoCadeadoHTML(/** @type {any} */ ({ slug: 'f', titulo: 'Festa', linha: 'Entre Nós', voltar: '/', nonce: 'N', estado: 'pedir', formToken: 't', siteKey: 'k', quem: 'Feito por Fulana.', ...extra }))
    .replace(/<(style|script)[\s\S]*?<\/\1>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');

  it('em todas as telas: quem faz, o que não é pedido, privacidade e contato', () => {
    for (const estado of ['pedir', 'recusado', 'aguardando', 'aprovado-em-breve', 'indisponivel']) {
      const t = texto({ estado });
      for (const s of ['Feito por Fulana.', 'ninguém pede senha, documento nem pagamento', 'href="/privacidade#acesso-aprovacao"', 'fotos.lucafchala.com/suporte']) expect(t, `${estado}: ${s}`).toContain(s);
    }
  });

  it('não se compara com banco', () => {
    for (const generico of [false, true]) expect(texto({ generico })).not.toMatch(/banco/i);
  });
});

/** A página sem as folhas de estilo e sem os comentários do script. @param {string} html */
const soOTexto = html => html.split('</style>').map(p => p.split('<style')[0]).join('').replace(/^\s*\/\/.*$/gm, '');

describe('a página de quem aprova', () => {
  it('só redesenha os cartões quando algo mudou', async () => {
    const html = paginaDosPedidosHTML({ slug: 'f', titulo: 'T', linha: '', voltar: '/', nonce: 'N' });
    /** @type {Record<string, any>} */ const els = {};
    const el = (/** @type {string} */ id) => els[id] || (els[id] = no(id));
    el('pd-dados').textContent = '{"slug":"f"}';
    let dados = { pendentes: [], liberados: [], pessoas: [], lista: [], naoPediram: [], limite: 2 };
    /** @type {() => void} */ let relogio = () => {};
    const document = { hidden: false, getElementById: el, createElement: () => no(), createTextNode: () => no() };
    const fetch = async () => ({ ok: true, json: async () => structuredClone(dados) });
    new Function('document', 'window', 'fetch', 'setInterval', scriptDe(html))(document, {}, fetch, (/** @type {any} */ f) => { relogio = f; });
    const espera = () => new Promise(r => setTimeout(r, 0));
    await espera();
    relogio(); await espera();
    expect(el('pd-pendentes').desenhos).toBe(1);
    dados = { ...dados, lista: ['Ana Souza'], naoPediram: ['Ana Souza'] };
    relogio(); await espera();
    expect(el('pd-pendentes').desenhos).toBe(2);
  });

  it('no projeto comum, sem "festa", "formandos" nem "álbum"; o título fica como é', () => {
    const html = paginaDosPedidosHTML({ slug: 'f', titulo: 'Fotos da festa da firma', linha: '', voltar: '/', nonce: 'N', generico: true });
    const semTitulo = soOTexto(html.replaceAll('Fotos da festa da firma', ''));
    expect(semTitulo).not.toMatch(/ da festa|formandos|ao álbum/);
    expect(html).toContain('Fotos da festa da firma');
  });

  // Pelo texto: chegar ao envio de verdade pede câmera.
  it('o envio que cai na rede também gasta o token do Turnstile', () => {
    const html = paginaDoCadeadoHTML({ slug: 'f', titulo: 'T', linha: '', voltar: '/', nonce: 'N', estado: 'pedir', formToken: 't', siteKey: 'k' });
    expect(html).toContain("function () { clearTimeout(procurando); gastaToken(); volta('Sem conexão. Tente de novo.'); }");
  });

  it('o pedido do projeto comum também', () => {
    const html = paginaDoCadeadoHTML({ slug: 'f', titulo: 'T', linha: '', voltar: '/', nonce: 'N', estado: 'pedir', formToken: 't', siteKey: 'k', generico: true });
    expect(soOTexto(html)).not.toMatch(/ da festa|Da turma|organiza o álbum/);
  });
});

describe('a tela "Em breve"', () => {
  it('voltar à aba não empilha outro temporizador', () => {
    const relogio = no('relogio');
    relogio.getAttribute = (/** @type {string} */ a) => (a === 'data-ate' ? new Date(Date.now() + 3600_000).toISOString() : String(Date.now()));
    const vivos = new Set();
    let n = 0;
    /** @type {Record<string, any>} */ const ouvintes = {};
    const document = {
      hidden: false, getElementById: (/** @type {string} */ id) => (id === 'relogio' ? relogio : null), querySelector: () => null, querySelectorAll: () => [],
      addEventListener(/** @type {string} */ t, /** @type {any} */ f) { ouvintes[t] = f; },
    };
    new Function('document', 'window', 'navigator', 'location', 'setTimeout', 'clearTimeout', SCRIPT_ESPERA)(
      document, {}, {}, {}, () => { vivos.add(++n); return n; }, (/** @type {number} */ i) => vivos.delete(i),
    );
    for (let i = 0; i < 20; i++) ouvintes.visibilitychange();
    expect(vivos.size).toBe(1);
  });
});
