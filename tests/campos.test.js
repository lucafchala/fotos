// Campos e botões não herdam a fonte da página sozinhos (saíam em Arial, e a caixa
// de mensagem em letra de máquina), e o Safari do iPhone dá zoom na página ao tocar
// num campo com letra menor que 16 px (6.23.0). Nada disso quebra nada: só aparece
// olhando no aparelho.
import { describe, it, expect } from 'vitest';
import { CAMPOS_CSS } from '../src/utils.js';
import { paginas } from './helpers/paginas.js';

describe('campos e botões das páginas públicas', () => {
  it('a regra: a fonte da página, e 16 px no toque', () => {
    expect(CAMPOS_CSS).toContain('button,input,select,textarea{font-family:inherit}');
    expect(CAMPOS_CSS).toContain('@media(pointer:coarse){input,select,textarea{font-size:16px!important}}');
  });

  it.each(/** @type {const} */ (['event', 'support', 'gallery']))('a página "%s" a usa, uma vez', nome => {
    expect(String(paginas()[nome]).split(CAMPOS_CSS)).toHaveLength(2);
  });

  it('página nova com campo de escrever tem de usar a regra, ou dizer aqui por que não', () => {
    // Têm a sua: o painel e o login (16 px até 899 px de largura) e o envio (campos
    // já em 16 px). A galeria também, no formulário que ela só emite ao visitante.
    const COM_A_SUA = ['dashboard', 'enviar', 'login'];
    // Só o HTML: os scripts das páginas também montam campos, com o CSS da mesma página.
    const semScripts = (/** @type {string} */ h) => h.split('<script').map((p, n) => (n ? p.slice(p.indexOf('</script')) : p)).join('');
    const escreve = (/** @type {string} */ h) => h.includes('<textarea') || h.includes('<select')
      || h.split('<input').slice(1).some(p => !/type="(hidden|checkbox|radio|file)"/.test(p.slice(0, p.indexOf('>'))));
    const semRegra = Object.entries(paginas()).filter(([, h]) => escreve(semScripts(String(h))) && !String(h).includes(CAMPOS_CSS)).map(([n]) => n);
    expect(semRegra.sort()).toEqual(COM_A_SUA);
  });
});
