import { sortEvents, hojeEmSaoPaulo, AGENDA_MAX_LEN, escape, jsonParaScript, safeUrl, fontPreloadHTML, fontFaceCSS, filhosDoAlbum } from '../utils.js';
import { scriptAsset } from './script-asset.js';
import { PASSWORD_MIN_LENGTH } from '../security.js';
import { TIPOS as TIPOS_CONTAS, REPETE as REPETE_CONTAS, CATEGORIAS as CATEGORIAS_CONTAS, COLUNAS_CSV } from '../contas.js';
import { TURNSTILE_SITE_KEY, VERSAO, DOMINIOS_DE_ALBUM, ACESSO_APARELHOS_MAX, PEDIDO_PRAZO_DIAS, PEDIDO_PRAZO_MENOR_DIAS, COPIA_DIAS } from '../config.js';
import { semHashes } from '../projeto-regras.js';

const BASE = `
${fontFaceCSS()}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#0d0d0d;--bg2:#141414;--bg3:#1a1a1a;--border:#222;--borda-campo:#6a6a6a;--text:#f0ebe5;--text2:#999;--text3:#8a8a8a;--accent:#f0ebe5;--red:#c0392b;--red-texto:#e07070;--green:#27ae60;--verde-texto:#4a9a4a;--radius:10px}
body{font-family:'Inter',sans-serif;background:var(--bg);color:var(--text);min-height:100vh;-webkit-text-size-adjust:100%}
input,textarea,select,button{font-family:inherit;font-size:inherit}
button{cursor:pointer}
/* Sem o retângulo azul do toque (Android): cada botão tem o próprio estado. */
button,a,summary{-webkit-tap-highlight-color:transparent}
:focus-visible{outline:2px solid #c0a060;outline-offset:2px}
/* O atributo hidden esconde sempre. Sem isto, qualquer classe com display
   (inline-flex, grid) vence o [hidden] do navegador: o selo de Pedidos
   aparecia vazio — um círculo vermelho — com zero pendentes. */
[hidden]{display:none!important}
/* Campo em foco com o mesmo contorno, por cima dos outline:none de cada
   campo (só a borda mudava, de #222 para #3a3a3a: 1,7:1 sobre o fundo, menos
   que os 3:1 que o foco precisa). O !important é o que vence as regras com
   classe e os estilos em linha. */
input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #c0a060!important;outline-offset:1px}
/* O aviso âmbar (atenção que não é erro). Mora aqui, e não no CSS do login,
   porque o painel o usa também (o lembrete de backup, em Ajustes): uma regra,
   uma cor, dois lugares. */
.aviso{background:#1a1408;border:1px solid #3a2c10;color:#e0b870;font-size:.8rem;padding:.75rem 1rem;border-radius:8px;margin-bottom:1rem}
`;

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

/** @type {Record<string, string>} */
const STATUS_LABELS_SSR = { 'em-edicao': 'Em edição', 'em-revisao': 'Em revisão', 'entregue': 'Entregue', 'arquivado': 'Arquivado' };

// ---------------------------------------------------------------------------
// Ícones do painel
// ---------------------------------------------------------------------------
// SVG em linha: nenhuma requisição a mais, herdam a cor do texto
// (stroke="currentColor") e não dependem de fonte de ícones. Vão para o
// cliente como dado (jsonParaScript), então o card redesenhado no navegador
// usa exatamente os mesmos.
/** @param {string} corpo */
const svg = corpo => `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;
export const ICONES = {
  projetos: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  pedidos: svg('<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.45-6.89A2 2 0 0016.76 4H7.24a2 2 0 00-1.79 1.11z"/>'),
  metricas: svg('<line x1="6" y1="20" x2="6" y2="12"/><line x1="12" y1="20" x2="12" y2="5"/><line x1="18" y1="20" x2="18" y2="9"/>'),
  contas: svg('<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="9" y1="12" x2="15" y2="12"/>'),
  ajustes: svg('<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="8" cy="18" r="2" fill="currentColor"/>'),
  camera: svg('<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M9 6l1.5-2h3L15 6"/>'),
  editar: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4z"/>'),
  galeria: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>'),
  mais: svg('<circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/>'),
  destaque: svg('<path d="M12 2l3 7h4l-3.5 5 1.5 7L12 18l-5 3 1.5-7L5 9h4z"/>'),
  ocultar: svg('<path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>'),
  mostrar: svg('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>'),
  abrir: svg('<path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>'),
  atalhos: svg('<path d="M10 13a5 5 0 007.07 0l3-3a5 5 0 00-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 00-7.07 0l-3 3a5 5 0 007.07 7.07l1.5-1.5"/>'),
  pasta: svg('<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>'),
  qr: svg('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20h1"/>'),
  duplicar: svg('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>'),
  excluir: svg('<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>'),
};

// ---------------------------------------------------------------------------
// Card de projeto — UMA fonte para o servidor e para o navegador
// ---------------------------------------------------------------------------
// A lista de projetos é desenhada duas vezes: pelo servidor (primeira
// pintura, sem esperar o JS) e pelo script da página (depois de cada ação,
// busca e filtro). Até out/2026 eram dois templates escritos à mão, e cada
// mudança no card precisava cair nos dois — o comentário antigo do CSS
// admitia consertar "só no CSS" para não ter de mexer duas vezes.
//
// Agora a MESMA função faz os dois: o servidor a chama aqui, e o script do
// cliente recebe o código dela (Function.prototype.toString, em
// dashboardHTML). Por isso a regra desta função: NADA de variável de fora
// dela. Tudo o que ela usa chega pelos parâmetros — no navegador não existe o
// escopo deste módulo, e o bundler pode até renomear o que é de fora.
// tests/painel.test.js prova as duas coisas: o texto injetado é esta função,
// e o card que ela devolve é o mesmo dos dois lados.
/**
 * @param {any} e o projeto (evento)
 * @param {{
 *   esc: (s: unknown) => string,
 *   safeUrl: (u: unknown) => string,
 *   rotulo: (st: string) => string,
 *   atrasado: (e: any) => boolean,
 *   icones: Record<string, string>,
 * }} h ajudantes do lado que chama
 * @param {boolean | null} [marcado] null fora do modo de seleção; no modo,
 *   se a caixa vem marcada
 * @returns {string}
 */
export function cardProjetoPainel(e, h, marcado) {
  const id = h.esc(e.id);
  const slug = h.esc(e.slug);
  const titulo = h.esc(e.title);
  const st = e.status || 'entregue';
  const visivel = e.visible !== false;
  const selecao = marcado === true || marcado === false;
  const thumb = e.thumbnailUrl
    ? '<img class="evt-thumb" src="' + h.esc(h.safeUrl(e.thumbnailUrl)) + '" alt="" loading="lazy" data-onerror="hide">'
    : '<div class="evt-thumb-ph">' + h.icones.camera + '</div>';
  // A data do evento é um dia do calendário ("2026-10-04"), não um instante:
  // vira dd/mm/aaaa por texto, sem passar por Date (que a moveria de fuso).
  const d = typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : '';
  const meta = ['<span class="evt-slug">/' + slug + '</span>'];
  if (d) meta.push(d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4));
  if (e.category) meta.push(h.esc(e.category));
  // O prazo só interessa enquanto não entregou (#220: "prazo" no card).
  const prazo = typeof e.promisedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.promisedDate)
    && st !== 'entregue' && st !== 'arquivado' ? e.promisedDate : '';
  if (prazo) meta.push('prazo ' + prazo.slice(8, 10) + '/' + prazo.slice(5, 7));
  // O estado que antes só aparecia na cor de um ícone agora é escrito.
  const selos = ['<span class="status-badge st-' + h.esc(st) + '">' + h.esc(h.rotulo(st)) + '</span>'];
  if (h.atrasado(e)) selos.push('<span class="status-badge st-atrasado">Atrasado</span>');
  if (e.pinned) selos.push('<span class="status-badge st-destaque">Destaque</span>');
  if (!visivel) selos.push('<span class="status-badge st-oculto">Oculto</span>');
  if (e.comingSoon) selos.push('<span class="status-badge st-embreve">Em breve</span>');
  // Lançamento marcado (v3.5): a data no horário de Brasília, só no painel.
  const lancaEm = typeof e.lancarEm === 'string' && e.lancarEm && Date.parse(e.lancarEm) > Date.now() ? new Date(e.lancarEm) : null;
  if (lancaEm) selos.push('<span class="status-badge st-destaque">Lança ' + h.esc(lancaEm.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) + '</span>');
  if (e.accessType === 'private' || e.accessType === 'family') {
    selos.push('<span class="status-badge st-acesso">' + (e.accessType === 'family' ? 'Familiar' : 'Privado') + '</span>');
  }
  // Evento só para aprovados (v6.3.0): o selo, e os pedidos de acesso à mão.
  if (e.accessType === 'aprovacao') selos.push('<span class="status-badge st-acesso">Só aprovados</span>');
  // Os itens do menu vão escritos um a um, sem uma função auxiliar com nome
  // aqui dentro: o deploy empacota com esbuild e `keepNames`, que embrulha
  // toda função nomeada num `__name(...)` definido no topo do bundle — e este
  // código roda no NAVEGADOR, onde `__name` não existe. Os testes (que rodam o
  // fonte sem empacotar) não veriam; tests/painel.test.js aplica a mesma
  // transformação do deploy para pegar isso.
  const itemMenu = '<button type="button" class="menu-item" role="menuitem" data-id="' + id + '" data-action=';
  return '<div class="evt-item' + (visivel ? '' : ' hidden-evt') + (selecao ? ' com-check' : '') + '" id="evt-' + id + '">'
    + (selecao ? '<label class="evt-check-alvo"><input type="checkbox" class="evt-check" data-id="' + id + '" aria-label="Selecionar ' + titulo + '"' + (marcado ? ' checked' : '') + '></label>' : '')
    + thumb
    + '<div class="evt-info">'
    + '<div class="evt-name">' + titulo + '</div>'
    + '<div class="evt-meta">' + meta.join(' · ') + '</div>'
    + '<div class="evt-selos">' + selos.join('') + '</div>'
    + (e.buscaRosto ? '<div class="rosto-ind" data-rosto-slug="' + slug + '" role="status" hidden></div>' : '')
    + '</div>'
    + '<div class="evt-actions">'
    + '<button type="button" class="act act-edit" data-action="edit" data-id="' + id + '">' + h.icones.editar + '<span>Editar</span></button>'
    + '<a class="act act-gal" href="/galeria/' + slug + '" title="Galeria no site (aberta a todos nos álbuns públicos)">' + h.icones.galeria + '<span>Galeria</span></a>'
    + '<div class="mais">'
    + '<button type="button" class="act act-mais" data-action="menu" data-id="' + id + '" aria-haspopup="menu" aria-expanded="false" aria-label="Mais ações: ' + titulo + '">' + h.icones.mais + '</button>'
    + '<div class="menu" role="menu" aria-label="Ações: ' + titulo + '" hidden>'
    + itemMenu + '"pin">' + h.icones.destaque + '<span>' + (e.pinned ? 'Remover destaque' : 'Destacar na galeria') + '</span></button>'
    + itemMenu + '"vis">' + (visivel ? h.icones.ocultar : h.icones.mostrar) + '<span>' + (visivel ? 'Ocultar da galeria' : 'Mostrar na galeria') + '</span></button>'
    + (!visivel || e.comingSoon ? itemMenu + '"lancar">' + h.icones.destaque + '<span>Lançar agora…</span></button>' : '')
    + itemMenu + '"dup">' + h.icones.duplicar + '<span>Duplicar</span></button>'
    + '<div class="menu-sep" role="separator"></div>'
    + '<button type="button" class="menu-item danger" role="menuitem" data-id="' + id + '" data-action="del">' + h.icones.excluir + '<span>Excluir…</span></button>'
    + '</div>'
    + '</div>'
    + '</div>'
    + '</div>';
}

/**
 * Ajuda longa (#459): o essencial à vista e o resto em "Saiba mais". O campo
 * descreve os dois pedaços (`aria-describedby="id-curta id-mais"`), nunca a
 * caixa: o texto recolhido some da descrição dela.
 * @param {string} id
 * @param {string} curta HTML que fica à vista (avisos de risco vêm aqui)
 * @param {string} mais HTML recolhido
 * @param {{ classe?: string, estilo?: string }} [opc]
 */
function ajuda(id, curta, mais, { classe = 'field-hint', estilo = '' } = {}) {
  return '<div class="' + classe + '" id="' + id + '"' + (estilo ? ' style="' + estilo + '"' : '') + '>'
    + '<span id="' + id + '-curta">' + curta + '</span>'
    + '<details class="saiba"><summary aria-describedby="' + id + '-curta">Saiba mais</summary>'
    + '<div id="' + id + '-mais">' + mais + '</div></details></div>';
}

// ---------------------------------------------------------------------------
// Aba "Atalhos" (v6.4.0): todas as funções do site e dos álbuns num lugar só
// ---------------------------------------------------------------------------
// Pedido do dono: "integre todas as funções do site e do entrenos no
// dashboard". Cada função que tem endereço vira um link (noutra aba); o que é
// de um projeto (as pastas do Drive, o QR) abre em janela própria. Desenhada só no servidor, a partir da lista de projetos: nenhum link do
// Drive vai escrito aqui (a janela "Pastas e links…" busca na hora, só para o
// dono). Os endereços do site são relativos (valem no fotos e na prévia
// permanente); os do álbum, os do domínio dele.
/**
 * @param {import('../utils.js').Evento[]} events
 * @returns {{ albuns: string[], site: string[] }}
 */
function atalhosBlocos(events) {
  const esc = escape;
  const lista = Array.isArray(events) ? events.filter(Boolean) : [];
  /** @param {string} rotulo @param {string} url @param {string} [dica] */
  const link = (rotulo, url, dica) => '<li><a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(rotulo) + '</a>'
    + (dica ? '<span class="at-dica">' + esc(dica) + '</span>' : '') + '</li>';
  /** @param {string} titulo @param {string[]} itens */
  const grupo = (titulo, itens) => '<p class="at-sub">' + esc(titulo) + '</p><ul class="at-lista">' + itens.join('') + '</ul>';
  /** @param {any} e @param {boolean} comQr */
  const botoes = (e, comQr) => !e ? '' : '<div class="at-acoes">'
    + (e.driveUrl ? '<button type="button" class="btn-sm" data-atalho="pastas" data-id="' + esc(e.id) + '">' + ICONES.pasta + '<span>Pastas e links…</span></button>' : '')
    + (comQr ? '<button type="button" class="btn-sm" data-atalho="qr" data-id="' + esc(e.id) + '">' + ICONES.qr + '<span>QR code…</span></button>' : '')
    + '</div>';
  const blocos = [];
  /** @type {string[]} */
  const site = [];
  for (const [dominio, a] of Object.entries(DOMINIOS_DE_ALBUM)) {
    const base = 'https://' + dominio;
    const ev = lista.find(e => e.slug === a.slug);
    blocos.push('<div class="bloco at-bloco">'
      + '<h3>' + esc(a.titulo) + ' <span class="at-dominio">' + esc(dominio) + '</span></h3>'
      + '<p class="bloco-desc">' + esc(a.linha) + '. Cada link abre a função já pronta: é o mesmo link para mandar à turma.</p>'
      + grupo('Para a turma', [
        link('O álbum', base + '/'),
        link('A linha do tempo', base + '/#eventos'),
        link('Mandar suas fotos', base + '/#enviar', 'a lista de eventos com a pasta de cada um'),
        link('Achar minhas fotos pelo rosto', base + '/#rosto'),
        link('Não quero aparecer na busca pelo rosto', base + '/#sair-da-busca'),
        link('Procurar nas fotos', base + '/#buscar', 'por palavra: #busca=bolo já procura'),
        link('Avisar quando chegar foto nova', base + '/#avisar'),
        link('Apoie o projeto (Pix)', base + '/#apoiar'),
        link('A turma em números', base + '/numeros'),
        link('Ajuda', base + '/ajuda'),
      ])
      + grupo('Para quem cuida', [
        link('Entrar como editora', base + '/entrar', 'a Mag, com a senha da editora: ocultar foto, escolher capa, atualizar'),
        link('A galeria do álbum aqui no fotos', '/galeria/' + a.slug, 'você vê antes do lançamento'),
      ])
      + botoes(ev, true)
      + '</div>');
    for (const f of filhosDoAlbum(lista, a.slug)) {
      blocos.push('<div class="bloco at-bloco">'
        + '<h3>' + esc(f.title || f.slug) + ' <span class="at-dominio">só para a turma</span></h3>'
        + '<p class="bloco-desc">O evento com cadeado do álbum. Os links do Drive dele não vão para a turma: quem tem o link vê as fotos sem aprovação.</p>'
        + grupo('Links', [
          link('A página da festa', base + '/' + f.slug, 'quem não entrou vê o pedido de acesso'),
          link('Pedidos de acesso: você aprova aqui', '/acesso/' + f.slug),
          link('Pedidos de acesso: a editora aprova aqui', base + '/acesso/' + f.slug, 'com a senha da editora'),
        ])
        + botoes(f, false)
        + '</div>');
    }
  }
  site.push('<div class="bloco at-bloco">'
    + '<h3>O site <span class="at-dominio">fotos.lucafchala.com</span></h3>'
    + grupo('Páginas', [
      link('A galeria de projetos', '/'),
      link('Suporte', '/suporte', 'WhatsApp, e-mail e o formulário'),
      link('Sobre', '/sobre'),
      link('Equipamentos', '/equipamentos'),
      link('Prestação de contas', '/contas', 'os outros só a veem depois de publicada em Contas'),
      link('Central de transparência', '/legal', 'os documentos de LGPD e segurança'),
      link('Privacidade', '/privacidade'),
      link('Termos de uso', '/termos'),
    ])
    + '</div>');
  site.push('<div class="bloco at-bloco">'
    + '<h3>Operação</h3>'
    + grupo('Saúde e testes', [
      link('Status da rede', 'https://status.lucafchala.com', 'o que está no ar, com o histórico'),
      link('Saúde do site (healthz)', '/api/healthz', 'versão, KV, D1, R2, cron'),
      link('Prévia permanente do fotos', 'https://preview.fotos.lucafchala.com', 'dados próprios, atrás do Cloudflare Access'),
      link('Prévia permanente do álbum', 'https://preview.entrenos2026.com'),
    ])
    + '</div>');
  // Sem link para o GitHub (Actions, código): a regra do site só o admite no
  // rodapé de código-fonte, e o "Invariantes de segurança" da CI reprova.
  return { albuns: blocos, site };
}

/**
 * Os links e botões dos álbuns (hoje, o Entre Nós): é o que a aba "Entre Nós"
 * do painel mostra. Os botões de pastas e QR abrem as janelas do projeto.
 * @param {import('../utils.js').Evento[]} events
 * @returns {string}
 */
export function atalhosAlbunsHTML(events) {
  return '<div class="grade-blocos">' + atalhosBlocos(events).albuns.join('') + '</div>';
}

/**
 * Os links do site e da operação: Ajustes → Links.
 * @returns {string}
 */
export function atalhosSiteHTML() {
  return '<div class="grade-blocos">' + atalhosBlocos([]).site.join('') + '</div>';
}

/**
 * Tudo junto (álbuns, site, operação): a antiga aba "Atalhos". O painel agora
 * usa as duas metades em lugares diferentes; esta continua para os testes.
 * @param {import('../utils.js').Evento[]} events
 * @returns {string}
 */
export function atalhosHTML(events) {
  const b = atalhosBlocos(events);
  return '<div class="grade-blocos">' + b.albuns.join('') + b.site.join('') + '</div>';
}

/**
 * @param {import('../utils.js').Evento[]} events
 * @param {string[]} [categories]
 * @param {string} [nonce]
 * @param {string} [agenda] selo de agenda (#211)
 * @param {string|null} [backupUltimo] ISO do último backup baixado (o lembrete de Ajustes → Dados); null = nunca
 */
export function dashboardHTML(events, categories = [], nonce = '', agenda = '', backupUltimo = null) {
  const eventsJSON = jsonParaScript(events.map(semHashes));
  const categoriesJSON = jsonParaScript(categories);
  const backupUltimoJSON = jsonParaScript(typeof backupUltimo === 'string' ? backupUltimo : null);

  const esc = escape; // canonical 5-char escaper (also escapes '), shared with the gallery/event pages
  const catOptionsBody = categories.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  const catOptionsSSR = '<option value="">Sem categoria</option>' + catOptionsBody;
  const catFilterOptionsSSR = '<option value="">Todas as categorias</option>' + catOptionsBody;
  // A primeira pintura mostra o mesmo recorte que o filtro padrão do cliente
  // ("Todos"), para a lista não mudar de tamanho quando o script assume.
  const sorted = sortEvents(events);
  /** @param {number} n */
  const noun = n => n === 1 ? 'projeto' : 'projetos';
  const ssrCount = `${sorted.length} ${noun(sorted.length)}`;
  // A aba "Entre Nós" só existe havendo um projeto com texto de abertura.
  const temEntreNos = events.some(e => e && e.galeriaAbertura);
  // "Atrasado": data prometida já passou e o evento ainda não foi entregue
  // (arquivado não conta — já saiu do fluxo de produção).
  // Hoje em São Paulo, não em UTC (#192) — senão "Atrasado" às 21:00 do
  // próprio dia prometido.
  const todayISO = hojeEmSaoPaulo();
  /** @param {import('../utils.js').Evento} e */
  const isOverdue = e => !!e.promisedDate && e.promisedDate < todayISO
    && (e.status || 'entregue') !== 'entregue' && (e.status || 'entregue') !== 'arquivado';
  // Os ajudantes do lado do SERVIDOR para o card compartilhado. O cliente
  // monta os dele (ajudaCard, no script) com as cópias de esc/safeUrl que os
  // pares cliente/servidor de tests/security.test.js mantêm iguais a estes.
  const ajudaServidor = {
    esc,
    safeUrl,
    rotulo: (/** @type {string} */ st) => STATUS_LABELS_SSR[st] || st,
    atrasado: isOverdue,
    icones: ICONES,
  };
  const ssrList = sorted.length === 0
    ? '<p class="empty">Nenhum projeto ainda. Toque em "Novo projeto" para criar o primeiro.</p>'
    : sorted.map(e => cardProjetoPainel(e, ajudaServidor, null)).join('');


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
  <style>
    ${BASE}
    /* ================================================================
       Estrutura do painel (redesenho em blocos, out/2026)
       ----------------------------------------------------------------
       Uma <nav> só, com as seis seções. No computador (>= 900 px) ela
       mora numa barra lateral fixa; no celular, a MESMA nav vira uma barra
       de baixo, ao alcance do polegar, e a marca + "Ver site"/"Sair" ficam
       numa barra de cima. Nada é desenhado duas vezes no HTML: só o CSS
       muda de lugar — então não há dois botões "Sair" para manter.
       Dentro de cada seção, tudo é BLOCO (.bloco): um cartão com título,
       uma frase do que ele faz e os controles. Uma coisa por bloco.
       ================================================================ */
    .app{min-height:100vh}
    .lateral{position:sticky;top:0;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding:.75rem 1rem;padding-top:calc(.75rem + env(safe-area-inset-top));background:var(--bg);border-bottom:1px solid var(--border)}
    .marca{font-size:.85rem;font-weight:300;letter-spacing:.18em;text-transform:lowercase;color:var(--text2);white-space:nowrap}
    .marca strong{font-weight:600;color:var(--text)}
    .lateral-pe{display:flex;align-items:center;gap:.5rem}
    .lateral-pe form{margin:0}
    .versao{display:none;font-size:.7rem;color:var(--text3);text-align:center;font-variant-numeric:tabular-nums}
    .novidades{margin:.75rem 0 0 1.1rem;display:flex;flex-direction:column;gap:.5rem;font-size:.82rem;color:var(--text2);line-height:1.5;max-width:70ch}
    .novidades strong{color:var(--text);font-weight:600}
    .btn-sm{display:inline-flex;align-items:center;gap:.35rem;background:none;border:1px solid var(--border);color:var(--text2);padding:.45rem .875rem;border-radius:8px;font-size:.75rem;font-weight:500;text-decoration:none;transition:border-color .2s,color .2s}
    .btn-sm:hover{border-color:#444;color:var(--text)}
    /* navegação: barra de baixo no celular */
    .nav{position:fixed;left:0;right:0;bottom:0;z-index:30;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;background:rgba(13,13,13,.97);border-top:1px solid var(--border);padding:.35rem .25rem calc(.35rem + env(safe-area-inset-bottom))}
    .tab{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.2rem;min-height:52px;background:none;border:none;border-radius:10px;color:var(--text3);font-size:.68rem;font-weight:500;letter-spacing:.02em;transition:color .2s,background .2s}
    .tab[hidden]{display:none}
    .tab svg{width:20px;height:20px;flex-shrink:0}
    .tab.active{color:var(--text)}
    .tab.active svg{color:#c0a060}
    /* Só nas outras: no toque, a aba recém-tocada fica "em hover", e a cor do
       hover (mesma especificidade, depois no CSS) apagava o branco da ativa. */
    .tab:not(.active):hover{color:var(--text2)}
    .tab-badge{position:absolute;top:.25rem;left:calc(50% + 4px);display:inline-flex;align-items:center;justify-content:center;background:#c0392b;color:#fff;font-size:.6rem;font-weight:700;min-width:16px;height:16px;padding:0 4px;border-radius:8px}
    .conteudo{padding:1.25rem 1rem calc(88px + env(safe-area-inset-bottom));max-width:1100px}
    /* Tela estreita (320 px, ou letra grande): "Sair" encostava na borda e
       "Ver site" quebrava em duas linhas. */
    .lateral-pe .btn-sm{white-space:nowrap}
    @media(max-width:359px){.marca{letter-spacing:.04em;font-size:.8rem}.tab{font-size:.62rem;letter-spacing:0;white-space:nowrap}}
    /* computador: barra lateral */
    @media(min-width:900px){
      .app{display:grid;grid-template-columns:232px 1fr}
      .lateral{position:sticky;top:0;height:100vh;flex-direction:column;align-items:stretch;justify-content:flex-start;gap:1.5rem;padding:1.5rem 1rem;border-bottom:none;border-right:1px solid var(--border)}
      .marca{padding:0 .5rem}
      .nav{position:static;display:flex;flex-direction:column;gap:.25rem;background:none;border:none;padding:0}
      .tab{flex-direction:row;justify-content:flex-start;gap:.7rem;min-height:42px;padding:0 .75rem;font-size:.85rem}
      .tab.active{background:var(--bg3)}
      .tab-badge{position:static;margin-left:auto}
      .lateral-pe{margin-top:auto;flex-direction:column;align-items:stretch}
      .versao{display:block;order:3}
      .lateral-pe .btn-sm{justify-content:center;width:100%}
      .conteudo{padding:2rem 2.5rem 3rem}
    }
    /* seções */
    .panel{display:none}
    .panel.active{display:block}
    .secao-cabeca{display:flex;align-items:flex-end;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:1.25rem}
    .secao-cabeca h1{font-size:1.35rem;font-weight:600;letter-spacing:-.01em}
    .secao-sub{font-size:.8rem;color:var(--text3);margin-top:.2rem}
    .secao-passos{margin:.45rem 0 0;padding-left:1.1rem;line-height:1.55}
    .secao-passos li+li{margin-top:.2rem}
    .secao-ajuda summary,.ct-planilha summary{cursor:pointer;min-height:44px;display:inline-flex;align-items:center;font-size:.82rem;color:var(--text2)}
    /* O display flex tira a setinha do <summary>, e sem ela nada diz que abre. */
    .secao-ajuda summary::before,.ct-planilha summary::before,.ct-hist summary::before,#ocultas-fora summary::before{content:'▸';width:1.1rem;color:var(--text3)}
    .secao-ajuda[open] summary::before,.ct-planilha[open] summary::before,.ct-hist[open] summary::before,#ocultas-fora [open] summary::before{content:'▾'}
    #ocultas-fora .bloco-desc{margin-bottom:.75rem}
    .secao-ajuda .secao-passos{margin-top:0}
    .secao-acoes{display:flex;gap:.5rem;flex-wrap:wrap}
    /* blocos */
    .bloco{background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:1.25rem;margin-bottom:1rem}
    .bloco-cabeca{display:flex;align-items:flex-start;justify-content:space-between;gap:.75rem;margin-bottom:1rem}
    .bloco-cabeca .btn-sm{white-space:nowrap}
    .bloco h2,.bloco h3{font-size:.95rem;font-weight:600}
    .bloco-desc{font-size:.78rem;color:var(--text3);line-height:1.55;margin-top:.25rem;max-width:68ch}
    .bloco.sensivel{border-color:rgba(192,57,43,.55)}
    .bloco.sensivel h3{color:var(--red-texto)}
    .sensivel-aviso{display:inline-block;font-size:.75rem;font-weight:600;color:var(--red-texto);border:1px solid rgba(192,57,43,.5);border-radius:4px;padding:.15rem .45rem;margin-bottom:.6rem}
    .grupo{margin-bottom:2rem}
    .grupo-titulo{font-size:.85rem;font-weight:600;color:var(--text3);margin:0 0 .75rem .15rem}
    /* minmax(0,1fr), e não 1fr: um campo de texto dentro de uma linha flex
       não encolhe abaixo da largura "natural" dele, e numa coluna 1fr isso
       alargava o bloco além da tela do celular — o navegador então afastava a
       página inteira (zoom para fora) e a barra de baixo saía do lugar. */
    .grade-blocos{display:grid;gap:1rem;grid-template-columns:minmax(0,1fr)}
    .grade-blocos .bloco{margin-bottom:0;min-width:0}
    /* Os de dentro não têm margem: sem esta, o bloco depois da grade (em
       Métricas, "Projetos no período") encostava nela. */
    .grade-blocos + .bloco{margin-top:1rem}
    @media(min-width:900px){.grade-blocos{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
    .btn-add{display:inline-flex;align-items:center;gap:.4rem;background:var(--accent);color:#0a0a0a;border:none;padding:.6rem 1.1rem;border-radius:9px;font-size:.82rem;font-weight:600;transition:opacity .18s}
    .btn-add:hover{opacity:.85}
    /* contas: no celular, lançar vem primeiro; no computador, o formulário fica
       parado ao lado da lista, para conferir enquanto lança. */
    .ct-grade{display:grid;gap:1rem;grid-template-columns:minmax(0,1fr);margin-bottom:1rem}
    .ct-grade>.bloco,#ct-resumo{margin-bottom:0}
    .ct-form{display:grid;gap:0 .75rem;grid-template-columns:repeat(2,minmax(0,1fr));margin-top:1rem}
    .ct-larga{grid-column:1/-1}
    @media(max-width:359px){.ct-form{grid-template-columns:minmax(0,1fr)}}
    .ct-form .field>span,#tab-contas .bloco>.field>span{font-size:.75rem;color:var(--text2)}
    .ct-marca{display:flex;align-items:center;gap:.6rem;min-height:44px;font-size:.82rem;color:var(--text2)}
    .ct-form .secao-acoes{margin-top:.5rem}
    .ct-aviso{font-size:.8rem;line-height:1.5;color:var(--text2);margin-top:.75rem}
    .ct-aviso:empty{display:none}
    .ct-aviso.ok{color:#7ecf7e}
    .ct-aviso.err{color:var(--red-texto)}
    .ct-igual{font-size:.8rem;line-height:1.5;color:#e0b870;margin-bottom:.5rem}
    #tab-contas .bloco>.field{margin-top:1rem}
    #ct-resumo .resumo-num{font-size:1.2rem;white-space:nowrap}
    /* No celular os oito quadros viram linhas de um bloco só: ocupavam uma tela
       e meia entre o formulário e a lista. */
    @media(max-width:699px){
      #ct-resumo{display:block;background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:.4rem 1.25rem}
      #ct-resumo .resumo-card{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 1rem;background:none;border:0;border-radius:0;padding:.55rem 0}
      #ct-resumo .resumo-card+.resumo-card{border-top:1px solid var(--border)}
      #ct-resumo .resumo-num{grid-area:1/2/3/3;font-size:1rem}
      #ct-resumo .resumo-lab,#ct-resumo .resumo-delta{grid-column:1;margin:0}
    }
    @media(min-width:700px){#ct-resumo{grid-template-columns:repeat(4,minmax(0,1fr))}}
    @media(min-width:1100px){
      .ct-grade{grid-template-columns:350px minmax(0,1fr);align-items:start}
      #ct-resumo{grid-area:1/1/2/3}
      #ct-novo{grid-area:2/1;position:sticky;top:1rem}
      #ct-lancados{grid-area:2/2}
    }
    .ct-dia{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.1rem 1rem;margin-top:1.25rem;padding-bottom:.5rem;border-bottom:1px solid var(--border);font-size:.82rem}
    .bloco .ct-dia h3{font-size:.82rem}
    .ct-dia span{color:var(--text2);font-variant-numeric:tabular-nums}
    .ct-itens{list-style:none}
    .ct-itens li{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:0 .75rem;align-items:center;padding:.3rem 0;font-size:.85rem}
    .ct-itens li+li{border-top:1px solid var(--border)}
    .ct-bt{display:flex;flex-wrap:wrap;gap:.5rem}
    @media (max-width:600px){.ct-itens .ct-vir .ct-bt{grid-column:1/-1;padding:.25rem 0 .35rem}}
    .ct-itens b{font-weight:500;overflow-wrap:anywhere}
    .ct-itens .ct-v{font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right}
    .ct-itens .ct-v.entra{color:var(--verde-texto)}
    .ct-itens small{display:block;color:var(--text3);font-size:.75rem;font-weight:400;line-height:1.45;overflow-wrap:anywhere}
    .ct-planilha{border-top:1px solid var(--border);margin-top:1.25rem;padding-top:.25rem}
    .ct-hist summary,#ocultas-fora summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:.85rem}
    .ct-hist ol{padding-left:1.2rem;font-size:.78rem;color:var(--text3);line-height:1.7;overflow-wrap:anywhere}
    /* projetos: busca e filtros num bloco só */
    .filtros{display:grid;gap:.625rem;padding:1rem}
    @media(min-width:700px){.filtros{grid-template-columns:2fr 1fr;align-items:center}}
    .filtros input,.filtros select{width:100%;background:var(--bg);border:1px solid var(--borda-campo);color:var(--text);padding:.65rem .8rem;border-radius:9px;font-size:.85rem;outline:none;transition:border-color .2s;-webkit-appearance:none}
    .filtros-selects{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:.5rem}
    .filtros input:focus,.filtros select:focus{border-color:#9a9a9a}
    /* Faixa de chips que rola para o lado: a rolagem corta o que passa da
       caixa, e o contorno de foco passa 4 px do chip — daí os 4 px de recheio,
       devolvidos por uma margem negativa (nada sai do lugar). */
    .chips{grid-column:1 / -1;display:flex;gap:.4rem;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;padding:4px 4px calc(4px + .1rem);margin:-4px}
    .chips::-webkit-scrollbar{display:none}
    .chip{flex-shrink:0;min-height:40px;padding:0 .9rem;border-radius:999px;border:1px solid var(--border);background:none;color:var(--text2);font-size:.8rem;font-weight:500;transition:background .2s,color .2s,border-color .2s}
    .indice{margin-bottom:1rem}
    a.chip{display:inline-flex;align-items:center;text-decoration:none}
    /* A barra de cima do celular é fixa: sem isto, ela cobria o título do grupo. */
    .grupo-titulo{scroll-margin-top:5.5rem}
    .chip:hover{border-color:#3a3a3a;color:var(--text)}
    .chip[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:#0a0a0a}
    /* lista de projetos */
    .evt-list{display:flex;flex-direction:column;gap:.625rem}
    .evt-item{position:relative;display:grid;grid-template-columns:auto 1fr;gap:.75rem .9rem;align-items:center;background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:.85rem}
    .evt-item.com-check{grid-template-columns:auto auto 1fr}
    .evt-thumb,.evt-thumb-ph{width:64px;height:64px;border-radius:10px;object-fit:cover;background:var(--bg3);flex-shrink:0}
    .evt-thumb-ph{display:flex;align-items:center;justify-content:center;color:var(--text3)}
    .evt-info{min-width:0}
    .evt-name{font-size:.92rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .evt-meta{font-size:.72rem;color:var(--text3);margin-top:.15rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .evt-slug{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
    .evt-selos{display:flex;flex-wrap:wrap;gap:.3rem;margin-top:.45rem}
    .rosto-ind{margin-top:.4rem;font-size:.75rem;color:var(--text2,var(--text3));line-height:1.4}
    .rosto-ind[hidden]{display:none}
    .rosto-ind.pend::before{content:'';display:inline-block;width:.45rem;height:.45rem;border-radius:50%;background:var(--accent,#c9a96e);margin-right:.4rem;vertical-align:middle}
    #rosto-topo{margin:0;padding:.75rem 1.25rem 0;flex-shrink:0}
    .evt-item.hidden-evt .evt-name{color:var(--text3)}
    .evt-item.hidden-evt .evt-thumb{opacity:.5}
    .evt-actions{grid-column:1 / -1;display:flex;gap:.5rem;align-items:center}
    .act{display:inline-flex;align-items:center;justify-content:center;gap:.4rem;min-height:40px;padding:0 .9rem;background:none;border:1px solid var(--border);border-radius:9px;color:var(--text2);font-size:.8rem;font-weight:500;text-decoration:none;transition:border-color .2s,color .2s,background .2s}
    .act:hover{border-color:#3a3a3a;color:var(--text)}
    .act svg{width:15px;height:15px;flex-shrink:0}
    .act-edit{flex:1}
    .act-gal{flex:1}
    .act-mais{width:44px;padding:0;margin-left:auto}
    .act:disabled,.menu-item:disabled{opacity:.45;cursor:wait}
    /* botão só de ícone: fechar o formulário, remover foto da lista */
    .icon-btn{background:none;border:1px solid var(--border);color:var(--text3);width:36px;height:36px;border-radius:8px;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:border-color .2s,color .2s}
    .icon-btn:hover{border-color:#3a3a3a;color:var(--text)}
    .icon-btn.danger:hover{border-color:var(--red);color:var(--red)}
    @media(min-width:700px){
      .evt-item{grid-template-columns:auto 1fr auto}
      .evt-item.com-check{grid-template-columns:auto auto 1fr auto}
      .evt-actions{grid-column:auto}
      .act-edit,.act-gal{flex:none}
    }
    /* menu "Mais ações" do projeto: lista suspensa no computador, folha de
       baixo no celular (o polegar alcança e o texto cabe inteiro) */
    .mais{position:relative}
    .menu{position:absolute;right:0;top:calc(100% + 6px);z-index:40;min-width:230px;background:#171717;border:1px solid #2a2a2a;border-radius:12px;padding:.35rem;box-shadow:0 18px 40px rgba(0,0,0,.55)}
    .menu-item{display:flex;align-items:center;gap:.6rem;width:100%;min-height:42px;padding:0 .75rem;background:none;border:none;border-radius:8px;color:var(--text2);font-size:.85rem;text-align:left;text-decoration:none}
    .menu-item:hover,.menu-item:focus-visible{background:var(--bg3);color:var(--text)}
    .menu-item svg{width:16px;height:16px;flex-shrink:0}
    .menu-item.danger{color:var(--red-texto)}
    .menu-sep{height:1px;background:#262626;margin:.3rem .25rem}
    @media(max-width:699px){
      .menu{position:fixed;left:.5rem;right:.5rem;top:auto;bottom:calc(.5rem + env(safe-area-inset-bottom));min-width:0;border-radius:16px;padding:.5rem}
      .menu-item{min-height:48px;font-size:.92rem}
      .menu-fundo{position:fixed;inset:0;z-index:35;background:rgba(0,0,0,.55)}
      /* A barra de seleção no celular: cada par (select + botão) numa linha, sem passar da tela */
      .mass-apply{margin-left:0;width:100%}
      .mass-par{flex:1 1 100%}
      .mass-par select{flex:1;min-width:0}
    }
    @media(min-width:700px){.menu-fundo{display:none}}
    .metrics-nota{font-size:.75rem;color:var(--text3);line-height:1.5;margin:0;max-width:60ch}
    .metrics-resumo{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.75rem;margin-bottom:1rem}
    .resumo-card{background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:1rem}
    .resumo-num{font-size:1.5rem;font-weight:600;line-height:1.1}
    .resumo-lab{font-size:.78rem;color:var(--text3);margin-top:.3rem}
    .resumo-det{font-size:.75rem;color:var(--text2);margin-top:.25rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    /* ---- Métricas v2 (#215) ----------------------------------------------
       Cores dos gráficos: a paleta validada para o fundo dos blocos (#141414)
       — azul = Visitas, laranja = Abriram o Drive, verde-água = modos do
       portão. Contraste e separação para daltonismo conferidos com o
       validador da skill de dataviz (docs/PAINEL.md, "Métricas"). Texto NUNCA
       usa a cor da série: números e rótulos ficam na tinta do texto, e a
       marca colorida ao lado é que identifica a série. */
    /* Abas das métricas (Geral | Galeria): role=tablist, setas/Home/End. */
    .abas-met{display:flex;gap:.25rem;border-bottom:1px solid var(--border);margin:0 0 1rem;padding:4px 4px 0}
    .aba-met{flex:0 0 auto;min-height:44px;padding:0 1.1rem;background:none;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;color:var(--text2);font-size:.88rem;font-weight:500}
    .aba-met:hover{color:var(--text)}
    .aba-met[aria-selected="true"]{color:var(--text);border-bottom-color:var(--accent)}
    .metrics-resumo.galeria-resumo{margin-bottom:1rem}
    .cap-rank{display:flex;flex-direction:column;gap:.5rem;margin:.75rem 0 0;padding:0;list-style:none}
    .cap-item{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.3rem .75rem;align-items:center}
    .cap-nome{min-width:0;font-size:.86rem;font-weight:600;overflow-wrap:anywhere}
    .cap-num{font-size:.78rem;color:var(--text2);font-variant-numeric:tabular-nums;white-space:nowrap}
    .cap-item .barra-trilho{grid-column:1 / -1}
    .filtros-metricas{display:flex;flex-wrap:wrap;align-items:center;gap:.6rem;padding:.75rem}
    .filtros-metricas .chips{flex:0 1 auto}
    .filtros-metricas select{flex:1 1 200px;min-width:0;background:var(--bg);border:1px solid var(--borda-campo);color:var(--text);padding:.6rem .8rem;border-radius:9px;font-size:.85rem;outline:none;-webkit-appearance:none}
    .filtros-metricas select:focus{border-color:#9a9a9a}
    .metrics-atualizado{align-self:center;font-size:.72rem;color:var(--text3)}
    .resumo-delta{font-size:.72rem;color:var(--text2);margin-top:.35rem;line-height:1.4;font-variant-numeric:tabular-nums}
    .resumo-num{font-variant-numeric:tabular-nums}
    .bloco-acoes{display:flex;flex-wrap:wrap;gap:.5rem;justify-content:flex-end}
    .legenda{display:flex;flex-wrap:wrap;gap:.35rem 1.1rem;margin:0 0 .6rem;font-size:.78rem;color:var(--text2)}
    .legenda span{display:inline-flex;align-items:center;gap:.45rem}
    .legenda i{display:inline-block;width:18px;height:3px;border-radius:2px}
    .legenda b{color:var(--text);font-weight:600;font-variant-numeric:tabular-nums}
    /* pan-y: no celular, arrastar na vertical ainda rola a página; na
       horizontal, percorre os dias. */
    .grafico{position:relative;width:100%;min-width:0;touch-action:pan-y;-webkit-tap-highlight-color:transparent;outline:none;border-radius:8px}
    .grafico:focus-visible{box-shadow:0 0 0 2px #c0a060}
    .grafico svg{display:block;max-width:100%;height:auto}
    .grafico-vazio{display:flex;align-items:center;justify-content:center;min-height:180px;padding:1rem;text-align:center;font-size:.82rem;color:var(--text2);line-height:1.55;border:1px dashed #2c2c2a;border-radius:10px}
    .dica{position:absolute;top:0;left:0;z-index:5;pointer-events:none;background:#1f1f1e;border:1px solid #383835;border-radius:10px;padding:.5rem .7rem;font-size:.76rem;color:var(--text);box-shadow:0 10px 24px rgba(0,0,0,.5);white-space:nowrap}
    .dica-dia{color:var(--text2);margin-bottom:.3rem}
    .dica-linha{display:flex;align-items:center;gap:.45rem;line-height:1.6}
    .dica-linha i{display:inline-block;width:10px;height:10px;border-radius:3px;flex-shrink:0}
    .dica-linha b{margin-left:auto;padding-left:1rem;font-weight:600;font-variant-numeric:tabular-nums}
    .barras{display:flex;flex-direction:column;gap:.85rem;margin-top:1rem}
    .barra-rot{display:flex;justify-content:space-between;gap:.75rem;font-size:.8rem;color:var(--text2);margin-bottom:.35rem}
    .barra-rot b{color:var(--text);font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
    .barra-trilho{height:10px;background:var(--bg3);border-radius:4px;overflow:hidden}
    .barra-trilho i{display:block;height:100%;min-width:2px;border-radius:0 4px 4px 0}
    .chips + .ranking{margin-top:.75rem}
    .ranking{display:flex;flex-direction:column;gap:.35rem}
    .rank-item{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.4rem .75rem;align-items:center;width:100%;min-height:44px;text-align:left;background:none;border:1px solid transparent;border-radius:10px;padding:.6rem .65rem;color:var(--text);transition:background .2s,border-color .2s}
    .rank-item:hover{background:var(--bg3)}
    .rank-item[aria-pressed="true"]{border-color:#3987e5;background:rgba(57,135,229,.08)}
    .rank-nome{min-width:0;font-size:.86rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .rank-num{font-size:.75rem;color:var(--text2);font-variant-numeric:tabular-nums;white-space:nowrap}
    .rank-barra{grid-column:1 / -1;display:flex;align-items:center;gap:.75rem;min-width:0}
    .rank-barra .barra-trilho{flex:1;height:6px}
    .rank-barra svg{flex-shrink:0}
    .rank-resto{font-size:.75rem;color:var(--text3);margin:.5rem .65rem 0}
    .tabela-rolavel{max-height:360px;overflow:auto;-webkit-overflow-scrolling:touch;margin-top:.75rem;border:1px solid var(--border);border-radius:10px}
    .tabela-rolavel .metrics-table td,.tabela-rolavel .metrics-table th{padding:.5rem .75rem;font-variant-numeric:tabular-nums}
    .faixa-perf{font-size:.75rem;color:var(--text2)}
    .faixa-perf[data-faixa="bom"]{color:#7ccf8a}
    .faixa-perf[data-faixa="médio"]{color:#e0b84c}
    .faixa-perf[data-faixa="ruim"]{color:#ff8a80}
    .perf-erros-t{font-size:.85rem;margin:1.1rem 0 .4rem}
    .perf-erros{list-style:none;padding:0;margin:0}
    .perf-erros li{display:flex;justify-content:space-between;gap:1rem;padding:.45rem 0;border-bottom:1px solid var(--border);font-size:.8rem}
    .perf-erros code{overflow-wrap:anywhere;min-width:0}
    .perf-erros span{flex:none;color:var(--text2)}
    .tabela-rolavel .metrics-table tbody th{border-bottom-color:#161616}
    .tabela-rolavel .metrics-table tbody tr:last-child th{border-bottom:none}
    .tabela-rolavel .metrics-table thead th{position:sticky;top:0;background:var(--bg2)}
    .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
    /* Métricas no celular: os botões de um bloco descem para baixo do texto
       em vez de espremê-lo numa coluna; o número de cada projeto vai para a
       linha de baixo do nome (o nome inteiro importa mais); a tabela do total
       perde o endereço do projeto, que já está no nome. */
    #tab-metrics .bloco-cabeca{flex-wrap:wrap}
    #tab-metrics .bloco-cabeca > div:first-child{flex:1 1 240px;min-width:0}
    @media(max-width:599px){
      .rank-item{grid-template-columns:minmax(0,1fr)}
      .rank-num{white-space:normal}
      .metrics-table .slug-mini{display:none}
      #metrics-body .metrics-table td,#metrics-body .metrics-table th{padding-left:.5rem;padding-right:.5rem}
      #metrics-body .views-bar{left:.5rem}
    }
    /* status badge */
    .status-badge{display:inline-block;font-size:.72rem;font-weight:600;padding:.15rem .45rem;border-radius:3px;margin-left:.4rem;vertical-align:middle;border:1px solid currentColor;line-height:1.4}
    .st-em-edicao{color:#c8880a;background:rgba(200,136,10,.08)}
    .st-em-revisao{color:#4a8ac8;background:rgba(74,138,200,.08)}
    .st-entregue{color:var(--verde-texto);background:rgba(74,154,74,.08)}
    .st-arquivado{color:var(--text3);background:rgba(138,138,138,.08)}
    /* Lembrete de entrega (issue #139): não é um status de produção, é um
       aviso sobre um status — por isso é um badge à parte, não um 5º valor
       de EVENT_STATUSES. */
    .st-atrasado{color:var(--red-texto);background:rgba(224,112,112,.1)}
    /* Selos do card de projeto: o estado que antes só aparecia na cor de um
       ícone (estrela dourada, olho cortado) agora é escrito. */
    .evt-selos .status-badge{margin-left:0}
    .st-destaque{color:#c0a060;background:rgba(192,160,96,.1)}
    .st-oculto{color:#8a8a8a;background:rgba(138,138,138,.08)}
    .st-embreve{color:#6aa8e0;background:rgba(106,168,224,.08)}
    .st-acesso{color:#b48ad0;background:rgba(180,138,208,.08)}
    /* metrics table */
    .metrics-table{width:100%;border-collapse:collapse}
    .metrics-table th{text-align:left;font-size:.78rem;font-weight:500;color:var(--text3);padding:.5rem .75rem;border-bottom:1px solid var(--border)}
    .metrics-table td{padding:.75rem;border-bottom:1px solid #161616;font-size:.85rem}
    .metrics-table tr:last-child td{border-bottom:none}
    .views-badge{background:var(--bg3);padding:.2rem .6rem;border-radius:20px;font-size:.75rem;font-weight:500;color:var(--text2)}
    /* ajustes: os blocos usam .bloco; aqui só o que é deles */
    .bloco .field:last-of-type{margin-bottom:.75rem}
    /* Lembrete de backup: em dia, só texto; sem backup ou com mais de 30 dias,
       ganha o .aviso (BASE). A margem de baixo do aviso sai: o botão que vem
       depois já tem a dele. */
    .backup-ultimo{font-size:.8rem;color:var(--text2);margin-top:1rem}
    .backup-ultimo.aviso{margin-bottom:0}
    .arquivo{background:var(--bg);border:1px solid var(--border);color:var(--text);padding:.6rem .75rem;border-radius:9px;font-size:.82rem;width:100%}
    /* form overlay */
    .overlay{position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:100;display:none;align-items:flex-end;justify-content:center}
    @media(min-width:600px){.overlay{align-items:center}}
    .overlay.open{display:flex}
    .sheet{background:var(--bg);width:100%;max-width:680px;height:92vh;max-height:92vh;border-radius:16px 16px 0 0;display:flex;flex-direction:column;overflow:hidden}
    @media(min-width:600px){.sheet{border-radius:16px;height:88vh;max-height:88vh}}
    /* Celular: a edição é uma tela cheia (não uma folha flutuante); cabeçalho e
       abas ficam no topo, Salvar fica embaixo, ambos respeitando a área segura. */
    @media(max-width:599px){
      .sheet{height:100vh;height:100dvh;max-height:none;border-radius:0}
      .sheet-head{padding-top:calc(.75rem + env(safe-area-inset-top));padding-left:calc(1rem + env(safe-area-inset-left));padding-right:calc(1rem + env(safe-area-inset-right))}
      .sheet-body{padding:1rem;overflow-x:hidden;overscroll-behavior:contain}
      .sheet-foot{padding:.75rem 1rem calc(.75rem + env(safe-area-inset-bottom))}
      .sheet-foot button{min-height:48px}
    }
    .sheet-head{display:flex;align-items:center;justify-content:space-between;padding:1.25rem 1.25rem 1rem;border-bottom:1px solid var(--border);flex-shrink:0}
    /* O nome do projeto fica à vista em todas as abas; comprido, corta. */
    .sheet-head h2{font-size:.95rem;font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-right:.75rem}
    .sheet-body{flex:1;overflow-y:auto;padding:1.25rem;-webkit-overflow-scrolling:touch}
    .sheet-foot{padding:1rem 1.25rem;border-top:1px solid var(--border);display:flex;gap:.75rem;flex-shrink:0;position:sticky;bottom:0;background:var(--bg);z-index:1}
    /* Tela de edição do projeto: ações no topo, abas, painéis, barra de salvar
       fixa embaixo (.sheet-foot). No celular as abas rolam na horizontal. */
    .form-acoes{display:flex;gap:.4rem;flex-wrap:wrap;padding:.75rem 1.25rem;border-bottom:1px solid var(--border);flex-shrink:0}
    .form-acoes[hidden]{display:none}
    .form-acoes .btn-sm{min-height:36px}
    .form-acoes svg{width:14px;height:14px;flex-shrink:0}
    @media(max-width:599px){.form-acoes{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.form-acoes::-webkit-scrollbar{display:none}.form-acoes .btn-sm{flex-shrink:0;white-space:nowrap}}
    .bf-abas{display:flex;gap:.25rem;overflow-x:auto;scrollbar-width:none;padding:.4rem 1rem 0;border-bottom:1px solid var(--border);flex-shrink:0;-webkit-overflow-scrolling:touch}
    .bf-abas::-webkit-scrollbar{display:none}
    .ftab{flex-shrink:0;min-height:44px;padding:0 .9rem;background:none;border:none;border-bottom:2px solid transparent;color:var(--text3);font-size:.85rem;font-weight:500;white-space:nowrap;cursor:pointer;border-radius:8px 8px 0 0}
    .ftab:hover{color:var(--text2)}
    .ftab[aria-selected="true"]{color:var(--text);border-bottom-color:#c0a060}
    .ftab:focus-visible{outline:2px solid #c0a060;outline-offset:-2px}
    .bloco-form[hidden]{display:none}
    .bf-dica{font-size:.75rem;color:var(--text3);line-height:1.5;margin:0 0 1rem}
    .bf-resumo{font-size:.75rem;color:var(--text3);margin:0 0 .5rem;min-height:1em}
    .bf-resumo:empty{display:none}
    .bf-resumo-inline{font-size:.75rem;font-weight:400;color:var(--text3);margin-left:.4rem}
    .bf-sec{margin:1.5rem 0 0;padding-top:1.25rem;border-top:1px solid var(--border)}
    .bf-sec:first-of-type{margin-top:0}
    .bf-sec-tit{font-size:.9rem;font-weight:600;margin:0 0 .5rem}
    /* A seta e o 44 px são do celular; no computador o alvo pode ser menor. */
    /* Sem isto o navegador tira o texto fechado da árvore de acessibilidade, e
       o campo que o descreve só leria a primeira frase. Com display:none, quem
       é citado por aria-describedby continua lido. */
    .saiba:not([open])::details-content{content-visibility:visible}
    .saiba:not([open])>div{display:none}
    .saiba>summary{display:inline-flex;align-items:center;gap:.35rem;min-height:44px;cursor:pointer;list-style:none;color:var(--text2);border-radius:4px}
    .saiba>summary::-webkit-details-marker{display:none}
    .saiba>summary::before{content:'▸';display:inline-block;width:.8rem;color:var(--text3)}
    .saiba[open]>summary::before{content:'▾'}
    .saiba>summary:focus-visible{outline:2px solid #c0a060;outline-offset:2px}
    @media(min-width:900px){.saiba>summary{min-height:32px}}
    .avancado{border:1px solid var(--border);border-radius:12px;background:var(--bg2);margin:.5rem 0 1rem}
    .avancado>summary{display:flex;align-items:center;gap:.5rem;min-height:44px;padding:0 1rem;cursor:pointer;list-style:none;font-size:.85rem;font-weight:500;color:var(--text2);border-radius:12px}
    .avancado>summary::-webkit-details-marker{display:none}
    .avancado>summary::before{content:'';width:7px;height:7px;border-right:2px solid var(--text3);border-bottom:2px solid var(--text3);transform:rotate(-45deg);transition:transform .2s}
    .avancado[open]>summary::before{transform:rotate(45deg)}
    .avancado>summary:focus-visible{outline:2px solid #c0a060;outline-offset:-2px}
    .avancado>.field{margin:0 1rem 1.125rem}
    .avancado>summary+.field{margin-top:.25rem}
    @media(min-width:900px){.sheet{max-width:820px}}
    /* form fields */
    .field{display:flex;flex-direction:column;gap:.45rem;margin-bottom:1.125rem}
    .field label,.rotulo-campo{font-size:.8125rem;font-weight:500;color:var(--text3)}
    /* A dica dentro do rótulo — "(opcional)", "(só você vê)". Na cor do rótulo
       (era #555 fixo, 2,5:1 sobre o bloco); o que a separa é a caixa baixa. */
    .dica-rotulo{font-weight:400;text-transform:none;letter-spacing:.02em}
    .field label.toggle-label{font-size:.85rem;font-weight:400;letter-spacing:0;text-transform:none;color:var(--text)}
    .field input,.field textarea,.field select{width:100%;background:var(--bg2);border:1px solid var(--borda-campo);color:var(--text);padding:.8rem .875rem;border-radius:8px;font-size:.9rem;outline:none;transition:border-color .2s;-webkit-appearance:none}
    .field input:focus,.field textarea:focus{border-color:#9a9a9a}
    .field textarea{resize:vertical;min-height:100px;line-height:1.55}
    .field-hint{font-size:.7rem;color:var(--text3);line-height:1.5}
    .field-hint a{color:var(--text2);text-decoration:underline;text-underline-offset:2px}
    .slug-prefix{display:flex;align-items:center;background:var(--bg2);border:1px solid var(--border);border-radius:8px;overflow:hidden}
    .slug-prefix span{padding:.8rem 0 .8rem .875rem;color:var(--text3);font-size:.9rem;white-space:nowrap}
    .slug-prefix input{border:none;border-radius:0;padding-left:.3rem;background:transparent}
    /* O campo da URL mora na caixa com o prefixo, que corta o que passa da
       borda (overflow:hidden): o contorno de foco vai na caixa inteira. */
    .slug-prefix:focus-within{outline:2px solid #c0a060;outline-offset:1px}
    .slug-prefix input:focus-visible{outline:none!important}
    /* toggle */
    .toggle-row{display:flex;align-items:center;justify-content:space-between;gap:1rem}
    .toggle-label{font-size:.85rem;color:var(--text)}
    .toggle{position:relative;width:44px;height:26px;flex-shrink:0}
    .toggle input{opacity:0;width:0;height:0;position:absolute}
    .toggle-track{position:absolute;inset:0;background:var(--bg3);border-radius:13px;transition:background .2s;cursor:pointer}
    .toggle-track::after{content:'';position:absolute;width:20px;height:20px;border-radius:50%;background:#fff;top:3px;left:3px;transition:transform .2s}
    .toggle input:checked~.toggle-track{background:#4caf50}
    .toggle input:checked~.toggle-track::after{transform:translateX(18px)}
    /* O checkbox de verdade é invisível (opacity:0) e o contorno de foco some
       junto com ele: no teclado, o contorno vai no trilho. */
    .toggle input:focus-visible~.toggle-track{outline:2px solid #c0a060;outline-offset:2px}
    /* photo list */
    .photo-list{display:flex;flex-direction:column;gap:.5rem;margin-bottom:.625rem}
    .photo-row-inner{display:flex;align-items:center;gap:.5rem}
    .photo-num{font-size:.7rem;font-weight:600;color:var(--text3);width:1rem;flex-shrink:0;text-align:center}
    .photo-row-inner input{flex:1;background:var(--bg2);border:1px solid var(--borda-campo);color:var(--text);padding:.65rem .75rem;border-radius:7px;font-size:.82rem;outline:none;transition:border-color .2s;min-width:0}
    .photo-row-inner input:focus{border-color:#9a9a9a}
    .photo-mini{width:36px;height:36px;border-radius:5px;object-fit:cover;flex-shrink:0;background:var(--bg3);display:none}
    .photo-badge{font-size:.65rem;font-weight:500;letter-spacing:.06em;color:#4a8a4a;background:#091409;border:1px solid #162016;padding:.2rem .5rem;border-radius:4px;display:inline-block;margin-top:.3rem;margin-left:1.5rem}
    .photo-oculta{color:#d9a441;background:#1a1305;border-color:#3a2b0c}
    .btn-add-photo{display:inline-flex;align-items:center;gap:.4rem;background:none;border:1px dashed var(--border);color:var(--text3);padding:.55rem 1rem;border-radius:7px;font-size:.78rem;font-weight:500;transition:border-color .2s,color .2s;margin-top:.25rem}
    .btn-add-photo:hover{border-color:#3a3a3a;color:var(--text2)}
    /* buttons */
    .btn-primary{flex:1;background:var(--accent);color:#0a0a0a;border:none;padding:.875rem;border-radius:9px;font-size:.875rem;font-weight:600;transition:opacity .18s}
    .btn-primary:hover{opacity:.88}
    .btn-secondary{flex:1;background:none;border:1px solid var(--border);color:var(--text2);padding:.875rem;border-radius:9px;font-size:.875rem;font-weight:500;transition:border-color .2s}
    .btn-secondary:hover{border-color:#3a3a3a}
    .btn-danger{background:none;border:1px solid var(--red);color:var(--red-texto);padding:.75rem 1.25rem;border-radius:8px;font-size:.8rem;font-weight:500;transition:background .2s}
    .btn-danger:hover{background:rgba(192,57,43,.1)}
    /* toast */
    .toast{position:fixed;bottom:calc(80px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%) translateY(20px);background:#1e1e1e;border:1px solid #2e2e2e;color:var(--text);padding:.7rem 1.25rem;border-radius:8px;font-size:.82rem;opacity:0;transition:opacity .25s,transform .25s;z-index:200;pointer-events:none;width:max-content;max-width:calc(100vw - 2rem);text-align:center;line-height:1.45}
    .toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
    @media(min-width:900px){.toast{bottom:1.5rem}}
    /* a tabela de métricas rola de lado dentro do bloco, em vez de vazar */
    .bloco-tabela{overflow-x:auto;padding:.5rem}
    .toast.ok{border-color:#1e3a1e;background:#0e1e0e;color:#7ecf7e}
    .toast.err{border-color:#3a1010;background:#180808;color:var(--red-texto)}
    /* empty */
    .empty{text-align:center;color:var(--text3);padding:3rem 0;font-size:.85rem}
    /* requests */
    .req-item{background:var(--bg2);border:1px solid var(--border);border-radius:9px;padding:1rem;margin-bottom:.625rem}
    .req-item.resolved{opacity:.45}
    .req-header{display:flex;align-items:flex-start;justify-content:space-between;gap:.75rem;margin-bottom:.5rem}
    .req-date{font-size:.68rem;color:var(--text3);white-space:nowrap;flex-shrink:0;text-align:right;line-height:1.5}
    .req-prazo.perto{color:var(--red-texto);font-weight:600}
    .req-body{font-size:.8rem;color:var(--text2);line-height:1.55;display:flex;flex-direction:column;gap:.2rem}
    .req-badge{display:inline-block;font-size:.75rem;font-weight:600;padding:.2rem .55rem;border-radius:4px;background:var(--bg3);color:var(--text3);margin-bottom:.4rem}
    .req-foto{display:flex;gap:.75rem;align-items:flex-start;margin-bottom:.5rem;font-size:.8rem;color:var(--text2);line-height:1.55}
    .req-foto img{width:80px;height:80px;object-fit:cover;border-radius:6px;background:var(--bg3);flex:none}
    .req-foto>div{display:flex;flex-direction:column;gap:.2rem;min-width:0;overflow-wrap:anywhere}
    .req-foto a,.req-body a{color:inherit}
    .req-prio{font-weight:600;color:var(--red-texto)}
    .req-acoes{display:flex;flex-wrap:wrap;gap:.5rem}
    .req-badge.prio{margin-left:.3rem;background:#2a0d0d;color:var(--red-texto);border:1px solid #4a1a1a}
    .req-badge.pending{background:#1a0e00;color:#c8880a;border:1px solid #2e1c00}
    /* Situação dos e-mails de um pedido. A falha era #b04040 em linha (3,2:1)
       — justo a linha que o dono precisa ler. */
    .req-mail{font-size:.7rem}
    .req-mail.ok{color:var(--verde-texto)}
    .req-mail.falhou{color:var(--red-texto)}
    .btn-resolve{background:none;border:1px solid var(--border);color:var(--text3);padding:.4rem .875rem;border-radius:6px;font-size:.72rem;font-weight:500;margin-top:.625rem;transition:border-color .2s,color .2s}
    .btn-resolve:hover{border-color:var(--green);color:var(--green)}
    .btn-resolve:disabled{opacity:.5;cursor:wait}
    .req-group{margin-bottom:1.75rem}
    .req-group-head{display:flex;align-items:center;flex-wrap:wrap;gap:.375rem;padding:.5rem 0;border-bottom:1px solid var(--border);margin-bottom:.75rem}
    .req-group-title{font-size:.85rem;font-weight:600}
    .req-group-slug{font-size:.7rem;color:var(--text3);font-family:monospace}
    .req-pending-badge{background:#1a0e00;color:#c8880a;border:1px solid #2e1c00;font-size:.62rem;font-weight:600;padding:.18rem .5rem;border-radius:4px;margin-left:auto}
    .req-resolved-toggle{background:none;border:none;cursor:pointer;font-size:.75rem;color:var(--text3);padding:.35rem 0;transition:color .2s;display:inline-flex;align-items:center;gap:.3rem;user-select:none;margin-bottom:.25rem}
    .req-resolved-toggle:hover{color:var(--text2)}
    /* field row */
    .field-row{display:grid;grid-template-columns:1fr 1fr;gap:.875rem}
    /* mass edit */
    .mass-bar{display:flex;align-items:center;gap:.75rem;flex-wrap:wrap;background:var(--bg2);border:1px solid var(--border);border-radius:9px;padding:.625rem .875rem;margin-bottom:1rem}
    .mass-selall{display:inline-flex;align-items:center;gap:.4rem;font-size:.78rem;color:var(--text2);cursor:pointer}
    .mass-selall input,.evt-check{width:17px;height:17px;accent-color:#c0a060;cursor:pointer;flex-shrink:0}
    #mass-count{font-size:.75rem;color:var(--text3)}
    .mass-apply{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin-left:auto}
    .mass-par{display:flex;gap:.5rem;align-items:center}
    .mass-apply select{background:var(--bg);border:1px solid var(--border);color:var(--text);padding:.45rem .6rem;border-radius:7px;font-size:.78rem;outline:none;-webkit-appearance:none}
    .evt-check-alvo{display:inline-flex;align-items:center;justify-content:center;cursor:pointer;margin-right:.25rem}
    /* category manager */
    .cat-list{display:flex;flex-wrap:wrap;gap:.5rem;margin-bottom:1.125rem}
    .cat-chip{display:inline-flex;align-items:center;gap:.4rem;background:var(--bg3);border:1px solid var(--border);border-radius:20px;padding:.35rem .4rem .35rem .8rem;font-size:.78rem;color:var(--text2)}
    .cat-chip button{background:none;border:none;color:var(--text3);width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:1rem;line-height:1;transition:background .2s,color .2s}
    .cat-chip button:hover{background:rgba(192,57,43,.15);color:var(--red)}
    .cat-empty{font-size:.78rem;color:var(--text3)}
    .cat-add{display:flex;gap:.5rem}
    .cat-add input{flex:1;min-width:0;background:var(--bg2);border:1px solid var(--borda-campo);color:var(--text);padding:.6rem .75rem;border-radius:7px;font-size:.82rem;outline:none}
    .cat-add input:focus{border-color:#9a9a9a}
    /* required marker */
    .req-star{color:var(--red-texto)}
    /* bigger cover preview */
    .photo-cover-preview{display:none;width:100%;height:72px;object-fit:cover;border-radius:7px;background:var(--bg3);margin-top:.4rem;margin-left:1.5rem;border:1px solid var(--border);max-width:calc(100% - 1.5rem)}
    /* inline spinner */
    .spinner{display:inline-block;width:13px;height:13px;border:2px solid rgba(10,10,10,.35);border-top-color:#0a0a0a;border-radius:50%;vertical-align:-2px;margin-right:.45rem;animation:spin .6s linear infinite}
    /* Em fundo escuro (as janelas de pastas e de QR): o mesmo indicador, claro. */
    .spinner-claro{border-color:rgba(240,235,229,.25);border-top-color:var(--text)}
    @keyframes spin{to{transform:rotate(360deg)}}
    /* metrics: sortable headers + inline bar */
    .metrics-table th.sortable{cursor:pointer;user-select:none}
    .metrics-table th.sortable:hover{color:var(--text2)}
    .sort-ind{font-size:.6rem;margin-left:.25rem;color:var(--text2)}
    .views-cell{position:relative}
    .views-bar{position:absolute;left:.75rem;top:50%;transform:translateY(-50%);height:60%;background:#3987e5;opacity:.22;border-radius:3px;z-index:0;pointer-events:none}
    .views-cell .views-badge{position:relative;z-index:1}
    /* export buttons group */
    .export-grid{display:flex;flex-wrap:wrap;gap:.5rem}
    /* QR code do projeto (#251) */
    .qr-sheet{max-width:440px}
    .qr-sheet .confirm-body{padding-bottom:.75rem}
    .qr-seletor{display:block;font-size:.78rem;color:var(--text2);margin:.75rem 0}
    .qr-seletor select{display:block;width:100%;margin-top:.35rem;background:var(--bg2);border:1px solid var(--border);color:var(--text);padding:.7rem .875rem;border-radius:8px;font-size:.875rem}
    .qr-tela{display:block;margin:.75rem auto;max-width:100%;height:auto;background:#fff;border-radius:8px}
    .qr-url{font-size:.75rem;color:var(--text3);overflow-wrap:anywhere;text-align:center}
    .qr-sheet .confirm-foot{flex-wrap:wrap}
    /* Aba Atalhos (v6.4.0) */
    .at-dominio{font-size:.75rem;font-weight:400;color:var(--text3);margin-left:.35rem}
    .at-sub{font-size:.75rem;font-weight:600;color:var(--text2);margin:1rem 0 .25rem}
    .at-lista{list-style:none;margin:0;padding:0}
    .at-lista li{display:flex;flex-wrap:wrap;align-items:baseline;gap:.15rem .6rem;padding:.4rem 0;border-top:1px solid var(--border)}
    .at-lista li:first-child{border-top:0}
    .at-lista a{color:var(--text);font-size:.85rem;text-decoration:underline;text-underline-offset:2px;display:inline-block;min-height:24px;padding:.15rem 0;overflow-wrap:anywhere}
    .at-dica{font-size:.75rem;color:var(--text3)}
    .at-acoes{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:1rem}
    .at-acoes .btn-sm svg{width:15px;height:15px}
    /* Escolher as capas do Drive (#217) */
    /* .confirm-sheet vem depois e fixa 400px: aqui a grade precisa de mais. */
    .confirm-sheet.ed-sheet{max-width:720px;height:calc(100dvh - 2rem)}
    .ed-sheet .confirm-body{flex:1;min-height:0}
    .ed-sheet select{width:100%;margin:.5rem 0}
    .ed-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:.4rem;margin-top:.5rem}
    .ed-foto{position:relative;aspect-ratio:1;padding:0;border:0;border-radius:6px;overflow:hidden;background:var(--border);cursor:pointer}
    .ed-foto img{width:100%;height:100%;object-fit:cover;display:block}
    .ed-foto[aria-pressed="true"]{outline:3px solid var(--accent);outline-offset:-3px}
    .ed-foto[aria-pressed="true"]::after{content:attr(data-n);position:absolute;top:.3rem;right:.3rem;min-width:1.5rem;height:1.5rem;line-height:1.5rem;border-radius:1rem;background:var(--accent);color:var(--bg);font-size:.8rem;font-weight:700;text-align:center}
    .ed-mais{margin-top:.75rem}
    /* Pastas e links do projeto (v6.4.0) */
    .pa-sheet{max-width:480px;max-height:calc(100dvh - 2rem);display:flex;flex-direction:column}
    .pa-sheet .confirm-body{overflow-y:auto;padding-bottom:.75rem}
    .pa-sec{font-size:.75rem;font-weight:600;color:var(--text2);margin:1rem 0 .35rem}
    .pa-lista,.pa-filhas{list-style:none;margin:0;padding:0}
    .pa-lista>li{padding:.4rem 0;border-top:1px solid var(--border)}
    .pa-lista>li:first-child{border-top:0}
    .pa-filhas{display:flex;flex-wrap:wrap;gap:.35rem .5rem;margin-top:.35rem;padding-left:1rem}
    .pa-sheet a{color:var(--text);font-size:.85rem;text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere;display:inline-block;min-height:24px;padding:.15rem 0}
    .pa-filhas a{font-size:.8rem;color:var(--text2)}
    .pa-nota{font-size:.75rem;color:var(--text3);margin-top:.35rem}
    .pa-falta{margin:.9rem 0 .35rem}
    .pa-google{margin-top:1rem;border-top:1px solid var(--border);padding-top:.35rem}
    .pa-google summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:.85rem;color:var(--text)}
    .pa-google summary::before{content:'▸';width:1.1rem;color:var(--text3)}
    .pa-google[open] summary::before{content:'▾'}
    .pa-google .pa-falta{margin-top:0;font-size:.8rem;line-height:1.55;color:var(--text2)}
    .pa-google .pa-falta a{font-size:inherit;display:inline;padding:0}
    .pa-endereco{display:flex;align-items:center;gap:.6rem}
    .confirm-sheet.ti-sheet{max-width:640px}
    .ti-sheet .confirm-foot{padding-top:1rem}
    #rp-form{margin-top:1rem}
    .ti-grupo{border:0;border-top:1px solid var(--border);margin:1rem 0 0;padding:.7rem 0 0;min-width:0}
    .ti-grupo legend{float:left;width:100%;font-size:.85rem;font-weight:600;color:var(--text);margin-bottom:.35rem}
    .ti-achado{clear:both;padding:.35rem 0 .6rem}
    .ti-achado label{display:flex;align-items:center;gap:.6rem;min-height:44px;font-size:.88rem;color:var(--text);cursor:pointer}
    .ti-achado input{width:20px;height:20px;flex:none;accent-color:#c0a060;color-scheme:dark}
    .ti-achado ul{list-style:none;margin:0;padding:0 0 0 calc(20px + .6rem);font-size:.8rem;line-height:1.55;color:var(--text2);overflow-wrap:anywhere}
    .ti-achado b{font-weight:500;color:var(--text)}
    .ti-achado summary{cursor:pointer;min-height:44px;display:flex;align-items:center;margin-left:calc(20px + .6rem);font-size:.8rem;color:var(--text2);text-decoration:underline;text-underline-offset:3px;list-style:none}
    .ti-achado summary::-webkit-details-marker{display:none}
    #ti-resposta .field{margin:.6rem 0 .75rem}
    #ti-resposta textarea{height:45vh}
    .pa-endereco code{flex:1;min-width:0;font-size:.72rem;overflow-wrap:anywhere;color:var(--text2)}
    .pa-alerta{font-size:.8rem;line-height:1.5;color:var(--red-texto);border:1px solid var(--red);border-radius:8px;padding:.6rem .75rem;margin:.5rem 0 0}
    /* confirm dialog */
    .confirm-sheet{background:var(--bg);width:100%;max-width:400px;border-radius:14px;border:1px solid var(--border);overflow:hidden;margin:0 1rem}
    .confirm-body{padding:1.5rem 1.5rem 1.25rem}
    .confirm-body h3{font-size:.95rem;font-weight:600;margin-bottom:.5rem}
    .confirm-body p{font-size:.82rem;color:var(--text2);line-height:1.55}
    .confirm-type-label{display:block;font-size:.78rem;color:var(--text2);margin-top:1rem}
    .confirm-type-label strong{color:var(--text)}
    .confirm-type-input{display:block;width:100%;margin-top:.5rem;background:var(--bg2);border:1px solid var(--borda-campo);color:var(--text);padding:.7rem .875rem;border-radius:8px;font-size:.875rem;outline:none;transition:border-color .2s}
    .confirm-type-input:focus{border-color:#9a9a9a}
    .confirm-foot{padding:0 1.5rem 1.5rem;display:flex;gap:.75rem;justify-content:flex-end}
    .confirm-foot button{padding:.7rem 1.25rem;border-radius:8px;font-size:.82rem;font-weight:500;border:1px solid var(--border);background:none;color:var(--text2);transition:border-color .2s,color .2s,background .2s}
    .confirm-foot .confirm-cancel:hover{border-color:#3a3a3a;color:var(--text)}
    .confirm-foot .confirm-ok{background:var(--accent);color:#0a0a0a;border-color:var(--accent);font-weight:600}
    .confirm-foot .confirm-ok:hover{opacity:.88}
    .confirm-foot .confirm-ok.danger{background:none;border-color:var(--red);color:var(--red-texto)}
    .confirm-foot .confirm-ok.danger:hover{background:rgba(192,57,43,.1)}
    .confirm-foot .confirm-ok:disabled{opacity:.4;cursor:not-allowed;pointer-events:none}
    /* Sem isto, o ícone do calendário saía preto sobre o fundo preto. */
    input[type=date],input[type=datetime-local]{color-scheme:dark}
    /* Todo seletor do painel tira a aparência do sistema, e a seta ia junto: o
       campo parecia caixa de texto. A seta é desenhada aqui, em dois triângulos,
       num lugar só; o !important vence o "background:" abreviado de cada regra
       (e dos estilos em linha), que apagaria a imagem. */
    select{-webkit-appearance:none!important;appearance:none!important;padding-right:2.1rem!important;text-overflow:ellipsis;background-image:linear-gradient(45deg,transparent 50%,var(--text2) 50%),linear-gradient(135deg,var(--text2) 50%,transparent 50%)!important;background-position:calc(100% - 18px) 50%,calc(100% - 13px) 50%!important;background-size:5px 5px!important;background-repeat:no-repeat!important}
    /* Celular (#220: "só pelo celular e sem zoom"):
       - campo com letra menor que 16 px faz o Safari do iPhone dar zoom ao
         tocar, e a tela fica torta até a pessoa desfazer com dois dedos. O
         !important vence os estilos em linha antigos de alguns selects;
       - alvo de toque de pelo menos 44 px (WCAG 2.5.5) em tudo que se toca. */
    @media(max-width:899px){
      input,select,textarea{font-size:16px!important}
    }
    @media(pointer:coarse){
      .pa-drive a{display:flex;align-items:center;min-height:44px}
      .btn-sm,.act,.chip,.menu-item,.btn-resolve,.btn-danger,.req-resolved-toggle,.confirm-foot button,.btn-add-photo{min-height:44px}
      input:not([type=checkbox]):not([type=radio]),select{min-height:44px}
      .icon-btn{width:44px;height:44px}
      /* O × de excluir categoria tem 20 × 20 no desenho; no toque, 44 × 44 —
         o chip cresce junto, e o recheio de cima e de baixo sai. */
      .cat-chip{padding:0 0 0 .8rem}
      .cat-chip button{width:44px;height:44px}
      .btn-sm{padding:0 1rem}
      /* Toque: o tamanho visível fica igual; só a área que recebe o toque vai a
         44 × 44. O trilho do toggle segue com 26 px, no meio dela; a margem
         negativa da caixa usa o recheio do card, e o título perde pouca largura. */
      .toggle{height:44px}
      .toggle-track{top:9px;bottom:9px}
      .evt-check-alvo{min-width:44px;min-height:44px;margin:0 -.25rem 0 -.6rem}
      .mass-selall{min-height:44px}
    }
    /* No celular o menu é uma folha, com itens de 48 px (a regra de
       max-width:699px lá em cima); o bloco de toque acima, que vem depois no
       CSS, os baixava para 44. */
    @media(pointer:coarse) and (max-width:699px){
      .menu-item{min-height:48px}
    }
    /* reduced motion */
    @media (prefers-reduced-motion: reduce){
      *,*::before,*::after{transition:none!important;animation-duration:.001ms!important;animation-iteration-count:1!important}
      .toast{transition:opacity .001ms!important}
      .spinner{animation:none!important;border-top-color:#0a0a0a;border-right-color:transparent}
      .spinner-claro{border-top-color:var(--text)!important}
    }
  </style>
</head>
<body>
  <div class="app" id="app">
  <!-- Barra lateral no computador; barra de cima (marca + saída) e de baixo
       (a nav) no celular. Ver o comentário "Estrutura do painel" no CSS. -->
  <aside class="lateral">
    <div class="marca">fotos · <strong>Luca F. Chala</strong></div>
    <nav class="nav" aria-label="Seções do painel">
      <button class="tab active" data-onclick="switchTab" data-tab="events" aria-current="page">${ICONES.projetos}<span>Projetos</span></button>
      <button class="tab" id="tab-btn-requests" data-onclick="switchTab" data-tab="requests">${ICONES.pedidos}<span>Pedidos</span><span class="tab-badge" id="requests-badge" hidden></span></button>
      <button class="tab" data-onclick="switchTab" data-tab="metrics">${ICONES.metricas}<span>Métricas</span></button>
      <button class="tab" data-onclick="switchTab" data-tab="contas">${ICONES.contas}<span>Contas</span></button>
      <button class="tab" id="tab-btn-entrenos" data-onclick="switchTab" data-tab="entrenos"${temEntreNos ? '' : ' hidden'}>${ICONES.atalhos}<span>Entre Nós</span></button>
      <button class="tab" data-onclick="switchTab" data-tab="settings">${ICONES.ajustes}<span>Ajustes</span></button>
    </nav>
    <div class="lateral-pe">
      <span class="versao" title="Versão do site">v${escape(VERSAO)}</span>
      <a href="/" target="_blank" rel="noopener" class="btn-sm">Ver site</a>
      <form method="POST" action="/dashboard/logout">
        <button type="submit" class="btn-sm">Sair</button>
      </form>
    </div>
  </aside>

  <main class="conteudo" id="conteudo">
  <!-- EVENTOS -->
  <section id="tab-events" class="panel active" aria-labelledby="h-projetos">
    <div class="secao-cabeca">
      <div>
        <h1 id="h-projetos">Projetos</h1>
        <p class="secao-sub" id="evt-count">${ssrCount}</p>
      </div>
      <div class="secao-acoes">
        <button class="btn-sm" id="mass-toggle" data-onclick="toggleMassMode">Selecionar vários</button>
        <button class="btn-add" data-onclick="openForm">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Novo projeto
        </button>
      </div>
    </div>
    <div class="bloco filtros">
      <input type="search" id="evt-search" placeholder="Buscar por título, URL ou categoria…" data-oninput="renderEventList" aria-label="Buscar projetos">
      <div class="filtros-selects">
        <select id="category-filter" data-onchange="renderEventList" aria-label="Filtrar por categoria">${catFilterOptionsSSR}</select>
        <select id="evt-ordem" data-onchange="renderEventList" aria-label="Ordenar projetos por">
          <option value="data">Ordem: data</option>
          <option value="titulo">Ordem: título</option>
          <option value="status">Ordem: status</option>
          <option value="prazo">Ordem: prazo</option>
        </select>
      </div>
      <!-- Filtro rápido de status (#220): botões de um toque, não uma lista. -->
      <div class="chips" id="status-filter" role="group" aria-label="Filtrar por status">
        <button type="button" class="chip" aria-pressed="true" data-onclick="filtraStatus" data-valor="todos">Todos</button>
        <button type="button" class="chip" aria-pressed="false" data-onclick="filtraStatus" data-valor="ativos">Ativos</button>
        <button type="button" class="chip" aria-pressed="false" data-onclick="filtraStatus" data-valor="em-edicao">Em edição</button>
        <button type="button" class="chip" aria-pressed="false" data-onclick="filtraStatus" data-valor="em-revisao">Em revisão</button>
        <button type="button" class="chip" aria-pressed="false" data-onclick="filtraStatus" data-valor="entregue">Entregues</button>
        <button type="button" class="chip" aria-pressed="false" data-onclick="filtraStatus" data-valor="arquivado">Arquivados</button>
      </div>
    </div>
    <div class="mass-bar" id="mass-bar" style="display:none">
      <label class="mass-selall"><input type="checkbox" id="mass-selall" data-onchange="toggleSelectAll"> Todos</label>
      <span id="mass-count">0 selecionados</span>
      <!-- Cada select com o seu botão (.mass-par): no celular, cada par tem a sua linha. -->
      <div class="mass-apply">
        <div class="mass-par">
          <select id="mass-cat" aria-label="Categoria para aplicar">${catOptionsSSR}</select>
          <button class="btn-sm" data-onclick="applyMassCategory">Aplicar categoria</button>
        </div>
        <div class="mass-par">
          <select id="mass-access" aria-label="Tipo de acesso para aplicar">
            <option value="public">Público</option>
            <option value="private">Privado</option>
            <option value="family">Familiar</option>
          </select>
          <button class="btn-sm" data-onclick="applyMassAccess">Aplicar acesso</button>
        </div>
      </div>
    </div>
    <div class="evt-list" id="evt-list">${ssrList}</div>
    <div class="menu-fundo" id="menu-fundo" hidden></div>
  </section>

  <!-- PEDIDOS DE REMOÇÃO -->
  <section id="tab-requests" class="panel" aria-labelledby="h-pedidos">
    <div class="secao-cabeca">
      <div>
        <h1 id="h-pedidos" tabindex="-1">Pedidos</h1>
        <p class="secao-sub">O que as pessoas pedem: entrar num projeto só para aprovados e tirar uma foto do ar (LGPD).</p>
        <!-- Recolhida: aberta, empurrava o primeiro pedido para fora da tela do celular. -->
        <details class="secao-ajuda"><summary>O que cada botão faz</summary>
        <ul class="secao-sub secao-passos">
          <li><strong>Remover da galeria</strong> esconde a foto em até 2 minutos, aqui e nos outros projetos em que ela estiver. Depois, o painel mostra os links para apagar o arquivo no Drive.</li>
          <li><strong>Manter na galeria</strong> deixa a foto visível.</li>
          <li>Nos dois casos, a pessoa recebe a resposta por e-mail.</li>
          <li><strong>Ainda no ar</strong> marca uma foto removida a pedido que segue aparecendo em algum projeto.</li>
          <li><strong>Registrar pedido</strong> é para o que chegou por WhatsApp, e-mail ou pessoalmente: ele ganha prazo e lembrete, e a remoção vale em todos os projetos.</li>
          <li><strong>Indicar a foto</strong> aparece no pedido que veio só com um número ou um arquivo: ache a foto na galeria e cole o link dela.</li>
        </ul>
        </details>
      </div>
      <button class="btn-sm" id="btn-registra" data-onclick="registraPedido">+ Registrar pedido</button>
    </div>
    <div class="bloco" id="bloco-pedidos-acesso" hidden>
      <h2>Pedidos de acesso</h2>
      <p class="bloco-desc">Os projetos só para aprovados: cada link abre a página onde você aprova ou nega quem pediu para entrar.</p>
      <ul class="at-lista" id="pedidos-acesso-lista"></ul>
    </div>
    <div class="bloco-cabeca" style="margin:1rem 0 .5rem">
      <div>
        <h2 style="font-size:1rem">Pedidos de remoção</h2>
        <p class="bloco-desc">De quem pediu para tirar uma foto do ar (LGPD). A foto continua no ar até você decidir.</p>
      </div>
      <div class="bloco-acoes"><button class="btn-sm" data-onclick="exportRemovalCSV" aria-label="Baixar os pedidos de remoção em CSV">⬇ CSV</button></div>
    </div>
    <div id="requests-body"><p class="empty">Carregando…</p></div>
    <div id="ocultas-fora"></div>
  </section>

  <!-- MÉTRICAS (v2, #215) -->
  <!-- Ordem de leitura, de cima para baixo: o filtro (período e projeto,
       numa linha só, acima de tudo que ele muda) → os números do período, com
       a comparação → o gráfico por dia → quando (dia da semana) e como (modo
       de entrada no portão) → cada projeto → o total desde sempre. Os
       gráficos são desenhados no navegador a partir de UMA leitura da série
       (GET /api/metrics/diario) — trocar o filtro não pede nada ao servidor. -->
  <section id="tab-metrics" class="panel" aria-labelledby="h-metricas">
    <div class="secao-cabeca">
      <div>
        <h1 id="h-metricas">Métricas</h1>
        <p class="secao-sub">Visitas, aberturas do Drive e da galeria, e fotos baixadas por dia, por projeto, e como as pessoas passaram pelo portão.</p>
      </div>
      <div class="secao-acoes">
        <span class="metrics-atualizado" id="metrics-atualizado"></span>
        <button class="btn-sm" data-onclick="loadMetrics" aria-describedby="metrics-atualizado">↻ Atualizar</button>
      </div>
    </div>
    <div class="bloco filtros-metricas" role="group" aria-label="Filtros das métricas">
      <div class="chips" id="metrics-periodo" role="group" aria-label="Período">
        <button type="button" class="chip" aria-pressed="false" data-onclick="escolhePeriodo" data-dias="7">7 dias</button>
        <button type="button" class="chip" aria-pressed="true" data-onclick="escolhePeriodo" data-dias="30">30 dias</button>
        <button type="button" class="chip" aria-pressed="false" data-onclick="escolhePeriodo" data-dias="90">90 dias</button>
      </div>
      <select id="metrics-projeto" data-onchange="escolheProjeto" aria-label="Projeto">
        <option value="">Todos os projetos</option>
      </select>
    </div>
    <div class="abas-met" role="tablist" aria-label="Tipo de métrica" id="metrics-abas">
      <button type="button" class="aba-met" role="tab" id="mtab-geral" aria-selected="true" aria-controls="mpanel-geral" tabindex="0" data-onclick="escolheAbaMetricas" data-aba="geral">Geral</button>
      <button type="button" class="aba-met" role="tab" id="mtab-galeria" aria-selected="false" aria-controls="mpanel-galeria" tabindex="-1" data-onclick="escolheAbaMetricas" data-aba="galeria">Galeria</button>
    </div>

    <div role="tabpanel" id="mpanel-galeria" aria-labelledby="mtab-galeria" hidden>
      <div class="bloco-cabeca" style="margin-bottom:.75rem">
        <div>
          <h2 style="font-size:1rem">Galeria</h2>
          <p class="bloco-desc" id="galeria-desc">Carregando…</p>
        </div>
        <div class="bloco-acoes">
          <button class="btn-sm" id="galeria-csv" data-onclick="exportGaleriaCSV">⬇ CSV</button>
        </div>
      </div>
      <div id="galeria-resumo" class="metrics-resumo galeria-resumo" hidden></div>
      <div class="bloco" id="bloco-galeria-aberturas">
        <h2>Aberturas da galeria por dia</h2>
        <p class="bloco-desc" id="galeria-aberturas-desc"></p>
        <div class="legenda" id="galeria-aberturas-legenda"></div>
        <div class="grafico" id="grafico-galeria-aberturas" role="img" aria-label="Aberturas da galeria por dia"></div>
      </div>
      <div class="bloco" id="bloco-galeria-baixadas">
        <h2>Fotos baixadas por dia</h2>
        <p class="bloco-desc" id="galeria-baixadas-desc"></p>
        <div class="legenda" id="galeria-baixadas-legenda"></div>
        <div class="grafico" id="grafico-galeria-baixadas" role="img" aria-label="Fotos baixadas por dia"></div>
        <p class="metrics-nota">"Para redes" é o arquivo da pasta do Instagram; "tamanho máximo" é o original. Uma pessoa pode baixar várias fotos numa abertura, por isso a razão pode passar de 1.</p>
      </div>
      <div class="bloco" id="bloco-galeria-capitulos" hidden>
        <h2>Capítulos mais abertos</h2>
        <p class="bloco-desc" id="galeria-capitulos-desc"></p>
        <ol class="cap-rank" id="galeria-capitulos"></ol>
      </div>
    </div>

    <div role="tabpanel" id="mpanel-geral" aria-labelledby="mtab-geral">
    <div id="metrics-resumo" class="metrics-resumo" hidden></div>

    <div class="bloco" id="bloco-acessos">
      <div class="bloco-cabeca">
        <div>
          <h2>Acessos por dia</h2>
          <p class="bloco-desc" id="acessos-desc">Carregando…</p>
        </div>
        <div class="bloco-acoes">
          <button class="btn-sm" id="acessos-ver-tabela" data-onclick="alternaTabelaAcessos" aria-expanded="false" aria-controls="acessos-tabela">Ver como tabela</button>
          <button class="btn-sm" data-onclick="exportSerieCSV">⬇ CSV</button>
        </div>
      </div>
      <div class="legenda" id="acessos-legenda"></div>
      <div class="grafico" id="grafico-acessos" tabindex="0" role="group" aria-roledescription="gráfico" aria-label="Acessos por dia">
        <div class="dica" id="dica-acessos" hidden></div>
      </div>
      <p class="sr-only" id="acessos-anuncio" aria-live="polite"></p>
      <div id="acessos-tabela" class="tabela-rolavel" hidden></div>
      <p class="metrics-nota" id="acessos-nota"></p>
    </div>

    <div class="bloco" id="bloco-baixadas">
      <div class="bloco-cabeca">
        <div>
          <h2>Fotos baixadas na galeria</h2>
          <p class="bloco-desc" id="baixadas-desc">Carregando…</p>
        </div>
      </div>
      <div class="legenda" id="baixadas-legenda"></div>
      <div class="grafico" id="grafico-baixadas" role="img" aria-label="Fotos baixadas por dia"></div>
      <p class="metrics-nota">Conta cada foto baixada por visitante na galeria do site: "para redes" (o arquivo da pasta do Instagram) ou "tamanho máximo" (o original). Os downloads do Drive o Google não conta para o site.</p>
    </div>

    <div class="grade-blocos">
      <div class="bloco">
        <h2>Dia da semana</h2>
        <p class="bloco-desc" id="semana-desc">Média de visitas em cada dia da semana, no período.</p>
        <div class="grafico" id="grafico-semana"></div>
        <p class="metrics-nota" id="semana-leitura" aria-live="polite"></p>
      </div>
      <div class="bloco">
        <h2>Como passaram pelo portão</h2>
        <p class="bloco-desc">Cada acesso liberado ao Drive, pelo modo de verificação. Muito "código por e-mail" ou "sem JavaScript" costuma ser bloqueador de anúncio ou rede que atrapalha a verificação automática. Vale para todos os projetos: o portão não guarda qual foi.</p>
        <div id="grafico-portao" class="barras"></div>
      </div>
    </div>

    <div class="bloco">
      <div class="bloco-cabeca">
        <div>
          <h2>Projetos no período</h2>
          <p class="bloco-desc">Toque num projeto para ver só ele nos gráficos; toque de novo para voltar a todos.</p>
        </div>
      </div>
      <p class="metrics-nota" style="margin-bottom:.75rem">Para ordenar esta lista, toque nos cabeçalhos da tabela “Total desde o início”, mais abaixo: a mesma ordem vale para as duas.</p>
      <div id="metrics-ranking" class="ranking"><p class="empty">Carregando…</p></div>
    </div>

    <div class="bloco" id="bloco-desempenho">
      <h2>Desempenho para os visitantes</h2>
      <p class="bloco-desc">O que os aparelhos de quem visita mediram nos últimos 7 dias, sem identificar ninguém. Três em cada quatro visitas foram iguais ou melhores que o número.</p>
      <div id="desempenho" aria-live="polite"><p class="empty">Carregando…</p></div>
    </div>

    <div class="bloco">
      <div class="bloco-cabeca">
        <div>
          <h2>Total desde o início</h2>
          <p class="bloco-desc">Tudo o que já foi contado, inclusive antes de existir a contagem por dia.</p>
        </div>
        <button class="btn-sm" id="metrics-export" data-onclick="exportMetricsCSV" style="display:none">⬇ CSV</button>
      </div>
      <p class="metrics-nota">
        Conta <strong>visitante único por hora</strong>, não recarregamento: abrir a
        mesma página de novo no mesmo navegador não soma. Por isso o número não se
        mexe quando você testa recarregando — é assim de propósito.
      </p>
      <div class="bloco-tabela" tabindex="0" role="region" aria-label="Tabela de métricas"><div id="metrics-body"><p class="empty">Carregando…</p></div></div>
    </div>
    </div>
  </section>

  <!-- CONTAS (v6.11.0): o livro das doações. Regras em src/contas.js. -->
  <section id="tab-contas" class="panel" aria-labelledby="h-contas">
    <div class="secao-cabeca">
      <div>
        <h1 id="h-contas">Contas</h1>
        <p class="secao-sub" id="ct-estado">Carregando…</p>
      </div>
      <div class="secao-acoes">
        <a class="btn-sm" href="/contas" target="_blank" rel="noopener">Ver a página</a>
        <button class="btn-sm" id="ct-publicar" data-onclick="contasPublicar" hidden></button>
        <button class="btn-sm" id="ct-tentar" data-onclick="contasTentar" hidden>Tentar de novo</button>
      </div>
    </div>
    <div class="ct-grade">
    <div class="bloco" id="ct-novo">
      <h2 id="ct-form-t">Novo lançamento</h2>
      <form id="ct-form" class="ct-form" autocomplete="off">
        <input type="hidden" id="ct-id" value="">
        <label class="field ct-larga"><span>Tipo</span><select id="ct-tipo">${Object.entries(TIPOS_CONTAS).map(([k, r]) => `<option value="${k}">${esc(r)}</option>`).join('')}</select></label>
        <label class="field"><span>Valor em reais</span><input type="text" id="ct-valor" inputmode="decimal" enterkeyhint="done" placeholder="66,82" maxlength="16" required></label>
        <label class="field"><span id="ct-data-t">Data</span><input type="date" id="ct-data" required></label>
        <label class="field" data-ct-so="fixo"><span>Repete</span><select id="ct-cada">${Object.entries(REPETE_CONTAS).map(([k, r]) => `<option value="${k}">${esc(r)}</option>`).join('')}</select></label>
        <label class="field" data-ct-so="gasto previsto fixo"><span>Categoria</span><select id="ct-categoria">${Object.entries(CATEGORIAS_CONTAS).map(([k, r]) => `<option value="${k}">${esc(r)}</option>`).join('')}</select></label>
        <label class="field" data-ct-so="gasto previsto fixo"><span>Preço original (opcional)</span><input type="text" id="ct-original" maxlength="40" placeholder="US$ 11,17"></label>
        <label class="field ct-larga" data-ct-so="gasto previsto rendimento fixo"><span>O que foi (aparece na página)</span><input type="text" id="ct-descricao" maxlength="120"></label>
        <label class="field ct-larga" data-ct-so="gasto previsto rendimento fixo"><span>Observação (opcional; aparece na página)</span><input type="text" id="ct-nota" maxlength="300"></label>
        <label class="ct-marca ct-larga" data-ct-so="gasto previsto rendimento fixo"><input type="checkbox" id="ct-estimado"> Valor aproximado</label>
        <label class="ct-marca ct-larga" data-ct-so="gasto"><input type="checkbox" id="ct-devolver"> Eu adiantei: falta devolver para mim (só você vê)</label>
        <p class="ct-igual ct-larga" id="ct-igual" role="status"></p>
        <div class="secao-acoes ct-larga">
          <button type="submit" class="btn-add" id="ct-salvar">Lançar</button>
          <button type="button" class="btn-sm" id="ct-repetir" data-onclick="contasRepetir" hidden>Repetir o último</button>
          <button type="button" class="btn-sm" id="ct-cancelar" data-onclick="contasCancelar" hidden>Cancelar edição</button>
          <button type="button" class="btn-sm btn-danger" id="ct-apagar" data-onclick="contasApagar" hidden>Apagar…</button>
        </div>
        <!-- A resposta fica aqui, e não só no toast: com o teclado do celular
             aberto, o toast nasce atrás dele. -->
        <p class="ct-aviso ct-larga" id="ct-aviso" role="status"></p>
        <p class="bloco-desc ct-larga" data-ct-so="fixo">Serve só para a página calcular até quando o saldo paga o site. Não sai do saldo: lance cada cobrança como gasto quando ela vier. Se a próxima já está lançada como gasto previsto, ponha aqui a data da seguinte.</p>
        <p class="bloco-desc ct-larga" data-ct-so="doacao">De uma doação o site guarda só a data e o valor. A página mostra o total, sem nomes.</p>
      </form>
    </div>
    <div id="ct-resumo" class="metrics-resumo" hidden></div>
    <div class="bloco" id="ct-lancados">
      <div class="bloco-cabeca">
        <div><h2 id="ct-lista-t" tabindex="-1">Lançamentos</h2><p class="bloco-desc" id="ct-lista-desc" role="status"></p></div>
        <div class="bloco-acoes">
          <button class="btn-sm" id="ct-devolvido" data-onclick="contasDevolvido" hidden>Já me devolvi</button>
        </div>
      </div>
      <div class="chips" id="ct-filtro" role="group" aria-label="Mostrar só um tipo" hidden></div>
      <div id="ct-lista"></div>
      <details class="ct-planilha">
        <summary>Planilha (CSV)</summary>
        <p class="bloco-desc">Baixe, edite na planilha e importe de volta: a linha com o mesmo id é atualizada, a sem id entra como nova.</p>
        <label class="ct-marca"><input type="checkbox" id="ct-substituir"> Ao importar, apagar o que não estiver no arquivo</label>
        <div class="secao-acoes">
          <button class="btn-sm" data-onclick="contasExportar">⬇ Baixar CSV</button>
          <button class="btn-sm" data-onclick="contasImportar">Importar CSV</button>
          <input type="file" id="ct-arquivo" accept=".csv,text/csv" hidden aria-label="Arquivo CSV das contas">
        </div>
      </details>
    </div>
    </div>
    <div class="bloco">
      <h2>Textos da página</h2>
      <label class="field"><span>Onde está o saldo</span><input type="text" id="ct-onde" maxlength="300"></label>
      <label class="field"><span>Observações</span><textarea id="ct-obs" rows="4" maxlength="1000"></textarea></label>
      <p class="bloco-desc">Os dois textos aparecem na página pública: não escreva o nome de quem doou.</p>
      <button class="btn-sm" data-onclick="contasTextos">Salvar textos</button>
      <p class="ct-aviso" id="ct-textos-estado" role="status"></p>
    </div>
    <details class="bloco ct-hist"><summary>Registro de mudanças (só você vê)</summary><ol id="ct-historico"></ol></details>
  </section>

  <!-- ENTRE NÓS: tudo que é só do álbum especial (o projeto com texto de
       abertura). A aba some se não houver nenhum. Os cartões são desenhados
       no navegador (renderEntreNos) a partir da lista de projetos. -->
  <section id="tab-entrenos" class="panel" aria-labelledby="h-entrenos">
    <div class="secao-cabeca">
      <div>
        <h1 id="h-entrenos">Entre Nós</h1>
        <p class="secao-sub">O álbum especial: abertura, estilo, recado, Pix, senhas, fotos apagadas, quem saiu da busca, e os links e o QR de cada álbum. Os botões abrem a tela de edição do projeto na aba certa.</p>
      </div>
    </div>
    <div id="en-projetos"></div>
    <div class="grupo">
      <h2 class="grupo-titulo">Links do álbum</h2>
      <p class="secao-sub" style="margin-bottom:1rem">Todas as funções do álbum num lugar só. Os links abrem noutra aba.</p>
      ${atalhosAlbunsHTML(events)}
    </div>
  </section>

  <section id="tab-settings" class="panel" aria-labelledby="h-ajustes">
    <div class="secao-cabeca">
      <div>
        <h1 id="h-ajustes">Ajustes</h1>
        <p class="secao-sub">O que aparece no site, os dados guardados, o acesso ao painel e os links úteis.</p>
      </div>
    </div>
    <!-- No celular, Ajustes tem quatro telas de altura: sem o índice, "Conta" e
         "Sobre" só se achavam rolando. -->
    <nav class="chips indice" aria-label="Grupos de Ajustes">
      <a class="chip" href="#aj-site">Site</a><a class="chip" href="#aj-dados">Dados</a><a class="chip" href="#aj-conta">Conta</a><a class="chip" href="#aj-links">Links</a><a class="chip" href="#aj-sobre">Sobre</a>
    </nav>

    <div class="grupo">
      <h2 class="grupo-titulo" id="aj-site">Site</h2>
      <div class="grade-blocos">
        <div class="bloco">
          <h3>Selo de agenda</h3>
          ${ajuda('dica-agenda', `Uma frase curta no topo da galeria e da página Sobre. Vazio, o selo some.`,
            `Por exemplo: "Agendando para janeiro/2027" ou "Agenda fechada até março".`, { classe: 'bloco-desc' })}
          <div class="cat-add" style="margin-top:1rem">
            <input type="text" id="agenda-texto" value="${esc(agenda)}" placeholder="Aceitando novos projetos" maxlength="${AGENDA_MAX_LEN}" data-keydown="saveAgenda" aria-label="Texto do selo de agenda">
            <button class="btn-sm" data-onclick="saveAgenda">Salvar</button>
          </div>
        </div>
        <div class="bloco">
          <h3>Categorias</h3>
          <p class="bloco-desc">Usadas para filtrar a galeria. Para aplicar uma categoria a vários projetos de uma vez, use "Selecionar vários" em Projetos.</p>
          <div id="cat-list" class="cat-list" style="margin-top:1rem"></div>
          <div class="cat-add">
            <input type="text" id="cat-new" placeholder="Nova categoria" maxlength="40" data-keydown="createCategory" aria-label="Nome da nova categoria">
            <button class="btn-sm" data-onclick="createCategory">Adicionar</button>
          </div>
        </div>
      </div>
    </div>

    <div class="grupo">
      <h2 class="grupo-titulo" id="aj-dados">Dados</h2>
      <div class="grade-blocos">
        <div class="bloco">
          <h3>Backup dos dados</h3>
          ${ajuda('dica-backup', `É dado pessoal de terceiros: guarde o arquivo protegido, de preferência criptografado, e apague as cópias antigas no mesmo prazo do registro. As cópias automáticas não trazem tudo e moram na mesma conta do site: baixe este arquivo depois de mudanças importantes.`,
            `Entram: projetos, categorias, pedidos de remoção (com e-mail e telefone de quem pediu), o registro de consentimento (com o IP e o aparelho de cada aceite), a prestação de contas e quem saiu da busca pelo rosto. Não entram: a agenda, as fotos, os pedidos, pessoas e aparelhos do acesso só para aprovados, a lista de formandos, a lista de e-mails do controle de acesso, os ajustes do indexador, as inscrições de aviso e os contadores.`, { classe: 'bloco-desc' })}
          <p class="backup-ultimo" id="backup-ultimo"></p>
          <button class="btn-sm" style="margin-top:1rem" data-onclick="downloadBackup">⬇ Baixar backup JSON</button>
        </div>
        <div class="bloco">
          <h3>Exportar planilhas</h3>
          <p class="bloco-desc">Planilha CSV (abre no Excel e no Google Sheets) do registro de consentimento. Os pedidos de remoção exportam em Pedidos; as métricas, em Métricas.</p>
          <div class="export-grid" style="margin-top:1rem">
            <button class="btn-sm" data-onclick="exportConsentCSV">⬇ Consentimentos (CSV)</button>
          </div>
        </div>
        <div class="bloco">
          <h3>Dados de uma pessoa</h3>
          <p class="bloco-desc">Quando alguém perguntar o que o site guarda sobre ela (a resposta sai em até ${PEDIDO_PRAZO_DIAS} dias). Escreva o que souber: o painel procura em tudo e prepara a resposta.</p>
          <div class="field" style="margin-top:1rem">
            <label for="ti-nome">Nome</label>
            <input type="text" id="ti-nome" maxlength="120" autocomplete="off" data-keydown="procuraPessoa">
          </div>
          <div class="field">
            <label for="ti-email">E-mail</label>
            <input type="email" id="ti-email" maxlength="200" autocomplete="off" data-keydown="procuraPessoa">
          </div>
          <div class="field">
            <label for="ti-telefone">Telefone, com DDD</label>
            <input type="tel" id="ti-telefone" maxlength="40" autocomplete="off" data-keydown="procuraPessoa">
          </div>
          <button class="btn-sm" id="ti-btn" data-onclick="procuraPessoa">Procurar</button>
          <p class="bloco-desc" id="ti-nota" role="status"></p>
        </div>
        <div class="bloco sensivel">
          <span class="sensivel-aviso">Restaurar pede confirmação digitada</span>
          <h3>Cópias automáticas</h3>
          <p class="bloco-desc">Todo dia, à meia-noite, o site guarda sozinho os projetos, as categorias e a prestação de contas. Cada cópia dura ${COPIA_DIAS} dias. Restaurar traz de volta o que foi excluído; o que foi editado depois da cópia continua como está.</p>
          <div class="field" style="margin-top:1rem">
            <label for="copia-dia">Cópia de</label>
            <select id="copia-dia" disabled></select>
            <p class="bloco-desc" id="copia-nota" role="status">Procurando as cópias…</p>
          </div>
          <div class="export-grid" style="margin-top:.75rem">
            <button class="btn-sm" id="copia-baixa" data-onclick="baixaCopia" disabled>⬇ Baixar</button>
            <button class="btn-danger" id="copia-restaura" data-onclick="restauraCopia" disabled>↩ Restaurar esta cópia</button>
          </div>
        </div>
        <div class="bloco sensivel">
          <span class="sensivel-aviso">Pede confirmação digitada</span>
          <h3>Restaurar backup</h3>
          <p class="bloco-desc">Nenhum dado atual é apagado: os projetos do arquivo são mesclados com os que já existem (o mais recente vence). Pedidos de remoção e aceites do registro de consentimento só entram se ainda não existirem — um aceite já gravado nunca é alterado.</p>
          <div class="field" style="margin-top:1rem">
            <label for="restore-file">Arquivo de backup (.json)</label>
            <input type="file" id="restore-file" accept=".json" class="arquivo">
          </div>
          <button class="btn-danger" data-onclick="restoreBackup">↩ Restaurar backup</button>
        </div>
      </div>
    </div>

    <div class="grupo">
      <h2 class="grupo-titulo" id="aj-conta">Conta</h2>
      <div class="grade-blocos">
        <div class="bloco sensivel">
          <span class="sensivel-aviso">Pede confirmação digitada</span>
          <h3>Trocar a senha do painel</h3>
          <p class="bloco-desc">Mínimo de ${PASSWORD_MIN_LENGTH} caracteres. Use três tipos de caractere (minúscula, maiúscula, número, símbolo) — ou uma frase com 20+ caracteres, que dispensa a mistura.</p>
          <div class="field" style="margin-top:1rem">
            <label for="cur-pass">Senha atual</label>
            <input type="password" id="cur-pass" autocomplete="current-password">
          </div>
          <div class="field">
            <label for="new-pass">Nova senha</label>
            <input type="password" id="new-pass" autocomplete="new-password" minlength="${PASSWORD_MIN_LENGTH}">
          </div>
          <div class="field">
            <label for="new-pass2">Confirmar senha</label>
            <input type="password" id="new-pass2" autocomplete="new-password" minlength="${PASSWORD_MIN_LENGTH}">
          </div>
          <button class="btn-danger" data-onclick="changePassword">Salvar nova senha</button>
        </div>
        <div class="bloco" id="bloco-sessoes">
          <h3>Sair dos outros aparelhos</h3>
          <p class="bloco-desc">Encerra a sessão do painel em todos os aparelhos, menos neste. Em outro lugar, pode levar até 30 s.</p>
          <button class="btn-sm" style="margin-top:1rem" data-onclick="revokeOtherSessions">Sair dos outros aparelhos</button>
        </div>
      </div>
    </div>

    <div class="grupo" id="grupo-links">
      <h2 class="grupo-titulo" id="aj-links">Links</h2>
      <p class="secao-sub" style="margin-bottom:1rem">As páginas do site e as de saúde e teste. Os links abrem noutra aba.</p>
      ${atalhosSiteHTML()}
    </div>

    <!-- A versão e o que ela trouxe, para quem testa saber o que olhar. O
         detalhe de cada mudança está no CHANGELOG.md do repositório. -->
    <div class="grupo">
      <h2 class="grupo-titulo" id="aj-sobre">Sobre</h2>
      <div class="bloco" id="bloco-versao">
        <h3>Versão ${escape(VERSAO)}</h3>
        <p class="bloco-desc">O que mudou nas últimas versões:</p>
        <ul class="novidades">
          <li><strong>6.15</strong>: em Contas, "Virou gasto" lança a fatura que chegou a partir do previsto ou do custo mensal; campos com borda visível.</li>
          <li><strong>6.14</strong>: Contas aceita várias doações seguidas e mostra a soma de cada dia; confirmações e avisos mais claros em todo o painel.</li>
          <li><strong>6.13</strong>: as capas da página do projeto saem do próprio site, e a prestação de contas mostra até quando o site está pago e quanto custa um mês.</li>
          <li><strong>6.12</strong>: a prestação de contas diz até quando o saldo paga o site, com custos que se repetem e importação mais segura.</li>
          <li><strong>6.11</strong>: a prestação de contas das doações, em Contas e na página /contas.</li>
        </ul>
      </div>
    </div>
  </section>
  </main>
  </div>

  <!-- EVENT FORM OVERLAY -->
  <div class="overlay" id="overlay">
    <div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="form-title">
      <div class="sheet-head">
        <h2 id="form-title">Adicionar projeto</h2>
        <button class="icon-btn" data-onclick="closeForm" aria-label="Fechar">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="rosto-ind" id="rosto-topo" role="status" hidden></div>
      <div class="form-acoes" id="form-acoes" hidden role="group" aria-label="Atalhos do projeto">
        <a class="btn-sm" id="fa-abrir" href="#" target="_blank" rel="noopener">${ICONES.abrir}<span>Abrir a página</span></a>
        <a class="btn-sm" id="fa-galeria" href="#" target="_blank" rel="noopener">${ICONES.galeria}<span>Ver galeria</span></a>
        <button type="button" class="btn-sm" id="fa-qr" data-onclick="formQr">${ICONES.qr}<span>QR code…</span></button>
        <button type="button" class="btn-sm" id="fa-pastas" data-onclick="formPastas" hidden>${ICONES.pasta}<span>Pastas e links…</span></button>
        <a class="btn-sm" id="fa-pedidos" href="#" target="_blank" rel="noopener" hidden>${ICONES.pedidos}<span>Pedidos de acesso</span></a>
        <a class="btn-sm" id="fa-relatorio" href="#" target="_blank" rel="noopener">${ICONES.metricas}<span>Relatório</span></a>
      </div>
      <div class="bf-abas" role="tablist" aria-label="Seções do projeto" id="bf-abas">
        <button type="button" class="ftab" role="tab" id="ftab-basico" aria-controls="bf-basico" aria-selected="true" tabindex="0" data-onclick="irParaBloco" data-alvo="bf-basico">Básico</button>
        <button type="button" class="ftab" role="tab" id="ftab-fotos" aria-controls="bf-fotos" aria-selected="false" tabindex="-1" data-onclick="irParaBloco" data-alvo="bf-fotos">Fotos</button>
        <button type="button" class="ftab" role="tab" id="ftab-galeria" aria-controls="bf-galeria" aria-selected="false" tabindex="-1" data-onclick="irParaBloco" data-alvo="bf-galeria">Galeria</button>
        <button type="button" class="ftab" role="tab" id="ftab-video" aria-controls="bf-video" aria-selected="false" tabindex="-1" data-onclick="irParaBloco" data-alvo="bf-video">Vídeo</button>
        <button type="button" class="ftab" role="tab" id="ftab-acesso" aria-controls="bf-acesso" aria-selected="false" tabindex="-1" data-onclick="irParaBloco" data-alvo="bf-acesso">Acesso</button>
        <button type="button" class="ftab" role="tab" id="ftab-pagina" aria-controls="bf-pagina" aria-selected="false" tabindex="-1" data-onclick="irParaBloco" data-alvo="bf-pagina">Página</button>
        <button type="button" class="ftab" role="tab" id="ftab-pagos" aria-controls="bf-pagos" aria-selected="false" tabindex="-1" data-onclick="irParaBloco" data-alvo="bf-pagos">Recursos com custo</button>
        <button type="button" class="ftab" role="tab" id="ftab-album" aria-controls="bf-album" aria-selected="false" tabindex="-1" data-onclick="irParaBloco" data-alvo="bf-album">Entre Nós</button>
      </div>
      <div class="sheet-body">
        <div class="bloco-form" role="tabpanel" id="bf-basico" aria-labelledby="ftab-basico">
          <p class="bf-resumo" data-resumo="bf-basico"></p>
          <p class="bf-dica">O endereço, o nome, quando foi e em que pé está a entrega.</p>
          <div class="field">
            <label for="f-slug">URL do projeto <span class="req-star">*</span> <span class="dica-rotulo">(só letras minúsculas, números e -)</span></label>
            <div class="slug-prefix">
              <span>fotos.lucafchala.com/</span>
              <input type="text" id="f-slug" placeholder="meu-evento-2025" pattern="[a-z0-9][a-z0-9\\-]*[a-z0-9]|[a-z0-9]" maxlength="60">
            </div>
          </div>
          <div class="field">
            <label for="f-title">Título <span class="req-star">*</span></label>
            <input type="text" id="f-title" maxlength="200" placeholder="Ex: Formatura Turma 2025">
          </div>
          <div class="field-row">
            <div class="field">
              <label for="f-date">Data</label>
              <input type="date" id="f-date">
            </div>
            <div class="field">
              <label for="f-category">Categoria <span class="dica-rotulo">(opcional)</span></label>
              <select id="f-category">${catOptionsSSR}</select>
            </div>
          </div>
          <div class="field">
            <label for="f-long">Descrição completa <span class="dica-rotulo">(aparece na página do projeto)</span></label>
            <textarea id="f-long" maxlength="5000" placeholder="Detalhes sobre o evento, contexto, etc."></textarea>
          </div>
          <div class="bf-sec" id="bf-producao">
            <h3 class="bf-sec-tit">Prazo e status <span class="bf-resumo-inline" data-resumo="bf-producao"></span></h3>
            <p class="bf-dica">Em que pé está a entrega — só você vê.</p>
            <div class="field">
              <label for="f-status">Status de produção</label>
              <select id="f-status">
                <option value="em-edicao">Em edição</option>
                <option value="em-revisao">Em revisão</option>
                <option value="entregue" selected>Entregue</option>
                <option value="arquivado">Arquivado</option>
              </select>
            </div>
            <div class="field">
              <label for="f-promised">Data prometida de entrega <span class="dica-rotulo">(opcional)</span></label>
              <div class="field-hint" style="margin-bottom:.625rem">Se passar da data e o projeto ainda não estiver "Entregue", ele aparece destacado em vermelho na lista.</div>
              <input type="date" id="f-promised">
            </div>
            <div class="field">
              <label for="f-notes">Notas privadas <span class="dica-rotulo">(só você vê)</span></label>
              <textarea id="f-notes" maxlength="5000" placeholder="Cliente, valor cobrado, observações, links de contrato…" rows="3"></textarea>
            </div>
          </div>
        </div>
        <div class="bloco-form" role="tabpanel" id="bf-fotos" aria-labelledby="ftab-fotos" hidden>
          <p class="bf-resumo" data-resumo="bf-fotos"></p>
          <p class="bf-dica">De onde as fotos saem: a pasta do Drive (obrigatória) e as capas que aparecem na galeria.</p>
          <div class="field">
            <label for="f-drive">Link da pasta do Google Drive <span class="req-star">*</span></label>
            <input type="url" id="f-drive" placeholder="https://drive.google.com/drive/folders/...">
          </div>
          <div class="field">
            <!-- Parágrafo, e não rótulo de campo: titula uma LISTA de campos.
                 A lista se apresenta como grupo com este título. -->
            <p class="rotulo-campo" id="rot-capas">Fotos de capa <span class="dica-rotulo">(até 6)</span></p>
            ${ajuda('dica-capas', `A primeira foto aparece como miniatura na galeria.`,
              `Escolha as fotos na pasta do projeto, ou cole links do Drive ou URLs diretas de imagem.`, { estilo: 'margin-bottom:.625rem' })}
            <div class="photo-list" id="photo-list" role="group" aria-labelledby="rot-capas"></div>
            <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.25rem">
              <button type="button" class="btn-add-photo" id="btn-add-photo" data-onclick="addPhotoInput">
                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                Adicionar foto
              </button>
              <button type="button" class="btn-sm" id="btn-drive-photos" data-onclick="escolheDoDrive">Escolher do Drive</button>
              <button type="button" class="btn-sm" id="btn-paste-photos" data-onclick="openPastePhotos">📋 Colar vários links</button>
            </div>
            <div id="paste-photos-box" style="display:none;margin-top:.625rem">
              <textarea id="paste-photos-input" placeholder="Um link por linha" aria-label="Links das fotos, um por linha" rows="4" style="width:100%"></textarea>
              <div style="display:flex;gap:.5rem;margin-top:.5rem">
                <button type="button" class="btn-sm" data-onclick="commitPastePhotos">Adicionar</button>
                <button type="button" class="btn-sm" data-onclick="closePastePhotos">Cancelar</button>
              </div>
            </div>
            <label for="f-photo-alts" style="display:block;margin-top:.875rem;font-size:.8125rem;font-weight:600">Descrição das fotos (para leitor de tela)</label>
            <textarea id="f-photo-alts" rows="4" maxlength="900" placeholder="Uma descrição por linha, na ordem das fotos. Linha vazia = usa o título do projeto." aria-describedby="dica-photo-alts" style="width:100%"></textarea>
            <div class="field-hint" id="dica-photo-alts">Descreva o que se vê, em uma frase curta (até 140 caracteres), sem “foto de”.</div>
          </div>
          <details class="avancado">
            <summary>Avançado</summary>
            <div class="field">
              <label for="f-drive-ig">Link do Drive para o Instagram <span class="dica-rotulo">(opcional)</span></label>
              <div class="field-hint" style="margin-bottom:.625rem">Pasta com as fotos já redimensionadas e prontas para o Instagram.</div>
              <input type="url" id="f-drive-ig" placeholder="https://drive.google.com/drive/folders/...">
            </div>
          </details>
        </div>
        <div class="bloco-form" role="tabpanel" id="bf-galeria" aria-labelledby="ftab-galeria" hidden>
          <p class="bf-dica">Como a galeria do projeto se comporta: capítulos, ordem, atualização e destaque.</p>
          <div class="field">
            <div class="toggle-row">
              <label class="toggle-label" for="f-galeria-capitulos">Galeria por capítulos (uma página por evento/subpasta)</label>
              <label class="toggle">
                <input type="checkbox" id="f-galeria-capitulos" aria-describedby="dica-galeria-capitulos-curta dica-galeria-capitulos-mais">
                <span class="toggle-track"></span>
              </label>
            </div>
            ${ajuda('dica-galeria-capitulos', `Desligado, a galeria é uma página só, com uma seção por subpasta.`,
              `Ligado, <code>/galeria/&lt;projeto&gt;</code> vira um índice com um cartão por <strong>subpasta de primeiro nível</strong> (nome sem o número de ordem, anos do mais novo ao mais antigo) e cada uma abre numa página própria. Boa para pasta com muitos eventos, que no modo comum passa do limite e fica com a lista parcial. Os links antigos de download levam à foto dentro do capítulo dela.`, { estilo: 'margin-top:.5rem' })}
          </div>
          <div class="field">
            <div class="toggle-row">
              <label class="toggle-label" for="f-galeria-auto">Atualização automática da lista de fotos</label>
              <label class="toggle">
                <input type="checkbox" id="f-galeria-auto" aria-describedby="dica-galeria-auto-curta dica-galeria-auto-mais">
                <span class="toggle-track"></span>
              </label>
            </div>
            ${ajuda('dica-galeria-auto', `Ligada, a galeria relê a pasta do Drive quando passa o <strong>período</strong> abaixo (só quando alguém abre a página). <strong>Desligada, a lista fica congelada</strong>: o que foi enviado ou apagado no Drive só aparece quando você toca em <em>Atualizar agora</em>.`,
              `Como a pasta do Drive é colaborativa (qualquer pessoa com o link envia e apaga), congelar a lista é uma forma de moderar. A última lista fica guardada no site e não se perde com o tempo.`, { estilo: 'margin-top:.5rem' })}
            <label for="f-galeria-periodo" style="margin-top:.75rem">Período</label>
            <select id="f-galeria-periodo" aria-describedby="dica-galeria-auto-curta dica-galeria-auto-mais">
              <option value="600">A cada 10 minutos</option>
              <option value="3600">A cada 1 hora</option>
              <option value="21600">A cada 6 horas</option>
              <option value="86400">A cada 24 horas</option>
            </select>
            <div class="field-hint" style="margin-top:.5rem"><a id="f-galeria-agora" href="#" target="_blank" rel="noopener">Atualizar agora</a> abre a galeria já relendo a pasta (só você, logado, consegue).</div>
            <div class="field-hint" style="margin-top:.5rem"><button type="button" class="btn-sm" id="f-apagadas-btn" data-onclick="carregaApagadas">Fotos apagadas recentemente</button></div>
            <div class="field-hint" id="f-apagadas" role="status" aria-live="polite" style="margin-top:.5rem" hidden></div>
          </div>
          <div class="field">
            <div class="toggle-row">
              <label class="toggle-label" for="f-destaque-maximo">Destaque máximo no site</label>
              <label class="toggle">
                <input type="checkbox" id="f-destaque-maximo" aria-describedby="dica-destaque-maximo-curta dica-destaque-maximo-mais">
                <span class="toggle-track"></span>
              </label>
            </div>
            ${ajuda('dica-destaque-maximo', `Faixa no topo e cartão grande na home aqui; faixa nos outros sites (<code>/destaque.js</code>).`,
              `Só aparece com o álbum <strong>lançado</strong> (visível e fora do "Em breve") e <strong>público</strong>; se houver mais de um marcado, vale o fixado. Detalhes em <code>docs/ALBUM.md</code>.`, { estilo: 'margin-top:.5rem' })}
          </div>
          <details class="avancado">
            <summary>Avançado</summary>
            <div class="field">
              <label for="f-ordem">Ordem das pastas do Drive <span class="dica-rotulo">(opcional)</span></label>
              ${ajuda('dica-ordem', `Um nome de subpasta por linha, na ordem em que devem aparecer.`,
                `Vale para as seções da galeria (ou para os capítulos, com "Galeria por capítulos" ligado). As pastas citadas vêm primeiro e as que ficarem de fora seguem na ordem de sempre. Não precisa acertar maiúscula nem acento; nome que não existe é ignorado.`, { estilo: 'margin-bottom:.625rem' })}
              <textarea id="f-ordem" rows="4" maxlength="7200" placeholder="Minhas fotos&#10;Imprensa" aria-describedby="dica-ordem-curta dica-ordem-mais" style="width:100%"></textarea>
            </div>
            <div class="field">
              <label for="f-creditos">Créditos por pasta <span class="dica-rotulo">(opcional)</span></label>
              ${ajuda('dica-creditos', `Para álbum com fotos de mais de uma pessoa: uma linha por autor, <code>pasta = Nome</code>.`,
                `Uma subpasta com esse nome deixa de ser seção: as fotos dela entram na seção de cima, com o crédito. Para avisar o autor por e-mail dos pedidos de remoção e de ocultar/devolver fotos dele, acrescente o e-mail: <code>mag = Mag &lt;mag@example.com&gt;</code>. O e-mail nunca aparece no site. Até 20 linhas, nome até 80 caracteres. Vazio = <code>chala = Luca F. Chala</code>. A foto fora dessas pastas é do Luca, a não ser que uma linha <code>* = Nome</code> diga outro autor padrão (por exemplo <code>* = Turma 2026</code>; também aceita e-mail).`, { estilo: 'margin-bottom:.625rem' })}
              <textarea id="f-creditos" rows="4" maxlength="2400" placeholder="chala = Luca F. Chala&#10;mag = Mag&#10;turma 2026 = Turma 2026" aria-describedby="dica-creditos-curta dica-creditos-mais" style="width:100%"></textarea>
            </div>
            <div class="field">
              <label for="f-ajuste">Ajuste de horário por pasta <span class="dica-rotulo">(opcional)</span></label>
              ${ajuda('dica-ajuste', `Para câmera com o relógio errado: uma linha por pasta de autor (as de "Créditos por pasta"), <code>pasta = +HH:MM</code> ou <code>-HH:MM</code>.`,
                `Só muda a ordem das fotos na galeria; nenhum arquivo nem nome é alterado. Vazio = sem ajuste.`, { estilo: 'margin-bottom:.625rem' })}
              <textarea id="f-ajuste" rows="3" maxlength="2400" placeholder="Câmera do João = +00:12&#10;Pasta X = -1:05" aria-describedby="dica-ajuste-curta dica-ajuste-mais" style="width:100%"></textarea>
            </div>
            <div class="field">
              <div class="toggle-row">
                <label class="toggle-label" for="f-nomes-amigaveis">Nomes amigáveis nos downloads</label>
                <label class="toggle">
                  <input type="checkbox" id="f-nomes-amigaveis" aria-describedby="dica-nomes-amigaveis-curta dica-nomes-amigaveis-mais">
                  <span class="toggle-track"></span>
                </label>
              </div>
              ${ajuda('dica-nomes-amigaveis', `Desligado, o arquivo baixado mantém o nome exato do Drive.`,
                `Ligado, só o NOME muda, para dizer de onde a foto vem: <em>Título - Capítulo - Seção - Autor - 2026-03-14 10h22m33.jpg</em> (sem data da câmera, entra o número da foto na seção). Os bytes e os dados da foto não mudam.`, { estilo: 'margin-top:.5rem' })}
            </div>
          </details>
        </div>
        <div class="bloco-form" role="tabpanel" id="bf-video" aria-labelledby="ftab-video" hidden>
          <p class="bf-resumo" data-resumo="bf-video"></p>
          <p class="bf-dica">Opcional: vídeo no topo da página, mais vídeos abaixo da descrição e a pasta só de vídeos.</p>
          <div class="field">
            <label for="f-youtube">Vídeo do YouTube na página <span class="dica-rotulo">(opcional)</span></label>
            ${ajuda('dica-youtube', `Toca no topo da página do projeto, no lugar das fotos de capa.`,
              `Suba no YouTube como <strong>Não listado</strong> e cole o link aqui. O player só carrega quando o visitante clica em play.`, { estilo: 'margin-bottom:.625rem' })}
            <input type="url" id="f-youtube" placeholder="https://youtu.be/...">
          </div>
          <div class="field">
            <label for="f-youtube-mais">Mais vídeos do YouTube <span class="dica-rotulo">(opcional, até 5)</span></label>
            ${ajuda('dica-youtube-mais', `Um link por linha, de vídeo ou de <strong>playlist</strong> (<code>youtube.com/playlist?list=…</code>).`,
              `Aparecem abaixo da descrição, cada um com play. Link de <strong>Shorts</strong> já sai vertical; para outro vídeo vertical, escreva <code>vertical</code> no fim da linha.`, { estilo: 'margin-bottom:.625rem' })}
            <textarea id="f-youtube-mais" rows="3" placeholder="https://youtu.be/...&#10;https://youtube.com/playlist?list=..."></textarea>
          </div>
          <div class="field">
            <label for="f-drive-videos">Link do Drive só com os vídeos <span class="dica-rotulo">(opcional)</span></label>
            ${ajuda('dica-drive-videos', `Pasta só com os vídeos do evento, para quem já baixou as fotos.`,
              `Deixe os vídeos também dentro da pasta principal — quem entra por ela deve ver tudo. Preenchido, o projeto ganha o selo "Vídeos" na galeria.`, { estilo: 'margin-bottom:.625rem' })}
            <input type="url" id="f-drive-videos" placeholder="https://drive.google.com/drive/folders/...">
          </div>
        </div>
        <div class="bloco-form" role="tabpanel" id="bf-acesso" aria-labelledby="ftab-acesso" hidden>
          <p class="bf-resumo" data-resumo="bf-acesso"></p>
          <section class="bf-sec" id="acesso-quem" aria-labelledby="acesso-quem-t">
            <h3 class="bf-sec-tit" id="acesso-quem-t">Quem pode abrir</h3>
            <div class="field">
              <label for="f-access">Tipo de acesso</label>
              <select id="f-access">
                <option value="public" selected>Público</option>
                <option value="private">Privado</option>
                <option value="family">Familiar</option>
                <option value="aprovacao">Só aprovados</option>
              </select>
              ${ajuda('dica-acesso-tipo', `Define o que o portão pede antes de liberar o Drive. É um registro de consentimento, não uma senha: quem tiver o link do Drive abre.`,
                `<strong>Público</strong>: só o aceite dos Termos. <strong>Privado/Familiar</strong>: também uma caixa em que o visitante reconhece o uso combinado (pessoal; particular e doméstico) e, quando a verificação de segurança não carrega, o nome. <strong>Só aprovados</strong>: um evento dentro de um álbum que só abre para quem pediu acesso com a confirmação do rosto pela câmera e foi aprovado por você ou pela editora.`, { estilo: 'margin-top:.5rem' })}
            </div>
            <div id="aprov-campos" class="bf-grupo" hidden>
              <div class="field">
                <label for="f-album-pai">Álbum onde aparece</label>
                <select id="f-album-pai">
                  ${Object.values(DOMINIOS_DE_ALBUM).map(a => `<option value="${escape(a.slug)}">${escape(a.titulo || a.slug)}</option>`).join('')}
                </select>
                ${ajuda('dica-album-pai', `<strong>A pasta do Drive deste projeto tem de ficar FORA da pasta do álbum</strong>: a do álbum é aberta por link, e uma subpasta lá dentro seria vista sem aprovação.`,
                  `O evento ganha o endereço do álbum (por exemplo, <code>entrenos2026.com/<span id="aprov-slug">formatura</span></code>) e um cartão com cadeado na linha do tempo, sem foto. O link do Drive deste projeto não aparece em página nenhuma.`, { estilo: 'margin-top:.5rem' })}
              </div>
              <div class="field">
                <label for="f-aparelhos">Aparelhos por pessoa</label>
                <input type="number" id="f-aparelhos" min="1" max="${ACESSO_APARELHOS_MAX}" step="1" value="2" inputmode="numeric">
                ${ajuda('dica-aparelhos', `Quantos aparelhos cada nome pode ter aprovados ao mesmo tempo.`,
                  `Um pedido a mais com o mesmo nome fica bloqueado até alguém liberar um aparelho.`, { estilo: 'margin-top:.5rem' })}
              </div>
              <div class="field">
                <div class="toggle-row">
                  <label class="toggle-label" for="f-cartao-album">Mostrar o cartão no álbum</label>
                  <label class="toggle">
                    <input type="checkbox" id="f-cartao-album" checked>
                    <span class="toggle-track"></span>
                  </label>
                </div>
              </div>
              ${ajuda('dica-aprovados', `Quem pede acesso digita o nome e faz a confirmação do rosto pela câmera (três fotos, com desafios sorteados); você ou a editora aprovam vendo as fotos, que são apagadas na hora da decisão. Com a busca pelo rosto ligada, o rosto é procurado nas fotos da festa no próprio envio: quem aparece nelas entra na hora, com o nome que digitou, e só os outros esperam por você (o botão "Procurar nas fotos da festa" repete a busca). <strong>não</strong> impede que quem já entrou mostre o celular ou repasse fotos baixadas. <a id="aprov-pedidos" href="#" hidden>Abrir os pedidos de acesso</a>`,
                `A lista de formandos (colada na página dos pedidos) só marca "na lista" ou "fora da lista".`)}
            </div>
          </section>
          <section class="bf-sec" id="acesso-controle" aria-labelledby="acesso-controle-t">
            <h3 class="bf-sec-tit" id="acesso-controle-t">Controle de acesso</h3>
            ${ajuda('ctl-intro', `Ligue um ou mais métodos. Com vários ligados, a pessoa entra por <strong>qualquer um</strong>.`,
              `Nenhum ligado: o projeto abre como sempre (pelo tipo de acesso acima). Vale para a página, a galeria, as fotos, os downloads e as buscas; você, logado, sempre entra.`)}
            <div class="field-hint" id="ctl-nota-aprov" hidden>O tipo "Só aprovados" já tem o pedido de acesso próprio (o do Entre Nós): o controle de acesso não vale nele.</div>
            <div id="ctl-campos" style="margin-top:1rem">
              <div class="field">
                <label for="f-ctl-senha">Senha simples <span class="dica-rotulo">(opcional)</span></label>
                <input type="password" id="f-ctl-senha" autocomplete="new-password" maxlength="100" placeholder="nenhuma" aria-describedby="dica-ctl-senha">
                <div class="toggle-row" id="f-ctl-senha-tirar" hidden style="margin-top:.5rem">
                  <label class="toggle-label" for="f-ctl-senha-remover">Tirar a senha (quem entrou por ela sai na hora)</label>
                  <label class="toggle">
                    <input type="checkbox" id="f-ctl-senha-remover">
                    <span class="toggle-track"></span>
                  </label>
                </div>
                <div class="field-hint" id="dica-ctl-senha" style="margin-top:.5rem">De 6 a 100 caracteres. Fica guardada só como hash (nunca em texto). Trocar a senha derruba quem entrou pela antiga.</div>
              </div>
              <div class="field">
                <div class="toggle-row">
                  <label class="toggle-label" for="f-ctl-email">Código por e-mail</label>
                  <label class="toggle">
                    <input type="checkbox" id="f-ctl-email" aria-describedby="dica-ctl-email-curta dica-ctl-email-mais">
                    <span class="toggle-track"></span>
                  </label>
                </div>
                ${ajuda('dica-ctl-email', `A pessoa digita o e-mail; se ele estiver na lista abaixo, recebe um código de 6 números (vale 10 minutos, 5 tentativas).`,
                  `O site não diz a ninguém se um e-mail está na lista, e não guarda o e-mail digitado. Divide o limite diário de e-mails do site.`, { estilo: 'margin-top:.5rem' })}
                <div id="ctl-lista-box" hidden style="margin-top:.6rem">
                  <label for="f-ctl-emails">E-mails e domínios autorizados</label>
                  <textarea id="f-ctl-emails" rows="6" spellcheck="false" autocapitalize="none" placeholder="ana@escola.com.br&#10;@minhaempresa.com.br" aria-describedby="dica-ctl-lista-curta dica-ctl-lista-mais"></textarea>
                  ${ajuda('dica-ctl-lista', `Um por linha (ou separados por vírgula). Tirar alguém da lista derruba a entrada dele. <span id="ctl-lista-estado"></span>`,
                    `<code>@empresa.com.br</code> libera o domínio inteiro; Gmail, Hotmail e afins não valem como domínio.`, { estilo: 'margin-top:.5rem' })}
                </div>
              </div>
              <div class="field">
                <div class="toggle-row">
                  <label class="toggle-label" for="f-ctl-aprov">Aprovação</label>
                  <label class="toggle">
                    <input type="checkbox" id="f-ctl-aprov" aria-describedby="dica-ctl-aprov">
                    <span class="toggle-track"></span>
                  </label>
                </div>
                <div class="field-hint" id="dica-ctl-aprov" style="margin-top:.5rem">O mesmo pedido do Entre Nós: nome, confirmação do rosto pela câmera e a sua aprovação. <a id="ctl-pedidos" href="#" hidden>Abrir os pedidos de acesso</a></div>
              </div>
              <div class="field">
                <label for="f-ctl-dias">Quantos dias vale a entrada</label>
                <input type="number" id="f-ctl-dias" min="1" max="365" step="1" value="30" inputmode="numeric" aria-describedby="dica-ctl-dias">
                <div class="field-hint" id="dica-ctl-dias" style="margin-top:.5rem">Depois disso a pessoa entra de novo. Padrão: 30 dias.</div>
              </div>
              <div class="field" id="ctl-encerrar-box" hidden>
                <button type="button" class="btn-sm" data-onclick="encerraEntradas"><span>Encerrar as entradas por senha e e-mail</span></button>
                <div class="field-hint" style="margin-top:.5rem">Todo mundo que entrou por senha ou código precisa entrar de novo. Quem entrou por aprovação se gerencia na página dos pedidos.</div>
              </div>
            </div>
          </section>
          <section class="bf-sec" id="acesso-aparece" aria-labelledby="acesso-aparece-t">
            <h3 class="bf-sec-tit" id="acesso-aparece-t">Aparece na galeria</h3>
            <div class="field">
              <div class="toggle-row">
                <label class="toggle-label" for="f-visible">Visível na galeria</label>
                <label class="toggle">
                  <input type="checkbox" id="f-visible" checked>
                  <span class="toggle-track"></span>
                </label>
              </div>
              <div class="field-hint" id="dica-visivel" style="margin-top:.5rem">Desligado, o projeto fica <strong>oculto</strong> (não listado): some da página inicial, mas quem tem o link ainda abre.</div>
            </div>
            <div class="field">
              <div class="toggle-row">
                <label class="toggle-label" for="f-comingsoon">Em breve <span style="color:var(--text3);font-size:.7rem;font-weight:400">(oculta as fotos)</span></label>
                <label class="toggle">
                  <input type="checkbox" id="f-comingsoon">
                  <span class="toggle-track"></span>
                </label>
              </div>
              <div class="field-hint" style="margin-top:.5rem">Quando ativo: o card na galeria e a página do projeto ficam visíveis, mas as fotos de capa são escondidas e o botão do Drive vira "As fotos virão em breve".</div>
            </div>
          </section>
          <section class="bf-sec" id="acesso-lancamento" aria-labelledby="acesso-lancamento-t">
            <h3 class="bf-sec-tit" id="acesso-lancamento-t">Lançamento</h3>
            <div class="field">
              <label for="f-lancar-em">Lançamento marcado <span class="dica-rotulo">(opcional)</span></label>
              <input type="datetime-local" id="f-lancar-em" aria-describedby="dica-lancar-curta dica-lancar-mais">
              ${ajuda('dica-lancar', `No dia e hora marcados (no horário deste aparelho), o projeto sai do <strong>Em breve</strong>, fica <strong>visível</strong> e <strong>destacado</strong>, sozinho, em todo o site ao mesmo tempo.`,
                `Vazio: você lança à mão, pelo menu ⋯ → <strong>Lançar agora…</strong>. A busca pelo rosto e o destaque máximo seguem como estiverem marcados acima.`, { estilo: 'margin-top:.5rem' })}
            </div>
            <div class="field">
              <div class="toggle-row">
                <label class="toggle-label" for="f-lancar-contagem">Mostrar contagem regressiva</label>
                <label class="toggle">
                  <input type="checkbox" id="f-lancar-contagem" aria-describedby="dica-lancar-contagem-curta dica-lancar-contagem-mais">
                  <span class="toggle-track"></span>
                </label>
              </div>
              ${ajuda('dica-lancar-contagem', `<strong>Revela a data</strong> a quem abrir o endereço. Desligado, a página não diz quando.`,
                `Na página "em breve" do domínio do álbum (entrenos2026.com): "Chega em 20 de novembro, às 20h", com dias, horas, minutos e segundos.`, { estilo: 'margin-top:.5rem' })}
            </div>
          </section>
          <section class="bf-sec" id="acesso-validade" aria-labelledby="acesso-validade-t">
            <h3 class="bf-sec-tit" id="acesso-validade-t">Validade da galeria</h3>
            <div class="field">
              <label for="f-disp-ate">Disponível até <span class="dica-rotulo">(opcional, horário de São Paulo)</span></label>
              <input type="datetime-local" id="f-disp-ate" aria-describedby="dica-disp-ate-curta dica-disp-ate-mais">
              ${ajuda('dica-disp-ate', `<strong>Nada é apagado</strong>: as fotos, os downloads e as buscas só deixam de abrir para o público; você segue vendo tudo.`,
                `Nos últimos 14 dias a galeria mostra um aviso discreto ("Disponível até 25/12"). Passada a data, a página e a galeria dizem que ela ficou disponível até aquele dia e que é para falar com você. Mudar ou limpar a data reabre na hora.`, { estilo: 'margin-top:.5rem' })}
            </div>
          </section>
        </div>
        <div class="bloco-form" role="tabpanel" id="bf-pagina" aria-labelledby="ftab-pagina" hidden>
          <p class="bf-resumo" data-resumo="bf-pagina"></p>
          <p class="bf-dica">Créditos, link extra e o aviso de fotos novas.</p>
          <div class="field">
            <label for="f-credits">Em colaboração com <span class="dica-rotulo">(opcional — instituição, fotógrafo colaborador ou projeto)</span></label>
            <input type="text" id="f-credits" placeholder="Ex: Colégio Santa Cruz">
          </div>
          <div class="field" id="faixa-linha">
            <label for="faixa-limpar">Faixa da página</label>
            <p class="field-hint" style="margin:0 0 .5rem"><span id="faixa-n">0 fotos</span> — <a id="faixa-link" href="#">escolher na galeria</a> (toque na estrela "Na faixa" ao abrir uma foto).</p>
            <button type="button" class="btn-sm" id="faixa-limpar" data-onclick="limparFaixa" hidden>Limpar faixa</button>
          </div>
          <div class="field">
            <label for="f-alert-active">Aviso de novidade</label>
            <div class="toggle-row" style="margin-bottom:.75rem">
              <span style="font-size:.85rem;color:var(--text2)">Mostrar banner na página do projeto</span>
              <label class="toggle">
                <input type="checkbox" id="f-alert-active" data-onchange="toggleAlertOpts">
                <span class="toggle-track"></span>
              </label>
            </div>
            <div id="alert-opts" style="display:none">
              <div class="field-hint" style="margin-bottom:.625rem">Exibe "Novas fotos adicionadas há X" (ou "Novos vídeos") com o horário atual. Ao reativar o aviso, o contador reinicia.</div>
              <select id="f-alert-kind" aria-label="O que foi adicionado" style="width:100%;background:var(--bg2);border:1px solid var(--border);color:var(--text);padding:.75rem .875rem;border-radius:8px;font-size:.875rem;-webkit-appearance:none;margin-bottom:.625rem">
                <option value="fotos" selected>Novas fotos adicionadas</option>
                <option value="videos">Novos vídeos adicionados</option>
              </select>
              <select id="f-alert-expires" aria-label="Quando o aviso some" style="width:100%;background:var(--bg2);border:1px solid var(--border);color:var(--text);padding:.75rem .875rem;border-radius:8px;font-size:.875rem;-webkit-appearance:none">
                <option value="0">Não expirar automaticamente</option>
                <option value="1">Sumir em 1 hora</option>
                <option value="6">Sumir em 6 horas</option>
                <option value="24" selected>Sumir em 24 horas</option>
                <option value="48">Sumir em 2 dias</option>
                <option value="168">Sumir em 7 dias</option>
              </select>
            </div>
          </div>
          <details class="avancado">
            <summary>Avançado</summary>
            <div class="field">
              <label for="f-tags-topo">Tags no topo da página <span class="dica-rotulo">(opcional)</span></label>
              ${ajuda('dica-tags-topo', `Uma por linha, na ordem em que aparecem acima do título (até 8).`,
                `<code>data</code> é a data do projeto e <code>vídeos</code> é o "Com vídeos"; qualquer outra linha vira uma tag de texto. Linha omitida some. Vazio = data e vídeos, como sempre.`, { estilo: 'margin-bottom:.625rem' })}
              <textarea id="f-tags-topo" rows="3" maxlength="400" placeholder="Showroom&#10;data&#10;vídeos" aria-describedby="dica-tags-topo-curta dica-tags-topo-mais" style="width:100%"></textarea>
            </div>
            <div class="field">
              <label for="f-purl">Link extra do projeto <span class="dica-rotulo">(opcional)</span></label>
              <input type="url" id="f-purl" placeholder="https://...">
            </div>
          </details>
        </div>
        <div class="bloco-form" role="tabpanel" id="bf-pagos" aria-labelledby="ftab-pagos" hidden>
          <p class="bf-resumo" data-resumo="bf-pagos"></p>
          <p class="field-hint" style="margin:0 0 .9rem">Ligar aqui gera custo na Amazon (AWS) por foto e por busca. Nada é cobrado do cliente.</p>
          <div class="field">
            <div class="toggle-row">
              <label class="toggle-label" for="f-busca-rosto">Busca pelo rosto</label>
              <label class="toggle">
                <input type="checkbox" id="f-busca-rosto" aria-describedby="dica-busca-rosto-curta dica-busca-rosto-mais">
                <span class="toggle-track"></span>
              </label>
            </div>
            ${ajuda('dica-busca-rosto', `O álbum ganha o botão <em>Achar minhas fotos pelo rosto</em>: o visitante tira uma selfie e vê as fotos em que provavelmente aparece, e pode pedir para sair da busca. <strong>Desligar</strong> para o indexador e a busca; o índice de rostos fica guardado (nada é apagado sozinho), e “não quero aparecer” continua valendo.`,
              `Só em <strong>álbum público</strong> e com as chaves da AWS no Worker; o índice de rostos é montado pelo indexador (GitHub Actions). Passo a passo e custos em <code>docs/ROSTO.md</code>.`, { estilo: 'margin-top:.5rem' })}
            <div class="field-hint" id="rosto-progresso" role="status" aria-live="polite" style="margin-top:.5rem" hidden></div>
            <div class="field-hint" style="margin-top:.5rem"><button type="button" class="btn-sm" id="rosto-indexar-btn" data-onclick="indexarAgora">Indexar agora</button> <span id="rosto-indexar-msg" role="status" aria-live="polite"></span></div>
            <div class="field-hint" style="margin-top:.5rem"><button type="button" class="btn-sm" id="f-saidas-btn" data-onclick="carregaSaidas">Quem saiu da busca e erros do indexador</button></div>
            <div class="field-hint" id="f-saidas" role="status" aria-live="polite" style="margin-top:.5rem" hidden></div>
            <div class="field-hint" style="margin-top:.5rem">Custo na AWS: indexar cada foto, uma vez (cerca de US$ 3 num álbum de 3.000 fotos; US$ 0,001 por foto). Cada busca: US$ 0,001 a 0,004, de 1 a 4 chamadas. A selfie em vídeo faz <strong>3 consultas</strong> por busca. Guardar o índice: cerca de US$ 0,10 por mês.</div>
          </div>
          <div class="field">
            ${ajuda('dica-busca-leituras', `<strong>Busca nas fotos</strong>: escolha o que o indexador lê em cada foto. Nada marcado, o campo <em>Procurar nas fotos</em> não aparece no álbum. A <strong>moderação</strong> só roda se <code>moderacao</code> estiver na variável <code>ROSTO_LEITURAS</code> do GitHub (desligada desde 18/11/2026): confira as fotos novas no álbum.`,
              `Só em <strong>álbum público</strong>, e antes do lançamento só você vê. Ligada, a foto marcada continua no álbum e você recebe um e-mail para decidir se oculta. Detalhes em <code>docs/ROSTO.md</code>.`, { estilo: 'margin-bottom:.625rem' })}
            <div class="toggle-row">
              <label class="toggle-label" for="f-busca-leitura-texto">Palavras e números</label>
              <label class="toggle">
                <input type="checkbox" id="f-busca-leitura-texto" aria-describedby="dica-busca-leitura-texto">
                <span class="toggle-track"></span>
              </label>
            </div>
            <div class="field-hint" id="dica-busca-leitura-texto" style="margin-top:.5rem">Acha número de camisa e palavra de faixa (Amazon DetectText). Custo: US$ 0,001 por foto, cerca de US$ 3 uma vez num álbum de 3.000 fotos.</div>
            <div class="toggle-row" style="margin-top:.75rem">
              <label class="toggle-label" for="f-busca-leitura-coisas">Objetos e cenas</label>
              <label class="toggle">
                <input type="checkbox" id="f-busca-leitura-coisas" aria-describedby="dica-busca-leitura-coisas">
                <span class="toggle-track"></span>
              </label>
            </div>
            <div class="field-hint" id="dica-busca-leitura-coisas" style="margin-top:.5rem">Acha coisas e cenas: palco, bolo, bola (Amazon DetectLabels). Custo: US$ 0,001 por foto, cerca de US$ 3 uma vez. É a leitura que roda em produção hoje.</div>
          </div>
        </div>
        <div class="bloco-form" role="tabpanel" id="bf-album" aria-labelledby="ftab-album" hidden>
          <p class="bf-resumo" data-resumo="bf-album"></p>
          ${ajuda('dica-album-intro', `A apresentação, o lançamento e quem entra antes são do álbum por capítulos (o Entre Nós).`,
            `As buscas (pelo rosto e nas fotos) valem também na galeria de página única, como a da festa. Passo a passo no manual de uso (<code>docs/MANUAL.md</code> no repositório).`, { estilo: 'margin:0 0 .9rem' })}
          <div class="field">
            <label for="f-abertura">Texto de abertura do álbum <span class="dica-rotulo">(opcional, galeria por capítulos)</span></label>
            ${ajuda('dica-abertura', `Preenchido, o índice da galeria ganha uma <strong>abertura</strong>.`,
              `Ela tem mosaico com as capas dos eventos, o título grande, este texto, os números do álbum e o botão <em>Mandar suas fotos</em> (só em álbum público). Parágrafos separados por uma linha em branco, sem formatação. Até 2000 caracteres. Vazio = o índice simples.`, { estilo: 'margin-bottom:.625rem' })}
            <textarea id="f-abertura" rows="5" maxlength="2000" aria-describedby="dica-abertura-curta dica-abertura-mais" style="width:100%"></textarea>
          </div>
          <div class="field">
            <label for="f-estilo">Estilo da abertura</label>
            ${ajuda('dica-estilo', `Vale quando há texto de abertura.`,
              `<strong>Mosaico</strong> (padrão): colagem de 5 fotos. <strong>Foto em tela cheia</strong>: as fotos trocam sozinhas atrás do título. <strong>Álbum de recordação</strong>: polaroids com título manuscrito. <strong>Linha do tempo</strong>: título e texto primeiro, e os eventos contam o ano. As fotos da abertura são as <em>Fotos de capa</em> do projeto (sem elas, a capa de cada evento).`, { estilo: 'margin-bottom:.625rem' })}
            <select id="f-estilo" aria-describedby="dica-estilo-curta dica-estilo-mais">
              <option value="mosaico">Mosaico</option>
              <option value="tela-cheia">Foto em tela cheia</option>
              <option value="recordacao">Álbum de recordação</option>
              <option value="linha">Linha do tempo</option>
            </select>
          </div>
          <div class="field">
            <label for="f-recado">Recado final <span class="dica-rotulo">(opcional)</span></label>
            ${ajuda('dica-recado', `Aparece no fim da página do álbum, em destaque (ex.: "Feito com carinho por Luca e Mag, para a Turma 2026.").`,
              `Até 600 caracteres; uma quebra de linha vira quebra de linha.`, { estilo: 'margin-bottom:.625rem' })}
            <textarea id="f-recado" rows="3" maxlength="600" aria-describedby="dica-recado-curta dica-recado-mais" style="width:100%"></textarea>
          </div>
          <div class="field">
            <label for="f-pix-chave">Pix para apoio <span class="dica-rotulo">(opcional, apresentação do álbum)</span></label>
            ${ajuda('dica-pix', `<strong>A chave aparece na página:</strong> use uma <strong>chave aleatória</strong> (recomendado), e-mail, telefone (+55…) ou CNPJ. CPF não é aceito.`,
              `Preenchidos os três, a página do álbum ganha a seção <em>Apoie o projeto</em>, com QR code e "Pix copia e cola", sem valor fixo e sem taxa. O dinheiro vai direto do banco de quem doa para a sua chave, e o site não fica sabendo quem doou. Nome e cidade são os do recebedor, como o banco mostra.`, { estilo: 'margin-bottom:.625rem' })}
            <input type="text" id="f-pix-chave" maxlength="77" autocomplete="off" placeholder="chave aleatória, e-mail, +55… ou CNPJ" aria-describedby="dica-pix-curta dica-pix-mais">
            <input type="text" id="f-pix-nome" maxlength="40" placeholder="Nome do recebedor" aria-label="Nome do recebedor do Pix" style="margin-top:.5rem">
            <input type="text" id="f-pix-cidade" maxlength="30" placeholder="Cidade do recebedor" aria-label="Cidade do recebedor do Pix" style="margin-top:.5rem">
          </div>
          <div class="field">
            <label for="f-previa-senha">Senha da prévia <span class="dica-rotulo">(opcional, o "easter egg")</span></label>
            <input type="password" id="f-previa-senha" autocomplete="new-password" maxlength="100" placeholder="nenhuma" aria-describedby="dica-previa-curta dica-previa-mais">
            <div class="toggle-row" id="f-previa-tirar" hidden style="margin-top:.5rem">
              <label class="toggle-label" for="f-previa-remover">Tirar a senha (fecha as prévias abertas)</label>
              <label class="toggle">
                <input type="checkbox" id="f-previa-remover">
                <span class="toggle-track"></span>
              </label>
            </div>
            ${ajuda('dica-previa', `Para quem você quiser mostrar o álbum antes do lançamento (a Mag, por exemplo).`,
              `Na página "em breve" do domínio do álbum, <strong>5 toques no título</strong> mostram um campo de senha; com a senha certa, a pessoa vê o álbum por 30 dias, só para ver (sem painel). Mínimo de 6 caracteres. A senha não é guardada, só um resumo dela: para trocar, digite outra; trocar ou tirar fecha as prévias já abertas. Poucas tentativas por hora em cada aparelho.`, { estilo: 'margin-top:.5rem' })}
          </div>
          <div class="field">
            <label for="f-editora-senha">Senha da editora do álbum <span class="dica-rotulo">(opcional, para a Mag)</span></label>
            <input type="password" id="f-editora-senha" autocomplete="new-password" maxlength="100" placeholder="nenhuma" aria-describedby="dica-editora-curta dica-editora-mais">
            <div class="toggle-row" id="f-editora-tirar" hidden style="margin-top:.5rem">
              <label class="toggle-label" for="f-editora-remover">Tirar a senha (a editora sai na hora)</label>
              <label class="toggle">
                <input type="checkbox" id="f-editora-remover">
                <span class="toggle-track"></span>
              </label>
            </div>
            ${ajuda('dica-editora', `Para quem ajuda a cuidar do álbum. Ela <strong>não</strong> entra neste painel. Trocar ou tirar a senha tira quem estava dentro.`,
              `A pessoa entra em <strong>entrenos2026.com/entrar</strong> com esta senha e, por 30 dias, vê o álbum como dona (mesmo antes do lançamento), oculta uma foto, escolhe a capa de um evento e usa "Atualizar agora". Mínimo de 8 caracteres, diferente da senha da prévia.`, { estilo: 'margin-top:.5rem' })}
          </div>
        </div>
      </div>
      <div class="sheet-foot">
        <button class="btn-secondary" data-onclick="closeForm">Cancelar</button>
        <button class="btn-primary" id="submit-btn" data-onclick="submitForm">Salvar</button>
      </div>
    </div>
  </div>

  <!-- Região viva: o leitor de tela anuncia o aviso ("Projeto atualizado!", os
       erros) sem tirar o foco de onde a pessoa está. -->
  <div class="toast" id="toast" role="status" aria-live="polite" aria-atomic="true"></div>

  <script nonce="${nonce}">
    // Só os DADOS do pedido ficam inline (let compartilhado no escopo global
    // com o script externo, PAINEL_JS, que carrega com defer e é imutável:
    // a 2ª abertura do painel sai do cache em vez de reparsear ~200 KB).
    let events = ${eventsJSON};
    let categories = ${categoriesJSON};
    // O último backup baixado (ISO), ou null: Ajustes → Dados escreve o "há N
    // dias" daqui (mostraUltimoBackup), e downloadBackup() o atualiza no lugar.
    let backupUltimo = ${backupUltimoJSON};
    // O card de evento: a MESMA fonte do servidor — o código da função
    // cardProjetoPainel() de dashboard.js, inteiro (toString), entre
    // parênteses; assim o nome que o bundler der à função não importa. Fica
    // INLINE de propósito: o toString() muda de bundler para bundler (vitest,
    // wrangler), e o arquivo externo precisa ter texto, hash e minificação
    // idênticos em todo ambiente.
    const cardProjeto = (${cardProjetoPainel.toString()});
  </script>
  <script src="${PAINEL_JS.path}" nonce="${nonce}" defer></script>
</body>
</html>`;
}


// O script do painel (a parte estática: tudo menos os dados do pedido) vai como
// ARQUIVO imutável, igual ao da galeria (GALERIA_JS). Dentro de um template
// literal: uma crase solta, em comentário ou string, encerra a string.
const PAINEL_SCRIPT = `
    // Daqui até o fecha-script tudo vive dentro de um template literal: uma
    // crase solta, em comentário ou string, encerra a string e quebra o módulo.
    // Ícones: a MESMA fonte do servidor.
    const ICONES = ${jsonParaScript(ICONES)};
    // Menu "Mais ações" aberto agora (no máximo um). Declarado aqui em cima:
    // renderEventList() o fecha e roda já na inicialização.
    let menuAberto = null;
    let massMode = false;
    let selectedIds = new Set();
    let editingId = null;
    // Projeto do álbum Entre Nós (tem Texto de abertura) é o único que mostra
    // a aba Entre Nós; criar e editar os outros a esconde. Calculado ao abrir.
    let formAlbum = false;
    const ALBUM_CAMPOS = ['galeriaAbertura', 'galeriaEstilo', 'galeriaRecado', 'pixChave', 'pixNome', 'pixCidade', 'previaSenhaNova', 'previaRemover', 'editoraSenhaNova', 'editoraRemover'];
    // Projeto antigo sem buscaLeituras e com busca nas fotos ligada: produção
    // roda só "coisas" (ROSTO_LEITURAS=coisas), então marca só essa.
    function leiturasDe(e) {
      if (Array.isArray(e?.buscaLeituras)) return e.buscaLeituras.filter(l => l === 'texto' || l === 'coisas');
      return e?.buscaTexto === true ? ['coisas'] : [];
    }
    function mostraSoAlbum() {
      document.getElementById('ftab-album').hidden = !formAlbum;
    }
    let metricsLoaded = false;
    let metricsData = [];
    let metricsSort = { key: 'views', dir: 'desc' };
    // Métricas v2 (#215): a série por dia (UMA leitura de 180 dias — o maior
    // período, 90, mais os 90 de antes para a comparação) e o que o dono
    // escolheu nos filtros. Trocar filtro redesenha daqui, sem pedir nada ao
    // servidor. O período escolhido volta ao recarregar (sessionStorage).
    let serieDiaria = null;
    let metricsPeriodo = (function () {
      try { const n = Number(sessionStorage.getItem('painel:periodo')); return [7, 30, 90].includes(n) ? n : 30; } catch (e) { return 30; }
    })();
    let metricsProjeto = '';
    let metricsOrdem = 'views';
    let metricsAba = 'geral';
    let recorteAtual = null;
    let geoAcessos = null;
    let cruzIdx = -1;
    let tabelaAcessosAberta = false;
    let dicasSemana = [];
    // Paleta dos gráficos, validada sobre o fundo dos blocos (#141414): ver o
    // comentário "Métricas v2" no CSS. Uma cor por COISA, sempre a mesma.
    const COR_VISITAS = '#3987e5';
    const COR_DRIVE = '#d95926';
    const COR_GALERIA = '#2fa36b';
    const COR_REDES = '#b98be0';
    const COR_MAX = '#e0b341';
    const COR_PORTAO = '#199e70';
    // O que a taxa quer dizer, para a dica (title) de cada lugar onde ela aparece.
    const DICA_TAXA = 'Aberturas (Drive ou galeria) ÷ visitas, limitado a 100%. Quem chega à galeria pelo Google não passa pela página do projeto, e robôs desconhecidos podem entrar na conta.';
    let photoList = [];
    // O que foi decidido num pedido de remoção, em palavras.
    const DESFECHO_LABEL = { removida: 'foto removida da galeria', mantida_na_galeria: 'foto mantida na galeria', mantida: 'foto mantida oculta', devolvida: 'foto devolvida à galeria' };
    // A lista de e-mails do controle de acesso foi lida (ou o projeto é novo)? Declarada
    // aqui porque restoreDraft() roda antes do resto do script (uma let mais abaixo
    // daria ReferenceError e o rascunho não voltaria).
    let ctlListaPronta = false;
    // Declared here (not down by stashDraft()) because restoreDraft() runs
    // during init, before that point — a const isn't hoisted like a function,
    // so the call would hit a TDZ ReferenceError, silently swallowed by
    // init's try/catch, and the draft would never come back.
    const DRAFT_KEY = 'fotos:draft';
    const DRAFT_MAX_AGE_MS = 3600000; // 1 h — rascunho velho demais confunde mais do que ajuda
    let requestsLoaded = false;
    /** Qual leitura dos pedidos é a mais nova: a segunda, das pastas do Drive, pode chegar atrasada. */
    let leituraDosPedidos = 0;
    /** Pedidos já resolvidos cuja foto ainda aparece no site (ver loadRequests). */
    let pedidosNoAr = [];
    let lastFocused = null;
    let formSnapshot = '';
    // Cópia em andamento: a pasta e as fotos ocultas da origem (ver duplicateEvent).
    let copiaDe = null;
    // O updatedAt do projeto como o formulário o abriu (o 409 de "mudou em outro lugar").
    let revAberta = '';
    // Quantas vezes o formulário abriu: diz se a resposta de um envio ainda é dele.
    let aberturas = 0;
    // A lista de e-mails como o rascunho a recuperou (a resposta não passa por cima).
    let ctlRecuperada = null;
    // A caminho do login com o rascunho guardado (vaiParaOLogin(), no 401 de
    // api() ou do backup): o "Sair do site? As alterações podem não ser salvas"
    // seria falso — elas estão no rascunho e voltam ao entrar de novo. Não cala
    // o aviso de Ajustes (ajustesSujos()): esse texto não vai para o rascunho.
    let saindoComRascunho = false;
    // O selo como está salvo. defaultValue, e não value: o navegador pode devolver
    // ao recarregar o que foi digitado, e aí o "sujo" de Ajustes nunca apareceria.
    let agendaSalvo = ((/** @type {HTMLInputElement | null} */ (document.getElementById('agenda-texto')))?.defaultValue ?? '').trim();
    const STATUS_LABELS = { 'em-edicao': 'Em edição', 'em-revisao': 'Em revisão', 'entregue': 'Entregue', 'arquivado': 'Arquivado' };
    // Os ajudantes do lado do NAVEGADOR para o card compartilhado (os do
    // servidor ficam em dashboardHTML, com escape/safeUrl de utils.js).
    const ajudaCard = { esc: esc, safeUrl: safeUrl, rotulo: st => STATUS_LABELS[st] || st, atrasado: isOverdue, icones: ICONES };
    // Espelha isOverdue() da versão SSR acima — mesma regra, dois contextos
    // (Worker no request inicial, browser depois de cada ação).
    function isOverdue(e) {
      const st = e.status || 'entregue';
      if (!e.promisedDate || st === 'entregue' || st === 'arquivado') return false;
      return e.promisedDate < hojeEmSaoPaulo();
    }
    // Cópia de hojeEmSaoPaulo() de utils.js (#192): o navegador do dono pode
    // estar em qualquer fuso, e o prazo é o de São Paulo. Presa à do servidor
    // por describe('pares cliente/servidor') em tests/security.test.js.
    function hojeEmSaoPaulo(agora = new Date()) {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
    }
    // Same ordering criterion as utils.sortEvents (pinned first, then date desc).
    const byDate = e => e.date ? new Date(e.date).getTime() : new Date(e.createdAt || 0).getTime();

    // ---- Init ----
    // Event delegation for evt-list buttons (works for both SSR and JS-rendered items)
    document.getElementById('evt-list').addEventListener('click', function(ev) {
      const btn = ev.target.closest('[data-action]');
      if (!btn) return;
      const { action, id } = btn.dataset;
      if (action === 'menu') { alternaMenu(btn); return; }
      fechaMenus();
      if (action === 'edit') openForm(id);
      else if (action === 'dup') duplicateEvent(id);
      else if (action === 'del') deleteEvent(id);
      else if (action === 'pin') togglePin(id);
      else if (action === 'vis') toggleVisible(id);
      else if (action === 'lancar') lancarAgora(id);
    });
    // Selection checkboxes (mass-edit mode)
    document.getElementById('evt-list').addEventListener('change', function(ev) {
      const cb = ev.target.closest('.evt-check');
      if (!cb) return;
      if (cb.checked) selectedIds.add(cb.dataset.id); else selectedIds.delete(cb.dataset.id);
      updateMassCount();
      // "Todos" acompanha as caixas: desmarcar uma desmarca o "Todos", marcar a
      // última o marca. Antes ele só se acertava no próximo redesenho da lista.
      const selAll = document.getElementById('mass-selall');
      const caixas = [...document.querySelectorAll('#evt-list .evt-check')];
      if (selAll) selAll.checked = caixas.length > 0 && caixas.every(c => c.checked);
    });

    // ---- Delegated handlers (CSP: no inline on* attributes) ----
    // Photo-list row buttons/inputs (container survives renderPhotoList()'s innerHTML swaps).
    document.getElementById('photo-list').addEventListener('click', function(ev) {
      const btn = ev.target.closest('[data-action="removePhoto"]');
      if (btn) removePhotoInput(parseInt(btn.dataset.i, 10));
    });
    document.getElementById('photo-list').addEventListener('input', function(ev) {
      const el = ev.target.closest('[data-photo-input]');
      if (el) onPhotoInput(parseInt(el.dataset.i, 10), el);
    });
    // 'blur' doesn't bubble — 'focusout' is its bubbling equivalent, same trigger point.
    document.getElementById('photo-list').addEventListener('focusout', function(ev) {
      const el = ev.target.closest('[data-photo-input]');
      if (el) onPhotoBlur(parseInt(el.dataset.i, 10), el);
    });
    // Requests tab (container survives loadRequests()'s innerHTML swaps).
    document.getElementById('requests-body').addEventListener('click', function(ev) {
      const resolveBtn = ev.target.closest('[data-action="resolveRequest"]');
      if (resolveBtn) { resolveRequest(resolveBtn.dataset.id, resolveBtn); return; }
      // Pedido feito pela galeria: o botão diz o que fazer com a foto.
      const qualBtn = ev.target.closest('[data-action="indicaFoto"]');
      if (qualBtn) { pedidoDeFora(qualBtn.dataset.id, qualBtn); return; }
      const fotoBtn = ev.target.closest('[data-action="decidirFoto"]');
      if (fotoBtn) { resolveRequest(fotoBtn.dataset.id, fotoBtn, fotoBtn.dataset.desfecho); return; }
      const noArBtn = ev.target.closest('[data-action="fotoNoAr"]');
      if (noArBtn) { fotoRemovidaNoAr(noArBtn.dataset.id, noArBtn.dataset.ocultar === '1', noArBtn, noArBtn.dataset.fora === '1'); return; }
      const todasBtn = ev.target.closest('[data-action="ocultaTodasNoAr"]');
      if (todasBtn) { ocultaTodasNoAr(todasBtn); return; }
      const toggleBtn = ev.target.closest('[data-action="toggleResolved"]');
      if (toggleBtn) toggleResolved(parseInt(toggleBtn.dataset.gi, 10));
    });
    document.getElementById('ocultas-fora').addEventListener('click', function(ev) {
      const b = ev.target.closest('[data-action="ocultaTambem"]');
      if (b) ocultaTambem(b);
    });
    // Metrics table (container survives renderMetrics()'s innerHTML swaps).
    document.getElementById('metrics-body').addEventListener('click', function(ev) {
      const th = ev.target.closest('[data-action="sortMetrics"]');
      if (th) sortMetrics(th.dataset.sort);
    });
    // Métricas v2: a lista de projetos e as colunas da semana são refeitas a
    // cada filtro (innerHTML); os ouvintes ficam nos contêineres, que não.
    document.getElementById('metrics-ranking').addEventListener('click', function(ev) {
      const item = ev.target.closest('[data-action="focaProjeto"]');
      if (item) focaProjeto(item.dataset.slug);
    });
    document.getElementById('grafico-semana').addEventListener('click', function(ev) {
      const col = ev.target.closest('[data-coluna]');
      const leitura = document.getElementById('semana-leitura');
      if (col && leitura && dicasSemana[Number(col.dataset.coluna)]) leitura.textContent = dicasSemana[Number(col.dataset.coluna)] + '.';
    });
    // A cruz do gráfico de acessos. Ponteiro (mouse, dedo, caneta): o dia mais
    // perto do x. Teclado, com o gráfico em foco: setas andam um dia, Home e
    // End vão às pontas, Esc esconde — e cada passo é anunciado ao leitor de
    // tela. No toque a dica fica até tocar fora do gráfico.
    (function ligaGraficoAcessos() {
      const box = document.getElementById('grafico-acessos');
      const doPonteiro = ev => {
        const svg = box.querySelector('svg');
        const g = geoAcessos;
        if (!svg || !g) return -1;
        const rect = svg.getBoundingClientRect();
        const x = (ev.clientX - rect.left) * (g.largura / (rect.width || g.largura));
        return g.n <= 1 ? 0 : Math.round((x - g.esq) / g.w * (g.n - 1));
      };
      box.addEventListener('pointermove', ev => { const i = doPonteiro(ev); if (i >= 0) mostraCruz(i, false); });
      box.addEventListener('pointerdown', ev => { const i = doPonteiro(ev); if (i >= 0) mostraCruz(i, false); });
      box.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') escondeCruz(); });
      document.addEventListener('pointerdown', ev => { if (!box.contains(/** @type {Node} */ (ev.target))) escondeCruz(); });
      box.addEventListener('focus', () => { if (geoAcessos) mostraCruz(cruzIdx >= 0 ? cruzIdx : geoAcessos.n - 1, true); });
      box.addEventListener('blur', () => escondeCruz());
      box.addEventListener('keydown', ev => {
        const g = geoAcessos;
        if (!g) return;
        let i = cruzIdx < 0 ? g.n - 1 : cruzIdx;
        if (ev.key === 'ArrowLeft') i--;
        else if (ev.key === 'ArrowRight') i++;
        else if (ev.key === 'Home') i = 0;
        else if (ev.key === 'End') i = g.n - 1;
        else if (ev.key === 'Escape') { escondeCruz(); return; }
        else return;
        ev.preventDefault();
        mostraCruz(i, true);
      });
      // Redesenha quando a LARGURA muda (girar o celular, abrir a lateral):
      // o SVG é desenhado na medida, em pixels, para o texto não esticar.
      // requestAnimationFrame: redesenhar dentro do próprio aviso do
      // ResizeObserver dispara o erro de "loop" no console.
      if (typeof ResizeObserver === 'function') {
        const larguras = new Map();
        // Cada caixa redesenha o seu: a escondida mede 0 e não é desenhada
        // estreita. renderGaleria desenha os dois gráficos da aba.
        const desenhos = new Map([
          [box, () => renderGraficoAcessos()],
          [document.getElementById('grafico-semana'), () => renderSemana()],
          [document.getElementById('grafico-baixadas'), () => renderBaixadas()],
          [document.getElementById('grafico-galeria-aberturas'), () => renderGaleria()],
        ]);
        const ro = new ResizeObserver(entradas => {
          const mudaram = [];
          for (const en of entradas) {
            const w = Math.round(en.contentRect.width);
            if (w > 0 && Math.abs((larguras.get(en.target) || 0) - w) > 2) { larguras.set(en.target, w); mudaram.push(desenhos.get(/** @type {HTMLElement} */ (en.target))); }
          }
          if (mudaram.length && serieDiaria) requestAnimationFrame(() => mudaram.forEach(desenha => desenha()));
        });
        for (const caixa of desenhos.keys()) ro.observe(caixa);
      }
    })();
    // 'load'/'error' don't bubble, but a capture-phase listener on document
    // still sees them on the way down — this script runs synchronously before
    // the event loop can fire any queued load/error task for images already
    // in the markup above, so nothing here is missed.
    document.addEventListener('error', function(ev) {
      if (ev.target && ev.target.dataset && ev.target.dataset.onerror === 'hide') ev.target.style.display = 'none';
    }, true);
    document.addEventListener('load', function(ev) {
      if (ev.target && ev.target.dataset && ev.target.dataset.onload === 'show') ev.target.style.display = 'block';
    }, true);
    // Everything else: static buttons/selects that are never regenerated.
    document.addEventListener('click', function(ev) {
      if (ev.target.id === 'overlay') { closeForm(); return; }
      const el = ev.target.closest('[data-onclick]');
      if (!el) return;
      switch (el.dataset.onclick) {
        case 'switchTab': switchTab(el.dataset.tab, el); break;
        case 'filtraStatus': filtraStatus(el); break;
        case 'irParaBloco': irParaBloco(el.dataset.alvo); break;
        case 'encerraEntradas': encerraEntradas(); break;
        case 'formQr': formQr(el); break;
        case 'formPastas': formPastas(el); break;
        case 'toggleMassMode': toggleMassMode(); break;
        case 'openForm': openForm(); break;
        case 'applyMassCategory': applyMassCategory(); break;
        case 'applyMassAccess': applyMassAccess(); break;
        case 'exportMetricsCSV': exportMetricsCSV(); break;
        case 'exportSerieCSV': exportSerieCSV(); break;
        case 'loadRequests': loadRequests(); break;
        case 'loadMetrics': loadMetrics(el); break;
        case 'carregaApagadas': carregaApagadas(el); break;
        case 'carregaSaidas': carregaSaidas(el); break;
        case 'indexarAgora': indexarAgora(el); break;
        case 'desfazSaida': desfazSaida(el); break;
        case 'escolheAbaMetricas': escolheAbaMetricas(el.dataset.aba, false); break;
        case 'exportGaleriaCSV': exportGaleriaCSV(); break;
        case 'escolhePeriodo': escolhePeriodo(el); break;
        case 'alternaTabelaAcessos': alternaTabelaAcessos(); break;
        case 'createCategory': createCategory(); break;
        case 'saveAgenda': saveAgenda(); break;
        case 'contasPublicar': contasPublicar(el); break;
        case 'contasCancelar': contasVoltaPara(contasSaiDaEdicao()); break;
        case 'contasRepetir': contasRepetir(); break;
        case 'contasFiltro': contasFiltra(el.dataset.tipo); break;
        case 'contasTentar': carregaContas(); break;
        case 'contasExportar': contasExportar(); break;
        case 'contasImportar': document.getElementById('ct-arquivo').click(); break;
        case 'contasTextos': contasTextos(el); break;
        case 'contasDevolvido': contasDevolvido(el); break;
        case 'contasEditar': contasEditar(el.dataset.id); break;
        case 'contasVirouGasto': contasVirouGasto(el.dataset.id); break;
        case 'contasApagar': contasApagar(); break;
        case 'downloadBackup': downloadBackup(); break;
        case 'baixaCopia': baixaCopia(); break;
        case 'restauraCopia': restauraCopia(); break;
        case 'exportConsentCSV': exportConsentCSV(); break;
        case 'procuraPessoa': procuraPessoa(); break;
        case 'registraPedido': pedidoDeFora('', el); break;
        case 'exportRemovalCSV': exportRemovalCSV(); break;
        case 'changePassword': changePassword(); break;
        case 'revokeOtherSessions': revokeOtherSessions(el); break;
        case 'restoreBackup': restoreBackup(); break;
        case 'closeForm': closeForm(); break;
        case 'submitForm': submitForm(); break;
        case 'addPhotoInput': addPhotoInput(''); break;
        case 'limparFaixa': limparFaixa(); break;
        case 'escolheDoDrive': escolheDoDrive(el); break;
        case 'openPastePhotos': openPastePhotos(); break;
        case 'commitPastePhotos': commitPastePhotos(); break;
        case 'closePastePhotos': closePastePhotos(); break;
      }
    });
    document.addEventListener('change', function(ev) {
      const el = ev.target.closest('[data-onchange]');
      if (!el) return;
      switch (el.dataset.onchange) {
        case 'renderEventList': renderEventList(); break;
        case 'toggleSelectAll': toggleSelectAll(el.checked); break;
        case 'toggleAlertOpts':
          // Desligar nesta edição esquece que o aviso "já estava ativo":
          // religar reinicia o contador, como a dica do campo promete — sem
          // precisar salvar o "desligado" no meio.
          if (!el.checked) el.dataset.wasActive = '0';
          toggleAlertOpts(el.checked);
          break;
        case 'escolheProjeto': escolheProjeto(el); break;
      }
    });
    document.addEventListener('input', function(ev) {
      if (ev.target.closest('[data-oninput="renderEventList"]')) renderEventList();
    });
    document.addEventListener('keydown', function(ev) {
      if (ev.key === 'Enter' && ev.target.closest('[data-keydown="createCategory"]')) createCategory();
      if (ev.key === 'Enter' && ev.target.closest('[data-keydown="saveAgenda"]')) saveAgenda();
      if (ev.key === 'Enter' && ev.target.closest('[data-keydown="procuraPessoa"]')) procuraPessoa();
    });

    try { renderEventList(); } catch(e) { console.error('renderEventList:', e); }
    setTimeout(function() { carregaRostos(); }, 0);
    refreshCategorySelects();
    renderCategoryManager();
    mostraUltimoBackup();
    loadRequests();
    // Depois de a lista existir: se a sessão expirou no meio de uma edição,
    // reabre o formulário com o que estava digitado.
    try { restoreDraft(); } catch(e) { console.error('restoreDraft:', e); }

    // ---- Seções (a nav lateral / de baixo) ----
    // A seção aberta fica no sessionStorage da aba: recarregar a página (ou o
    // reload depois de restaurar um backup) volta para onde o dono estava, e
    // não para Eventos. sessionStorage, não localStorage: morre com a aba.
    renderDerivados();
    const CHAVE_SECAO = 'painel:secao';
    function switchTab(name, btn) {
      fechaMenus();
      document.querySelectorAll('.tab').forEach(t => { t.classList.remove('active'); t.removeAttribute('aria-current'); });
      document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      btn.setAttribute('aria-current', 'page');
      // O nome da seção na aba do navegador (e na lista de apps do celular).
      document.title = btn.querySelector('span').textContent + ' · painel fotos';
      document.getElementById('tab-' + name).classList.add('active');
      window.scrollTo(0, 0);
      try { sessionStorage.setItem(CHAVE_SECAO, name); } catch (e) {}
      if (name === 'metrics') loadMetrics();
      if (name === 'requests' && !requestsLoaded) loadRequests();
      if (name === 'requests') loadOcultasFora();
      if (name === 'contas') abreContas();
      if (name === 'settings') loadCopias();
    }
    (function voltaParaSecao() {
      let salva = null;
      try { salva = sessionStorage.getItem(CHAVE_SECAO); } catch (e) {}
      const btn = salva && salva !== 'events' ? document.querySelector('.tab[data-tab="' + salva + '"]') : null;
      if (btn && !btn.hasAttribute('hidden')) switchTab(salva, btn);
    })();

    // ---- Filtro rápido de status ----
    function filtroStatusAtual() {
      const b = document.querySelector('#status-filter [aria-pressed="true"]');
      return (b && b.dataset.valor) || 'todos';
    }
    function filtraStatus(btn) {
      document.querySelectorAll('#status-filter .chip').forEach(c => c.setAttribute('aria-pressed', String(c === btn)));
      renderEventList();
    }

    // ---- Menu "Mais ações" do card ----
    // Lista suspensa no computador, folha de baixo no celular (o CSS decide).
    // Um aberto por vez; clique fora, Esc ou Tab fecham; setas andam entre os
    // itens; Esc devolve o foco ao botão que abriu.
    function alternaMenu(botao) {
      const menu = botao.parentElement ? botao.parentElement.querySelector('.menu') : null;
      if (!menu) return;
      const eraEste = menuAberto && menuAberto.menu === menu;
      fechaMenus();
      if (eraEste) return;
      menu.hidden = false;
      botao.setAttribute('aria-expanded', 'true');
      const fundo = document.getElementById('menu-fundo');
      if (fundo) fundo.hidden = false;
      menuAberto = { botao: botao, menu: menu };
      const primeiro = menu.querySelector('.menu-item');
      if (primeiro) primeiro.focus();
    }
    function fechaMenus(devolveFoco) {
      if (!menuAberto) return;
      const aberto = menuAberto;
      menuAberto = null;
      aberto.menu.hidden = true;
      aberto.botao.setAttribute('aria-expanded', 'false');
      const fundo = document.getElementById('menu-fundo');
      if (fundo) fundo.hidden = true;
      if (devolveFoco && aberto.botao.isConnected) aberto.botao.focus();
    }
    document.addEventListener('click', function(ev) {
      if (menuAberto && !ev.target.closest('.mais')) fechaMenus();
    }, true);
    document.addEventListener('keydown', function(ev) {
      if (!menuAberto) return;
      if (ev.key === 'Escape') { ev.preventDefault(); fechaMenus(true); return; }
      if (ev.key === 'Tab') { fechaMenus(); return; }
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        const itens = Array.from(menuAberto.menu.querySelectorAll('.menu-item'));
        const i = itens.indexOf(document.activeElement);
        const prox = ev.key === 'ArrowDown' ? (i + 1) % itens.length : (i - 1 + itens.length) % itens.length;
        itens[prox].focus();
      }
    });

    // ---- O que se deriva da lista de projetos ----
    // A aba "Entre Nós" (cartões do álbum; some sem projeto com abertura) e os
    // pedidos de acesso dos projetos só para aprovados, em Pedidos. Redesenhado
    // junto com a lista, então um projeto salvo/apagado já aparece aqui.
    function renderDerivados() {
      const albuns = events.filter(e => e.galeriaAbertura);
      const btnEn = document.getElementById('tab-btn-entrenos');
      if (btnEn) btnEn.hidden = albuns.length === 0;
      if (!albuns.length && document.getElementById('tab-entrenos').classList.contains('active')) {
        switchTab('events', document.querySelector('.tab[data-tab="events"]'));
      }
      const alvo = document.getElementById('en-projetos');
      if (alvo) alvo.innerHTML = albuns.map(cartaoEntreNos).join('');
      const aprov = events.filter(e => e.accessType === 'aprovacao' || e.controleAprovacao === true);
      const bloco = document.getElementById('bloco-pedidos-acesso');
      if (bloco) {
        bloco.hidden = aprov.length === 0;
        document.getElementById('pedidos-acesso-lista').innerHTML = aprov.map(e =>
          '<li><a href="/acesso/' + encodeURIComponent(e.slug) + '" target="_blank" rel="noopener">' + esc(e.title || e.slug) + '</a><span class="at-dica">/' + esc(e.slug) + '</span></li>').join('');
      }
    }
    function cartaoEntreNos(e) {
      const ROTULO_ESTILO = { mosaico: 'Mosaico', 'tela-cheia': 'Foto em tela cheia', recordacao: 'Álbum de recordação', linha: 'Linha do tempo' };
      const id = esc(e.id);
      const quando = e.lancarEm ? new Date(e.lancarEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
      const selos = [
        ROTULO_ESTILO[e.galeriaEstilo] || 'Mosaico',
        e.buscaRosto ? 'busca pelo rosto' : '',
        e.buscaTexto ? 'busca nas fotos' : '',
        e.pixChave ? 'Pix' : '',
        e.previaSenha ? 'prévia com senha' : '',
        e.editoraSenha ? 'editora com senha' : '',
        quando ? 'lança ' + quando : '',
      ].filter(Boolean).map(t => '<span class="status-badge st-acesso">' + esc(t) + '</span>').join('');
      const abertura = String(e.galeriaAbertura || '');
      const btn = (acao, icone, rotulo) => '<button type="button" class="btn-sm" data-atalho="' + acao + '" data-id="' + id + '">' + icone + '<span>' + rotulo + '</span></button>';
      return '<div class="bloco at-bloco en-cartao" id="en-' + id + '">'
        + '<h3>' + esc(e.title || e.slug) + ' <span class="at-dominio">/' + esc(e.slug) + '</span></h3>'
        + '<div class="evt-selos">' + selos + '</div>'
        + '<p class="bloco-desc" style="margin-top:.6rem">' + esc(abertura.length > 160 ? abertura.slice(0, 160) + '…' : abertura) + '</p>'
        + '<div class="at-acoes">'
        + btn('editar', ICONES.editar, 'Editar o álbum')
        + btn('apagadas', ICONES.excluir, 'Fotos apagadas')
        + btn('saidas', ICONES.ocultar, 'Quem saiu da busca')
        + btn('qr', ICONES.qr, 'QR code…')
        + (e.driveUrl ? btn('pastas', ICONES.pasta, 'Pastas e links…') : '')
        + '<a class="btn-sm" href="/' + esc(e.slug) + '" target="_blank" rel="noopener">' + ICONES.abrir + '<span>Abrir a página</span></a>'
        + '<a class="btn-sm" href="/galeria/' + esc(e.slug) + '" target="_blank" rel="noopener">' + ICONES.galeria + '<span>Ver galeria</span></a>'
        + '</div></div>';
    }

    // ---- Event List ----
    function renderEventList() {
      renderDerivados();
      const list = document.getElementById('evt-list');
      const count = document.getElementById('evt-count');
      fechaMenus();
      const filter = filtroStatusAtual();
      const catFilter = document.getElementById('category-filter')?.value || '';
      const q = (document.getElementById('evt-search')?.value || '').trim().toLowerCase();
      const byStatus =
        filter === 'todos' ? events :
        filter === 'ativos' ? events.filter(e => (e.status || 'entregue') !== 'arquivado') :
        events.filter(e => (e.status || 'entregue') === filter);
      const byCategory = catFilter ? byStatus.filter(e => (e.category || '') === catFilter) : byStatus;
      const filtered = q
        ? byCategory.filter(e =>
            (e.title || '').toLowerCase().includes(q) ||
            (e.slug || '').toLowerCase().includes(q) ||
            (e.category || '').toLowerCase().includes(q))
        : byCategory;
      // Ordem escolhida (data é a de sempre); o destaque vai sempre primeiro.
      const ordem = (document.getElementById('evt-ordem') || {}).value || 'data';
      const POS_STATUS = { 'em-edicao': 0, 'em-revisao': 1, 'entregue': 2, 'arquivado': 3 };
      const sorted = [...filtered].sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        if (ordem === 'titulo') return (a.title || '').localeCompare(b.title || '', 'pt-BR');
        if (ordem === 'status') {
          const d = (POS_STATUS[a.status || 'entregue'] ?? 2) - (POS_STATUS[b.status || 'entregue'] ?? 2);
          return d || byDate(b) - byDate(a);
        }
        if (ordem === 'prazo') {
          const pa = a.promisedDate || '', pb = b.promisedDate || '';
          if (pa && !pb) return -1;
          if (!pa && pb) return 1;
          if (pa !== pb) return pa < pb ? -1 : 1;
        }
        return byDate(b) - byDate(a);
      });
      // Seleção é só do que está à vista: um filtro que esconde um card tira ele da
      // seleção, e a quantidade a digitar na confirmação é a da lista que aparece.
      if (massMode) {
        const visiveis = new Set(sorted.map(e => e.id));
        for (const id of [...selectedIds]) if (!visiveis.has(id)) selectedIds.delete(id);
        updateMassCount();
        const selAll = document.getElementById('mass-selall');
        if (selAll) selAll.checked = sorted.length > 0 && sorted.every(e => selectedIds.has(e.id));
      }
      const noun = n => n === 1 ? 'projeto' : 'projetos';
      // A conta é sempre a da lista que aparece: com uma categoria escolhida,
      // "Todos" contava todos os eventos do site, não os da categoria.
      count.textContent = q
        ? \`\${sorted.length} \${noun(sorted.length)} encontrado\${sorted.length !== 1 ? 's' : ''}\`
        : filter === 'todos' ? \`\${sorted.length} \${noun(sorted.length)}\` :
          filter === 'ativos' ? \`\${sorted.length} \${noun(sorted.length)} ativo\${sorted.length !== 1 ? 's' : ''}\` :
          \`\${sorted.length} \${noun(sorted.length)} (\${STATUS_LABELS[filter]})\`;
      if (sorted.length === 0) {
        // Com categoria, a frase diz a combinação — "Nenhum projeto ainda" era
        // falso numa categoria vazia de um site cheio de eventos.
        const naCategoria = 'Nenhum projeto' +
          (filter === 'todos' ? '' : filter === 'ativos' ? ' ativo' : ' com status "' + STATUS_LABELS[filter] + '"') +
          ' na categoria "' + esc(catFilter) + '".';
        list.innerHTML =
          q ? \`<p class="empty">Nenhum projeto encontrado para "\${esc(q)}".</p>\` :
          catFilter ? '<p class="empty">' + naCategoria + '</p>' :
          filter === 'ativos' && events.length > 0 ? '<p class="empty">Nenhum projeto ativo — todos foram arquivados.</p>' :
          (filter === 'todos' || filter === 'ativos') ? '<p class="empty">Nenhum projeto ainda. Toque em "Novo projeto" para criar o primeiro.</p>' :
          \`<p class="empty">Nenhum projeto com status "\${STATUS_LABELS[filter]}".</p>\`;
        return;
      }
      list.innerHTML = sorted.map(e => cardProjeto(e, ajudaCard, massMode ? selectedIds.has(e.id) : null)).join('');
      pintaRostos();
    }

    // ---- Progresso da indexação nos cartões e no topo da edição ----
    // Uma conta só (GET /api/rosto/progresso) alimenta os dois. Com pendência e
    // a aba visível, renova a cada 20 s; concluído ou aba oculta, para.
    var rostoProg = null;
    var rostoToken = true;
    var rostoTimer = 0;
    function rostoTexto(p) {
      if (!p) return 'Rostos: aguardando a primeira contagem';
      if (!p.total) return 'Rostos: sem fotos ainda';
      const feitas = p.total - p.pendentes;
      if (!p.pendentes) return 'Rostos: tudo indexado';
      return 'Rostos: ' + Number(feitas).toLocaleString('pt-BR') + ' de ' + Number(p.total).toLocaleString('pt-BR') + ' (' + Math.floor(feitas * 100 / p.total) + '%)';
    }
    function rostoPendente() {
      return !!rostoProg && Object.keys(rostoProg).some(function(k) { return !rostoProg[k] || rostoProg[k].pendentes > 0; });
    }
    function pintaUm(el, slug) {
      if (!el) return;
      if (!rostoProg || !(slug in rostoProg)) { el.hidden = true; return; }
      const p = rostoProg[slug];
      el.textContent = rostoTexto(p) + (!rostoToken && (!p || p.pendentes) ? ' · token do indexador não configurado' : '');
      el.classList.toggle('pend', !p || p.pendentes > 0);
      el.hidden = false;
    }
    function pintaRostos() {
      document.querySelectorAll('[data-rosto-slug]').forEach(function(el) { pintaUm(el, el.getAttribute('data-rosto-slug')); });
      const ev = events.find(function(x) { return x.id === editingId; });
      pintaUm(document.getElementById('rosto-topo'), ev && ev.buscaRosto ? ev.slug : '');
    }
    function agendaRostos() {
      clearTimeout(rostoTimer);
      if (!rostoPendente() || document.hidden) return;
      rostoTimer = setTimeout(carregaRostos, 20000);
    }
    async function carregaRostos() {
      if (!events.some(function(e) { return e.buscaRosto; })) return;
      try {
        const r = await api('GET', '/api/rosto/progresso');
        rostoProg = r.projetos || {};
        rostoToken = r.token !== false;
        pintaRostos();
      } catch (err) { /* o indicador só fica como estava */ }
      agendaRostos();
    }
    document.addEventListener('visibilitychange', function() { if (!document.hidden) carregaRostos(); else clearTimeout(rostoTimer); });

    async function indexarAgora(btn) {
      const ev = events.find(function(x) { return x.id === editingId; });
      const msg = document.getElementById('rosto-indexar-msg');
      if (!ev || !ev.slug) return;
      btn.disabled = true;
      msg.textContent = 'Pedindo...';
      try {
        const r = await api('POST', '/api/rosto/indexar', { slug: ev.slug });
        msg.textContent = r.mensagem || 'Indexação pedida.';
        carregaRostos();
      } catch (err) {
        msg.textContent = err.message;
      }
      setTimeout(function() { btn.disabled = false; }, 5000);
    }

    // ---- Quem saiu da busca pelo rosto (v3.8.9): a data e a contagem; desfazer ----
    // Sem foto e sem nome: o site não guarda de quem é a selfie. O que o dono
    // vê é QUANDO e QUANTOS rostos cada saída apagou, que é o que denuncia
    // alguém tirando os outros da busca (várias saídas seguidas).
    // Quanto falta da leitura dos rostos deste álbum. O indexador conta
    // no fim de cada execução; sem a conta (nunca rodou), a linha diz isso. Uma
    // falha aqui não tira nada do painel: a linha só fica escondida.
    async function mostraProgresso(ev) {
      const caixa = document.getElementById('rosto-progresso');
      caixa.hidden = true;
      caixa.textContent = '';
      if (!ev || !ev.slug || !ev.buscaRosto) return;
      const marca = ev.id;
      try {
        const r = await api('GET', '/api/rosto/saidas?slug=' + encodeURIComponent(ev.slug));
        if (editingId !== marca) return;
        const p = r.progresso;
        const num = function(n) { return Number(n).toLocaleString('pt-BR'); };
        if (!p) {
          caixa.textContent = 'Leitura dos rostos: o indexador ainda não contou as fotos deste álbum.';
        } else if (!p.total) {
          caixa.textContent = 'Leitura dos rostos: o álbum ainda não tem fotos.';
        } else {
          const feitas = p.total - p.pendentes;
          const pct = Math.floor(feitas * 100 / p.total);
          const quando = p.em ? new Date(p.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
          caixa.textContent = 'Leitura dos rostos: ' + num(feitas) + ' de ' + num(p.total) + ' fotos (' + pct + '%). '
            + (p.pendentes ? 'Faltam ' + num(p.pendentes) + '.' : 'Tudo lido.')
            + (quando ? ' Contado em ' + quando + '.' : '');
        }
        caixa.hidden = false;
      } catch (err) {
        caixa.hidden = true;
      }
    }

    async function carregaSaidas(btn) {
      const caixa = document.getElementById('f-saidas');
      const ev = events.find(x => x.id === editingId);
      if (!ev) return;
      btn.disabled = true;
      caixa.hidden = false;
      caixa.textContent = 'Carregando...';
      try {
        const r = await api('GET', '/api/rosto/saidas?slug=' + encodeURIComponent(ev.slug));
        caixa.textContent = '';
        const quandoBR = function(t) { return new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };
        if (r.apagaEm) {
          const fim = document.createElement('div');
          fim.textContent = r.apagaBloqueado
            ? 'Busca desligada: o índice de rostos deste álbum fica guardado (o site não apaga índices). Religar a busca e salvar tira a marca.'
            : 'Busca desligada: o índice de rostos deste álbum será apagado em ' + quandoBR(r.apagaEm) + '. Religar a busca e salvar cancela.';
          caixa.appendChild(fim);
        }
        // Erros do indexador com a mensagem inteira (R1): o log do Actions é
        // público e só diz o tipo. textContent, nunca HTML: a mensagem vem da AWS.
        const erros = Array.isArray(r.errosIndexador) ? r.errosIndexador : [];
        if (erros.length) {
          const tit = document.createElement('div');
          tit.textContent = 'Últimos erros do indexador (30 dias):';
          const ule = document.createElement('ul');
          ule.style.cssText = 'padding-left:1.1rem;margin:0 0 .5rem';
          erros.forEach(function(er) {
            const li = document.createElement('li');
            li.style.cssText = 'overflow-wrap:anywhere';
            li.textContent = quandoBR(er.quando) + ' — ' + er.tipo + (er.vezes > 1 ? ' (' + er.vezes + ' vezes)' : '') + (er.slug ? '' : ' [parou a execução]') + (er.mensagem ? ': ' + er.mensagem : '');
            ule.appendChild(li);
          });
          caixa.appendChild(tit);
          caixa.appendChild(ule);
        }
        if (!r.saidas.length) {
          const nada = document.createElement('div');
          nada.textContent = 'Ninguém saiu da busca deste álbum.';
          caixa.appendChild(nada);
          return;
        }
        const ul = document.createElement('ul');
        ul.style.cssText = 'padding-left:1.1rem;margin:0';
        r.saidas.forEach(function(sd) {
          const li = document.createElement('li');
          li.textContent = quandoBR(sd.em) + ' — ' + sd.removidas + (sd.removidas === 1 ? ' rosto apagado ' : ' rostos apagados ');
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn-sm';
          b.textContent = 'Desfazer';
          b.dataset.onclick = 'desfazSaida';
          b.dataset.id = sd.id;
          li.appendChild(b);
          ul.appendChild(li);
        });
        const aviso = document.createElement('div');
        aviso.textContent = 'Desfazer é para quando alguém tirou OUTRA pessoa da busca. A pessoa volta a ser achada só nas fotos que entrarem daqui em diante: o índice não é refeito. Limite de ' + r.tetoDoDia + ' saídas por dia no site.';
        caixa.appendChild(ul);
        caixa.appendChild(aviso);
      } catch (err) {
        caixa.textContent = 'Não foi possível carregar: ' + err.message;
      } finally {
        btn.disabled = false;
      }
    }

    // "Faixa da página" (#249): quantas fotos o dono já marcou na galeria, o
    // link para escolher lá e o botão que esvazia. Só existe com o projeto salvo.
    function mostraFaixa(e) {
      const n = e && Array.isArray(e.faixaFotos) ? e.faixaFotos.length : 0;
      document.getElementById('faixa-n').textContent = n === 1 ? '1 foto' : n + ' fotos';
      const link = document.getElementById('faixa-link');
      link.href = e && e.slug ? '/galeria/' + encodeURIComponent(e.slug) : '#';
      document.getElementById('faixa-limpar').hidden = !n;
      document.getElementById('faixa-linha').hidden = !(e && e.slug);
    }
    async function limparFaixa() {
      const ev = events.find(x => x.id === editingId);
      if (!ev) return;
      const ok = await confirmDialog({ title: 'Limpar a faixa', message: 'As fotos saem da faixa da página do projeto. Elas continuam na galeria.', confirmLabel: 'Limpar' });
      if (!ok) return;
      try {
        const r = await api('POST', '/api/galeria/faixa', { slug: ev.slug, limpar: true });
        acompanhaRevs(r.revs);
        ev.faixaFotos = [];
        mostraFaixa(ev);
        toast('Faixa limpa.');
      } catch (err) {
        toast(err.message || 'Erro ao limpar a faixa.', 'err');
      }
    }

    async function desfazSaida(btn) {
      const ev = events.find(x => x.id === editingId);
      if (!ev) return;
      const ok = await confirmDialog({ title: 'Desfazer saída da busca', message: 'A pessoa volta a aparecer na busca pelo rosto nas fotos que entrarem daqui em diante. As fotos de antes da saída não voltam: o índice não é refeito. Use só quando alguém tirou outra pessoa da busca.', confirmLabel: 'Desfazer', danger: true });
      if (!ok) return;
      btn.disabled = true;
      try {
        await api('POST', '/api/rosto/desfazer', { slug: ev.slug, id: btn.dataset.id });
        toast('Saída desfeita. A pessoa volta a ser achada nas fotos novas.');
        await carregaSaidas(document.getElementById('f-saidas-btn'));
      } catch (err) {
        btn.disabled = false;
        toast(err.message || 'Erro ao desfazer.', 'err');
      }
    }

    // ---- Fotos apagadas recentemente (galeria; 30 dias, só id/nome/autor/data) ----
    async function carregaApagadas(btn) {
      const caixa = document.getElementById('f-apagadas');
      const ev = events.find(x => x.id === editingId);
      if (!ev) return;
      btn.disabled = true;
      caixa.hidden = false;
      caixa.textContent = 'Carregando...';
      try {
        const r = await api('GET', '/api/galeria/apagadas?slug=' + encodeURIComponent(ev.slug));
        caixa.textContent = '';
        if (!r.fotos.length) { caixa.textContent = 'Nenhuma foto apagada nos últimos ' + r.retencaoDias + ' dias.'; return; }
        const ul = document.createElement('ul');
        ul.style.cssText = 'padding-left:1.1rem;margin:0';
        r.fotos.forEach(function(f) {
          const li = document.createElement('li');
          li.style.overflowWrap = 'anywhere';
          const onde = [f.capitulo, f.secao].filter(Boolean).join(' / ');
          const quando = new Date(f.sumiuEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
          li.textContent = f.nome + ' — ' + f.autor + (onde ? ' — ' + onde : '') + (f.captura ? ' — tirada em ' + f.captura : '') + ' — notada em ' + quando;
          ul.appendChild(li);
        });
        const aviso = document.createElement('div');
        aviso.textContent = 'Guardado por ' + r.retencaoDias + ' dias. Uma foto movida para uma pasta sem acesso público também aparece aqui: para o Google, as duas somem igual (#269). Se foi engano, quem enviou pode reenviar; arquivos apagados vão para a lixeira de quem é dono do arquivo.';
        caixa.appendChild(ul);
        caixa.appendChild(aviso);
      } catch (err) {
        caixa.textContent = 'Não foi possível carregar: ' + err.message;
      } finally {
        btn.disabled = false;
      }
    }

    // ---- Form open/close ----
    // prefill (used by duplicateEvent) opens the "new event" form pre-filled
    // from an existing event, but id stays null so submitForm() POSTs a new
    // event instead of PUTing the source one.
    function openForm(id, prefill) {
      editingId = id || null;
      aberturas++;
      document.getElementById('rosto-indexar-msg').textContent = '';
      ctlRecuperada = null;
      copiaDe = !id && prefill ? { drive: String(prefill.driveUrl || ''), fotosOcultas: [...(prefill.fotosOcultas || [])] } : null;
      const e = id ? events.find(ev => ev.id === id) : (prefill || null);
      revAberta = String((id && e && e.updatedAt) || '');
      formAlbum = !!(id && e && String(e.galeriaAbertura || '').trim());
      document.getElementById('form-title').textContent = id ? 'Editar: ' + ((e && e.title) || 'projeto') : 'Adicionar projeto';
      const slugEl = document.getElementById('f-slug');
      slugEl.value = e ? e.slug : '';
      slugEl.readOnly = !!id;
      slugEl.style.opacity = id ? '.5' : '1';
      document.getElementById('f-title').value = e ? (e.title || '') : '';
      document.getElementById('f-long').value = e ? (e.longDescription || '') : '';
      document.getElementById('f-drive').value = e ? (e.driveUrl || '') : '';
      document.getElementById('f-drive-ig').value = e ? (e.driveUrlInstagram || '') : '';
      document.getElementById('f-creditos').value = e ? (e.galeriaCreditos || '') : '';
      document.getElementById('f-ajuste').value = e ? (e.galeriaAjusteHorario || '') : '';
      document.getElementById('f-ordem').value = e ? (e.galeriaOrdem || '') : '';
      document.getElementById('f-tags-topo').value = e ? (e.tagsTopo || '') : '';
      document.getElementById('f-abertura').value = e ? (e.galeriaAbertura || '') : '';
      document.getElementById('f-estilo').value = (e && e.galeriaEstilo) || 'mosaico';
      document.getElementById('f-recado').value = e ? (e.galeriaRecado || '') : '';
      document.getElementById('f-pix-chave').value = e ? (e.pixChave || '') : '';
      document.getElementById('f-pix-nome').value = e ? (e.pixNome || '') : '';
      document.getElementById('f-pix-cidade').value = e ? (e.pixCidade || '') : '';
      document.getElementById('f-nomes-amigaveis').checked = !!(e && e.nomesAmigaveis);
      document.getElementById('f-galeria-capitulos').checked = !!(e && e.galeriaCapitulos);
      document.getElementById('f-busca-rosto').checked = !!(e && e.buscaRosto);
      document.getElementById('f-busca-leitura-texto').checked = leiturasDe(e).includes('texto');
      document.getElementById('f-busca-leitura-coisas').checked = leiturasDe(e).includes('coisas');
      document.getElementById('f-destaque-maximo').checked = !!(e && e.destaqueMaximo);
      // Projeto novo nasce DESLIGADO (17/12, pedido do dono); projeto que já existe
      // e nunca gravou o campo segue ligado, como sempre foi (o servidor lê "!== false").
      document.getElementById('f-galeria-auto').checked = !!e && e.galeriaAtualizacaoAuto !== false;
      document.getElementById('f-galeria-periodo').value = String(e && e.galeriaPeriodo || 600);
      document.getElementById('f-apagadas').hidden = true;
      document.getElementById('f-saidas').hidden = true;
      document.getElementById('f-saidas-btn').disabled = !(e && e.slug && id);
      mostraProgresso(e);
      pintaRostos();
      document.getElementById('f-apagadas-btn').disabled = !(e && e.slug && id);
      document.getElementById('f-galeria-agora').href = e && e.slug ? '/galeria/' + encodeURIComponent(e.slug) + '?atualizar=1' : '#';
      document.getElementById('f-drive-videos').value = e ? (e.driveUrlVideos || '') : '';
      document.getElementById('f-youtube').value = e && e.youtubeId ? 'https://youtu.be/' + e.youtubeId : '';
      // Vertical volta como link de Shorts: o servidor o reconhece como
      // vertical, então editar e salvar sem mexer não perde a proporção.
      document.getElementById('f-youtube-mais').value = e && Array.isArray(e.youtubeMais)
        ? e.youtubeMais.map(v => v.lista ? 'https://www.youtube.com/playlist?list=' + v.id : v.vertical ? 'https://www.youtube.com/shorts/' + v.id : 'https://youtu.be/' + v.id).join('\\n')
        : '';
      document.getElementById('f-date').value = e ? (e.date || '') : '';
      document.getElementById('f-credits').value = e ? (e.eventCredits || '') : '';
      mostraFaixa(e);
      document.getElementById('f-purl').value = e ? (e.projectUrl || '') : '';
      document.getElementById('f-promised').value = e ? (e.promisedDate || '') : '';
      document.getElementById('f-visible').checked = e ? (e.visible !== false) : true;
      document.getElementById('f-comingsoon').checked = e ? (e.comingSoon === true) : false;
      document.getElementById('f-lancar-em').value = isoParaLocal(e && e.lancarEm);
      document.getElementById('f-lancar-contagem').checked = !!(e && e.lancarContagem === true);
      // A senha da prévia nunca volta ao navegador: só "definida" ou não.
      document.getElementById('f-previa-senha').value = '';
      document.getElementById('f-previa-senha').setAttribute('placeholder', e && e.previaSenha ? 'definida (digite outra para trocar)' : 'nenhuma');
      document.getElementById('f-previa-remover').checked = false;
      document.getElementById('f-previa-tirar').hidden = !(e && e.previaSenha);
      document.getElementById('f-editora-senha').value = '';
      document.getElementById('f-editora-senha').setAttribute('placeholder', e && e.editoraSenha ? 'definida (digite outra para trocar)' : 'nenhuma');
      document.getElementById('f-editora-remover').checked = false;
      document.getElementById('f-editora-tirar').hidden = !(e && e.editoraSenha);
      // Controle de acesso (#136) e validade (#441). A senha nunca volta ao
      // navegador (só "definida" ou não); a lista de e-mails é lida à parte.
      document.getElementById('f-ctl-senha').value = '';
      document.getElementById('f-ctl-senha').setAttribute('placeholder', e && e.controleSenha ? 'definida (digite outra para trocar)' : 'nenhuma');
      document.getElementById('f-ctl-senha-remover').checked = false;
      document.getElementById('f-ctl-senha-tirar').hidden = !(e && e.controleSenha);
      document.getElementById('f-ctl-email').checked = !!(e && e.controleEmail === true);
      document.getElementById('f-ctl-aprov').checked = !!(e && e.controleAprovacao === true);
      document.getElementById('f-ctl-dias').value = String(e && e.controleDias ? e.controleDias : 30);
      document.getElementById('f-disp-ate').value = isoParaSP(e && e.disponivelAte);
      document.getElementById('f-ctl-emails').value = '';
      carregaListaDoControle(e);
      document.getElementById('f-status').value = e?.status || 'entregue';
      document.getElementById('f-access').value = e?.accessType || 'public';
      document.getElementById('f-album-pai').value = e && e.albumPai ? e.albumPai : (document.querySelector('#f-album-pai option')?.getAttribute('value') || '');
      document.getElementById('f-aparelhos').value = String(e && e.aparelhosPorPessoa ? e.aparelhosPorPessoa : 2);
      document.getElementById('f-cartao-album').checked = !(e && e.cartaoNoAlbum === false);
      mostraAprovacao();
      mostraSoAlbum();
      document.getElementById('f-category').value = e?.category || '';
      document.getElementById('f-notes').value = e?.internalNotes || '';
      const alertActive = e?.photosAlert?.active === true;
      const alertActiveEl = document.getElementById('f-alert-active');
      alertActiveEl.checked = alertActive;
      alertActiveEl.dataset.wasActive = alertActive ? '1' : '0';
      document.getElementById('f-alert-expires').value = String(e?.photosAlert?.expiresAfterHours ?? 24);
      document.getElementById('f-alert-kind').value = e?.photosAlert?.kind === 'videos' ? 'videos' : 'fotos';
      toggleAlertOpts(alertActive);
      const initPhotos = e
        ? (Array.isArray(e.photos) && e.photos.length ? e.photos : e.thumbnailUrl ? [e.thumbnailUrl] : [])
        : [];
      photoList = [...initPhotos];
      renderPhotoList();
      document.getElementById('f-photo-alts').value = Array.isArray(e?.photoAlts) ? e.photoAlts.join('\\n') : '';
      closePastePhotos();
      // Todo formulário abre igual: o essencial aberto, o resto recolhido com
      // o resumo à vista. Rola para o topo (o sheet guardava a rolagem anterior).
      document.querySelectorAll('.avancado,.saiba').forEach(d => { d.open = false; });
      irParaBloco('bf-basico', true);
      atualizaAcoesForm(e, id);
      mostraIndexar();
      atualizaResumos();
      lastFocused = document.activeElement;
      document.getElementById('overlay').classList.add('open');
      // A página atrás da folha fica "inert": o foco preso pelo teclado não
      // segurava o leitor de tela, que navega por outros caminhos.
      document.getElementById('app').inert = true;
      document.body.style.overflow = 'hidden';
      // A URL ganha o foco quando a folha termina de abrir — a não ser que
      // alguém já esteja num campo dela: quem toca rápido (ou um roteiro que
      // preenche) perdia o foco no meio da digitação, e o texto ia parar na URL.
      if (!id) setTimeout(() => { if (!document.getElementById('overlay').contains(document.activeElement)) slugEl.focus(); }, 100);
      formSnapshot = snapshotForm();
    }

    // Mirrors the fields submitForm() reads into its save payload (plus
    // photoList) — keep the two in sync when adding a field.
    function snapshotForm() {
      const val = id => document.getElementById(id)?.value ?? '';
      const chk = id => document.getElementById(id)?.checked ?? false;
      return JSON.stringify({
        // O slug também: num evento novo, digitar só a URL e fechar não
        // perguntava nada, e o rascunho de sessão expirada voltava sem ela.
        slug: val('f-slug'),
        title: val('f-title'), long: val('f-long'), drive: val('f-drive'),
        driveIg: val('f-drive-ig'), creditos: val('f-creditos'), ajuste: val('f-ajuste'), ordem: val('f-ordem'), tagsTopo: val('f-tags-topo'), abertura: val('f-abertura'), estilo: val('f-estilo'), recado: val('f-recado'), pixChave: val('f-pix-chave'), pixNome: val('f-pix-nome'), pixCidade: val('f-pix-cidade'), nomesAmigaveis: chk('f-nomes-amigaveis'), galeriaCapitulos: chk('f-galeria-capitulos'), buscaRosto: chk('f-busca-rosto'), buscaLeituras: [chk('f-busca-leitura-texto') && 'texto', chk('f-busca-leitura-coisas') && 'coisas'].filter(Boolean), destaqueMaximo: chk('f-destaque-maximo'), galeriaAuto: chk('f-galeria-auto'), galeriaPeriodo: val('f-galeria-periodo'), driveVideos: val('f-drive-videos'), youtube: val('f-youtube'), youtubeMais: val('f-youtube-mais'), date: val('f-date'), credits: val('f-credits'), purl: val('f-purl'),
        promised: val('f-promised'),
        visible: chk('f-visible'), comingSoon: chk('f-comingsoon'), lancarEm: val('f-lancar-em'), lancarContagem: chk('f-lancar-contagem'), status: val('f-status'),
        accessType: val('f-access'), category: val('f-category'), notes: val('f-notes'),
        ctlEmail: chk('f-ctl-email'), ctlAprov: chk('f-ctl-aprov'), ctlDias: val('f-ctl-dias'), dispAte: val('f-disp-ate'), ctlEmails: val('f-ctl-emails'),
        albumPai: val('f-album-pai'), aparelhos: val('f-aparelhos'), cartaoNoAlbum: chk('f-cartao-album'),
        alertActive: chk('f-alert-active'), alertExpires: val('f-alert-expires'), alertKind: val('f-alert-kind'),
        // Desligar e religar o aviso nesta edição reinicia o contador ao
        // salvar (ver toggleAlertOpts no despacho) — muda o que é gravado,
        // então conta como alteração e vai junto no rascunho.
        alertWasActive: document.getElementById('f-alert-active')?.dataset.wasActive ?? '',
        photos: photoList,
        photoAlts: document.getElementById('f-photo-alts')?.value ?? '',
      });
    }
    // Senha digitada ou "Tirar a senha" não entram no retrato (ele vai para o
    // rascunho), mas fechar também as perde.
    function senhaMexida() {
      return ['previa', 'editora', 'ctl'].some(n => document.getElementById('f-' + n + '-senha').value !== ''
        || document.getElementById('f-' + n + (n === 'ctl' ? '-senha-remover' : '-remover')).checked);
    }
    function isFormDirty() {
      return document.getElementById('overlay').classList.contains('open') && (snapshotForm() !== formSnapshot || senhaMexida());
    }

    // ---- Rascunho de emergência (sessão expirada) ----
    // A sessão expira por inatividade (2h); api() manda para o login no 401 e,
    // sem isto, o que estava sendo editado se perdia. sessionStorage (não
    // localStorage) porque o rascunho pode conter notas internas e deve
    // morrer com a aba.
    function stashDraft() {
      if (!document.getElementById('overlay').classList.contains('open')) return false;
      if (snapshotForm() === formSnapshot) return false; // nada que o rascunho guarde
      try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
          editingId, at: Date.now(), form: snapshotForm(), copiaDe, revAberta, ctlListaPronta,
        }));
        return true;
      } catch (_) { return false; }
    }

    function restoreDraft() {
      let raw = null;
      try {
        raw = sessionStorage.getItem(DRAFT_KEY);
        sessionStorage.removeItem(DRAFT_KEY); // só uma tentativa: se falhar, não fica insistindo
      } catch (_) { return; }
      if (!raw) return;

      let d;
      try { d = JSON.parse(raw); } catch (_) { return; }
      if (!d || !d.form || Date.now() - d.at > DRAFT_MAX_AGE_MS) return;
      // O evento pode ter sido apagado enquanto a sessão estava expirada.
      if (d.editingId && !events.some(e => e.id === d.editingId)) return;

      let f;
      try { f = JSON.parse(d.form); } catch (_) { return; }

      openForm(d.editingId || undefined);
      copiaDe = d.copiaDe || null;
      // A versão que o rascunho editava, não a de agora: senão ele desfaria calado o que mudou no meio.
      if (typeof d.revAberta === 'string') revAberta = d.revAberta;
      // Sem a lista lida antes da queda, o campo do rascunho está vazio e não vale.
      if (d.ctlListaPronta) ctlRecuperada = String(f.ctlEmails ?? '');
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ''; };
      const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };
      if (!d.editingId) set('f-slug', f.slug); // na edição o slug é só leitura
      set('f-title', f.title); set('f-long', f.long); set('f-drive', f.drive);
      set('f-drive-ig', f.driveIg); set('f-creditos', f.creditos); set('f-ajuste', f.ajuste); set('f-ordem', f.ordem); set('f-tags-topo', f.tagsTopo); set('f-abertura', f.abertura); if (f.estilo) set('f-estilo', f.estilo); set('f-recado', f.recado); set('f-pix-chave', f.pixChave); set('f-pix-nome', f.pixNome); set('f-pix-cidade', f.pixCidade); setChk('f-nomes-amigaveis', f.nomesAmigaveis); setChk('f-galeria-capitulos', f.galeriaCapitulos); setChk('f-busca-rosto', f.buscaRosto); setChk('f-busca-leitura-texto', leiturasDe(f).includes('texto')); setChk('f-busca-leitura-coisas', leiturasDe(f).includes('coisas')); setChk('f-destaque-maximo', f.destaqueMaximo); setChk('f-galeria-auto', f.galeriaAuto); set('f-galeria-periodo', f.galeriaPeriodo); set('f-drive-videos', f.driveVideos); set('f-youtube', f.youtube); set('f-youtube-mais', f.youtubeMais); set('f-date', f.date); set('f-credits', f.credits);
      set('f-purl', f.purl); set('f-promised', f.promised); set('f-status', f.status); set('f-access', f.accessType);
      if (typeof f.ctlEmail === 'boolean') { setChk('f-ctl-email', f.ctlEmail); setChk('f-ctl-aprov', f.ctlAprov); set('f-ctl-dias', f.ctlDias || '30'); set('f-disp-ate', f.dispAte); set('f-ctl-emails', f.ctlEmails); mostraControle(); }
      set('f-category', f.category); set('f-notes', f.notes); set('f-alert-expires', f.alertExpires);
      if (f.albumPai) set('f-album-pai', f.albumPai); if (f.aparelhos) set('f-aparelhos', f.aparelhos); if (typeof f.cartaoNoAlbum === 'boolean') setChk('f-cartao-album', f.cartaoNoAlbum);
      mostraAprovacao();
      set('f-alert-kind', f.alertKind || 'fotos');
      setChk('f-visible', f.visible); setChk('f-comingsoon', f.comingSoon); set('f-lancar-em', f.lancarEm); setChk('f-lancar-contagem', f.lancarContagem);
      setChk('f-alert-active', f.alertActive);
      // Desligado e religado antes de a sessão cair: o contador ainda recomeça.
      if (f.alertWasActive === '0') document.getElementById('f-alert-active').dataset.wasActive = '0';
      toggleAlertOpts(!!f.alertActive);
      if (Array.isArray(f.photos)) { photoList = [...f.photos]; renderPhotoList(); }
      if (typeof f.photoAlts === 'string') document.getElementById('f-photo-alts').value = f.photoAlts;
      atualizaResumos();
      // NÃO atualiza formSnapshot: o rascunho é justamente "alterações não
      // salvas", e fechar sem salvar tem que continuar pedindo confirmação.
      toast('Sua sessão tinha expirado. Recuperei o que você estava editando.', 'ok');
    }

    // skipCheck=true is used right after a successful save, where there's
    // nothing left to discard.
    async function closeForm(skipCheck) {
      if (!skipCheck && isFormDirty()) {
        const ok = await confirmDialog({
          title: 'Descartar alterações?',
          message: 'Você tem alterações não salvas neste projeto.',
          confirmLabel: 'Descartar',
          cancelLabel: 'Continuar editando',
          danger: true,
        });
        if (!ok) return;
      }
      document.getElementById('overlay').classList.remove('open');
      document.getElementById('app').inert = false;
      document.body.style.overflow = '';
      editingId = null;
      // Salvar redesenha a lista: o botão "Editar" de onde se veio já é outro.
      const cartao = lastFocused && !lastFocused.isConnected && lastFocused.dataset && lastFocused.dataset.id;
      const linha = cartao && document.getElementById('evt-' + cartao);
      const volta = cartao ? linha && linha.querySelector('.act-edit') : lastFocused;
      if (volta && typeof volta.focus === 'function') {
        try { volta.focus(); } catch (e) {}
      }
      lastFocused = null;
    }

    // Ajustes com algo não salvo (senha, categoria nova, selo, arquivo do
    // restaurar) ou Contas (o lançamento e os textos da página): sair daqui
    // perde isso, e o rascunho só cobre o formulário de evento.
    function ajustesSujos() {
      const val = id => (document.getElementById(id)?.value || '');
      const arquivo = /** @type {HTMLInputElement | null} */ (document.getElementById('restore-file'));
      return val('new-pass') !== '' || val('new-pass2') !== ''
        || val('agenda-texto').trim() !== agendaSalvo
        || val('cat-new').trim() !== ''
        || contasSujo() || contasTextosSujos()
        || !!(arquivo && arquivo.files && arquivo.files.length);
    }
    // O "Sair do site?" vale também na saída para o login por sessão expirada,
    // quando Ajustes está sujo: o texto de lá não foi para o rascunho, e ficar na
    // página é o único jeito de copiá-lo.
    window.addEventListener('beforeunload', function(e) {
      if ((!saindoComRascunho && isFormDirty()) || ajustesSujos()) { e.preventDefault(); e.returnValue = ''; }
    });

    // ---- Form keyboard handling (Esc close, Ctrl/Cmd+Enter submit, focus trap) ----
    document.getElementById('overlay').addEventListener('keydown', function(e) {
      if (e.key === 'Escape') { e.preventDefault(); closeForm(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); submitForm(); return; }
      if (e.key === 'Tab') {
        const sheet = document.getElementById('sheet');
        const focusable = sheet.querySelectorAll('a[href],button:not([disabled]),summary,input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])');
        const items = Array.prototype.filter.call(focusable, el => el.offsetParent !== null || el === document.activeElement);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    // O navegador não rola quando o campo focado já aparece pela metade: quem
    // vai de Tab via a caixa alta (texto de abertura) cortada no rodapé.
    document.getElementById('overlay').addEventListener('keyup', function(e) {
      const a = document.activeElement;
      if (e.key === 'Tab' && a && a.closest('.sheet-body')) a.scrollIntoView({ block: 'nearest' });
    });

    function toggleAlertOpts(on) {
      document.getElementById('alert-opts').style.display = on ? 'block' : 'none';
    }

    // ---- Blocos do formulário (#220) ----
    // Atalho: abre o bloco (se estiver recolhido) e rola até ele.
    function irParaBloco(id, semFoco) {
      let b = document.getElementById(id);
      if (!b) return;
      // "bf-producao" (Prazo e status) mora dentro da aba Básico, e os campos
      // de dentro de um "Avançado" fechado também precisam abrir.
      const painel = /** @type {HTMLElement | null} */ (b.closest('.bloco-form'));
      if (painel) b = painel;
      let av = document.getElementById(id) && document.getElementById(id).closest('details.avancado');
      if (av) av.open = true;
      document.querySelectorAll('#bf-abas .ftab').forEach(t => {
        const sel = t.getAttribute('aria-controls') === b.id;
        t.setAttribute('aria-selected', String(sel));
        t.setAttribute('tabindex', sel ? '0' : '-1');
        // A aba ativa sempre à vista na faixa rolável (no celular a faixa é
        // mais larga que a tela), sem rolar a página: só o scrollLeft da faixa.
        if (sel) { const a = /** @type {HTMLElement} */ (t); const f = a.parentElement; if (f) f.scrollLeft = Math.max(0, a.offsetLeft - (f.clientWidth - a.offsetWidth) / 2); }
      });
      document.querySelectorAll('.sheet-body > .bloco-form').forEach(p => { p.toggleAttribute('hidden', p !== b); });
      const corpo = document.querySelector('.sheet-body');
      if (corpo) corpo.scrollTop = 0;
      if (!semFoco) {
        const alvo = document.getElementById(id);
        if (alvo && alvo !== b && alvo.scrollIntoView) alvo.scrollIntoView({ block: 'start' });
      }
    }
    // Teclado nas abas: setas, Home e End andam entre elas (padrão WAI-ARIA).
    document.getElementById('bf-abas').addEventListener('keydown', function(ev) {
      const abas = Array.from(document.querySelectorAll('#bf-abas .ftab:not([hidden])'));
      const i = abas.indexOf(document.activeElement);
      if (i < 0) return;
      let j = -1;
      if (ev.key === 'ArrowRight') j = (i + 1) % abas.length;
      else if (ev.key === 'ArrowLeft') j = (i - 1 + abas.length) % abas.length;
      else if (ev.key === 'Home') j = 0;
      else if (ev.key === 'End') j = abas.length - 1;
      if (j < 0) return;
      ev.preventDefault();
      abas[j].focus();
      irParaBloco(abas[j].dataset.alvo, true);
    });
    // O topo da tela de edição: o que antes morava no menu "⋯" do card (abrir a
    // página, galeria, QR, pastas e links, pedidos de acesso). Só num projeto
    // que já existe.
    function atualizaAcoesForm(e, id) {
      const caixa = document.getElementById('form-acoes');
      if (!id || !e || !e.slug) { caixa.hidden = true; return; }
      caixa.hidden = false;
      document.getElementById('fa-abrir').href = '/' + encodeURIComponent(e.slug);
      document.getElementById('fa-galeria').href = '/galeria/' + encodeURIComponent(e.slug);
      document.getElementById('fa-pastas').hidden = !(e.driveUrl || e.accessType === 'aprovacao');
      const ped = document.getElementById('fa-pedidos');
      ped.hidden = !(e.accessType === 'aprovacao' || e.controleAprovacao === true);
      ped.href = '/acesso/' + encodeURIComponent(e.slug);
      // Relatório para o cliente (#439): página para imprimir ou salvar em PDF.
      document.getElementById('fa-relatorio').href = '/dashboard/relatorio/' + encodeURIComponent(e.slug) + '?dias=30';
    }
    function formQr(btn) { if (editingId) abreQr(editingId, btn); }
    function formPastas(btn) { if (editingId) abrePastas(editingId, btn); }
    // Erro de validação num campo que está noutra aba (ou num "Avançado"
    // fechado): vai para a aba e põe o foco no campo — senão o aviso fala de
    // algo que não está à vista.
    function mostraCampo(id) {
      const el = document.getElementById(id);
      if (!el) return;
      irParaBloco(id, true);
      el.focus();
    }
    // Resumo de cada bloco, visível quando ele está recolhido: o dono vê o
    // essencial (acesso, status, vídeos) sem abrir nada.
    function atualizaResumos() {
      const val = id => (document.getElementById(id)?.value || '').trim();
      const chk = id => !!document.getElementById(id)?.checked;
      const ddmm = iso => /^\\d{4}-\\d{2}-\\d{2}$/.test(iso) ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';
      const nVideos = (val('f-youtube') ? 1 : 0) + val('f-youtube-mais').split('\\n').filter(l => l.trim()).length;
      const acesso = { public: 'Público', private: 'Privado', family: 'Familiar', aprovacao: 'Só aprovados' }[val('f-access')] || '';
      const capas = photoList.filter(u => (u || '').trim()).length;
      const resumos = {
        'bf-basico': val('f-slug') ? '/' + val('f-slug') : '',
        'bf-fotos': (val('f-drive') ? 'pasta ligada' : 'falta a pasta do Drive') + ' · ' + capas + (capas === 1 ? ' capa' : ' capas'),
        'bf-video': nVideos ? nVideos + (nVideos === 1 ? ' vídeo' : ' vídeos') : 'nenhum',
        'bf-acesso': acesso + (chk('f-visible') ? '' : ' · oculto') + (chk('f-comingsoon') ? ' · em breve' : '') + (val('f-lancar-em') ? ' · lançamento marcado' : '')
          + (val('f-access') !== 'aprovacao' && (val('f-ctl-senha') || (editingId && /** @type {any} */ (events.find(ev => ev.id === editingId))?.controleSenha && !chk('f-ctl-senha-remover')) || chk('f-ctl-email') || chk('f-ctl-aprov')) ? ' · entrada controlada' : '')
          + (val('f-disp-ate') ? ' · disponível até ' + val('f-disp-ate').slice(8, 10) + '/' + val('f-disp-ate').slice(5, 7) : ''),
        'bf-producao': (STATUS_LABELS[val('f-status')] || '') + (ddmm(val('f-promised')) ? ' · prazo ' + ddmm(val('f-promised')) : ''),
        'bf-pagina': chk('f-alert-active') ? 'aviso de novidade ligado' : '',
        // Álbum (v3.8.1): o que está ligado, num relance.
        'bf-pagos': [chk('f-busca-rosto') ? 'busca pelo rosto' : '', [chk('f-busca-leitura-texto') ? 'palavras e números' : '', chk('f-busca-leitura-coisas') ? 'objetos e cenas' : ''].filter(Boolean).join(' + ')].filter(Boolean).join(' · ') || 'desligados',
        'bf-album': val('f-abertura') ? 'apresentação' : 'desligado',
      };
      document.querySelectorAll('[data-resumo]').forEach(el => { el.textContent = resumos[el.dataset.resumo] || ''; });
    }
    document.getElementById('sheet').addEventListener('input', atualizaResumos);
    document.getElementById('sheet').addEventListener('change', atualizaResumos);
    // Os campos do "Só aprovados" (v6.3.0) só aparecem com ele escolhido.
    function mostraAprovacao() {
      const sim = document.getElementById('f-access').value === 'aprovacao';
      document.getElementById('aprov-campos').hidden = !sim;
      const slug = (document.getElementById('f-slug').value || '').trim();
      document.getElementById('aprov-slug').textContent = slug || 'formatura';
      const link = document.getElementById('aprov-pedidos');
      link.hidden = !(sim && editingId && slug);
      if (slug) link.setAttribute('href', '/acesso/' + encodeURIComponent(slug));
    }
    // Controle de acesso (#136): o que aparece depende do que está ligado.
    function mostraControle() {
      const aprovacaoLegada = document.getElementById('f-access').value === 'aprovacao';
      document.getElementById('ctl-campos').hidden = aprovacaoLegada;
      document.getElementById('ctl-nota-aprov').hidden = !aprovacaoLegada;
      document.getElementById('ctl-lista-box').hidden = !document.getElementById('f-ctl-email').checked;
      const slug = (document.getElementById('f-slug').value || '').trim();
      const link = document.getElementById('ctl-pedidos');
      link.hidden = !(editingId && slug && document.getElementById('f-ctl-aprov').checked);
      if (slug) link.setAttribute('href', '/acesso/' + encodeURIComponent(slug));
      document.getElementById('ctl-encerrar-box').hidden = !editingId;
    }
    document.getElementById('f-access').addEventListener('change', mostraControle);
    document.getElementById('f-ctl-email').addEventListener('change', mostraControle);
    // "Indexar agora" e "Quem saiu da busca" só fazem sentido com a busca ligada
    // (e o primeiro, só num projeto já salvo).
    function mostraIndexar() {
      const rosto = document.getElementById('f-busca-rosto').checked;
      const algum = rosto || document.getElementById('f-busca-leitura-texto').checked || document.getElementById('f-busca-leitura-coisas').checked;
      document.getElementById('rosto-indexar-btn').parentElement.hidden = !(algum && editingId);
      document.getElementById('f-saidas-btn').parentElement.hidden = !rosto;
    }
    ['f-busca-rosto', 'f-busca-leitura-texto', 'f-busca-leitura-coisas'].forEach(i => document.getElementById(i).addEventListener('change', mostraIndexar));
    document.getElementById('f-ctl-aprov').addEventListener('change', mostraControle);
    document.getElementById('f-slug').addEventListener('input', mostraControle);
    // O horário da validade é o de São Paulo, em qualquer aparelho (o Brasil
    // não tem horário de verão desde 2019: -03:00).
    function isoParaSP(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
      return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute;
    }
    function spParaIso(v) {
      if (!v) return '';
      const t = Date.parse(v + ':00-03:00');
      return isNaN(t) ? '' : new Date(t).toISOString();
    }
    // A lista de e-mails do projeto, lida ao abrir o formulário (D1, à parte do
    // evento). Enquanto não chega, o campo fica travado e a lista NÃO vai no
    // envio: salvar não apaga o que não foi lido.
    function carregaListaDoControle(e) {
      const caixa = document.getElementById('f-ctl-emails');
      const estado = document.getElementById('ctl-lista-estado');
      caixa.disabled = false;
      ctlListaPronta = false;
      if (!editingId || !(e && e.slug)) { ctlListaPronta = true; estado.textContent = ''; mostraControle(); return; }
      caixa.disabled = true;
      estado.textContent = 'Lendo a lista…';
      const id = editingId;
      api('GET', '/api/controle/lista?slug=' + encodeURIComponent(e.slug)).then(r => {
        if (editingId !== id) return;
        caixa.value = ctlRecuperada ?? (r.texto || '');
        // A lista chega depois do retrato do formulário: entra nele como a salva,
        // senão abrir e fechar já contava como alteração.
        const retrato = JSON.parse(formSnapshot);
        retrato.ctlEmails = r.texto || '';
        formSnapshot = JSON.stringify(retrato);
        caixa.disabled = false;
        ctlListaPronta = true;
        estado.textContent = r.total ? r.total + (r.total === 1 ? ' item na lista.' : ' itens na lista.') : '';
      }).catch(() => {
        if (editingId !== id) return;
        if (ctlRecuperada !== null) { caixa.disabled = false; ctlListaPronta = true; estado.textContent = ''; return; }
        estado.textContent = 'Não consegui ler a lista agora: ela fica como está se você salvar.';
      });
      mostraControle();
    }
    async function encerraEntradas() {
      const e = events.find(ev => ev.id === editingId);
      if (!e) return;
      const ok = await confirmDialog({
        title: 'Encerrar as entradas de "' + (e.title || e.slug) + '"?',
        message: 'Quem entrou pela senha ou por um código de e-mail precisa entrar de novo. A senha e a lista continuam valendo.',
        confirmLabel: 'Encerrar',
        danger: true,
      });
      if (!ok) return;
      try {
        await api('POST', '/api/controle/encerrar', { slug: e.slug });
        toast('Entradas encerradas.', 'ok');
      } catch (err) {
        toast(err.message || 'Não foi possível encerrar agora.', 'err');
      }
    }
    document.getElementById('f-access').addEventListener('change', mostraAprovacao);
    document.getElementById('f-slug').addEventListener('input', mostraAprovacao);

    // ---- Photo list ----
    function renderPhotoList() {
      const container = document.getElementById('photo-list');
      const addBtn = document.getElementById('btn-add-photo');
      const pasteBtn = document.getElementById('btn-paste-photos');
      if (photoList.length === 0) {
        container.innerHTML = '';
      } else {
        container.innerHTML = photoList.map((url, i) => \`
          <div class="photo-row" id="pr-\${i}">
            <div class="photo-row-inner">
              <span class="photo-num">\${i + 1}</span>
              <input type="url" value="\${esc(url)}" placeholder="URL da foto" aria-label="URL da foto \${i + 1}"
                data-photo-input data-i="\${i}">
              \${i === 0 ? '' : \`<img class="photo-mini" id="pm-\${i}" src="\${esc(url)}" \${url ? 'style="display:block"' : ''} alt="" data-onerror="hide" data-onload="show">\`}
              <button type="button" class="icon-btn danger" data-action="removePhoto" data-i="\${i}" title="Remover" aria-label="Remover foto">
                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
            \${i === 0 ? '<span class="photo-badge">capa da galeria</span>' : ''}
            <span class="photo-badge photo-oculta" id="po-\${i}" \${capaOculta(url) ? '' : 'hidden'}>oculta: não aparece ao público</span>
            \${i === 0 ? \`<img class="photo-cover-preview" id="pcover" src="\${esc(url)}" \${url ? 'style="display:block"' : ''} alt="" data-onerror="hide" data-onload="show">\` : ''}
          </div>\`).join('');
      }
      if (addBtn) addBtn.style.display = photoList.length >= 6 ? 'none' : 'inline-flex';
      if (pasteBtn) pasteBtn.style.display = photoList.length >= 6 ? 'none' : '';
      const driveBtn = document.getElementById('btn-drive-photos');
      if (driveBtn) driveBtn.style.display = photoList.length >= 6 ? 'none' : '';
      // Adicionar, remover e colar fotos são cliques, não 'input': o resumo do
      // bloco recolhido ("2 capas") ficava velho até a próxima digitação.
      atualizaResumos();
    }

    // A capa que o dono ocultou na galeria: o site a pula (comCapasVisiveis, em
    // src/drive.js), e sem este aviso ele não saberia por quê.
    function capaOculta(url) {
      const ev = events.find(x => x.id === editingId);
      return !!ev && Array.isArray(ev.fotosOcultas) && ev.fotosOcultas.some(id => String(url || '').includes(id));
    }

    function addPhotoInput(url) {
      if (photoList.length >= 6) return;
      photoList.push(url || '');
      renderPhotoList();
      setTimeout(() => {
        const inputs = document.querySelectorAll('.photo-row-inner input');
        if (inputs.length) inputs[inputs.length - 1].focus();
      }, 50);
    }

    function removePhotoInput(i) {
      photoList.splice(i, 1);
      // A descrição casa com a foto pela posição: sai junto.
      const alts = document.getElementById('f-photo-alts');
      const linhas = alts.value.split('\\n');
      linhas.splice(i, 1);
      alts.value = linhas.join('\\n');
      renderPhotoList();
    }

    // ---- Bulk photo paste (one link per line) ----
    function openPastePhotos() {
      document.getElementById('paste-photos-box').style.display = '';
      document.getElementById('paste-photos-input').focus();
    }
    function closePastePhotos() {
      document.getElementById('paste-photos-box').style.display = 'none';
      document.getElementById('paste-photos-input').value = '';
    }
    function commitPastePhotos() {
      const raw = document.getElementById('paste-photos-input').value;
      const lines = raw.split('\\n').map(l => l.trim()).filter(Boolean);
      if (!lines.length) { closePastePhotos(); return; }
      const room = 6 - photoList.length;
      if (room <= 0) { toast('Limite de 6 fotos atingido.', 'err'); return; }
      photoList.push(...lines.slice(0, room));
      renderPhotoList();
      closePastePhotos();
      if (lines.length > room) toast('Só ' + room + ' vaga(s) — o restante foi ignorado.', 'err');
      else toast(lines.slice(0, room).length + ' foto(s) adicionada(s).', 'ok');
    }

    function onPhotoInput(i, el) {
      photoList[i] = el.value;
      if (i === 0) updateCoverPreview(el.value);
    }

    function onPhotoBlur(i, el) {
      const converted = convertDriveUrl(el.value.trim());
      photoList[i] = converted;
      el.value = converted;
      const aviso = document.getElementById('po-' + i);
      if (aviso) aviso.hidden = !capaOculta(converted);
      if (i === 0) { updateCoverPreview(converted); return; }
      const mini = document.getElementById('pm-' + i);
      if (mini) { mini.src = converted; mini.style.display = converted ? 'block' : 'none'; }
    }

    function updateCoverPreview(url) {
      const cover = document.getElementById('pcover');
      if (!cover) return;
      const src = convertDriveUrl((url || '').trim());
      if (src) { cover.src = src; cover.style.display = 'block'; }
      else { cover.removeAttribute('src'); cover.style.display = 'none'; }
    }

    function collectPhotos() {
      return photoList.map(u => comHttps(convertDriveUrl(u.trim()))).filter(Boolean);
    }

    function convertDriveUrl(url) {
      if (!url) return '';
      const fileM = url.match(/drive\\.google\\.com\\/file\\/d\\/([\\w-]+)/);
      if (fileM) return 'https://lh3.googleusercontent.com/d/' + fileM[1];
      const openM = url.match(/drive\\.google\\.com\\/open\\?id=([\\w-]+)/);
      if (openM) return 'https://lh3.googleusercontent.com/d/' + openM[1];
      const ucM = url.match(/drive\\.google\\.com\\/uc\\?.*id=([\\w-]+)/);
      if (ucM) return 'https://lh3.googleusercontent.com/d/' + ucM[1];
      return url;
    }

    // A pasta pelo ID: o mesmo link com "?usp=sharing" continua a mesma pasta.
    function pastaDoLink(u) {
      const m = String(u).match(/(?:folders\\/|[?&]id=)([\\w-]{10,})/);
      return m ? m[1] : String(u).trim();
    }

    // Uma ação deste painel (em lote, faixa, pedido) também carimba o projeto:
    // adianta só quem tinha a versão de antes (ver carimba, rota-projetos.js).
    function acompanhaRevs(revs) {
      for (const [id, par] of Object.entries(revs || {})) {
        const ev = events.find(x => x.id === id);
        if (ev && String(ev.updatedAt || '') === par[0]) ev.updatedAt = par[1];
        if (editingId === id && revAberta === par[0]) revAberta = par[1];
      }
    }

    // O servidor apaga o link que não começa com http(s), e o painel dizia
    // "Projeto atualizado!". Endereço colado sem o começo ganha https://; o que
    // nem parece endereço volta como está, para o envio recusar.
    function comHttps(v) {
      const u = String(v || '').trim();
      return !u || /^https?:/i.test(u) || !/^[a-z0-9-]+(\\.[a-z0-9-]+)+([/?#:]|$)/i.test(u) ? u : 'https://' + u;
    }

    // ---- Submit form ----
    // Um envio por vez: o Ctrl+Enter não olha o botão desabilitado.
    let enviando = false;
    async function submitForm() {
      if (enviando) return;
      const slug = document.getElementById('f-slug').value.trim().toLowerCase();
      const title = document.getElementById('f-title').value.trim();
      const drive = document.getElementById('f-drive').value.trim();

      if (!slug || !/^[a-z0-9][a-z0-9\\-]*$/.test(slug)) {
        mostraCampo('f-slug');
        return toast('URL inválida. Use só letras minúsculas, números e hífens.', 'err');
      }
      if (!title) { mostraCampo('f-title'); return toast('O título é obrigatório.', 'err'); }
      if (!drive) { mostraCampo('f-drive'); return toast('O link do Google Drive é obrigatório.', 'err'); }

      if (!editingId) {
        const conflict = events.find(e => e.slug === slug);
        if (conflict) { mostraCampo('f-slug'); return toast('Já existe um projeto com essa URL.', 'err'); }
      }

      // Lançamento marcado: do relógio deste aparelho para ISO (UTC). Data que
      // já passou é engano (o servidor também recusa); para lançar já, há o
      // "Lançar agora…" do menu, que pede confirmação.
      const lancarLocal = document.getElementById('f-lancar-em').value;
      const lancarEmISO = lancarLocal && !isNaN(new Date(lancarLocal).getTime()) ? new Date(lancarLocal).toISOString() : '';
      const evEditado = /** @type {any} */ (editingId ? events.find(ev => ev.id === editingId) : null);
      const lancarOriginal = evEditado && evEditado.lancarEm ? String(evEditado.lancarEm) : '';
      if (lancarEmISO && Date.parse(lancarEmISO) <= Date.now() && lancarEmISO !== lancarOriginal) {
        mostraCampo('f-lancar-em');
        return toast('A data de lançamento já passou. Para lançar agora, use o menu ⋯ → Lançar agora…', 'err');
      }

      const senhaPrevia = document.getElementById('f-previa-senha').value.trim();
      if (senhaPrevia && senhaPrevia.length < 6) {
        mostraCampo('f-previa-senha');
        return toast('A senha da prévia precisa ter pelo menos 6 caracteres.', 'err');
      }
      const senhaControle = document.getElementById('f-ctl-senha').value.trim();
      if (senhaControle && senhaControle.length < 6) {
        mostraCampo('f-ctl-senha');
        return toast('A senha de entrada precisa ter pelo menos 6 caracteres.', 'err');
      }
      const senhaEditora = document.getElementById('f-editora-senha').value.trim();
      if (senhaEditora && senhaEditora.length < 8) {
        mostraCampo('f-editora-senha');
        return toast('A senha da editora precisa ter pelo menos 8 caracteres.', 'err');
      }

      const links = {};
      for (const [id, nome] of [['f-drive-ig', 'O link do Drive para o Instagram'], ['f-drive-videos', 'O link do Drive dos vídeos'], ['f-purl', 'O link extra do projeto']]) {
        links[id] = comHttps(document.getElementById(id).value);
        if (links[id] && !safeUrl(links[id])) { mostraCampo(id); return toast(nome + ' não é um endereço válido. Cole o link inteiro, começando com https://', 'err'); }
      }
      const photos = collectPhotos();
      const fotoRuim = photoList.findIndex(u => u.trim() && !safeUrl(comHttps(convertDriveUrl(u.trim()))));
      if (fotoRuim >= 0) {
        mostraCampo('f-photo-alts');
        const campo = document.querySelector('[data-photo-input][data-i="' + fotoRuim + '"]');
        if (campo) campo.focus();
        return toast('O link da foto ' + (fotoRuim + 1) + ' não é um endereço válido. Cole o link inteiro, começando com https://', 'err');
      }
      const body = {
        slug,
        title,
        longDescription: document.getElementById('f-long').value.trim(),
        photos,
        photoAlts: document.getElementById('f-photo-alts').value.split('\\n').slice(0, 6).map(t => t.trim().slice(0, 140)),
        thumbnailUrl: photos[0] || '',
        driveUrl: drive,
        driveUrlInstagram: links['f-drive-ig'],
        galeriaCreditos: document.getElementById('f-creditos').value,
        galeriaAjusteHorario: document.getElementById('f-ajuste').value,
        galeriaOrdem: document.getElementById('f-ordem').value,
        tagsTopo: document.getElementById('f-tags-topo').value,
        galeriaAbertura: document.getElementById('f-abertura').value,
        galeriaEstilo: document.getElementById('f-estilo').value,
        galeriaRecado: document.getElementById('f-recado').value,
        pixChave: document.getElementById('f-pix-chave').value,
        pixNome: document.getElementById('f-pix-nome').value,
        pixCidade: document.getElementById('f-pix-cidade').value,
        nomesAmigaveis: document.getElementById('f-nomes-amigaveis').checked,
        galeriaCapitulos: document.getElementById('f-galeria-capitulos').checked,
        buscaRosto: document.getElementById('f-busca-rosto').checked,
        buscaLeituras: [
          document.getElementById('f-busca-leitura-texto').checked && 'texto',
          document.getElementById('f-busca-leitura-coisas').checked && 'coisas',
        ].filter(Boolean),
        buscaTexto: document.getElementById('f-busca-leitura-texto').checked || document.getElementById('f-busca-leitura-coisas').checked,
        destaqueMaximo: document.getElementById('f-destaque-maximo').checked,
        galeriaAtualizacaoAuto: document.getElementById('f-galeria-auto').checked,
        galeriaPeriodo: Number(document.getElementById('f-galeria-periodo').value) || 600,
        driveUrlVideos: links['f-drive-videos'],
        youtubeId: document.getElementById('f-youtube').value.trim(),
        youtubeMais: document.getElementById('f-youtube-mais').value.split('\\n').map(s => s.trim()).filter(Boolean),
        date: document.getElementById('f-date').value,
        eventCredits: document.getElementById('f-credits').value.trim(),
        projectUrl: links['f-purl'],
        promisedDate: document.getElementById('f-promised').value,
        visible: document.getElementById('f-visible').checked,
        comingSoon: document.getElementById('f-comingsoon').checked,
        lancarEm: lancarEmISO,
        previaSenhaNova: document.getElementById('f-previa-senha').value,
        previaRemover: document.getElementById('f-previa-remover').checked,
        editoraSenhaNova: document.getElementById('f-editora-senha').value,
        editoraRemover: document.getElementById('f-editora-remover').checked,
        lancarContagem: document.getElementById('f-lancar-contagem').checked,
        // Controle de acesso (#136) e validade (#441). A lista de e-mails só vai
        // quando foi lida (ou o projeto é novo): senão salvar apagaria a lista.
        controleSenhaNova: senhaControle,
        controleSenhaRemover: document.getElementById('f-ctl-senha-remover').checked,
        controleEmail: document.getElementById('f-ctl-email').checked,
        controleAprovacao: document.getElementById('f-ctl-aprov').checked,
        controleDias: Number(document.getElementById('f-ctl-dias').value) || 30,
        controleEmails: ctlListaPronta ? document.getElementById('f-ctl-emails').value : undefined,
        disponivelAte: spParaIso(document.getElementById('f-disp-ate').value),
        status: document.getElementById('f-status').value,
        accessType: document.getElementById('f-access').value,
        // Só aprovados (v6.3.0). Nos outros tipos o servidor guarda, mas não usa.
        albumPai: document.getElementById('f-access').value === 'aprovacao' ? document.getElementById('f-album-pai').value : '',
        aparelhosPorPessoa: Number(document.getElementById('f-aparelhos').value) || 2,
        cartaoNoAlbum: document.getElementById('f-cartao-album').checked,
        category: document.getElementById('f-category').value,
        internalNotes: document.getElementById('f-notes').value,
        photosAlert: (() => {
          const nowActive = document.getElementById('f-alert-active').checked;
          const wasActive = document.getElementById('f-alert-active').dataset.wasActive === '1';
          const existingAddedAt = editingId ? events.find(ev => ev.id === editingId)?.photosAlert?.addedAt : null;
          return {
            active: nowActive,
            addedAt: nowActive ? (wasActive && existingAddedAt ? existingAddedAt : new Date().toISOString()) : null,
            expiresAfterHours: parseInt(document.getElementById('f-alert-expires').value) || 0,
            kind: document.getElementById('f-alert-kind').value === 'videos' ? 'videos' : 'fotos',
          };
        })(),
      };

      // Campos do álbum só seguem quando o formulário os mostrou. Escondido
      // não é apagado: omitido, o servidor mantém o valor salvo.
      if (!formAlbum) for (const k of ALBUM_CAMPOS) delete (/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (body)))[k];

      // A cópia leva as fotos ocultas enquanto a pasta for a da origem: sem
      // isso, a foto escondida voltava ao público no endereço novo.
      if (!editingId && copiaDe && pastaDoLink(drive) === pastaDoLink(copiaDe.drive)) body.fotosOcultas = copiaDe.fotosOcultas;

      if (editingId) body.updatedAt = revAberta;

      const btn = document.getElementById('submit-btn');
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner" aria-hidden="true"></span>Salvando…';

      let saved = null;
      // Lidos ANTES do envio: o formulário pode já ser de outro projeto na volta.
      const id = editingId, abertura = aberturas;
      enviando = true;
      try {
        if (id) {
          saved = await api('PUT', '/api/events/' + id, body);
          events = events.map(e => e.id === id ? saved : e);
          toast('Projeto atualizado! O site mostra em até 1 min.', 'ok');
        } else {
          saved = await api('POST', '/api/events', body);
          events.push(saved);
          toast('Projeto adicionado! O site mostra em até 1 min.', 'ok');
        }
        renderEventList();
        // Só fecha o formulário que foi enviado: quem abriu outro durante o envio não o perde.
        if (abertura === aberturas) closeForm(true);
        // O que o servidor recusa vira vazio. Salvar em silêncio deixaria o dono
        // achando que o vídeo, a chave ou o lançamento estão valendo.
        const recusas = [];
        if (body.youtubeId && !saved.youtubeId) recusas.push('o link do YouTube não foi reconhecido, o vídeo não vai aparecer');
        else if (Array.isArray(body.youtubeMais) && (saved.youtubeMais || []).length < Math.min(body.youtubeMais.length, 5)) recusas.push('algum link em "Mais vídeos" não foi reconhecido (ou repetiu)');
        if (String(body.pixChave || '').trim() && !saved.pixChave) recusas.push('a chave Pix não foi aceita (CPF não vale), o apoio não vai aparecer');
        // Data que já passou o servidor zera de propósito (projeto já lançado).
        if (body.lancarEm && Date.parse(body.lancarEm) > Date.now() && !saved.lancarEm) recusas.push('a data de lançamento está longe demais, o projeto não vai lançar sozinho');
        if (recusas.length) toast('Salvo, mas ' + recusas.join('; ') + '. Confira no formulário.', 'err');
      } catch(err) {
        toast(err.message || 'Erro ao salvar.', 'err');
      } finally {
        enviando = false;
        btn.disabled = false;
        btn.textContent = 'Salvar';
      }
    }

    // ---- Themed confirm dialog ----
    // opts.typeToConfirm: when set, the OK button starts disabled and only
    // enables once the visitor types this exact string (trimmed, case-insensitive)
    // into an inline input — used for delete/restore/mass-apply actions where a
    // plain Confirm/Cancel isn't enough friction.
    function confirmDialog(opts) {
      opts = opts || {};
      const title = opts.title || 'Confirmar';
      const message = opts.message || '';
      const confirmLabel = opts.confirmLabel || 'Confirmar';
      const danger = !!opts.danger;
      const cancelLabel = opts.cancelLabel || 'Cancelar';
      const typeToConfirm = opts.typeToConfirm || '';
      return new Promise(function(resolve) {
        const prev = document.activeElement;
        const overlay = document.createElement('div');
        overlay.className = 'overlay open';
        overlay.style.alignItems = 'center';
        overlay.innerHTML =
          '<div class="confirm-sheet" role="dialog" aria-modal="true" aria-labelledby="confirm-title">' +
            '<div class="confirm-body">' +
              '<h3 id="confirm-title">' + esc(title) + '</h3>' +
              (message ? '<p>' + esc(message) + '</p>' : '') +
              (typeToConfirm
                ? '<label class="confirm-type-label">Digite <strong>' + esc(typeToConfirm) + '</strong> para confirmar:' +
                  '<input type="text" class="confirm-type-input" autocomplete="off"></label>'
                : '') +
            '</div>' +
            '<div class="confirm-foot">' +
              '<button type="button" class="confirm-cancel">' + esc(cancelLabel) + '</button>' +
              '<button type="button" class="confirm-ok' + (danger ? ' danger' : '') + '"' + (typeToConfirm ? ' disabled' : '') + '>' + esc(confirmLabel) + '</button>' +
            '</div>' +
          '</div>';
        document.body.appendChild(overlay);
        // Tudo atrás do diálogo fica "inert" — a página e, se estiver aberta, a
        // folha do formulário (o "Descartar alterações?" abre por cima dela).
        // Ao fechar, cada um volta ao que era.
        const atras = [document.getElementById('app'), document.getElementById('overlay')];
        const eraInerte = atras.map(el => !!el && el.inert);
        atras.forEach(el => { if (el) el.inert = true; });
        const okBtn = overlay.querySelector('.confirm-ok');
        const cancelBtn = overlay.querySelector('.confirm-cancel');
        const typeInput = overlay.querySelector('.confirm-type-input');
        function done(val) {
          document.removeEventListener('keydown', onKey, true);
          atras.forEach((el, i) => { if (el) el.inert = eraInerte[i]; });
          overlay.remove();
          if (prev && typeof prev.focus === 'function') { try { prev.focus(); } catch (e) {} }
          resolve(val);
        }
        if (typeInput) {
          typeInput.addEventListener('input', () => {
            okBtn.disabled = typeInput.value.trim().toLowerCase() !== typeToConfirm.trim().toLowerCase();
          });
        }
        function onKey(e) {
          if (e.key === 'Escape') { e.preventDefault(); done(false); }
          else if (e.key === 'Tab') {
            const f = typeInput ? [typeInput, cancelBtn, okBtn] : [cancelBtn, okBtn];
            const idx = f.indexOf(document.activeElement);
            e.preventDefault();
            const next = e.shiftKey ? (idx <= 0 ? f.length - 1 : idx - 1) : (idx === f.length - 1 ? 0 : idx + 1);
            f[next].focus();
          // Com o foco em "Cancelar", Enter cancela: antes confirmava, e apagava.
          } else if (e.key === 'Enter' && document.activeElement === cancelBtn) { e.preventDefault(); done(false); }
          else if (e.key === 'Enter' && !okBtn.disabled) { e.preventDefault(); done(true); }
        }
        okBtn.addEventListener('click', () => done(true));
        cancelBtn.addEventListener('click', () => done(false));
        overlay.addEventListener('click', (e) => { if (e.target === overlay) done(false); });
        document.addEventListener('keydown', onKey, true);
        // O que apaga ou descarta começa no lado seguro.
        setTimeout(() => (typeInput || (danger ? cancelBtn : okBtn)).focus(), 30);
      });
    }

    // ---- QR code do projeto (#251) ----
    // A matriz vem do servidor (GET /api/qr, src/qr.js); aqui só se desenha e
    // se baixa — PNG em alta resolução (canvas) e SVG (vetorial), os dois com o
    // título embaixo. O leitor tem de receber a margem de 4 módulos: ela está
    // dentro da imagem (wm = n + 8).
    function quebraTituloQr(texto, maxChars) {
      const linhas = [];
      let atual = '';
      String(texto).split(' ').forEach(function(p) {
        if (atual && (atual + ' ' + p).length > maxChars) { linhas.push(atual); atual = p; }
        else atual = atual ? atual + ' ' + p : p;
      });
      if (atual) linhas.push(atual);
      return linhas;
    }
    function geometriaQr(qr, titulo) {
      const wm = qr.n + 8;
      const fs = wm / 20;
      const linhas = quebraTituloQr(titulo, Math.floor(wm * 0.92 / (fs * 0.55)));
      return { wm: wm, fs: fs, linhas: linhas, hm: wm + fs * 0.4 + fs * 1.3 * linhas.length + fs * 0.4 };
    }
    function baselineQr(g, i) { return g.wm + g.fs * 0.4 + g.fs * (0.95 + 1.3 * i); }
    function desenhaQr(canvas, qr, titulo, alvoPx) {
      const g = geometriaQr(qr, titulo);
      const s = Math.max(2, Math.floor(alvoPx / g.wm));
      canvas.width = g.wm * s;
      canvas.height = Math.ceil(g.hm * s);
      const c = canvas.getContext('2d');
      c.fillStyle = '#fff';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = '#000';
      qr.linhas.forEach(function(linha, y) {
        for (let x = 0; x < linha.length; x++) if (linha.charAt(x) === '1') c.fillRect((x + 4) * s, (y + 4) * s, s, s);
      });
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      g.linhas.forEach(function(t, i) {
        let px = g.fs * s;
        c.font = '600 ' + px + 'px Arial, Helvetica, sans-serif';
        const larg = c.measureText(t).width;
        if (larg > canvas.width * 0.94) { px = px * canvas.width * 0.94 / larg; c.font = '600 ' + px + 'px Arial, Helvetica, sans-serif'; }
        c.fillText(t, canvas.width / 2, baselineQr(g, i) * s);
      });
    }
    function svgDoQr(qr, titulo) {
      const g = geometriaQr(qr, titulo);
      let d = '';
      qr.linhas.forEach(function(linha, y) {
        let x = 0;
        while (x < linha.length) {
          if (linha.charAt(x) === '1') {
            let f = x;
            while (f < linha.length && linha.charAt(f) === '1') f++;
            d += 'M' + (x + 4) + ' ' + (y + 4) + 'h' + (f - x) + 'v1h-' + (f - x) + 'z';
            x = f;
          } else x++;
        }
      });
      const hm = Math.ceil(g.hm * 100) / 100;
      const textos = g.linhas.map(function(t, i) {
        return '<text x="' + (g.wm / 2) + '" y="' + baselineQr(g, i).toFixed(2) + '" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="600" font-size="' + g.fs.toFixed(3) + '" fill="#000">' + esc(t) + '</text>';
      }).join('');
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + g.wm + ' ' + hm + '" width="' + (g.wm * 20) + '" height="' + Math.ceil(hm * 20) + '">'
        + '<title>' + esc(titulo) + '</title><rect width="100%" height="100%" fill="#fff"/>'
        + '<path d="' + d + '" fill="#000" shape-rendering="crispEdges"/>' + textos + '</svg>';
    }
    function baixaArquivoQr(blob, nome) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = nome;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function() { URL.revokeObjectURL(a.href); }, 4000);
    }
    async function abreQr(id, abridor) {
      const ev = events.find(function(x) { return x.id === id; });
      if (!ev) return;
      const prev = abridor || document.activeElement;
      const overlay = document.createElement('div');
      overlay.className = 'overlay open';
      overlay.style.alignItems = 'center';
      overlay.innerHTML =
        '<div class="confirm-sheet qr-sheet" role="dialog" aria-modal="true" aria-labelledby="qr-titulo">' +
          '<div class="confirm-body">' +
            '<h3 id="qr-titulo">QR code — ' + esc(ev.title || ev.slug) + '</h3>' +
            '<p id="qr-aviso" role="status" aria-live="polite"><span class="spinner spinner-claro" aria-hidden="true"></span>Gerando o QR code…</p>' +
            '<label class="qr-seletor" id="qr-seletor" hidden>Qual link<select id="qr-alvo"></select></label>' +
            '<canvas class="qr-tela" id="qr-tela" hidden role="img" aria-label="QR code"></canvas>' +
            '<div class="qr-url" id="qr-url"></div>' +
          '</div>' +
          '<div class="confirm-foot">' +
            '<button type="button" class="confirm-cancel" id="qr-fechar">Fechar</button>' +
            '<button type="button" class="confirm-cancel" id="qr-svg" disabled>Baixar SVG</button>' +
            '<button type="button" class="confirm-ok" id="qr-png" disabled>Baixar PNG</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(overlay);
      const atras = [document.getElementById('app'), document.getElementById('overlay')];
      const eraInerte = atras.map(function(el) { return !!el && el.inert; });
      atras.forEach(function(el) { if (el) el.inert = true; });
      const q = function(sel) { return overlay.querySelector(sel); };
      let atual = null;
      let capAtual = '';
      function fecha() {
        document.removeEventListener('keydown', onKey, true);
        atras.forEach(function(el, i) { if (el) el.inert = eraInerte[i]; });
        overlay.remove();
        if (prev && typeof prev.focus === 'function') { try { prev.focus(); } catch (e) {} }
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); fecha(); }
        else if (e.key === 'Tab') {
          const f = Array.prototype.filter.call(overlay.querySelectorAll('select, button'), function(el) { return !el.disabled && !el.hidden && !(el.closest('[hidden]')); });
          if (!f.length) return;
          const idx = f.indexOf(document.activeElement);
          e.preventDefault();
          f[e.shiftKey ? (idx <= 0 ? f.length - 1 : idx - 1) : (idx === f.length - 1 ? 0 : idx + 1)].focus();
        }
      }
      document.addEventListener('keydown', onKey, true);
      overlay.addEventListener('click', function(e) { if (e.target === overlay) fecha(); });
      q('#qr-fechar').addEventListener('click', fecha);
      q('#qr-png').addEventListener('click', function() {
        if (!atual) return;
        const tela = document.createElement('canvas');
        desenhaQr(tela, atual, atual.titulo, 1800);
        tela.toBlob(function(blob) { if (blob) baixaArquivoQr(blob, 'qr-' + ev.slug + (capAtual ? '-' + capAtual : '') + '.png'); }, 'image/png');
      });
      q('#qr-svg').addEventListener('click', function() {
        if (!atual) return;
        baixaArquivoQr(new Blob([svgDoQr(atual, atual.titulo)], { type: 'image/svg+xml' }), 'qr-' + ev.slug + (capAtual ? '-' + capAtual : '') + '.svg');
      });
      // Trocar de capítulo depressa: só a resposta do último pedido vale.
      let ultimo = 0;
      async function carrega(cap) {
        const meu = ++ultimo;
        q('#qr-png').disabled = true;
        q('#qr-svg').disabled = true;
        try {
          const r = await api('GET', '/api/qr?slug=' + encodeURIComponent(ev.slug) + (cap ? '&cap=' + encodeURIComponent(cap) : ''));
          if (meu !== ultimo) return null;
          atual = r;
          capAtual = cap;
          const tela = q('#qr-tela');
          tela.hidden = false;
          desenhaQr(tela, r, r.titulo, 320);
          tela.style.width = Math.min(tela.width, 320) + 'px';
          tela.setAttribute('aria-label', 'QR code de ' + r.titulo);
          q('#qr-url').textContent = r.url;
          q('#qr-aviso').textContent = r.destino === 'projeto' ? 'Este projeto ainda não tem pasta do Drive: o QR leva à página do projeto.'
            : r.destino === 'indice' ? 'O QR leva ao índice de eventos do projeto.' : r.destino === 'capitulo' ? 'O QR leva direto a este evento.' : 'O QR leva à galeria do projeto.';
          q('#qr-png').disabled = false;
          q('#qr-svg').disabled = false;
          return r;
        } catch (err) {
          if (meu !== ultimo) return null;
          q('#qr-aviso').textContent = 'Não foi possível gerar o QR code: ' + err.message;
          return null;
        }
      }
      const r0 = await carrega('');
      if (r0 && r0.capitulos && r0.capitulos.length) {
        const sel = q('#qr-alvo');
        const base = document.createElement('option');
        base.value = '';
        base.textContent = 'Índice de todos os eventos';
        sel.appendChild(base);
        r0.capitulos.forEach(function(c) {
          const o = document.createElement('option');
          o.value = c.slug;
          o.textContent = c.nome;
          sel.appendChild(o);
        });
        q('#qr-seletor').hidden = false;
        sel.addEventListener('change', function() { carrega(sel.value); });
      }
      setTimeout(function() { (q('#qr-png').disabled ? q('#qr-fechar') : q('#qr-png')).focus(); }, 30);
    }

    // ---- Botões de projeto fora do menu "⋯" (Entre Nós e os links do álbum) ----
    // Pastas e QR abrem as janelas do projeto; os outros abrem a tela de edição
    // já na aba certa (as fotos apagadas e quem saiu da busca moram lá, ligadas
    // ao projeto aberto).
    document.addEventListener('click', function(ev) {
      const b = ev.target.closest('[data-atalho]');
      if (!b) return;
      const id = b.dataset.id;
      const acao = b.dataset.atalho;
      if (acao === 'pastas') abrePastas(id, b);
      else if (acao === 'qr') abreQr(id, b);
      else if (acao === 'editar') { openForm(id); irParaBloco('bf-album', true); }
      else if (acao === 'apagadas') { openForm(id); irParaBloco('bf-galeria', true); carregaApagadas(document.getElementById('f-apagadas-btn')); }
      else if (acao === 'saidas') { openForm(id); irParaBloco('bf-pagos', true); carregaSaidas(document.getElementById('f-saidas-btn')); }
    });

    // A janela de leitura do Drive: o resto do painel fica inerte, Esc e o
    // toque fora fecham, Tab não sai dela e o foco volta para quem abriu.
    // Usada por "Pastas e links" e por "Escolher do Drive".
    function abreFolha(classe, titulo, lendo, abridor) {
      const prev = abridor || document.activeElement;
      const overlay = document.createElement('div');
      overlay.className = 'overlay open';
      overlay.style.alignItems = 'center';
      overlay.innerHTML =
        '<div class="confirm-sheet pa-sheet" role="dialog" aria-modal="true" aria-labelledby="pa-titulo">' +
          '<div class="confirm-body">' +
            '<h3 id="pa-titulo"></h3>' +
            '<p id="pa-aviso" role="status" aria-live="polite"><span class="spinner spinner-claro" aria-hidden="true"></span><span></span></p>' +
            '<div id="pa-corpo"></div>' +
          '</div>' +
          '<div class="confirm-foot">' +
            '<button type="button" class="confirm-cancel" id="pa-fechar">Fechar</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(overlay);
      const q = function(sel) { return overlay.querySelector(sel); };
      if (classe) q('.confirm-sheet').classList.add(classe);
      q('#pa-titulo').textContent = titulo;
      q('#pa-aviso').lastChild.textContent = lendo;
      const atras = [document.getElementById('app'), document.getElementById('overlay')];
      const eraInerte = atras.map(function(el) { return !!el && el.inert; });
      atras.forEach(function(el) { if (el) el.inert = true; });
      function fecha() {
        document.removeEventListener('keydown', onKey, true);
        atras.forEach(function(el, i) { if (el) el.inert = eraInerte[i]; });
        overlay.remove();
        if (prev && typeof prev.focus === 'function') { try { prev.focus(); } catch (e) {} }
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); fecha(); }
        else if (e.key === 'Tab') {
          // O que está dentro de um "ver mais" fechado não recebe foco: só o título dele.
          const f = Array.prototype.filter.call(overlay.querySelectorAll('a, button, select, input, textarea, summary'), function(el) {
            const dobra = el.closest('details:not([open])');
            return !el.disabled && !el.closest('[hidden]') && (!dobra || el.parentElement === dobra);
          });
          if (!f.length) return;
          const idx = f.indexOf(document.activeElement);
          e.preventDefault();
          f[e.shiftKey ? (idx <= 0 ? f.length - 1 : idx - 1) : (idx === f.length - 1 ? 0 : idx + 1)].focus();
        }
      }
      document.addEventListener('keydown', onKey, true);
      overlay.addEventListener('click', function(e) { if (e.target === overlay) fecha(); });
      q('#pa-fechar').addEventListener('click', fecha);
      setTimeout(function() { const b = q('#pa-fechar'); if (b) b.focus(); }, 30);
      return { q: q, fecha: fecha, aberta: function() { return overlay.isConnected; } };
    }

    // ---- Escolher as capas do Drive (#217) ----
    // As miniaturas saem de /f/ (a cópia do site), e o que vai para o campo é o
    // MESMO endereço que convertDriveUrl() monta de um link colado: nada muda
    // no que é gravado. Tocar marca, tocar de novo desmarca; "Usar" acrescenta
    // no fim da lista, sem apagar as capas que já estão lá.
    async function escolheDoDrive(abridor) {
      const ev = events.find(function(x) { return x.id === editingId; });
      if (!ev || !ev.driveUrl) return toast('Salve o projeto com a pasta do Drive primeiro.', 'err');
      if (document.getElementById('f-drive').value.trim() !== ev.driveUrl) return toast('A pasta do Drive mudou. Salve o projeto antes de escolher as fotos.', 'err');
      const vagas = 6 - photoList.filter(function(u) { return (u || '').trim(); }).length;
      if (vagas <= 0) return toast('Limite de 6 fotos atingido.', 'err');
      const folha = abreFolha('ed-sheet', 'Escolher capas: ' + (ev.title || ev.slug), 'Lendo as fotos…', abridor);
      const q = folha.q;
      const aviso = function(t) { q('#pa-aviso').textContent = t; };
      const corpo = q('#pa-corpo');
      const usar = document.createElement('button');
      usar.type = 'button';
      usar.className = 'confirm-ok';
      usar.disabled = true;
      q('.confirm-foot').appendChild(usar);
      let marcadas = [];
      let pedido = 0;
      const endereco = function(id) { return 'https://lh3.googleusercontent.com/d/' + id; };
      function pinta() {
        usar.disabled = !marcadas.length;
        usar.textContent = marcadas.length ? 'Usar ' + marcadas.length + (marcadas.length === 1 ? ' foto' : ' fotos') : 'Usar';
        corpo.querySelectorAll('.ed-foto').forEach(function(b) {
          const i = marcadas.indexOf(b.dataset.id);
          b.setAttribute('aria-pressed', i >= 0 ? 'true' : 'false');
          b.dataset.n = i >= 0 ? String(i + 1) : '';
        });
      }
      const grade = document.createElement('div');
      grade.className = 'ed-grade';
      const mais = document.createElement('button');
      mais.type = 'button';
      mais.className = 'btn-sm ed-mais';
      mais.textContent = 'Mostrar mais';
      mais.hidden = true;
      let cap = '', proximo = 0;
      async function carrega() {
        const meu = ++pedido;
        mais.disabled = true;
        let r;
        try {
          r = await api('GET', '/api/pasta-fotos?slug=' + encodeURIComponent(ev.slug) + (cap ? '&cap=' + encodeURIComponent(cap) : '') + '&de=' + proximo);
        } catch (err) {
          if (meu === pedido && folha.aberta()) { mais.disabled = false; aviso('Não foi possível carregar: ' + err.message); }
          return null;
        }
        // Trocou de capítulo (ou fechou) enquanto esta resposta vinha: não é mais dela.
        if (meu !== pedido || !folha.aberta()) return null;
        mais.disabled = false;
        const jaTem = photoList.map(convertDriveUrl);
        r.fotos.forEach(function(f, i) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ed-foto';
          b.dataset.id = f.id;
          b.disabled = jaTem.indexOf(endereco(f.id)) >= 0;
          b.setAttribute('aria-label', 'Foto ' + (proximo + i + 1) + (f.nome ? ', ' + f.nome : '') + (b.disabled ? ', já é capa' : ''));
          const img = document.createElement('img');
          img.loading = 'lazy';
          img.decoding = 'async';
          img.alt = '';
          img.src = '/f/' + encodeURIComponent(f.id) + '/400' + (f.k ? '?k=' + encodeURIComponent(f.k) : '');
          b.appendChild(img);
          grade.appendChild(b);
        });
        proximo = r.proximo;
        mais.hidden = proximo === null;
        pinta();
        if (r.total) aviso(r.total + (r.total === 1 ? ' foto' : ' fotos') + '. Toque para marcar, na ordem em que devem aparecer. Cabem mais ' + vagas + '.');
        else aviso(r.caps.length && !cap ? 'Escolha um capítulo.' : 'Não há fotos aqui.');
        return r;
      }
      grade.addEventListener('click', function(e) {
        const b = e.target.closest('.ed-foto');
        if (!b || b.disabled) return;
        const i = marcadas.indexOf(b.dataset.id);
        if (i >= 0) marcadas.splice(i, 1);
        else if (marcadas.length >= vagas) { aviso('Só cabem mais ' + vagas + '. Desmarque uma para trocar.'); return; }
        else marcadas.push(b.dataset.id);
        pinta();
      });
      mais.addEventListener('click', carrega);
      usar.addEventListener('click', function() {
        photoList = photoList.filter(function(u) { return (u || '').trim(); }).concat(marcadas.map(endereco));
        folha.fecha();
        renderPhotoList();
        toast(marcadas.length + (marcadas.length === 1 ? ' foto adicionada.' : ' fotos adicionadas.') + ' Falta salvar o projeto.', 'ok');
      });
      pinta();
      corpo.appendChild(grade);
      corpo.appendChild(mais);
      const primeira = await carrega();
      if (primeira && primeira.caps.length) {
        const sel = document.createElement('select');
        sel.setAttribute('aria-label', 'Capítulo');
        [{ nome: 'Escolha o capítulo…', slug: '' }].concat(primeira.caps).forEach(function(c) {
          const o = document.createElement('option');
          o.value = c.slug;
          o.textContent = c.nome;
          sel.appendChild(o);
        });
        sel.addEventListener('change', function() {
          cap = sel.value; proximo = 0; grade.textContent = ''; mais.hidden = true;
          if (cap) { aviso('Lendo as fotos…'); carrega(); } else { pedido++; aviso('Escolha um capítulo.'); }
        });
        corpo.insertBefore(sel, grade);
      }
    }

    // ---- Pastas e links do projeto (v6.4.0) ----
    // A árvore vem de /api/pastas (lida no Drive na hora). Tudo é montado com
    // createElement/textContent: o nome das pastas vem do Drive.
    async function abrePastas(id, abridor) {
      const ev = events.find(function(x) { return x.id === id; });
      if (!ev) return;
      const folha = abreFolha('', 'Pastas e links: ' + (ev.title || ev.slug), 'Lendo as pastas no Drive…', abridor);
      const q = folha.q;
      function el(tag, cls, texto) {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (texto) n.textContent = texto;
        return n;
      }
      function link(texto, url) {
        const u = String(url || '');
        if (u.indexOf('https://') !== 0 && u.charAt(0) !== '/') return el('span', '', texto);
        const a = el('a', '', texto);
        a.href = u;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        return a;
      }
      let r;
      try {
        r = await api('GET', '/api/pastas?slug=' + encodeURIComponent(ev.slug));
      } catch (err) {
        q('#pa-aviso').textContent = 'Não foi possível carregar: ' + err.message;
        return;
      }
      const corpo = q('#pa-corpo');
      q('#pa-aviso').textContent = '';
      if (r.aprovacao) corpo.appendChild(el('p', 'pa-alerta', 'Os links do Drive não vão para a turma nem para grupo nenhum: quem tem o link vê as fotos sem passar pela aprovação.'));
      if (r.site && r.site.length) {
        corpo.appendChild(el('p', 'pa-sec', 'No site'));
        const ul = el('ul', 'pa-lista');
        r.site.forEach(function(s) { const li = el('li'); li.appendChild(link(s.rotulo, s.url)); ul.appendChild(li); });
        corpo.appendChild(ul);
      }
      corpo.appendChild(el('p', 'pa-sec', 'No Drive'));
      if (!r.raiz) {
        corpo.appendChild(el('p', 'pa-nota', 'Este projeto ainda não tem pasta do Drive.'));
      } else {
        const ul = el('ul', 'pa-lista');
        const topo = el('li');
        topo.appendChild(link('Pasta do projeto', r.raiz));
        ul.appendChild(topo);
        (r.itens || []).forEach(function(p) {
          const li = el('li');
          li.appendChild(link(p.nome, p.url));
          if (p.filhas && p.filhas.length) {
            const sub = el('ul', 'pa-filhas');
            p.filhas.forEach(function(f) { const x = el('li'); x.appendChild(link(f.nome, f.url)); sub.appendChild(x); });
            li.appendChild(sub);
          } else if (p.falhou) {
            li.appendChild(el('p', 'pa-nota', 'O Drive não abriu esta pasta agora.'));
          }
          ul.appendChild(li);
        });
        (r.outras || []).forEach(function(o) { const li = el('li'); li.appendChild(link(o.rotulo, o.url)); ul.appendChild(li); });
        corpo.appendChild(ul);
        if (r.soltas) corpo.appendChild(el('p', 'pa-alerta', (r.soltasMais ? 'Pelo menos ' : '') + (r.soltas === 1 ? '1 foto ou vídeo está solto' : r.soltas + ' fotos ou vídeos estão soltos') + ' na pasta do projeto, fora das subpastas, e não aparece' + (r.soltas === 1 ? '' : 'm') + ' no site. Mova para a subpasta do evento.'));
        if (r.erro) corpo.appendChild(el('p', 'pa-nota', 'O Drive não respondeu agora, então só a pasta do projeto aparece. ' + r.erro));
        else if (r.truncada) corpo.appendChild(el('p', 'pa-nota', 'A lista foi cortada aqui: o resto está dentro da pasta do projeto.'));
      }
    }

    // ---- Row action helpers ----
    function setRowBusy(id, busy) {
      const row = document.getElementById('evt-' + id);
      if (!row) return;
      row.querySelectorAll('.evt-actions button').forEach(b => { b.disabled = busy; });
    }

    // ---- Duplicate ----
    // Abre o "novo projeto" preenchido. A cópia nasce oculta, sem senha e sem o
    // que custa ou publica sozinho: nada disso se herda calado. A URL fica vazia.
    function duplicateEvent(id) {
      const e = events.find(ev => ev.id === id);
      if (!e) return;
      openForm(null, {
        ...e, title: e.title + ' (cópia)', slug: '', visible: false, pinned: false, promisedDate: '',
        previaSenha: '', editoraSenha: '', controleSenha: '',
        buscaRosto: false, buscaTexto: false, buscaLeituras: [], destaqueMaximo: false, lancarEm: '', lancarContagem: false,
      });
      toast('A cópia nasce oculta e sem senha, com busca pelo rosto, leituras, lançamento marcado e destaque máximo desligados. As fotos ocultas continuam ocultas se a pasta for a mesma.' + (e.controleEmail ? ' A lista de e-mails autorizados não vai junto: preencha antes de publicar.' : ''), 'ok');
    }

    // ---- Delete ----
    async function deleteEvent(id) {
      const e = events.find(ev => ev.id === id);
      if (!e) return;
      const ok = await confirmDialog({
        title: 'Excluir projeto',
        message: \`Excluir "\${e.title}"? Essa ação não pode ser desfeita.\`,
        confirmLabel: 'Excluir',
        danger: true,
        typeToConfirm: e.title,
      });
      if (!ok) return;
      setRowBusy(id, true);
      try {
        await api('DELETE', '/api/events/' + id);
        events = events.filter(ev => ev.id !== id);
        renderEventList();
        toast('Projeto excluído.', 'ok');
      } catch(err) {
        setRowBusy(id, false);
        toast(err.message || 'Erro ao excluir.', 'err');
      }
    }

    // ---- Toggle visible ----
    // ---- Lançar agora (v3.5) ----
    // Um clique (com confirmação digitada) faz o que a Fase 7 fazia em três
    // caixinhas: tira do "Em breve", mostra e destaca. Só os campos que mudam,
    // como o "Destacar". Não mexe na busca pelo rosto nem no destaque máximo.
    async function lancarAgora(id) {
      const e = events.find(ev => ev.id === id);
      if (!e) return;
      const ok = await confirmDialog({
        title: 'Lançar "' + (e.title || e.slug) + '" agora?',
        message: 'O projeto sai do "Em breve", fica visível e destacado para todo mundo, na hora. Se tiver "Destaque máximo no site", a faixa aparece em todos os sites. Não dá para desfazer sem que alguém já tenha visto.',
        confirmLabel: 'Lançar agora',
        danger: true,
        typeToConfirm: 'LANÇAR',
      });
      if (!ok) return;
      setRowBusy(id, true);
      try {
        const result = await api('PUT', '/api/events/' + id, { comingSoon: false, visible: true, pinned: true, lancarEm: '', lancarContagem: false });
        events = events.map(ev => ev.id === id ? result : ev);
        renderEventList();
        toast('Lançado! O site mostra em até 1 min.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao lançar.', 'err');
      } finally {
        setRowBusy(id, false);
      }
    }

    // Valor do <input type="datetime-local"> (horário deste aparelho) a partir
    // do ISO gravado.
    function isoParaLocal(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      const p = n => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
    }

    async function toggleVisible(id) {
      const e = events.find(ev => ev.id === id);
      if (!e) return;
      setRowBusy(id, true);
      try {
        // Só o que muda, como o "Destacar". Mandar o evento inteiro, como esta
        // página o conhecia, desfazia o que outro aparelho tivesse editado
        // depois que ela abriu. A resposta é o evento salvo, inteiro.
        const result = await api('PUT', '/api/events/' + id, { visible: e.visible === false });
        events = events.map(ev => ev.id === id ? result : ev);
        renderEventList();
        toast(result.visible !== false ? 'Projeto visível.' : 'Projeto oculto.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro.', 'err');
      } finally {
        setRowBusy(id, false);
      }
    }

    // ---- Requests ----
    async function loadRequests() {
      const vez = ++leituraDosPedidos;
      try {
        const data = await api('GET', '/api/removal-requests');
        requestsLoaded = true;
        desenhaPedidos(data);
        if (data.some(r => r.pastasAoLado)) completaPedidos(vez, data);
      } catch(err) {
        // O motivo e a saída: antes era só "Erro ao carregar", e recarregar a
        // página inteira era o único jeito (perdendo o que estivesse aberto).
        document.getElementById('requests-body').innerHTML = '<div class="bloco"><p class="empty">' + esc(err.message || 'Os pedidos não abriram.') + '</p><button type="button" class="btn-sm" data-onclick="loadRequests">Tentar de novo</button></div>';
      }
    }

    // O que resta de cada foto na pasta do Instagram e na de vídeos (6.29.0, #522). O
    // servidor lê o Drive para saber, e demora: os cartões já estão na tela. Só
    // redesenha se apareceu algo, e deixa abertas as listas que estavam abertas.
    async function completaPedidos(vez, antes) {
      let data;
      try { data = await api('GET', '/api/removal-requests?pastas=1'); } catch(err) { return; }
      const quantos = lista => lista.reduce((n, r) => n + (r.noDrive ? r.noDrive.length : 0), 0);
      if (vez !== leituraDosPedidos || quantos(data) === quantos(antes)) return;
      const abertas = [...document.querySelectorAll('[id^="ritems-"]')].filter(x => x.style.display !== 'none').map(x => x.id.slice(7));
      desenhaPedidos(data);
      abertas.forEach(toggleResolved);
    }

    function desenhaPedidos(data) {
        const container = document.getElementById('requests-body');
        // Resolvido, mas a foto ainda aparece em algum lugar (noAr, do servidor):
        // conta e fica à vista como um pendente, porque a promessa não se cumpriu.
        const noAr = r => Array.isArray(r.noAr) && r.noAr.length > 0;
        const aberto = r => !r.resolved || noAr(r);
        // Fora do site, mas o arquivo segue numa pasta do Drive: falta apagar.
        const temNoDrive = r => !aberto(r) && Array.isArray(r.noDrive) && r.noDrive.length > 0;
        pedidosNoAr = data.filter(noAr).map(r => r.id);
        const pending = data.filter(aberto).length;
        const badge = document.getElementById('requests-badge');
        if (badge) { badge.textContent = pending > 0 ? String(pending) : ''; badge.hidden = !(pending > 0); }
        if (!data.length) { container.innerHTML = '<div class="bloco"><p class="empty">Nenhum pedido de remoção ainda.</p></div>'; return; }

        const methodLabel = { number: 'Número da foto', url: 'Link da foto', upload: 'Arquivo enviado', galeria: 'Pedido pela galeria', fora: 'Chegou por fora do site, registrado por você' };
        const motivoLabel = { eu: 'Sou eu na foto', menor: 'Responsável por um menor na foto', outro: 'Outro motivo' };
        // Miniatura (a mesma do lh3 que a galeria usa) e o link para o álbum.
        // fotoId só chega aqui com ID de Drive válido (o servidor e o restore
        // conferem), e vai por esc() do mesmo jeito.
        const fotoGaleriaHTML = r => !r.fotoId ? '' : \`
          <div class="req-foto">
            <img src="https://lh3.googleusercontent.com/d/\${esc(r.fotoId)}=w160" width="80" height="80" alt="Foto do pedido" loading="lazy" referrerpolicy="no-referrer">
            <div>
              <span><strong>Álbum:</strong> <a href="/galeria/\${esc(r.eventSlug)}\${r.capSlug ? '/' + esc(r.capSlug) : ''}" target="_blank" rel="noopener">\${esc(r.eventTitle || r.eventSlug)}\${r.capitulo ? ' · ' + esc(r.capitulo) : ''}</a></span>
              \${r.fotoNome ? \`<span><strong>Arquivo:</strong> \${esc(r.fotoNome)}</span>\` : ''}
              \${r.soFoto ? '' : \`<span><strong>Motivo:</strong> \${esc(motivoLabel[r.motivo] || r.motivo || '—')}</span>\`}
            </div>
          </div>\`;
        const statusGaleriaHTML = r => r.origem !== 'galeria' ? '' : \`
          \${r.removidaPorOutro ? '<span class="req-mail ok">já foi removida por outro pedido</span>' : ''}
          <span class="req-mail \${noAr(r) ? 'falhou' : r.desfecho || r.ocultada ? 'ok' : ''}">\${noAr(r) ? 'removida a pedido, mas ainda aparece em: ' + esc(r.noAr.join(', ')) : r.desfecho ? esc(DESFECHO_LABEL[r.desfecho] || r.desfecho) : r.ocultada ? 'a foto está oculta da galeria' : 'a foto continua na galeria até você decidir'}</span>
          \${temNoDrive(r) ? '<span>O arquivo continua no Drive: ' + linksDoDrive(r.noDrive).join(' · ') + '</span>' : ''}\`;
        const botoesGaleriaHTML = r => \`
            <div class="req-acoes">
              <button class="btn-resolve" data-action="decidirFoto" data-desfecho="removida" data-id="\${esc(r.id)}">Remover da galeria</button>
              <button class="btn-resolve" data-action="decidirFoto" data-desfecho="mantida_na_galeria" data-id="\${esc(r.id)}">Manter na galeria</button>
            </div>\`;
        // O site promete responder em ${PEDIDO_PRAZO_DIAS} dias (de menor de idade, em ${PEDIDO_PRAZO_MENOR_DIAS}): o
        // cartão pendente diz até quando.
        const prazoHTML = r => {
          const pedido = new Date(r.createdAt || NaN);
          if (r.resolved || isNaN(pedido.getTime())) return '';
          const ate = new Date(pedido.getFullYear(), pedido.getMonth(), pedido.getDate() + (r.prioridade ? ${PEDIDO_PRAZO_MENOR_DIAS} : ${PEDIDO_PRAZO_DIAS}));
          const hoje = new Date();
          const faltam = Math.round((ate.getTime() - new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime()) / 864e5);
          const dia = ate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
          return '<br><span class="req-prazo' + (faltam <= 3 ? ' perto' : '') + '">' + (faltam < 0 ? 'prazo vencido em ' : 'responder até ') + dia + '</span>';
        };
        const noArHTML = r => noAr(r) ? \`
            <div class="req-acoes">
              <button class="btn-resolve" data-action="fotoNoAr" data-ocultar="1" data-id="\${esc(r.id)}">Ocultar agora</button>
              <button class="btn-resolve" data-action="fotoNoAr" data-ocultar="0" data-id="\${esc(r.id)}">Deixar na galeria</button>
            </div>\` : r.fotoId && (r.desfecho === 'removida' || r.desfecho === 'mantida') ? \`
            <div class="req-acoes"><button class="btn-resolve" data-action="fotoNoAr" data-ocultar="0" data-fora="1" data-id="\${esc(r.id)}">A pessoa voltou atrás</button></div>\` : '';

        // esc() no id como em todo o resto do arquivo. Hoje ele é hexadecimal
        // (generateId, e sanitizeRestoredRequest recusa o que não casar com
        // /^[a-f0-9]{1,64}$/), mas era a última interpolação de DADO sem escape
        // aqui — e a de baixo cai dentro de uma string JS dentro de um atributo
        // HTML, o pior contexto para depender de validação feita noutro arquivo.
        const renderReq = r => \`
          <div class="req-item \${aberto(r) || temNoDrive(r) ? '' : 'resolved'}" id="req-\${esc(r.id)}">
            <div class="req-header">
              <span class="req-badge \${aberto(r) ? 'pending' : ''}">\${noAr(r) ? 'Ainda no ar' : r.resolved ? 'Resolvido' : 'Pendente'}</span>
              \${r.prioridade && !r.resolved ? '<span class="req-badge prio">Prioridade</span>' : ''}
              <span class="req-date">\${r.createdAt ? new Date(r.createdAt).toLocaleDateString('pt-BR') : '—'}\${prazoHTML(r)}</span>
            </div>
            \${fotoGaleriaHTML(r)}
            <div class="req-body">
              \${r.prioridade ? '<span class="req-prio">Prioridade: menor de idade</span>' : ''}
              \${statusGaleriaHTML(r)}
              \${r.soFoto ? '<span>Os dados de quem pediu foram apagados 180 dias depois da resposta.</span>' : \`<span><strong>Tipo:</strong> \${esc(methodLabel[r.method] || r.method)}</span>\`}
              \${r.motivo && !r.fotoId ? \`<span><strong>Motivo:</strong> \${esc(motivoLabel[r.motivo] || r.motivo)}</span>\` : ''}
              \${r.value && r.method !== 'galeria' ? \`<span><strong>Identificação:</strong> \${esc(r.value)}</span>\` : ''}
              \${r.method === 'upload' ? \`<span><strong>Arquivo:</strong> \${esc(r.fileName || '—')} (por e-mail)</span>\` : ''}
              \${r.email ? \`<span><strong>E-mail:</strong> \${esc(r.email)}</span>\` : ''}
              \${r.phone ? \`<span><strong>Telefone:</strong> \${esc(r.phone)}</span>\` : ''}
              \${!r.email && !r.phone && r.contact ? \`<span><strong>Contato:</strong> \${esc(r.contact)}</span>\` : ''}
              \${r.message ? \`<span><strong>Mensagem:</strong> \${esc(r.message)}</span>\` : ''}
              \${r.emailStatus ? \`<span class="req-mail \${r.emailStatus === 'sent' ? 'ok' : 'falhou'}" style="margin-top:.25rem">📧 \${r.emailStatus === 'sent' ? 'aviso enviado ao seu e-mail' : esc(r.emailStatus)}</span>\` : ''}
              \${r.confirmEmailStatus === 'sent' ? '<span class="req-mail ok">✉️ confirmação enviada</span>' : r.confirmEmailStatus ? \`<span class="req-mail falhou">✉️ \${esc(r.confirmEmailStatus)}</span>\` : ''}
              \${r.resolvedEmailStatus === 'sent' ? '<span class="req-mail ok">✅ aviso de resolução enviado</span>' : r.resolvedEmailStatus ? \`<span class="req-mail falhou">✅ \${esc(r.resolvedEmailStatus)}</span>\` : ''}
            </div>
            \${!r.resolved ? (r.origem === 'galeria' && r.fotoId ? botoesGaleriaHTML(r) : \`<div class="req-acoes"><button class="btn-resolve" data-action="indicaFoto" data-id="\${esc(r.id)}">Indicar a foto</button><button class="btn-resolve" data-action="resolveRequest" data-id="\${esc(r.id)}">✓ Marcar como resolvido e avisar por e-mail</button></div>\`) : noArHTML(r)}
          </div>\`;

        // Group by project, sorted by most recent first within each group.
        // String(... || '') espelha porCriacaoDesc() no servidor: um registro
        // restaurado de backup pode não ter createdAt, e o .localeCompare direto
        // que estava aqui derrubava a aba inteira ("Erro ao carregar") por causa
        // de um registro só.
        const byProject = {};
        const projectOrder = [];
        [...data].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).forEach(r => {
          if (!byProject[r.eventSlug]) {
            byProject[r.eventSlug] = { title: r.eventTitle, slug: r.eventSlug, pending: [], resolved: [] };
            projectOrder.push(r.eventSlug);
          }
          (aberto(r) ? byProject[r.eventSlug].pending : byProject[r.eventSlug].resolved).push(r);
        });

        const todasHTML = pedidosNoAr.length < 2 ? '' : \`<div class="bloco" id="req-todas-no-ar">
            <h3>\${pedidosNoAr.length} fotos removidas a pedido ainda aparecem no site</h3>
            <p class="bloco-desc">A mesma foto está em outro projeto, ou voltou à galeria. Quem pediu já recebeu a resposta de que ela saiu.</p>
            <div class="req-acoes" style="margin-top:.75rem"><button type="button" class="btn-sm" data-action="ocultaTodasNoAr">Ocultar todas</button></div>
          </div>\`;
        container.innerHTML = todasHTML + projectOrder.map((slug, gi) => {
          const g = byProject[slug];
          const noDrive = g.resolved.filter(temNoDrive).length;
          const resolvedHTML = g.resolved.length > 0 ? \`
            <button class="req-resolved-toggle" data-action="toggleResolved" data-gi="\${gi}" id="rtoggle-\${gi}">▶ \${g.resolved.length} resolvida\${g.resolved.length !== 1 ? 's' : ''}\${noDrive ? ' · ' + noDrive + ' com arquivo no Drive' : ''}</button>
            <div id="ritems-\${gi}" style="display:none">\${g.resolved.map(renderReq).join('')}</div>\` : '';
          return \`<div class="req-group bloco">
            <div class="req-group-head">
              <span class="req-group-title">\${esc(g.title)}</span>
              <span class="req-group-slug">/\${esc(g.slug)}</span>
              \${g.pending.length > 0 ? \`<span class="req-pending-badge">\${g.pending.length} pendente\${g.pending.length !== 1 ? 's' : ''}</span>\` : ''}
            </div>
            \${g.pending.map(renderReq).join('')}
            \${resolvedHTML}
          </div>\`;
        }).join('');
    }

    function toggleResolved(gi) {
      const items = document.getElementById('ritems-' + gi);
      const toggle = document.getElementById('rtoggle-' + gi);
      if (!items || !toggle) return;
      const open = items.style.display !== 'none';
      items.style.display = open ? 'none' : 'block';
      const txt = toggle.textContent.replace(/^[▶▼] /, '');
      toggle.textContent = (open ? '▶' : '▼') + ' ' + txt;
    }

    // O que dizer das cópias da foto em outros projetos, depois de ocultar.
    function textoDasCopias(r) {
      return (r && r.tambem ? ' A mesma foto saiu também de: ' + r.tambem.join(', ') + '.' : '')
        + (r && r.semVaga ? ' Em ' + r.semVaga.join(', ') + ' ela continua: o projeto está no teto de fotos ocultas.' : '')
        + (r && r.semConferirCopias ? ' Não deu para conferir se há cópias dela em outros projetos: abra esta aba de novo daqui a pouco.' : '');
    }

    // O arquivo de uma foto removida segue na pasta do Drive, e o site não tem
    // como apagar lá: o endereço de cada um, para o dono apagar (6.22.0, #501).
    function linksDoDrive(arquivos) {
      return arquivos.map(a => '<a href="https://drive.google.com/file/d/' + encodeURIComponent(a.id) + '/view" target="_blank" rel="noopener noreferrer">' + esc(a.onde) + '</a>');
    }

    // Logo depois de remover. O texto do aviso vem junto: por cima do aviso comum,
    // a folha o esconderia. \`atencao\`: algo dele não saiu como devia.
    function mostraOQueFalta(texto, r, atencao) {
      const arquivos = r.noDrive || [];
      const folha = abreFolha('', arquivos.length ? 'Falta apagar do Drive' : 'Falta tirar do Google', texto, document.getElementById('h-pedidos'));
      folha.q('#pa-aviso').textContent = texto;
      if (atencao) folha.q('#pa-aviso').classList.add('pa-alerta');
      folha.q('#pa-corpo').innerHTML = (arquivos.length ? '<p class="pa-falta">Quem tem o link da pasta ainda vê o arquivo. ' + (arquivos.length === 1 ? 'Abra e mova' : 'Abra cada um e mova') + ' para a lixeira:</p><ul class="pa-lista pa-drive">'
        + linksDoDrive(arquivos).map(l => '<li>' + l + '</li>').join('') + '</ul>' : '') + tiraDoGoogle(r);
      folha.q('#pa-corpo').addEventListener('click', ev => {
        const btn = ev.target.closest('[data-endereco]');
        if (btn) copiaEndereco(btn);
      });
    }
    /** Há algo a fazer fora do site? No pedido que envolve menor, o Google conta. */
    const faltaAlgo = r => !!r && !!(r.noDrive || (r.noGoogle && r.prioridade));

    // O Google só esquece a foto quando passar de novo, e isso pode levar semanas
    // (6.30.0, #525). Aberto já no pedido que envolve menor: o guia dos direitos
    // manda pedir sempre.
    function tiraDoGoogle(r) {
      if (!r.noGoogle) return '';
      const dominios = new Set(r.noGoogle.map(u => u.split('/')[2])).size;
      return '<details class="pa-google"' + (r.prioridade ? ' open' : '') + '><summary>' + (r.prioridade ? 'Envolve menor: tire também do Google' : 'A foto já aparece no Google?') + '</summary>'
        + '<p class="pa-falta">Ele só esquece a foto quando passar de novo pelo site, e isso pode levar semanas. Para tirar logo, abra <a href="https://search.google.com/search-console/removals" target="_blank" rel="noopener noreferrer">Remoções, no Search Console</a>, toque em "Nova solicitação", marque "Remover todos os URLs com este prefixo" e cole ' + (dominios > 1 ? 'cada endereço (antes, escolha o site dele no alto da página)' : r.noGoogle.length > 1 ? 'cada endereço' : 'o endereço') + ':</p>'
        + '<ul class="pa-lista">' + r.noGoogle.map(u => '<li class="pa-endereco"><code>' + esc(u) + '</code><button type="button" class="btn-sm" data-endereco="' + esc(u) + '">Copiar</button></li>').join('') + '</ul></details>';
    }
    async function copiaEndereco(btn) {
      try {
        await navigator.clipboard.writeText(btn.dataset.endereco);
        btn.textContent = 'Copiado';
      } catch (e) {
        // Sem permissão para copiar: deixa o endereço selecionado, pronto para o Ctrl+C.
        window.getSelection().selectAllChildren(btn.previousElementSibling);
        btn.textContent = 'Copie à mão';
      }
    }

    // Uma foto removida a pedido que ainda aparece: a cópia noutro projeto, ou
    // alguém a mostrou de novo na galeria.
    async function fotoRemovidaNoAr(id, ocultar, btn, fora) {
      // \`fora\`: a foto está oculta em todo lugar, e a galeria recusa mostrar de novo o
      // que saiu a pedido (#513). Registrar que a pessoa voltou atrás libera.
      if (!ocultar && !await confirmDialog(fora ? {
        title: 'A pessoa voltou atrás?',
        message: 'Quem pediu já recebeu a resposta de que a foto saiu. Confirme só se a própria pessoa mudou de ideia. A foto continua oculta até você mostrá-la pelo olho, na galeria.',
        confirmLabel: 'Ela voltou atrás',
      } : {
        title: 'Deixar a foto na galeria?',
        message: 'Quem pediu já recebeu a resposta de que a foto saiu. Deixe só se a pessoa voltou atrás.',
        confirmLabel: 'Deixar na galeria',
      })) return;
      if (btn) btn.disabled = true;
      try {
        const r = await api('POST', '/api/removal-requests/' + id + '/foto', { ocultar: ocultar });
        acompanhaRevs(r && r.revs);
        await loadRequests();
        const texto = ocultar ? 'Foto oculta (some para todos em até 2 min).' + textoDasCopias(r) : fora ? 'Registrado. Para mostrar a foto de novo, use o olho dela na galeria.' : 'A foto fica na galeria.';
        const atencao = !!r && !!(r.semVaga || r.semConferirCopias);
        if (faltaAlgo(r)) mostraOQueFalta(texto, r, atencao);
        else toast(texto, atencao ? 'err' : 'ok');
      } catch(err) {
        toast(err.message || 'Erro.', 'err');
        if (btn) btn.disabled = false;
      }
    }

    // Fotos ocultas num projeto que ainda aparecem em outro (src/rota-ocultas.js,
    // #507). Só existe quando há alguma. Se a busca falhar, nada: é um complemento.
    async function loadOcultasFora() {
      const el = document.getElementById('ocultas-fora');
      let lista;
      try { lista = await api('GET', '/api/galeria/ocultas-fora'); } catch(err) { return; }
      const eraAberto = !!el.querySelector('details[open]');
      el.innerHTML = !lista.length ? '' : '<details class="bloco"' + (eraAberto ? ' open' : '') + '><summary>' + (lista.length === 1 ? '1 foto oculta num projeto aparece em outro' : lista.length + ' fotos ocultas num projeto aparecem em outro') + '</summary>'
        + '<p class="bloco-desc">Ocultar pelo olho da galeria vale só para aquele projeto. Se alguém pediu para tirar a foto, oculte também no outro. Se foi só escolha, deixe assim.</p>'
        + lista.map(o => {
          const dados = ' data-action="ocultaTambem" data-slug="' + esc(o.slug) + '" data-foto="' + esc(o.id) + '"';
          return '<div class="req-item"><div class="req-foto"><img src="https://lh3.googleusercontent.com/d/' + esc(o.id) + '=w160" width="80" height="80" alt="Foto oculta" loading="lazy" referrerpolicy="no-referrer">'
            + '<div><span><strong>Oculta em:</strong> ' + esc(o.oculta) + '</span><span><strong>Aparece em:</strong> ' + esc(o.aparece.join(', ')) + '</span></div></div>'
            + '<div class="req-acoes"><button type="button" class="btn-resolve"' + dados + ' data-ocultar="1">Ocultar também</button><button type="button" class="btn-resolve"' + dados + ' data-ocultar="0">Deixar assim</button></div></div>';
        }).join('') + '</details>';
    }

    async function ocultaTambem(btn) {
      const ocultar = btn.dataset.ocultar === '1';
      btn.disabled = true;
      try {
        const r = await api('POST', '/api/galeria/ocultas-fora', { slug: btn.dataset.slug, foto: btn.dataset.foto, ocultar: ocultar });
        acompanhaRevs(r && r.revs);
        await loadOcultasFora();
        toast(ocultar ? 'Foto oculta também em: ' + (r.tambem || []).join(', ') + ' (some para todos em até 2 min).' : 'Fica como está. Esta foto não aparece mais aqui.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro.', 'err');
        btn.disabled = false;
      }
    }

    // Uma de cada vez: cada uma regrava a lista de projetos, e o banco aceita uma
    // gravação por segundo.
    async function ocultaTodasNoAr(btn) {
      const ids = pedidosNoAr.slice();
      btn.disabled = true;
      let feitas = 0, erro = '';
      for (const id of ids) {
        btn.textContent = 'Ocultando ' + (feitas + 1) + ' de ' + ids.length + '…';
        try {
          const r = await api('POST', '/api/removal-requests/' + id + '/foto', { ocultar: true });
          acompanhaRevs(r && r.revs);
          feitas++;
        } catch(err) { erro = err.message || 'Erro.'; break; }
      }
      await loadRequests();
      toast(feitas + (feitas === 1 ? ' foto oculta' : ' fotos ocultas') + ' (some para todos em até 2 min).' + (erro ? ' Parou aqui: ' + erro : ' Falta apagar do Drive: os links estão nas resolvidas.'), erro ? 'err' : 'ok');
    }

    // ---- O pedido que chegou sem a foto (6.34.0, #535) ----
    // Sem \`id\`, registra o que veio por WhatsApp, e-mail ou pessoalmente. Com ele, diz
    // qual é a foto de um pedido que veio só com o número ou um arquivo.
    function pedidoDeFora(id, btn) {
      const folha = abreFolha('ti-sheet', id ? 'Indicar a foto' : 'Registrar pedido', '', btn);
      const q = folha.q, hoje = csvDate();
      const campo = (chave, rotulo, html, dica) => '<div class="field"><label for="rp-' + chave + '">' + rotulo + '</label>' + html + (dica ? '<p class="bloco-desc" id="rp-' + chave + '-dica">' + dica + '</p>' : '') + '</div>';
      q('#pa-aviso').textContent = id ? 'Com a foto, o pedido ganha "Remover da galeria", que vale em todos os projetos.' : 'Para o que chegou por WhatsApp, e-mail ou pessoalmente. Nenhum e-mail sai agora.';
      q('#pa-corpo').innerHTML = '<form id="rp-form" novalidate>'
        + campo('link', 'Link da foto', '<input type="url" id="rp-link" maxlength="500" autocomplete="off" aria-describedby="rp-link-dica">', 'Abra a foto na galeria, toque em compartilhar e copie.')
        + (id ? '' : campo('motivo', 'Quem pediu', '<select id="rp-motivo"><option value="" disabled selected>Escolha</option><option value="eu">Quem aparece na foto</option><option value="menor">O responsável por um menor na foto</option><option value="outro">Outra pessoa, ou outro motivo</option></select>')
          + campo('dia', 'Chegou em', '<input type="date" id="rp-dia" value="' + hoje + '" max="' + hoje + '" aria-describedby="rp-dia-dica">', 'O prazo da resposta conta deste dia.')
          + campo('email', 'E-mail, se tiver', '<input type="email" id="rp-email" maxlength="200" autocomplete="off" aria-describedby="rp-email-dica">', 'Com ele, a resposta sai sozinha quando você decidir.')
          + campo('telefone', 'Telefone, se quiser guardar', '<input type="tel" id="rp-telefone" maxlength="50" autocomplete="off">')
          + campo('mensagem', 'O que a pessoa disse, se quiser guardar', '<textarea id="rp-mensagem" maxlength="1000"></textarea>'))
        + '<p id="rp-erro" class="pa-alerta" role="alert" hidden></p></form>';
      const salva = document.createElement('button');
      salva.type = 'submit';
      salva.setAttribute('form', 'rp-form');
      salva.className = 'confirm-ok';
      salva.textContent = id ? 'Indicar' : 'Registrar';
      q('.confirm-foot').appendChild(salva);
      setTimeout(() => { if (folha.aberta()) q('#rp-link').focus(); }, 40);
      q('#rp-form').addEventListener('submit', async ev => {
        ev.preventDefault();
        const val = k => { const el = q('#rp-' + k); return el ? el.value.trim() : ''; };
        const erro = q('#rp-erro');
        erro.hidden = true;
        salva.disabled = true;
        try {
          const r = id ? await api('PUT', '/api/removal-requests/' + id + '/qual', { link: val('link') })
            : await api('POST', '/api/removal-requests', { link: val('link'), motivo: val('motivo'), recebidoEm: val('dia'), email: val('email'), telefone: val('telefone'), mensagem: val('mensagem') });
          folha.fecha();
          await loadRequests();
          toast(id ? 'Foto indicada: ' + (r.fotoNome || r.eventTitle) + '.' : 'Pedido registrado em ' + r.eventTitle + '.', 'ok');
        } catch (err) {
          erro.textContent = err.message || 'Não deu para gravar.';
          erro.hidden = false;
          salva.disabled = false;
        }
      });
    }

    async function resolveRequest(id, btn, desfecho) {
      // Desabilitado enquanto a requisição corre: um duplo clique mandava dois
      // PUT simultâneos, os dois liam o pedido ainda em aberto e a pessoa
      // recebia dois e-mails de "Solicitação atendida". A guarda do servidor
      // pega a repetição em sequência; a simultânea só se evita aqui.
      if (btn) btn.disabled = true;
      // Sem desfecho, o e-mail afirma que a foto saiu: não serve para encerrar
      // um pedido repetido, recusado ou ainda não feito.
      if (!desfecho && !await confirmDialog({
        title: 'Resolver e avisar por e-mail?',
        message: 'A pessoa recebe um e-mail dizendo que o pedido foi atendido e que a foto foi removida do arquivo público. Só confirme se a foto já saiu: não serve para encerrar pedido repetido, recusado ou ainda não feito.',
        confirmLabel: 'Enviar e resolver',
      })) { if (btn) btn.disabled = false; return; }
      try {
        // Com desfecho (só nos pedidos da galeria), o servidor também decide a
        // foto: 'removida' = fica oculta, 'mantida_na_galeria' = fica (ou volta) visível.
        const pedido = await api('PUT', '/api/removal-requests/' + id + '/resolve', desfecho ? { desfecho: desfecho } : undefined);
        acompanhaRevs(pedido && pedido.revs);
        await loadRequests();
        // A decisão vale mesmo sem o e-mail (Resend fora, teto do dia), e
        // resolver de novo não reenvia: se a pessoa ficou sem resposta, só o
        // dono pode avisar, então o aviso diz isso em vez de "foi avisada".
        // Já resolvido em outra aba ou aparelho: o servidor devolve o que está
        // gravado e não mexe na foto, então a frase não pode ser a do botão.
        if (desfecho && pedido && pedido.desfecho !== desfecho) {
          toast('Este pedido já estava resolvido' + (DESFECHO_LABEL[pedido.desfecho] ? ': ' + DESFECHO_LABEL[pedido.desfecho] : '') + '. Nada mudou agora.', 'err');
          return;
        }
        const avisada = !!pedido && pedido.resolvedEmailStatus === 'sent';
        // O pedido registrado sem e-mail: a resposta é do dono, por onde a pessoa falou.
        const semEmail = !!pedido && !pedido.email;
        const texto = (desfecho === 'mantida_na_galeria' ? 'Foto mantida na galeria.' : desfecho === 'removida' ? 'Foto removida da galeria.' + textoDasCopias(pedido) : 'Solicitação marcada como resolvida.')
          + (avisada ? ' A pessoa foi avisada por e-mail.' : semEmail ? ' Falta responder à pessoa: o pedido não tem e-mail.' : ' O e-mail de aviso não saiu: responda à pessoa por fora do site.');
        const atencao = (!avisada && !semEmail) || !!(pedido.semVaga || pedido.semConferirCopias);
        if (faltaAlgo(pedido)) mostraOQueFalta(texto, pedido, atencao);
        else toast(texto, atencao ? 'err' : 'ok');
      } catch(err) {
        toast(err.message || 'Erro.', 'err');
        if (btn) btn.disabled = false;
      }
    }

    // ---- Métricas ----
    // Duas leituras em paralelo, cada uma com o seu erro: o total desde
    // sempre (/api/metrics, como antes) e a série por dia (/api/metrics/diario,
    // v2). Uma falhar não apaga a outra da tela.
    //
    // Por que não atualiza sozinho de minuto em minuto: cada leitura passa
    // pela sessão, e uma sessão que se renova sozinha nunca cai por
    // inatividade — o painel aberto e esquecido num computador ficaria logado
    // para sempre. O botão "Atualizar" faz a mesma leitura quando o dono quer.
    async function loadMetrics(btn) {
      const body = document.getElementById('metrics-body');
      const exportBtn = document.getElementById('metrics-export');
      if (btn) btn.disabled = true;
      const lido = p => p.then(d => ({ ok: true, d: d }), () => ({ ok: false, d: null }));
      const [totais, serie] = await Promise.all([
        lido(api('GET', '/api/metrics')),
        lido(api('GET', '/api/metrics/diario?dias=180')),
      ]);
      if (btn) btn.disabled = false;
      if (totais.ok) {
        metricsLoaded = true;
        metricsData = Array.isArray(totais.d) ? totais.d : [];
        if (exportBtn) exportBtn.style.display = metricsData.length ? 'inline-flex' : 'none';
        if (!metricsData.length) body.innerHTML = '<p class="empty">Nenhuma visualização ainda.</p>';
        else renderMetrics();
      } else {
        if (exportBtn) exportBtn.style.display = 'none';
        body.innerHTML = '<p class="empty">Erro ao carregar métricas.</p>';
      }
      serieDiaria = serie.ok && serie.d && Array.isArray(serie.d.dias) ? serie.d : null;
      const quando = document.getElementById('metrics-atualizado');
      if (quando) quando.textContent = totais.ok || serie.ok ? 'atualizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
      renderOpcoesProjeto();
      renderMetricas();
      // Depois e à parte: depende da Cloudflare e não pode segurar o resto.
      const perf = await lido(api('GET', '/api/metrics/desempenho'));
      renderDesempenho(perf.ok ? perf.d : null);
    }

    // As faixas são as do Google para Web Vitals: até a primeira é bom, até a
    // segunda é médio. O texto diz a faixa; a cor sozinha não diria.
    const DESEMPENHO = [
      { k: 'lcp', nome: 'Foto principal na tela', bom: 2500, medio: 4000, texto: v => (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' s' },
      { k: 'inp', nome: 'Resposta ao toque', bom: 200, medio: 500, texto: v => fmtN(v) + ' ms' },
      { k: 'cls', nome: 'Página pulando', bom: 0.1, medio: 0.25, texto: v => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) },
    ];
    function renderDesempenho(d) {
      const el = document.getElementById('desempenho');
      if (!el) return;
      const aviso = t => { el.innerHTML = '<p class="metrics-nota">' + t + '</p>'; };
      if (!d) return aviso('Não deu para ler agora. Toque em Atualizar para tentar de novo.');
      const paginas = [['gallery', 'Página inicial'], ['event', 'Projeto']].filter(p => d.paginas && d.paginas[p[0]]);
      if (!paginas.length && !(d.erros || []).length) return aviso('Nenhuma medição ainda. A conta usa 1 em cada 10 visitas dos últimos 7 dias.');
      let h = '';
      if (paginas.length) {
        h = '<div class="tabela-rolavel" tabindex="0" role="region" aria-label="Desempenho por página"><table class="metrics-table"><thead><tr><th scope="col">Página</th>'
          + DESEMPENHO.map(m => '<th scope="col">' + m.nome + '</th>').join('') + '</tr></thead><tbody>'
          + paginas.map(p => '<tr><th scope="row">' + p[1] + '</th>' + DESEMPENHO.map(m => {
            const x = d.paginas[p[0]][m.k];
            if (!x) return '<td>—</td>';
            const faixa = x.p75 <= m.bom ? 'bom' : x.p75 <= m.medio ? 'médio' : 'ruim';
            return '<td>' + m.texto(x.p75) + ' <span class="faixa-perf" data-faixa="' + faixa + '">' + faixa + '</span></td>';
          }).join('') + '</tr>').join('') + '</tbody></table></div>';
      }
      const erros = d.erros || [];
      h += '<h3 class="perf-erros-t">Erros mais comuns no navegador</h3>'
        + (erros.length ? '<ul class="perf-erros">' + erros.map(e => '<li><code>' + esc(e.msg || e.tipo) + '</code> <span>' + fmtN(e.n) + (e.n === 1 ? ' vez' : ' vezes') + '</span></li>').join('') + '</ul>'
          : '<p class="metrics-nota">Nenhum nos últimos 7 dias.</p>');
      el.innerHTML = h;
    }

    function renderOpcoesProjeto() {
      const sel = document.getElementById('metrics-projeto');
      if (!sel) return;
      const lista = [...events].sort((a, b) => String(a.title || a.slug).localeCompare(String(b.title || b.slug), 'pt-BR'));
      if (metricsProjeto && !lista.some(e => e.slug === metricsProjeto)) metricsProjeto = '';
      sel.innerHTML = '<option value="">Todos os projetos</option>'
        + lista.map(e => '<option value="' + esc(e.slug) + '">' + esc(e.title || e.slug) + '</option>').join('');
      sel.value = metricsProjeto;
    }

    function tituloDoProjeto(slug) {
      const e = events.find(x => x.slug === slug);
      return e && e.title ? e.title : slug;
    }

    function fmtN(n) { return Math.round(n || 0).toLocaleString('pt-BR'); }

    // Tudo o que depende do filtro, de uma vez.
    function renderMetricas() {
      document.querySelectorAll('#metrics-periodo .chip').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.dias) === metricsPeriodo)));
      recorteAtual = serieDiaria ? recorteMetricas(serieDiaria, metricsPeriodo, metricsProjeto) : null;
      renderResumoMetricas();
      renderGraficoAcessos();
      renderBaixadas();
      renderSemana();
      renderPortao();
      renderRanking();
      renderGaleria();
    }

    function escolhePeriodo(el) {
      const n = Number(el.dataset.dias);
      if (![7, 30, 90].includes(n)) return;
      metricsPeriodo = n;
      try { sessionStorage.setItem('painel:periodo', String(n)); } catch (e) {}
      renderMetricas();
    }
    function escolheProjeto(el) {
      metricsProjeto = el.value || '';
      renderMetricas();
    }
    // Tocar num projeto da lista foca os gráficos nele; tocar de novo volta a
    // todos. Leva a tela até o gráfico, que é o que mudou.
    function focaProjeto(slug) {
      metricsProjeto = metricsProjeto === slug ? '' : slug;
      const sel = document.getElementById('metrics-projeto');
      if (sel) sel.value = metricsProjeto;
      renderMetricas();
      const bloco = document.getElementById('bloco-acessos');
      const calmo = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (bloco && metricsProjeto) bloco.scrollIntoView({ behavior: calmo ? 'auto' : 'smooth', block: 'start' });
    }
    function ordenaRanking(el) {
      if (!['views', 'driveClicks', 'galeria', 'baixadas', 'taxa'].includes(el.dataset.ordem)) return;
      metricsOrdem = el.dataset.ordem;
      if (serieDiaria) renderMetricas(); else renderRanking();
    }
    function alternaTabelaAcessos() {
      tabelaAcessosAberta = !tabelaAcessosAberta;
      renderTabelaAcessos();
    }

    // Os números do topo: o período escolhido, comparado com o período
    // anterior de mesmo tamanho. Sem série por dia ainda (logo depois da
    // atualização), mostra os totais desde o início, como antes.
    function renderResumoMetricas() {
      const el = document.getElementById('metrics-resumo');
      if (!el) return;
      const card = (num, lab, det, dica) => '<div class="resumo-card"' + (dica ? ' title="' + dica + '"' : '') + '><div class="resumo-num">' + num + '</div><div class="resumo-lab">' + lab + '</div>' + (det ? '<div class="resumo-delta">' + det + '</div>' : '') + '</div>';
      const r = recorteAtual;
      if (!r || !serieDiaria.primeiroDia) {
        if (!metricsData.length) { el.hidden = true; return; }
        const totV = metricsData.reduce((t, m) => t + (m.views || 0), 0);
        const totD = metricsData.reduce((t, m) => t + (m.driveClicks || 0), 0);
        const totG = metricsData.reduce((t, m) => t + (m.galeriaViews || 0), 0);
        const totB = metricsData.reduce((t, m) => t + (m.baixarRedes || 0) + (m.baixarMax || 0), 0);
        el.innerHTML = card(fmtN(totV), 'Visitas', 'desde o início')
          + card(fmtN(totD), 'Abriram o Drive', 'desde o início')
          + card(fmtN(totG), 'Abriram a galeria', 'desde o início')
          + card(fmtN(totB), 'Fotos baixadas', 'na galeria, desde o início')
          + card(totV ? pctTaxa(totD + totG, totV) + '%' : '—', 'Taxa de abertura', 'desde o início', DICA_TAXA);
        el.hidden = false;
        return;
      }
      const periodo = 'nos últimos ' + metricsPeriodo + ' dias';
      // Taxa = quem abriu as fotos (Drive OU galeria) ÷ visitas. Desde a
      // galeria (v2.1) ela é o caminho principal: contar só o Drive faria
      // parecer que o interesse caiu.
      const taxa = pctTaxa(r.totD + r.totG, r.totV);
      const taxaAnt = pctTaxa(r.antD + r.antG, r.antV);
      const dV = r.temAnterior ? htmlVariacao(variacao(r.totV, r.antV), '%') : '';
      const dD = r.temAnterior ? htmlVariacao(variacao(r.totD, r.antD), '%') : '';
      const dG = r.temAnterior ? htmlVariacao(variacao(r.totG, r.antG), '%') : '';
      const dB = r.temAnterior ? htmlVariacao(variacao(r.totR + r.totM, r.antB), '%') : '';
      const dT = r.temAnterior && taxa !== null && taxaAnt !== null ? htmlVariacao({ dir: Math.sign(taxa - taxaAnt), valor: Math.abs(taxa - taxaAnt) }, ' p.p.') : '';
      const hojeV = r.views[r.views.length - 1] || 0;
      const hojeD = r.drive[r.drive.length - 1] || 0;
      const hojeG = r.galeria[r.galeria.length - 1] || 0;
      el.innerHTML = card(fmtN(r.totV), 'Visitas', dV || periodo)
        + card(fmtN(r.totD), 'Abriram o Drive', dD || periodo)
        + card(fmtN(r.totG), 'Abriram a galeria', dG || periodo)
        + card(fmtN(r.totR + r.totM), 'Fotos baixadas', dB || (fmtN(r.totR) + ' para redes · ' + fmtN(r.totM) + ' no máximo'))
        + card(taxa === null ? '—' : taxa + '%', 'Taxa de abertura', dT || 'Drive ou galeria ÷ visitas, até 100%', DICA_TAXA)
        + card(fmtN(hojeV), 'Hoje', fmtN(hojeD) + ' Drive · ' + fmtN(hojeG) + ' galeria');
      el.hidden = false;
    }

    function htmlVariacao(v, unidade) {
      if (!v) return '';
      const base = ' vs. ' + metricsPeriodo + ' dias antes';
      if (!v.dir) return 'igual' + base;
      return '<span aria-hidden="true">' + (v.dir > 0 ? '▲' : '▼') + '</span><span class="sr-only">' + (v.dir > 0 ? 'alta de' : 'queda de') + '</span> '
        + v.valor.toLocaleString('pt-BR') + unidade + base;
    }

    // A contagem de aberturas da galeria até 13/12/2026 (v6.5.0) contava também
    // o indexador da busca pelo rosto (o álbum inteiro a cada 5 min) e cada
    // página aberta no domínio do álbum (o cookie de "uma vez por hora" não
    // voltava lá). Os dias antigos não têm como ser corrigidos: o painel avisa.
    const GALERIA_CONTAGEM_CERTA = '2026-12-14';
    const NOTA_GALERIA_INFLADA = 'Até 13/12/2026, “Abriram a galeria” contava também o indexador da busca pelo rosto e cada página aberta no entrenos2026.com: esses dias estão inflados (no Entre Nós, perto de 10 mil por dia a mais). Do dia 14 em diante, a contagem é uma por navegador por hora.';
    function renderGraficoAcessos() {
      const box = document.getElementById('grafico-acessos');
      if (!box) return;
      const desc = document.getElementById('acessos-desc');
      const leg = document.getElementById('acessos-legenda');
      const nota = document.getElementById('acessos-nota');
      escondeCruz();
      box.querySelectorAll('svg, .grafico-vazio').forEach(n => n.remove());
      geoAcessos = null;
      const vazio = texto => { leg.innerHTML = ''; nota.textContent = ''; box.insertAdjacentHTML('afterbegin', '<div class="grafico-vazio">' + texto + '</div>'); };
      const r = recorteAtual;
      const quem = metricsProjeto ? tituloDoProjeto(metricsProjeto) : 'todos os projetos';
      if (!serieDiaria) {
        desc.textContent = 'Não deu para carregar a contagem por dia.';
        vazio('Não deu para carregar a contagem por dia. Toque em “Atualizar” para tentar de novo.');
      } else if (!serieDiaria.primeiroDia) {
        desc.textContent = 'Visitas e aberturas do Drive e da galeria por dia — ' + quem + '.';
        vazio('A contagem por dia começa com a versão 2.0 e ainda não há nenhum dia contado. A próxima visita já aparece aqui; os totais desde o início estão no fim da página.');
      } else {
        const largura = Math.max(240, Math.round(box.clientWidth || 0));
        const res = svgLinhas({
          largura: largura,
          altura: largura < 560 ? 220 : 260,
          dias: r.dias,
          rotulosFim: largura >= 560,
          series: [
            { nome: 'Visitas', curto: 'Visitas', cor: COR_VISITAS, valores: r.views },
            { nome: 'Abriram o Drive', curto: 'Drive', cor: COR_DRIVE, valores: r.drive },
            { nome: 'Abriram a galeria', curto: 'Galeria', cor: COR_GALERIA, valores: r.galeria },
          ],
        });
        box.insertAdjacentHTML('afterbegin', res.svg);
        geoAcessos = res.geo;
        const item = (cor, nome, total) => '<span><i style="background:' + cor + '"></i>' + nome + ' <b>' + fmtN(total) + '</b></span>';
        leg.innerHTML = item(COR_VISITAS, 'Visitas', r.totV) + item(COR_DRIVE, 'Abriram o Drive', r.totD) + item(COR_GALERIA, 'Abriram a galeria', r.totG);
        const pico = indicePico(r.views);
        desc.textContent = 'Últimos ' + metricsPeriodo + ' dias, ' + quem + '.'
          + (pico >= 0 ? ' Pico: ' + fmtN(r.views[pico]) + ' visitas em ' + diaLongo(r.dias[pico]) + '.' : '');
        nota.textContent = (serieDiaria.primeiroDia > r.dias[0]
          ? 'A contagem por dia começou em ' + diaLongo(serieDiaria.primeiroDia) + ' (versão 2.0). Antes disso a linha fica em branco: não é zero, é que não havia contagem por dia. Os totais desde o início estão no fim da página. '
          : '') + (r.dias[0] < GALERIA_CONTAGEM_CERTA ? NOTA_GALERIA_INFLADA + ' ' : '')
          + 'O último dia é hoje, ainda em andamento: a queda no fim da linha é só isso.';
      }
      box.setAttribute('aria-label', 'Gráfico de linhas. ' + desc.textContent + (geoAcessos ? ' Use as setas para percorrer os dias, ou abra a tabela.' : ''));
      renderTabelaAcessos();
    }

    // Downloads da galeria por dia, nas duas versões. O mesmo desenho de
    // linhas do gráfico de acessos, sem a cruz (o número de cada dia está na
    // tabela de acessos).
    function renderBaixadas() {
      const box = document.getElementById('grafico-baixadas');
      const desc = document.getElementById('baixadas-desc');
      const leg = document.getElementById('baixadas-legenda');
      if (!box || !desc || !leg) return;
      box.innerHTML = '';
      const r = recorteAtual;
      const quem = metricsProjeto ? tituloDoProjeto(metricsProjeto) : 'todos os projetos';
      if (!serieDiaria || !serieDiaria.primeiroDia || !r) {
        desc.textContent = 'Ainda não há contagem por dia.';
        leg.innerHTML = '';
        return;
      }
      if (!r.totR && !r.totM) {
        desc.textContent = 'Nenhuma foto baixada na galeria nos últimos ' + metricsPeriodo + ' dias — ' + quem + '.';
        leg.innerHTML = '';
        box.innerHTML = '<div class="grafico-vazio">Quando alguém baixar uma foto pela galeria do site, ela aparece aqui.</div>';
        return;
      }
      const largura = Math.max(240, Math.round(box.clientWidth || 0));
      const res = svgLinhas({
        largura: largura,
        altura: largura < 560 ? 180 : 210,
        dias: r.dias,
        rotulosFim: largura >= 560,
        series: [
          { nome: 'Para redes', curto: 'Redes', cor: COR_REDES, valores: r.redes },
          { nome: 'Tamanho máximo', curto: 'Máximo', cor: COR_MAX, valores: r.max },
        ],
      });
      box.innerHTML = res.svg;
      const item = (cor, nome, total) => '<span><i style="background:' + cor + '"></i>' + nome + ' <b>' + fmtN(total) + '</b></span>';
      leg.innerHTML = item(COR_REDES, 'Para redes', r.totR) + item(COR_MAX, 'Tamanho máximo', r.totM);
      desc.textContent = 'Últimos ' + metricsPeriodo + ' dias, ' + quem + ': ' + fmtN(r.totR + r.totM) + ' fotos baixadas.';
      box.setAttribute('aria-label', 'Gráfico de linhas. ' + desc.textContent + ' ' + fmtN(r.totR) + ' para redes e ' + fmtN(r.totM) + ' no tamanho máximo.');
    }

    function renderTabelaAcessos() {
      const t = document.getElementById('acessos-tabela');
      const btn = document.getElementById('acessos-ver-tabela');
      if (!t) return;
      t.hidden = !tabelaAcessosAberta;
      if (btn) {
        btn.setAttribute('aria-expanded', String(tabelaAcessosAberta));
        btn.textContent = tabelaAcessosAberta ? 'Ocultar tabela' : 'Ver como tabela';
      }
      if (!tabelaAcessosAberta) return;
      const r = recorteAtual;
      if (!r || !serieDiaria.primeiroDia) { t.innerHTML = '<p class="empty">Ainda não há contagem por dia.</p>'; return; }
      let linhas = '';
      for (let i = r.dias.length - 1; i >= 0; i--) {
        const sem = r.views[i] === null;
        const n = v => sem ? '—' : fmtN(v);
        linhas += '<tr><td>' + diaLongo(r.dias[i]) + '</td><td>' + n(r.views[i]) + '</td><td>' + n(r.drive[i]) + '</td><td>' + n(r.galeria[i]) + '</td><td>' + n(r.redes[i]) + '</td><td>' + n(r.max[i]) + '</td></tr>';
      }
      t.innerHTML = '<table class="metrics-table"><caption class="sr-only">Acessos por dia, do mais recente ao mais antigo</caption>'
        + '<thead><tr><th scope="col">Dia</th><th scope="col">Visitas</th><th scope="col">Abriram o Drive</th><th scope="col">Abriram a galeria</th><th scope="col">Baixadas para redes</th><th scope="col">Baixadas no máximo</th></tr></thead><tbody>' + linhas + '</tbody></table>';
    }

    // ---- A cruz do gráfico: ponteiro, toque e teclado ----
    function escondeCruz() {
      const box = document.getElementById('grafico-acessos');
      const dica = document.getElementById('dica-acessos');
      if (dica) dica.hidden = true;
      const cruz = box && box.querySelector('.cruz');
      if (cruz) cruz.setAttribute('visibility', 'hidden');
    }
    function mostraCruz(i, anunciar) {
      const box = document.getElementById('grafico-acessos');
      const r = recorteAtual, g = geoAcessos;
      const svg = box && box.querySelector('svg');
      if (!r || !g || !svg) return;
      let ini = 0;
      while (ini < g.n - 1 && r.views[ini] === null) ini++;
      i = Math.max(ini, Math.min(g.n - 1, i));
      cruzIdx = i;
      const x = geoX(g, i);
      const cruz = svg.querySelector('.cruz');
      cruz.setAttribute('visibility', 'visible');
      const linha = cruz.querySelector('line');
      linha.setAttribute('x1', String(x));
      linha.setAttribute('x2', String(x));
      const pontos = cruz.querySelectorAll('circle');
      [r.views, r.drive, r.galeria].forEach((vals, k) => {
        const v = vals[i];
        pontos[k].setAttribute('cx', String(x));
        pontos[k].setAttribute('cy', String(geoY(g, v || 0)));
        pontos[k].setAttribute('visibility', v === null ? 'hidden' : 'visible');
      });
      const linhaDica = (cor, nome, v) => '<div class="dica-linha"><i style="background:' + cor + '"></i>' + nome + '<b>' + (v === null ? '—' : fmtN(v)) + '</b></div>';
      const dica = document.getElementById('dica-acessos');
      dica.innerHTML = '<div class="dica-dia">' + diaLongo(r.dias[i]) + (i === g.n - 1 ? ' (hoje, até agora)' : '') + '</div>'
        + linhaDica(COR_VISITAS, 'Visitas', r.views[i]) + linhaDica(COR_DRIVE, 'Abriram o Drive', r.drive[i]) + linhaDica(COR_GALERIA, 'Abriram a galeria', r.galeria[i]);
      dica.hidden = false;
      // Onde a dica fica: nunca em cima do ponto que ela descreve. Primeiro
      // tenta o alto, AO LADO da cruz (do lado com mais espaço). No celular a
      // dica pode não caber de lado nenhum; aí ela vai, nesta ordem, para cima
      // do ponto mais alto, para baixo do mais baixo, para o vão entre os dois
      // — e, se nada disso couber, para cima do gráfico (sobre a legenda, que
      // ela repete), onde não cobre dado nenhum.
      const escala = svg.getBoundingClientRect().width / g.largura || 1;
      const xPx = x * escala;
      const larg = box.clientWidth, alt = box.clientHeight;
      const dw = dica.offsetWidth, dh = dica.offsetHeight;
      let esq, topo = 0;
      if (xPx - dw - 12 >= 0 && (xPx > larg / 2 || xPx + 12 + dw > larg)) esq = xPx - dw - 12;
      else if (xPx + 12 + dw <= larg) esq = xPx + 12;
      else {
        esq = Math.max(0, Math.min(larg - dw, xPx - dw / 2));
        // Os TRÊS pontos da cruz (a galeria ficava de fora e a dica podia cobri-la).
        const ys = [r.views[i], r.drive[i], r.galeria[i]].filter(v => v !== null && v !== undefined).map(v => geoY(g, v) * escala);
        ys.sort((p, q) => p - q);
        const alto = ys.length ? ys[0] : 0, baixo = ys.length ? ys[ys.length - 1] : 0;
        // O vão entre dois pontos VIZINHOS (com três pontos, o vão entre o mais
        // alto e o mais baixo podia ter o do meio dentro).
        let vao = -1;
        for (let k = 0; k + 1 < ys.length; k++) if (ys[k + 1] - ys[k] >= dh + 20) { vao = ys[k] + 10; break; }
        if (alto - dh - 10 >= 0) topo = alto - dh - 10;
        else if (baixo + 10 + dh <= alt) topo = baixo + 10;
        else if (vao >= 0) topo = vao;
        else topo = -dh - 8;
      }
      dica.style.transform = 'translate(' + Math.round(esq) + 'px,' + Math.round(topo) + 'px)';
      if (anunciar) {
        const an = document.getElementById('acessos-anuncio');
        if (an) an.textContent = diaLongo(r.dias[i]) + ': ' + (r.views[i] === null ? 'sem contagem' : fmtN(r.views[i]) + ' visitas, ' + fmtN(r.drive[i]) + ' abriram o Drive' + (r.galeria[i] === null ? '' : ', ' + fmtN(r.galeria[i]) + ' abriram a galeria'));
      }
    }

    // A semana: média por dia da semana no período.
    const NOMES_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    const PLURAL_SEMANA = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
    function renderSemana() {
      const box = document.getElementById('grafico-semana');
      const leitura = document.getElementById('semana-leitura');
      if (!box) return;
      const r = recorteAtual;
      if (!r || !serieDiaria.primeiroDia) {
        box.innerHTML = '<div class="grafico-vazio">Ainda não há contagem por dia.</div>';
        dicasSemana = [];
        if (leitura) leitura.textContent = '';
        return;
      }
      const sem = mediaPorSemana(r.dias, r.views);
      const fmtMedia = v => v.toLocaleString('pt-BR', { maximumFractionDigits: v < 10 ? 1 : 0 });
      dicasSemana = sem.map((x, w) => NOMES_SEMANA[w] + ': média de ' + fmtMedia(x.media) + ' visitas'
        + (x.dias ? ' (' + x.dias + ' ' + (x.dias === 1 ? NOMES_SEMANA[w].toLowerCase() : PLURAL_SEMANA[w]) + ' no período)' : ' (nenhum no período)'));
      const largura = Math.max(220, Math.round(box.clientWidth || 0));
      box.innerHTML = svgColunas({
        largura: largura, altura: 190, cor: COR_VISITAS,
        rotulos: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'],
        valores: sem.map(x => x.media), dicas: dicasSemana, formata: fmtMedia,
      }) + '<ul class="sr-only">' + dicasSemana.map(t => '<li>' + t + '</li>').join('') + '</ul>';
      let top = -1;
      sem.forEach((x, w) => { if (x.media > 0 && (top < 0 || x.media > sem[top].media)) top = w; });
      if (leitura) leitura.textContent = top >= 0 ? 'Dia mais movimentado: ' + NOMES_SEMANA[top].toLowerCase() + ', com média de ' + fmtMedia(sem[top].media) + ' visitas. Toque numa coluna para ver o número.' : 'Nenhuma visita no período.';
    }

    // O portão: quantos acessos ao Drive foram liberados por cada modo.
    function renderPortao() {
      const el = document.getElementById('grafico-portao');
      if (!el) return;
      const d = serieDiaria;
      if (!d || !d.gate) { el.innerHTML = '<p class="metrics-nota">Sem dados do portão.</p>'; return; }
      const ini = Math.max(0, d.dias.length - metricsPeriodo);
      const modos = [['turnstile', 'Verificação automática'], ['email', 'Código por e-mail'], ['noscript', 'Sem JavaScript']];
      const vals = modos.map(m => (d.gate[m[0]] || []).slice(ini).reduce((t, v) => t + (v || 0), 0));
      const tot = vals.reduce((a, b) => a + b, 0);
      const sempre = Object.values(d.gateTotal || {}).reduce((a, b) => a + (b || 0), 0);
      const rodape = '<p class="metrics-nota">' + fmtN(tot) + ' acesso' + (tot === 1 ? '' : 's') + ' liberado' + (tot === 1 ? '' : 's') + ' nos últimos ' + metricsPeriodo + ' dias'
        + (sempre ? '; ' + fmtN(sempre) + ' desde que esta contagem existe (versão 2.0).' : '.') + '</p>';
      if (!tot) { el.innerHTML = rodape; return; }
      const max = Math.max(...vals);
      el.innerHTML = modos.map((m, i) => '<div><div class="barra-rot"><span>' + m[1] + '</span><b>' + fmtN(vals[i]) + ' · ' + Math.round(vals[i] / tot * 100) + '%</b></div>'
        + '<div class="barra-trilho"><i style="width:' + (vals[i] ? Math.max(1, vals[i] / max * 100) : 0).toFixed(1) + '%;background:' + COR_PORTAO + '"></i></div></div>').join('') + rodape;
    }

    // Cada projeto no período, com a barra da ordem escolhida e a curva das
    // visitas por dia (sparkline).
    function renderRanking() {
      const el = document.getElementById('metrics-ranking');
      if (!el) return;
      const d = serieDiaria;
      if (!d || !d.primeiroDia) { el.innerHTML = '<p class="empty">Ainda não há contagem por dia — os totais estão logo abaixo.</p>'; return; }
      const ini = Math.max(0, d.dias.length - metricsPeriodo);
      const linhas = [];
      for (const slug of Object.keys(d.projetos)) {
        const p = d.projetos[slug];
        const somaDe = arr => (arr || []).slice(ini).reduce((a, b) => a + b, 0);
        const v = p.views.slice(ini);
        const tv = somaDe(p.views), tc = somaDe(p.driveClicks), tg = somaDe(p.galeria);
        const tb = somaDe(p.baixarRedes) + somaDe(p.baixarMax);
        if (!tv && !tc && !tg && !tb) continue;
        linhas.push({ slug: slug, titulo: tituloDoProjeto(slug), views: tv, driveClicks: tc, galeria: tg, baixadas: tb, taxa: taxaAbertura(tc + tg, tv),
          serie: v.map((x, i) => d.dias[ini + i] < d.primeiroDia ? null : x) });
      }
      if (!linhas.length) { el.innerHTML = '<p class="empty">Nenhuma visita nos últimos ' + metricsPeriodo + ' dias.</p>'; return; }
      const k = metricsOrdem;
      linhas.sort((a, b) => (b[k] - a[k]) || (b.views - a.views) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
      const maxV = Math.max(1, ...linhas.map(l => l.views));
      const maxD = Math.max(1, ...linhas.map(l => l.driveClicks));
      const maxG = Math.max(1, ...linhas.map(l => l.galeria));
      const maxB = Math.max(1, ...linhas.map(l => l.baixadas));
      const barra = l => k === 'views' ? { pct: l.views / maxV * 100, cor: COR_VISITAS }
        : k === 'driveClicks' ? { pct: l.driveClicks / maxD * 100, cor: COR_DRIVE }
        : k === 'galeria' ? { pct: l.galeria / maxG * 100, cor: COR_GALERIA }
        : k === 'baixadas' ? { pct: l.baixadas / maxB * 100, cor: COR_REDES }
        : { pct: l.taxa * 100, cor: COR_GALERIA };
      const semVisita = Math.max(0, events.length - linhas.length);
      el.innerHTML = linhas.map(l => {
        const b = barra(l);
        return '<button type="button" class="rank-item" data-action="focaProjeto" data-slug="' + esc(l.slug) + '" aria-pressed="' + (l.slug === metricsProjeto) + '">'
          + '<span class="rank-nome">' + esc(l.titulo) + '</span>'
          + '<span class="rank-num">' + fmtN(l.views) + ' visitas · ' + fmtN(l.driveClicks) + ' Drive · ' + fmtN(l.galeria) + ' galeria · ' + fmtN(l.baixadas) + ' baixadas · ' + (l.views ? Math.round(l.taxa * 100) + '%' : '—') + '</span>'
          + '<span class="rank-barra"><span class="barra-trilho"><i style="width:' + Math.max(1, b.pct).toFixed(1) + '%;background:' + b.cor + '"></i></span>'
          + sparkline(l.serie, 72, 20, COR_VISITAS) + '</span></button>';
      }).join('') + (semVisita ? '<p class="rank-resto">' + semVisita + (semVisita === 1 ? ' projeto sem visita' : ' projetos sem visita') + ' no período.</p>' : '');
    }

    // ---- Métricas: aba Galeria ----
    // Role=tablist com setas, Home e End. Só uma aba na ordem do Tab
    // (tabindex roving); a outra se alcança pelas setas.
    function escolheAbaMetricas(aba, foco) {
      if (aba !== 'geral' && aba !== 'galeria') return;
      metricsAba = aba;
      ['geral', 'galeria'].forEach(function (a) {
        const t = document.getElementById('mtab-' + a);
        const p = document.getElementById('mpanel-' + a);
        const ativa = a === aba;
        if (t) { t.setAttribute('aria-selected', String(ativa)); t.tabIndex = ativa ? 0 : -1; if (ativa && foco) t.focus(); }
        if (p) p.hidden = !ativa;
      });
      if (aba === 'galeria') renderGaleria();
      else renderMetricas();
    }
    document.addEventListener('keydown', function (ev) {
      const t = ev.target && ev.target.closest ? ev.target.closest('[role="tab"][data-aba]') : null;
      if (!t) return;
      const abas = ['geral', 'galeria'];
      let i = abas.indexOf(t.dataset.aba);
      if (ev.key === 'ArrowRight') i = (i + 1) % abas.length;
      else if (ev.key === 'ArrowLeft') i = (i + abas.length - 1) % abas.length;
      else if (ev.key === 'Home') i = 0;
      else if (ev.key === 'End') i = abas.length - 1;
      else return;
      ev.preventDefault();
      escolheAbaMetricas(abas[i], true);
    });

    function nomeDoCapitulo(slug, nomes) {
      if (nomes && Object.hasOwn(nomes, slug)) return nomes[slug];
      const t = String(slug).replace(/-/g, ' ');
      return t.charAt(0).toUpperCase() + t.slice(1);
    }

    function fmtRazao(v) { return v === null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }

    // Desenha a aba Galeria do projeto escolhido (ou da soma de todos).
    function renderGaleria() {
      if (metricsAba !== 'galeria') return;
      const desc = document.getElementById('galeria-desc');
      const res = document.getElementById('galeria-resumo');
      const csv = document.getElementById('galeria-csv');
      const g = serieDiaria && serieDiaria.primeiroDia ? recorteGaleria(serieDiaria, metricsPeriodo, metricsProjeto) : null;
      const quem = metricsProjeto ? tituloDoProjeto(metricsProjeto) : 'todos os projetos';
      const aberturas = document.getElementById('grafico-galeria-aberturas');
      const baixadas = document.getElementById('grafico-galeria-baixadas');
      const bloco = document.getElementById('bloco-galeria-capitulos');
      aberturas.innerHTML = '';
      baixadas.innerHTML = '';
      document.getElementById('galeria-aberturas-legenda').innerHTML = '';
      document.getElementById('galeria-baixadas-legenda').innerHTML = '';
      document.getElementById('galeria-aberturas-desc').textContent = '';
      document.getElementById('galeria-baixadas-desc').textContent = '';
      bloco.hidden = true;
      if (csv) csv.disabled = !g;
      if (!g) {
        desc.textContent = serieDiaria ? 'Ainda não há contagem por dia.' : 'Não deu para carregar a contagem por dia. Toque em Atualizar para tentar de novo.';
        res.hidden = true;
        return;
      }
      desc.textContent = 'Últimos ' + metricsPeriodo + ' dias, ' + quem + (metricsProjeto ? '' : '. Escolha um projeto no filtro para ver os capítulos') + '.';
      const card = (num, lab, det, dica) => '<div class="resumo-card"' + (dica ? ' title="' + dica + '"' : '') + '><div class="resumo-num">' + num + '</div><div class="resumo-lab">' + lab + '</div>' + (det ? '<div class="resumo-delta">' + det + '</div>' : '') + '</div>';
      const baixou = g.totR + g.totM;
      const dG = g.temAnterior ? htmlVariacao(variacao(g.totG, g.antG), '%') : '';
      const dB = g.temAnterior ? htmlVariacao(variacao(baixou, g.antB), '%') : '';
      const dR = g.temAnterior && g.razao !== null && g.razaoAnt !== null
        ? htmlVariacao({ dir: Math.sign(Math.round((g.razao - g.razaoAnt) * 10)), valor: Math.abs(Math.round((g.razao - g.razaoAnt) * 10) / 10) }, '') : '';
      res.innerHTML = card(fmtN(g.totG), 'Abriram a galeria', dG || 'nos últimos ' + metricsPeriodo + ' dias')
        + card(fmtN(baixou), 'Fotos baixadas', dB || (fmtN(g.totR) + ' para redes · ' + fmtN(g.totM) + ' no máximo'))
        + card(fmtRazao(g.razao), 'Baixadas por abertura', dR || 'fotos baixadas ÷ aberturas', 'Fotos baixadas ÷ aberturas da galeria no período. Pode passar de 1: uma pessoa baixa várias fotos.');
      res.hidden = false;

      const largura = Math.max(240, Math.round(aberturas.clientWidth || 0));
      const item = (cor, nome, total) => '<span><i style="background:' + cor + '"></i>' + nome + ' <b>' + fmtN(total) + '</b></span>';
      if (!g.totG) {
        aberturas.innerHTML = '<div class="grafico-vazio">Nenhuma abertura da galeria no período.</div>';
      } else {
        aberturas.innerHTML = svgLinhas({ largura: largura, altura: largura < 560 ? 180 : 210, dias: g.dias, rotulosFim: largura >= 560,
          series: [{ nome: 'Abriram a galeria', curto: 'Galeria', cor: COR_GALERIA, valores: g.galeria }] }).svg;
        document.getElementById('galeria-aberturas-legenda').innerHTML = item(COR_GALERIA, 'Abriram a galeria', g.totG);
        const pico = indicePico(g.galeria);
        document.getElementById('galeria-aberturas-desc').textContent = fmtN(g.totG) + ' aberturas.' + (pico >= 0 ? ' Pico: ' + fmtN(g.galeria[pico]) + ' em ' + diaLongo(g.dias[pico]) + '.' : '')
          + (g.dias[0] < GALERIA_CONTAGEM_CERTA ? ' ' + NOTA_GALERIA_INFLADA : '');
      }
      aberturas.setAttribute('aria-label', 'Gráfico de linhas. Aberturas da galeria por dia, ' + quem + ': ' + fmtN(g.totG) + ' no período.');
      if (!baixou) {
        baixadas.innerHTML = '<div class="grafico-vazio">Nenhuma foto baixada no período.</div>';
      } else {
        baixadas.innerHTML = svgLinhas({ largura: largura, altura: largura < 560 ? 180 : 210, dias: g.dias, rotulosFim: largura >= 560,
          series: [
            { nome: 'Para redes', curto: 'Redes', cor: COR_REDES, valores: g.redes },
            { nome: 'Tamanho máximo', curto: 'Máximo', cor: COR_MAX, valores: g.max },
          ] }).svg;
        document.getElementById('galeria-baixadas-legenda').innerHTML = item(COR_REDES, 'Para redes', g.totR) + item(COR_MAX, 'Tamanho máximo', g.totM);
        document.getElementById('galeria-baixadas-desc').textContent = fmtN(baixou) + ' fotos baixadas.';
      }
      baixadas.setAttribute('aria-label', 'Gráfico de linhas. Fotos baixadas por dia, ' + quem + ': ' + fmtN(g.totR) + ' para redes e ' + fmtN(g.totM) + ' no tamanho máximo.');

      // Capítulos: só com um projeto escolhido que tem capítulos ligados.
      const ev = events.find(function (x) { return x.slug === metricsProjeto; });
      if (ev && ev.galeriaCapitulos) {
        bloco.hidden = false;
        const lista = document.getElementById('galeria-capitulos');
        const dc = document.getElementById('galeria-capitulos-desc');
        if (!g.capitulos.length) {
          dc.textContent = 'Nenhum capítulo foi aberto no período.';
          lista.innerHTML = '';
        } else {
          dc.textContent = 'Aberturas de cada capítulo nos últimos ' + metricsPeriodo + ' dias' + (g.temAnterior ? ', com a variação sobre o período anterior' : '') + '.';
          const max = Math.max(1, g.capitulos[0].total);
          lista.innerHTML = g.capitulos.map(function (c) {
            const v = g.temAnterior ? variacao(c.total, c.ant) : null;
            const delta = v ? ' · ' + (v.dir > 0 ? 'alta de ' : v.dir < 0 ? 'queda de ' : 'igual ') + (v.dir ? v.valor + '%' : '') : '';
            return '<li class="cap-item"><span class="cap-nome">' + esc(nomeDoCapitulo(c.slug, serieDiaria.nomesCapitulos && serieDiaria.nomesCapitulos[metricsProjeto])) + '</span><span class="cap-num">' + fmtN(c.total) + (c.total === 1 ? ' abertura' : ' aberturas') + delta + '</span>'
              + '<span class="barra-trilho"><i style="width:' + Math.max(1, c.total / max * 100).toFixed(1) + '%;background:' + COR_GALERIA + '"></i></span></li>';
          }).join('');
        }
      }
    }

    async function exportGaleriaCSV() {
      try {
        const d = serieDiaria || await api('GET', '/api/metrics/diario?dias=180');
        if (!d || !d.primeiroDia) return toast('Ainda não há contagem por dia para exportar.', 'err');
        const ini = Math.max(0, d.dias.findIndex(function (x) { return x >= d.primeiroDia; }));
        const rows = [];
        for (const slug of Object.keys(d.projetos).sort()) {
          if (metricsProjeto && slug !== metricsProjeto) continue;
          const p = d.projetos[slug];
          const caps = (d.capitulos && d.capitulos[slug]) || {};
          for (let i = ini; i < d.dias.length; i++) {
            const de = function (arr) { return (arr && arr[i]) || 0; };
            rows.push({ dia: d.dias[i], slug: slug, capitulo: '', aberturas: de(p.galeria), baixadas_redes: de(p.baixarRedes), baixadas_max: de(p.baixarMax) });
            for (const cap of Object.keys(caps).sort()) {
              rows.push({ dia: d.dias[i], slug: slug, capitulo: cap, aberturas: de(caps[cap]), baixadas_redes: '', baixadas_max: '' });
            }
          }
        }
        if (!rows.length) return toast('Nenhuma abertura da galeria por dia ainda.', 'err');
        downloadCSV('galeria-por-dia-' + csvDate() + '.csv', ['dia', 'slug', 'capitulo', 'aberturas', 'baixadas_redes', 'baixadas_max'], rows);
      } catch(err) {
        toast(err.message || 'Erro ao exportar a galeria por dia.', 'err');
      }
    }

    // ---- Métricas: contas puras ----
    // Sem DOM e sem estado de fora: tests/painel.test.js tira cada uma deste
    // arquivo e a executa no node (a mesma técnica dos pares cliente/servidor
    // de tests/security.test.js). Se mudar o nome ou a assinatura, o teste
    // avisa que precisa ser reapontado.

    // Escala do eixo y: topo "redondo" e de 3 a 6 linhas de grade, em passos
    // inteiros (contagem de gente não tem meia pessoa).
    function escalaMetricas(max) {
      const alvo = Math.max(4, Math.ceil(max));
      const bruto = alvo / 4;
      const pot = Math.pow(10, Math.floor(Math.log10(bruto)));
      const mult = pot >= 10 ? [1, 2, 2.5, 5, 10] : [1, 2, 5, 10];
      let passo = 10 * pot;
      for (const m of mult) { if (m * pot >= bruto) { passo = m * pot; break; } }
      const topo = Math.ceil(alvo / passo) * passo;
      const marcas = [];
      for (let v = 0; v <= topo; v += passo) marcas.push(v);
      return { topo: topo, marcas: marcas };
    }

    // O recorte do período: os N dias até hoje, somados em todos os projetos
    // (ou só no escolhido), e a soma dos N dias ANTERIORES para a comparação.
    // Dia anterior ao primeiro dia da série vale null — "sem dado", não zero:
    // antes dele a contagem por dia não existia. Comparação só quando o
    // período anterior inteiro já tinha contagem; senão a "queda" seria só o
    // começo da série.
    function recorteMetricas(d, n, slug) {
      const total = d.dias.length;
      const ini = Math.max(0, total - n);
      const projs = slug ? (d.projetos[slug] ? [d.projetos[slug]] : []) : Object.values(d.projetos);
      // Campo ausente vale zero: a série de antes da galeria (v2.2) só tinha
      // visitas e Drive.
      const soma = (campo, i) => projs.reduce((t, p) => t + ((p[campo] && p[campo][i]) || 0), 0);
      const views = [], drive = [], galeria = [], redes = [], max = [];
      for (let i = ini; i < total; i++) {
        const semDado = !d.primeiroDia || d.dias[i] < d.primeiroDia;
        views.push(semDado ? null : soma('views', i));
        drive.push(semDado ? null : soma('driveClicks', i));
        galeria.push(semDado ? null : soma('galeria', i));
        redes.push(semDado ? null : soma('baixarRedes', i));
        max.push(semDado ? null : soma('baixarMax', i));
      }
      const antIni = ini - n;
      const temAnterior = antIni >= 0 && !!d.primeiroDia && d.dias[antIni] >= d.primeiroDia;
      let antV = 0, antD = 0, antG = 0, antB = 0;
      if (temAnterior) {
        for (let i = antIni; i < ini; i++) {
          antV += soma('views', i); antD += soma('driveClicks', i); antG += soma('galeria', i);
          antB += soma('baixarRedes', i) + soma('baixarMax', i);
        }
      }
      const tot = arr => arr.reduce((t, v) => t + (v || 0), 0);
      return {
        dias: d.dias.slice(ini), views: views, drive: drive, galeria: galeria, redes: redes, max: max,
        totV: tot(views), totD: tot(drive), totG: tot(galeria), totR: tot(redes), totM: tot(max),
        antV: antV, antD: antD, antG: antG, antB: antB, temAnterior: temAnterior,
      };
    }

    // A aba Galeria: o recorte de recorteMetricas mais a razão baixadas ÷
    // aberturas (null sem abertura) e, com um projeto escolhido, o ranking de
    // capítulos (aberturas no período e no anterior, do maior para o menor).
    function recorteGaleria(d, n, slug) {
      const r = recorteMetricas(d, n, slug);
      const razao = r.totG > 0 ? (r.totR + r.totM) / r.totG : null;
      const razaoAnt = r.temAnterior && r.antG > 0 ? r.antB / r.antG : null;
      const total = d.dias.length;
      const ini = Math.max(0, total - n);
      const porCap = slug && d.capitulos && d.capitulos[slug] ? d.capitulos[slug] : {};
      const capitulos = Object.keys(porCap).map(function (c) {
        const arr = porCap[c];
        let t = 0, a = 0;
        for (let i = ini; i < total; i++) t += arr[i] || 0;
        if (r.temAnterior) for (let i = ini - n; i < ini; i++) a += arr[i] || 0;
        return { slug: c, total: t, ant: a };
      }).filter(function (c) { return c.total > 0; })
        .sort(function (x, y) { return (y.total - x.total) || x.slug.localeCompare(y.slug, 'pt-BR'); });
      return { dias: r.dias, galeria: r.galeria, redes: r.redes, max: r.max, totG: r.totG, totR: r.totR, totM: r.totM,
        antG: r.antG, antB: r.antB, temAnterior: r.temAnterior, razao: razao, razaoAnt: razaoAnt, capitulos: capitulos };
    }

    // Taxa de abertura = (abriram o Drive + abriram a galeria) ÷ visitas, de 0 a 1
    // e LIMITADA a 100%. Passava de 100%: quem chega à galeria pelo Google abre
    // a URL da galeria direto, sem passar pela página do projeto (que é onde
    // a visita é contada), então as aberturas podem superar as visitas. Mais
    // de 100% não é "mais de todos": é abertura sem visita, e o número honesto
    // para exibir é "100%". Sem visita, 0 (quem exibe mostra "—").
    function taxaAbertura(abertas, visitas) {
      if (!(visitas > 0) || !(abertas > 0)) return 0;
      return Math.min(1, abertas / visitas);
    }

    // O mesmo número em % inteiro para a tela, ou null sem visita.
    function pctTaxa(abertas, visitas) {
      return visitas > 0 ? Math.round(taxaAbertura(abertas, visitas) * 100) : null;
    }

    // Variação de um período para o outro, em % inteiro. null quando não há
    // base (o anterior foi zero): "+∞%" não informa nada.
    function variacao(atual, antes) {
      if (!antes) return null;
      const pct = Math.round((atual - antes) / antes * 100);
      return { dir: Math.sign(pct), valor: Math.abs(pct) };
    }

    // O dia de maior valor (o mais recente, no empate); -1 se nenhum passa de 0.
    function indicePico(valores) {
      let k = -1;
      valores.forEach((v, i) => { if (v !== null && v > 0 && (k < 0 || v >= valores[k])) k = i; });
      return k;
    }

    // Média por dia da semana (0 = domingo). Dia sem dado (null) não entra —
    // senão os dias de antes da contagem puxariam a média para baixo.
    function mediaPorSemana(dias, valores) {
      const soma = [0, 0, 0, 0, 0, 0, 0], qtd = [0, 0, 0, 0, 0, 0, 0];
      dias.forEach((dia, i) => {
        if (valores[i] === null) return;
        const w = new Date(dia + 'T12:00:00Z').getUTCDay();
        soma[w] += valores[i];
        qtd[w]++;
      });
      return soma.map((s, w) => ({ media: qtd[w] ? s / qtd[w] : 0, dias: qtd[w] }));
    }

    function diaCurto(dia) { return dia.slice(8, 10) + '/' + dia.slice(5, 7); }
    function diaLongo(dia) {
      return ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(dia + 'T12:00:00Z').getUTCDay()] + ', ' + diaCurto(dia);
    }

    // Quais dias ganham rótulo no eixo x: todos até 8; acima disso, uns cinco,
    // contados de HOJE para trás (o último rótulo é sempre hoje) e espaçados
    // por igual — o primeiro só entra se não encostar no segundo.
    function marcasX(n) {
      if (n <= 0) return [];
      if (n <= 8) return Array.from({ length: n }, (_, i) => i);
      const passo = Math.ceil((n - 1) / 4);
      const out = [];
      for (let i = n - 1; i >= 0; i -= passo) out.unshift(i);
      if (out[0] !== 0 && out[0] >= passo * 0.75) out.unshift(0);
      return out;
    }

    // Onde fica o dia i e o valor v, na geometria que svgLinhas devolveu.
    function geoX(g, i) { return g.esq + (g.n <= 1 ? g.w / 2 : i * g.w / (g.n - 1)); }
    function geoY(g, v) { return g.cima + g.h - v / g.topo * g.h; }

    // Gráfico de linhas em SVG, como texto (entra por innerHTML). Um eixo y
    // só — nunca dois. Dia sem dado (null) interrompe a linha em vez de
    // desenhá-la no zero. Grade e eixos recessivos; rótulos na tinta do texto;
    // só o pico das visitas leva número. Com espaço (rotulosFim), cada linha
    // leva o nome na ponta — a legenda acima existe sempre.
    function svgLinhas(o) {
      const n = o.dias.length;
      let max = 0;
      o.series.forEach(se => se.valores.forEach(v => { if (v !== null && v > max) max = v; }));
      const escala = escalaMetricas(max);
      const rotY = escala.marcas.map(m => m.toLocaleString('pt-BR'));
      const esq = 10 + 7 * Math.max(...rotY.map(t => t.length));
      const dir = o.rotulosFim ? 62 : 12;
      const cima = 18, baixo = 26;
      const g = { largura: o.largura, altura: o.altura, esq: esq, cima: cima, w: Math.max(10, o.largura - esq - dir), h: Math.max(10, o.altura - cima - baixo), n: n, topo: escala.topo };
      const r1 = v => Math.round(v * 10) / 10;
      const x = i => r1(geoX(g, i));
      const y = v => r1(geoY(g, v));
      let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + o.largura + ' ' + o.altura + '" width="' + o.largura + '" height="' + o.altura + '" aria-hidden="true" focusable="false" data-pontos="' + n + '">';
      escala.marcas.forEach((m, k) => {
        s += '<line x1="' + esq + '" x2="' + r1(esq + g.w) + '" y1="' + y(m) + '" y2="' + y(m) + '" stroke="' + (m === 0 ? '#383835' : '#2c2c2a') + '" stroke-width="1"/>'
          + '<text x="' + (esq - 6) + '" y="' + y(m) + '" dy="0.32em" text-anchor="end" fill="#898781" font-size="11">' + rotY[k] + '</text>';
      });
      marcasX(n).forEach(i => {
        const ancora = n > 1 && i === 0 ? 'start' : n > 1 && i === n - 1 ? 'end' : 'middle';
        s += '<text x="' + x(i) + '" y="' + (cima + g.h + 18) + '" text-anchor="' + ancora + '" fill="#898781" font-size="11">' + diaCurto(o.dias[i]) + '</text>';
      });
      const pontas = [];
      o.series.forEach(se => {
        let d = '', novo = true, ultimo = -1;
        se.valores.forEach((v, i) => {
          if (v === null) { novo = true; return; }
          d += (novo ? 'M' : 'L') + x(i) + ' ' + y(v);
          novo = false;
          ultimo = i;
        });
        if (d) s += '<path d="' + d + '" fill="none" stroke="' + se.cor + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
        if (ultimo >= 0) pontas.push({ x: x(ultimo), y: y(se.valores[ultimo]), cor: se.cor, nome: se.curto || se.nome });
      });
      // Ponta de cada linha: um ponto com anel da cor do fundo (separa as
      // duas quando se encostam) e, com espaço, o nome — afastados se colidem.
      // Com três linhas (visitas, Drive, galeria) os nomes podem se encostar:
      // de cima para baixo, cada um fica pelo menos 13 px abaixo do anterior,
      // e o grupo é recentrado na altura média dos pontos.
      if (o.rotulosFim && pontas.length > 1) {
        const ordem = pontas.slice().sort((a, b) => a.y - b.y);
        let ty = [];
        ordem.forEach((p, k) => { ty.push(k ? Math.max(p.y, ty[k - 1] + 13) : p.y); });
        const desvio = ordem.reduce((t, p, k) => t + (ty[k] - p.y), 0) / ordem.length;
        ty = ty.map(v => v - desvio);
        ordem.forEach((p, k) => { if (Math.abs(ty[k] - p.y) > 0.01) p.ty = ty[k]; });
      }
      pontas.forEach(p => {
        s += '<circle cx="' + p.x + '" cy="' + p.y + '" r="3" fill="' + p.cor + '" stroke="#141414" stroke-width="2"/>';
        if (o.rotulosFim) s += '<text x="' + r1(p.x + 8) + '" y="' + r1(p.ty === undefined ? p.y : p.ty) + '" dy="0.32em" fill="#c9c4be" font-size="11">' + p.nome + '</text>';
      });
      // O pico da primeira série (visitas): o único número dentro do gráfico.
      const pico = o.series.length ? indicePico(o.series[0].valores) : -1;
      if (pico >= 0) {
        const px = x(pico), py = y(o.series[0].valores[pico]);
        const ancora = px < esq + 24 ? 'start' : px > esq + g.w - 24 ? 'end' : 'middle';
        s += '<circle cx="' + px + '" cy="' + py + '" r="4" fill="' + o.series[0].cor + '" stroke="#141414" stroke-width="2"/>'
          + '<text x="' + px + '" y="' + r1(py - 9 < cima ? py + 17 : py - 9) + '" text-anchor="' + ancora + '" fill="#f0ebe5" font-size="11" font-weight="600">' + o.series[0].valores[pico].toLocaleString('pt-BR') + '</text>';
      }
      // A cruz do ponteiro: escondida até alguém passar o dedo ou o mouse.
      s += '<g class="cruz" visibility="hidden"><line x1="0" x2="0" y1="' + cima + '" y2="' + r1(cima + g.h) + '" stroke="#6b6a66" stroke-width="1"/>';
      o.series.forEach(se => { s += '<circle r="4" cx="0" cy="0" fill="' + se.cor + '" stroke="#141414" stroke-width="2"/>'; });
      return { svg: s + '</g></svg>', geo: g };
    }

    // Colunas (dia da semana), com a ponta de dado arredondada em 4 px e
    // presa à linha de base; a área de toque é a faixa inteira da coluna,
    // maior que a marca. Só a maior leva o número.
    function svgColunas(o) {
      const n = o.valores.length;
      const max = Math.max(0, ...o.valores);
      const escala = escalaMetricas(max);
      const rotY = escala.marcas.map(m => m.toLocaleString('pt-BR'));
      const esq = 10 + 7 * Math.max(...rotY.map(t => t.length));
      const cima = 18, baixo = 24, dir = 4;
      const w = Math.max(10, o.largura - esq - dir), h = Math.max(10, o.altura - cima - baixo);
      const banda = w / n;
      const larg = Math.max(4, Math.min(44, banda * 0.72));
      const r1 = v => Math.round(v * 10) / 10;
      const y = v => cima + h - v / escala.topo * h;
      const base = cima + h;
      let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + o.largura + ' ' + o.altura + '" width="' + o.largura + '" height="' + o.altura + '" aria-hidden="true" focusable="false" data-colunas="' + n + '">';
      escala.marcas.forEach((m, k) => {
        s += '<line x1="' + esq + '" x2="' + r1(esq + w) + '" y1="' + r1(y(m)) + '" y2="' + r1(y(m)) + '" stroke="' + (m === 0 ? '#383835' : '#2c2c2a') + '" stroke-width="1"/>'
          + '<text x="' + (esq - 6) + '" y="' + r1(y(m)) + '" dy="0.32em" text-anchor="end" fill="#898781" font-size="11">' + rotY[k] + '</text>';
      });
      let maior = -1;
      o.valores.forEach((v, i) => { if (v > 0 && (maior < 0 || v > o.valores[maior])) maior = i; });
      o.valores.forEach((v, i) => {
        const cx = esq + banda * i + banda / 2, x0 = cx - larg / 2, ty = y(v), alt = base - ty;
        if (alt >= 0.5) {
          const r = Math.min(4, alt, larg / 2);
          s += '<path d="M' + r1(x0) + ' ' + r1(base) + 'V' + r1(ty + r) + 'Q' + r1(x0) + ' ' + r1(ty) + ' ' + r1(x0 + r) + ' ' + r1(ty)
            + 'H' + r1(x0 + larg - r) + 'Q' + r1(x0 + larg) + ' ' + r1(ty) + ' ' + r1(x0 + larg) + ' ' + r1(ty + r) + 'V' + r1(base) + 'Z" fill="' + o.cor + '"/>';
        }
        s += '<text x="' + r1(cx) + '" y="' + (base + 17) + '" text-anchor="middle" fill="#898781" font-size="11">' + o.rotulos[i] + '</text>';
        if (i === maior) s += '<text x="' + r1(cx) + '" y="' + r1(ty - 6) + '" text-anchor="middle" fill="#f0ebe5" font-size="11" font-weight="600">' + o.formata(v) + '</text>';
        s += '<rect x="' + r1(esq + banda * i) + '" y="' + cima + '" width="' + r1(banda) + '" height="' + r1(h + baixo) + '" fill="transparent" data-coluna="' + i + '"><title>' + o.dicas[i] + '</title></rect>';
      });
      return s + '</svg>';
    }

    // Linha pequena (sparkline): só a forma, sem eixo; null interrompe.
    function sparkline(valores, largura, altura, cor) {
      const n = valores.length;
      let max = 0;
      valores.forEach(v => { if (v !== null && v > max) max = v; });
      const r1 = v => Math.round(v * 10) / 10;
      let d = '', novo = true;
      valores.forEach((v, i) => {
        if (v === null) { novo = true; return; }
        const px = n <= 1 ? largura / 2 : 1 + i * (largura - 2) / (n - 1);
        const py = altura - 2 - (max ? v / max * (altura - 4) : 0);
        d += (novo ? 'M' : 'L') + r1(px) + ' ' + r1(py);
        novo = false;
      });
      return '<svg width="' + largura + '" height="' + altura + '" viewBox="0 0 ' + largura + ' ' + altura + '" aria-hidden="true" focusable="false">'
        + (d ? '<path d="' + d + '" fill="none" stroke="' + cor + '" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>' : '') + '</svg>';
    }

    // ---- Total desde o início (a tabela de antes) ----
    function renderMetrics() {
      const body = document.getElementById('metrics-body');
      const key = metricsSort.key;
      const dir = metricsSort.dir === 'asc' ? 1 : -1;
      const taxa = m => taxaAbertura((m.driveClicks || 0) + (m.galeriaViews || 0), m.views || 0);
      const baixou = m => (m.baixarRedes || 0) + (m.baixarMax || 0);
      const num = (m, k) => k === 'driveClicks' ? (m.driveClicks || 0) : k === 'taxa' ? taxa(m) : k === 'baixar' ? baixou(m) : k === 'galeria' ? (m.galeriaViews || 0) : (m.views || 0);
      const rowsData = [...metricsData].sort((a, b) => (num(a, key) - num(b, key)) * dir);
      const maxViews = metricsData.reduce((mx, m) => Math.max(mx, m.views || 0), 0) || 1;
      const ind = k => k === metricsSort.key ? '<span class="sort-ind">' + (metricsSort.dir === 'asc' ? '▲' : '▼') + '</span>' : '';
      const sortAttr = k => k === metricsSort.key ? ' aria-sort="' + (metricsSort.dir === 'asc' ? 'ascending' : 'descending') + '"' : '';
      const rows = rowsData.map(m => {
        const pct = Math.max(2, Math.round((m.views || 0) / maxViews * 100));
        return '<tr>'
          + '<td>' + esc(m.title) + '<span class="slug-mini"><br><span style="font-size:.7rem;color:var(--text3)">/' + esc(m.slug) + '</span></span></td>'
          + '<td class="views-cell"><span class="views-bar" style="width:' + pct + '%"></span><span class="views-badge">' + fmtN(m.views) + '</span></td>'
          + '<td><span class="views-badge">' + fmtN(m.driveClicks) + '</span></td>'
          + '<td><span class="views-badge">' + ((m.views || 0) ? Math.round(taxa(m) * 100) + '%' : '—') + '</span></td>'
          + '<td><span class="views-badge">' + fmtN(m.galeriaViews || 0) + '</span></td>'
          + '<td><span class="views-badge" title="Para redes / tamanho máximo">' + (baixou(m) ? fmtN(m.baixarRedes || 0) + ' / ' + fmtN(m.baixarMax || 0) : '—') + '</span></td>'
          + '</tr>';
      }).join('');
      body.innerHTML = '<table class="metrics-table"><thead><tr>'
        + '<th scope="col">Projeto</th>'
        + '<th scope="col" class="sortable" data-action="sortMetrics" data-sort="views" title="Visitantes únicos por hora"' + sortAttr('views') + '>Visitas' + ind('views') + '</th>'
        + '<th scope="col" class="sortable" data-action="sortMetrics" data-sort="driveClicks" title="Quantos abriram o link do Drive"' + sortAttr('driveClicks') + '>Drive' + ind('driveClicks') + '</th>'
        + '<th scope="col" class="sortable" data-action="sortMetrics" data-sort="taxa" title="' + DICA_TAXA + '"' + sortAttr('taxa') + '>Taxa' + ind('taxa') + '</th>'
        + '<th scope="col" class="sortable" data-action="sortMetrics" data-sort="galeria" title="Quantos abriram a galeria do site"' + sortAttr('galeria') + '>Galeria' + ind('galeria') + '</th>'
        + '<th scope="col" class="sortable" data-action="sortMetrics" data-sort="baixar" title="Fotos baixadas na galeria do site: para redes / tamanho máximo"' + sortAttr('baixar') + '>Galeria ↓' + ind('baixar') + '</th>'
        + '</tr></thead><tbody>' + rows + '</tbody></table>';
    }

    function sortMetrics(key) {
      if (metricsSort.key === key) metricsSort.dir = metricsSort.dir === 'desc' ? 'asc' : 'desc';
      else { metricsSort.key = key; metricsSort.dir = 'desc'; }
      // Uma ordenação só: o cabeçalho clicado também ordena a lista "Projetos
      // no período" (antes eram os chips, que saíram).
      const paraRanking = { views: 'views', driveClicks: 'driveClicks', taxa: 'taxa', galeria: 'galeria', baixar: 'baixadas' };
      if (paraRanking[key]) ordenaRanking({ dataset: { ordem: paraRanking[key] } });
      renderMetrics();
    }

    // ---- Change password ----
    async function changePassword() {
      const p0 = document.getElementById('cur-pass').value;
      const p1 = document.getElementById('new-pass').value;
      const p2 = document.getElementById('new-pass2').value;
      if (!p0) return toast('Digite a senha atual.', 'err');
      if (!p1) return toast('Digite a nova senha.', 'err');
      if (p1 !== p2) return toast('As senhas não coincidem.', 'err');
      // Interpola PASSWORD_MIN_LENGTH (security.js) para não divergir do mínimo
      // real do servidor. Regras finas (classes, padrões) ficam só no servidor.
      if (p1.length < ${PASSWORD_MIN_LENGTH}) return toast('Senha muito curta (mínimo ${PASSWORD_MIN_LENGTH} caracteres).', 'err');
      const ok = await confirmDialog({
        title: 'Trocar senha',
        message: 'Você está prestes a trocar a senha de acesso ao painel.',
        confirmLabel: 'Trocar senha',
        danger: true,
        typeToConfirm: 'TROCAR',
      });
      if (!ok) return;
      try {
        await api('PUT', '/api/settings/password', { atual: p0, password: p1 });
        document.getElementById('cur-pass').value = '';
        document.getElementById('new-pass').value = '';
        document.getElementById('new-pass2').value = '';
        toast('Senha alterada com sucesso!', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao alterar senha.', 'err');
      }
    }

    // ---- Sair dos outros aparelhos ----
    // Confirmação simples, sem digitar: nenhum dado se perde, só as outras
    // sessões caem (e entram de novo com a senha). O servidor diz quantas
    // encerrou; o aviso conta por extenso.
    function avisoSessoesEncerradas(n) {
      if (!n) return 'Nenhuma outra sessão estava aberta.';
      return n === 1 ? '1 sessão encerrada.' : n + ' sessões encerradas.';
    }
    async function revokeOtherSessions(btn) {
      const ok = await confirmDialog({
        title: 'Sair dos outros aparelhos',
        message: 'A sessão do painel será encerrada em todos os outros aparelhos. Esta continua aberta.',
        confirmLabel: 'Encerrar sessões',
      });
      if (!ok) return;
      // Desligado enquanto corre: cada pedido grava o marcador no KV (cota de
      // 1000 escritas por dia), e um duplo toque gastaria duas.
      btn.disabled = true;
      try {
        const res = await api('POST', '/api/sessions/revoke-others');
        toast(avisoSessoesEncerradas(Number(res.encerradas) || 0), 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao encerrar as outras sessões.', 'err');
      } finally {
        btn.disabled = false;
      }
    }

    // ---- Backup ----
    // O lembrete "Último backup: …" de Ajustes → Dados. O servidor guarda só o
    // instante da última entrega (ISO); o texto sai aqui, por dia do CALENDÁRIO
    // de São Paulo (hojeEmSaoPaulo, acima): às 00:10 o backup das 23:50 já é de
    // ontem, embora tenha 20 minutos. Nunca baixado, ou há mais de 30 dias, vira
    // aviso (velho).
    function textoUltimoBackup(iso, agora) {
      const LIMITE_DIAS = 30;
      const quando = iso ? new Date(iso) : null;
      if (!quando || isNaN(quando.getTime())) return { texto: 'Nenhum backup baixado ainda.', velho: true };
      const dia = hojeEmSaoPaulo(quando);
      const dias = Math.round((Date.parse(hojeEmSaoPaulo(agora) + 'T12:00:00Z') - Date.parse(dia + 'T12:00:00Z')) / 86400000);
      // Relógio do navegador atrás do servidor: um backup "do futuro" é de hoje.
      if (dias <= 0) return { texto: 'Último backup: hoje', velho: false };
      if (dias === 1) return { texto: 'Último backup: ontem', velho: false };
      return {
        texto: 'Último backup: há ' + dias + ' dias (' + dia.slice(8, 10) + '/' + dia.slice(5, 7) + '/' + dia.slice(0, 4) + ')',
        velho: dias > LIMITE_DIAS,
      };
    }
    function mostraUltimoBackup() {
      const el = document.getElementById('backup-ultimo');
      if (!el) return;
      const r = textoUltimoBackup(backupUltimo, new Date());
      el.textContent = r.texto;
      el.classList.toggle('aviso', r.velho);
    }
    // O cabeçalho X-Backup-Consentimento diz se o registro de consentimento
    // veio inteiro: sem o D1 o arquivo sai sem ele, e acima do teto só com os
    // aceites mais recentes (docs/RELEASE.md, "Backup do registro de
    // consentimento"). Os dois casos avisam em vermelho: o dono não pode
    // guardar o arquivo achando que a prova de aceite está dentro.
    function avisoDoBackup(consentimento, contas, saidas) {
      if (saidas === 'ausente') return { texto: 'Backup baixado, mas SEM quem saiu da busca pelo rosto (o banco não respondeu). Baixe de novo mais tarde.', tipo: 'err' };
      if (contas === 'ausente') return { texto: 'Backup baixado, mas SEM a prestação de contas (o banco não respondeu). Tente de novo mais tarde.' + (consentimento === 'ausente' || consentimento === 'parcial' ? ' O registro de consentimento também não veio inteiro.' : ''), tipo: 'err' };
      if (consentimento === 'ausente') return { texto: 'Backup baixado, mas SEM o registro de consentimento (o banco não respondeu). Tente de novo mais tarde.', tipo: 'err' };
      if (consentimento === 'parcial') return { texto: 'Backup baixado com só os aceites mais recentes. O registro inteiro sai pelo wrangler d1 export.', tipo: 'err' };
      return { texto: 'Backup baixado.', tipo: 'ok' };
    }
    // O que o restore fez com o registro de consentimento (backup v3) — o que
    // entrou e o que não entrou, dito. Backup v1/v2 não traz a seção: vazio.
    function textoConsentRestaurado(res) {
      let t = '';
      if (res.consentSkipped) t = ' O registro de consentimento não entra na prévia (dados pessoais).';
      else if (typeof res.consentAdded === 'number') {
        const s = n => (n !== 1 ? 's' : '');
        t = ' Consentimento: ' + res.consentAdded + ' aceite' + s(res.consentAdded) + ' novo' + s(res.consentAdded)
          + (res.consentDuplicates ? ', ' + res.consentDuplicates + ' já existia' + (res.consentDuplicates !== 1 ? 'm' : '') : '')
          + (res.consentRejected ? ', ' + res.consentRejected + ' recusado' + s(res.consentRejected) + ' (inválido' + s(res.consentRejected) + ')' : '')
          + (res.consentExpired ? ', ' + res.consentExpired + ' vencido' + s(res.consentExpired) + ' (fora da retenção)' : '')
          + '.';
      } else if (res.consentMissingInBackup) t = ' Este arquivo saiu sem o registro de consentimento.';
      if (res.consentError) t += ' ' + res.consentError;
      return t;
    }
    // Um fetch, e não um link: com a sessão expirada, o navegador mostrava o JSON
    // do erro. O 401 vai ao login, como no api().
    async function downloadBackup() {
      let res;
      try { res = await fetch('/api/backup'); } catch { toast('Sem conexão — o backup não foi baixado.', 'err'); return; }
      if (res.status === 401) { vaiParaOLogin(); return; }
      if (!res.ok) { const data = await res.json().catch(() => ({})); toast(data.error || 'Erro ' + res.status + ' ao baixar o backup.', 'err'); return; }
      let blob;
      try { blob = await res.blob(); } catch { toast('A conexão caiu no meio — o backup não foi baixado.', 'err'); return; }
      salvaArquivo(blob, (/filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '') || [])[1] || 'fotos-backup.json');
      const aviso = avisoDoBackup(res.headers.get('X-Backup-Consentimento'), res.headers.get('X-Backup-Contas'), res.headers.get('X-Backup-Saidas'));
      toast(aviso.texto, aviso.tipo);
      // O servidor já marcou a entrega; aqui a linha de Ajustes muda no lugar,
      // sem recarregar a página.
      backupUltimo = new Date().toISOString();
      mostraUltimoBackup();
    }
    function salvaArquivo(blob, nome) {
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    }

    // ---- Dados de uma pessoa (LGPD, art. 18, #531) ----
    // A busca e o texto da resposta são do servidor (src/titular.js). Aqui só se marca
    // o que é da pessoa: o igual já vem marcado, o parecido não.
    async function procuraPessoa() {
      const p = {};
      ['nome', 'email', 'telefone'].forEach(k => { p[k] = document.getElementById('ti-' + k).value.trim(); });
      const nota = document.getElementById('ti-nota'), btn = document.getElementById('ti-btn');
      if (btn.disabled) return;
      btn.disabled = true;
      nota.textContent = 'Procurando…';
      try {
        const r = await api('POST', '/api/titular', p);
        nota.textContent = '';
        btn.disabled = false;
        mostraPessoa(p, r, btn);
      } catch (err) {
        nota.textContent = err.message || 'Não deu para procurar.';
        btn.disabled = false;
      }
    }

    function mostraPessoa(p, r, btn) {
      const folha = abreFolha('ti-sheet', 'Dados de uma pessoa', '', btn);
      const q = folha.q;
      const achados = r.grupos.flatMap(g => g.achados), iguais = achados.filter(a => a.igual).length;
      const linha = l => '<li><b>' + esc(l[0]) + ':</b> ' + esc(l[1]) + '</li>';
      q('#pa-aviso').textContent = !achados.length ? 'Nada com isso no site.'
        : achados.length + (achados.length === 1 ? ' registro. ' : ' registros. ')
          + (iguais === achados.length ? 'Confira se é mesmo a pessoa.' : (iguais ? 'Já marquei os iguais ao que você escreveu.' : 'Nenhum é igual ao que você escreveu.') + ' Nos outros, marque só o que for dela.');
      q('#pa-corpo').innerHTML =
        (r.falhas.length ? '<p class="pa-alerta" role="alert">Não deu para ler ' + esc(r.falhas.join(', ')) + '. Procure de novo antes de responder.</p>' : '')
        + '<div id="ti-lista">' + r.grupos.map(g => '<fieldset class="ti-grupo"><legend>' + esc(g.titulo) + '</legend>'
          + g.achados.map(a => '<div class="ti-achado"><label><input type="checkbox" value="' + esc(a.id) + '"' + (a.igual ? ' checked' : '') + '><span>' + esc(a.titulo) + '</span></label>'
            + '<ul>' + a.linhas.slice(0, 2).map(linha).join('') + '</ul>'
            + (a.linhas.length > 2 ? '<details><summary>Ver tudo</summary><ul>' + a.linhas.slice(2).map(linha).join('') + '</ul></details>' : '') + '</div>').join('')
          + (g.mais ? '<p class="pa-falta">Há mais ' + g.mais + ' que se parecem. Escreva o nome completo para chegar neles.</p>' : '') + '</fieldset>').join('') + '</div>'
        + '<div id="ti-resposta" hidden><p class="pa-falta">Antes de mandar, confirme que quem pediu é a própria pessoa ou o responsável por ela.</p>'
        + '<div class="field"><label for="ti-texto">Resposta (dá para mudar)</label><textarea id="ti-texto"></textarea></div>'
        + '<div class="export-grid"><button type="button" class="btn-sm" id="ti-volta">Voltar à lista</button><button type="button" class="btn-sm" id="ti-baixa">⬇ Baixar</button></div></div>';
      if (r.falhas.length) return;
      // O botão principal é sempre o próximo passo: preparar e, depois, copiar.
      const passo = document.createElement('button');
      passo.type = 'button';
      passo.id = 'ti-passo';
      passo.className = 'confirm-ok';
      q('.confirm-foot').appendChild(passo);
      const texto = q('#ti-texto');
      const mostra = resposta => {
        q('#ti-lista').hidden = q('#pa-aviso').hidden = resposta;
        q('#ti-resposta').hidden = !resposta;
        passo.textContent = resposta ? 'Copiar resposta' : 'Preparar resposta';
      };
      mostra(false);
      const prepara = async () => {
        const escolhidos = Array.from(q('#ti-lista').querySelectorAll('input:checked'), el => el.value);
        const pronta = await api('POST', '/api/titular', Object.assign({ escolhidos: escolhidos }, p));
        if (!folha.aberta()) return;
        texto.value = pronta.texto;
        mostra(true);
        // Do começo: o cursor fica no fim do que foi posto na caixa.
        texto.setSelectionRange(0, 0);
        texto.scrollTop = 0;
      };
      const copia = async () => {
        try {
          await navigator.clipboard.writeText(texto.value);
          passo.textContent = 'Copiada';
        } catch (e) {
          texto.select();
          passo.textContent = 'Copie à mão';
        }
      };
      passo.addEventListener('click', async () => {
        passo.disabled = true;
        try { await (q('#ti-resposta').hidden ? prepara() : copia()); } catch (err) { toast(err.message || 'Não deu para preparar.', 'err'); }
        passo.disabled = false;
        passo.focus();
      });
      q('#ti-volta').addEventListener('click', () => { mostra(false); passo.focus(); });
      q('#ti-baixa').addEventListener('click', () => salvaArquivo(new Blob([texto.value], { type: 'text/plain;charset=utf-8' }), 'dados-' + csvDate() + '.txt'));
    }

    // As cópias que o site faz sozinho, uma por dia (src/copia-diaria.js).
    async function loadCopias() {
      const sel = document.getElementById('copia-dia');
      let lista = [], nota = '';
      try {
        lista = await api('GET', '/api/backup/copias');
        if (!lista.length) nota = 'Ainda não há nenhuma: a primeira sai na próxima meia-noite.';
      } catch(err) { nota = 'As cópias não apareceram: ' + (err.message || 'erro.'); }
      sel.innerHTML = lista.map(c => '<option value="' + esc(c.dia) + '">' + esc(c.dia.split('-').reverse().join('/')) + (c.projetos ? ' · ' + esc(c.projetos) + (c.projetos === 1 ? ' projeto' : ' projetos') : '') + '</option>').join('');
      ['copia-dia', 'copia-baixa', 'copia-restaura'].forEach(id => { document.getElementById(id).disabled = !lista.length; });
      document.getElementById('copia-nota').textContent = nota;
    }

    async function pegaCopia() {
      const dia = document.getElementById('copia-dia').value;
      try { return { dia: dia, backup: await api('GET', '/api/backup/copias/' + dia) }; }
      catch(err) { toast(err.message || 'Erro.', 'err'); return null; }
    }
    async function baixaCopia() {
      const c = await pegaCopia();
      if (c) salvaArquivo(new Blob([JSON.stringify(c.backup)], { type: 'application/json' }), 'fotos-copia-' + c.dia + '.json');
    }
    async function restauraCopia() {
      const c = await pegaCopia();
      if (c) await restauraDe(c.backup);
    }

    async function restoreBackup() {
      const fileInput = document.getElementById('restore-file');
      const file = fileInput.files[0];
      if (!file) { toast('Selecione um arquivo de backup.', 'err'); return; }
      let backup;
      try { backup = JSON.parse(await file.text()); } catch { toast('Arquivo inválido.', 'err'); return; }
      if (!Array.isArray(backup.events)) { toast('Backup inválido: sem campo "events".', 'err'); return; }
      // Arquivo já usado sai do campo: com ele escolhido, o recarregamento do fim
      // perguntaria "Sair do site?" (ajustesSujos()).
      await restauraDe(backup, () => { fileInput.value = ''; });
    }

    async function restauraDe(backup, feito) {
      const n = backup.events.length;
      const date = backup.backupAt ? new Date(backup.backupAt).toLocaleDateString('pt-BR') : 'data desconhecida';
      // Backup v3 traz o registro de consentimento; v1 e v2, não.
      const aceites = backup.consent && Array.isArray(backup.consent.linhas) ? backup.consent.linhas.length : 0;
      const comAceites = aceites ? ' e ' + aceites + ' aceite' + (aceites !== 1 ? 's' : '') + ' do registro de consentimento' : '';
      const ok = await confirmDialog({
        title: 'Restaurar backup',
        message: 'Restaurar backup de ' + date + ' com ' + n + ' projeto' + (n !== 1 ? 's' : '') + comAceites + '? Os projetos novos entram; um que já existe é substituído se o do arquivo for mais recente. Nada é apagado.',
        confirmLabel: 'Restaurar',
        danger: true,
        typeToConfirm: 'RESTAURAR',
      });
      if (!ok) return;
      try {
        const res = await api('POST', '/api/backup/restore', backup);
        // Ignorados = sem id ou sem URL válida no backup. Dizer quantos é o que
        // separa "restaurei tudo" de "restaurei tudo o que dava".
        const rep = res.slugsRepetidos || [];
        const porQue = [res.skipped > rep.length ? 'sem id ou URL válida' : '', rep.length ? 'endereço já usado por outro projeto: ' + rep.join(', ') : ''].filter(Boolean).join('; ');
        const ignorados = res.skipped ? ', ' + res.skipped + ' ignorado' + (res.skipped !== 1 ? 's' : '') + ' (' + porQue + ')' : '';
        // A cópia era de antes da remoção: o servidor ocultou de novo (6.26.1, #516).
        const removidas = res.removidas ? (res.removidas === 1 ? ' 1 foto removida a pedido continua oculta.' : ' ' + res.removidas + ' fotos removidas a pedido continuam ocultas.') : '';
        const contas = res.contasAdded ? ' Contas: ' + res.contasAdded + ' lançamento' + (res.contasAdded !== 1 ? 's' : '') + ' de volta.' : '';
        const restam = res.removalRequestsLeft ? ' Ficaram de fora ' + res.removalRequestsLeft + ' pedidos de remoção: restaure o mesmo arquivo de novo.' : '';
        const faltaSair = res.saidasLeft ? ' Faltam ' + res.saidasLeft + ' marcas de saída da busca: restaure o mesmo arquivo de novo.' : '';
        // Na prévia de PR os pedidos de remoção do backup ficam de fora (dados
        // pessoais de terceiros) — e o aviso diz isso, em vez de sumirem calados.
        const semPedidos = res.removalRequestsSkipped ? ' Pedidos de remoção não entram na prévia (dados pessoais).' : '';
        // Uma seção que falhou não esconde as outras: cada erro vem na frase.
        const falhas = (res.categoriesError ? ' ' + res.categoriesError : '') + (res.removalRequestsError ? ' ' + res.removalRequestsError : '') + (res.contasError ? ' ' + res.contasError : '') + (res.saidasError ? ' ' + res.saidasError : '');
        toast('Restaurado: ' + res.added + ' adicionados, ' + res.updated + ' atualizados' + ignorados + '.' + removidas + contas + restam + faltaSair + semPedidos + textoConsentRestaurado(res) + falhas, res.consentError || falhas || restam || faltaSair ? 'err' : 'ok');
        if (feito) feito();
        // O relatório do que ficou de fora só existe aqui: com ressalva, a página
        // não recarrega sozinha.
        if (res.skipped || res.removalRequestsSkipped || res.consentSkipped || res.consentRejected || res.consentError || falhas || restam || faltaSair) {
          const recarregar = await confirmDialog({
            title: 'Restauração com ressalvas',
            message: 'Restaurado: ' + res.added + ' adicionados, ' + res.updated + ' atualizados' + ignorados + '.' + removidas + restam + faltaSair + semPedidos + textoConsentRestaurado(res) + falhas,
            confirmLabel: 'Recarregar a página', cancelLabel: 'Ficar aqui',
          });
          if (recarregar) window.location.reload();
        } else setTimeout(() => window.location.reload(), 1800);
      } catch(err) {
        toast(err.message || 'Erro ao restaurar.', 'err');
      }
    }

    // ---- CSV helpers (BOM + escaping) ----
    // Espelha csvCell() de utils.js PASSO A PASSO, e as três etapas importam na
    // ordem em que estão. Este bloco já dizia "matches server" enquanto fazia só
    // a citação: os exports do navegador (solicitações de remoção, métricas)
    // saíam sem a defesa contra INJEÇÃO DE FÓRMULA que o export do servidor tem
    // desde sempre — e é justamente o do navegador que carrega "message" e
    // "value", texto cru digitado por visitante.
    //
    // O ataque: Excel/Sheets executam uma célula que começa com =, +, -, @, TAB
    // ou CR ao abrir o arquivo — uma fórmula HYPERLINK exfiltra a linha ao lado
    // com um clique. As aspas do CSV não bloqueiam isso (são citação, não escape
    // de fórmula), e quem abre o arquivo é o admin, com os dados pessoais dos
    // titulares na tela. O apóstrofo à frente é o que a planilha lê como "isto
    // é texto". Sem crase em nenhum comentário daqui: este bloco vive dentro de
    // um template literal, e uma crase solta encerra a string e quebra o módulo.
    function toCSV(cols, rows){
      function cell(v){
        if (v == null) return '';
        var s = String(v);
        s = s.replace(/[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f]/g, '');
        if (/^[-=+@\\t\\r]/.test(s)) s = "'" + s;
        return /[",\\r\\n]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s;
      }
      return '\\uFEFF' + [cols.map(cell).join(',')].concat(rows.map(function(r){ return cols.map(function(c){ return cell(r[c]); }).join(','); })).join('\\r\\n') + '\\r\\n';
    }
    function downloadCSV(name, cols, rows){ var b=new Blob([toCSV(cols,rows)],{type:'text/csv;charset=utf-8'}); var u=URL.createObjectURL(b); var a=document.createElement('a'); a.href=u; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){URL.revokeObjectURL(u);},1000); }
    function csvDate(){ return hojeEmSaoPaulo(); }

    // ---- Contas (v6.11.0) ----
    // Declarado com var: switchTab() pode chamar carregaContas() na abertura
    // da página, antes de o script chegar aqui (TDZ com let).
    var contas;
    var CT_TIPOS = ${jsonParaScript(TIPOS_CONTAS)};
    var CT_REPETE = ${jsonParaScript(REPETE_CONTAS)};
    var CT_CATS = ${jsonParaScript(CATEGORIAS_CONTAS)};
    function reaisDe(c) { return (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
    function diaBR(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4); }
    // O estado do formulário: o tipo e a data do último lançamento ficam para o
    // próximo (lançar várias doações do mesmo dia), ctBase é o que havia quando
    // ele abriu (para saber se há algo digitado) e ctDia, o dia em que abriu.
    var ctTipo, ctData, ctBase, ctDia, ctFiltro;
    var CT_NOMES = { doacao: ['doação', 'doações'], rendimento: ['rendimento', 'rendimentos'], gasto: ['gasto', 'gastos'], previsto: ['gasto previsto', 'gastos previstos'], fixo: ['custo que se repete', 'custos que se repetem'] };
    var CT_CHIPS = { doacao: 'Doações', rendimento: 'Rendimentos', gasto: 'Gastos', previsto: 'Previstos', fixo: 'Repetem' };

    // As contas da lista, puras: tests/contas-painel.test.js as executa.
    // Espelha centavosDe() de src/contas.js, só para o aviso de repetido: quem
    // decide o valor gravado é o servidor. O teste compara as duas.
    function ctCentavos(texto) {
      const s = String(texto).replace(/R\\$|\\s/g, '');
      const m = /^([1-9]\\d{0,2}(?:\\.\\d{3})+|\\d+)(?:,(\\d{1,2}))?$/.exec(s) || /^(\\d+)(?:\\.(\\d{1,2}))?$/.exec(s);
      if (!m) return null;
      const c = Number(m[1].replace(/\\./g, '')) * 100 + Number((m[2] || '').padEnd(2, '0'));
      return c > 0 && c <= 100000000 ? c : null;
    }
    // Os que já existem com o mesmo tipo, dia e valor. É aviso, não trava: duas
    // pessoas doarem R$ 20 no mesmo dia é comum.
    function ctIguais(ls, l) {
      return ls.filter(x => x.id !== l.id && x.tipo === l.tipo && x.data === l.data && x.centavos === l.centavos);
    }
    // O livro por dia, do mais novo para o mais velho; no mesmo dia, o lançado
    // por último primeiro. Previsto e custo que se repete ainda não aconteceram:
    // vão juntos no fim, na ordem em que vencem.
    function ctPorDia(ls) {
      const dias = {}, porVir = [];
      ls.forEach(l => { if (l.tipo === 'previsto' || l.tipo === 'fixo') porVir.push(l); else (dias[l.data] = dias[l.data] || []).unshift(l); });
      return {
        dias: Object.keys(dias).sort().reverse().map(d => ({ data: d, itens: dias[d] })),
        porVir: porVir.sort((a, b) => a.data.localeCompare(b.data)),
      };
    }
    // "6 doações, R$ 145,00 · 1 gasto, R$ 37,24": o que se confere com o extrato.
    function ctSoma(ls, nomes, reais) {
      return Object.keys(nomes).map(t => {
        const de = ls.filter(l => l.tipo === t);
        // Custo por mês somado com custo por ano não quer dizer nada: só a contagem.
        return de.length ? de.length + ' ' + nomes[t][de.length === 1 ? 0 : 1] + (t === 'fixo' ? '' : ', ' + reais(de.reduce((n, l) => n + l.centavos, 0))) : '';
      }).filter(Boolean).join(' · ');
    }
    function ctSemana(iso) { return new Date(iso + 'T12:00:00Z').toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' }).replace('.', ''); }

    // Abrir a seção recomeça o formulário vazio com a data de hoje: a data que
    // ficou do último lote, dias depois, seria a errada sem ninguém notar. Vem
    // antes da leitura: sem resposta do site, os campos já são só os do tipo.
    function abreContas() {
      if (!contasSujo()) { ctData = ''; contasLimpaForm(); }
      carregaContas();
    }
    async function carregaContas() {
      const tentar = document.getElementById('ct-tentar');
      try { mostraContas(await api('GET', '/api/contas')); tentar.hidden = true; } catch (err) {
        document.getElementById('ct-estado').textContent = err.message || 'As contas não abriram.';
        tentar.hidden = false;
      }
    }
    // ok: o texto do toast (ou uma função da resposta); vazio, sem toast.
    // aoErrar: recebe a mensagem no lugar do toast.
    async function gravaContas(corpo, ok, aoErrar) {
      const errou = aoErrar || (m => toast(m, 'err'));
      if (!contas) { errou('As contas ainda não carregaram. Toque em "Tentar de novo", no alto.'); return null; }
      try {
        const r = await api('POST', '/api/contas', Object.assign({ rev: contas.rev }, corpo));
        mostraContas(r);
        if (ok) toast(typeof ok === 'function' ? ok(r) : ok, 'ok');
        return r;
      } catch (err) {
        if (err.status === 409) {
          // Outra aba gravou, ou o envio anterior chegou e a resposta se perdeu.
          // A lista vem de novo sozinha; o que está digitado fica.
          const achado = () => { const l = corpo.lancamento && corpo.lancamento.id && contas.lancamentos.find(x => x.id === corpo.lancamento.id); return l ? JSON.stringify(l) : ''; };
          const antes = achado();
          await carregaContas();
          // O próprio lançamento em edição mudou: salvar de novo passaria por cima.
          errou(antes && achado() !== antes
            ? 'Este lançamento mudou em outra aba desde que você o abriu. Confira na lista como ele está: salvar de novo grava o que está neste formulário.'
            : 'As contas mudaram desde que você abriu. A lista já está atualizada: confira se o lançamento não está nela e tente de novo.');
        } else errou(err.message || 'Não foi possível salvar. Tente de novo.');
        return null;
      }
    }
    function contasAviso(texto, tipo) {
      const el = document.getElementById('ct-aviso');
      el.textContent = texto;
      el.className = 'ct-aviso ct-larga ' + tipo;
    }
    // O que está digitado e ainda não foi salvo. Num lançamento novo, tipo e data
    // não contam: já vêm preenchidos.
    function contasDigitado() {
      const v = id => document.getElementById(id).value.trim(), m = id => document.getElementById(id).checked;
      const o = [v('ct-valor'), v('ct-descricao'), v('ct-original'), v('ct-nota'), m('ct-estimado'), m('ct-devolver')];
      return JSON.stringify(v('ct-id') ? o.concat(v('ct-tipo'), v('ct-data'), v('ct-categoria'), v('ct-cada')) : o);
    }
    function contasSujo() { return !!ctBase && contasDigitado() !== ctBase; }
    function contasTextosSujos() {
      return !!contas && (document.getElementById('ct-onde').value.trim() !== contas.onde || document.getElementById('ct-obs').value.trim() !== contas.nota);
    }
    function contasTextosEstado() { document.getElementById('ct-textos-estado').textContent = contasTextosSujos() ? 'Há alterações não salvas.' : ''; }
    function mostraContas(r) {
      const primeira = !contas;
      // Os textos acompanham o servidor só enquanto ninguém mexe neles: lançar um
      // gasto não pode apagar o que está sendo digitado, e deixá-los parados
      // faria "Salvar textos" desfazer o que outra aba salvou.
      // Um a um: com um só mexido, o outro continua acompanhando.
      const livre = (id, campo) => primeira || document.getElementById(id).value.trim() === contas[campo];
      const ondeLivre = livre('ct-onde', 'onde'), notaLivre = livre('ct-obs', 'nota');
      contas = r;
      const t = r.totais;
      document.getElementById('ct-estado').textContent = r.publicado ? 'A página está publicada.' : 'A página está fora do ar: só você a vê.';
      const pub = document.getElementById('ct-publicar');
      pub.hidden = false;
      pub.textContent = r.publicado ? 'Tirar do ar' : 'Publicar';
      const quadros = [['Recebido em doações', t.recebido, t.nDoacoes + (t.nDoacoes === 1 ? ' doação' : ' doações')], ['Gastos do site', t.pago, ''], ['Saldo', t.saldo, t.rendimentos ? 'com ' + reaisDe(t.rendimentos) + ' de rendimento' : ''],
        ['Livre', t.livre, t.reservado ? 'já sem ' + reaisDe(t.reservado) + ' previstos' : '']];
      // Sem nada a devolver, "guardado" repetiria o saldo.
      if (t.aDevolver) quadros.push(['A devolver para você', t.aDevolver, 'só você vê'], ['Deve haver guardado', t.guardado, 'até você se devolver']);
      const d = r.duracao;
      if (d) quadros.push(d.semSaldo ? ['O saldo livre paga até', 'Sem saldo livre', ''] : ['O saldo livre paga até', d.alem ? '10 anos ou mais' : diaBR(d.ate), d.alem ? '' : d.meses < 1 ? 'menos de um mês' : 'cerca de ' + d.meses + (d.meses === 1 ? ' mês' : ' meses')]);
      if (r.meta) quadros.push(['Falta para a meta', r.meta.falta, 'site pago até ' + diaBR(r.meta.ate)]);
      const res = document.getElementById('ct-resumo');
      res.hidden = false;
      res.innerHTML = quadros.map(q => '<div class="resumo-card"><div class="resumo-num">' + esc(typeof q[1] === 'number' ? reaisDe(q[1]) : q[1]) + '</div><div class="resumo-lab">' + esc(q[0]) + '</div>' + (q[2] ? '<div class="resumo-delta">' + esc(q[2]) + '</div>' : '') + '</div>').join('');
      document.getElementById('ct-devolvido').hidden = !t.aDevolver;
      contasLista();
      document.getElementById('ct-historico').innerHTML = r.historico.slice().reverse().map(h => '<li>' + esc(new Date(h.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })) + ': ' + esc(h.texto) + '</li>').join('');
      if (ondeLivre) document.getElementById('ct-onde').value = r.onde;
      if (notaLivre) document.getElementById('ct-obs').value = r.nota;
      contasTextosEstado();
      contasIgual();
    }
    function contasFiltra(tipo) { ctFiltro = tipo; contasLista(); }
    function contasLista() {
      const todos = contas.lancamentos;
      const tipos = Object.keys(CT_CHIPS).filter(t => todos.some(l => l.tipo === t));
      if (ctFiltro && !tipos.includes(ctFiltro)) ctFiltro = '';
      const ls = ctFiltro ? todos.filter(l => l.tipo === ctFiltro) : todos;
      const filtro = document.getElementById('ct-filtro');
      filtro.hidden = tipos.length < 2;
      // Redesenhar tira o foco do botão que acabou de ser tocado: ele volta.
      const comFoco = filtro.contains(document.activeElement);
      filtro.innerHTML = [''].concat(tipos).map(t => '<button type="button" class="chip" data-onclick="contasFiltro" data-tipo="' + t + '" aria-pressed="' + (t === (ctFiltro || '')) + '">' + (t ? CT_CHIPS[t] : 'Tudo') + '</button>').join('');
      if (comFoco) filtro.querySelector('[aria-pressed="true"]').focus();
      document.getElementById('ct-lista-desc').textContent = !todos.length ? 'Nenhum lançamento ainda. O primeiro que você lançar aparece aqui, com a conta de cada dia.' : ctSoma(ctFiltro ? ls : ls.filter(l => l.tipo !== 'fixo' && l.tipo !== 'previsto'), CT_NOMES, reaisDe);
      const linha = l => {
        const entra = l.tipo === 'doacao' || l.tipo === 'rendimento';
        const vir = l.tipo === 'previsto' || l.tipo === 'fixo';
        const nome = l.descricao || CT_TIPOS[l.tipo];
        const quando = !vir ? '' : l.tipo === 'fixo' ? 'cobra em ' + diaBR(l.data) : 'previsto para ' + diaBR(l.data) + (l.data < hojeEmSaoPaulo() ? ' (já passou: se foi pago, toque em Virou gasto)' : '');
        const det = [quando, l.tipo === 'rendimento' ? CT_TIPOS[l.tipo] : '', CT_CATS[l.categoria] || '', l.original, l.estimado ? 'aproximado' : '', l.devolver ? 'a devolver para você' : '', l.nota].filter(Boolean).join(' · ');
        return '<li' + (vir ? ' class="ct-vir"' : '') + '><b>' + esc(nome) + (det ? '<small>' + esc(det) + '</small>' : '') + '</b><span class="ct-v' + (entra ? ' entra' : '') + '">' + (entra ? '+ ' : l.cada ? '' : '− ') + esc(reaisDe(l.centavos)) + (l.cada ? ' ' + CT_REPETE[l.cada] : '') + '</span>' +
          '<span class="ct-bt">' + (vir ? '<button type="button" class="btn-sm" data-onclick="contasVirouGasto" data-id="' + esc(l.id) + '" aria-label="Virou gasto: ' + esc(nome + ', ' + reaisDe(l.centavos)) + '">Virou gasto</button>' : '') +
          '<button type="button" class="btn-sm" data-onclick="contasEditar" data-id="' + esc(l.id) + '" aria-label="Editar ' + esc(nome + ' de ' + diaBR(l.data) + ', ' + reaisDe(l.centavos)) + '">Editar</button></span></li>';
      };
      const grupo = (titulo, soma, itens) => '<div class="ct-dia"><h3>' + esc(titulo) + '</h3><span>' + esc(soma) + '</span></div><ul class="ct-itens">' + itens.map(linha).join('') + '</ul>';
      const d = ctPorDia(ls);
      document.getElementById('ct-lista').innerHTML = d.dias.map(x => grupo(ctSemana(x.data) + ', ' + diaBR(x.data), ctSoma(x.itens, CT_NOMES, reaisDe), x.itens)).join('')
        + (d.porVir.length ? grupo('Por vir', '', d.porVir) : '');
    }
    function contasCampos() {
      const tipo = document.getElementById('ct-tipo').value;
      document.querySelectorAll('#ct-form [data-ct-so]').forEach(el => { el.toggleAttribute('hidden', !el.getAttribute('data-ct-so').split(' ').includes(tipo)); });
      document.getElementById('ct-data-t').textContent = tipo === 'fixo' ? 'Próxima cobrança' : 'Data';
      // Num custo novo, a data de hoje já preenchida tiraria a primeira cobrança
      // da estimativa (só contam as de amanhã em diante): melhor pedir a data.
      const data = document.getElementById('ct-data');
      if (!document.getElementById('ct-id').value) {
        if (tipo === 'fixo' && data.value === hojeEmSaoPaulo()) data.value = '';
        else if (tipo !== 'fixo' && !data.value) data.value = hojeEmSaoPaulo();
      }
      contasIgual();
    }
    // Enquanto se digita: já existe um igual nesse dia? E o botão de repetir, que
    // muda com o tipo escolhido.
    function contasIgual() {
      if (!contas) return;
      const v = id => document.getElementById(id).value;
      const l = { id: v('ct-id'), tipo: v('ct-tipo'), data: v('ct-data'), centavos: ctCentavos(v('ct-valor')) };
      const iguais = l.centavos ? ctIguais(contas.lancamentos, l) : [];
      const texto = !iguais.length ? '' : 'Atenção: ' + (iguais.length === 1 ? 'já há um lançamento igual' : 'já há ' + iguais.length + ' iguais') + ' em ' + diaBR(l.data) + ' (' + (iguais[0].descricao || CT_TIPOS[l.tipo]) + ', ' + reaisDe(l.centavos) + '). Se este é outro, pode ' + (l.id ? 'salvar' : 'lançar') + '.';
      const el = document.getElementById('ct-igual');
      if (el.textContent !== texto) el.textContent = texto;
      document.getElementById('ct-repetir').hidden = !!l.id || !contas.lancamentos.some(x => x.tipo === l.tipo);
    }
    // l: o lançamento a editar; com repete, ele serve de modelo para um novo.
    function contasPreenche(l, repete) {
      const val = (id, v) => { document.getElementById(id).value = v; };
      const edita = !!l && !repete;
      val('ct-id', edita ? l.id : '');
      val('ct-tipo', l ? l.tipo : ctTipo || 'doacao');
      val('ct-data', edita ? l.data : ctData || hojeEmSaoPaulo());
      val('ct-valor', l ? (l.centavos / 100).toFixed(2).replace('.', ',') : '');
      val('ct-categoria', l && l.categoria ? l.categoria : 'servidor');
      val('ct-cada', l && l.cada ? l.cada : 'mes');
      val('ct-descricao', l ? l.descricao : '');
      val('ct-original', l ? l.original : '');
      // A observação é daquele lançamento ("fatura ainda não fechou") e vai para a
      // página pública: não se repete.
      val('ct-nota', edita ? l.nota : '');
      document.getElementById('ct-estimado').checked = !!(l && l.estimado);
      document.getElementById('ct-devolver').checked = !!(l && l.devolver);
      document.getElementById('ct-form-t').textContent = edita ? 'Editar lançamento' : 'Novo lançamento';
      document.getElementById('ct-salvar').textContent = edita ? 'Salvar' : 'Lançar';
      document.getElementById('ct-cancelar').hidden = !edita;
      document.getElementById('ct-apagar').hidden = !edita;
      contasAviso('', '');
      contasCampos();
      ctDia = hojeEmSaoPaulo();
      // Repetir já é algo digitado: sair sem lançar avisa.
      if (!repete) ctBase = contasDigitado();
    }
    function contasLimpaForm() { contasPreenche(null); }
    /** Fecha a edição e devolve o id que estava aberto. */
    function contasSaiDaEdicao() {
      const id = document.getElementById('ct-id').value;
      contasLimpaForm();
      return id;
    }
    // De volta ao lugar da lista de onde a edição saiu: no celular o formulário
    // fica no alto da página, e era preciso procurar a linha de novo.
    function contasVoltaPara(id) {
      const btn = Array.from(document.querySelectorAll('#ct-lista [data-onclick="contasEditar"]')).find(b => b.dataset.id === id) || document.getElementById('ct-lista-t');
      btn.scrollIntoView({ block: 'center' });
      btn.focus({ preventScroll: true });
    }
    async function contasPodeTrocar() {
      return !contasSujo() || confirmDialog({ title: 'Descartar o que está no formulário?', message: 'Há um lançamento digitado e ainda não salvo.', confirmLabel: 'Descartar', cancelLabel: 'Voltar ao formulário', danger: true });
    }
    async function contasEditar(id) {
      const l = contas && contas.lancamentos.find(x => x.id === id);
      if (!l || !await contasPodeTrocar()) return;
      contasPreenche(l);
      document.getElementById('ct-form-t').scrollIntoView({ block: 'center' });
      document.getElementById('ct-valor').focus({ preventScroll: true });
    }
    // A fatura chegou. O previsto passa a ser o gasto (o mesmo lançamento, para
    // não contar duas vezes); o custo que se repete fica e serve de modelo.
    async function contasVirouGasto(id) {
      const l = contas && contas.lancamentos.find(x => x.id === id);
      if (!l || !await contasPodeTrocar()) return;
      const hoje = hojeEmSaoPaulo();
      contasPreenche(l, l.tipo === 'fixo');
      document.getElementById('ct-tipo').value = 'gasto';
      document.getElementById('ct-data').value = l.tipo === 'previsto' && l.data < hoje ? l.data : hoje;
      // O valor da fatura é o exato: "aproximado" sai junto.
      document.getElementById('ct-estimado').checked = false;
      contasCampos();
      contasAviso('Confira a data e o valor da fatura antes de salvar.', '');
      document.getElementById('ct-form-t').scrollIntoView({ block: 'center' });
      const valor = /** @type {HTMLInputElement} */ (document.getElementById('ct-valor'));
      valor.focus({ preventScroll: true });
      valor.select();
    }
    async function contasRepetir() {
      const tipo = document.getElementById('ct-tipo').value;
      const l = contas && contas.lancamentos.filter(x => x.tipo === tipo).pop();
      if (!l || !await contasPodeTrocar()) return;
      contasPreenche(l, true);
      const valor = /** @type {HTMLInputElement} */ (document.getElementById('ct-valor'));
      valor.focus();
      valor.select();
    }
    async function contasApagar() {
      const id = document.getElementById('ct-id').value;
      const l = contas && contas.lancamentos.find(x => x.id === id);
      if (!l) return;
      const ok = await confirmDialog({ title: 'Apagar lançamento', message: (l.descricao || CT_TIPOS[l.tipo]) + ', ' + diaBR(l.data) + ', ' + reaisDe(l.centavos) + '. O registro de mudanças guarda que ele existiu.', confirmLabel: 'Apagar', danger: true });
      if (!ok) return;
      if (await gravaContas({ acao: 'apagar', id: id }, 'Lançamento apagado.')) { contasLimpaForm(); contasVoltaPara(''); }
    }
    async function contasPublicar(btn) {
      if (!contas) return;
      const vai = !contas.publicado;
      const ok = await confirmDialog(vai
        ? { title: 'Publicar a prestação de contas', message: 'Qualquer pessoa com o link vê o total das doações, os gastos e o saldo. O álbum ganha um link para ela.', confirmLabel: 'Publicar' }
        : { title: 'Tirar a página do ar', message: 'A página e o link no álbum somem. Os lançamentos continuam aqui.', confirmLabel: 'Tirar do ar' });
      if (!ok) return;
      btn.disabled = true;
      await gravaContas({ acao: 'ajustar', publicado: vai }, vai ? 'Página publicada. O link aparece no álbum em até 1 min.' : 'Página fora do ar em até 1 min.');
      btn.disabled = false;
    }
    async function contasDevolvido(btn) {
      if (!contas) return;
      const n = contas.lancamentos.filter(l => l.devolver).length;
      const ok = await confirmDialog({ title: 'Já me devolvi ' + reaisDe(contas.totais.aDevolver), message: 'Confirme só depois de tirar esse valor do dinheiro das doações. A marca "Eu adiantei" sai de ' + n + (n === 1 ? ' gasto' : ' gastos') + '. Nada muda na página pública.', confirmLabel: 'Já me devolvi' });
      if (!ok) return;
      btn.disabled = true;
      // Um gasto aberto para edição ainda teria a marca, e salvar a poria de volta.
      const sujo = contasSujo();
      if (await gravaContas({ acao: 'devolvido' }, 'Pronto: nada a devolver.')) { if (sujo) document.getElementById('ct-devolver').checked = false; else contasLimpaForm(); }
      btn.disabled = false;
    }
    async function contasTextos(btn) {
      btn.disabled = true;
      const r = await gravaContas({ acao: 'ajustar', onde: document.getElementById('ct-onde').value, nota: document.getElementById('ct-obs').value }, 'Textos salvos.');
      // O servidor apara espaços: o campo fica igual ao que foi gravado.
      if (r) { document.getElementById('ct-onde').value = r.onde; document.getElementById('ct-obs').value = r.nota; contasTextosEstado(); }
      btn.disabled = false;
    }
    function contasExportar() {
      if (!contas || !contas.lancamentos.length) return toast('Nenhum lançamento para exportar.', 'err');
      downloadCSV('contas-' + csvDate() + '.csv', ${JSON.stringify(COLUNAS_CSV)}, contas.lancamentos.map(l => ({
        id: l.id, tipo: l.tipo, data: l.data, descricao: l.descricao, categoria: l.categoria, valor: (l.centavos / 100).toFixed(2).replace('.', ','),
        original: l.original, devolver: l.devolver ? 'sim' : '', estimado: l.estimado ? 'sim' : '', nota: l.nota, cada: l.cada,
      })));
    }
    document.getElementById('ct-tipo').addEventListener('change', contasCampos);
    document.getElementById('ct-form').addEventListener('submit', async function(ev) {
      ev.preventDefault();
      const v = id => document.getElementById(id).value;
      const btn = document.getElementById('ct-salvar');
      const id = v('ct-id'), tipo = v('ct-tipo'), data = v('ct-data');
      btn.disabled = true;
      btn.textContent = 'Salvando…';
      contasAviso('', '');
      // O que se digitasse durante o envio seria apagado com o formulário.
      const form = document.getElementById('ct-form'), foco = document.activeElement;
      form.inert = true;
      const r = await gravaContas({ acao: 'salvar', lancamento: { id: id || undefined, tipo: tipo, data: data, valor: v('ct-valor'), categoria: v('ct-categoria'), cada: v('ct-cada'), descricao: v('ct-descricao'), original: v('ct-original'), nota: v('ct-nota'),
        estimado: document.getElementById('ct-estimado').checked, devolver: document.getElementById('ct-devolver').checked } }, id ? 'Lançamento salvo.' : '', m => contasAviso(m, 'err'));
      btn.disabled = false;
      btn.textContent = id ? 'Salvar' : 'Lançar';
      form.inert = false;
      if (!r) { if (foco && form.contains(foco)) foco.focus({ preventScroll: true }); return; }
      if (id) { contasVoltaPara(contasSaiDaEdicao()); return; }
      // O próximo costuma ser do mesmo tipo e do mesmo dia: ficam os dois.
      ctTipo = tipo;
      ctData = tipo === 'fixo' || data === hojeEmSaoPaulo() ? '' : data;
      const novo = r.lancamentos[r.lancamentos.length - 1];
      contasLimpaForm();
      contasAviso('Lançado: ' + (novo.descricao || CT_TIPOS[tipo]) + ', ' + reaisDe(novo.centavos) + ', em ' + diaBR(data) + '.' + (tipo === 'doacao' ? ' O dia ficou com ' + ctSoma(r.lancamentos.filter(l => l.tipo === tipo && l.data === data), CT_NOMES, reaisDe) + '.' : ''), 'ok');
      document.getElementById('ct-valor').focus({ preventScroll: true });
    });
    document.getElementById('ct-form').addEventListener('input', contasIgual);
    ['ct-onde', 'ct-obs'].forEach(id => document.getElementById(id).addEventListener('input', contasTextosEstado));
    // A página aberta de um dia para o outro guardava a data de ontem.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && ctDia && ctDia !== hojeEmSaoPaulo() && !contasSujo() && !document.getElementById('ct-id').value) { ctData = ''; contasLimpaForm(); } });
    document.getElementById('ct-arquivo').addEventListener('change', async function() {
      const campo = document.getElementById('ct-arquivo');
      const arq = campo.files[0];
      campo.value = '';
      if (!arq || !contas) return;
      if (arq.size > 900000) return toast('Arquivo grande demais.', 'err');
      // O Excel em português costuma salvar CSV em Windows-1252: lido como UTF-8,
      // "Domínio" iria para a página com os acentos estragados.
      const bytes = await arq.arrayBuffer();
      let csv;
      try { csv = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { csv = new TextDecoder('windows-1252').decode(bytes); }
      const troca = document.getElementById('ct-substituir').checked;
      const ok = await confirmDialog({ title: troca ? 'Trocar todos os lançamentos' : 'Importar lançamentos', message: arq.name + ': as linhas com id já existente são atualizadas, as outras entram como novas. ' + (troca ? 'Os lançamentos que não estiverem no arquivo são apagados. Antes, uma cópia do que há hoje é baixada: importar essa cópia desfaz a troca.' : 'Nada é apagado.'), confirmLabel: troca ? 'Trocar' : 'Importar', danger: troca });
      if (!ok) return;
      if (troca && contas.lancamentos.length) contasExportar();
      const r = await gravaContas({ acao: 'importar', csv: csv, substituir: troca }, r => r.novos + ' novos, ' + r.atualizados + ' atualizados' + (r.removidos ? ', ' + r.removidos + (r.removidos === 1 ? ' apagado' : ' apagados') : '') + '.');
      // Desmarca depois de usar: esquecida, a opção apagaria na próxima vez.
      if (r) document.getElementById('ct-substituir').checked = false;
    });

    // ---- Exports ----
    async function exportMetricsCSV() {
      try {
        let data = metricsData;
        if (!metricsLoaded) { data = await api('GET', '/api/metrics'); }
        if (!data || !data.length) return toast('Nenhuma métrica para exportar.', 'err');
        const rows = data.map(m => ({ title: m.title, slug: m.slug, views: m.views || 0, driveClicks: m.driveClicks || 0, galeriaViews: m.galeriaViews || 0, baixarRedes: m.baixarRedes || 0, baixarMax: m.baixarMax || 0 }));
        downloadCSV('metricas-' + csvDate() + '.csv', ['title', 'slug', 'views', 'driveClicks', 'galeriaViews', 'baixarRedes', 'baixarMax'], rows);
      } catch(err) {
        toast(err.message || 'Erro ao exportar métricas.', 'err');
      }
    }

    // A série por dia inteira que o painel tem (até 180 dias, a partir do
    // primeiro dia contado), um projeto por linha e dia: abre direto numa
    // tabela dinâmica. Projeto sem nenhuma visita na janela não entra.
    async function exportSerieCSV() {
      try {
        const d = serieDiaria || await api('GET', '/api/metrics/diario?dias=180');
        if (!d || !d.primeiroDia) return toast('Ainda não há contagem por dia para exportar.', 'err');
        const ini = Math.max(0, d.dias.findIndex(x => x >= d.primeiroDia));
        const rows = [];
        for (const slug of Object.keys(d.projetos).sort()) {
          const p = d.projetos[slug];
          for (let i = ini; i < d.dias.length; i++) {
            const de = arr => (arr && arr[i]) || 0;
            rows.push({ dia: d.dias[i], slug: slug, titulo: tituloDoProjeto(slug), visitas: de(p.views), abriram_drive: de(p.driveClicks),
              abriram_galeria: de(p.galeria), baixadas_redes: de(p.baixarRedes), baixadas_max: de(p.baixarMax) });
          }
        }
        if (!rows.length) return toast('Nenhuma visita contada por dia ainda.', 'err');
        downloadCSV('metricas-por-dia-' + csvDate() + '.csv', ['dia', 'slug', 'titulo', 'visitas', 'abriram_drive', 'abriram_galeria', 'baixadas_redes', 'baixadas_max'], rows);
      } catch(err) {
        toast(err.message || 'Erro ao exportar métricas por dia.', 'err');
      }
    }

    async function exportRemovalCSV() {
      try {
        const data = await api('GET', '/api/removal-requests');
        if (!data || !data.length) return toast('Nenhuma solicitação para exportar.', 'err');
        downloadCSV('solicitacoes-remocao-' + csvDate() + '.csv',
          ['createdAt', 'eventSlug', 'eventTitle', 'method', 'value', 'email', 'phone', 'message', 'fotoId', 'motivo', 'prioridade', 'ocultada', 'desfecho', 'resolved', 'resolvedAt'], data);
      } catch(err) {
        toast(err.message || 'Erro ao exportar solicitações.', 'err');
      }
    }

    async function exportConsentCSV() {
      try {
        const res = await fetch('/api/consent/export', { credentials: 'same-origin' });
        if (res.status === 401) { vaiParaOLogin(); return; }
        if (res.ok) {
          const blob = await res.blob();
          const u = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = u; a.download = 'consentimentos-' + csvDate() + '.csv';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(u), 1000);
        } else {
          const data = await res.json().catch(() => ({}));
          toast(data.error || 'Erro ao exportar consentimentos.', 'err');
        }
      } catch(err) {
        toast(err.message || 'Erro ao exportar consentimentos.', 'err');
      }
    }

    // ---- Pin ----
    async function togglePin(id) {
      const ev = events.find(e => e.id === id);
      if (!ev) return;
      const newPinned = !ev.pinned;
      setRowBusy(id, true);
      try {
        const salvo = await api('PUT', \`/api/events/\${id}\`, { pinned: newPinned });
        events = events.map(e => e.id === id ? salvo : e);
        renderEventList();
        toast(newPinned ? 'Projeto destacado na galeria.' : 'Destaque removido.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao alterar destaque.', 'err');
      } finally {
        setRowBusy(id, false);
      }
    }

    // ---- Categories ----
    function catOptionsHTML(selected) {
      return ['<option value="">Sem categoria</option>']
        .concat(categories.map(c => '<option value="' + esc(c) + '"' + (c === selected ? ' selected' : '') + '>' + esc(c) + '</option>'))
        .join('');
    }
    function catFilterOptionsHTML(selected) {
      return ['<option value="">Todas as categorias</option>']
        .concat(categories.map(c => '<option value="' + esc(c) + '"' + (c === selected ? ' selected' : '') + '>' + esc(c) + '</option>'))
        .join('');
    }
    function refreshCategorySelects() {
      const f = document.getElementById('f-category');
      if (f) { const v = f.value; f.innerHTML = catOptionsHTML(v); }
      const m = document.getElementById('mass-cat');
      if (m) { const v = m.value; m.innerHTML = catOptionsHTML(v); }
      const cf = document.getElementById('category-filter');
      if (cf) { const v = cf.value; cf.innerHTML = catFilterOptionsHTML(v); }
    }
    function renderCategoryManager() {
      const el = document.getElementById('cat-list');
      if (!el) return;
      if (!categories.length) { el.innerHTML = '<span class="cat-empty">Nenhuma categoria ainda.</span>'; return; }
      el.innerHTML = categories.map(c =>
        '<span class="cat-chip">' + esc(c) +
        '<button type="button" title="Excluir" aria-label="Excluir categoria ' + esc(c) + '" data-cat-del="' + esc(c) + '">×</button></span>'
      ).join('');
    }
    document.getElementById('cat-list')?.addEventListener('click', function(ev) {
      const btn = ev.target.closest('[data-cat-del]');
      if (btn) deleteCategory(btn.dataset.catDel);
    });
    async function saveAgenda() {
      const input = document.getElementById('agenda-texto');
      try {
        const res = await api('PUT', '/api/settings/agenda', { texto: input.value || '' });
        input.value = res.texto;
        agendaSalvo = res.texto;
        toast(res.texto ? 'Selo salvo. A galeria mostra em até 1 min.' : 'Selo removido.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao salvar o selo.', 'err');
      }
    }
    async function createCategory() {
      const input = document.getElementById('cat-new');
      const name = (input.value || '').trim();
      if (!name) return toast('Digite o nome da categoria.', 'err');
      try {
        const res = await api('POST', '/api/categories', { name });
        categories = res.categories;
        input.value = '';
        renderCategoryManager();
        refreshCategorySelects();
        toast('Categoria criada.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao criar categoria.', 'err');
      }
    }
    async function deleteCategory(name) {
      const inUse = events.filter(e => e.category === name).length;
      const warn = inUse > 0 ? ' Ela será removida de ' + inUse + ' projeto' + (inUse !== 1 ? 's' : '') + '.' : '';
      const ok = await confirmDialog({
        title: 'Excluir categoria',
        message: 'Excluir a categoria "' + name + '"?' + warn,
        confirmLabel: 'Excluir',
        danger: true,
        typeToConfirm: name,
      });
      if (!ok) return;
      try {
        const res = await api('POST', '/api/categories/delete', { name });
        categories = res.categories;
        events.forEach(e => { if (e.category === name) e.category = ''; });
        acompanhaRevs(res.revs);
        renderCategoryManager();
        refreshCategorySelects();
        renderEventList();
        toast('Categoria excluída.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao excluir categoria.', 'err');
      }
    }

    // ---- Mass edit ----
    function toggleMassMode(force) {
      massMode = typeof force === 'boolean' ? force : !massMode;
      if (!massMode) selectedIds.clear();
      document.getElementById('mass-bar').style.display = massMode ? 'flex' : 'none';
      document.getElementById('mass-toggle').textContent = massMode ? 'Cancelar seleção' : 'Selecionar vários';
      const selAll = document.getElementById('mass-selall');
      if (selAll) selAll.checked = false;
      renderEventList();
      updateMassCount();
    }
    function toggleSelectAll(checked) {
      document.querySelectorAll('#evt-list .evt-check').forEach(cb => {
        cb.checked = checked;
        if (checked) selectedIds.add(cb.dataset.id); else selectedIds.delete(cb.dataset.id);
      });
      updateMassCount();
    }
    function updateMassCount() {
      const el = document.getElementById('mass-count');
      if (el) el.textContent = selectedIds.size + ' selecionado' + (selectedIds.size !== 1 ? 's' : '');
    }
    async function applyMassCategory() {
      if (selectedIds.size === 0) return toast('Selecione ao menos um projeto.', 'err');
      const category = document.getElementById('mass-cat').value;
      const ids = [...selectedIds];
      const ok = await confirmDialog({
        title: 'Aplicar em massa',
        message: (category ? 'Aplicar a categoria "' + category + '" a ' : 'Tirar a categoria de ') + ids.length + ' projeto' + (ids.length !== 1 ? 's' : '') + '? Essa ação não pode ser desfeita em lote.',
        confirmLabel: 'Aplicar',
        danger: true,
        typeToConfirm: String(ids.length),
      });
      if (!ok) return;
      try {
        const res = await api('POST', '/api/events/bulk-category', { ids, category });
        events.forEach(e => { if (selectedIds.has(e.id)) e.category = category; });
        acompanhaRevs(res.revs);
        toggleMassMode(false);
        toast(res.updated + ' projeto' + (res.updated !== 1 ? 's' : '') + ' atualizado' + (res.updated !== 1 ? 's' : '') + '.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao aplicar categoria.', 'err');
      }
    }
    async function applyMassAccess() {
      if (selectedIds.size === 0) return toast('Selecione ao menos um projeto.', 'err');
      const accessType = document.getElementById('mass-access').value;
      const accessLabel = { public: 'Público', private: 'Privado', family: 'Familiar' }[accessType] || accessType;
      const ids = [...selectedIds];
      const ok = await confirmDialog({
        title: 'Aplicar em massa',
        message: 'Aplicar o tipo de acesso "' + accessLabel + '" a ' + ids.length + ' projeto' + (ids.length !== 1 ? 's' : '') + '? Essa ação não pode ser desfeita em lote.',
        confirmLabel: 'Aplicar',
        danger: true,
        typeToConfirm: String(ids.length),
      });
      if (!ok) return;
      try {
        const res = await api('POST', '/api/events/bulk-access', { ids, accessType });
        events.forEach(e => { if (selectedIds.has(e.id) && e.accessType !== 'aprovacao') e.accessType = accessType; });
        acompanhaRevs(res.revs);
        toggleMassMode(false);
        const pulou = res.pulados
          ? ' ' + res.pulados + (res.pulados === 1 ? ' é "Só aprovados" e ficou como estava' : ' são "Só aprovados" e ficaram como estavam') + ': isso só muda no formulário do projeto.'
          : '';
        toast(res.updated + ' projeto' + (res.updated !== 1 ? 's' : '') + ' atualizado' + (res.updated !== 1 ? 's' : '') + '.' + pulou, 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao aplicar tipo de acesso.', 'err');
      }
    }

    // ---- API helper ----
    // Também o backup (que não passa por api()) chama esta: o 401 tem de ter o
    // mesmo destino em toda parte.
    function vaiParaOLogin() {
      // Session expired — send back to login instead of a confusing toast on
      // every action. stashDraft() first so an in-progress edit isn't lost
      // (and, once it is stashed, without the browser's "leave site?").
      saindoComRascunho = stashDraft();
      window.location.href = '/dashboard';
    }
    async function api(method, path, body) {
      // Sem rede, o fetch lança em inglês ("Failed to fetch"), e era isso que
      // aparecia no aviso. "Pode não ter chegado": num envio, a resposta também
      // se perde no caminho, então não dá para prometer que nada foi salvo.
      const res = await fetch(path, {
        method,
        headers: body && method !== 'GET' ? { 'Content-Type': 'application/json' } : {},
        body: body && method !== 'GET' ? JSON.stringify(body) : undefined,
      }).catch(() => { throw new Error('Sem conexão com o site. ' + (method === 'GET' ? 'Confira a internet e tente de novo.' : 'O que você digitou continua aqui; pode não ter chegado. Confira a internet e tente de novo.')); });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        vaiParaOLogin();
        throw new Error(data.error || 'Sessão expirada.');
      }
      if (!res.ok) throw Object.assign(new Error(data.error || 'O site respondeu com erro ' + res.status + '. Espere um minuto e tente de novo.'), { status: res.status });
      return data;
    }

    // ---- Escape ----
    // Mirrors utils.js's escaper — defined locally since the browser has no
    // module import. Also escapes ' since values land in single-quoted attrs.
    function esc(s) {
      // Only null/undefined become '' — a truthiness check would also swallow
      // 0, rendering "0 views" as a blank cell.
      if (s === null || s === undefined) return '';
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#x27;');
    }

    // Mirrors utils.js's safeUrl/toHttps, same reason as esc() above. Always
    // pairs with esc(): esc() closes the attribute but doesn't kill the scheme,
    // safeUrl() kills the scheme but returns a raw URL — a backup restore can
    // put a javascript: URL in the KV verbatim, so both are needed together.
    function safeUrl(u) {
      if (typeof u !== 'string') return '';
      const v = u.startsWith('http://') ? 'https://' + u.slice(7) : u;
      // Prefix check instead of regex: an escaped slash in a template literal
      // reads as lint noise for the same test.
      return v.slice(0, 8).toLowerCase() === 'https://' ? v : '';
    }

    // ---- Toast ----
    function toast(msg, type) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.className = 'toast show' + (type ? ' ' + type : '');
      clearTimeout(el._t);
      // Tempo para ler: 3 s bastam para "Evento salvo.", não para um erro de duas
      // frases que diz o que fazer.
      const ms = Math.min(12000, Math.max(type === 'err' ? 6000 : 3000, String(msg).length * 70));
      el._t = setTimeout(() => { el.classList.remove('show'); }, ms);
    }
`;

export const PAINEL_JS = scriptAsset('painel', PAINEL_SCRIPT);
