// A visita de quem abre uma página que o navegador já tinha buscado antes do clique ("Sec-Purpose").
// As regras dessa busca estão em regrasDeBuscaHTML() (html.js).
//
// O clique usa a cópia que já chegou e não faz outro pedido ao servidor. Contar na busca contaria o
// mouse passando por cima; não contar nunca, que foi como ficou até a 6.37.1, escondia do painel quase
// toda abertura feita por dentro do álbum no Chrome. Então a página avisa quando abre de verdade, no
// próprio endereço com `?abriu`, e a rota dela conta com as regras de sempre.

import { escape } from './html.js';

/** O navegador pediu antes do clique? O preparo do Chrome manda `prefetch;prerender`. @param {Request} request */
export const ehDeAntemao = request => (request.headers.get('Sec-Purpose') || '').includes('prefetch');

/**
 * Põe na página o aviso de que ela abriu. Só na que foi buscada antes do clique e que ainda não contou.
 * @param {string} pagina @param {string} nonce
 */
export function comAvisoDeAbertura(pagina, nonce) {
  const fim = pagina.lastIndexOf('</body>');
  if (!nonce || fim < 0) return pagina;
  // Página só buscada não roda script nenhum; a preparada roda escondida, e avisa quando aparece.
  const aviso = `<script nonce="${escape(nonce)}">(function(){function c(){fetch(location.pathname+'?abriu',{cache:'no-store',keepalive:true}).catch(function(){})}document.prerendering?document.addEventListener('prerenderingchange',c,{once:true}):c()})()</script>`;
  return pagina.slice(0, fim) + aviso + pagina.slice(fim);
}

/** A resposta ao aviso: só os cookies que marcam a visita. @param {string[]} cookies */
export function respostaDaAbertura(cookies) {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 204, headers });
}
