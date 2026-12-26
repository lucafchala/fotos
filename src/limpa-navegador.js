// A resposta de quem sai (do painel, de uma festa, de um projeto fechado): limpa o que o
// site guardou no navegador e segue para o destino.
//
// Não é um redirecionamento de propósito (6.35.2). O Safari obedece ao `Clear-Site-Data`
// de uma página comum e o ignora no 302/303: num iPhone emprestado, sair fechava as fotos
// e deixava no aparelho as achadas pelo rosto e as marcadas (medido no WebKit 2.52). O
// Safari até o 16 nem conhece o cabeçalho, e para ele o script limpa o que alcança.
//
// O cache sai à parte, em segundo plano (6.35.3). Para apagar o deste site, o navegador
// percorre tudo o que tem guardado, de todos os sites, e a página espera: 1,6 s com 24 mil
// arquivos num computador rápido, bem mais num celular. Quem sai não fica olhando.

import { escape } from './utils.js';
import { adminHtmlSecurityHeaders, dataSecurityHeaders, generateNonce } from './security.js';

// `envio-fotos` é a fila da página de envio (src/ui/enviar.js). O banco pode demorar a
// responder com a página de envio aberta em outra aba: ninguém fica preso aqui por isso.
export const SCRIPT_LIMPA = `(function () {
  var destino = document.getElementById('segue').href, foi = false;
  function segue() { if (foi) return; foi = true; location.replace(destino); }
  try { fetch('/api/limpa-cache', { method: 'POST', keepalive: true }).catch(function () {}); } catch (e) { /* sem fetch: o cache vence sozinho */ }
  try { localStorage.clear(); sessionStorage.clear(); } catch (e) { /* sem armazenamento: nada a limpar */ }
  try { navigator.serviceWorker.getRegistrations().then(function (rs) { rs.forEach(function (r) { r.unregister(); }); }, function () {}); } catch (e) { /* navegador sem avisos */ }
  try {
    var p = indexedDB.deleteDatabase('envio-fotos');
    p.onsuccess = p.onerror = p.onblocked = segue;
    setTimeout(segue, 800);
  } catch (e) { segue(); }
})();`;

/**
 * @param {string} destino caminho deste site, para onde a pessoa vai em seguida
 * @param {string[]} cookies os `Set-Cookie` que apagam os da entrada. Sem `"cookies"` no
 *   cabeçalho: ele vale para o domínio inteiro e derrubaria a sessão dos sites irmãos.
 * @returns {Response}
 */
export function respondeLimpando(destino, cookies) {
  const nonce = generateNonce(), url = escape(destino);
  // O texto só aparece se a passagem demorar: num aparelho normal seria um piscar.
  const res = new Response(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow">
<title>Saindo…</title>
<noscript><meta http-equiv="refresh" content="0;url=${url}"></noscript>
<style>html{color-scheme:dark;background:#0a0a0a}body{margin:0;padding:3rem 1.2rem;color:#f1e9d8;font:1rem/1.6 system-ui,sans-serif;text-align:center;opacity:0;animation:a 0s .6s forwards}h1{margin:0;font-size:1.2rem;font-weight:600}a{color:inherit;display:inline-block;padding:.8rem}@keyframes a{to{opacity:1}}</style>
</head>
<body><main><h1>Saindo…</h1><a id="segue" href="${url}">Continuar</a></main>
<script nonce="${nonce}">${SCRIPT_LIMPA}</script>
</body>
</html>`, { status: 200, headers: adminHtmlSecurityHeaders(nonce) });
  for (const c of cookies) res.headers.append('Set-Cookie', c);
  res.headers.set('Clear-Site-Data', '"storage"');
  return res;
}

/** POST /api/limpa-cache — o cache deste site no navegador de quem acabou de sair. */
export function respondeCacheLimpo() {
  return new Response(null, { status: 204, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), 'Cache-Control': 'no-store', 'Clear-Site-Data': '"cache"' } });
}
