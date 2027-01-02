// Páginas de ajuda do álbum (v3.9.0): /ajuda e /ajuda/<tema> no domínio do
// álbum ("entrenos2026.com/ajuda/rosto"); /galeria/<slug>/ajuda[/<tema>] no
// site. Mesmo portão da galeria (antes do lançamento, só quem tem a prévia).
//
// O texto de cada tema mora SÓ aqui: as telas do álbum linkam para cá em vez
// de repetir a explicação. Cada resposta descreve o que o código faz hoje
// (nomes de botão iguais aos da tela); mudou o comportamento, muda aqui.

import { SCRIPTS } from '../content/min.js';
import { escape, fontFaceAlbumCSS } from '../html.js';
import { marcaDoAlbum } from '../albuns.js';
import { CORES_DO_ALBUM, PAPEL_DO_ALBUM } from './album.js';
import { PALETA_ALBUM as P } from '../config.js';

/**
 * @typedef {{ p: string, r: string, abertura?: boolean, contas?: boolean }} Pergunta  r: HTML (só texto fixo daqui); abertura: só no álbum; contas: só com a prestação de contas publicada
 * @typedef {{ tema: string, titulo: string, resumo: string, perguntas: Pergunta[], so?: 'pix' }} Tema
 */

/** @type {Tema[]} */
export const TEMAS_DE_AJUDA = [
  {
    tema: 'rosto',
    titulo: 'Achar minhas fotos pelo rosto',
    resumo: 'Como funciona a busca pela selfie, o que é guardado e como sair dela.',
    perguntas: [
      { p: 'Como funciona?', r: 'Toque em <b>Achar minhas fotos pelo rosto</b>, tire uma selfie (ou escolha uma foto sua) e o álbum mostra as fotos em que você provavelmente aparece, separadas por evento.' },
      { p: 'A minha selfie fica guardada?', r: 'Não. Ela vai para a Amazon Rekognition, em São Paulo, só para a comparação, e nem o site nem a Amazon a guardam. Neste aparelho fica só a lista das fotos encontradas, para você voltar a ela depois em <b>Ver minhas fotos</b>.' },
      { p: 'Como tirar uma selfie que funciona bem?', r: 'De frente, com o rosto inteiro dentro do oval, olhando para a câmera. Luz de frente (janela ou lâmpada à sua frente, não atrás). Sem óculos escuros nem boné.' },
      { p: 'O que é "Talvez seja você"?', r: 'São fotos menos parecidas com a selfie: você de lado, de longe ou com pouca luz. Confira uma por uma.' },
      { p: 'Faltou foto minha. E agora?', r: 'A busca é aproximada: pode faltar foto e pode aparecer alguém parecido. Tente outra selfie e, para ter certeza, olhe o evento inteiro: na página do álbum, os eventos estão logo abaixo.' },
      { p: 'Chegaram fotos novas. Preciso buscar de novo?', r: 'Não. No aparelho em que você buscou, <b>Ver minhas fotos</b> confere sozinho as fotos que chegaram depois e marca as novas.' },
      { p: 'O que é a retrospectiva?', abertura: true, r: 'É a história das suas fotos no álbum: em quantas você aparece, onde tudo começou, o evento em que mais apareceu. Depois da busca, toque em <b>Ver a minha retrospectiva</b>. No fim dá para trocar as fotos e fazer um vídeo para os stories. Tudo é feito no seu aparelho: só sai dele se você compartilhar.' },
      { p: 'Posso fazer um cartão para os stories?', abertura: true, r: 'Sim. Depois da busca, toque em <b>Criar cartão para os stories</b>: o próprio celular monta uma imagem com as suas melhores fotos. Nada é enviado; ela só sai do aparelho se você compartilhar ou baixar.' },
      { p: 'Não quero aparecer na busca', r: 'Na página do álbum, toque em <b>Achar minhas fotos pelo rosto</b> e, no fim da janela, em <b>Não quero aparecer na busca</b>; depois mande uma selfie: o seu rosto sai do índice, inclusive das fotos que chegarem depois. As fotos continuam no álbum; para tirar uma foto, veja <a href="{base}/ajuda/remover">Tirar uma foto do álbum</a>.' },
    ],
  },
  {
    tema: 'baixar',
    titulo: 'Baixar e compartilhar fotos',
    resumo: 'Uma foto, várias ou o evento inteiro, e o link de uma foto.',
    perguntas: [
      { p: 'Como baixo uma foto?', r: 'Abra a foto e toque em <b>Baixar</b>: sai o arquivo original, na qualidade total da câmera (no iPhone, toque em <b>Salvar imagem</b> na janela que abrir). A foto entra no seu celular com a data do dia em que você baixou, no topo da galeria (a data original fica guardada no arquivo, como comentário). Quer a versão mais leve, para redes? Toque no ícone de baixar, no alto da tela.' },
      { p: 'E várias de uma vez?', r: 'Na grade, <b>segure uma foto</b> e arraste até a última, ou solte e toque nas outras. Aparece uma barra embaixo: toque em <b>Baixar</b>. No computador, arraste com o mouse. Para o evento inteiro, use <b>Baixar tudo</b>.' },
      { p: 'Apareceu "Você está na fila"', r: 'Muita gente está baixando ao mesmo tempo. O site tenta de novo sozinho: deixe a página aberta.' },
      { p: 'No iPhone, onde a foto vai parar?', r: 'Se ela for para o app Arquivos, abra a foto lá e toque em Compartilhar → <b>Salvar imagem</b> para mandá-la para o app Fotos.' },
      { p: 'Como mando uma foto para alguém?', r: 'Abra a foto e toque em <b>Compartilhar</b>. O link abre direto naquela foto, e no WhatsApp a prévia já mostra a própria foto.' },
      { p: 'Posso guardar as que gostei?', r: 'Toque no coração (<b>Favoritar</b>) nas fotos que você gostou, ou segure uma foto na grade para marcar várias. Depois dá para ver só as favoritas e mandar todas num link só. Elas ficam só neste aparelho, e no iPhone somem se você passar 7 dias sem abrir o site: para não perder, abra <b>Favoritas</b>, toque em <b>Compartilhar</b> e mande o link para você.' },
    ],
  },
  {
    tema: 'enviar',
    titulo: 'Mandar suas fotos',
    resumo: 'Como colocar as suas fotos no álbum da turma.',
    perguntas: [
      { p: 'Como mando as minhas fotos?', r: 'Na página do álbum, toque em <b>Mandar suas fotos</b> e siga o passo a passo. As fotos vão para a pasta da turma no Google Drive, e o álbum lê de lá.' },
      { p: 'Quanto tempo até aparecerem?', r: 'Em geral alguns minutos: o álbum confere a pasta sozinho. A busca pelo rosto passa a achar as fotos novas pouco depois. Em dias de muito envio, pode levar mais.' },
      { p: 'Posso mandar vídeos e Live Photos?', r: 'Pode. Vídeos aparecem com o botão de tocar, e Live Photos aparecem como foto.' },
      { p: 'Mandei uma foto por engano', r: 'Peça para tirá-la: veja <a href="{base}/ajuda/remover">Tirar uma foto do álbum</a>.' },
      { p: 'O que não mandar?', r: 'O álbum é da turma toda e tem menores de idade: nada que exponha ou constranja alguém. Fotos assim podem ser tiradas do álbum.' },
    ],
  },
  {
    tema: 'remover',
    titulo: 'Tirar uma foto do álbum',
    resumo: 'Como pedir para tirar uma foto e o que acontece depois.',
    perguntas: [
      { p: 'Como peço para tirar uma foto?', r: 'Abra a foto e toque em <b>Pedir remoção</b>, embaixo dela. Conte o motivo: o pedido vai direto para quem cuida do álbum.' },
      { p: 'A foto some na hora?', r: 'Não: quem cuida do álbum lê o pedido e tira a foto se for o caso. Quando ela sai, sai também das cópias do site.' },
      { p: 'Sou pai, mãe ou responsável', r: 'Ao pedir a remoção, marque <b>Sou responsável por um menor na foto</b>: esses pedidos vêm primeiro. O álbum não tem conta, conversa, comentário nem anúncio, mas quem tem o link vê as fotos, e as mandadas pela turma entram sem revisão prévia. O resumo está na <a href="https://fotos.lucafchala.com/privacidade#responsaveis">Política de Privacidade</a>.' },
      { p: 'Tiraram uma foto que eu mandei', r: 'Quem cuida do álbum decide cada caso. Se não concordar, escreva para <a href="mailto:privacidade@lucafchala.com">privacidade@lucafchala.com</a> dizendo o evento e qual era a foto: o caso é relido e você recebe a resposta em até 15 dias.' },
      { p: 'Quero só sair da busca pelo rosto', r: 'Isso é outra coisa: veja <a href="{base}/ajuda/rosto">Achar minhas fotos pelo rosto</a> → "Não quero aparecer na busca".' },
      { p: 'E os meus dados pessoais?', r: 'Para pedidos sobre seus dados (acesso, correção, exclusão), escreva para <a href="mailto:privacidade@lucafchala.com">privacidade@lucafchala.com</a>. Os detalhes estão na <a href="https://fotos.lucafchala.com/privacidade">Política de Privacidade</a>.' },
    ],
  },
  {
    tema: 'navegar',
    titulo: 'Andar pelo álbum',
    resumo: 'Eventos, tamanho das fotos, busca por palavra, tela cheia e o álbum na tela inicial.',
    perguntas: [
      { p: 'Como acho um evento?', r: 'Na página do álbum, role a tela: os eventos vêm logo abaixo, em ordem de data. Dentro de um evento, as setas levam ao anterior e ao próximo.' },
      { p: 'Dá para procurar por número de camisa ou palavra?', r: 'Sim: use <b>Procurar nas fotos</b> e digite uma coisa (palco, bolo, bola). Número de camisa e palavra de faixa também valem, mas só foram lidos em parte das fotos.' },
      { p: 'Dá para ver mais fotos de uma vez?', r: 'Dá. Na grade, <b>junte dois dedos</b>: aparecem duas, três ou cinco fotos por linha. Abra os dedos para elas crescerem de novo. O botão <b>Tamanho</b>, no alto, faz o mesmo. Num evento longo, ao rolar aparece uma alça na lateral: arraste para ir direto à hora que você quer.' },
      { p: 'Como vejo em tela cheia?', r: 'Toque na foto. Deslize para os lados para passar as fotos. Para dar zoom, faça pinça (no computador, clique na foto). Tocar duas vezes marca como favorita.' },
      { p: 'Como coloco o álbum na tela inicial?', r: 'No iPhone: no Safari, toque em Compartilhar → <b>Adicionar à Tela de Início</b>. No Android: no menu do navegador (⋮), <b>Adicionar à tela inicial</b>.' },
      { p: 'Como recebo aviso de foto nova?', r: 'Toque em <b>Avisar quando chegar foto nova</b> e permita as notificações. No iPhone, o aviso só funciona com o álbum na tela de início. Chega no máximo um aviso a cada 3 horas.' },
    ],
  },
  {
    tema: 'apoiar',
    titulo: 'Apoiar o álbum',
    resumo: 'Como ajudar a manter o álbum no ar.',
    so: 'pix',
    perguntas: [
      { p: 'O álbum custa alguma coisa?', r: 'O álbum é de graça para quem vê. Manter no ar tem custos: o servidor, a busca pelo rosto, o domínio e as ferramentas usadas para fazer o site.' },
      { p: 'Como ajudo?', r: 'Se quiser contribuir, o Pix está no fim da página do álbum, em <a href="{raiz}#al-apoio-t">Gostou do álbum?</a>. Qualquer valor ajuda, e não é obrigatório.' },
      { p: 'Para onde vai o dinheiro?', r: 'Cada gasto está na <a href="/contas">prestação de contas</a>, com o total recebido e o que sobrou. As doações aparecem somadas, sem nomes.', contas: true },
    ],
  },
  {
    tema: 'contato',
    titulo: 'Falar com a gente',
    resumo: 'Erro no site, reclamação ou sugestão.',
    perguntas: [
      { p: 'Achei um erro no site', r: 'Conte pelo <a href="https://fotos.lucafchala.com/suporte">formulário de suporte</a>: o que você tentou fazer, o que aconteceu e em qual aparelho (iPhone, Android, computador).' },
      { p: 'Tenho uma reclamação ou sugestão', r: 'Use o mesmo <a href="https://fotos.lucafchala.com/suporte">formulário de suporte</a>. Toda mensagem é lida.' },
      { p: 'É sobre uma foto específica', r: 'Abra a foto e toque em <b>Pedir remoção</b>, que já leva junto qual é a foto. Veja <a href="{base}/ajuda/remover">Tirar uma foto do álbum</a>.' },
    ],
  },
];

/**
 * Os temas que valem para este álbum (o de apoio só com Pix cadastrado).
 * @param {{ pixChave?: unknown, galeriaAbertura?: unknown }} event
 * @param {boolean} [contas] a prestação de contas está publicada
 */
export function temasDoAlbum(event, contas = false) {
  const temPix = typeof event.pixChave === 'string' && event.pixChave.trim() !== '';
  const emAlbum = !!String(event.galeriaAbertura || '').trim();
  return TEMAS_DE_AJUDA.filter(t => t.so !== 'pix' || temPix)
    // "abertura": só vale no álbum (o cartão para os stories só existe nele).
    .map(t => ({ ...t, perguntas: t.perguntas.filter(q => (!q.abertura || emAlbum) && (!q.contas || contas)) }));
}

const CSS = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
[hidden]{display:none!important}
:root{color-scheme:dark}
body{background:var(--bg);color:var(--txt);font-family:'Open Sans',sans-serif;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;min-height:100vh;line-height:1.55}
a{color:var(--sol);text-decoration:underline;text-decoration-color:currentColor;text-decoration-thickness:1px;text-underline-offset:3px}
@media (hover:hover){a:hover{text-decoration-color:currentColor}}
::selection{background:var(--sol);color:#141a33}
:focus-visible{outline:2px solid var(--sol);outline-offset:3px}
.aj{max-width:720px;margin:0 auto;padding:1.5rem var(--pad) 4rem}
.aj-volta{display:inline-flex;align-items:center;min-height:44px;color:var(--txt2);text-decoration:none;font-size:.9375rem}
.aj-kick{display:block;margin-top:1rem;font-size:.9375rem;font-weight:600;color:var(--sol)}
h1{font-weight:600;letter-spacing:-.025em;line-height:1.1;font-size:clamp(1.875rem,6vw,2.5rem);margin-top:.5rem;overflow-wrap:anywhere;text-wrap:balance}
h1::after{content:"";display:block;width:3rem;height:2px;margin-top:.75rem;background:var(--sol)}
.aj-sub{color:var(--txt2);margin-top:1rem}
.aj-busca{margin-top:1.5rem}
.aj-rot{margin:0 0 .5rem}
.aj-busca .aj-kick{margin-top:0}
.aj-busca input{width:100%;min-height:48px;padding:0 1rem;border-radius:999px;border:1px solid rgba(240,235,229,.24);background:var(--card);color:var(--txt);font:inherit;font-size:16px}
.aj-temas{list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,200px),1fr));gap:.75rem;margin-top:1.5rem}
.aj-temas a{display:block;height:100%;padding:1rem;border:1px solid var(--borda);border-radius:14px;background:var(--card);color:var(--txt);text-decoration:none;transition:border-color .15s cubic-bezier(.22,1,.36,1)}
@media (hover:hover){.aj-temas a:hover{border-color:rgba(240,235,229,.4)}}
.aj-temas a b{display:block;font-weight:600}
.aj-temas a span{display:block;font-size:.8125rem;color:var(--mudo);margin-top:.25rem}
.aj-temas a[aria-current="page"]{border-color:var(--sol);background:var(--card2,#1c1c1c)}
.aj-sec{margin-top:2.5rem}
.aj-sec h2{font-size:1.25rem;font-weight:600}
.aj-sec h2 a{color:inherit;text-decoration:none;display:inline-flex;align-items:center;min-height:44px}
details{border-bottom:1px solid var(--borda)}
summary{cursor:pointer;min-height:48px;display:flex;align-items:center;padding:.5rem 0;font-weight:600;list-style:none}
summary::-webkit-details-marker{display:none}
summary::after{content:"+";margin-left:auto;padding-left:1rem;color:var(--sol);font-weight:400;font-size:1.25rem}
details[open] summary::after{content:"–"}
details div{padding:0 0 1rem;color:var(--txt2)}
details div a,.aj-nada a,p.aj-fim a{display:inline-block;padding:.75rem 0;line-height:1.5}
details b{color:var(--txt);font-weight:600}
.aj-nada{margin-top:1.5rem;color:var(--mudo)}
.aj-fim{margin-top:2.5rem;padding-top:1.25rem;border-top:1px solid var(--borda);color:var(--mudo);font-size:.9rem}
@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
`;

// O filtro "Qual é a sua dúvida?": esconde as perguntas que não têm as
// palavras digitadas (sem acento, sem maiúscula). Sem servidor, sem innerHTML.
const SCRIPT = `(function () {
  var campo = document.getElementById('aj-q');
  if (!campo) return;
  var itens = Array.prototype.slice.call(document.querySelectorAll('details[data-q]'));
  var secoes = Array.prototype.slice.call(document.querySelectorAll('.aj-sec'));
  var nada = document.getElementById('aj-nada');
  var cartoes = document.querySelector('.aj-temas');
  // Quem entende erro de digitação e pergunta inteira (src/navegador/busca.js) vem no
  // primeiro toque; até lá, todas as palavras têm de aparecer.
  var busca = null, pedida = false;
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, ''); }
  function traz() {
    if (pedida) return;
    pedida = true;
    var s = document.createElement('script');
    s.src = '${SCRIPTS.busca.path}';
    s.onload = function () { busca = window.fotosBusca(itens.map(function (d) { return d.getAttribute('data-q'); })); filtra(); };
    s.onerror = function () { pedida = false; s.remove(); };
    document.head.appendChild(s);
  }
  function filtra() {
    var termos = norm(campo.value).split(' ').filter(Boolean);
    var achou = busca && termos.length ? busca(campo.value).achou : itens.map(function (d) { return termos.every(function (t) { return d.getAttribute('data-q').indexOf(t) >= 0; }); });
    var algum = false;
    itens.forEach(function (d, i) {
      d.hidden = !achou[i];
      d.open = achou[i] && termos.length > 0;
      if (achou[i]) algum = true;
    });
    secoes.forEach(function (s) { s.hidden = !s.querySelector('details:not([hidden])'); });
    if (cartoes) cartoes.hidden = termos.length > 0;
    nada.hidden = algum;
  }
  campo.addEventListener('focus', traz);
  campo.addEventListener('input', function () { traz(); filtra(); });
})();`;

/** @param {string} s */
function semAcento(s) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/<[^>]+>/g, ' ');
}

/**
 * @param {{
 *   event: { slug?: string, title?: string, pixChave?: unknown },
 *   tema: string, base: string, nonce: string, contas?: boolean,
 * }} p  tema '' = todos; base: '' no domínio do álbum, '/galeria/<slug>' no site
 * @returns {string | null} null = tema que não existe neste álbum
 */
export function ajudaHTML({ event, tema, base, nonce, contas = false }) {
  const temas = temasDoAlbum(event, contas);
  const atual = tema ? temas.find(t => t.tema === tema) : null;
  if (tema && !atual) return null;
  const titulo = String(event.title || 'Álbum');
  const raiz = base || '/';
  const marca = marcaDoAlbum(String(event.slug || ''));
  const mostrar = atual ? [atual] : temas;
  /** @param {string} r */
  const resposta = r => r.replaceAll('{base}', base).replaceAll('{raiz}', raiz);
  const secoes = mostrar.map(t => `
    <section class="aj-sec" id="${t.tema}" aria-labelledby="aj-${t.tema}">
      ${atual ? '' : `<h2 id="aj-${t.tema}"><a href="${base}/ajuda/${t.tema}">${escape(t.titulo)}</a></h2>`}
      ${t.perguntas.map(q => `<details data-q="${escape(semAcento(`${q.p} ${q.r} ${t.titulo}`))}"${atual ? ' open' : ''}><summary>${escape(q.p)}</summary><div>${resposta(q.r)}</div></details>`).join('\n      ')}
    </section>`).join('');
  const lista = temas.map(t => `<li><a href="${base}/ajuda/${t.tema}"${atual && t.tema === atual.tema ? ' aria-current="page"' : ''}><b>${escape(t.titulo)}</b><span>${escape(t.resumo)}</span></a></li>`).join('');
  const tituloPagina = atual ? `${atual.titulo} · Ajuda · ${titulo}` : `Ajuda · ${titulo}`;
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <meta name="theme-color" content="${P.bg}">
  <meta name="color-scheme" content="dark">
  <title>${escape(tituloPagina)}</title>
  <meta name="description" content="${escape(atual ? atual.resumo : `Como usar o álbum ${titulo}: busca pelo rosto, baixar, mandar fotos, tirar uma foto e mais.`)}">
  <link rel="icon" type="image/svg+xml" href="${marca ? marca.icone : '/icon.svg'}">
  <style>${fontFaceAlbumCSS()}${CORES_DO_ALBUM}${CSS}${PAPEL_DO_ALBUM}</style>
</head>
<body>
  <main class="aj">
    <a class="aj-volta" href="${atual ? `${base}/ajuda` : escape(raiz)}">← ${atual ? 'Todas as dúvidas' : `Voltar ao álbum`}</a>
    <span class="aj-kick">Ajuda · ${escape(titulo)}</span>
    <h1>${escape(atual ? atual.titulo : 'Como usar o álbum')}</h1>
    <p class="aj-sub">${escape(atual ? atual.resumo : 'Toque numa dúvida para ver a resposta.')}</p>
    ${atual ? '' : `<div class="aj-busca"><label for="aj-q" class="aj-kick aj-rot">Qual é a sua dúvida?</label><input id="aj-q" type="search" placeholder="Buscar" autocomplete="off" enterkeyhint="search"></div>
    <ul class="aj-temas">${lista}</ul>`}
    ${secoes}
    <p class="aj-nada" id="aj-nada" hidden>Nada com essas palavras. Tente outras, ou <a href="https://fotos.lucafchala.com/suporte">fale com a gente</a>.</p>
    ${atual ? `<nav class="aj-fim" aria-label="Outras dúvidas"><p>Outras dúvidas:</p><ul class="aj-temas">${lista}</ul></nav>` : `<p class="aj-fim">Não achou? <a href="${base}/ajuda/contato">Fale com a gente</a>.</p>`}
  </main>
  ${atual ? '' : `<script nonce="${nonce}">${SCRIPT}</script>`}
</body>
</html>`;
}
