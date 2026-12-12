// As duas páginas do evento só para aprovados (v6.3.0, src/acesso.js):
//
//   paginaDoCadeadoHTML — o que vê quem ainda não tem acesso: o pedido com o
//     nome e uma selfie, ou "aguardando". Sem foto nenhuma do evento, sem o
//     link do Drive, sem cartão de link com capa: nada do evento sai daqui
//     além do título. no-store e noindex (src/index.js, respondeCadeado).
//   paginaDosPedidosHTML — a página de quem aprova (o dono e a editora, em
//     entrenos2026.com/acesso): os pedidos com a selfie, aprovar e recusar com
//     um toque, a lista de formandos, quem já entrou e o "Fechar todos". Pensada
//     para o celular. Os dados vêm de /api/acesso/painel; o que a pessoa
//     digitou entra na página SEMPRE por textContent, nunca como HTML.

import { escape, fontFaceAlbumCSS } from '../utils.js';
import { honeypotFieldHTML, HONEYPOT_FIELD } from '../security.js';
import { PALETA_ALBUM as P, ACESSO_NOME_MAX, ACESSO_RECADO_MAX, ACESSO_PEDIDO_VALIDADE_DIAS } from '../config.js';
import { JS_REDUZ_SELFIE } from './indice-comum.js';

/** A marca do álbum com domínio próprio (`marcaDoAlbum`); null: a do site. @typedef {{ icone: string, apple: string } | null} Marca */

// O texto do aceite da selfie: guardado com o pedido? Não — o pedido guarda só
// que houve aceite (o servidor recusa sem ele); o texto canônico é este, e a
// Privacidade descreve o mesmo.
export const ACESSO_ACEITE = `Autorizo que a minha selfie seja vista só por quem aprova os pedidos. Ela é apagada assim que o pedido é decidido (no máximo em ${ACESSO_PEDIDO_VALIDADE_DIAS} dias) e não passa por reconhecimento facial.`;

const ICONE_CADEADO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
export { ICONE_CADEADO };

const CSS_BASE = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{color-scheme:dark}
body{min-height:100vh;background:${P.bg};color:${P.txt};font-family:'Open Sans',system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:16px;line-height:1.55;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;padding:24px 16px 48px}
main{width:min(34rem,100%);margin:0 auto}
:focus-visible{outline:2px solid ${P.sol};outline-offset:3px}
a{color:${P.sol}}
.k{display:block;font-size:.75rem;font-weight:600;letter-spacing:.2em;text-transform:uppercase;color:${P.sol};line-height:1.7}
h1{font-weight:800;font-size:clamp(2rem,9vw,3rem);line-height:1.05;letter-spacing:-.01em;margin:.4rem 0 .8rem;text-wrap:balance}
h2{font-size:1.15rem;margin:2rem 0 .6rem}
p{color:${P.txt2}}
.selo{display:inline-flex;align-items:center;gap:.45rem;padding:.3rem .8rem;border-radius:999px;background:${P.card2};border:1px solid ${P.borda};color:${P.txt};font-size:.85rem;font-weight:600;margin-bottom:1rem}
.selo svg{width:16px;height:16px;color:${P.sol}}
form,.caixa{display:flex;flex-direction:column;gap:.9rem;margin-top:1.4rem}
label.campo{display:flex;flex-direction:column;gap:.35rem;font-weight:600;font-size:.95rem}
label.campo small{font-weight:400;color:${P.mudo}}
input[type=text],textarea{min-height:48px;padding:.7rem 1rem;border-radius:12px;border:1px solid ${P.borda};background:${P.card};color:${P.txt};font:inherit;font-size:16px}
textarea{min-height:10rem;resize:vertical}
input:focus,textarea:focus{border-color:${P.sol};outline:none}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;min-height:48px;padding:0 1.3rem;border-radius:999px;border:1px solid ${P.borda};background:${P.card2};color:${P.txt};font:inherit;font-weight:700;cursor:pointer;text-decoration:none;transition:transform .15s cubic-bezier(.22,1,.36,1)}
.btn:active{transform:scale(.97)}
.btn[disabled]{opacity:.45;cursor:not-allowed}
.b1{background:${P.sol};border-color:${P.sol};color:#141a33}
.perigo{border-color:#a3412f;color:#f3b4a6}
.linha{display:flex;flex-wrap:wrap;gap:.6rem}
.aceite{display:flex;gap:.7rem;align-items:flex-start;font-size:.9rem;color:${P.txt2}}
.aceite input{width:22px;height:22px;flex:none;margin-top:.1rem;accent-color:${P.sol}}
.previa{display:none;width:9rem;height:9rem;object-fit:cover;border-radius:50%;border:2px solid ${P.sol}}
.previa.tem{display:block}
.erro{color:#f0b46a;min-height:1.4em}
.ok{color:#9ad59a}
.volta{display:inline-block;margin-top:2.4rem;color:${P.txt2};font-size:.9rem}
.hp-field{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition-duration:.01ms!important}}
`;

/**
 * @param {{ titulo: string, rotulo: string, nonce: string, corpo: string, scripts?: string, marca?: Marca }} p
 */
function pagina({ titulo, rotulo, nonce, corpo, scripts = '', marca = null }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="${P.bg}">
<title>${escape(titulo)}</title>
<link rel="icon" type="image/svg+xml" href="${marca ? marca.icone : '/icon.svg'}">
<link rel="apple-touch-icon" href="${marca ? marca.apple : '/apple-touch-icon.png'}">
<link rel="manifest" href="${marca ? '/manifest-album.json' : '/manifest.json'}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escape(rotulo)}">
<meta property="og:description" content="Só para a turma: peça acesso com o seu nome e uma selfie.">
<style>${fontFaceAlbumCSS()}${CSS_BASE}</style>
</head>
<body>
<main>
${corpo}
</main>
${scripts}
</body>
</html>`;
}

/**
 * @typedef {'pedir' | 'recusado' | 'aguardando' | 'aprovado-em-breve' | 'indisponivel'} EstadoDoCadeado
 */

/**
 * A tela do cadeado: pedir acesso, ou o estado do pedido deste aparelho.
 * @param {{
 *   slug: string, titulo: string, linha: string, voltar: string, nonce: string,
 *   estado: EstadoDoCadeado, nome?: string, emBreve?: boolean,
 *   formToken?: string, siteKey?: string, marca?: Marca,
 * }} p
 */
export function paginaDoCadeadoHTML({ slug, titulo, linha, voltar, nonce, estado, nome = '', emBreve = false, formToken = '', siteKey = '', marca = null }) {
  const topo = `${linha ? `<span class="k">${escape(linha)}</span>` : ''}<h1>${escape(titulo)}</h1><span class="selo">${ICONE_CADEADO}Só para a turma</span>`;
  const rodape = `<a class="volta" href="${escape(voltar)}">← Voltar ao álbum</a>`;
  if (estado === 'aguardando') {
    return pagina({
      titulo: `${titulo} · pedido enviado`, rotulo: titulo, nonce, marca,
      corpo: `${topo}<p role="status"><b class="ok">Pedido enviado${nome ? `, ${escape(nome)}` : ''}.</b> Assim que aprovarem, abra esta página de novo.</p>
<div class="caixa"><a class="btn b1" href="">Já fui aprovado?</a></div>
<p style="margin-top:1rem;font-size:.9rem">O pedido vale por ${ACESSO_PEDIDO_VALIDADE_DIAS} dias e só funciona neste aparelho e neste navegador.</p>${rodape}`,
    });
  }
  if (estado === 'aprovado-em-breve') {
    return pagina({ titulo, rotulo: titulo, nonce, marca, corpo: `${topo}<p role="status"><b class="ok">Você já tem acesso.</b> As fotos ainda estão chegando: volte em breve.</p>${rodape}` });
  }
  if (estado === 'indisponivel') {
    return pagina({ titulo, rotulo: titulo, nonce, marca, corpo: `${topo}<p role="alert">O pedido de acesso está fora do ar agora. Tente de novo mais tarde.</p>${rodape}` });
  }
  const aviso = estado === 'recusado'
    ? '<p class="erro" role="alert">O seu último pedido não foi aprovado. Se foi engano, peça de novo, com uma selfie em que dê para ver o seu rosto.</p>'
    : '';
  const corpo = `${topo}
<p>As fotos desta festa são só para quem estava lá. Peça acesso com o seu nome e uma selfie: quem organiza o álbum olha e libera.${emBreve ? ' As fotos ainda estão chegando, mas você já pode pedir.' : ''}</p>
${aviso}
<form id="ac-form" data-slug="${escape(slug)}" data-ts="${escape(siteKey)}" data-token="${escape(formToken)}" novalidate>
  <label class="campo">Seu nome completo
    <input type="text" id="ac-nome" name="nome" autocomplete="name" maxlength="${ACESSO_NOME_MAX}" required>
  </label>
  <label class="campo">Quem é você? <small>Opcional para formando. Para os outros: "namorada do Fulano", "irmão da Beltrana".</small>
    <input type="text" id="ac-recado" name="recado" maxlength="${ACESSO_RECADO_MAX}">
  </label>
  <div>
    <p style="font-weight:600;color:${P.txt};margin-bottom:.5rem">Uma selfie</p>
    <p style="font-size:.9rem;margin-bottom:.7rem">De frente, com o rosto todo aparecendo. Só quem aprova vê.</p>
    <img class="previa" id="ac-previa" alt="A sua selfie">
    <div class="linha" style="margin-top:.7rem">
      <button type="button" class="btn" id="ac-tirar">Tirar selfie</button>
      <button type="button" class="btn" id="ac-escolher">Escolher uma foto</button>
    </div>
    <input type="file" id="ac-camera" accept="image/*" capture="user" hidden>
    <input type="file" id="ac-arquivo" accept="image/*" hidden>
  </div>
  <label class="aceite"><input type="checkbox" id="ac-aceite"><span>${escape(ACESSO_ACEITE)} <a href="/privacidade#acesso-aprovacao" target="_blank" rel="noopener">Como funciona</a>.</span></label>
  ${honeypotFieldHTML()}
  <div id="ac-ts"></div>
  <p class="erro" id="ac-erro" role="alert"></p>
  <button type="submit" class="btn b1" id="ac-enviar">Pedir acesso</button>
</form>
<noscript><p class="erro">O pedido precisa de JavaScript (para a selfie).</p></noscript>
${rodape}`;
  return pagina({
    titulo, rotulo: titulo, nonce, marca, corpo,
    scripts: `<script nonce="${escape(nonce)}">${SCRIPT_PEDIDO}</script>`,
  });
}

// O pedido: reduz a selfie no aparelho, pega o token do Turnstile e manda.
// Fora de crase, dollar-chave e barra invertida: JS dentro de template literal.
const SCRIPT_PEDIDO = `(function () {
  var f = document.getElementById('ac-form');
  if (!f || !window.fetch) return;
  var erro = document.getElementById('ac-erro');
  var enviar = document.getElementById('ac-enviar');
  var previa = document.getElementById('ac-previa');
  var selfie = '';
  var token = '';
  var widget = null;
  function msg(t) { erro.textContent = t || ''; }
  ${JS_REDUZ_SELFIE}
  function escolhida(inp) {
    var arq = inp.files && inp.files[0];
    inp.value = '';
    if (!arq) return;
    msg('');
    reduz(arq).then(function (b64) {
      selfie = b64;
      previa.src = 'data:image/jpeg;base64,' + b64;
      previa.classList.add('tem');
    }, function (e) { msg(e && e.message ? e.message : 'Não consegui abrir essa foto.'); });
  }
  var cam = document.getElementById('ac-camera');
  var arq = document.getElementById('ac-arquivo');
  document.getElementById('ac-tirar').addEventListener('click', function () { cam.click(); });
  document.getElementById('ac-escolher').addEventListener('click', function () { arq.click(); });
  cam.addEventListener('change', function () { escolhida(cam); });
  arq.addEventListener('change', function () { escolhida(arq); });
  var sc = document.createElement('script');
  sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  sc.async = true;
  sc.onload = function () {
    if (!window.turnstile) { msg('A verificação de segurança não carregou (um bloqueador pode estar impedindo).'); return; }
    widget = window.turnstile.render('#ac-ts', {
      sitekey: f.getAttribute('data-ts'),
      callback: function (t) { token = t; },
      'expired-callback': function () { token = ''; },
      'error-callback': function () { token = ''; }
    });
  };
  sc.onerror = function () { msg('A verificação de segurança não carregou (um bloqueador pode estar impedindo).'); };
  document.head.appendChild(sc);
  f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var nome = document.getElementById('ac-nome').value.trim();
    if (nome.replace(/[^A-Za-zÀ-ÿ]/g, '').length < 2) { msg('Escreva o seu nome completo.'); return; }
    if (!selfie) { msg('Falta a selfie.'); return; }
    if (!document.getElementById('ac-aceite').checked) { msg('Marque a autorização da selfie.'); return; }
    if (!token) { msg('Espere a verificação de segurança terminar.'); return; }
    var hp = document.getElementById('${HONEYPOT_FIELD}');
    enviar.disabled = true;
    msg('');
    fetch('/api/acesso/pedir', {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: f.getAttribute('data-slug'), nome: nome, recado: document.getElementById('ac-recado').value, selfie: selfie, aceite: true, form_token: f.getAttribute('data-token'), turnstileToken: token, ${HONEYPOT_FIELD}: hp ? hp.value : '' })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; });
    }).then(function (x) {
      if (x.ok) { location.reload(); return; }
      enviar.disabled = false;
      token = '';
      if (widget !== null && window.turnstile) window.turnstile.reset(widget);
      msg(x.j && x.j.error ? x.j.error : 'Não deu para enviar agora. Tente de novo.');
    }, function () {
      enviar.disabled = false;
      msg('Sem conexão. Tente de novo.');
    });
  });
})();`;

/**
 * A página de quem aprova. Os dados chegam por /api/acesso/painel.
 * @param {{ slug: string, titulo: string, linha: string, voltar: string, nonce: string, marca?: Marca }} p
 */
export function paginaDosPedidosHTML({ slug, titulo, linha, voltar, nonce, marca = null }) {
  const corpo = `${linha ? `<span class="k">${escape(linha)}</span>` : ''}<h1>${escape(titulo)}</h1>
<span class="selo">${ICONE_CADEADO}Pedidos de acesso</span>
<p id="pd-resumo" role="status">Carregando…</p>
<p class="erro" id="pd-erro" role="alert"></p>
<section aria-labelledby="pd-t1"><h2 id="pd-t1">Esperando</h2><div id="pd-pendentes" class="pd-lista"></div></section>
<section aria-labelledby="pd-t2"><h2 id="pd-t2">Quem já entrou</h2><div id="pd-pessoas" class="pd-lista"></div></section>
<section aria-labelledby="pd-t3"><h2 id="pd-t3">Lista de formandos</h2>
  <p style="font-size:.9rem">Um nome por linha. Ela só marca o pedido como "na lista" ou "fora da lista": quem decide é você, olhando a selfie. Fica guardada no site, nunca no código.</p>
  <div class="caixa"><textarea id="pd-lista" aria-label="Lista de formandos" spellcheck="false"></textarea>
  <div class="linha"><button type="button" class="btn" id="pd-salvar">Salvar a lista</button></div>
  <details id="pd-faltam-box"><summary id="pd-faltam-t">Ainda não pediram</summary><p id="pd-faltam" style="margin-top:.6rem"></p></details></div>
</section>
<section aria-labelledby="pd-t4"><h2 id="pd-t4">Emergência</h2>
  <p style="font-size:.9rem">"Fechar todos" tira o acesso de todo mundo na hora (em todos os aparelhos). Quem quiser voltar pede de novo.</p>
  <div class="caixa"><div class="linha"><button type="button" class="btn perigo" id="pd-fechar">Fechar todos</button></div></div>
</section>
<a class="volta" href="${escape(voltar)}">← Voltar ao álbum</a>`;
  const css = `<style>
.pd-lista{display:flex;flex-direction:column;gap:.8rem}
.pd-card{display:flex;gap:.9rem;padding:.9rem;border:1px solid ${P.borda};border-radius:16px;background:${P.card}}
.pd-card img{width:6.5rem;height:6.5rem;flex:none;object-fit:cover;border-radius:12px;background:${P.card2}}
.pd-info{display:flex;flex-direction:column;gap:.3rem;min-width:0;flex:1}
.pd-nome{font-weight:700;font-size:1.05rem;overflow-wrap:anywhere}
.pd-tag{align-self:flex-start;padding:.1rem .55rem;border-radius:999px;font-size:.78rem;font-weight:700}
.pd-sim{background:#1f3a24;color:#9ad59a}.pd-nao{background:#3d2f14;color:#f0c46a}
.pd-alerta{color:#f0b46a;font-size:.88rem;font-weight:600}
.pd-meta{color:${P.mudo};font-size:.82rem}
.pd-acoes{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.4rem}
.pd-acoes .btn{min-height:44px;padding:0 1rem}
.pd-pessoa{padding:.8rem .9rem;border:1px solid ${P.borda};border-radius:14px;background:${P.card}}
.pd-ap{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.5rem;margin-top:.5rem;font-size:.9rem;color:${P.txt2}}
.pd-vazio{color:${P.mudo};font-size:.92rem}
@media (max-width:420px){.pd-card{flex-direction:column}.pd-card img{width:100%;height:auto;aspect-ratio:1}}
</style>`;
  return pagina({
    titulo: `Pedidos · ${titulo}`, rotulo: titulo, nonce, marca, corpo: css + corpo,
    scripts: `<script type="application/json" id="pd-dados" nonce="${escape(nonce)}">${JSON.stringify({ slug }).replace(/</g, '\\u003c')}</script><script nonce="${escape(nonce)}">${SCRIPT_PEDIDOS}</script>`,
  });
}

// A página de quem aprova. Tudo que veio do pedido (nome, recado, aparelho)
// entra por textContent. Fora de crase, dollar-chave e barra invertida.
const SCRIPT_PEDIDOS = `(function () {
  var D = JSON.parse(document.getElementById('pd-dados').textContent || '{}');
  var slug = D.slug;
  var erro = document.getElementById('pd-erro');
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; }
  function quando(iso) { try { return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  function api(caminho, corpo) {
    erro.textContent = '';
    return fetch(caminho, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ slug: slug }, corpo)) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Não deu certo agora.'); return j; }); });
  }
  function falhou(e) { erro.textContent = e && e.message ? e.message : 'Não deu certo agora.'; }
  function botao(txt, cls, fn) {
    var b = el('button', 'btn ' + (cls || ''), txt);
    b.type = 'button';
    b.addEventListener('click', function () { b.disabled = true; fn().then(carrega, function (e) { b.disabled = false; falhou(e); }); });
    return b;
  }
  function pendente(p, limite) {
    var card = el('article', 'pd-card');
    var img = el('img');
    img.alt = 'Selfie de ' + p.nome;
    img.loading = 'lazy';
    img.src = '/api/acesso/selfie/' + encodeURIComponent(slug) + '/' + encodeURIComponent(p.id);
    card.appendChild(img);
    var info = el('div', 'pd-info');
    info.appendChild(el('span', 'pd-nome', p.nome));
    info.appendChild(el('span', 'pd-tag ' + (p.naLista ? 'pd-sim' : 'pd-nao'), p.naLista ? 'Na lista: ' + p.naLista : 'Fora da lista'));
    if (p.recado) info.appendChild(el('span', '', '“' + p.recado + '”'));
    if (p.bloqueado) info.appendChild(el('span', 'pd-alerta', 'Este nome já tem ' + plural(p.aparelhosDoNome, 'aparelho', 'aparelhos') + ' (o limite é ' + limite + '). Para aprovar, libere um aparelho em "Quem já entrou".'));
    else if (p.aparelhosDoNome > 0) info.appendChild(el('span', 'pd-alerta', 'Este nome já tem ' + plural(p.aparelhosDoNome, 'aparelho aprovado', 'aparelhos aprovados') + '. Confira a selfie: pode ser outra pessoa.'));
    if (p.outrosPedidos > 0) info.appendChild(el('span', 'pd-alerta', 'Há mais ' + plural(p.outrosPedidos, 'pedido', 'pedidos') + ' com este nome esperando.'));
    info.appendChild(el('span', 'pd-meta', (p.aparelho || 'Aparelho') + ' · ' + quando(p.criadoEm)));
    var acoes = el('div', 'pd-acoes');
    var ok = botao('Aprovar', 'b1', function () { return api('/api/acesso/decidir', { id: p.id, decisao: 'aprovar' }); });
    if (p.bloqueado) ok.disabled = true;
    acoes.appendChild(ok);
    acoes.appendChild(botao('Recusar', '', function () { return api('/api/acesso/decidir', { id: p.id, decisao: 'recusar' }); }));
    info.appendChild(acoes);
    card.appendChild(info);
    return card;
  }
  function pessoa(p) {
    var box = el('article', 'pd-pessoa');
    var topo = el('div', 'pd-ap');
    var nome = el('span', 'pd-nome', p.nome);
    topo.appendChild(nome);
    topo.appendChild(botao('Cancelar acesso', 'perigo', function () {
      if (!confirm('Tirar o acesso de ' + p.nome + ' em todos os aparelhos?')) return Promise.reject(new Error(''));
      return api('/api/acesso/cancelar', { pessoa: p.id });
    }));
    box.appendChild(topo);
    if (p.recado) box.appendChild(el('span', 'pd-meta', '“' + p.recado + '”'));
    p.aparelhos.forEach(function (a) {
      var l = el('div', 'pd-ap');
      l.appendChild(el('span', '', (a.descricao || 'Aparelho') + ' · desde ' + quando(a.desde)));
      l.appendChild(botao('Liberar aparelho', '', function () {
        if (!confirm('Liberar este aparelho? Ele perde o acesso, e ' + p.nome + ' pode pedir de outro celular.')) return Promise.reject(new Error(''));
        return api('/api/acesso/liberar', { aparelho: a.id });
      }));
      box.appendChild(l);
    });
    return box;
  }
  var listaCarregada = false;
  function carrega() {
    return fetch('/api/acesso/painel?slug=' + encodeURIComponent(slug), { credentials: 'same-origin' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Não deu para carregar.'); return j; }); })
      .then(function (j) {
        var pend = document.getElementById('pd-pendentes');
        var pess = document.getElementById('pd-pessoas');
        pend.replaceChildren();
        pess.replaceChildren();
        j.pendentes.forEach(function (p) { pend.appendChild(pendente(p, j.limite)); });
        if (!j.pendentes.length) pend.appendChild(el('p', 'pd-vazio', 'Nenhum pedido esperando.'));
        j.pessoas.forEach(function (p) { pess.appendChild(pessoa(p)); });
        if (!j.pessoas.length) pess.appendChild(el('p', 'pd-vazio', 'Ninguém entrou ainda.'));
        var aparelhos = j.pessoas.reduce(function (n, p) { return n + p.aparelhos.length; }, 0);
        document.getElementById('pd-resumo').textContent = plural(j.pendentes.length, 'pedido esperando', 'pedidos esperando') + ' · ' + plural(j.pessoas.length, 'pessoa', 'pessoas') + ' com acesso (' + plural(aparelhos, 'aparelho', 'aparelhos') + ')';
        document.getElementById('pd-t1').textContent = 'Esperando (' + j.pendentes.length + ')';
        document.getElementById('pd-t2').textContent = 'Quem já entrou (' + j.pessoas.length + ')';
        if (!listaCarregada) { document.getElementById('pd-lista').value = j.lista.join('\\n'); listaCarregada = true; }
        document.getElementById('pd-faltam-t').textContent = 'Ainda não pediram (' + j.naoPediram.length + ' da lista)';
        document.getElementById('pd-faltam').textContent = j.naoPediram.join(', ') || 'Todos da lista já pediram.';
      }).catch(falhou);
  }
  document.getElementById('pd-salvar').addEventListener('click', function () {
    var b = this;
    b.disabled = true;
    api('/api/acesso/lista', { nomes: document.getElementById('pd-lista').value }).then(function (j) {
      b.disabled = false;
      document.getElementById('pd-lista').value = (j.lista || []).join('\\n');
      erro.textContent = '';
      document.getElementById('pd-resumo').textContent = 'Lista salva: ' + plural((j.lista || []).length, 'nome', 'nomes') + '.';
      return carrega();
    }, function (e) { b.disabled = false; falhou(e); });
  });
  document.getElementById('pd-fechar').addEventListener('click', function () {
    var b = this;
    if (prompt('Isto tira o acesso de TODO MUNDO agora. Para confirmar, escreva FECHAR') !== 'FECHAR') return;
    b.disabled = true;
    api('/api/acesso/fechar-todos', { confirma: 'FECHAR' }).then(function () { b.disabled = false; return carrega(); }, function (e) { b.disabled = false; falhou(e); });
  });
  carrega();
  // Pedido novo chega sem recarregar: a cada 30 s, com a aba à vista.
  setInterval(function () { if (!document.hidden) carrega(); }, 30000);
})();`;
