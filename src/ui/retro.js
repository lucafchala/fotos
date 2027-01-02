// A porta da retrospectiva (o tocador está em src/navegador/retro/): o anel ao lado do título do
// álbum e o script pequeno que só busca o tocador no toque. Vale para álbum aberto com
// eventos que bastem; a da pessoa sai do resultado da busca pelo rosto (indice-comum.js).

import { SCRIPTS } from '../content/min.js';
import { escape, jsonParaScript } from '../html.js';

/** Eventos com capa para valer uma história da turma. */
export const RETRO_MIN_EVENTOS = 6;

/**
 * O anel: a capa num círculo, como nas histórias do Instagram. Nasce escondido; o script
 * mostra quando o navegador dá conta.
 * @param {string} capa o endereço da foto (pequena)
 */
export function anelHTML(capa) {
  return `<button type="button" class="al-retro" id="al-retro" hidden><span class="al-retro-anel"><img src="${escape(capa)}" alt="" width="64" height="64" decoding="async" referrerpolicy="no-referrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.500v13l11-6.500z"/></svg></span><span class="al-retro-t">Retrospectiva</span></button>`;
}

/**
 * Os dados e o script da porta. `titulo`, `selo` e `endereco` aparecem na história.
 * @param {{ titulo: string, selo: string, endereco: string }} d
 * @param {string} nonce
 */
export function retroHTML(d, nonce) {
  return `<script type="application/json" id="rt-dados" nonce="${nonce}">${jsonParaScript({ ...d, js: SCRIPTS.retro.path })}</script>
  <script nonce="${nonce}">${SCRIPT_RETRO}</script>`;
}

export const RETRO_CSS = `.al-tit-linha{display:flex;align-items:center;gap:clamp(1rem,3vw,2.2rem);margin-bottom:.6rem}
.al-tit-linha .al-tit{min-width:0}
.al-retro{flex:none;display:grid;justify-items:center;gap:.35rem;min-width:84px;padding:.2rem;border:0;background:none;color:var(--txt);font:600 .8125rem/1.2 inherit;font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.al-retro[hidden]{display:none}
.al-retro-anel{position:relative;display:block;width:72px;height:72px;padding:3px;border-radius:50%;background:conic-gradient(from 200deg,var(--sol),#fff6c9,var(--sol) 55%,#c9a91c,var(--sol));transition:transform .2s cubic-bezier(.22,1,.36,1)}
.al-retro-anel img{display:block;width:100%;height:100%;border-radius:50%;border:3px solid var(--bg);object-fit:cover;background:var(--esqueleto)}
.al-retro-anel svg{position:absolute;inset:0;margin:auto;width:30px;height:30px;fill:#fff;filter:drop-shadow(0 1px 4px rgba(0,0,0,.8))}
.al-retro:active .al-retro-anel{transform:scale(.94)}
.al-retro[aria-busy="true"] .al-retro-anel{animation:al-retro-gira 1s linear infinite}
@keyframes al-retro-gira{to{transform:rotate(1turn)}}
@media (hover:hover){.al-retro:hover .al-retro-anel{transform:scale(1.05)}}
@media (prefers-reduced-motion:reduce){.al-retro-anel{transition:none}.al-retro[aria-busy="true"] .al-retro-anel{animation:none;opacity:.6}}`;

// Fora de crase, dollar-chave e barra invertida: é JS dentro de template literal.
export const SCRIPT_RETRO = `(function () {
  var d = document.getElementById('rt-dados');
  if (!d || !window.Promise || !window.HTMLDialogElement || !document.createElement('canvas').getContext) return;
  var D = JSON.parse(d.textContent || '{}'), pedido = null;
  function traz() {
    if (!pedido) pedido = new Promise(function (ok, falha) {
      var s = document.createElement('script');
      s.src = D.js;
      s.onload = function () { if (window.fotosRetro) ok(window.fotosRetro); else falha(new Error('vazio')); };
      s.onerror = function () { pedido = null; s.remove(); falha(new Error('rede')); };
      document.head.appendChild(s);
    });
    return pedido;
  }
  // Os eventos da linha do tempo, como a página já os mostra: nome, ano e capa.
  function eventos() {
    var lista = [], ano = '';
    document.querySelectorAll('#eventos .al-ano, #eventos .al-mes, #eventos .ix-card').forEach(function (n) {
      if (!n.classList.contains('ix-card')) { var a = (n.textContent || '').trim().slice(-4); ano = Number(a) > 1900 ? a : ''; return; }
      var im = n.querySelector('img'), b = n.querySelector('.al-nm b'), p = im ? (im.getAttribute('src') || '').split('/') : [];
      if (!b || p[1] !== 'f' || !p[3]) return;
      lista.push({ cap: n.getAttribute('data-cap'), nome: b.textContent, ano: ano, fotos: [{ id: decodeURIComponent(p[2]), k: decodeURIComponent(p[3].split('k=')[1] || '') }] });
    });
    return lista;
  }
  function toca(bt, dados) {
    bt.setAttribute('aria-busy', 'true');
    var t = bt.querySelector('.al-retro-t') || bt, antes = t.textContent;
    // O som nasce aqui, dentro do toque: depois de buscar o tocador, o iPhone já não deixa.
    var Som = window.AudioContext || window.webkitAudioContext;
    try { dados.som = Som ? new Som() : null; if (dados.som) dados.som.resume(); } catch (e) { dados.som = null; }
    traz().then(function (r) {
      dados.titulo = D.titulo; dados.selo = D.selo; dados.endereco = D.endereco; dados.volta = bt;
      r.abre(dados);
    }).catch(function () {
      t.textContent = 'Sem conexão';
      setTimeout(function () { t.textContent = antes; }, 3000);
    }).then(function () { bt.removeAttribute('aria-busy'); });
  }
  // A da pessoa: quem chama é a busca pelo rosto, com os eventos e as fotos dela.
  window.fotosRetroAbre = function (bt, lista, total) {
    var anos = {};
    eventos().forEach(function (e) { anos[e.cap] = e.ano; });
    toca(bt, { pessoal: true, total: total, nEventos: lista.length, eventos: lista.map(function (e) { return { nome: e.nome, ano: anos[e.cap] || '', fotos: e.fotos }; }) });
  };
  var bt = document.getElementById('al-retro');
  if (!bt) return;
  bt.hidden = false;
  bt.addEventListener('pointerdown', function () { traz().catch(function () { /* o toque tenta de novo */ }); });
  bt.addEventListener('click', function () {
    var lista = eventos(), anos = lista.map(function (e) { return e.ano; }).filter(Boolean), um = anos[0], outro = anos[anos.length - 1];
    var capa = (bt.querySelector('img').getAttribute('src') || '').split('/');
    if (!lista.length) return;
    toca(bt, { pessoal: false, eventos: lista, nEventos: document.querySelectorAll('#eventos .al-card').length, anos: um && outro && um !== outro ? 'de ' + um + ' a ' + outro : um || '', capa: { id: decodeURIComponent(capa[2] || ''), k: decodeURIComponent((capa[3] || '').split('k=')[1] || '') } });
  });
})();`;
