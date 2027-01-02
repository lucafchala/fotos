// A tela de login do painel (/dashboard sem sessão).

import { TURNSTILE_SITE_KEY } from '../config.js';
import { escape, fontPreloadHTML } from '../html.js';
import { BASE } from './painel-css.js';

// Sem modo "criar senha": o painel NÃO tem trust-on-first-use. Sem credencial
// em KV e sem o secret ADMIN_PASSWORD o login é impossível, em vez de ficar
// disponível para quem chegar primeiro (ver handleLogin em src/rota-login.js) — e
// `handleDashboardPage` responde 503 nesse estado, nunca um formulário.
//
// O ramo `isSetup` daqui era o resto dessa versão anterior: desenhava um
// "Criar senha de acesso" com campo de confirmação e um hidden `setup=1` que
// nenhum handler lia. Ninguém nunca passou a opção, então a tela era
// inalcançável — mas ficava no arquivo parecendo um caminho vivo, e um campo
// de senha que o servidor ignora é a pior coisa para se encontrar numa leitura
// de código de autenticação. Se o cadastro inicial voltar, ele volta com
// handler, não só com formulário.
/**
 * @param {{ error?: boolean, indisponivel?: boolean, verificacao?: boolean }} [opts]
 *   `error`: senha recusada. `indisponivel`: o KV recusou ler o hash ou gravar
 *   a sessão — a senha pode estar certa, e dizer "incorreta" aqui mandaria o
 *   dono desconfiar dela no dia em que o problema era o banco.
 *   `verificacao`: o Turnstile recusou o token (ou ele não veio). Não diz nada
 *   sobre a senha — a mesma tela sai com senha certa ou errada (#167).
 * @param {string} [nonce]
 */
export function loginHTML(opts = {}, nonce = '') {
  const { error = false, indisponivel = false, verificacao = false } = opts;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex,nofollow">
  <title>Dashboard · fotos</title>
  <link rel="manifest" href="/manifest.json">
  <meta name="theme-color" content="#0a0a0a">
  <link rel="icon" type="image/svg+xml" href="/icon.svg">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  ${fontPreloadHTML()}
  <script nonce="${nonce}" src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer data-onerror="loginTsBlocked"></script>
  <script nonce="${nonce}">document.addEventListener('error', function(e){ if (e.target && e.target.dataset && e.target.dataset.onerror === 'loginTsBlocked') window.__loginTsBlocked = true; }, true);</script>
  <style>
    ${BASE}
    body{display:flex;align-items:center;justify-content:center;padding:2rem 1rem;min-height:100vh}
    .box{width:100%;max-width:380px}
    .logo{text-align:center;margin-bottom:2.5rem}
    .logo span{font-size:.9rem;font-weight:300;letter-spacing:.2em;text-transform:lowercase;color:var(--text2)}
    .logo strong{font-weight:600;color:var(--text)}
    h1{font-size:1rem;font-weight:500;margin-bottom:.4rem;color:var(--text)}
    .subtitle{font-size:.8rem;color:var(--text3);margin-bottom:2rem}
    .field{display:flex;flex-direction:column;gap:.5rem;margin-bottom:1.25rem}
    label{font-size:.8125rem;font-weight:500;color:var(--text3)}
    input[type=password]{width:100%;background:var(--bg2);border:1px solid var(--borda-campo);color:var(--text);padding:.875rem 1rem;border-radius:var(--radius);font-size:1rem;outline:none;transition:border-color .2s;-webkit-appearance:none}
    input[type=password]:focus{border-color:#444}
    .btn-primary{width:100%;background:var(--accent);color:#0a0a0a;padding:.9rem;border:none;border-radius:var(--radius);font-size:.9rem;font-weight:600;letter-spacing:.02em;margin-top:.5rem;transition:opacity .2s,transform .15s;-webkit-appearance:none}
    .btn-primary:hover:not(:disabled){opacity:.9;transform:translateY(-1px)}
    .btn-primary:active:not(:disabled){transform:translateY(0)}
    .btn-primary:disabled{opacity:.45;cursor:not-allowed}
    .cf-turnstile{min-height:65px;margin-bottom:.75rem}
    .error-msg{background:#1a0a0a;border:1px solid #3a1010;color:var(--red-texto);font-size:.8rem;padding:.75rem 1rem;border-radius:8px;margin-bottom:1.25rem}
  </style>
</head>
<body>
  <main class="box">
    <div class="logo"><span>fotos · <strong>Luca F. Chala</strong></span></div>
    <h1>Painel administrativo</h1>
    <p class="subtitle">Entre para gerenciar os projetos.</p>
    ${indisponivel
      ? `<div class="error-msg" role="alert">Não foi possível entrar agora: o banco de dados do site não respondeu. Sua senha não foi recusada — tente de novo em alguns minutos.</div>`
      : verificacao
        ? `<div class="error-msg" role="alert">Não deu para entrar: a verificação anti-robô não passou. Recarregue a página e entre logo em seguida. A verificação é automática e não mostra nada na tela; se ela não carregar, desative o bloqueador de anúncios para este site.</div>`
        : error ? `<div class="error-msg" role="alert">Senha incorreta. Tente novamente.</div>` : ''}
    <form method="POST" action="/dashboard/login" id="login-form">
      <div class="field">
        <label for="password">Senha</label>
        <input type="password" id="password" name="password" required autocomplete="current-password" autofocus>
      </div>
      <div class="cf-turnstile" data-sitekey="${escape(TURNSTILE_SITE_KEY)}" data-callback="onLoginTs" data-error-callback="onLoginTsErro" data-expired-callback="onLoginTsExpirou"></div>
      <div class="aviso" id="login-adblock" role="alert" style="display:none">A verificação anti-robô não carregou — quase sempre é um bloqueador de anúncios. Desative-o para este site e recarregue a página.</div>
      <button type="submit" class="btn-primary" id="login-btn" disabled>Entrar</button>
    </form>
    <noscript><div class="aviso">O painel precisa de JavaScript ligado.</div></noscript>
    <script nonce="${nonce}">
      function loginBtn(){return document.getElementById('login-btn');}
      function avisoBloqueio(){var a=document.getElementById('login-adblock');if(a)a.style.display='';}
      // O token do Turnstile vale 5 min e só pode ser usado uma vez. O widget
      // é invisível: com a aba esperando o gerenciador de senhas (ou em
      // segundo plano, onde o navegador atrasa os timers), o token vencia e o
      // login caía em "verificação anti-robô não passou" (30/11/2026). Agora
      // um token com mais de LOGIN_TS_VELHO_MS é trocado antes do envio, ao
      // vencer e quando a aba volta para a frente.
      var LOGIN_TS_VELHO_MS=240000,loginTsEm=0,loginEnviaAoRenovar=false;
      function loginTsVelho(){return !loginTsEm||Date.now()-loginTsEm>LOGIN_TS_VELHO_MS;}
      function loginTsRenova(){loginTsEm=0;var b=loginBtn();if(b)b.disabled=true;try{if(typeof turnstile!=='undefined')turnstile.reset();}catch(e){}}
      function onLoginTs(){loginTsEm=Date.now();var b=loginBtn();if(b)b.disabled=false;if(loginEnviaAoRenovar){loginEnviaAoRenovar=false;var f=document.querySelector('form');if(f)f.submit();}}
      function onLoginTsExpirou(){loginTsRenova();}
      document.getElementById('login-form').addEventListener('submit',function(e){
        if(typeof turnstile==='undefined'||window.__loginTsBlocked)return;
        if(loginTsVelho()){e.preventDefault();loginEnviaAoRenovar=true;loginTsRenova();}
      });
      document.addEventListener('visibilitychange',function(){
        if(document.visibilityState==='visible'&&loginTsEm&&loginTsVelho())loginTsRenova();
      });
      // Erro do widget não pode deixar o dono num botão morto: o botão volta
      // (o servidor responde com a mensagem certa) e o aviso aparece.
      function onLoginTsErro(){onLoginTs();avisoBloqueio();}
      if(window.__loginTsBlocked)avisoBloqueio();
      setTimeout(function(){if(typeof turnstile==='undefined'||window.__loginTsBlocked){avisoBloqueio();onLoginTs();}},5000);
    </script>
  </main>
</body>
</html>`;
}
