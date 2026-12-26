// A tela de entrada de um projeto com controle de acesso (#136, src/controle.js)
// e a página de uma galeria que passou da validade (#441).
//
//   paginaDeEntradaHTML — UMA tela, feita para o celular, com só os métodos que
//     o dono ligou: senha, código por e-mail e pedido com aprovação. A pessoa
//     entra por qualquer um. Sem foto nenhuma do projeto, sem o link do Drive:
//     nada além do título. no-store e noindex (src/rota-entrada.js, respondeControle).
//     O Turnstile e a isca (honeypot) são os das outras telas públicas; o
//     Turnstile só carrega quando há senha ou e-mail na tela.
//   paginaVencidaHTML — "Esta galeria ficou disponível até DD/MM. Fale com o
//     fotógrafo." Nada foi apagado: o dono mudou a data e a galeria reabre.
//   faixaDoProjetoHTML — a faixa discreta "Disponível até DD/MM" dos últimos
//     14 dias e "Sair deste aparelho", inserida na página da galeria e na do
//     projeto.
//
// O que a pessoa digita nunca entra na página como HTML: tudo é textContent.
// JS dentro de template literal: sem crase, dollar-chave e barra invertida.

import { escape } from '../utils.js';
import { honeypotFieldHTML, HONEYPOT_FIELD } from '../security.js';
import { PALETA_ALBUM as P, CONTROLE_CODIGO_TTL_SECS } from '../config.js';
import { pagina, CSS_CADEADO, ICONE_CADEADO } from './acesso.js';

const ICONE_RELOGIO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const ICONE_CHAVE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/></svg>';
const ICONE_EMAIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>';
const ICONE_ROSTO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="11" r="3"/><path d="M7 18c1-2.2 2.7-3 5-3s4 .8 5 3"/></svg>';

const CSS_ENTRADA = `
.en-metodo{display:flex;flex-direction:column;gap:.8rem;padding:1.15rem 1.1rem 1.2rem;border-radius:20px;background:${P.card};border:1px solid ${P.borda}}
.en-metodo h2{display:flex;align-items:center;gap:.6rem;font-size:1.08rem;font-weight:800;margin:0;letter-spacing:-.005em}
.en-metodo h2 svg{width:22px;height:22px;flex:none;color:${P.sol}}
.en-metodo p{font-size:.92rem;margin:0}
.en-metodo form{display:flex;flex-direction:column;gap:.7rem;margin:0}
.en-ou{display:flex;align-items:center;gap:.8rem;margin:.1rem 0;color:${P.mudo};font-size:.82rem;letter-spacing:.14em;text-transform:uppercase}
.en-ou::before,.en-ou::after{content:'';flex:1;height:1px;background:${P.borda}}
.en-campo{width:100%;min-height:54px;padding:.75rem 1rem;border-radius:14px;border:1px solid ${P.borda};background:${P.bg};color:${P.txt};font:inherit;font-size:1.1rem}
.en-campo:focus{border-color:${P.sol};outline:none;box-shadow:0 0 0 4px rgba(249,222,75,.14)}
.en-codigo{letter-spacing:.5em;text-align:center;font-size:1.5rem;font-variant-numeric:tabular-nums}
.en-msg{min-height:1.3em;font-size:.92rem;color:#f0b46a}
.en-msg:empty{display:none}
.en-msg.ok{color:#9ad59a}
.en-lista{display:flex;flex-direction:column;gap:1rem;margin-top:.6rem}
.en-ts{display:flex;justify-content:center;min-height:0}
.en-link{background:none;border:0;padding:.4rem 0;color:${P.sol};font:inherit;font-size:.92rem;text-decoration:underline;cursor:pointer;align-self:flex-start}
.btn.carregando{opacity:.85;cursor:progress}
`;

/**
 * @param {{
 *   slug: string, titulo: string, nonce: string,
 *   metodos: { senha: boolean, email: boolean, aprovacao: boolean },
 *   formToken: string, siteKey: string, temPedido?: boolean, emailIndisponivel?: boolean, saiu?: boolean,
 * }} p `saiu`: a pessoa acabou de tocar em "Sair deste aparelho"
 */
export function paginaDeEntradaHTML({ slug, titulo, nonce, metodos, formToken, siteKey, temPedido = false, emailIndisponivel = false, saiu = false }) {
  const { senha, email, aprovacao } = metodos;
  /** @type {string[]} */
  const blocos = [];
  if (senha) {
    blocos.push(`<section class="en-metodo" id="en-senha" aria-labelledby="en-senha-t">
  <h2 id="en-senha-t">${ICONE_CHAVE}Tenho a senha</h2>
  <form id="en-senha-form" novalidate>
    <input class="en-campo" type="password" id="en-senha-campo" name="senha" autocomplete="current-password" enterkeyhint="go" maxlength="100" placeholder="Senha" aria-label="Senha" required>
    <button type="submit" class="btn b1 grande" id="en-senha-btn">Entrar</button>
  </form>
  <p class="en-msg" id="en-senha-msg" role="alert"></p>
</section>`);
  }
  if (email) {
    blocos.push(`<section class="en-metodo" id="en-email" aria-labelledby="en-email-t">
  <h2 id="en-email-t">${ICONE_EMAIL}Receber um código por e-mail</h2>
  ${emailIndisponivel
    ? '<p>O código por e-mail está fora do ar agora. Tente mais tarde ou use outra forma de entrar.</p>'
    : `<form id="en-email-form" novalidate>
    <p>Digite o e-mail que o fotógrafo cadastrou. Se ele estiver na lista, o código de 6 números chega em instantes.</p>
    <input class="en-campo" type="email" id="en-email-campo" name="email" autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false" enterkeyhint="send" maxlength="254" placeholder="seu@email.com" aria-label="Seu e-mail" required>
    <button type="submit" class="btn b1 grande" id="en-email-btn">Enviar o código</button>
  </form>
  <form id="en-codigo-form" novalidate hidden>
    <p id="en-codigo-dica" role="status">Se o e-mail estiver na lista, o código chegou (olhe também o spam). Vale por ${Math.round(CONTROLE_CODIGO_TTL_SECS / 60)} minutos.</p>
    <input class="en-campo en-codigo" type="text" id="en-codigo-campo" name="codigo" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" placeholder="000000" aria-label="Código de 6 números" required>
    <button type="submit" class="btn b1 grande" id="en-codigo-btn">Entrar</button>
    <button type="button" class="en-link" id="en-outro-email">Usar outro e-mail</button>
  </form>
  <p class="en-msg" id="en-email-msg" role="alert"></p>`}
</section>`);
  }
  if (aprovacao) {
    blocos.push(`<section class="en-metodo" id="en-aprovacao" aria-labelledby="en-aprov-t">
  <h2 id="en-aprov-t">${ICONE_ROSTO}${temPedido ? 'Meu pedido de acesso' : 'Pedir acesso'}</h2>
  <p>${temPedido ? 'Veja como está o seu pedido neste aparelho.' : 'Mande o seu nome e confirme o rosto pela câmera. Quem organiza confere e libera.'}</p>
  <a class="btn ${senha || email ? '' : 'b1 '}grande" id="en-aprov-link" href="?entrar=pedido">${temPedido ? 'Ver o meu pedido' : 'Pedir acesso'}</a>
</section>`);
  }
  const lista = blocos.join('\n<div class="en-ou" aria-hidden="true">ou</div>\n');
  const precisaDeVerificacao = senha || (email && !emailIndisponivel);
  const corpo = `<div class="passo" id="en" data-slug="${escape(slug)}" data-ts="${escape(siteKey)}" data-token="${escape(formToken)}">
  <span class="selo">${ICONE_CADEADO}Acesso restrito</span>
  <h1>${escape(titulo)}</h1>
  ${saiu ? '<p class="ac-aviso" role="status">Você saiu deste aparelho.</p>' : ''}
  <p>${blocos.length > 1 ? 'Escolha uma forma de entrar. Qualquer uma serve.' : 'Para ver as fotos, entre por aqui.'}</p>
  <div class="en-lista">
${lista}
  </div>
  ${precisaDeVerificacao ? `<div class="en-ts" id="en-ts" aria-live="polite"></div>
  ${honeypotFieldHTML()}` : ''}
  <noscript><p class="en-msg">A entrada precisa de JavaScript para a verificação de segurança.</p></noscript>
</div>
<div class="rodape"><a class="volta" href="/">← Página inicial</a></div>`;
  return pagina({
    titulo: `${titulo} · acesso`, rotulo: titulo, nonce, corpo, estilo: CSS_CADEADO + CSS_ENTRADA,
    descricao: 'Acesso restrito: entre com a senha, o código por e-mail ou peça acesso.',
    scripts: precisaDeVerificacao ? `<script nonce="${escape(nonce)}">${SCRIPT_ENTRADA}</script>` : '',
  });
}

/**
 * @param {{ titulo: string, dia: string, nonce: string }} p
 */
export function paginaVencidaHTML({ titulo, dia, nonce }) {
  const corpo = `<div class="passo">
  <span class="selo">${ICONE_CADEADO}Galeria encerrada</span>
  <h1>${escape(titulo)}</h1>
  <span class="ac-icone">${ICONE_RELOGIO}</span>
  <h2 role="status">Esta galeria ficou disponível até ${escape(dia)}.</h2>
  <p>Fale com o fotógrafo.</p>
  <a class="btn b1 grande" href="/suporte">Falar com o fotógrafo</a>
</div>
<div class="rodape"><a class="volta" href="/">← Página inicial</a></div>`;
  return pagina({
    titulo: `${titulo} · galeria encerrada`, rotulo: titulo, nonce, corpo, estilo: CSS_CADEADO,
    descricao: `Esta galeria ficou disponível até ${dia}.`,
  });
}

const CSS_AVISO = '<style>.vd-aviso{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:0 1.1rem;margin:0;padding:.35rem .9rem;text-align:center;font:600 .78rem/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#d8d2c4;background:#1b1a17;border-bottom:1px solid #35322b}'
  + '.vd-aviso details[open]{flex:1 0 100%;padding-bottom:.7rem}.vd-aviso summary{display:inline-flex;align-items:center;min-height:44px;margin:-.35rem 0;cursor:pointer;list-style:none;text-decoration:underline;text-underline-offset:3px}.vd-aviso summary::-webkit-details-marker{display:none}'
  + '.vd-aviso p{max-width:34rem;margin:.2rem auto .8rem;font-weight:400;font-size:.86rem;line-height:1.5}.vd-aviso button{min-height:44px;padding:0 1.6rem;border:0;border-radius:999px;background:#f1e9d8;color:#161512;font:inherit;font-size:.88rem;cursor:pointer}</style>';

/** Como volta quem saiu, conforme a porta por onde entrou. */
const VOLTA = Object.freeze({ a: 'peça acesso de novo', s: 'use a senha de novo', e: 'peça outro código' });

/**
 * A faixa no alto das páginas de um projeto fechado: os últimos dias da validade e a
 * saída de quem entrou, para o aparelho emprestado (6.33.0, #533). Pede confirmação,
 * porque voltar dá trabalho, e funciona sem script.
 * @param {{ dia?: string, porta?: 'a' | 's' | 'e' | '', slug: string }} p `dia`: "25/12"
 */
export function faixaDoProjetoHTML({ dia = '', porta = '', slug }) {
  const prazo = dia ? `<span>Disponível até ${escape(dia)}</span>` : '';
  const saida = porta ? `<details><summary>Sair deste aparelho</summary>
<p>Este aparelho deixa de ver as fotos, e o que o site guardou nele (as suas fotos achadas pelo rosto, as marcadas) é apagado. Para voltar, ${VOLTA[porta]}.</p>
<form method="post" action="/api/acesso/sair"><input type="hidden" name="slug" value="${escape(slug)}"><button type="submit">Sair</button></form></details>` : '';
  return prazo || saida ? `${CSS_AVISO}<div class="vd-aviso"${saida ? '' : ' role="note"'}>${prazo}${saida}</div>` : '';
}

/**
 * Põe a faixa logo depois da abertura do `<body>`. Sem `<body>`, devolve igual.
 * @param {string} pagina @param {Parameters<typeof faixaDoProjetoHTML>[0]} p
 */
export function comFaixaNaPagina(pagina, p) {
  const faixa = faixaDoProjetoHTML(p);
  return faixa ? pagina.replace(/<body[^>]*>/i, m => `${m}${faixa}`) : pagina;
}

// O script da tela de entrada. Um token do Turnstile vale para UM envio: depois
// de cada tentativa o widget é refeito. Sem token ainda, o envio espera a
// verificação (o botão gira) e segue sozinho.
const SCRIPT_ENTRADA = `(function () {
  var raiz = document.getElementById('en');
  if (!raiz) return;
  var slug = raiz.getAttribute('data-slug');
  var formToken = raiz.getAttribute('data-token');
  var siteKey = raiz.getAttribute('data-ts');
  var tsBox = document.getElementById('en-ts');
  var hp = document.getElementById('${HONEYPOT_FIELD}');
  var token = '', widget = null, tsPronto = false, tsFalhou = false, esperando = null, emailAtual = '', codigoToken = '';
  function msg(id, t, ok) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = t || '';
    el.className = 'en-msg' + (ok ? ' ok' : '');
  }
  function ocupado(btn, sim, rotulo) {
    if (!btn) return;
    if (sim) { btn.setAttribute('data-r', btn.textContent); btn.disabled = true; btn.className += ' carregando'; btn.textContent = rotulo || 'Um instante…'; }
    else { btn.disabled = false; btn.className = btn.className.replace(' carregando', ''); if (btn.getAttribute('data-r')) btn.textContent = btn.getAttribute('data-r'); }
  }
  function carregaTurnstile() {
    if (!tsBox || !siteKey) return;
    var sc = document.createElement('script');
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    sc.async = true;
    sc.onload = function () {
      if (!window.turnstile) { naoCarregou(); return; }
      tsPronto = true;
      widget = window.turnstile.render('#en-ts', {
        sitekey: siteKey,
        callback: function (t) { token = t; if (esperando) { var f = esperando; esperando = null; usa(f); } },
        'expired-callback': function () { token = ''; },
        'error-callback': function () { token = ''; if (esperando) { var f = esperando; esperando = null; f(null); } }
      });
    };
    sc.onerror = naoCarregou;
    document.head.appendChild(sc);
  }
  // Com bloqueador, o script falha ANTES do toque: a falha fica guardada, senão
  // o botão girava para sempre esperando o que não vem.
  function naoCarregou() {
    tsFalhou = true;
    if (esperando) { var f = esperando; esperando = null; f(null); }
  }
  function usa(f) {
    var t = token;
    token = '';
    f(t);
    if (widget !== null && window.turnstile) window.turnstile.reset(widget);
  }
  function comToken(f) {
    if (token) { usa(f); return; }
    if (tsFalhou) { f(null); return; }
    esperando = f;
  }
  function post(url, corpo) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(corpo) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
      .catch(function () { return { ok: false, status: 0, d: {} }; });
  }
  function erroDe(r) {
    if (r.status === 0) return 'Sem conexão. Confira a internet e tente de novo.';
    // O 429 de muita gente diz "tentando de novo"; aqui quem tenta é a pessoa.
    if (r.d && r.d.retryAfter) return 'Muita gente acessando agora. Tente de novo em ' + r.d.retryAfter + ' s.';
    return (r.d && r.d.error) || 'Não deu certo. Tente de novo.';
  }
  function entrou() { window.location.replace(window.location.pathname); }
  function aviso(id, btn, rotulo) {
    msg(id, 'Verificando a segurança…', true);
    ocupado(btn, true, rotulo);
  }
  var sForm = document.getElementById('en-senha-form');
  if (sForm) {
    sForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var campo = document.getElementById('en-senha-campo'), btn = document.getElementById('en-senha-btn');
      if (!campo.value) { msg('en-senha-msg', 'Digite a senha.'); return; }
      aviso('en-senha-msg', btn, 'Entrando…');
      comToken(function (t) {
        if (!t) { ocupado(btn, false); msg('en-senha-msg', 'A verificação de segurança não passou (um bloqueador pode estar impedindo). Recarregue e tente de novo.'); return; }
        msg('en-senha-msg', '');
        post('/api/entrada/senha', { slug: slug, senha: campo.value, form_token: formToken, turnstileToken: t, ${HONEYPOT_FIELD}: hp ? hp.value : '' }).then(function (r) {
          if (r.ok) { entrou(); return; }
          ocupado(btn, false);
          msg('en-senha-msg', erroDe(r));
        });
      });
    });
  }
  var eForm = document.getElementById('en-email-form');
  var cForm = document.getElementById('en-codigo-form');
  if (eForm && cForm) {
    eForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var campo = document.getElementById('en-email-campo'), btn = document.getElementById('en-email-btn');
      var em = campo.value.trim();
      if (!em || em.indexOf('@') < 1) { msg('en-email-msg', 'Digite o seu e-mail.'); return; }
      aviso('en-email-msg', btn, 'Enviando…');
      comToken(function (t) {
        if (!t) { ocupado(btn, false); msg('en-email-msg', 'A verificação de segurança não passou (um bloqueador pode estar impedindo). Recarregue e tente de novo.'); return; }
        msg('en-email-msg', '');
        post('/api/entrada/codigo', { slug: slug, email: em, form_token: formToken, turnstileToken: t, ${HONEYPOT_FIELD}: hp ? hp.value : '' }).then(function (r) {
          ocupado(btn, false);
          if (!r.ok) { msg('en-email-msg', erroDe(r)); return; }
          emailAtual = em;
          codigoToken = r.d.token || '';
          eForm.hidden = true;
          cForm.hidden = false;
          document.getElementById('en-codigo-campo').focus();
        });
      });
    });
    cForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var campo = document.getElementById('en-codigo-campo'), btn = document.getElementById('en-codigo-btn');
      var c = campo.value.replace(/[^0-9]/g, '');
      if (c.length !== 6) { msg('en-email-msg', 'O código tem 6 números.'); return; }
      msg('en-email-msg', '');
      ocupado(btn, true, 'Entrando…');
      post('/api/entrada/confirmar', { slug: slug, email: emailAtual, code: c, token: codigoToken }).then(function (r) {
        if (r.ok) { entrou(); return; }
        ocupado(btn, false);
        msg('en-email-msg', erroDe(r));
        if (r.status === 429 || r.status === 410) { campo.value = ''; }
      });
    });
    document.getElementById('en-outro-email').addEventListener('click', function () {
      cForm.hidden = true;
      eForm.hidden = false;
      document.getElementById('en-codigo-campo').value = '';
      msg('en-email-msg', '');
      document.getElementById('en-email-campo').focus();
    });
  }
  if (sForm || eForm) carregaTurnstile();
})();`;
export { SCRIPT_ENTRADA };
