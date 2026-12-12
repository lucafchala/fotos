// A tela do cadeado em etapas (6.3.0, pedido do dono: "uma coisa de cada
// vez"). O que é a festa; o nome; quem é você; a selfie; conferir e enviar.
// A selfie vira uma polaroide com o nome escrito à mão, como as do álbum, e
// "revela" quando chega. Sem JavaScript só a primeira tela aparece, com o
// aviso: a selfie precisa dele de qualquer jeito.
const CSS_CADEADO = `
[hidden]{display:none!important}
body{padding:0}
main{width:min(30rem,100%);min-height:100vh;min-height:100svh;display:flex;flex-direction:column;padding:max(20px,env(safe-area-inset-top)) 16px max(32px,env(safe-area-inset-bottom))}
.ac-topo{display:flex;align-items:center;gap:.5rem;min-height:48px;margin:-6px 0 1.4rem}
.ac-voltar{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;flex:none;margin-left:-12px;border:0;border-radius:999px;background:none;color:${P.txt};cursor:pointer}
.ac-voltar svg{width:24px;height:24px}
.ac-prog{display:flex;gap:6px;flex:1;list-style:none}
.ac-prog li{position:relative;flex:1;height:4px;border-radius:999px;background:${P.borda};overflow:hidden}
.ac-prog li::after{content:'';position:absolute;inset:0;border-radius:inherit;background:${P.sol};transform:scaleX(0);transform-origin:left;transition:transform .55s cubic-bezier(.22,1,.36,1)}
.ac-prog li.ok::after{transform:scaleX(1)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
#ac-form{display:block;margin:0}
.passo{display:flex;flex-direction:column;gap:1rem}
.passo.entra{animation:ac-entra .45s cubic-bezier(.22,1,.36,1) both}
.passo.entra-tras{animation:ac-entra-tras .45s cubic-bezier(.22,1,.36,1) both}
@keyframes ac-entra{from{opacity:0;transform:translateX(36px)}}
@keyframes ac-entra-tras{from{opacity:0;transform:translateX(-36px)}}
.passo h1{margin:0}
.passo h2{font-size:clamp(1.65rem,7.5vw,2.2rem);font-weight:800;line-height:1.1;letter-spacing:-.015em;margin:0;text-wrap:balance;outline:none}
.passo .selo{align-self:flex-start;margin:0}
.dica{font-size:.95rem;margin-top:-.35rem}
.grande{width:100%;min-height:54px;font-size:1.02rem}
.secundario{background:none}
.ac-como{list-style:none;display:flex;flex-direction:column;gap:.55rem;margin:.2rem 0 .3rem;counter-reset:ac}
.ac-como li{counter-increment:ac;display:flex;align-items:center;gap:.8rem;font-weight:600;color:${P.txt}}
.ac-como li::before{content:counter(ac);display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;flex:none;border-radius:50%;border:1.5px solid ${P.sol};color:${P.sol};font-size:.85rem;font-weight:700}
.ac-aviso{padding:.85rem 1rem;border-radius:14px;background:#2a2112;border:1px solid #4a3a1a;color:#f3cf8a;font-size:.93rem}
.ac-campo{display:flex;flex-direction:column;gap:.45rem}
.ac-campo label{font-weight:600;font-size:.95rem}
.ac-campo input{width:100%;min-height:58px;padding:.8rem 1.05rem;border-radius:16px;font-size:1.15rem;transition:border-color .2s,box-shadow .2s}
.ac-campo input:focus{border-color:${P.sol};box-shadow:0 0 0 4px rgba(249,222,75,.14)}
.ac-opcoes{display:grid;gap:.7rem}
.ac-opcao{display:flex;flex-direction:column;align-items:flex-start;gap:.15rem;min-height:72px;padding:.95rem 1.1rem;border-radius:18px;border:1.5px solid ${P.borda};background:${P.card};color:${P.txt};font:inherit;text-align:left;cursor:pointer;transition:border-color .2s,background-color .2s,transform .15s cubic-bezier(.22,1,.36,1)}
.ac-opcao b{font-size:1.08rem}
.ac-opcao span{font-size:.9rem;color:${P.txt2}}
.ac-opcao:active{transform:scale(.98)}
.ac-opcao[aria-pressed=true]{border-color:${P.sol};background:#1d1b10}
.pol{position:relative;align-self:center;width:min(15.5rem,70vw);padding:10px 10px 0;background:#fbf7ef;box-shadow:0 22px 44px -20px rgba(0,0,0,.95),0 2px 0 rgba(255,255,255,.04);transform:rotate(-2.5deg);margin:.4rem 0 .6rem}
.pol-foto{position:relative;display:block;aspect-ratio:1;background:#1a1916;overflow:hidden}
.pol-guia{position:absolute;inset:14%;width:72%;height:72%;color:#4a463e}
.pol .previa{display:block;position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border:0;border-radius:0;opacity:0}
.pol .previa.tem{opacity:1;animation:ac-revela 1.8s cubic-bezier(.3,.6,.3,1) both}
@keyframes ac-revela{0%{opacity:0;filter:brightness(2.4) saturate(0) blur(10px)}25%{opacity:1}100%{filter:none}}
.pol-nome{display:block;height:44px;line-height:44px;padding:0 6px;text-align:center;font-family:'Caveat',cursive;font-size:1.6rem;font-weight:600;color:#3a3226;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pol-mini{width:min(11rem,52vw);transform:rotate(2deg)}
.pol-mini .pol-nome{height:38px;line-height:38px;font-size:1.35rem}
.ac-acoes{display:grid;gap:.6rem}
.ac-acoes.tem{grid-template-columns:1fr 1fr}
.ac-acoes.tem .b1{grid-column:1/-1}
.ac-quem{text-align:center;margin-top:-.4rem;font-size:.95rem}
.aceite{padding:.9rem 1rem;border-radius:14px;background:${P.card};border:1px solid ${P.borda};cursor:pointer}
.ac-ts:empty{display:none}
.ac-ts{min-height:65px}
#ac-erro:empty{display:none}
.ac-check{width:88px;height:88px;color:${P.sol};margin:.6rem 0 .2rem}
.ac-check circle,.ac-check path{fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.ac-check circle{stroke-dasharray:183;stroke-dashoffset:183;animation:ac-traco .7s .05s cubic-bezier(.65,0,.35,1) forwards}
.ac-check path{stroke-dasharray:40;stroke-dashoffset:40;animation:ac-traco .45s .6s cubic-bezier(.65,0,.35,1) forwards}
@keyframes ac-traco{to{stroke-dashoffset:0}}
.ac-icone{position:relative;display:inline-flex;align-items:center;justify-content:center;width:72px;height:72px;border-radius:50%;background:${P.card2};color:${P.sol};margin:.4rem 0 .2rem}
.ac-icone svg{width:34px;height:34px}
.ac-icone.espera::after{content:'';position:absolute;inset:0;border-radius:50%;border:2px solid ${P.sol};animation:ac-pulso 2.6s ease-out infinite}
@keyframes ac-pulso{0%{transform:scale(.9);opacity:.55}100%{transform:scale(1.45);opacity:0}}
.ac-nota{font-size:.88rem;color:${P.mudo}}
.rodape{margin-top:auto;padding-top:2.4rem}
.rodape .volta{margin:0}
@media (prefers-reduced-motion:reduce){.passo.entra,.passo.entra-tras,.pol .previa.tem,.ac-icone.espera::after{animation:none!important}.ac-check circle,.ac-check path{animation:none!important;stroke-dashoffset:0}}
`;

const ICONE_VOLTAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const ICONE_RELOGIO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const ICONE_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const ICONE_ALERTA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/></svg>';
// O contorno de um rosto, tracejado, na polaroide ainda sem foto.
const GUIA_DO_ROSTO = '<svg class="pol-guia" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="5 6" stroke-linecap="round" aria-hidden="true"><ellipse cx="50" cy="44" rx="25" ry="31"/><path d="M14 100c4-17 18-25 36-25s32 8 36 25"/></svg>';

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
  const cabeca = `<span class="selo">${ICONE_CADEADO}Só para a turma</span>${linha ? `<span class="k">${escape(linha)}</span>` : ''}<h1>${escape(titulo)}</h1>`;
  const rodape = `<div class="rodape"><a class="volta" href="${escape(voltar)}">← Voltar ao álbum</a></div>`;
  /** Uma tela de estado: o título da festa, um ícone e o que está acontecendo. @param {string} icone @param {string} miolo */
  const estadoHTML = (icone, miolo) => `<div class="passo">${cabeca}${icone}${miolo}</div>${rodape}`;
  if (estado === 'aguardando') {
    return pagina({
      titulo: `${titulo} · pedido enviado`, rotulo: titulo, nonce, marca, estilo: CSS_CADEADO,
      corpo: estadoHTML(`<span class="ac-icone espera">${ICONE_RELOGIO}</span>`,
        `<h2 role="status">Pedido enviado${nome ? `, ${escape(nome)}` : ''}.</h2>
<p>Agora é com quem organiza o álbum. Assim que aprovarem, abra esta página de novo.</p>
<a class="btn b1 grande" href="">Já fui aprovado?</a>
<p class="ac-nota">O pedido vale por ${ACESSO_PEDIDO_VALIDADE_DIAS} dias e só funciona neste aparelho e neste navegador.</p>`),
    });
  }
  if (estado === 'aprovado-em-breve') {
    return pagina({ titulo, rotulo: titulo, nonce, marca, estilo: CSS_CADEADO, corpo: estadoHTML(`<span class="ac-icone">${ICONE_OK}</span>`, '<h2 role="status">Você já tem acesso.</h2><p>As fotos ainda estão chegando: volte em breve.</p>') });
  }
  if (estado === 'indisponivel') {
    return pagina({ titulo, rotulo: titulo, nonce, marca, estilo: CSS_CADEADO, corpo: estadoHTML(`<span class="ac-icone">${ICONE_ALERTA}</span>`, '<h2 role="alert">O pedido de acesso está fora do ar agora.</h2><p>Tente de novo mais tarde.</p>') });
  }
  const aviso = estado === 'recusado'
    ? '<p class="ac-aviso" role="alert">O seu último pedido não foi aprovado. Se foi engano, peça de novo, com uma selfie em que dê para ver o seu rosto.</p>'
    : '';
  const corpo = `<div class="ac-topo" id="ac-topo" hidden>
  <button type="button" class="ac-voltar" id="ac-voltar" aria-label="Voltar uma etapa">${ICONE_VOLTAR}</button>
  <ol class="ac-prog" id="ac-prog" aria-hidden="true"><li></li><li></li><li></li><li></li></ol>
  <span class="sr" id="ac-etapa" aria-live="polite"></span>
</div>
<form id="ac-form" data-slug="${escape(slug)}" data-ts="${escape(siteKey)}" data-token="${escape(formToken)}" novalidate>
<section class="passo" data-p="0">
  ${cabeca}
  <p>As fotos desta festa são só para quem estava lá. Para entrar, peça acesso:</p>
  <ol class="ac-como"><li>Seu nome</li><li>Quem é você</li><li>Uma selfie</li></ol>
  <p class="dica">Quem organiza o álbum confere e libera.${emBreve ? ' As fotos ainda estão chegando, mas você já pode pedir.' : ''}</p>
  ${aviso}
  <button type="button" class="btn b1 grande" id="ac-comecar">Pedir acesso</button>
  <noscript><p class="erro">O pedido precisa de JavaScript (para a selfie).</p></noscript>
</section>
<section class="passo" data-p="1" hidden>
  <h2 id="ac-t1" tabindex="-1">Qual é o seu nome completo?</h2>
  <p class="dica" id="ac-d1">Nome e sobrenome. Quem aprova confere com a lista da turma.</p>
  <div class="ac-campo"><input type="text" id="ac-nome" name="nome" autocomplete="name" autocapitalize="words" enterkeyhint="next" maxlength="${ACESSO_NOME_MAX}" aria-labelledby="ac-t1" aria-describedby="ac-d1" required></div>
  <button type="button" class="btn b1 grande" data-vai="2">Continuar</button>
</section>
<section class="passo" data-p="2" hidden>
  <h2 id="ac-t2" tabindex="-1">Você é da turma?</h2>
  <div class="ac-opcoes">
    <button type="button" class="ac-opcao" id="ac-turma" aria-pressed="false"><b>Sou da turma</b><span>Estou na lista dos formandos</span></button>
    <button type="button" class="ac-opcao" id="ac-outro" aria-pressed="false"><b>Vim com alguém</b><span>Namorada, irmão, amigo de alguém da turma</span></button>
  </div>
  <div class="ac-campo" id="ac-recado-box" hidden>
    <label for="ac-recado">Quem é você?</label>
    <input type="text" id="ac-recado" name="recado" maxlength="${ACESSO_RECADO_MAX}" placeholder="Namorada do Fulano" enterkeyhint="next">
    <button type="button" class="btn b1 grande" data-vai="3">Continuar</button>
  </div>
</section>
<section class="passo" data-p="3" hidden>
  <h2 id="ac-t3" tabindex="-1">Agora, uma selfie</h2>
  <p class="dica">De frente, com o rosto todo aparecendo. Só quem aprova vê.</p>
  <div class="pol" id="ac-pol"><span class="pol-foto">${GUIA_DO_ROSTO}<img class="previa" id="ac-previa" alt="A sua selfie"></span><span class="pol-nome" id="ac-pol-nome"></span></div>
  <div class="ac-acoes" id="ac-acoes">
    <button type="button" class="btn b1 grande" id="ac-usar" data-vai="4" hidden>Usar esta foto</button>
    <button type="button" class="btn b1 grande" id="ac-tirar">Tirar selfie</button>
    <button type="button" class="btn grande secundario" id="ac-escolher">Escolher uma foto</button>
  </div>
  <input type="file" id="ac-camera" accept="image/*" capture="user" hidden>
  <input type="file" id="ac-arquivo" accept="image/*" hidden>
</section>
<section class="passo" data-p="4" hidden>
  <h2 id="ac-t4" tabindex="-1">Confira e envie</h2>
  <div class="pol pol-mini" aria-hidden="true"><span class="pol-foto"><img class="previa tem" id="ac-previa2" alt=""></span><span class="pol-nome" id="ac-pol-nome2"></span></div>
  <p class="ac-quem" id="ac-quem"></p>
  <label class="aceite"><input type="checkbox" id="ac-aceite"><span>${escape(ACESSO_ACEITE)} <a href="/privacidade#acesso-aprovacao" target="_blank" rel="noopener">Como funciona</a>.</span></label>
  ${honeypotFieldHTML()}
  <div id="ac-ts" class="ac-ts"></div>
  <button type="submit" class="btn b1 grande" id="ac-enviar">Enviar pedido</button>
</section>
<section class="passo" data-p="5" hidden>
  <svg class="ac-check" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29"/><path d="M20 33.5l8 8 16-17"/></svg>
  <h2 id="ac-t5" tabindex="-1">Pedido enviado<span id="ac-t5-nome"></span>.</h2>
  <p>Agora é com quem organiza o álbum. Assim que aprovarem, abra esta página de novo, <b>neste celular</b>.</p>
  <p class="ac-nota">O pedido vale por ${ACESSO_PEDIDO_VALIDADE_DIAS} dias.</p>
</section>
</form>
<p class="erro" id="ac-erro" role="alert"></p>
${rodape}`;
  return pagina({
    titulo, rotulo: titulo, nonce, marca, corpo, estilo: CSS_CADEADO,
    scripts: `<script nonce="${escape(nonce)}">${SCRIPT_PEDIDO}</script>`,
  });
}

// O pedido, uma etapa por vez: cada "Continuar" confere a etapa antes de
// seguir, e o voltar (o do topo e o do celular) volta uma etapa, pelo
// histórico. A selfie é reduzida no aparelho; o Turnstile só carrega na última
// etapa, quando a caixa dele aparece. Enviado, a tela de "pedido enviado" é a
// mesma que o servidor mostra depois ("aguardando").
// Fora de crase, dollar-chave e barra invertida: JS dentro de template literal.
const SCRIPT_PEDIDO = `(function () {
  var f = document.getElementById('ac-form');
  if (!f || !window.fetch) return;
  var erro = document.getElementById('ac-erro');
  var enviar = document.getElementById('ac-enviar');
  var previa = document.getElementById('ac-previa');
  var topo = document.getElementById('ac-topo');
  var etapa = document.getElementById('ac-etapa');
  var nomeEl = document.getElementById('ac-nome');
  var recadoEl = document.getElementById('ac-recado');
  var tirar = document.getElementById('ac-tirar');
  var escolher = document.getElementById('ac-escolher');
  var passos = f.querySelectorAll('.passo');
  var barras = document.querySelectorAll('#ac-prog li');
  var TOTAL = 4;
  var atual = 0;
  var selfie = '';
  var quem = '';
  var token = '';
  var widget = null;
  var tsCarregado = false;
  var enviando = false;
  function msg(t) { erro.textContent = t || ''; }
  ${JS_REDUZ_SELFIE}
  function nomeCurto() {
    var p = nomeEl.value.trim().split(/ +/);
    return p.length > 1 ? p[0] + ' ' + p[p.length - 1] : p[0];
  }
  function mostra(n, paraTras) {
    msg('');
    for (var i = 0; i < passos.length; i++) {
      var p = passos[i];
      var este = p.getAttribute('data-p') === String(n);
      p.toggleAttribute('hidden', !este);
      p.classList.remove('entra', 'entra-tras');
      if (este) { p.getBoundingClientRect(); p.classList.add(paraTras ? 'entra-tras' : 'entra'); }
    }
    atual = n;
    var noMeio = n >= 1 && n <= TOTAL;
    topo.hidden = !noMeio;
    for (var j = 0; j < barras.length; j++) barras[j].classList.toggle('ok', j < n);
    etapa.textContent = noMeio ? 'Etapa ' + n + ' de ' + TOTAL : '';
    if (n === 3) document.getElementById('ac-pol-nome').textContent = nomeCurto();
    if (n === 4) {
      document.getElementById('ac-pol-nome2').textContent = nomeCurto();
      document.getElementById('ac-quem').textContent = quem === 'outro' ? recadoEl.value.trim() : 'Da turma';
      carregaVerificacao();
    }
    window.scrollTo(0, 0);
    var alvo = n === 1 ? nomeEl : document.getElementById('ac-t' + n);
    if (alvo) alvo.focus({ preventScroll: true });
  }
  function confere(n) {
    if (n === 1 && !/[A-Za-zÀ-ÿ]{2,}.* +.*[A-Za-zÀ-ÿ]{2,}/.test(nomeEl.value.trim())) { msg('Escreva o nome e o sobrenome.'); nomeEl.focus(); return false; }
    if (n === 2 && !quem) { msg('Escolha uma das opções.'); return false; }
    if (n === 2 && quem === 'outro' && recadoEl.value.trim().length < 2) { msg('Conte quem você é: por exemplo, namorada do Fulano.'); recadoEl.focus(); return false; }
    if (n === 3 && !selfie) { msg('Falta a selfie.'); return false; }
    return true;
  }
  function vai(n) {
    if (n > atual && !confere(atual)) return;
    history.pushState({ ac: n }, '');
    mostra(n, false);
  }
  history.replaceState({ ac: 0 }, '');
  window.addEventListener('popstate', function (e) {
    // Enviado, o voltar sai da página (não volta ao formulário já mandado).
    if (atual === 5) { history.back(); return; }
    if (enviando) return;
    var n = e.state && typeof e.state.ac === 'number' ? e.state.ac : 0;
    mostra(n, n < atual);
  });
  document.getElementById('ac-voltar').addEventListener('click', function () { history.back(); });
  document.getElementById('ac-comecar').addEventListener('click', function () { vai(1); });
  var seguir = f.querySelectorAll('[data-vai]');
  for (var k = 0; k < seguir.length; k++) {
    seguir[k].addEventListener('click', function (ev) { vai(Number(ev.currentTarget.getAttribute('data-vai'))); });
  }
  nomeEl.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); vai(2); } });
  recadoEl.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); vai(3); } });
  var turma = document.getElementById('ac-turma');
  var outro = document.getElementById('ac-outro');
  var recadoBox = document.getElementById('ac-recado-box');
  turma.addEventListener('click', function () {
    quem = 'turma';
    recadoEl.value = '';
    turma.setAttribute('aria-pressed', 'true');
    outro.setAttribute('aria-pressed', 'false');
    recadoBox.hidden = true;
    setTimeout(function () { if (atual === 2) vai(3); }, 180);
  });
  outro.addEventListener('click', function () {
    quem = 'outro';
    outro.setAttribute('aria-pressed', 'true');
    turma.setAttribute('aria-pressed', 'false');
    recadoBox.hidden = false;
    recadoEl.focus();
  });
  function escolhida(inp) {
    var a = inp.files && inp.files[0];
    inp.value = '';
    if (!a) return;
    msg('');
    reduz(a).then(function (b64) {
      selfie = b64;
      var src = 'data:image/jpeg;base64,' + b64;
      previa.classList.remove('tem');
      previa.getBoundingClientRect();
      previa.src = src;
      previa.classList.add('tem');
      document.getElementById('ac-previa2').src = src;
      document.getElementById('ac-acoes').classList.add('tem');
      document.getElementById('ac-usar').hidden = false;
      tirar.classList.remove('b1');
      tirar.textContent = 'Tirar outra';
      escolher.textContent = 'Escolher outra';
    }, function (e) { msg(e && e.message ? e.message : 'Não consegui abrir essa foto.'); });
  }
  var cam = document.getElementById('ac-camera');
  var arq = document.getElementById('ac-arquivo');
  tirar.addEventListener('click', function () { cam.click(); });
  escolher.addEventListener('click', function () { arq.click(); });
  cam.addEventListener('change', function () { escolhida(cam); });
  arq.addEventListener('change', function () { escolhida(arq); });
  function carregaVerificacao() {
    if (tsCarregado) return;
    tsCarregado = true;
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
  }
  f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (atual !== 4 || enviando) return;
    if (!selfie) { mostra(3, true); msg('Falta a selfie.'); return; }
    if (!document.getElementById('ac-aceite').checked) { msg('Marque a autorização da selfie.'); return; }
    if (!token) { msg('Espere a verificação de segurança terminar.'); return; }
    var hp = document.getElementById('${HONEYPOT_FIELD}');
    enviando = true;
    enviar.disabled = true;
    enviar.textContent = 'Enviando…';
    msg('');
    fetch('/api/acesso/pedir', {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: f.getAttribute('data-slug'), nome: nomeEl.value.trim(), recado: quem === 'outro' ? recadoEl.value : '', selfie: selfie, aceite: true, form_token: f.getAttribute('data-token'), turnstileToken: token, ${HONEYPOT_FIELD}: hp ? hp.value : '' })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; });
    }).then(function (x) {
      enviando = false;
      if (x.ok) {
        document.getElementById('ac-t5-nome').textContent = ', ' + nomeEl.value.trim().split(/ +/)[0];
        history.replaceState({ ac: 5 }, '');
        mostra(5, false);
        return;
      }
      enviar.disabled = false;
      enviar.textContent = 'Enviar pedido';
      token = '';
      if (widget !== null && window.turnstile) window.turnstile.reset(widget);
      msg(x.j && x.j.error ? x.j.error : 'Não deu para enviar agora. Tente de novo.');
    }, function () {
      enviando = false;
      enviar.disabled = false;
      enviar.textContent = 'Enviar pedido';
      msg('Sem conexão. Tente de novo.');
    });
  });
})();`;
