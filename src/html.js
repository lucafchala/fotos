// O que toda página usa: escape, rodapé, fontes, campos, navegação fluida e o beacon.

import { FONTS } from './content/fonts.js';

/**
 * @param {unknown} str
 */
export function escape(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

/**
 * JSON para dentro de um <script>. `<` e `>` viram \u003c / \u003e: o valor
 * para o JS é o mesmo, mas um `</script>` ou `<!--` vindo de dado (título de
 * projeto, backup restaurado) não fecha nem desvia o bloco. Era uma regra
 * escrita em cinco lugares, e o sexto (EVENT_TITLE) ficou sem ela.
 * @param {unknown} v
 * @returns {string}
 */
export function jsonParaScript(v) {
  return JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

// Campos e botões não herdam a fonte da página sozinhos: saíam em Arial, e a caixa
// de mensagem em letra de máquina. E o Safari do iPhone dá zoom na página inteira ao
// tocar num campo com letra menor que 16 px, e não volta: no toque, todos têm 16 px
// (6.23.0).
export const CAMPOS_CSS = 'button,input,select,textarea{font-family:inherit}@media(pointer:coarse){input,select,textarea{font-size:16px!important}}';

// CSS do rodapé comum (links legais, direitos e a marca): uma cópia só, para as
// páginas não divergirem. Tracking normal, um peso, tamanhos da escala (13/12)
// e alvo de toque de 44px. Usa as variáveis de cada página (--footer-link).
export const FOOTER_CSS = `
    .footer-actions-legal{display:flex;align-items:center;gap:0 1.25rem;flex-wrap:wrap;justify-content:center}
    .legal-link{display:inline-flex;align-items:center;min-height:44px;color:var(--footer-link);font-size:.8125rem;font-weight:400;letter-spacing:0;text-decoration:none;transition:color .2s}
    .legal-link:hover{color:var(--text)}
    .footer-copyright{font-size:.75rem;font-weight:400;color:var(--footer-link);letter-spacing:0;text-align:center;width:100%;margin-top:.5rem}
    .footer-copyright a{display:inline;min-height:0;color:inherit;font-size:inherit;letter-spacing:inherit;text-decoration:underline;text-underline-offset:.18em}`;

// Rodapé compartilhado por toda página pública, para não divergir conforme
// links são adicionados. Ano calculado em runtime (páginas renderizam por
// requisição, sem passo de build). "Privacidade"/"Termos" viraram um único
// link "Legal" -> /legal, de onde os dois continuam a um clique — o rodapé
// tinha 6 links competindo por atenção.
//
// Já teve um parâmetro `extra`, para a página de projeto encaixar mais um link
// nesta mesma linha. Ele existia por um único chamador — o "Ver tour
// novamente" — e saiu junto com o tour: um ponto de extensão sem ninguém que o
// use é convite para o rodapé voltar a divergir página a página, que é
// exatamente o que esta função existe para impedir.
//
// O nome completo leva a lucafchala.com (6.18.0): é o texto que o buscador
// liga à página da pessoa, e antes ele não aparecia em página nenhuma daqui
// fora dos documentos legais.
export function footerLegalLinksHTML(base = '') {
  const year = new Date().getFullYear();
  // `base` (v3.8.1): no domínio de um álbum (entrenos2026.com), as páginas do
  // site abrem no próprio fotos.lucafchala.com, com a marca e a navegação dele.
  return `
    <div class="footer-actions-legal">
      <a href="${base}/sobre" class="legal-link">Sobre</a>
      <a href="${base}/equipamentos" class="legal-link">Equipamento</a>
      <a href="${base}/suporte" class="legal-link">Suporte</a>
      <a href="${base}/legal" class="legal-link">Legal</a>
      <a href="https://github.com/lucafchala/fotos" target="_blank" rel="noopener" class="legal-link">Código-fonte</a>
    </div>
    <p class="footer-copyright">© ${year} <a href="https://lucafchala.com/" rel="author">Luca Ferriani Chala</a>. Todos os direitos reservados.</p>`;
}

// Botão de crédito do Instagram, usado duas vezes na página de projeto (seção
// de créditos + guia do modal do Drive). Ícone de traço único na cor do texto.
// O idSuffix ficou na assinatura por compatibilidade: já não há id de SVG.
/**
 * @param {string} idSuffix
 * @param {string} [label]
 */
export function igCreditButtonHTML(idSuffix, label = 'Marque-me') {
  return `
    <a href="https://instagram.com/lucafchala" target="_blank" rel="noopener" class="ig-credit-btn">
      <span class="ig-credit-icon">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
      </span>
      <span class="ig-credit-text">${label}: <strong>@lucafchala</strong></span>
    </a>`;
}

// ---------------------------------------------------------------------------
// Inter servido pela própria origem (#131)
// ---------------------------------------------------------------------------
// Vinha do Google Fonts: um CSS de fonts.googleapis.com e os WOFF2 de
// fonts.gstatic.com, em TODA página — o IP de cada visitante ia para um
// terceiro no exterior, e a CSP precisava de duas origens a mais. Hoje os
// arquivos saem de /fonts/ (bytes em src/content/fonts.js, gerado por
// `npm run build:fonts`) e as duas origens saíram da CSP.
//
// Uma função só para o @font-face, chamada no <style> de todas as páginas: o
// par caminho/faixa não pode ser copiado em dez arquivos e divergir num deles.
// `font-weight: 100 900` porque o arquivo é VARIÁVEL — um só serve os pesos
// 300 a 700 que as páginas usam. `swap`: o texto aparece na fonte do sistema
// enquanto o arquivo chega, em vez de ficar invisível.
export function fontFaceCSS() {
  return facesCSS(FONTS.filter(f => f.family === 'Inter'));
}

// As fontes da apresentação de um álbum (v3.3): Open Sans (títulos e textos,
// a mais parecida com a do Colégio Santa Cruz) e Caveat no estilo "álbum de
// recordação". Usadas pelo álbum e pelas outras páginas com a cara dele; o
// browser só baixa a face que a página de fato usa.
export function fontFaceAlbumCSS() {
  return facesCSS(FONTS.filter(f => f.family !== 'Inter'));
}

/** @param {typeof FONTS} faces */
function facesCSS(faces) {
  return faces.map(f =>
    `@font-face{font-family:'${f.family}';font-style:${f.style};font-weight:100 900;font-display:swap;` +
    `src:url(${f.path}) format('woff2');unicode-range:${f.unicodeRange}}`,
  ).join('\n');
}

// Preload só da face normal: é a que TODA página usa já no primeiro texto. O
// itálico aparece em poucas páginas e o browser o busca sozinho quando um
// <em> precisar.
//
// `crossorigin` é obrigatório mesmo sendo a mesma origem: fonte é SEMPRE
// buscada em modo CORS, e um preload sem o atributo fica num pool separado —
// o browser baixaria o arquivo duas vezes e ainda avisaria no console.
export function fontPreloadHTML() {
  const normal = FONTS.find(f => f.family === 'Inter' && f.style === 'normal');
  return normal ? `<link rel="preload" href="${normal.path}" as="font" type="font/woff2" crossorigin>` : '';
}

/**
 * Navegação fluida nas páginas do álbum (v3.8.3): a troca de página com uma
 * transição curta (View Transitions, sem JS) e o prefetch da página que a
 * pessoa já está tocando ou com o mouse em cima ("moderate": hover de 200 ms
 * ou toque). Só "prefetch" (baixa o HTML, não executa): a contagem de
 * aberturas ignora "Sec-Purpose: prefetch" (contaAberturaDaGaleria).
 * @param {string} nonce
 */
export function navegacaoFluidaHTML(nonce) {
  const regras = { prefetch: [{ where: { and: [{ href_matches: '/*' }, { not: { href_matches: '/api/*' } }, { not: { href_matches: '/dashboard*' } }, { not: { href_matches: '*/baixar/*' } }, { not: { href_matches: '/f/*' } }, { not: { href_matches: '/sair' } }] }, eagerness: 'moderate' }] };
  // v3.9.4: resposta NO TOQUE (antes a página ficava parada até o HTML novo
  // chegar): uma barra no topo e o cartão tocado esmaecido. Só para link
  // interno de página (nunca foto, download, API ou nova aba); "pageshow"
  // limpa ao voltar pelo histórico (bfcache).
  const toque = `(function(){var h=document.documentElement;addEventListener('click',function(e){if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a||(a.target&&a.target!=='_self')||a.hasAttribute('download'))return;var u=new URL(a.href,location.href);if(u.origin!==location.origin||(u.pathname===location.pathname&&u.search===location.search)||u.pathname.indexOf('/f/')===0||u.pathname.indexOf('/api/')===0||u.pathname.indexOf('/baixar/')>=0)return;var b=document.getElementById('nav-carrega');if(!b){b=document.createElement('div');b.id='nav-carrega';b.setAttribute('aria-hidden','true');document.body.appendChild(b)}var v=document.querySelector('[data-nav-alvo]');if(v)v.removeAttribute('data-nav-alvo');a.setAttribute('data-nav-alvo','');h.classList.add('navegando')});addEventListener('pageshow',function(){h.classList.remove('navegando')})})();`;
  return `<style>@view-transition{navigation:auto}@media (prefers-reduced-motion:reduce){@view-transition{navigation:none}}
#nav-carrega{position:fixed;left:0;right:0;top:0;height:3px;z-index:2147483646;pointer-events:none;background:#f9de4b;transform-origin:0 50%;transform:scaleX(0);opacity:0}
html.navegando #nav-carrega{opacity:1;animation:nav-carrega 6s cubic-bezier(.1,.7,.2,1) forwards}
html.navegando [data-nav-alvo]{opacity:.55;transition:opacity .12s ease-out}
@keyframes nav-carrega{from{transform:scaleX(.12)}to{transform:scaleX(.94)}}
@media (prefers-reduced-motion:reduce){html.navegando #nav-carrega{animation:none;transform:scaleX(.6)}}</style>
  ${nonce ? `<script type="speculationrules" nonce="${escape(nonce)}">${JSON.stringify(regras)}</script><script nonce="${escape(nonce)}" data-nav>${toque}</script>` : ''}`;
}

export function photoPreconnectHTML() {
  return '<link rel="preconnect" href="https://lh3.googleusercontent.com">';
}

// Beacon da Web Analytics da Cloudflare. Era a MESMA linha copiada na galeria e
// na página de projeto; virou função porque a correção abaixo precisava valer
// nas duas, e uma delas ficaria para trás — foi assim que o leitor de cookie de
// sessão divergiu.
//
// `escape()` além do `<`: o atributo é delimitado por ASPA SIMPLES e
// `JSON.stringify` não escapa `'`. Um token com apóstrofo fechava o atributo e
// o resto virava marcação. O token é secret do dono (CF_ANALYTICS_TOKEN), não
// entrada de visitante — mas um sink de HTML não deve depender de quem escreve
// o valor, e a função escapa uma vez para os dois chamadores.
/**
 * @param {string|null} token
 * @param {string} [nonce]
 */
export function analyticsBeaconHTML(token, nonce = '') {
  if (!token) return '';
  const cfg = JSON.stringify({ token: String(token) }).replace(/</g, '\\u003c');
  return `<script nonce="${escape(nonce)}" defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='${escape(cfg)}'></script>`;
}
