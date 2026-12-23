// Um template chamado sem o nonce da rota emite `nonce=""`, e o navegador
// barra o script: a página abre e não faz nada. Só a resposta da ROTA mostra.
import { expect } from 'vitest';
import { scriptsSemNonce, tagsDeAbertura } from './paginas.js';

/** @param {Response} res a resposta de uma página que TEM script */
export async function confereNonceDaPagina(res) {
  expect(res.status).toBe(200);
  const nonce = (res.headers.get('Content-Security-Policy') || '').match(/'nonce-([A-Za-z0-9_-]+)'/)?.[1] ?? '';
  expect(nonce, 'a política tem nonce').not.toBe('');
  const html = await res.text();
  expect(tagsDeAbertura(html).filter(t => t.tag === 'script').length, 'sem script, não prova nada').toBeGreaterThan(0);
  expect(scriptsSemNonce(html, nonce)).toEqual([]);
}
