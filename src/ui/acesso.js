// As duas páginas do evento só para aprovados (v6.3.0, src/acesso.js):
//
//   paginaDoCadeadoHTML — o que vê quem ainda não tem acesso: o pedido com o
//     nome e uma selfie, ou "aguardando". Sem foto nenhuma do evento, sem o
//     link do Drive, sem cartão de link com capa: nada do evento sai daqui
//     além do título. no-store e noindex (src/rota-acesso.js, respondeCadeado).
//   paginaDosPedidosHTML — a página de quem aprova (o dono e a editora, em
//     entrenos2026.com/acesso): os pedidos com a selfie, aprovar e recusar com
//     um toque, a lista de formandos, quem já entrou e o "Fechar todos". Pensada
//     para o celular. Os dados vêm de /api/acesso/painel; o que a pessoa
//     digitou entra na página SEMPRE por textContent, nunca como HTML.

import { escape, fontFaceAlbumCSS } from '../utils.js';
import { honeypotFieldHTML, HONEYPOT_FIELD } from '../security.js';
import { PALETA_ALBUM as P, ACESSO_NOME_MAX, ACESSO_RECADO_MAX, ACESSO_PEDIDO_VALIDADE_DIAS, ACESSO_CORTE_DIAS } from '../config.js';

/** A marca do álbum com domínio próprio (`marcaDoAlbum`); null: a do site. @typedef {{ icone: string, apple: string } | null} Marca */

// O texto do aceite das fotos do rosto. O servidor recusa o pedido sem ele e
// grava no registro de consentimento (D1) o texto exato marcado (aceite.js).
// 6.6.0 (13/12/2026, pedido do dono): o rosto é procurado nas fotos da festa
// ASSIM QUE o pedido chega, e quem aparece nelas entra na hora. A página
// aberta antes disso mostrou o texto antigo (ACESSO_ACEITE_V1): o pedido dela
// segue para quem aprova, sem busca automática (o aceite foi outro).
export const ACESSO_ACEITE = `Autorizo que as três fotos do meu rosto tiradas aqui sejam vistas só por quem aprova os pedidos, e que o meu rosto seja procurado nas fotos da festa (pela Amazon Rekognition, que compara e não guarda): se eu aparecer nelas, o acesso é liberado na hora. As fotos ficam só com quem aprova, para conferir, e são apagadas em no máximo ${ACESSO_PEDIDO_VALIDADE_DIAS} dias.`;
export const ACESSO_ACEITE_V1 = `Autorizo que as três fotos do meu rosto tiradas aqui sejam vistas só por quem aprova os pedidos, e que quem aprova possa procurar o meu rosto nas fotos da festa (pela Amazon Rekognition, que compara e não guarda). As fotos são apagadas assim que o pedido é decidido (no máximo em ${ACESSO_PEDIDO_VALIDADE_DIAS} dias).`;
// O mesmo aceite no método "Aprovação" de um projeto comum (#136): "festa" vira "projeto".
// Derivado dos textos acima, para as duas versões nunca divergirem.
export const ACESSO_ACEITE_PROJETO = ACESSO_ACEITE.replaceAll('fotos da festa', 'fotos deste projeto');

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
.volta{display:inline-flex;align-items:center;min-height:44px;margin-top:1.7rem;color:${P.txt2};font-size:.9rem}
.hp-field{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition-duration:.01ms!important}}
`;

/**
 * @param {{ titulo: string, rotulo: string, nonce: string, corpo: string, scripts?: string, marca?: Marca, estilo?: string, descricao?: string }} p
 */
export function pagina({ titulo, rotulo, nonce, corpo, scripts = '', marca = null, estilo = '', descricao = 'As fotos desta festa são só para a turma. Peça acesso.' }) {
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
<meta property="og:description" content="${escape(descricao)}">
<style>${fontFaceAlbumCSS()}${CSS_BASE}${estilo}</style>
</head>
<body>
<main>
${corpo}
</main>
${scripts}
</body>
</html>`;
}

// A tela do cadeado em etapas (6.3.0, pedido do dono: "uma coisa de cada
// vez"). O que é a festa; o nome; quem é você; a confirmação do rosto pela
// câmera; conferir e enviar. Na confirmação, a câmera
// abre na própria página (sem foto da galeria) e pede três quadros, de frente
// e os dois desafios que o servidor sorteou (src/acesso-prova.js). Na última
// etapa, o quadro de frente vira uma polaroide com o nome escrito à mão, como
// as do álbum. Sem JavaScript só a primeira tela aparece, com o aviso.
export const CSS_CADEADO = `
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
.bio{position:relative;align-self:center;width:min(15rem,66vw);aspect-ratio:3/4;margin:.3rem 0 .2rem}
.bio-oval{position:absolute;inset:0;border-radius:50%;overflow:hidden;background:#141311;box-shadow:0 0 0 3px ${P.borda};transition:box-shadow .4s}
.bio.ao-vivo .bio-oval{box-shadow:0 0 0 3px ${P.sol},0 0 0 10px rgba(249,222,75,.12)}
.bio-oval video,.bio-oval img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.bio-oval video{transform:scaleX(-1);opacity:0;transition:opacity .4s}
.bio.ao-vivo .bio-oval video{opacity:1}
.bio-guia{position:absolute;inset:16% 18%;width:64%;height:68%;color:#4a463e}
.bio.ao-vivo .bio-guia,.bio.tem .bio-guia{display:none}
.bio-oval img{opacity:0}
.bio.tem .bio-oval img{opacity:1;animation:ac-revela 1.6s cubic-bezier(.3,.6,.3,1) both}
@keyframes ac-revela{0%{opacity:0;filter:brightness(2.4) saturate(0) blur(10px)}25%{opacity:1}100%{filter:none}}
.bio-flash{position:absolute;inset:0;border-radius:50%;background:#fff;opacity:0;pointer-events:none}
.bio-flash.vai{animation:ac-flash .5s ease-out}
@keyframes ac-flash{0%{opacity:.85}100%{opacity:0}}
.bio-instr{min-height:2.6rem;text-align:center;font-size:1.3rem;font-weight:800;color:${P.txt};line-height:1.2;text-wrap:balance}
.bio-sub{min-height:1.4rem;text-align:center;font-size:.92rem;margin-top:-.7rem}
.bio-tempo{height:4px;border-radius:999px;background:${P.borda};overflow:hidden;width:min(12rem,60%);align-self:center}
.bio-tempo::after{content:'';display:block;height:100%;width:0;background:${P.sol};border-radius:inherit}
.bio-tempo.corre::after{animation:ac-tempo 2.2s linear forwards}
@keyframes ac-tempo{to{width:100%}}
.bio-passos{list-style:none;display:flex;justify-content:center;gap:.5rem;flex-wrap:wrap}
.bio-passos li{display:inline-flex;align-items:center;gap:.35rem;padding:.3rem .7rem;border-radius:999px;border:1px solid ${P.borda};font-size:.82rem;font-weight:600;color:${P.mudo};transition:color .3s,border-color .3s,background-color .3s}
.bio-passos li.agora{border-color:${P.sol};color:${P.txt}}
.bio-passos li.ok{border-color:${P.sol};background:${P.sol};color:#141a33}
.ac-acoes{display:grid;gap:.6rem}
.pol{position:relative;align-self:center;width:min(12rem,56vw);padding:10px 10px 0;background:#fbf7ef;box-shadow:0 22px 44px -20px rgba(0,0,0,.95),0 2px 0 rgba(255,255,255,.04);transform:rotate(2deg);margin:.2rem 0 .4rem}
.pol-foto{position:relative;display:block;aspect-ratio:3/4;background:#1a1916;overflow:hidden}
.pol-foto img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.pol-nome{display:block;height:42px;line-height:42px;padding:0 6px;text-align:center;font-family:'Caveat',cursive;font-size:1.45rem;font-weight:600;color:#3a3226;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-quem{text-align:center;margin-top:-.4rem;font-size:.95rem}
.aceite{padding:.9rem 1rem;border-radius:14px;background:${P.card};border:1px solid ${P.borda};cursor:pointer}
.ac-ts{min-height:65px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.45rem}
/* A espera da verificação aparece (13/12/2026, pedido do dono): o lugar dela
   mostra o que está acontecendo, com o indicador girando, e vira um ✓ quando
   passa. Antes ficava vazio até o widget chegar. */
.ac-ts-espera{display:flex;align-items:center;gap:.55rem;margin:0;color:${P.txt2};font-size:.92rem;text-align:center}
.ac-ts-espera.ok{color:#9ad59a}
.ac-ts-espera.erro{color:#f0b46a}
.spin{display:inline-block;width:1.05em;height:1.05em;flex:none;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:ac-gira .7s linear infinite}
@keyframes ac-gira{to{transform:rotate(360deg)}}
.btn.carregando[disabled]{opacity:.85;cursor:progress}
@media (prefers-reduced-motion: reduce){.spin{animation-duration:1.8s}}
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
.ac-desiste summary{display:inline-flex;align-items:center;min-height:44px;font-size:.92rem;color:${P.txt2};text-decoration:underline;text-underline-offset:3px;cursor:pointer;list-style:none}
.ac-desiste summary::-webkit-details-marker{display:none}
.ac-desiste p{margin:.2rem 0 .9rem;font-size:.95rem}
.rodape{margin-top:auto;padding-top:1.7rem}
.rodape .volta{margin:0}
.ac-links{display:flex;flex-wrap:wrap;gap:0 1.1rem;font-size:.88rem}
.ac-links a{display:inline-flex;align-items:center;min-height:44px;color:${P.txt2}}
@media (prefers-reduced-motion:reduce){.passo.entra,.passo.entra-tras,.bio.tem .bio-oval img,.bio-flash.vai,.ac-icone.espera::after,.bio-tempo.corre::after{animation:none!important}.ac-check circle,.ac-check path{animation:none!important;stroke-dashoffset:0}}
`;

const ICONE_VOLTAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const ICONE_RELOGIO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const ICONE_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const ICONE_ALERTA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/></svg>';
// O contorno de um rosto, tracejado, no oval antes de a câmera abrir.
const GUIA_DO_ROSTO = '<svg class="bio-guia" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="5 6" stroke-linecap="round" aria-hidden="true"><ellipse cx="50" cy="44" rx="25" ry="31"/><path d="M14 100c4-17 18-25 36-25s32 8 36 25"/></svg>';

/** O rótulo de cada quadro da confirmação, na tela do pedido e na de quem aprova. */
// "boca" não é mais sorteado (13/12/2026); o rótulo fica para os pedidos
// antigos que quem aprova ainda vê.
export const ROTULO_DO_DESAFIO = Object.freeze({ frente: 'De frente', virar: 'Virar o rosto', sorrir: 'Sorrir', boca: 'Abrir a boca' });

/**
 * @typedef {'pedir' | 'recusado' | 'aguardando' | 'aprovado-em-breve' | 'indisponivel'} EstadoDoCadeado
 */

/**
 * A tela do cadeado: pedir acesso, ou o estado do pedido deste aparelho.
 * @param {{
 *   slug: string, titulo: string, linha: string, voltar: string, nonce: string,
 *   estado: EstadoDoCadeado, nome?: string, emBreve?: boolean,
 *   formToken?: string, desafio?: string, siteKey?: string, marca?: Marca, generico?: boolean, quem?: string, dito?: string,
 * }} p
 * `generico`: o método "Aprovação" de um projeto comum (#136), com os textos
 * sem "turma", "festa" e "álbum". O evento só para aprovados segue como era.
 * `dito`: o que houve com quem quis cancelar ('cancelado' ou 'falhou'), ou 'saiu' do aparelho.
 * `quem`: quem faz o site. Uma página que pede nome e rosto diz quem está pedindo.
 */
export function paginaDoCadeadoHTML({ slug, titulo, linha, voltar, nonce, estado, nome = '', emBreve = false, formToken = '', desafio = 'virar-sorrir', siteKey = '', marca = null, generico = false, quem = '', dito = '' }) {
  const cabeca = `<span class="selo">${ICONE_CADEADO}${generico ? 'Acesso por aprovação' : 'Só para a turma'}</span>${linha ? `<span class="k">${escape(linha)}</span>` : ''}<h1>${escape(titulo)}</h1>`;
  const rodape = `<div class="rodape"><a class="volta" href="${escape(voltar)}">${generico ? '← Outras formas de entrar' : '← Voltar ao álbum'}</a>
<p class="ac-nota">${quem ? `${escape(quem)} ` : ''}Aqui ninguém pede senha, documento nem pagamento.</p>
<p class="ac-links"><a href="/privacidade#acesso-aprovacao">Privacidade</a><a href="https://fotos.lucafchala.com/suporte">Fale com a gente</a></p></div>`;
  /** Uma tela de estado: o título da festa, um ícone e o que está acontecendo. @param {string} icone @param {string} miolo */
  const estadoHTML = (icone, miolo) => `<div class="passo">${cabeca}${icone}${miolo}</div>${rodape}`;
  // Cancelar o pedido que espera (6.31.0, #528), nas duas telas de "pedido enviado". O
  // formulário fica fora do que pede acesso: um não pode morar dentro do outro.
  const desiste = `<details class="ac-desiste"><summary>Cancelar o pedido</summary>
<p>O pedido e as três fotos do seu rosto são apagados agora. Depois, dá para pedir de novo.</p>
<button type="submit" form="ac-desiste" class="btn grande secundario">Cancelar e apagar as fotos</button></details>`;
  const formDesiste = `<form id="ac-desiste" method="post" action="/api/acesso/desistir"><input type="hidden" name="slug" value="${escape(slug)}"></form>`;
  if (estado === 'aguardando') {
    return pagina({
      titulo: `${titulo} · pedido enviado`, rotulo: titulo, nonce, marca, estilo: CSS_CADEADO,
      corpo: estadoHTML(`<span class="ac-icone espera">${ICONE_RELOGIO}</span>`,
        `<h2 role="status">Pedido enviado${nome ? `, ${escape(nome)}` : ''}.</h2>
<p>Agora é com quem organiza o ${generico ? 'projeto' : 'álbum'}. Assim que aprovarem, abra esta página de novo.</p>
<a class="btn b1 grande" href="">Já fui aprovado?</a>
<p class="ac-nota">O pedido vale por ${ACESSO_CORTE_DIAS} dias e só funciona neste aparelho e neste navegador.</p>
${dito === 'falhou' ? '<p class="ac-aviso" role="alert">Não deu para cancelar agora. Tente de novo daqui a pouco.</p>' : ''}${desiste}`) + formDesiste,
    });
  }
  if (estado === 'aprovado-em-breve') {
    return pagina({ titulo, rotulo: titulo, nonce, marca, estilo: CSS_CADEADO, corpo: estadoHTML(`<span class="ac-icone">${ICONE_OK}</span>`, '<h2 role="status">Você já tem acesso.</h2><p>As fotos ainda estão chegando: volte em breve.</p>') });
  }
  if (estado === 'indisponivel') {
    return pagina({ titulo, rotulo: titulo, nonce, marca, estilo: CSS_CADEADO, corpo: estadoHTML(`<span class="ac-icone">${ICONE_ALERTA}</span>`, '<h2 role="alert">O pedido de acesso está fora do ar agora.</h2><p>Tente de novo mais tarde.</p>') });
  }
  const aviso = estado === 'recusado'
    ? '<p class="ac-aviso" role="alert">O seu último pedido não foi aprovado. Se foi engano, peça de novo, com o rosto bem visível na câmera.</p>'
    : dito === 'cancelado' ? '<p class="ac-aviso" role="status">Pedido cancelado. As fotos do seu rosto foram apagadas.</p>'
    : dito === 'saiu' ? '<p class="ac-aviso" role="status">Você saiu deste aparelho.</p>' : '';
  const [d1, d2] = desafio.split('-');
  const rotulo = (/** @type {string} */ d) => escape(ROTULO_DO_DESAFIO[/** @type {keyof typeof ROTULO_DO_DESAFIO} */ (d)] || d);
  const corpo = `<div class="ac-topo" id="ac-topo" hidden>
  <button type="button" class="ac-voltar" id="ac-voltar" aria-label="Voltar uma etapa">${ICONE_VOLTAR}</button>
  <ol class="ac-prog" id="ac-prog" aria-hidden="true"><li></li><li></li><li></li><li></li></ol>
  <span class="sr" id="ac-etapa" aria-live="polite"></span>
</div>
<form id="ac-form" data-slug="${escape(slug)}" data-ts="${escape(siteKey)}" data-token="${escape(formToken)}" data-desafio="${escape(desafio)}" novalidate>
<section class="passo" data-p="0">
  ${cabeca}
  <p>${generico ? 'As fotos deste projeto têm o acesso controlado. Para entrar, peça acesso:' : 'As fotos desta festa são só para quem estava lá. Para entrar, peça acesso:'}</p>
  <ol class="ac-como"><li>Seu nome</li><li>Quem é você</li><li>Três fotos do seu rosto, pela câmera</li></ol>
  <p class="dica">${generico ? 'Quem organiza o projeto confere e libera.' : 'Quem organiza o álbum confere e libera.'}${emBreve ? ' As fotos ainda estão chegando, mas você já pode pedir.' : ''}</p>
  ${aviso}
  <button type="button" class="btn b1 grande" id="ac-comecar">Pedir acesso</button>
  <noscript><p class="erro">O pedido precisa de JavaScript (para a câmera).</p></noscript>
</section>
<section class="passo" data-p="1" hidden>
  <h2 id="ac-t1" tabindex="-1">Qual é o seu nome completo?</h2>
  <p class="dica" id="ac-d1">${generico ? 'Nome e sobrenome. Quem aprova confere o seu nome.' : 'Nome e sobrenome. Quem aprova confere com a lista da turma.'}</p>
  <div class="ac-campo"><input type="text" id="ac-nome" name="nome" autocomplete="name" autocapitalize="words" enterkeyhint="next" maxlength="${ACESSO_NOME_MAX}" aria-labelledby="ac-t1" aria-describedby="ac-d1" required></div>
  <button type="button" class="btn b1 grande" data-vai="2">Continuar</button>
</section>
<section class="passo" data-p="2" hidden>
  <h2 id="ac-t2" tabindex="-1">${generico ? 'Você está na lista?' : 'Você é da turma?'}</h2>
  <div class="ac-opcoes">
    <button type="button" class="ac-opcao" id="ac-turma" aria-pressed="false"><b>${generico ? 'Estou na lista' : 'Sou da turma'}</b><span>${generico ? 'Meu nome está na lista de quem pode entrar' : 'Estou na lista dos formandos'}</span></button>
    <button type="button" class="ac-opcao" id="ac-outro" aria-pressed="false"><b>Vim com alguém</b><span>${generico ? 'Convidado ou acompanhante de alguém da lista' : 'Namorada, irmão, amigo de alguém da turma'}</span></button>
  </div>
  <div class="ac-campo" id="ac-recado-box" hidden>
    <label for="ac-recado">Quem é você?</label>
    <input type="text" id="ac-recado" name="recado" maxlength="${ACESSO_RECADO_MAX}" placeholder="Namorada do Fulano" enterkeyhint="next">
    <button type="button" class="btn b1 grande" data-vai="3">Continuar</button>
  </div>
</section>
<section class="passo" data-p="3" hidden>
  <h2 id="ac-t3" tabindex="-1">Fotos do seu rosto</h2>
  <p class="dica">A câmera abre aqui para três fotos rápidas. Elas servem para confirmar que é você, e só quem aprova vê.</p>
  <div class="bio" id="ac-bio">
    <div class="bio-oval"><video id="ac-video" playsinline muted autoplay aria-hidden="true"></video>${GUIA_DO_ROSTO}<img id="ac-previa" alt="A sua foto de frente"><span class="bio-flash" id="ac-flash"></span></div>
  </div>
  <p class="bio-instr" id="ac-instr" aria-live="assertive">Rosto no oval, luz de frente</p>
  <p class="bio-sub" id="ac-sub">Sem boné e sem óculos escuros.</p>
  <div class="bio-tempo" id="ac-tempo" aria-hidden="true"></div>
  <ol class="bio-passos" id="ac-passos"><li>${rotulo('frente')}</li><li>${rotulo(d1)}</li><li>${rotulo(d2)}</li></ol>
  <div class="ac-acoes">
    <button type="button" class="btn b1 grande" id="ac-tirar">Abrir a câmera</button>
    <button type="button" class="btn b1 grande" id="ac-usar" data-vai="4" hidden>Continuar</button>
    <button type="button" class="btn grande secundario" id="ac-refazer" hidden>Fazer de novo</button>
  </div>
</section>
<section class="passo" data-p="4" hidden>
  <h2 id="ac-t4" tabindex="-1">Confira e envie</h2>
  <div class="pol" aria-hidden="true"><span class="pol-foto"><img id="ac-previa2" alt=""></span><span class="pol-nome" id="ac-pol-nome"></span></div>
  <p class="ac-quem" id="ac-quem"></p>
  <label class="aceite"><input type="checkbox" id="ac-aceite"><span>${escape(generico ? ACESSO_ACEITE_PROJETO : ACESSO_ACEITE)} <a href="/privacidade#acesso-aprovacao" target="_blank" rel="noopener">Como funciona</a>.</span></label>
  ${honeypotFieldHTML()}
  <div id="ac-ts" class="ac-ts"><p class="ac-ts-espera" id="ac-ts-espera" role="status"><span class="spin" id="ac-ts-spin" aria-hidden="true"></span><span id="ac-ts-txt">Preparando a verificação de segurança…</span></p><div id="ac-ts-w"></div></div>
  <button type="submit" class="btn b1 grande" id="ac-enviar">Enviar pedido</button>
</section>
<section class="passo" data-p="5" hidden>
  <svg class="ac-check" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29"/><path d="M20 33.5l8 8 16-17"/></svg>
  <h2 id="ac-t5" tabindex="-1">Pedido enviado<span id="ac-t5-nome"></span>.</h2>
  <p>Agora é com quem organiza o ${generico ? 'projeto' : 'álbum'}. Assim que aprovarem, abra esta página de novo, <b>neste celular</b>.</p>
  <p class="ac-nota">O pedido vale por ${ACESSO_CORTE_DIAS} dias.</p>
  ${desiste}
</section>
<section class="passo" data-p="6" hidden>
  <svg class="ac-check" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29"/><path d="M20 33.5l8 8 16-17"/></svg>
  <h2 id="ac-t6" tabindex="-1">Encontramos fotos suas!</h2>
  <p id="ac-t6-sub">Seu acesso está liberado.</p>
  <a class="btn b1 grande" id="ac-ver" href="">Ver as fotos</a>
</section>
</form>
${formDesiste}
<p class="erro" id="ac-erro" role="alert"></p>
${rodape}`;
  return pagina({
    titulo, rotulo: titulo, nonce, marca, corpo, estilo: CSS_CADEADO,
    ...(generico ? { descricao: 'As fotos deste projeto têm o acesso controlado. Peça acesso.' } : {}),
    scripts: `<script nonce="${escape(nonce)}">${generico ? semFesta(SCRIPT_PEDIDO).replace("'Da turma'", "'Na lista'") : SCRIPT_PEDIDO}</script>`,
  });
}

// No método "Aprovação" de um projeto comum (#136) não há festa. Só em texto
// nosso: nunca no título do projeto, que pode dizer "festa".
const semFesta = (/** @type {string} */ s) => s.replaceAll(' da festa', ' do projeto');

// O pedido, uma etapa por vez: cada "Continuar" confere a etapa antes de
// seguir, e o voltar (o do topo e o do celular) volta uma etapa, pelo
// histórico. A confirmação do rosto: a câmera da frente ao vivo, um quadro por
// passo (de frente e os dois desafios de data-desafio, na ordem sorteada pelo
// servidor), cada um depois de uns 2 s de contagem; a câmera desliga assim que
// o último quadro sai, ou se a pessoa sair da etapa. Sem arquivo nem galeria.
// O Turnstile só carrega na última etapa. Enviado, a tela de "pedido enviado"
// é a mesma que o servidor mostra depois ("aguardando").
// Fora de crase, dollar-chave e barra invertida: JS dentro de template literal.
const SCRIPT_PEDIDO = `(function () {
  var f = document.getElementById('ac-form');
  if (!f || !window.fetch) return;
  var erro = document.getElementById('ac-erro');
  var enviar = document.getElementById('ac-enviar');
  var topo = document.getElementById('ac-topo');
  var etapa = document.getElementById('ac-etapa');
  var nomeEl = document.getElementById('ac-nome');
  var recadoEl = document.getElementById('ac-recado');
  var tirar = document.getElementById('ac-tirar');
  var usar = document.getElementById('ac-usar');
  var refazer = document.getElementById('ac-refazer');
  var bio = document.getElementById('ac-bio');
  var video = /** @type {HTMLVideoElement} */ (document.getElementById('ac-video'));
  var previa = document.getElementById('ac-previa');
  var instr = document.getElementById('ac-instr');
  var sub = document.getElementById('ac-sub');
  var inicio = [instr.textContent, sub.textContent];
  var tempo = document.getElementById('ac-tempo');
  var chips = document.querySelectorAll('#ac-passos li');
  var passos = f.querySelectorAll('.passo');
  var barras = document.querySelectorAll('#ac-prog li');
  var DESAFIO = f.getAttribute('data-desafio') || '';
  var SEQUENCIA = ['frente'].concat(DESAFIO.split('-'));
  var TEXTOS = {
    frente: ['Olhe para a câmera', 'Rosto inteiro dentro do oval.'],
    virar: ['Vire o rosto para o lado', 'Devagar, até aparecer a orelha.'],
    sorrir: ['Agora, sorria', 'Pode mostrar os dentes.']
  };
  var TOTAL = 4;
  var atual = 0;
  var quadros = [];
  var quem = '';
  var token = '';
  var widget = null;
  var tsCarregado = false;
  var tsPronto = false;
  var tsDesenhado = false;
  var tsFalhou = false;
  // Tocou em "Enviar pedido" antes da verificação terminar: o pedido sai
  // sozinho assim que ela passar (sem pedir para tocar de novo).
  var esperaVerif = false;
  var enviando = false;
  // O indicador girando no botão enquanto ele espera (câmera, verificação, envio).
  function ocupado(b, texto) {
    var g = document.createElement('span');
    g.className = 'spin';
    g.setAttribute('aria-hidden', 'true');
    b.disabled = true;
    b.classList.add('carregando');
    b.replaceChildren(g, document.createTextNode(texto));
  }
  function livre(b, texto) {
    b.disabled = false;
    b.classList.remove('carregando');
    b.textContent = texto;
  }
  // O que o lugar da verificação diz: preparando, verificando, pronto, erro ou
  // "toque na caixa" (quando o Turnstile pede uma ação).
  function tsEstado(e) {
    var caixa = document.getElementById('ac-ts-espera');
    var gira = document.getElementById('ac-ts-spin');
    var t = document.getElementById('ac-ts-txt');
    caixa.classList.toggle('ok', e === 'ok');
    caixa.classList.toggle('erro', e === 'erro');
    gira.hidden = e === 'ok' || e === 'erro' || e === 'interativo';
    t.textContent = e === 'ok' ? '✓ Verificação concluída'
      : e === 'erro' ? 'A verificação não passou. Toque em “Enviar pedido” para tentar de novo.'
        : e === 'interativo' ? 'Toque na caixa abaixo para confirmar que você é uma pessoa.'
          : e === 'falhou' ? 'A verificação de segurança não carregou (um bloqueador pode estar impedindo).'
            : e === 'espera' ? 'Verificando que você é uma pessoa…' : 'Preparando a verificação de segurança…';
    if (e === 'falhou') { caixa.classList.add('erro'); gira.hidden = true; }
  }
  var stream = null;
  var rodada = 0;
  function msg(t) { erro.textContent = t || ''; }
  function nomeCurto() {
    var p = nomeEl.value.trim().split(/ +/);
    return p.length > 1 ? p[0] + ' ' + p[p.length - 1] : p[0];
  }
  function mostra(n, paraTras) {
    msg('');
    if (n !== 3) {
      paraCamera();
      // Saiu no meio da captura: sem devolver o botão, a etapa voltava sem
      // nenhum jeito de abrir a câmera.
      if (quadros.length !== SEQUENCIA.length) {
        zera();
        textos(inicio[0], inicio[1]);
        tirar.hidden = false;
        livre(tirar, 'Abrir a câmera');
      }
    }
    // Voltou enquanto a verificação rodava: desistiu do envio, que saía sozinho.
    if (n !== 4 && esperaVerif) { esperaVerif = false; livre(enviar, 'Enviar pedido'); }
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
    // A verificação começa a carregar já na etapa do nome (13/12/2026): quando
    // a pessoa chega em "Confira e envie", o script já está aqui.
    if (n >= 1) carregaVerificacao();
    if (n === 4) {
      document.getElementById('ac-pol-nome').textContent = nomeCurto();
      document.getElementById('ac-quem').textContent = quem === 'outro' ? recadoEl.value.trim() : 'Da turma';
      desenhaVerificacao();
    }
    window.scrollTo(0, 0);
    var alvo = n === 1 ? nomeEl : document.getElementById('ac-t' + n);
    if (alvo) alvo.focus({ preventScroll: true });
  }
  function confere(n) {
    if (n === 1 && !/[A-Za-zÀ-ÿ]{2,}.* +.*[A-Za-zÀ-ÿ]{2,}/.test(nomeEl.value.trim())) { msg('Escreva o nome e o sobrenome.'); nomeEl.focus(); return false; }
    if (n === 2 && !quem) { msg('Escolha uma das opções.'); return false; }
    if (n === 2 && quem === 'outro' && recadoEl.value.trim().length < 2) { msg('Conte quem você é: por exemplo, namorada do Fulano.'); recadoEl.focus(); return false; }
    if (n === 3 && quadros.length !== SEQUENCIA.length) { msg('Faltam as fotos do seu rosto.'); return false; }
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
  window.addEventListener('pagehide', paraCamera);
  document.getElementById('ac-voltar').addEventListener('click', function () { history.back(); });
  // O desafio da câmera vence em 2 h (ACESSO_TOKEN_TTL_SECS). Quem volta a uma aba
  // antiga sem ter começado ganha a página nova agora, e não uma recusa no fim.
  var aberta = Date.now();
  function renova() {
    if (atual !== 0 || Date.now() - aberta < 90 * 60000 || navigator.onLine === false) return false;
    location.reload();
    return true;
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) renova(); });
  document.getElementById('ac-comecar').addEventListener('click', function () { if (!renova()) vai(1); });
  f.querySelectorAll('[data-vai]').forEach(function (b) {
    b.addEventListener('click', function () { vai(Number(b.getAttribute('data-vai'))); });
  });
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
  // ---- A confirmação do rosto ----
  function espera(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function textos(a, b) { instr.textContent = a; sub.textContent = b || ''; }
  function paraCamera() {
    rodada++;
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    video.srcObject = null;
    bio.classList.remove('ao-vivo');
    tempo.classList.remove('corre');
  }
  function marca(i, estado) {
    for (var c = 0; c < chips.length; c++) {
      chips[c].classList.toggle('agora', estado === 'agora' && c === i);
      if (c < i || (c === i && estado === 'ok')) chips[c].classList.add('ok');
    }
  }
  function zera() {
    quadros = [];
    for (var c = 0; c < chips.length; c++) chips[c].classList.remove('ok', 'agora');
    bio.classList.remove('tem');
    usar.hidden = true;
    refazer.hidden = true;
  }
  // Um quadro: o recorte 3:4 do meio da imagem (o que o oval mostra), até 480 px de largura, em JPEG.
  function captura() {
    var w = video.videoWidth, h = video.videoHeight;
    if (!w || !h) return '';
    var lado = Math.min(w / 3, h / 4);
    var sw = lado * 3, sh = lado * 4;
    var c = document.createElement('canvas');
    c.width = Math.min(480, Math.round(sw));
    c.height = Math.round(c.width * 4 / 3);
    c.getContext('2d').drawImage(video, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    var url = c.toDataURL('image/jpeg', 0.85);
    c.width = c.height = 0;
    return url.slice(url.indexOf(',') + 1);
  }
  function flash() {
    var fl = document.getElementById('ac-flash');
    fl.classList.remove('vai');
    fl.getBoundingClientRect();
    fl.classList.add('vai');
  }
  function sequencia(minha) {
    var i = 0;
    function passo() {
      if (minha !== rodada) return null;
      if (i >= SEQUENCIA.length) { pronto(); return null; }
      var t = TEXTOS[SEQUENCIA[i]] || ['', ''];
      marca(i, 'agora');
      textos(t[0], t[1]);
      tempo.classList.remove('corre');
      tempo.getBoundingClientRect();
      tempo.classList.add('corre');
      return espera(2300).then(function () {
        if (minha !== rodada) return null;
        var q = captura();
        if (!q) { paraCamera(); textos('A câmera parou', ''); refazer.hidden = false; return null; }
        quadros.push(q);
        flash();
        marca(i, 'ok');
        i++;
        return espera(500).then(passo);
      });
    }
    textos('Encaixe o rosto no oval', 'Já vai começar.');
    return espera(1500).then(passo);
  }
  function pronto() {
    paraCamera();
    previa.src = 'data:image/jpeg;base64,' + quadros[0];
    document.getElementById('ac-previa2').src = previa.src;
    bio.classList.add('tem');
    textos('Pronto!', 'Confira a foto e continue.');
    usar.hidden = false;
    refazer.hidden = false;
    usar.focus();
  }
  function abreCamera() {
    msg('');
    zera();
    var md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) { msg('Este navegador não abre a câmera. Abra o link no Safari ou no Chrome.'); return; }
    ocupado(tirar, 'Abrindo a câmera…');
    var minha = ++rodada;
    md.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 1280 } }, audio: false }).then(function (s) {
      if (minha !== rodada) { s.getTracks().forEach(function (t) { t.stop(); }); return null; }
      stream = s;
      video.srcObject = s;
      return video.play().then(function () {
        if (minha !== rodada) return null;
        bio.classList.add('ao-vivo');
        tirar.hidden = true;
        livre(tirar, 'Abrir a câmera');
        return sequencia(minha);
      });
    }).catch(function (e) {
      // Voltou enquanto ela abria: não é erro da câmera.
      if (minha !== rodada) return;
      paraCamera();
      tirar.hidden = false;
      livre(tirar, 'Abrir a câmera');
      var n = e && e.name;
      msg(n === 'NotAllowedError' || n === 'SecurityError'
        ? 'A câmera foi bloqueada. Libere a câmera para este site (no cadeado ao lado do endereço, ou nos ajustes do navegador) e toque de novo.'
        : n === 'NotFoundError' || n === 'OverconstrainedError'
          ? 'Não achei uma câmera neste aparelho. Peça pelo celular.'
          : 'Não consegui abrir a câmera. Feche outros apps que usam a câmera e tente de novo.');
    });
  }
  tirar.addEventListener('click', abreCamera);
  refazer.addEventListener('click', abreCamera);
  // O aviso some quando a pessoa corrige (digita, marca a caixa).
  document.getElementById('ac-aceite').addEventListener('change', function () { msg(''); });
  nomeEl.addEventListener('input', function () { msg(''); });
  recadoEl.addEventListener('input', function () { msg(''); });
  // ---- O envio ----
  function carregaVerificacao() {
    if (tsCarregado) return;
    tsCarregado = true;
    var sc = document.createElement('script');
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    sc.async = true;
    sc.onload = function () {
      if (!window.turnstile) { naoCarregou(); return; }
      tsPronto = true;
      if (atual === 4) desenhaVerificacao();
    };
    sc.onerror = naoCarregou;
    document.head.appendChild(sc);
  }
  function naoCarregou() {
    tsFalhou = true;
    tsEstado('falhou');
    if (esperaVerif) volta('A verificação de segurança não carregou (um bloqueador pode estar impedindo).');
  }
  function desenhaVerificacao() {
    if (!tsPronto || tsDesenhado) return;
    tsDesenhado = true;
    tsEstado('espera');
    widget = window.turnstile.render('#ac-ts-w', {
      sitekey: f.getAttribute('data-ts'),
      callback: function (t) {
        token = t;
        tsEstado('ok');
        if (esperaVerif) { esperaVerif = false; envia(); }
      },
      'expired-callback': function () { token = ''; tsEstado('espera'); },
      'error-callback': function () {
        token = '';
        tsEstado('erro');
        if (esperaVerif) volta('A verificação de segurança não passou. Toque em “Enviar pedido” de novo.');
      },
      'before-interactive-callback': function () { tsEstado('interativo'); },
      'after-interactive-callback': function () { tsEstado('espera'); }
    });
  }
  function volta(t) {
    enviando = false;
    esperaVerif = false;
    livre(enviar, 'Enviar pedido');
    msg(t);
  }
  f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (atual !== 4 || enviando) return;
    if (quadros.length !== SEQUENCIA.length) { mostra(3, true); msg('Faltam as fotos do seu rosto.'); return; }
    if (!document.getElementById('ac-aceite').checked) { msg('Marque a autorização das fotos.'); return; }
    if (tsFalhou) { msg('A verificação de segurança não carregou (um bloqueador pode estar impedindo).'); return; }
    msg('');
    // Sem o token ainda: espera a verificação com o botão girando e envia sozinho.
    if (!token) {
      if (esperaVerif) return;
      esperaVerif = true;
      ocupado(enviar, 'Verificando…');
      if (tsDesenhado) { if (window.turnstile && widget !== null && document.getElementById('ac-ts-espera').classList.contains('erro')) { window.turnstile.reset(widget); tsEstado('espera'); } }
      else desenhaVerificacao();
      return;
    }
    envia();
  });
  function envia() {
    var hp = document.getElementById('${HONEYPOT_FIELD}');
    enviando = true;
    ocupado(enviar, 'Enviando as fotos…');
    msg('');
    // As fotos sobem rápido; o resto da espera é a busca nas fotos da festa.
    var procurando = setTimeout(function () { if (enviando) ocupado(enviar, 'Procurando você nas fotos da festa…'); }, 1200);
    fetch('/api/acesso/pedir', {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: f.getAttribute('data-slug'), nome: nomeEl.value.trim(), recado: quem === 'outro' ? recadoEl.value : '', quadros: quadros, desafio: DESAFIO, aceite: true, busca: true, form_token: f.getAttribute('data-token'), turnstileToken: token, ${HONEYPOT_FIELD}: hp ? hp.value : '' })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; });
    }).then(function (x) {
      clearTimeout(procurando);
      if (x.ok && x.j && x.j.aprovado) {
        // Liberado na hora (6.6.0): a pessoa aparece nas fotos da festa, e o
        // cookie de acesso já veio nesta resposta.
        enviando = false;
        // 6.6.1: as fotos da pessoa (a busca pelo rosto) vêm junto e ficam
        // onde a galeria guarda "minhas fotos": a festa já abre nelas.
        var minhas = x.j.minhas && Array.isArray(x.j.minhas.resultados) && x.j.minhas.resultados.length ? x.j.minhas : null;
        var destino = location.pathname;
        if (minhas) {
          var dado = JSON.stringify({ em: Date.now(), j: { resultados: minhas.resultados, semIndice: false, faces: (minhas.faces || []).slice(0, 4) } });
          var chave = 'rs-res:' + f.getAttribute('data-slug');
          try { localStorage.setItem(chave, dado); sessionStorage.setItem(chave, dado); destino += '#minhas-fotos'; } catch (e) { /* sem armazenamento: abre a festa */ }
        }
        var n = minhas ? minhas.resultados.length : (Number(x.j.fotos) || 0);
        document.getElementById('ac-t6').textContent = 'Encontramos fotos suas, ' + nomeEl.value.trim().split(/ +/)[0] + '!';
        document.getElementById('ac-t6-sub').textContent = 'Você aparece em ' + (n === 1 ? '1 foto' : n + ' fotos') + ' da festa. Seu acesso está liberado!';
        var ver = document.getElementById('ac-ver');
        ver.setAttribute('href', destino);
        ver.textContent = minhas ? 'Ver minhas fotos' : 'Ver as fotos';
        // Recarrega DE VERDADE: só trocar o #minhas-fotos seria um pulo dentro
        // da mesma página, e a pessoa ficaria na tela do pedido.
        var entra = function () { try { history.replaceState(null, '', destino); } catch (e) { /* segue */ } location.reload(); };
        ver.addEventListener('click', function (ev) { ev.preventDefault(); entra(); });
        mostra(6, false);
        setTimeout(entra, 3500);
        return;
      }
      if (x.ok) {
        enviando = false;
        document.getElementById('ac-t5-nome').textContent = ', ' + nomeEl.value.trim().split(/ +/)[0];
        history.replaceState({ ac: 5 }, '');
        mostra(5, false);
        return;
      }
      gastaToken();
      volta(x.j && x.j.error ? x.j.error : 'Não deu para enviar agora. Tente de novo.');
    }, function () { clearTimeout(procurando); gastaToken(); volta('Sem conexão. Tente de novo.'); });
  }
  // O Turnstile aceita cada token uma vez, e sem resposta não dá para saber se
  // o servidor chegou a conferir: o próximo envio pede outro.
  function gastaToken() {
    token = '';
    if (widget !== null && window.turnstile) { window.turnstile.reset(widget); tsEstado('espera'); }
  }
})();`;

/**
 * A página de quem aprova. Os dados chegam por /api/acesso/painel.
 * @param {{ slug: string, titulo: string, linha: string, voltar: string, nonce: string, marca?: Marca, generico?: boolean }} p
 */
export function paginaDosPedidosHTML({ slug, titulo, linha, voltar, nonce, marca = null, generico = false }) {
  const nomeDaLista = generico ? 'Lista de quem pode entrar' : 'Lista de formandos';
  const corpo = `${linha ? `<span class="k">${escape(linha)}</span>` : ''}<h1>${escape(titulo)}</h1>
<span class="selo">${ICONE_CADEADO}Pedidos de acesso</span>
<p id="pd-resumo" role="status">Carregando…</p>
<p class="erro" id="pd-erro" role="alert"></p>
<section aria-labelledby="pd-t1"><h2 id="pd-t1">Esperando</h2><div id="pd-pendentes" class="pd-lista" aria-busy="true"><div class="pd-esq" aria-hidden="true"></div><div class="pd-esq" aria-hidden="true"></div></div></section>
<section aria-labelledby="pd-tl" id="pd-liberados-box" hidden><h2 id="pd-tl">Liberados sozinhos</h2>
  <p style="font-size:.9rem">Apareceram nas fotos ${generico ? 'do projeto' : 'da festa'} e entraram na hora. Confira as fotos do pedido: "Está certo" apaga as fotos; "Cancelar acesso" tira a pessoa. O que ninguém conferir é apagado em até ${ACESSO_PEDIDO_VALIDADE_DIAS} dias.</p>
  <div id="pd-liberados" class="pd-lista"></div></section>
<section aria-labelledby="pd-t2"><h2 id="pd-t2">Quem já entrou</h2><div id="pd-pessoas" class="pd-lista" aria-busy="true"><div class="pd-esq pd-esq-baixo" aria-hidden="true"></div></div></section>
<section aria-labelledby="pd-t3"><h2 id="pd-t3">${nomeDaLista}</h2>
  <p style="font-size:.9rem">Um nome por linha. Ela só marca o pedido como "na lista" ou "fora da lista": quem decide é você, olhando as fotos. Fica guardada no site, nunca no código.</p>
  <div class="caixa"><textarea id="pd-lista" aria-label="${nomeDaLista}" spellcheck="false"></textarea>
  <div class="linha"><button type="button" class="btn" id="pd-salvar">Salvar a lista</button></div>
  <details id="pd-faltam-box"><summary id="pd-faltam-t">Ainda não pediram</summary><p id="pd-faltam" style="margin-top:.6rem"></p></details></div>
</section>
<section aria-labelledby="pd-t4"><h2 id="pd-t4">Emergência</h2>
  <p style="font-size:.9rem">"Fechar todos" tira o acesso de todo mundo na hora (em todos os aparelhos). Quem quiser voltar pede de novo e espera a sua aprovação: a liberação automática fica pausada até o dono religar.</p>
  <div id="pd-pausa" class="caixa" hidden><p class="pd-alerta">A liberação automática está pausada: quem pedir espera a sua aprovação.</p><div class="linha"><button type="button" class="btn" id="pd-religar">Religar a liberação automática</button></div></div>
  <div class="caixa"><div class="linha"><button type="button" class="btn perigo" id="pd-fechar">Fechar todos</button></div></div>
</section>
<a class="volta" href="${escape(voltar)}">${generico ? '← Voltar' : '← Voltar ao álbum'}</a>`;
  const css = `<style>
.pd-lista{display:flex;flex-direction:column;gap:.8rem}
.pd-card{display:flex;flex-direction:column;gap:.8rem;padding:.9rem;border:1px solid ${P.borda};border-radius:16px;background:${P.card}}
.pd-quadros{display:grid;grid-template-columns:repeat(3,1fr);gap:.45rem}
.pd-quadros figure{margin:0;min-width:0}
.pd-quadros img{display:block;width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:10px;background:${P.card2}}
.pd-quadros figcaption{margin-top:.25rem;text-align:center;font-size:.75rem;color:${P.mudo};line-height:1.3}
.pd-quadros figure:first-child figcaption{color:${P.txt}}
.pd-busca{align-self:flex-start;min-height:44px;padding:0 1rem;font-size:.9rem}
.pd-neutro{background:${P.card2};color:${P.txt2}}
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
/* Esperas que parecem menores (13/12/2026): blocos no lugar dos pedidos até a
   lista chegar, o indicador girando no botão tocado, e o cartão decidido some
   na hora (volta se der erro). */
.pd-esq{height:12rem;border-radius:16px;border:1px solid ${P.borda};background:linear-gradient(100deg,${P.card} 40%,${P.card2} 50%,${P.card} 60%);background-size:300% 100%;animation:pd-brilho 1.4s ease-in-out infinite}
.pd-esq-baixo{height:4.5rem}
@keyframes pd-brilho{from{background-position:100% 0}to{background-position:0 0}}
.pd-card,.pd-pessoa{transition:opacity .25s,transform .25s}
.pd-card.saindo{opacity:.3;transform:scale(.98);pointer-events:none}
.spin{display:inline-block;width:1em;height:1em;flex:none;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:pd-gira .7s linear infinite}
@keyframes pd-gira{to{transform:rotate(360deg)}}
.btn.carregando[disabled]{opacity:.85;cursor:progress}
@media (prefers-reduced-motion: reduce){.pd-esq{animation:none}.spin{animation-duration:1.8s}.pd-card,.pd-pessoa{transition:none}}
</style>`;
  return pagina({
    titulo: `Pedidos · ${titulo}`, rotulo: titulo, nonce, marca, corpo: css + corpo,
    scripts: `<script type="application/json" id="pd-dados" nonce="${escape(nonce)}">${JSON.stringify({ slug, rotulos: ROTULO_DO_DESAFIO }).replace(/</g, '\\u003c')}</script><script nonce="${escape(nonce)}">${generico ? semFesta(SCRIPT_PEDIDOS) : SCRIPT_PEDIDOS}</script>`,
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
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Não deu certo agora.'); return j; }); }, function () { throw new Error('Sem conexão. Confira a internet e tente de novo.'); });
  }
  // Uma confirmação dispensada ("Cancelar" no confirm) rejeita sem mensagem: nada a dizer.
  function falhou(e) { if (e && e.message === '') return; erro.textContent = e && e.message ? e.message : 'Não deu certo agora.'; }
  // O botão tocado gira até a resposta; com "some", o cartão do pedido já sai
  // de vista na hora (e volta se der erro).
  function botao(txt, cls, fn, some) {
    var b = el('button', 'btn ' + (cls || ''), txt);
    b.type = 'button';
    b.addEventListener('click', function () {
      var card = some ? b.closest('.pd-card') : null;
      var g = el('span', 'spin');
      g.setAttribute('aria-hidden', 'true');
      b.disabled = true;
      b.classList.add('carregando');
      b.replaceChildren(g, document.createTextNode(txt));
      if (card) card.classList.add('saindo');
      // Depois de um toque, redesenha mesmo sem mudança: é o que solta o botão.
      fn().then(function () { return carrega(true); }, function (e) {
        b.disabled = false;
        b.classList.remove('carregando');
        b.textContent = txt;
        if (card) card.classList.remove('saindo');
        falhou(e);
      });
    });
    return b;
  }
  var ROTULOS = D.rotulos || {};
  var BUSCA = false;
  // Os três quadros da confirmação do rosto, cada um com o que foi pedido: a
  // prova de vida é de quem aprova (a AWS só compara o quadro de frente).
  function quadros(p) {
    var box = el('div', 'pd-quadros');
    var pedidos = ['frente'].concat(String(p.desafio || '').split('-'));
    pedidos.forEach(function (d, i) {
      var fig = el('figure');
      var img = el('img');
      img.alt = (i === 0 ? 'Foto de frente de ' : 'Foto ' + (i + 1) + ' de ') + p.nome;
      img.loading = 'lazy';
      img.src = '/api/acesso/selfie/' + encodeURIComponent(slug) + '/' + encodeURIComponent(p.id) + (i ? '?q=' + (i + 1) : '');
      img.addEventListener('error', function () { fig.remove(); });
      fig.appendChild(img);
      fig.appendChild(el('figcaption', '', i === 0 ? 'De frente' : 'Pedimos: ' + String(ROTULOS[d] || d).toLowerCase()));
      box.appendChild(fig);
    });
    return box;
  }
  // "Procurar nas fotos da festa": para o pedido que chegou sem a busca feita
  // ao enviar, ou sem resposta firme (cada toque é uma busca na AWS). A
  // resposta fica gravada no pedido.
  function presenca(p, info) {
    var c = p.conferencia;
    // Quando procurar (de novo): o servidor decide (podeProcurar), uma regra só.
    var deNovo = p.podeProcurar === true;
    if (c) {
      var t = c.presenca === 'saiu' ? ['pd-neutro', 'Saiu da busca pelo rosto: as fotos não são procuradas']
        : c.presenca === 'sem-indice' ? ['pd-neutro', 'As fotos da festa ainda não entraram na busca']
          : c.presenca === 'sem-rosto' ? ['pd-nao', 'A busca não achou rosto na foto de frente']
            : c.presenca ? ['pd-neutro', 'Não deu para procurar agora']
              : c.fotos > 0 ? ['pd-sim', 'Aparece em ' + plural(c.fotos, 'foto', 'fotos') + ' da festa' + (c.talvez ? ' (e talvez em mais ' + c.talvez + ')' : '')]
                : ['pd-nao', 'Nenhuma foto da festa com este rosto' + (c.talvez ? ' (talvez em ' + plural(c.talvez, 'foto', 'fotos') + ')' : '')];
      info.appendChild(el('span', 'pd-tag ' + t[0], t[1]));
    }
    if (BUSCA && deNovo) info.appendChild(botao(c ? 'Procurar de novo' : 'Procurar nas fotos da festa', 'pd-busca', function () { return api('/api/acesso/conferir', { id: p.id }); }));
  }
  function pendente(p, limite) {
    var card = el('article', 'pd-card');
    card.appendChild(quadros(p));
    var info = el('div', 'pd-info');
    info.appendChild(el('span', 'pd-nome', p.nome));
    info.appendChild(el('span', 'pd-tag ' + (p.naLista ? 'pd-sim' : 'pd-nao'), p.naLista ? 'Na lista: ' + p.naLista : 'Fora da lista'));
    presenca(p, info);
    if (p.recado) info.appendChild(el('span', '', '“' + p.recado + '”'));
    if (p.bloqueado) info.appendChild(el('span', 'pd-alerta', 'Este nome já tem ' + plural(p.aparelhosDoNome, 'aparelho', 'aparelhos') + ' (o limite é ' + limite + '). Para aprovar, libere um aparelho em "Quem já entrou".'));
    else if (p.aparelhosDoNome > 0) info.appendChild(el('span', 'pd-alerta', 'Este nome já tem ' + plural(p.aparelhosDoNome, 'aparelho aprovado', 'aparelhos aprovados') + '. Confira a selfie: pode ser outra pessoa.'));
    if (p.outrosPedidos > 0) info.appendChild(el('span', 'pd-alerta', 'Há mais ' + plural(p.outrosPedidos, 'pedido', 'pedidos') + ' com este nome esperando.'));
    info.appendChild(el('span', 'pd-meta', (p.aparelho || 'Aparelho') + ' · ' + quando(p.criadoEm)));
    var acoes = el('div', 'pd-acoes');
    var ok = botao('Aprovar', 'b1', function () { return api('/api/acesso/decidir', { id: p.id, decisao: 'aprovar' }); }, true);
    if (p.bloqueado) ok.disabled = true;
    acoes.appendChild(ok);
    acoes.appendChild(botao('Recusar', '', function () { return api('/api/acesso/decidir', { id: p.id, decisao: 'recusar' }); }, true));
    info.appendChild(acoes);
    card.appendChild(info);
    return card;
  }
  // Liberado sozinho (6.6.0): os quadros guardados para conferir.
  function liberado(p) {
    var card = el('article', 'pd-card');
    card.appendChild(quadros(p));
    var info = el('div', 'pd-info');
    info.appendChild(el('span', 'pd-nome', p.nome));
    var c = p.conferencia;
    if (c && c.fotos > 0) info.appendChild(el('span', 'pd-tag pd-sim', 'Aparece em ' + plural(c.fotos, 'foto', 'fotos') + ' da festa'));
    info.appendChild(el('span', 'pd-tag ' + (p.naLista ? 'pd-sim' : 'pd-nao'), p.naLista ? 'Na lista: ' + p.naLista : 'Fora da lista'));
    if (p.recado) info.appendChild(el('span', '', '“' + p.recado + '”'));
    info.appendChild(el('span', 'pd-meta', (p.aparelho || 'Aparelho') + ' · entrou ' + quando(p.decididoEm)));
    var acoes = el('div', 'pd-acoes');
    acoes.appendChild(botao('Está certo', 'b1', function () { return api('/api/acesso/conferido', { id: p.id }); }, true));
    acoes.appendChild(botao('Cancelar acesso', 'perigo', function () {
      if (!confirm('Tirar o acesso de ' + p.nome + '?')) return Promise.reject(new Error(''));
      return api('/api/acesso/cancelar', { pessoa: p.pessoa });
    }, true));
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
  var desenhado = '';
  // Refazer os cartões sem nada novo tirava o foco de quem usa teclado ou leitor
  // de tela e baixava de novo as fotos (no-store), a cada 30 s.
  function carrega(deNovo) {
    return fetch('/api/acesso/painel?slug=' + encodeURIComponent(slug), { credentials: 'same-origin' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Não deu para carregar.'); return j; }); })
      .then(function (j) {
        var igual = JSON.stringify(j);
        if (deNovo !== true && igual === desenhado) return;
        desenhado = igual;
        var pend = document.getElementById('pd-pendentes');
        var pess = document.getElementById('pd-pessoas');
        pend.replaceChildren();
        pess.replaceChildren();
        pend.removeAttribute('aria-busy');
        pess.removeAttribute('aria-busy');
        BUSCA = j.busca === true;
        document.getElementById('pd-pausa').hidden = !j.autoPausada;
        document.getElementById('pd-religar').hidden = !j.dono;
        j.pendentes.forEach(function (p) { pend.appendChild(pendente(p, j.limite)); });
        if (!j.pendentes.length) pend.appendChild(el('p', 'pd-vazio', 'Nenhum pedido esperando.'));
        var lib = document.getElementById('pd-liberados');
        lib.replaceChildren();
        (j.liberados || []).forEach(function (p) { lib.appendChild(liberado(p)); });
        document.getElementById('pd-liberados-box').hidden = !(j.liberados && j.liberados.length);
        document.getElementById('pd-tl').textContent = 'Liberados sozinhos (' + (j.liberados || []).length + ')';
        j.pessoas.forEach(function (p) { pess.appendChild(pessoa(p)); });
        if (!j.pessoas.length) pess.appendChild(el('p', 'pd-vazio', 'Ninguém entrou ainda.'));
        var aparelhos = j.pessoas.reduce(function (n, p) { return n + p.aparelhos.length; }, 0);
        document.getElementById('pd-resumo').textContent = plural(j.pendentes.length, 'pedido esperando', 'pedidos esperando') + ' · ' + plural(j.pessoas.length, 'pessoa', 'pessoas') + ' com acesso (' + plural(aparelhos, 'aparelho', 'aparelhos') + ')';
        document.getElementById('pd-t1').textContent = 'Esperando (' + j.pendentes.length + ')';
        document.getElementById('pd-t2').textContent = 'Quem já entrou (' + j.pessoas.length + ')';
        if (!listaCarregada) { document.getElementById('pd-lista').value = j.lista.join('\\n'); listaCarregada = true; }
        document.getElementById('pd-faltam-t').textContent = 'Ainda não pediram (' + j.naoPediram.length + ' da lista)';
        document.getElementById('pd-faltam').textContent = j.naoPediram.join(', ') || 'Todos da lista já pediram.';
      }).catch(function (e) {
        // A primeira carga falhou: os blocos de espera saem, a mensagem fica.
        ['pd-pendentes', 'pd-pessoas'].forEach(function (id) {
          var x = document.getElementById(id);
          if (x.getAttribute('aria-busy')) { x.replaceChildren(); x.removeAttribute('aria-busy'); }
        });
        if (document.getElementById('pd-resumo').textContent === 'Carregando…') document.getElementById('pd-resumo').textContent = '';
        falhou(e);
      });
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
  document.getElementById('pd-religar').addEventListener('click', function () {
    var b = this;
    b.disabled = true;
    api('/api/acesso/religar', {}).then(function () { b.disabled = false; return carrega(); }, function (e) { b.disabled = false; falhou(e); });
  });
  carrega();
  // Pedido novo chega sem recarregar: a cada 30 s, com a aba à vista.
  setInterval(function () { if (!document.hidden) carrega(); }, 30000);
})();`;
