// Relatório do projeto para o cliente (#439): /dashboard/relatorio/<slug>?dias=30.
// Página só do dono, feita para IMPRIMIR ou salvar em PDF pelo navegador (A4).
// Mesmo vocabulário visual do site (fundo escuro, amarelo-sol, Open Sans); na
// impressão vira papel branco, sem o botão. Tudo é contagem — nenhum dado
// pessoal de visitante entra aqui.

import { escape, fontFaceAlbumCSS } from '../html.js';
import { formatDatePT } from '../datas.js';
import { safeUrl } from '../urls.js';
import { urlLh3 } from '../drive.js';
import { PALETA_ALBUM as P } from '../config.js';

/** @param {number} n */
const num = n => n.toLocaleString('pt-BR');

/** @param {string} dia 'AAAA-MM-DD' */
const dm = dia => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/**
 * Gráfico de barras por dia, SVG inline (cabe na impressão, sem script).
 * @param {string[]} dias
 * @param {number[]} valores
 */
export function graficoDiario(dias, valores) {
  const W = 680, H = 160, base = 140, topo = 12;
  const max = Math.max(1, ...valores);
  const n = dias.length;
  const passo = W / Math.max(1, n);
  const larg = Math.max(1, passo * 0.7);
  const barras = valores.map((v, i) => {
    const h = v > 0 ? Math.max(1.5, (v / max) * (base - topo)) : 0;
    return h ? `<rect class="rl-b" x="${(i * passo + (passo - larg) / 2).toFixed(2)}" y="${(base - h).toFixed(2)}" width="${larg.toFixed(2)}" height="${h.toFixed(2)}" rx="1"><title>${dm(dias[i])}: ${num(v)}</title></rect>` : '';
  }).join('');
  const rot = n > 1 ? `<text class="rl-t" x="0" y="${H - 4}">${dm(dias[0])}</text><text class="rl-t" x="${W}" y="${H - 4}" text-anchor="end">${dm(dias[n - 1])}</text>` : '';
  return `<svg class="rl-graf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Acessos por dia, de ${dias.length ? dm(dias[0]) : ''} a ${dias.length ? dm(dias[n - 1]) : ''}, no máximo ${num(max)} em um dia"><line class="rl-eixo" x1="0" y1="${base}" x2="${W}" y2="${base}"/><text class="rl-t" x="0" y="${topo - 2}">máx. ${num(max)}</text>${barras}${rot}</svg>`;
}

/**
 * Quem aparece como fotógrafo. Normalmente é um só (o dono): "Fotos de X".
 * Só com mais de um nome nos créditos do projeto vira lista.
 * @param {string[]} nomes nomes únicos dos créditos por pasta
 * @param {string} creditoDoProjeto texto livre `eventCredits`
 * @returns {{ linha: string, lista: string[] }}
 */
export function creditoDoRelatorio(nomes, creditoDoProjeto) {
  if (nomes.length > 1) return { linha: 'Fotos de', lista: nomes };
  const livre = String(creditoDoProjeto || '').replace(/\s+/g, ' ').trim();
  return { linha: livre || `Fotos de ${nomes[0] || 'Luca F. Chala'}`, lista: [] };
}

const CSS = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{--bg:${P.bg};--card:${P.card};--borda:${P.borda};--txt:${P.txt};--txt2:${P.txt2};--mudo:${P.mudo};--sol:${P.sol};--azul:${P.azul};color-scheme:dark}
body{background:var(--bg);color:var(--txt);font-family:'Open Sans',sans-serif;-webkit-font-smoothing:antialiased;line-height:1.5}
.rl{width:100%;max-width:210mm;margin:0 auto;padding:2rem 1.5rem 3rem}
.rl-capa{position:relative;aspect-ratio:16/9;border-radius:16px;overflow:hidden;background:var(--card);border:1px solid var(--borda)}
.rl-capa img{width:100%;height:100%;object-fit:cover;display:block}
.rl-kick{display:block;margin-top:1.5rem;font-size:.875rem;font-weight:600;color:var(--sol);letter-spacing:.02em}
h1{font-weight:600;letter-spacing:-.025em;line-height:1.1;font-size:2.25rem;margin-top:.25rem;overflow-wrap:anywhere;text-wrap:balance}
h1::after,h2::after{content:"";display:block;width:3rem;height:2px;margin-top:.6rem;background:var(--sol)}
.rl-meta{color:var(--txt2);margin-top:.75rem}
.rl-meta b{color:var(--txt);font-weight:600}
.rl-grandes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.75rem;margin-top:1.75rem}
.rl-n{padding:1rem;border-radius:14px;background:var(--card);border:1px solid var(--borda)}
.rl-n b{display:block;font-size:2rem;font-weight:600;letter-spacing:-.02em;line-height:1;font-variant-numeric:tabular-nums;color:var(--sol)}
.rl-n span{display:block;margin-top:.4rem;color:var(--txt2);font-size:.875rem;line-height:1.3}
section{margin-top:2rem;break-inside:avoid}
h2{font-size:1.2rem;font-weight:600}
.rl-graf{display:block;width:100%;height:auto;margin-top:1rem}
.rl-b{fill:var(--sol)}
.rl-eixo{stroke:var(--borda);stroke-width:1}
.rl-t{fill:var(--mudo);font-size:10px;font-family:'Open Sans',sans-serif}
.rl-fotos{list-style:none;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:.75rem;margin-top:1rem}
.rl-fotos li{break-inside:avoid}
.rl-fotos img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;display:block;background:var(--card)}
.rl-fotos span{display:block;margin-top:.3rem;font-size:.8125rem;color:var(--txt2);font-variant-numeric:tabular-nums}
.rl-fotos b{color:var(--sol);font-weight:600}
.rl-vazio{margin-top:1rem;color:var(--mudo)}
.rl-cred{margin-top:2.5rem;padding-top:1rem;border-top:1px solid var(--borda);font-weight:600}
.rl-cred ul{list-style:none;margin-top:.4rem;font-weight:400;color:var(--txt2)}
.rl-nota{margin-top:.75rem;color:var(--mudo);font-size:.8125rem}
.rl-acoes{margin-top:2rem;display:flex;gap:.75rem;flex-wrap:wrap}
.rl-btn{display:inline-flex;align-items:center;min-height:44px;padding:0 1.25rem;border-radius:999px;border:1px solid var(--sol);background:var(--sol);color:#141a33;font:inherit;font-weight:600;text-decoration:none;cursor:pointer}
.rl-btn.rl-2{background:transparent;color:var(--sol)}
:focus-visible{outline:2px solid var(--sol);outline-offset:3px}
@page{size:A4;margin:12mm}
@media print{
  :root{--bg:#fff;--card:#f4f2ee;--borda:#d8d4cc;--txt:#141414;--txt2:#444;--mudo:#666;--sol:#8a6d00;color-scheme:light}
  body{background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .rl{max-width:none;padding:0}
  .rl-acoes{display:none!important}
  .rl-b{fill:#c9a400}
  .rl-n b,.rl-fotos b{color:#141414}
}
`;

/**
 * @param {{
 *   projeto: { slug: string, title: string, date: string, thumbnailUrl: string },
 *   dias: string[], acessosPorDia: number[],
 *   totais: { acessos: number, aberturas: number, baixadas: number },
 *   top: { id: string, n: number }[],
 *   fotografos: string[], creditoDoProjeto: string,
 *   geradoEm: string, nonce: string,
 * }} p
 */
export function relatorioHTML({ projeto, dias, acessosPorDia, totais, top, fotografos, creditoDoProjeto, geradoEm, nonce }) {
  const titulo = String(projeto.title || projeto.slug);
  const capa = safeUrl(projeto.thumbnailUrl);
  const periodo = dias.length ? `${dias[0].split('-').reverse().join('/')} a ${dias[dias.length - 1].split('-').reverse().join('/')}` : '';
  const cred = creditoDoRelatorio(fotografos, creditoDoProjeto);
  const data = projeto.date ? formatDatePT(projeto.date) : '';
  const fotos = top.length
    ? `<ol class="rl-fotos">${top.map((f, i) => `<li><img src="${escape(urlLh3(f.id, 360))}" alt="Foto mais baixada, ${i + 1}º lugar" loading="eager" referrerpolicy="no-referrer"><span><b>${i + 1}º</b> · ${num(f.n)} ${f.n === 1 ? 'download' : 'downloads'}</span></li>`).join('')}</ol>`
    : '<p class="rl-vazio">Nenhuma foto baixada neste período.</p>';
  const grandes = [
    [totais.acessos, 'acessos ao projeto'],
    [totais.aberturas, 'aberturas da galeria'],
    [totais.baixadas, 'fotos baixadas'],
  ];
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Relatório · ${escape(titulo)}</title>
  <style>${fontFaceAlbumCSS()}${CSS}</style>
</head>
<body>
  <main class="rl" data-relatorio>
    ${capa ? `<div class="rl-capa"><img src="${escape(capa)}" alt="Capa do projeto ${escape(titulo)}" referrerpolicy="no-referrer"></div>` : ''}
    <span class="rl-kick">Relatório do projeto</span>
    <h1>${escape(titulo)}</h1>
    <p class="rl-meta">${data ? `${escape(data)} · ` : ''}Período: <b>${escape(periodo)}</b> (${dias.length} ${dias.length === 1 ? 'dia' : 'dias'})</p>
    <div class="rl-grandes">${grandes.map(g => `<div class="rl-n"><b>${num(/** @type {number} */ (g[0]))}</b><span>${g[1]}</span></div>`).join('')}</div>
    <section aria-labelledby="rl-dia"><h2 id="rl-dia">Acessos por dia</h2>${graficoDiario(dias, acessosPorDia)}</section>
    <section aria-labelledby="rl-top"><h2 id="rl-top">As ${top.length > 1 ? `${top.length} ` : ''}mais baixadas</h2>${fotos}</section>
    <div class="rl-cred">${escape(cred.linha)}${cred.lista.length ? `<ul>${cred.lista.map(n => `<li>${escape(n)}</li>`).join('')}</ul>` : ''}</div>
    <p class="rl-nota">Gerado em ${escape(geradoEm.split('-').reverse().join('/'))}. Contagens do site, sem dados pessoais de visitantes.</p>
    <div class="rl-acoes"><button type="button" class="rl-btn" id="rl-imprimir">Imprimir / salvar PDF</button><a class="rl-btn rl-2" href="/dashboard">Voltar ao painel</a></div>
  </main>
  <script nonce="${nonce}">document.getElementById('rl-imprimir').addEventListener('click',function(){window.print()})</script>
</body>
</html>`;
}
