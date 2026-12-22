// A página pública da prestação de contas (v6.11.0): /contas, no site e no
// domínio do álbum. Página de servidor, sem script. Recebe só visaoPublica()
// (src/contas.js): aqui não chega doação individual nem nome de ninguém.

import { escape, fontFaceAlbumCSS } from '../utils.js';
import { CORES_DO_ALBUM } from './album.js';
import { PALETA_ALBUM as P, DOMINIOS_DE_ALBUM } from '../config.js';
import { CATEGORIAS, REPETE, dataBR, reais } from '../contas.js';

const CSS = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{color-scheme:dark}
body{background:var(--bg);color:var(--txt);font-family:'Open Sans',sans-serif;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;min-height:100vh;line-height:1.55}
a{color:var(--sol);text-underline-offset:3px;text-decoration-thickness:1px}
::selection{background:var(--sol);color:#141a33}
:focus-visible{outline:2px solid var(--sol);outline-offset:3px}
.ct{max-width:760px;margin:0 auto;padding:1.5rem var(--pad) 4rem}
.ct-volta{display:inline-flex;align-items:center;min-height:44px;color:var(--txt2);text-decoration:none;font-size:.9375rem}
.ct-previa{margin-bottom:1rem;padding:.75rem 1rem;border:1px solid var(--sol);border-radius:12px;font-size:.9375rem}
.ct-kick{margin-top:1rem;font-size:.9375rem;font-weight:600;color:var(--sol)}
h1{font-weight:600;letter-spacing:-.025em;line-height:1.1;font-size:clamp(2rem,8vw,3rem);margin-top:.5rem;text-wrap:balance}
h1::after{content:"";display:block;width:3rem;height:2px;margin-top:.75rem;background:var(--sol)}
.ct-sub{color:var(--txt2);margin-top:1rem;max-width:62ch}
.ct-saldo{margin-top:2rem;padding:1.5rem 1.25rem;border-radius:16px;background:var(--card);border:1px solid var(--borda)}
.ct-saldo b{display:block;font-size:clamp(2.25rem,12vw,4rem);font-weight:600;letter-spacing:-.03em;line-height:1.05;color:var(--sol);font-variant-numeric:tabular-nums}
.ct-saldo span{display:block;color:var(--txt2)}
.ct-conta{margin-top:1.25rem;border-top:1px solid var(--borda)}
.ct-conta div{display:flex;justify-content:space-between;gap:1rem;padding:.625rem 0;border-bottom:1px solid var(--borda)}
.ct-conta div:last-child{border-bottom:0;font-weight:600}
.ct-conta dd,.ct-v{font-variant-numeric:tabular-nums;white-space:nowrap}
section{margin-top:3rem}
h2{font-size:1.25rem;font-weight:600;line-height:1.3}
section>p{color:var(--txt2);margin-top:.5rem;max-width:62ch}
section>p strong{color:var(--txt);font-weight:600}
.ct-nota{white-space:pre-line}
.ct-lista{list-style:none;margin-top:1rem;border-top:1px solid var(--borda)}
.ct-lista li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.125rem 1rem;padding:.75rem 0;border-bottom:1px solid var(--borda)}
.ct-lista b{font-weight:600;overflow-wrap:anywhere}
.ct-v{text-align:right;font-weight:600}
.ct-v i{display:block;font-style:normal;font-weight:400;font-size:.875rem;color:var(--mudo)}
.ct-lista small{grid-column:1/-1;font-size:.875rem;color:var(--mudo)}
.ct-fim{margin-top:3rem;padding-top:1.25rem;border-top:1px solid var(--borda);color:var(--mudo);font-size:.9rem}
.ct-fim a{display:inline-block;padding:.75rem 0}
`;

/** @typedef {ReturnType<typeof import('../contas.js').visaoPublica>} Visao */

/** @param {Visao['gastos'][number]} l */
function itemHTML(l) {
  const detalhes = [
    l.cada ? '' : dataBR(l.data), CATEGORIAS[l.categoria] || '',
    l.original ? `preço original: ${l.original}` : '', l.estimado ? 'valor aproximado' : '',
  ].filter(Boolean).join(' · ');
  return `<li><b>${escape(l.descricao)}</b><span class="ct-v">${reais(l.centavos)}${l.cada ? `<i>${REPETE[l.cada]}</i>` : ''}</span><small>${escape(detalhes)}${l.nota ? `<br>${escape(l.nota)}` : ''}</small></li>`;
}

/** @param {string} id @param {string} titulo @param {string} texto @param {Visao['gastos']} itens */
const secaoHTML = (id, titulo, texto, itens) => (itens.length ? `
    <section aria-labelledby="${id}"><h2 id="${id}">${titulo}</h2>${texto ? `<p>${texto}</p>` : ''}
      <ul class="ct-lista">${itens.map(itemHTML).join('')}</ul></section>` : '');

/**
 * "Até quando o site está pago". Diz o que entra na conta e que é estimativa:
 * a frase não pode soar como aviso de que o site vai acabar naquele dia.
 * @param {Visao} v
 */
function duracaoHTML({ duracao: d, fixos }) {
  if (!d) return '';
  const mes = new Date(`${d.ate}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' });
  if (d.semSaldo) return secaoHTML('ct-dura', 'Por quanto tempo o site está pago', '<strong>Hoje não há saldo livre para os próximos custos.</strong> Estes são os custos que se repetem.', fixos);
  const prazo = d.alem ? 'O saldo livre paga o site por mais de 10 anos.'
    : d.meses < 1 ? 'O saldo livre paga menos de um mês de site.'
      : `O saldo livre paga cerca de ${d.meses} ${d.meses === 1 ? 'mês' : 'meses'} de site, até ${mes}.`;
  return secaoHTML('ct-dura', 'Por quanto tempo o site está pago', `<strong>${prazo}</strong> É uma estimativa: soma os custos abaixo, nas datas em que são cobrados, e não conta doações futuras.`, fixos);
}

/** @param {{ v: Visao, previa: boolean, noAlbum: boolean }} p */
export function contasHTML({ v, previa, noAlbum }) {
  const [dominio, album] = Object.entries(DOMINIOS_DE_ALBUM)[0];
  const t = v.totais;
  const conta = [
    [`Doações recebidas (${t.nDoacoes})`, reais(t.recebido)],
    t.rendimentos ? ['Rendimento do dinheiro guardado', reais(t.rendimentos)] : null,
    ['Gastos do site', t.pago ? `−\u00a0${reais(t.pago)}` : reais(0)],
    ['Saldo', reais(t.saldo)],
    ...(t.reservado ? [['Reservado para gastos previstos', `−\u00a0${reais(t.reservado)}`], ['Livre', reais(t.livre)]] : []),
  ].filter(Boolean);
  const periodo = !v.primeira ? '' : v.primeira === v.ultima ? ` As doações entraram em ${dataBR(v.primeira)}.` : ` As doações entraram entre ${dataBR(v.primeira)} e ${dataBR(v.ultima)}.`;
  const quando = v.atualizadoEm ? new Date(v.atualizadoEm).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <meta name="theme-color" content="${P.bg}">
  <meta name="color-scheme" content="dark">
  <title>Prestação de contas · ${escape(album.titulo)}</title>
  <meta name="description" content="Quanto o álbum recebeu em doações, em que foi gasto e quanto sobrou.">
  <link rel="icon" type="image/svg+xml" href="${noAlbum ? '/icon-entrenos.svg' : '/icon.svg'}">
  <style>${fontFaceAlbumCSS()}${CORES_DO_ALBUM}${CSS}</style>
</head>
<body>
  <main class="ct">
    ${previa ? '<p class="ct-previa">Só você está vendo: a página ainda não foi publicada. <a href="/dashboard">Voltar ao painel</a></p>' : ''}
    <a class="ct-volta" href="${noAlbum ? '/' : `https://${escape(dominio)}/`}">← Voltar ao álbum</a>
    <p class="ct-kick">${escape(album.titulo)}</p>
    <h1>Prestação de contas</h1>
    <p class="ct-sub">Quanto o álbum recebeu em doações, em que foi gasto e quanto sobrou.${periodo}${quando ? ` Atualizado em ${quando}.` : ''}</p>
    <div class="ct-saldo"><span>Saldo das doações</span><b>${reais(t.saldo)}</b>
      <dl class="ct-conta">${conta.map(l => `<div><dt>${escape(/** @type {string[]} */ (l)[0])}</dt><dd>${/** @type {string[]} */ (l)[1]}</dd></div>`).join('')}</dl></div>
    ${duracaoHTML(v)}
    ${v.onde ? `<section aria-labelledby="ct-onde"><h2 id="ct-onde">Onde está o saldo</h2><p>${escape(v.onde)}</p></section>` : ''}
    ${v.nota ? `<section aria-labelledby="ct-nota"><h2 id="ct-nota">Observações</h2><p class="ct-nota">${escape(v.nota)}</p></section>` : ''}
    ${v.porCategoria.length > 1 ? `<section aria-labelledby="ct-cat"><h2 id="ct-cat">Em que foi gasto</h2>
      <dl class="ct-conta">${v.porCategoria.map(([k, c]) => `<div><dt>${escape(CATEGORIAS[k] || 'Outros')}</dt><dd>${reais(c)}</dd></div>`).join('')}<div><dt>Total</dt><dd>${reais(t.pago)}</dd></div></dl></section>` : ''}
    ${secaoHTML('ct-gastos', 'Todos os gastos', '', v.gastos)}
    ${secaoHTML('ct-prev', 'Gastos previstos', 'Ainda não foram cobrados. O valor pode mudar.', v.previstos)}
    ${secaoHTML('ct-rend', 'Rendimentos', '', v.rendimentos)}
    <section aria-labelledby="ct-como"><h2 id="ct-como">Como ler esta página</h2>
      <p>As doações aparecem somadas, sem nomes, e cobrem todos os gastos do site. Preços em dólar aparecem convertidos para reais, com o valor original ao lado.${[...v.gastos, ...v.previstos].some(l => l.estimado) ? ' Os valores aproximados estão arredondados para cima e são trocados pelo valor exato quando a fatura chega.' : ''}</p></section>
    <p class="ct-fim"><a href="/contas.csv">Baixar a tabela (CSV)</a><br>Dúvida sobre algum valor? <a href="https://fotos.lucafchala.com/suporte">Fale com a gente</a>.</p>
  </main>
</body>
</html>`;
}
