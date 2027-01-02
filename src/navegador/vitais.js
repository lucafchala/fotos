// A velocidade de verdade, medida em 1 de cada 10 visitas: src/perf-pagina.js sorteia, guarda os
// erros desde o começo e busca este arquivo; o painel mostra (Métricas).
//
// Quem mede é o web-vitals, do Google (Apache-2.0): a mesma conta do Search Console e do
// PageSpeed, com os casos que enganam uma conta feita em casa (página preparada antes do toque,
// aba aberta escondida, volta pelo botão voltar).
//
// Um envio por visita, quando a página some da tela, e não um por imagem: cada envio é uma
// requisição ao Worker.

import { onCLS, onFCP, onINP, onLCP, onTTFB } from 'web-vitals';
import { errosDoBeacon } from '../erro-de-js.js';

/** @type {{ page: string, marks: { filterMs: number | null, navCount: number }, errs: { k: string, m: string }[] }} */
const perf = /** @type {any} */ (window).__perf;
/** @type {Record<string, number>} */
const v = {};
// Com reportAllChanges o valor está sempre em dia, também se a página fechar de repente.
for (const mede of [onTTFB, onFCP, onLCP, onCLS, onINP]) mede(m => { v[m.name] = m.value; }, { reportAllChanges: true });

const inteiro = (/** @type {number | undefined} */ n) => (n === undefined ? null : Math.round(n));

let mandado = false;
function manda() {
  if (mandado) return;
  mandado = true;
  const nav = /** @type {PerformanceNavigationTiming | undefined} */ (performance.getEntriesByType('navigation')[0]);
  const fotos = /** @type {PerformanceResourceTiming[]} */ (performance.getEntriesByType('resource')).filter(r => r.initiatorType === 'img' && r.duration > 0).map(r => r.duration).sort((a, b) => a - b);
  const parte = (/** @type {number} */ q) => inteiro(fotos[Math.min(fotos.length - 1, Math.floor(fotos.length * q))]);
  const corpo = {
    page: perf.page,
    fcp: inteiro(v.FCP), lcp: inteiro(v.LCP), inp: inteiro(v.INP), cls: v.CLS === undefined ? null : Math.round(v.CLS * 1000) / 1000,
    nav: { ttfb: inteiro(v.TTFB), load: nav ? inteiro(nav.loadEventEnd) : null },
    imgCount: fotos.length, imgP50: parte(.5), imgP95: parte(.95),
    filterMs: perf.marks.filterMs, navCount: perf.marks.navCount, vw: innerWidth, errs: errosDoBeacon(perf.errs),
  };
  try { navigator.sendBeacon('/api/perf', new Blob([JSON.stringify(corpo)], { type: 'application/json' })); } catch { /* sem envio, fica sem esta amostra */ }
}
// Na window, e não no document: roda depois dos ouvintes do web-vitals, que fecham a conta.
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') manda(); });
addEventListener('pagehide', manda);
