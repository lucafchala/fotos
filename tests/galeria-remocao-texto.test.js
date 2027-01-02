// 4.1.4: o formulário "Pedir remoção" explica o que vai acontecer; o
// "Recebemos o pedido" só aparece depois do envio, na confirmação.
import { describe, it, expect } from 'vitest';
import { galeriaHTML } from '../src/ui/galeria.js';
import { GALERIA_JS } from '../src/ui/galeria-js.js';
import { EVENTO } from './helpers/paginas.js';
import { trechoEntre } from './helpers/trechos.js';
import { PEDIDO_PRAZO_DIAS } from '../src/config.js';
import { MOTIVOS_HTML } from '../src/ui/motivos-remocao.js';

const foto = (/** @type {string} */ id) => [id, 6000, 4000, `${id}.jpg`, 1000];
const listagem = {
  v: 1, pasta: 'RAIZ', em: '2026-11-14T12:00:00.000Z', truncada: false, total: 2, videos: 0, outros: 0, rk: {},
  secoes: [{ nome: 'Abertura', caminho: 'Abertura', fotos: [foto('FOTO_A_00000001'), foto('FOTO_B_00000001')] }],
};

describe('texto do pedido de remoção', () => {
  const html = galeriaHTML(/** @type {any} */ ({ event: EVENTO, listagem, erro: null, nonce: 'n', dono: false, formToken: 't' }));
  const form = trechoEntre(html, '<form id="g-rem-f"', '</form') ?? '';

  it('antes de enviar, o formulário não diz que recebeu nada', () => {
    expect(form).toContain(`<select id="g-rem-motivo" required>${MOTIVOS_HTML}</select>`);
    expect(form).not.toMatch(/Recebemos|recebido|enviado/i);
    expect(form).toContain(`O fotógrafo analisa cada pedido e responde em até ${PEDIDO_PRAZO_DIAS} dias, no e-mail que você deixar aqui.`);
    expect(form).toContain('<span data-video="O vídeo">A foto</span> continua no álbum enquanto isso.');
  });

  it('num vídeo, a folha fala em vídeo (6.23.0, #503)', () => {
    const textos = [...html.slice(html.indexOf('id="g-rem"')).matchAll(/data-video="([^"]+)">([^<]+)</g)].map(m => [m[2], m[1]]);
    expect(textos).toEqual([
      ['Pedir remoção desta foto', 'Pedir remoção deste vídeo'], ['A foto', 'O vídeo'],
      ['Sou eu na foto', 'Sou eu no vídeo'], ['Sou responsável por um menor na foto', 'Sou responsável por um menor no vídeo'],
    ]);
    expect(GALERIA_JS.texto).toContain("(f.video ? el.dataset.video : el.dataset.foto)");
  });

  it('a confirmação, depois do envio, continua dizendo que recebeu', () => {
    expect(GALERIA_JS.texto).toContain(`'Recebemos o pedido. O fotógrafo vai analisar e você recebe a resposta em até ${PEDIDO_PRAZO_DIAS} dias, no e-mail '`);
    expect(html).toMatch(/<div class="g-rem-ok" id="g-rem-ok" hidden>/);
  });
});
