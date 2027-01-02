// O visor de foto das páginas que não são a galeria (src/navegador/visor.js). O que ele faz com os
// dedos e com a rede está em scripts/verifica-evento.mjs e verifica-celular.mjs; aqui, a regra
// de subir a resolução, que existe em dois lugares.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { SUBIDA_JS } from '../src/ui/subida.js';
import { subidaDeFoto } from '../src/navegador/subida.js';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('a foto parada sobe de resolução: a cópia do módulo faz o que a da página faz', () => {
  // As duas rodam o mesmo roteiro: agenda, troca antes da hora, chega, falha, larga.
  const roteiro = async (/** @type {() => { agenda: Function, larga: () => void }} */ cria) => {
    vi.useFakeTimers();
    /** @type {any[]} */
    const imagens = [];
    class Imagem { constructor() { imagens.push(this); } removeAttribute(/** @type {string} */ a) { /** @type {any} */ (this)[a] = null; } }
    vi.stubGlobal('Image', Imagem);
    vi.stubGlobal('window', { setTimeout: (/** @type {any} */ f, /** @type {number} */ ms) => setTimeout(f, ms) });
    /** @type {string[]} */
    const feito = [];
    const s = cria();
    const pede = (/** @type {string} */ nome, vale = true, /** @type {number=} */ ms = undefined) => s.agenda((/** @type {any} */ im) => { im.src = nome; feito.push('pede ' + nome); return vale; }, () => feito.push('entra ' + nome), ms);
    pede('a');
    vi.advanceTimersByTime(699);
    pede('b'); // passou de foto antes da hora: a "a" nem é pedida
    vi.advanceTimersByTime(700);
    imagens.at(-1).onload();
    pede('c', false); // não precisa: nada entra
    vi.advanceTimersByTime(700);
    pede('d');
    vi.advanceTimersByTime(700);
    const d = imagens.at(-1);
    s.larga(); // fechou: o pedido que vinha é cancelado
    feito.push(`d cancelada ${d.src} ${d.onload}`);
    pede('e', true, 0); // ampliou: na hora
    vi.advanceTimersByTime(0);
    imagens.at(-1).onerror(); // recusada: fica a que estava
    feito.push('imagens ' + imagens.length);
    return feito;
  };

  it('no mesmo roteiro, as duas pedem e trocam igual', async () => {
    const daPagina = await roteiro(() => new Function('Image', 'setTimeout', 'clearTimeout', `${SUBIDA_JS}; return subidaDeFoto();`)(globalThis.Image, setTimeout, clearTimeout));
    vi.useRealTimers();
    const doModulo = await roteiro(subidaDeFoto);
    expect(doModulo).toEqual(daPagina);
    expect(doModulo).toEqual(['pede b', 'entra b', 'pede c', 'pede d', 'd cancelada null null', 'pede e', 'imagens 4']);
  });
});
