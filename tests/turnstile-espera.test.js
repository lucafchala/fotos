// Pedido de remoção (página do evento e galeria): o botão de enviar fica
// desligado até a verificação de segurança (Turnstile) terminar, e nada na
// tela dizia por quê — quem já tinha preenchido tudo via um botão apagado sem
// explicação (revisão de UI/UX de 30/11/2026). Agora uma linha diz que o envio
// libera sozinho, o botão aponta para ela (aria-describedby) e ela some quando
// a verificação passa ou quando o aviso de bloqueador toma o lugar.

import { describe, it, expect } from 'vitest';
import { paginas, EVENTO } from './helpers/paginas.js';
import { readFileSync } from 'node:fs';
import { galeriaHTML } from '../src/ui/galeria.js';

const ESPERA = 'O envio libera assim que a verificação de segurança terminar. Leva alguns segundos.';

/** O trecho do script entre o início de `inicio` e o início de `fim`. */
function trecho(html, inicio, fim) {
  const i = html.indexOf(inicio);
  expect(i, inicio).toBeGreaterThan(-1);
  return html.slice(i, html.indexOf(fim, i + inicio.length));
}

describe('página do evento: o botão desligado diz por quê', () => {
  const html = paginas().event;

  it('a linha de espera existe, é anunciada e descreve o botão', () => {
    expect(html).toContain('<p id="rem-espera" class="rem-espera" aria-live="polite" hidden></p>');
    expect(html).toMatch(/id="rem-submit" data-action="submitRemoval" aria-describedby="rem-espera" disabled>/);
    expect(html).toContain(ESPERA);
  });

  it('abrir mostra a espera; o token esconde; erro e expiração voltam a explicar', () => {
    const abre = trecho(html, 'function openRemModal()', 'function closeRemModal()');
    expect(abre).toMatch(/btn\.disabled = true;\s*remEspera\(REM_ESPERA\);/);
    expect(abre).toMatch(/callback: \(token\) => \{[^}]*btn\.disabled = false; remEspera\(''\); \}/);
    expect(abre).toMatch(/'error-callback': \(\) => \{[^}]*remEspera\(REM_TS_ERRO\); \}/);
    expect(abre).toMatch(/'expired-callback': \(\) => \{[^}]*remEspera\(REM_ESPERA\); \}/);
  });

  it('sem Turnstile (bloqueador), a espera some e fica só o aviso do bloqueador', () => {
    const abre = trecho(html, 'function openRemModal()', 'function closeRemModal()');
    expect(abre).toMatch(/showAdblockWarn\('rem-adblock'\);[^}]*remEspera\(''\); return;/);
  });
});

describe('galeria: o botão desligado diz por quê', () => {
  // Como o visitante recebe (dono: false): só aí a página traz o formulário.
  const listagem = { v: 1, pasta: 'P', em: '2026-10-10T12:00:00.000Z', truncada: false, total: 1, videos: 0, outros: 0, rk: {}, secoes: [{ nome: '', caminho: '', fotos: [['FOTO_AAAAAAAAAA', 6000, 4000, '001.jpg', 1]] }] };
  const html = galeriaHTML({ event: /** @type {any} */ (EVENTO), listagem, listagemBruta: listagem, erro: null, nonce: 'NONCE', dono: false, formToken: 'T' });

  it('a linha de espera existe, é anunciada e descreve o botão', () => {
    expect(html).toContain(`<p class="g-rem-espera" id="g-rem-espera" aria-live="polite" hidden>${ESPERA}</p>`);
    expect(html).toContain('id="g-rem-enviar" aria-describedby="g-rem-espera" disabled>');
  });

  it('a espera aparece só enquanto falta o token, e não quando o Turnstile falhou', () => {
    // O script da galeria sai num arquivo à parte, não no HTML: lê da fonte.
    const fonte = readFileSync(new URL('../src/ui/galeria-js.js', import.meta.url), 'utf8');
    const atualiza = trecho(fonte, 'function remAtualizaBotao()', 'function abreRemocao(');
    expect(atualiza).toContain("espera.hidden = remEnviando || !!remToken || tsEstado === 'falhou' || !!(remTsErro && !remTsErro.hidden);");
    const abre = trecho(fonte, 'function abreRemocao(', 'function fechaRemocao(');
    expect(abre).toMatch(/privacidade@lucafchala\.com\.'\);\s*remAtualizaBotao\(\);\s*return;/);
  });
});
