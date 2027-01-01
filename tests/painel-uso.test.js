// O que o painel diz e mostra a quem usa (revisão de UX, dez/2026): coisas que
// erram caladas, porque a página continua abrindo.
import { describe, it, expect } from 'vitest';
import { dashboardHTML } from '../src/ui/dashboard.js';
import { PAINEL_JS } from '../src/ui/painel-js.js';

const html = dashboardHTML([], [], 'n');

/** A função do script, executada aqui (a técnica de tests/metricas-painel.test.js). */
function doScript(/** @type {string} */ nome, /** @type {string[]} */ args = [], /** @type {any[]} */ valores = []) {
  const m = PAINEL_JS.texto.match(new RegExp(`\\n    (?:async )?function ${nome}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}`));
  if (!m) throw new Error(`${nome} não encontrada no script do painel`);
  return new Function(...args, `${m[0]}; return ${nome};`)(...valores);
}

describe('avisos', () => {
  it('sem rede, o aviso é em português e não promete que um envio foi ou não salvo', async () => {
    const api = doScript('api', ['fetch'], [() => Promise.reject(new TypeError('Failed to fetch'))]);
    await expect(api('GET', '/x')).rejects.toThrow('Sem conexão com o site. Confira a internet e tente de novo.');
    await expect(api('POST', '/x', {})).rejects.toThrow('pode não ter chegado');
  });
  it('erro sem explicação do servidor diz o que fazer', async () => {
    const api = doScript('api', ['fetch'], [async () => new Response('x', { status: 502 })]);
    await expect(api('GET', '/x')).rejects.toThrow(/erro 502.*tente de novo/);
  });
  it('erro longo fica na tela tempo de ler; "Evento salvo." some em 3 s', () => {
    /** @type {number[]} */
    const tempos = [];
    const el = { classList: { remove() {} } };
    const toast = doScript('toast', ['document', 'setTimeout', 'clearTimeout'], [{ getElementById: () => el }, (/** @type {any} */ _f, /** @type {number} */ ms) => tempos.push(ms), () => {}]);
    toast('Evento salvo.', 'ok');
    toast('Erro.', 'err');
    toast('x'.repeat(120), 'err');
    toast('x'.repeat(900), 'err');
    expect(tempos).toEqual([3000, 6000, 8400, 12000]);
  });
});

describe('achar as coisas', () => {
  it('cada atalho do índice de Ajustes tem o seu grupo, e cada grupo de Ajustes o seu atalho', () => {
    const ajustes = html.slice(html.indexOf('id="tab-settings"'));
    const atalhos = [...ajustes.matchAll(/href="#(aj-[a-z]+)"/g)].map(m => m[1]);
    const grupos = [...ajustes.matchAll(/class="grupo-titulo" id="(aj-[a-z]+)"/g)].map(m => m[1]);
    expect(atalhos).toEqual(grupos);
    expect(ajustes.match(/class="grupo-titulo"/g)).toHaveLength(grupos.length);
  });
  it('todo seletor ganha a seta de volta, por cima do "background:" das outras regras', () => {
    expect(html).toMatch(/\n {4}select\{[^}]*background-image:linear-gradient\([^}]*!important/);
  });
});
