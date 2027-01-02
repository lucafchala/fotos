// A página do mosaico da turma: o visitante vê e dá zoom (src/navegador/mosaico/ver.js); o dono, na
// mesma página, monta, publica e tira do ar (src/navegador/mosaico/monta.js).

import { marcaDoAlbum } from '../albuns.js';
import { PALETA_ALBUM as P, ROSTO_LIMIAR } from '../config.js';
import { SCRIPTS } from '../content/min.js';
import { socialMetaHTML } from '../cartao.js';
import { escape, fontFaceAlbumCSS, fontFaceCSS, jsonParaScript, navegacaoFluidaHTML } from '../html.js';
import { icone } from './icone.js';

/** @param {number} n */
const num = n => n.toLocaleString('pt-BR');

const CSS = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
[hidden]{display:none!important}
:root{color-scheme:dark;--sol:${P.sol};--txt:${P.txt};--txt2:${P.txt2};--card:${P.card};--borda:${P.borda};--pad:max(14px,env(safe-area-inset-left))}
html,body{height:100%}
body{background:#050505;color:var(--txt);font-family:'Open Sans','Inter',system-ui,sans-serif;line-height:1.45;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%}
body.ms-vendo{overflow:hidden;position:fixed;inset:0}
a{color:inherit}
:focus-visible{outline:2px solid var(--sol);outline-offset:2px}
#ms{position:absolute;inset:0;touch-action:none;outline-offset:-3px}
#ms .ms-perto{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.ms-topo{position:absolute;z-index:3;left:0;right:0;top:0;padding:max(8px,env(safe-area-inset-top)) var(--pad) 48px;background:linear-gradient(rgba(5,5,5,.9),rgba(5,5,5,.78) 55%,rgba(5,5,5,0));pointer-events:none}
.ms-topo a{pointer-events:auto}
.ms-volta{display:inline-flex;align-items:center;gap:.3rem;min-height:44px;font-size:.9rem;color:var(--txt2);text-decoration:none}
.ms-volta svg{width:18px;height:18px}
.ms-topo h1{font-size:clamp(1.15rem,4.6vw,1.6rem);font-weight:600;letter-spacing:-.015em;line-height:1.2;text-wrap:balance}
.ms-topo p{max-width:34rem;margin-top:.25rem;color:var(--txt2);font-size:.875rem;transition:opacity .3s}
/* De perto, o texto sai da frente das fotos. */
.ms-perto-agora .ms-topo p{opacity:0}
.ms-botoes{position:absolute;z-index:3;right:var(--pad);bottom:calc(14px + env(safe-area-inset-bottom));display:flex;align-items:center;gap:8px}
.ms-b{display:inline-flex;align-items:center;justify-content:center;gap:.45rem;min-width:46px;min-height:46px;padding:0 .9rem;border:1px solid rgba(255,255,255,.16);border-radius:999px;background:rgba(18,18,18,.82);color:var(--txt);font:inherit;font-size:.9rem;font-weight:600;text-decoration:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.ms-b svg{width:20px;height:20px;flex:none}
.ms-b.so{padding:0}
.ms-b:active{transform:scale(.96)}
.ms-b.sol{background:var(--sol);border-color:var(--sol);color:#141a33}
@media (hover:hover){.ms-b:not(.sol):hover{background:#2a2a2a}}
.ms-foto{position:absolute;z-index:4;left:0;right:0;width:fit-content;margin-inline:auto;bottom:calc(72px + env(safe-area-inset-bottom));display:flex;align-items:center;gap:.8rem;max-width:calc(100vw - 24px);padding:.5rem .5rem .5rem 1.1rem;border-radius:999px;background:rgba(18,18,18,.92);border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 36px rgba(0,0,0,.5);font-size:.92rem;animation:ms-sobe .2s ease-out}
.ms-foto b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.ms-foto .ms-b{flex:none}
@keyframes ms-sobe{from{opacity:0;transform:translateY(10px)}}
.ms-aviso{position:absolute;z-index:5;left:50%;top:50%;transform:translate(-50%,-50%);max-width:min(26rem,86vw);padding:.7rem 1.1rem;border-radius:14px;background:rgba(18,18,18,.92);text-align:center;font-size:.92rem;pointer-events:none}
.ms-dono{position:absolute;z-index:3;left:var(--pad);bottom:calc(14px + env(safe-area-inset-bottom));display:flex;flex-wrap:wrap;gap:8px;max-width:calc(100% - 220px)}
@media (max-width:760px){.ms-dono{bottom:calc(70px + env(safe-area-inset-bottom));max-width:calc(100% - 2 * var(--pad))}}
/* ---- Montar (só o dono) ---- */
.mt{max-width:60rem;margin:0 auto;padding:clamp(1.25rem,5vw,3rem) var(--pad) 4rem}
.mt h1{font-size:clamp(1.6rem,5vw,2.2rem);font-weight:600;letter-spacing:-.02em;line-height:1.15}
.mt>p,.mt-dica{max-width:42rem;margin-top:.6rem;color:var(--txt2)}
.mt-escolhe{position:relative;display:inline-flex;margin-top:1.4rem;cursor:pointer}
.mt-escolhe input{position:absolute;inset:0;opacity:0;cursor:pointer;font-size:16px}
.mt-escolhe:focus-within .ms-b{outline:2px solid var(--sol);outline-offset:2px}
.mt-par{display:grid;gap:12px;margin-top:1.4rem;grid-template-columns:minmax(0,1fr)}
@media (min-width:800px){.mt-par{grid-template-columns:minmax(0,1fr) minmax(0,2.4fr)}}
.mt-par figure{min-width:0}
.mt-par figcaption{margin-bottom:.4rem;font-size:.85rem;color:var(--txt2)}
.mt-par canvas,.mt-par img{display:block;width:100%;height:auto;border-radius:10px;background:#111}
.mt-acoes{display:flex;flex-wrap:wrap;gap:10px;margin-top:1.2rem}
.mt-msg{min-height:1.5em;margin-top:1rem;color:var(--txt)}
.mt progress{width:min(28rem,100%);height:8px;margin-top:.6rem;accent-color:var(--sol)}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}`;

/**
 * @param {{
 *   event: import('../tipos.js').Evento,
 *   mosaico: (import('../mosaico.js').Info & { eventos: [string, string][], fora: string[] }) | null,
 *   base: string, dono: boolean, rosto: boolean, nonce: string, origem: string,
 * }} p `base`: '' no domínio do álbum, '/galeria/<slug>' no site; `rosto`: a busca pelo rosto vale para quem abriu
 */
export function mosaicoHTML({ event, mosaico: m, base, dono, rosto, nonce, origem }) {
  const slug = String(event.slug), album = String(event.title || 'Álbum'), marca = marcaDoAlbum(slug), aqui = `${base}/mosaico`;
  const celas = m ? m.colunas * m.linhas : 0;
  const frase = !m ? '' : m.fotos === celas ? `${num(celas)} fotos do álbum formam esta, sem repetir nenhuma. Dê zoom até se achar.` : `${num(m.fotos)} fotos do álbum formam esta. Dê zoom até se achar.`;
  const dados = m ? { base: `${aqui}/${m.v}`, album: base || '/', slug, colunas: m.colunas, linhas: m.linhas, eventos: m.eventos, fora: m.fora, certo: ROSTO_LIMIAR } : null;
  const doDono = { slug, album, tem: !!m, voltar: base || '/' };
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta name="robots" content="noindex,nofollow">
  <meta name="theme-color" content="#050505">
  <link rel="icon" type="image/svg+xml" href="${marca ? marca.icone : '/icon.svg'}">
  <title>Mosaico da turma · ${escape(album)}</title>
  ${m ? socialMetaHTML({ title: `Mosaico da turma · ${album}`, description: frase, url: `${origem}${aqui}`, image: `${origem}${aqui}/${m.v}/cartao`, imageAlt: 'A foto da turma, feita com as fotos do álbum', imageWidth: 1200, imageHeight: 630, ...(marca ? { siteName: marca.siteName } : {}) }) : ''}
  <style>${marca ? fontFaceAlbumCSS() : fontFaceCSS()}${CSS}</style>
  ${navegacaoFluidaHTML(nonce, new URL(origem).hostname)}
</head>
<body${m ? ' class="ms-vendo"' : ''}>
  ${m ? `<div id="ms-pagina">
    <header class="ms-topo">
      <a class="ms-volta" href="${escape(base || '/')}">${icone('chevronLeft')}${escape(album)}</a>
      <h1>Mosaico da turma</h1>
      <p>${escape(frase)}</p>
    </header>
    <main id="ms" aria-label="A foto da turma, feita com as fotos do álbum: aproxime para ver cada uma"><noscript><img src="${escape(`${aqui}/${m.v}/cartao`)}" alt="A foto da turma, feita com as fotos do álbum" width="1200" height="630" style="width:100%;height:100%;object-fit:contain"></noscript></main>
    <p class="ms-aviso" id="ms-aviso" role="status" hidden></p>
    <div class="ms-foto" id="ms-foto" aria-live="polite" hidden><b></b><a class="ms-b sol" href="${escape(base || '/')}">Ver no evento</a></div>
    <div class="ms-botoes">
      <button type="button" class="ms-b" id="ms-eu" hidden>${icone('scanFace')}<span>Me achar</span></button>${rosto ? `
      <a class="ms-b" id="ms-busca" href="${escape(base || '/')}#rosto">${icone('scanFace')}<span>Me achar</span></a>` : ''}
      <button type="button" class="ms-b so" data-ms="menos" aria-label="Afastar">${icone('zoomOut')}</button>
      <button type="button" class="ms-b so" data-ms="mais" aria-label="Aproximar">${icone('zoomIn')}</button>
      <button type="button" class="ms-b so" data-ms="tudo" aria-label="Ver o mosaico inteiro">${icone('minimize')}</button>
    </div>
    ${dono ? '<div class="ms-dono"><button type="button" class="ms-b" data-mt="refaz">Montar de novo</button><button type="button" class="ms-b" data-mt="imprime">Baixar para imprimir</button><button type="button" class="ms-b" data-mt="tira">Tirar do ar</button></div>' : ''}
  </div>
  <script type="application/json" id="ms-dados" nonce="${nonce}">${jsonParaScript(dados)}</script>
  <script src="${SCRIPTS.mosaico.path}" nonce="${nonce}" defer></script>` : ''}
  ${dono ? `<section class="mt" id="mt"${m ? ' hidden' : ''} aria-labelledby="mt-t">
    <a class="ms-volta" href="${escape(base || '/')}">${icone('chevronLeft')}${escape(album)}</a>
    <h1 id="mt-t">Montar o mosaico da turma</h1>
    <p>Escolha a foto da turma. Deitada, com as pessoas grandes e o fundo simples, ela aparece melhor de longe. Nada vai ao ar antes de você publicar.</p>
    <label class="mt-escolhe"><span class="ms-b sol">${icone('image')}<span id="mt-rotulo">Escolher a foto da turma</span></span><input type="file" id="mt-arquivo" accept="image/*"></label>
    <div class="mt-par" id="mt-par" hidden>
      <figure><figcaption>A foto</figcaption><img id="mt-alvo" alt="A foto da turma que você escolheu"></figure>
      <figure><figcaption id="mt-conta">O mosaico</figcaption><canvas id="mt-tela" width="1152" height="768"></canvas></figure>
    </div>
    <div class="mt-acoes" id="mt-acoes" hidden>
      <button type="button" class="ms-b sol" data-mt="publica">Publicar no álbum</button>
      <button type="button" class="ms-b" data-mt="outra">Encaixar de outro jeito</button>
    </div>
    <p class="mt-msg" id="mt-msg" role="status"></p>
    <progress id="mt-barra" max="1" value="0" hidden></progress>
  </section>
  <script type="application/json" id="mt-dados" nonce="${nonce}">${jsonParaScript(doDono)}</script>
  <script src="${SCRIPTS.monta.path}" nonce="${nonce}" defer></script>` : ''}
</body>
</html>`;
}
