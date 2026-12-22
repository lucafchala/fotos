// Destaque máximo de um álbum no site (v3.3): a faixa no topo das páginas, o
// cartão grande no começo da home e o popup da primeira visita. Só aparece com
// a opção "Destaque máximo no site" marcada E o álbum LANÇADO (albumLancado:
// visível e fora do "Em breve"). Álbum família/privado nunca é destacado.
//
// Antes do lançamento, com a CONTAGEM (v6.1.10, pedido do dono em 03/12/2026:
// "revelar o álbum agora que tem o timer"): álbum de domínio próprio com o
// lançamento marcado e "Mostrar contagem" ligado também é destacado. A faixa e
// o cartão mostram o relógio, que corre sozinho (SCRIPT_DESTAQUE_CONTA), e o
// link vai para o domínio do álbum (a página "Em breve" com a contagem). Na
// hora, o texto vira "o álbum está no ar". O popup fica para o lançamento
// (ele aparece uma vez por aparelho; gastá-lo antes apagaria o de verdade).
//
// Cores do álbum da turma (o amarelo e o azul do Colégio Santa Cruz), sem
// depender do tema da página onde entra.

import { escape, origemDoAlbum, albumLancado, isRestrictedAccess, exigeAprovacao } from '../utils.js';
import { capaDoSite } from '../foto-rota.js';
import { DOMINIOS_DE_ALBUM } from '../config.js';
import { comCapasVisiveis } from '../drive.js';
import { dataDoLancamento, chegaEmHTML, SCRIPT_FUSO } from './em-breve.js';

/**
 * O ISO do lançamento quando o álbum está EM CONTAGEM: ainda não lançado, de
 * domínio próprio, com a data marcada no futuro e "Mostrar contagem" ligado
 * (o mesmo interruptor que põe o relógio no domínio do álbum). Senão, ''.
 * @param {import('../utils.js').Evento} e @param {number} [agora]
 */
export function emContagem(e, agora = Date.now()) {
  if (!e || albumLancado(e) || e.lancarContagem !== true || typeof e.lancarEm !== 'string') return '';
  const t = Date.parse(e.lancarEm);
  if (!Number.isFinite(t) || t <= agora) return '';
  if (origemDoAlbum(String(e.slug || '')) === 'https://fotos.lucafchala.com') return '';
  return new Date(t).toISOString();
}

/**
 * O álbum em destaque, ou null. Se houver mais de um marcado, vale o primeiro
 * fixado; senão, o primeiro da lista. Lançado ou em contagem (emContagem).
 * @param {import('../utils.js').Evento[]} eventos @param {number} [agora]
 */
export function albumEmDestaque(eventos, agora = Date.now()) {
  // Nunca o evento só para aprovados (v6.3.0): o destaque mostra título,
  // abertura e a capa (uma foto da festa) a qualquer visitante.
  const candidatos = (Array.isArray(eventos) ? eventos : []).filter(e => e && e.destaqueMaximo === true && !isRestrictedAccess(e) && !exigeAprovacao(e) && (albumLancado(e) || emContagem(e, agora)));
  return candidatos.find(e => e.pinned) || candidatos[0] || null;
}

/** Os textos e o link do destaque. @param {import('../utils.js').Evento} registro */
function dados(registro) {
  const e = comCapasVisiveis(registro);
  const slug = String(e.slug || '');
  const origem = origemDoAlbum(slug);
  const proprio = origem !== 'https://fotos.lucafchala.com';
  const doDominio = Object.values(DOMINIOS_DE_ALBUM).find(a => a.slug === slug);
  const capa = typeof e.thumbnailUrl === 'string' && /^https:\/\/lh3\.googleusercontent\.com\//.test(e.thumbnailUrl)
    ? e.thumbnailUrl
    : (Array.isArray(e.photos) ? e.photos.find(u => typeof u === 'string' && /^https:\/\/lh3\.googleusercontent\.com\//.test(u)) : '') || '';
  const texto = String(e.galeriaAbertura || '').trim().split(/\n/)[0].slice(0, 200);
  return {
    slug,
    titulo: String(e.title || slug),
    linha: doDominio ? doDominio.linha : 'Novo álbum',
    url: proprio ? `${origem}/` : `/galeria/${slug}`,
    mostra: proprio ? origem.replace(/^https:\/\//, '') : '',
    capa,
    texto,
    ate: emContagem(e),
  };
}

/** A faixa fina no topo da página. @param {import('../utils.js').Evento | null} e */
export function faixaDestaqueHTML(e) {
  if (!e) return '';
  const d = dados(e);
  // Em contagem: "chega em 9 de dezembro, às 16h" (sem JS) vira o relógio.
  const t = d.ate
    ? `<b>${escape(d.titulo)}</b> · <span class="dq-f-quando" data-dq-ate="${escape(d.ate)}">chega em ${escape(dataDoLancamento(d.ate))}</span>`
    : `<b>${escape(d.titulo)}</b> · o álbum está no ar`;
  return `<aside aria-label="Destaque"><a class="dq-faixa" href="${escape(d.url)}" data-acao="destaque-faixa"><span class="dq-f-k">${escape(d.linha)}</span><span class="dq-f-t">${t}</span><span class="dq-f-cta">${d.ate ? 'Abrir o site' : 'Ver o álbum'} <span aria-hidden="true">→</span></span></a></aside>`;
}

/**
 * O relógio da faixa e do cartão (antes do lançamento): um tique por segundo;
 * na hora, troca para "o álbum está no ar". Só sai quando há contagem.
 * @param {import('../utils.js').Evento | null} e @param {string} nonce
 */
export function contagemDestaqueHTML(e, nonce) {
  if (!e || !nonce || !emContagem(e)) return '';
  return `<script nonce="${escape(nonce)}">${SCRIPT_DESTAQUE_CONTA}</script>`;
}

// Fora de crase, dollar-chave e barra invertida: JS dentro de template literal.
export const SCRIPT_DESTAQUE_CONTA = `${SCRIPT_FUSO}(function () {
  var els = document.querySelectorAll('[data-dq-ate]');
  if (!els.length) return;
  var dois = function (n) { return n < 10 ? '0' + n : String(n); };
  function texto(falta) {
    var s = Math.floor(falta / 1000), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
    return 'faltam ' + (d ? d + (d === 1 ? ' dia, ' : ' dias, ') : '') + dois(h) + 'h ' + dois(m) + 'min ' + dois(s % 60) + 's';
  }
  function tique() {
    var algum = false;
    for (var i = 0; i < els.length; i++) {
      var el = els[i], ate = Date.parse(el.getAttribute('data-dq-ate')), falta = ate - Date.now();
      if (!(falta > 0)) {
        if (el.getAttribute('data-dq-fim') !== '1') {
          el.setAttribute('data-dq-fim', '1');
          if (el.classList.contains('dq-relogio')) { el.hidden = true; var no = el.parentNode && el.parentNode.querySelector('.dq-no-ar'); if (no) no.hidden = false; }
          else { el.textContent = 'o álbum está no ar'; var a = el.closest && el.closest('a'); var cta = a && a.querySelector('.dq-f-cta'); if (cta) cta.firstChild.textContent = 'Ver o álbum '; }
        }
        continue;
      }
      algum = true;
      if (el.classList.contains('dq-relogio')) {
        var s = Math.floor(falta / 1000), v = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
        var bs = el.querySelectorAll('b');
        for (var j = 0; j < bs.length && j < 4; j++) bs[j].textContent = j === 0 ? String(v[0]) : dois(v[j]);
      } else el.textContent = texto(falta);
    }
    if (algum) setTimeout(tique, 1000 - (Date.now() % 1000));
  }
  tique();
})();`;

/**
 * O cartão grande no começo da home.
 * @param {import('../utils.js').Evento | null} e
 * @param {((id: string) => string) | null} [assina] capa pelo site (/f/, #137); sem ele, pelo lh3
 */
export function cartaoDestaqueHTML(e, assina = null) {
  if (!e) return '';
  const d = dados(e);
  return `<section class="dq-cartao" aria-labelledby="dq-cartao-t">
    ${d.capa ? `<img class="dq-c-img" src="${escape(capaDoSite(e, d.capa, 1200, { assina }))}" alt="" decoding="async" fetchpriority="high" referrerpolicy="no-referrer">` : ''}
    <div class="dq-c-txt">
      <span class="dq-k">${escape(d.linha)}</span>
      <h2 id="dq-cartao-t">${escape(d.titulo)}</h2>
      ${d.texto ? `<p>${escape(d.texto)}</p>` : ''}
      ${d.ate ? `<p class="dq-quando">${chegaEmHTML(d.ate)}</p>
      <div class="dq-relogio" data-dq-ate="${escape(d.ate)}" role="timer" aria-label="Tempo até o lançamento"><span><b>–</b><i>dias</i></span><span><b>–</b><i>horas</i></span><span><b>–</b><i>min</i></span><span><b>–</b><i>seg</i></span></div>
      <p class="dq-no-ar" hidden>O álbum está no ar.</p>` : ''}
      <a class="dq-btn" href="${escape(d.url)}" data-acao="destaque-cartao">${d.ate ? 'Abrir o site' : 'Ver o álbum'}</a>${d.mostra ? `<span class="dq-dom">${escape(d.mostra)}</span>` : ''}
    </div>
  </section>`;
}

/**
 * O popup da primeira visita (uma vez por aparelho e álbum; a lembrança fica
 * só no localStorage). Sem JS, não aparece — a faixa e o cartão continuam.
 * @param {import('../utils.js').Evento | null} e
 * @param {string} nonce
 * @param {((id: string) => string) | null} [assina] como em cartaoDestaqueHTML
 */
export function popupDestaqueHTML(e, nonce, assina = null) {
  if (!e) return '';
  const d = dados(e);
  // Em contagem, sem popup: ele é uma vez por aparelho e fica para o lançamento.
  if (d.ate) return '';
  return `<dialog class="dq-pop" id="dq-pop" aria-labelledby="dq-pop-t">
    ${d.capa ? `<img src="${escape(capaDoSite(e, d.capa, 960, { assina }))}" alt="" decoding="async" loading="lazy" referrerpolicy="no-referrer">` : ''}
    <div class="dq-pop-txt">
      <span class="dq-k">${escape(d.linha)}</span>
      <p class="dq-pop-t" id="dq-pop-t">${escape(d.titulo)}</p>
      <p>O álbum está no ar. ${d.texto ? escape(d.texto) : ''}</p>
      <div class="dq-pop-acoes"><a class="dq-btn" href="${escape(d.url)}" data-acao="destaque-popup">Ver o álbum</a><button type="button" class="dq-agora-nao" data-dq="fechar">Agora não</button></div>
    </div>
  </dialog>
  <script nonce="${nonce}">(function () {
    var d = document.getElementById('dq-pop');
    if (!d || typeof d.showModal !== 'function') return;
    var k = 'dq-visto:' + ${JSON.stringify(d.slug).replace(/</g, '\\u003c')};
    try { if (localStorage.getItem(k)) return; } catch (e) { return; }
    function marca() { try { localStorage.setItem(k, String(Date.now())); } catch (e) {} }
    d.addEventListener('click', function (ev) { if (ev.target === d || (ev.target.getAttribute && ev.target.getAttribute('data-dq') === 'fechar')) { marca(); d.close(); } });
    d.addEventListener('cancel', marca);
    d.querySelector('.dq-btn').addEventListener('click', marca);
    setTimeout(function () { if (!document.hidden) d.showModal(); }, 1200);
  })();</script>`;
}

/** O CSS das três peças (paleta própria, independente do tema da página). */
export const DESTAQUE_CSS = `
.dq-faixa{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.2rem .8rem;min-height:44px;padding:.55rem 16px;background:#243580;color:#fff;text-decoration:none;font-size:.88rem;line-height:1.35;text-align:center}
.dq-faixa:hover .dq-f-cta{text-decoration:underline}
.dq-f-k{font-size:.68rem;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:#f9de4b}
.dq-f-t b{font-weight:700}
.dq-f-cta{font-weight:600;color:#f9de4b;white-space:nowrap}
.dq-cartao{position:relative;display:grid;grid-template-columns:1fr;overflow:hidden;margin:0 0 1.5rem;border-radius:16px;background:linear-gradient(135deg,#172154,#243580);color:#fff;border:1px solid #2f4196}
.dq-c-img{display:block;width:100%;height:100%;aspect-ratio:16/9;object-fit:cover;background:#1a2560}
.dq-c-txt{padding:1.4rem 1.4rem 1.5rem}
.dq-k{display:block;font-size:.7rem;font-weight:600;letter-spacing:.18em;text-transform:uppercase;color:#f9de4b}
.dq-cartao h2{font-size:clamp(1.9rem,5vw,3rem);font-weight:800;line-height:1;letter-spacing:-.02em;margin:.4rem 0 .6rem;overflow-wrap:anywhere}
.dq-cartao p{color:#d6dbef;line-height:1.55;max-width:34rem}
.dq-btn{display:inline-flex;align-items:center;min-height:46px;margin-top:1rem;padding:0 1.3rem;border-radius:999px;background:#f9de4b;color:#141a33;font-weight:700;text-decoration:none}
.dq-btn:hover{filter:brightness(1.05)}
.dq-quando{margin-top:.2rem;font-weight:600;color:#fff}
.dq-relogio{display:flex;gap:.5rem;margin-top:.8rem}
.dq-relogio span{display:flex;flex-direction:column;align-items:center;min-width:3.6rem;padding:.5rem .3rem;border-radius:10px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14)}
.dq-relogio b{font-size:1.6rem;font-weight:800;line-height:1.1;font-variant-numeric:tabular-nums;color:#f9de4b}
.dq-relogio i{font-style:normal;font-size:.7rem;letter-spacing:.08em;text-transform:uppercase;color:#aab3d6}
.dq-f-quando{font-variant-numeric:tabular-nums}
.dq-dom{display:inline-block;margin:1rem 0 0 .9rem;font-size:.85rem;color:#aab3d6;vertical-align:middle}
@media (min-width:760px){.dq-cartao{grid-template-columns:1.2fr 1fr}.dq-c-img{aspect-ratio:auto;min-height:300px}.dq-c-txt{align-self:center;padding:2rem}}
.dq-pop{margin:auto;width:min(26rem,calc(100vw - 2rem));padding:0;border:0;border-radius:18px;overflow:hidden;background:#172154;color:#fff;box-shadow:0 30px 80px rgba(0,0,0,.5)}
.dq-pop::backdrop{background:rgba(5,8,20,.7)}
.dq-pop img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;background:#1a2560}
.dq-pop-txt{padding:1.2rem 1.3rem 1.3rem}
.dq-pop-t{font-size:1.7rem;font-weight:800;letter-spacing:-.02em;margin:.3rem 0 .4rem}
.dq-pop p{color:#d6dbef;line-height:1.5;font-size:.95rem}
.dq-pop-acoes{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem 1rem}
.dq-agora-nao{min-height:44px;margin-top:1rem;padding:0 .4rem;background:none;border:0;color:#aab3d6;font:inherit;font-size:.9rem;text-decoration:underline;cursor:pointer}
@media (prefers-reduced-motion: no-preference){.dq-pop[open]{animation:dq-sobe .35s ease-out}@keyframes dq-sobe{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}}
`;

/**
 * Os dados do destaque para os OUTROS sites (GET /api/destaque, CORS aberto).
 * Só o que o aviso desenha; nada de e-mail, pasta ou ID do Drive.
 * @param {import('../utils.js').Evento | null} e
 */
export function destaqueParaApi(e) {
  if (!e) return { ativo: false };
  const d = dados(e);
  return { ativo: true, slug: d.slug, titulo: d.titulo, linha: d.linha, url: new URL(d.url, 'https://fotos.lucafchala.com').toString(), ...(d.ate ? { ate: d.ate, quando: dataDoLancamento(d.ate) } : {}) };
}

// O script que os outros sites incluem (uma linha: `<script src=
// "https://fotos.lucafchala.com/destaque.js" async></script>`). Pergunta a
// /api/destaque se há álbum lançado e, se houver, desenha a faixa no topo,
// dentro de um shadow root (o CSS do site não a afeta, e ela não afeta o
// site). Fechar esconde por 3 dias, só naquele aparelho. Não roda no próprio
// fotos.lucafchala.com nem no domínio do álbum (lá a faixa vem do servidor).
// Sem cookie, sem rastreio: o pedido sai com `credentials: 'omit'`.
export const DESTAQUE_EMBED_JS = `(function () {
  var h = location.hostname;
  if (h === 'fotos.lucafchala.com' || ${JSON.stringify(Object.keys(DOMINIOS_DE_ALBUM))}.indexOf(h.replace(/^www\\./, '')) >= 0) return;
  if (!window.fetch || !document.body || !document.body.attachShadow) return;
  fetch('https://fotos.lucafchala.com/api/destaque', { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !d.ativo || typeof d.url !== 'string' || d.url.indexOf('https://') !== 0) return;
    var ate = typeof d.ate === 'string' ? Date.parse(d.ate) : NaN;
    var conta = ate > Date.now();
    // Fechar o aviso da contagem não esconde o do lançamento (chave própria).
    var k = 'lfc-destaque-fechado:' + d.slug + (conta ? ':contagem' : '');
    try { var t = Number(localStorage.getItem(k)); if (t && Date.now() - t < 3 * 864e5) return; } catch (e) {}
    var host = document.createElement('div');
    host.setAttribute('data-lfc-destaque', '');
    var raiz = host.attachShadow({ mode: 'closed' });
    var css = document.createElement('style');
    css.textContent = ':host{all:initial;display:block}.f{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.2rem .8rem;min-height:44px;padding:.5rem 52px .5rem 16px;background:#243580;color:#fff;font:14px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;position:relative;box-sizing:border-box}a{color:inherit;text-decoration:none;display:contents}.k{font-size:11px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:#f9de4b}b{font-weight:700}.c{font-weight:600;color:#f9de4b;white-space:nowrap}a:hover .c{text-decoration:underline}button{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:44px;height:44px;border:0;background:none;color:#aab3d6;font-size:20px;cursor:pointer}button:focus-visible,a:focus-visible .c{outline:2px solid #f9de4b;outline-offset:2px}';
    var f = document.createElement('div'); f.className = 'f'; f.setAttribute('role', 'region'); f.setAttribute('aria-label', 'Aviso');
    var a = document.createElement('a'); a.href = d.url;
    var s1 = document.createElement('span'); s1.className = 'k'; s1.textContent = d.linha || 'Novo álbum';
    var s2 = document.createElement('span'); var b = document.createElement('b'); b.textContent = d.titulo || ''; s2.appendChild(b);
    var q = document.createTextNode(conta ? ' · chega em ' + (d.quando || '') : ' · o álbum está no ar'); s2.appendChild(q);
    var s3 = document.createElement('span'); s3.className = 'c'; s3.textContent = conta ? 'Abrir o site →' : 'Ver o álbum →';
    if (conta) {
      var dois = function (n) { return n < 10 ? '0' + n : String(n); };
      var tique = function () {
        var falta = ate - Date.now();
        if (!(falta > 0)) { q.textContent = ' · o álbum está no ar'; s3.textContent = 'Ver o álbum →'; return; }
        var t = Math.floor(falta / 1000), dd = Math.floor(t / 86400);
        q.textContent = ' · faltam ' + (dd ? dd + (dd === 1 ? ' dia, ' : ' dias, ') : '') + dois(Math.floor(t / 3600) % 24) + 'h ' + dois(Math.floor(t / 60) % 60) + 'min ' + dois(t % 60) + 's';
        setTimeout(tique, 1000 - (Date.now() % 1000));
      };
      tique();
    }
    a.appendChild(s1); a.appendChild(s2); a.appendChild(s3);
    var x = document.createElement('button'); x.type = 'button'; x.setAttribute('aria-label', 'Fechar aviso'); x.textContent = '×';
    x.addEventListener('click', function () { try { localStorage.setItem(k, String(Date.now())); } catch (e) {} host.remove(); });
    f.appendChild(a); f.appendChild(x); raiz.appendChild(css); raiz.appendChild(f);
    document.body.insertBefore(host, document.body.firstChild);
  }).catch(function () {});
})();`;
