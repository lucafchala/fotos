// A tela de espera de um projeto com lançamento marcado (v6.8): antes da hora,
// quem abre a página do projeto (/<slug>) ou a galeria (/galeria/<slug>) vê
// esta tela, para QUALQUER projeto — título, a capa com um véu, a contagem
// regressiva, a data por extenso (horário de Brasília), "Adicionar à agenda"
// (.ics gerado aqui, no Worker) e "Copiar link".
//
// Quem decide é o SERVIDOR, a cada pedido, pelo relógio dele
// (`aguardandoLancamento`): o script só desenha o relógio e, em zero, recarrega
// — o servidor então devolve a página de verdade, ou, se o relógio do aparelho
// estiver adiantado, a espera de novo. Nada é liberado no cliente.
//
// A data só aparece com "Mostrar contagem" ligado (a mesma regra do domínio do
// álbum, src/ui/em-breve.js): desligado, a tela é a mesma, sem relógio, sem
// data e sem agenda. O álbum com domínio próprio e o projeto com texto de
// abertura (Entre Nós) já têm a tela deles e ficam de fora.

import { escape, fontFaceCSS, fontPreloadHTML, photoPreconnectHTML } from '../html.js';
import { albumLancado, albumSurpresa } from '../albuns.js';
import { exigeAprovacao } from '../termos.js';
import { safeUrl, sizedDriveThumb, driveSrcset } from '../urls.js';
import { comCapasVisiveis } from '../drive.js';

const FUSO = 'America/Sao_Paulo';

/**
 * O ISO do lançamento marcado quando o projeto AINDA ESPERA por ele; senão ''.
 * Espera: data válida no futuro e o projeto ainda não aberto ao público e
 * listado (albumLancado). Quem já está no ar com uma data futura esquecida no
 * painel não some por isso. Não decide quem é dono, prévia ou editora: isso é
 * do roteador (src/index.js).
 * @param {import('../tipos.js').Evento | undefined | null} e
 * @param {number} [agora]
 * @returns {string}
 */
export function aguardandoLancamento(e, agora = Date.now()) {
  if (!e || typeof e.lancarEm !== 'string' || !e.lancarEm) return '';
  const t = Date.parse(e.lancarEm);
  if (!Number.isFinite(t) || t <= agora) return '';
  if (albumLancado(e) || albumSurpresa(e) || exigeAprovacao(e)) return '';
  return new Date(t).toISOString();
}

/**
 * "sábado, 20 de dezembro de 2026, às 20h" (ou "às 20h30"), em Brasília.
 * @param {string} iso
 */
export function dataPorExtenso(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return `${p.weekday}, ${p.day} de ${p.month} de ${p.year}, às ${Number(p.hour)}h${p.minute === '00' ? '' : p.minute}`;
}

// ---- O arquivo de agenda (.ics, RFC 5545) ----------------------------------

/** @param {string} s */
const escIcs = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** @param {number} t */
const utcIcs = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

/**
 * Dobra a linha em 75 octetos (CRLF + espaço), sem cortar um caractere no meio.
 * @param {string} linha
 */
function dobra(linha) {
  const enc = new TextEncoder();
  const partes = [];
  let atual = '';
  let bytes = 0;
  let limite = 75;
  for (const ch of linha) {
    const n = enc.encode(ch).length;
    if (bytes + n > limite) { partes.push(atual); atual = ' '; bytes = 1; limite = 75; }
    atual += ch;
    bytes += n;
  }
  partes.push(atual);
  return partes.join('\r\n');
}

/**
 * O .ics do lançamento: um evento de 30 minutos na hora marcada, com aviso 15
 * minutos antes. Sem dado do visitante; o UID é estável (agendar duas vezes
 * atualiza em vez de duplicar).
 * @param {{ slug?: string, title?: string }} e
 * @param {string} iso o lançamento
 * @param {string} link endereço da página do projeto
 * @param {number} [agora]
 */
export function lancamentoICS(e, iso, link, agora = Date.now()) {
  const ini = Date.parse(iso);
  const titulo = String(e.title || e.slug || '');
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//fotos.lucafchala.com//Lancamento//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:lancamento-${e.slug || ""}@fotos.lucafchala.com`,
    `DTSTAMP:${utcIcs(agora)}`,
    `DTSTART:${utcIcs(ini)}`,
    `DTEND:${utcIcs(ini + 30 * 60000)}`,
    `SUMMARY:${escIcs(`Fotos: ${titulo}`)}`,
    `DESCRIPTION:${escIcs(`As fotos de ${titulo} chegam neste horário. ${link}`)}`,
    `URL:${escIcs(link)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escIcs(`As fotos de ${titulo} chegam em 15 minutos`)}`,
    'TRIGGER:-PT15M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return linhas.map(dobra).join('\r\n') + '\r\n';
}

/** O nome do arquivo .ics (só letras, dígitos e hífen: o slug já é assim). @param {string} slug */
export const nomeDoICS = slug => `${String(slug).replace(/[^a-z0-9-]/g, '')}-lancamento.ics`;

// ---- A página --------------------------------------------------------------

/** "faltam 2 dias, 3 horas e 5 minutos" (a frase que o leitor de tela recebe). @param {number} ms */
export function faltaPorExtenso(ms) {
  const m = Math.max(0, Math.floor(ms / 60000));
  const d = Math.floor(m / 1440);
  const h = Math.floor(m / 60) % 24;
  const mi = m % 60;
  /** @type {string[]} */
  const p = [];
  if (d) p.push(`${d} ${d === 1 ? 'dia' : 'dias'}`);
  if (h) p.push(`${h} ${h === 1 ? 'hora' : 'horas'}`);
  if (mi || !p.length) p.push(`${mi} ${mi === 1 ? 'minuto' : 'minutos'}`);
  return `Faltam ${p.length > 1 ? `${p.slice(0, -1).join(', ')} e ${p[p.length - 1]}` : p[0]}.`;
}

/**
 * @param {import('../tipos.js').Evento} registro
 * @param {{ nonce: string, ate: string, agora?: number, linkICS?: string, ogImage?: string }} p
 *   `ate`: o ISO do lançamento; `linkICS` e a data só com "Mostrar contagem".
 */
export function esperaHTML(registro, { nonce, ate, agora = Date.now(), linkICS = '', ogImage = '' }) {
  const event = comCapasVisiveis(registro);
  const titulo = String(event.title || event.slug);
  const comRelogio = event.lancarContagem === true;
  const t = Date.parse(ate);
  const falta = Math.max(0, t - agora);
  const s = Math.floor(falta / 1000);
  const v = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
  const dois = (/** @type {number} */ n) => String(n).padStart(2, '0');
  const capaBruta = safeUrl(event.thumbnailUrl) || (Array.isArray(event.photos) ? event.photos.map(safeUrl).find(Boolean) : '') || '';
  const srcset = capaBruta ? driveSrcset(capaBruta, [480, 800, 1200]) : '';
  const capa = capaBruta
    ? `<div class="capa" aria-hidden="true"><img src="${escape(sizedDriveThumb(capaBruta, 800))}"${srcset ? ` srcset="${escape(srcset)}" sizes="(min-width:700px) 34rem, 92vw"` : ''} alt="" fetchpriority="high" decoding="async"></div>`
    : '<div class="capa capa-vazia" aria-hidden="true"></div>';
  const fundo = capaBruta ? `<div class="fundo" aria-hidden="true"><img src="${escape(sizedDriveThumb(capaBruta, 480))}" alt="" decoding="async"></div>` : '';
  const descricao = comRelogio
    ? `As fotos chegam ${dataPorExtenso(ate)} (horário de Brasília).`
    : 'As fotos deste projeto estão chegando. Volte em breve.';
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="color-scheme" content="dark light">
<title>${escape(titulo)} · em breve</title>
<link rel="icon" type="image/svg+xml" href="/icon.svg">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.json">
${fontPreloadHTML()}
${capaBruta ? photoPreconnectHTML() : ''}
<meta property="og:type" content="website">
<meta property="og:title" content="${escape(titulo)} · em breve">
<meta property="og:description" content="${escape(descricao)}">
${ogImage ? `<meta property="og:image" content="${escape(ogImage)}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:card" content="summary_large_image">` : ''}
<style>
${fontFaceCSS()}
:root{--bg:#0a0a0a;--card:#141414;--borda:#3a3a3a;--texto:#f0ebe5;--texto2:#c4bfb8;--suave:#a3a09b;--acento:#d4b070;--cta:#c0a060;--cta-texto:#0a0a0a;--veu:rgba(10,10,10,.55);--ease:cubic-bezier(.22,1,.36,1);color-scheme:dark}
@media (prefers-color-scheme:light){:root{--bg:#f0ece8;--card:#fff;--borda:#c8c2ba;--texto:#1a1715;--texto2:#3f3b38;--suave:#5d5752;--acento:#7a561c;--cta:#7a561c;--cta-texto:#fffdf9;--veu:rgba(240,236,232,.45);color-scheme:light}}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html{-webkit-text-size-adjust:100%}
body{font-family:'Inter',system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--texto);min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:max(1.25rem,env(safe-area-inset-top)) 1.25rem max(1.25rem,env(safe-area-inset-bottom));position:relative;overflow-x:hidden;-webkit-font-smoothing:antialiased}
.fundo{position:fixed;inset:-4rem;z-index:0;pointer-events:none;overflow:hidden}
.fundo img{width:100%;height:100%;object-fit:cover;filter:blur(48px) saturate(1.2);opacity:.28;transform:scale(1.15)}
.fundo::after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at 50% 35%,transparent 0,var(--bg) 78%)}
main{position:relative;z-index:1;width:100%;max-width:34rem;text-align:center;animation:entra .6s var(--ease) both}
@keyframes entra{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
.capa{position:relative;aspect-ratio:16/10;border-radius:20px;overflow:hidden;background:var(--card);border:1px solid var(--borda);box-shadow:0 18px 50px -18px rgba(0,0,0,.55)}
.capa img{width:100%;height:100%;object-fit:cover;display:block;filter:blur(7px) saturate(1.08);transform:scale(1.08)}
.capa::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 40%,var(--veu) 100%)}
.capa-vazia{background:linear-gradient(135deg,var(--card),var(--bg));aspect-ratio:16/7}
.selo{display:inline-flex;align-items:center;gap:.5rem;margin-top:1.5rem;font-size:.75rem;font-weight:600;letter-spacing:.18em;text-transform:uppercase;color:var(--acento)}
.selo svg{width:16px;height:16px;flex:none}
h1{font-size:clamp(1.875rem,7vw,2.75rem);font-weight:800;line-height:1.1;letter-spacing:-.02em;margin-top:.6rem;text-wrap:balance;overflow-wrap:anywhere}
.sub{margin-top:.75rem;font-size:1rem;line-height:1.6;color:var(--texto2)}
.relogio{display:grid;grid-template-columns:repeat(4,1fr);gap:.5rem;margin-top:1.75rem;font-variant-numeric:tabular-nums}
.relogio div{background:var(--card);border:1px solid var(--borda);border-radius:14px;padding:.85rem .25rem .7rem}
.relogio b{display:block;font-size:clamp(1.6rem,8vw,2.4rem);font-weight:700;line-height:1.1;color:var(--texto)}
.relogio i{display:block;margin-top:.25rem;font-style:normal;font-size:.6875rem;letter-spacing:.14em;text-transform:uppercase;color:var(--suave)}
.quando{margin-top:1.25rem;font-size:1rem;line-height:1.5;color:var(--texto)}
.quando strong{font-weight:600}
.fuso{display:block;margin-top:.15rem;font-size:.875rem;color:var(--suave)}
.acoes{display:flex;flex-wrap:wrap;justify-content:center;gap:.6rem;margin-top:1.5rem}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;min-height:48px;padding:0 1.25rem;border-radius:999px;font:inherit;font-size:.9375rem;font-weight:600;text-decoration:none;cursor:pointer;border:1px solid var(--borda);background:transparent;color:var(--texto);transition:transform .15s var(--ease),border-color .15s var(--ease),background .15s var(--ease)}
.btn svg{width:18px;height:18px;flex:none}
.btn:hover{border-color:var(--acento)}
.btn:active{transform:scale(.97)}
.btn-main{background:var(--cta);border-color:var(--cta);color:var(--cta-texto)}
.btn-main:hover{border-color:var(--cta);filter:brightness(1.07)}
:focus-visible{outline:2px solid var(--acento);outline-offset:3px;border-radius:8px}
.btn:focus-visible{border-radius:999px}
.aviso{min-height:1.5rem;margin-top:.75rem;font-size:.875rem;color:var(--texto2)}
.sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition-duration:.01ms!important}}
@media (max-width:380px){.relogio{gap:.35rem}.btn{width:100%}}
</style>
</head>
<body>
${fundo}
<main>
${capa}
<p class="selo"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>Em breve</p>
<h1>${escape(titulo)}</h1>
${comRelogio ? `<p class="sub">As fotos chegam em</p>
<div class="relogio" id="relogio" data-ate="${escape(ate)}" data-agora="${agora}" aria-hidden="true"><div><b id="r-d">${v[0]}</b><i>dias</i></div><div><b id="r-h">${dois(v[1])}</b><i>horas</i></div><div><b id="r-m">${dois(v[2])}</b><i>min</i></div><div><b id="r-s">${dois(v[3])}</b><i>seg</i></div></div>
<p class="quando"><strong><time datetime="${escape(ate)}">${escape(dataPorExtenso(ate))}</time></strong><span class="fuso" id="fuso" data-ate="${escape(ate)}">horário de Brasília</span></p>` : `<p class="sub">As fotos deste projeto estão chegando. Volte em breve.</p>`}
<div class="acoes">
${comRelogio && linkICS ? `<a class="btn btn-main" href="${escape(linkICS)}" download><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M12 14v4M10 16h4"/></svg>Adicionar à agenda</a>` : ''}
<button type="button" class="btn${comRelogio && linkICS ? '' : ' btn-main'}" id="copiar"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>Copiar link</button>
</div>
<p class="aviso" id="aviso" role="status" aria-live="polite"></p>
${comRelogio ? `<p class="sr" id="anuncio" role="status" aria-live="polite" aria-atomic="true">${escape(faltaPorExtenso(falta))}</p>` : ''}
</main>
<script nonce="${escape(nonce)}">${SCRIPT_ESPERA}</script>
</body>
</html>`;
}

// O relógio e os botões. Fora de crase, dollar-chave e barra invertida: JS
// dentro de template literal.
//  - O relógio usa a hora do SERVIDOR (data-agora) menos a do aparelho: relógio
//    de celular adiantado não abre a tela antes da hora.
//  - Em zero, recarrega; o servidor decide (se ainda não for a hora para ele,
//    a página volta com o relógio certo). Sem laço: o recarregamento só vem
//    depois de 1,5 s e uma vez por abertura.
//  - O anúncio para o leitor de tela muda no máximo uma vez por minuto.
export const SCRIPT_ESPERA = `(function () {
  var r = document.getElementById('relogio');
  if (r) {
    var ate = Date.parse(r.getAttribute('data-ate'));
    var desvio = Number(r.getAttribute('data-agora')) - Date.now();
    var campos = ['r-d', 'r-h', 'r-m', 'r-s'].map(function (id) { return document.getElementById(id); });
    var anuncio = document.getElementById('anuncio');
    var dois = function (n) { return n < 10 ? '0' + n : String(n); };
    var ultimoMinuto = -1;
    var recarrega = false;
    var plural = function (n, um, varios) { return n + ' ' + (n === 1 ? um : varios); };
    var frase = function (m) {
      var d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24, mi = m % 60, p = [];
      if (d) p.push(plural(d, 'dia', 'dias'));
      if (h) p.push(plural(h, 'hora', 'horas'));
      if (mi || !p.length) p.push(plural(mi, 'minuto', 'minutos'));
      return 'Faltam ' + (p.length > 1 ? p.slice(0, -1).join(', ') + ' e ' + p[p.length - 1] : p[0]) + '.';
    };
    var proximo = 0;
    var tique = function () {
      // Uma cadeia só: cada volta à aba chamava outra, que ficava rodando.
      clearTimeout(proximo);
      var falta = Math.max(0, ate - (Date.now() + desvio));
      var s = Math.floor(falta / 1000);
      var v = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
      campos.forEach(function (el, i) { if (el) el.textContent = i === 0 ? String(v[0]) : dois(v[i]); });
      var minutos = Math.floor(s / 60);
      if (anuncio && minutos !== ultimoMinuto) { ultimoMinuto = minutos; anuncio.textContent = falta > 0 ? frase(minutos) : 'É agora. Abrindo as fotos.'; }
      if (falta > 0) { proximo = setTimeout(tique, 1000 - ((Date.now() + desvio) % 1000)); return; }
      if (!recarrega) { recarrega = true; setTimeout(function () { location.reload(); }, 1500); }
    };
    tique();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) tique(); });
    var f = document.getElementById('fuso');
    if (f) {
      try {
        /** @type {Intl.DateTimeFormatOptions} */
        var o = { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
        var partes = function (fmt) { var p = {}; fmt.formatToParts(new Date(ate)).forEach(function (x) { p[x.type] = x.value; }); return p; };
        var br = partes(new Intl.DateTimeFormat('pt-BR', Object.assign({ timeZone: 'America/Sao_Paulo' }, o)));
        var aqui = partes(new Intl.DateTimeFormat('pt-BR', o));
        if (br.hour !== aqui.hour || br.minute !== aqui.minute || br.day !== aqui.day) {
          f.textContent = 'horário de Brasília · ' + Number(aqui.hour) + 'h' + (aqui.minute === '00' ? '' : aqui.minute) + ' no seu fuso';
        }
      } catch (e) { /* sem Intl com fusos: fica só o horário de Brasília */ }
    }
  }
  var b = document.getElementById('copiar');
  var aviso = document.getElementById('aviso');
  if (b) b.addEventListener('click', function () {
    var link = location.origin + location.pathname;
    var ok = function () { aviso.textContent = 'Link copiado.'; };
    var falhou = function () { aviso.textContent = 'Não consegui copiar. Copie o endereço na barra do navegador.'; };
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(link).then(ok, falhou); return; }
    try {
      var t = document.createElement('textarea');
      t.value = link; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      var certo = document.execCommand('copy');
      document.body.removeChild(t);
      if (certo) ok(); else falhou();
    } catch (e) { falhou(); }
  });
})();`;
