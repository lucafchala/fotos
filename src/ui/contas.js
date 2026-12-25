// A página pública da prestação de contas (v6.11.0): /contas, no site e no
// domínio do álbum. Página de servidor, sem script. Recebe só visaoPublica()
// (src/contas.js): aqui não chega doação individual nem nome de ninguém.

import { escape, fontFaceAlbumCSS } from '../utils.js';
import { CORES_DO_ALBUM, PAPEL_DO_ALBUM } from './album.js';
import { PALETA_ALBUM as P, DOMINIOS_DE_ALBUM } from '../config.js';
import { CATEGORIAS, REPETE, dataBR, reais, reaisCheios } from '../contas.js';

const CSS = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{color-scheme:dark}
body{background:var(--bg);color:var(--txt);font-family:'Open Sans',sans-serif;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;min-height:100vh;line-height:1.55}
a{color:var(--sol);text-underline-offset:3px;text-decoration-thickness:1px}
::selection{background:var(--sol);color:#141a33}
:focus-visible{outline:2px solid var(--sol);outline-offset:3px}
.ct{max-width:1080px;margin:0 auto;padding:1rem var(--pad) 3rem}
.ct-volta{display:inline-flex;align-items:center;min-height:44px;color:var(--txt2);text-decoration:none;font-size:.9375rem}
.ct-previa{margin-bottom:1rem;padding:.75rem 1rem;border:1px solid var(--sol);border-radius:12px;font-size:.9375rem}
h1{font-weight:600;letter-spacing:-.025em;line-height:1.1;font-size:clamp(1.75rem,6vw,2.5rem);margin-top:.25rem;text-wrap:balance}
.ct-sub{color:var(--txt2);margin-top:.5rem;max-width:62ch}
.ct-card{padding:1.25rem;border-radius:16px;background:var(--card);border:1px solid var(--borda);min-width:0}
.ct-topo{margin-top:1.25rem;display:grid;gap:1.25rem}
.ct-prazo b{display:block;font-size:clamp(2rem,9vw,3.5rem);font-weight:600;letter-spacing:-.03em;line-height:1.1;color:var(--sol);text-wrap:balance}
.ct-prazo progress{display:block;width:100%;height:10px;margin:1rem 0 .5rem;-webkit-appearance:none;appearance:none;forced-color-adjust:none;border:0;border-radius:5px;overflow:hidden;background:var(--borda)}
.ct-prazo progress::-webkit-progress-bar{background:var(--borda)}
.ct-prazo progress::-webkit-progress-value{background:var(--sol)}
.ct-prazo progress::-moz-progress-bar{background:var(--sol)}
.ct-prazo small,.ct-ajuda small{display:block;font-size:.9rem;color:var(--txt2)}
.ct-ajuda p+p,.ct-ajuda small{margin-top:.75rem}
.ct-ajuda strong{font-weight:600;color:var(--sol)}
.ct-bt{display:flex;align-items:center;justify-content:center;min-height:48px;margin-top:1rem;padding:.5rem 1.25rem;border-radius:12px;border:1px solid transparent;background:var(--sol);color:#141a33;font-weight:600;text-decoration:none}
.ct-grade{display:grid;gap:1rem;margin-top:1rem}
.ct-col{display:grid;gap:1rem;align-content:start;min-width:0}
h2{font-size:1.125rem;font-weight:600;line-height:1.3}
.ct-card p{color:var(--txt2);margin-top:.5rem;max-width:62ch}
.ct-ajuda p{color:var(--txt);margin-top:0}
.ct-nota{white-space:pre-line}
.ct-conta{margin-top:.75rem}
.ct-conta div{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 1rem;padding:.4375rem 0;border-top:1px solid var(--borda)}
/* Sem lugar na linha (texto ampliado, tela de 320 px), o valor desce inteiro; antes ele saía da tela. */
.ct-conta dt{flex:1 1 8em;overflow-wrap:break-word}
.ct-conta .ct-soma{font-weight:600}
.ct-conta .ct-menor{padding-left:.875rem;color:var(--txt2);font-size:.9375rem}
.ct-conta dd,.ct-v{font-variant-numeric:tabular-nums}
.ct-conta dd{margin-left:auto;text-align:right}
.ct-v{white-space:nowrap}
details.ct-card{margin-top:1rem;padding-block:.5rem}
summary{display:flex;align-items:center;justify-content:space-between;gap:1rem;min-height:44px;cursor:pointer;font-weight:600;list-style:none}
summary::-webkit-details-marker{display:none}
summary::after{content:"+";font-size:1.5rem;line-height:1;color:var(--sol)}
details[open] summary::after{content:"−"}
details h2{margin-top:1rem}
.ct-lista{list-style:none;margin-top:.75rem}
.ct-lista li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.125rem 1rem;padding:.625rem 0;border-top:1px solid var(--borda);break-inside:avoid}
.ct-lista b{font-weight:600;overflow-wrap:anywhere}
.ct-v{text-align:right;font-weight:600}
.ct-lista small{grid-column:1/-1;font-size:.875rem;color:var(--mudo)}
.ct-fim{margin-top:1.5rem;color:var(--mudo);font-size:.9rem;max-width:80ch}
.ct-fim a{display:inline-block;padding:.75rem 0}
@media (min-width:860px){
  .ct-topo.duas{grid-template-columns:1.2fr 1fr;gap:2.5rem;align-items:center}
  .ct-topo{padding:1.75rem}
  .ct-grade{grid-template-columns:1fr 1fr;align-items:start}
  .ct-larga,.ct-grade>section:first-child{grid-column:1/-1}
  .ct-lista{columns:2;column-gap:2.5rem}
}
/* No papel não há como abrir a lista: os gastos saem mesmo fechada. */
@media print{
  .ct-volta,.ct-bt,summary::after{display:none}
  .ct-prazo progress{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  details:not([open])::details-content{content-visibility:visible;block-size:auto}
}
`;

/** @typedef {ReturnType<typeof import('../contas.js').visaoPublica>} Visao */

/** @param {Visao['gastos'][number]} l */
function itemHTML(l) {
  const detalhes = [
    dataBR(l.data), CATEGORIAS[l.categoria] || '',
    l.original ? `preço original: ${l.original}` : '', l.estimado ? 'valor aproximado' : '',
  ].filter(Boolean).join(' · ');
  return `<li><b>${escape(l.descricao)}</b><span class="ct-v">${reais(l.centavos)}</span><small>${escape(detalhes)}${l.nota ? `<br>${escape(l.nota)}` : ''}</small></li>`;
}

/** @param {string} titulo @param {string} texto @param {Visao['gastos']} itens */
const listaHTML = (titulo, texto, itens) => (itens.length ? `${titulo ? `<h2>${titulo}</h2>` : ''}${texto ? `<p>${texto}</p>` : ''}<ul class="ct-lista">${itens.map(itemHTML).join('')}</ul>` : '');

/** @param {string} iso AAAA-MM-DD */
const mesAno = iso => new Date(`${iso}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' });

/**
 * O topo da página: até quando o site está pago e quanto custa um mês. Dois
 * valores ficam de fora por decisão do dono (22/12/2026): o saldo, porque dinheiro
 * em caixa parece dizer que não precisa de ajuda (ele continua mais abaixo), e o
 * total que falta para a meta, que desanima quem pode dar pouco (só no painel).
 * @param {Visao} v @param {string} apoiar endereço da seção de doação do álbum
 */
function topoHTML({ duracao: d, meta: m }, apoiar) {
  if (!d) return '';
  const cheio = d.alem ? 'Mais de 10 anos' : mesAno(d.ate);
  const prazo = d.semSaldo
    ? '<h2>Até quando o site está pago</h2><b>Sem reserva</b><small>Hoje não há saldo livre para os próximos custos.</small>'
    : `<h2>O site está pago até</h2><b>${cheio[0].toUpperCase()}${cheio.slice(1)}</b>`;
  const pagos = m ? Math.min(d.semSaldo ? 0 : d.meses, m.meses) : 0;
  const barra = m && m.meses ? `<progress max="${m.meses}" value="${m.falta ? pagos : m.meses}" aria-label="Meses pagos até a meta"></progress><small>${m.falta ? pagos : m.meses} de ${m.meses} meses pagos, contando só o que já entrou</small>` : '';
  const ajuda = !m ? '' : m.falta ? `<div class="ct-ajuda"><p>A meta é manter o site no ar até <strong>${mesAno(m.ate)}</strong>, quando se forma quem estava no 1º ano do ensino médio nas fotos.</p>
        <p>Manter o site custa cerca de <strong>${reaisCheios(m.porMes)} por mês</strong>.</p>
        <a class="ct-bt" href="${escape(apoiar)}">Ajudar a manter o site</a>
        <small>Qualquer valor ajuda. O álbum é gratuito e ninguém precisa doar.</small></div>`
    : `<div class="ct-ajuda"><p>A meta foi alcançada: o site está pago até <strong>${mesAno(m.ate)}</strong>. Muito obrigado a quem ajudou!</p></div>`;
  return `<section class="ct-card ct-topo${ajuda ? ' duas' : ''}" aria-label="Até quando o site está pago"><div class="ct-prazo">${prazo}${barra}</div>${ajuda}</section>`;
}

/** @param {[string, string, string?]} l rótulo, valor já em HTML e classe */
const contaHTML = ([nome, valor, classe]) => `<div${classe ? ` class="${classe}"` : ''}><dt>${escape(nome)}</dt><dd>${valor}</dd></div>`;

/** @param {{ v: Visao, previa: boolean, noAlbum: boolean }} p */
export function contasHTML({ v, previa, noAlbum }) {
  const [dominio, album] = Object.entries(DOMINIOS_DE_ALBUM)[0];
  const t = v.totais;
  const inicio = noAlbum ? '/' : `https://${dominio}/`;
  const menos = (/** @type {number} */ c) => (c ? `−\u00a0${reais(c)}` : reais(0));
  /** @type {[string, string, string?][]} */
  const conta = [
    [`Doações recebidas (${t.nDoacoes})`, reais(t.recebido)],
    ...(t.rendimentos ? [/** @type {[string, string]} */ (['Rendimento do dinheiro guardado', reais(t.rendimentos)])] : []),
    ['Gastos do site', menos(t.pago)],
    ...(v.porCategoria.length > 1 ? v.porCategoria.map(([k, c]) => /** @type {[string, string, string]} */ ([CATEGORIAS[k] || 'Outros', reais(c), 'ct-menor'])) : []),
    ['Saldo', reais(t.saldo), 'ct-soma'],
    ...(t.reservado ? [/** @type {[string, string]} */ (['Separado para gastos previstos', menos(t.reservado)]), /** @type {[string, string, string]} */ (['Livre para os próximos meses', reais(t.livre), 'ct-soma'])] : []),
  ];
  const periodo = !v.primeira ? '' : v.primeira === v.ultima ? ` As doações entraram em ${dataBR(v.primeira)}.` : ` As doações entraram entre ${dataBR(v.primeira)} e ${dataBR(v.ultima)}.`;
  const quando = v.atualizadoEm ? new Date(v.atualizadoEm).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
  // Sem custos fixos nem "onde está", a coluna não existe (vazia, deixava um buraco).
  const esquerda = `${v.fixos.length ? `<section class="ct-card" aria-labelledby="ct-fixos"><h2 id="ct-fixos">Quanto custa manter o site</h2>
        <dl class="ct-conta">${[...v.fixos].sort((a, b) => b.cada.localeCompare(a.cada) || b.centavos - a.centavos).map(l => contaHTML([l.descricao, `${reais(l.centavos)} ${REPETE[l.cada]}`])).join('')}</dl>
        <p>O prazo é uma estimativa com estes custos e não conta doações futuras.</p></section>` : ''}
      ${v.onde ? `<section class="ct-card" aria-labelledby="ct-onde"><h2 id="ct-onde">Onde está o dinheiro guardado</h2><p>${escape(v.onde)}</p></section>` : ''}`.trim();
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <meta name="theme-color" content="${P.bg}">
  <meta name="color-scheme" content="dark">
  <title>Prestação de contas · ${escape(album.titulo)}</title>
  <meta name="description" content="Até quando as doações pagam o álbum e em que elas foram gastas.">
  <link rel="icon" type="image/svg+xml" href="${noAlbum ? '/icon-entrenos.svg' : '/icon.svg'}">
  <style>${fontFaceAlbumCSS()}${CORES_DO_ALBUM}${CSS}${PAPEL_DO_ALBUM}</style>
</head>
<body>
  <main class="ct">
    ${previa ? '<p class="ct-previa">Só você está vendo: a página ainda não foi publicada. <a href="/dashboard">Voltar ao painel</a></p>' : ''}
    <a class="ct-volta" href="${noAlbum ? '/' : `https://${escape(dominio)}/`}">← Voltar ao álbum</a>
    <h1>Prestação de contas</h1>
    <p class="ct-sub">Até quando as doações pagam o ${escape(album.titulo)} e em que elas foram gastas.${quando ? ` Atualizado em ${quando}.` : ''}</p>
    ${topoHTML(v, `${inicio}#apoiar`)}
    <div class="ct-grade">${esquerda ? `<div class="ct-col">${esquerda}</div>` : ''}
      <section class="ct-card" aria-labelledby="ct-conta"><h2 id="ct-conta">O que entrou e o que saiu</h2>
        <dl class="ct-conta">${conta.map(contaHTML).join('')}</dl></section>
      ${v.nota ? `<section class="ct-card ct-larga" aria-labelledby="ct-nota"><h2 id="ct-nota">Observações</h2><p class="ct-nota">${escape(v.nota)}</p></section>` : ''}
    </div>
    ${v.gastos.length + v.previstos.length + v.rendimentos.length ? `<details class="ct-card"><summary>Ver cada gasto, com data e valor</summary>
      ${listaHTML('', '', v.gastos)}
      ${listaHTML('Gastos previstos', 'Ainda não foram cobrados. O valor pode mudar.', v.previstos)}
      ${listaHTML('Rendimentos', '', v.rendimentos)}</details>` : ''}
    <p class="ct-fim">As doações aparecem somadas, sem nomes, e cobrem todos os gastos do site.${periodo} Preços em dólar aparecem convertidos para reais, com o valor original ao lado.${[...v.gastos, ...v.previstos].some(l => l.estimado) ? ' Os valores aproximados estão arredondados para cima e são trocados pelo valor exato quando a fatura chega.' : ''}<br>
      <a href="/contas.csv">Baixar a tabela (CSV)</a> · <a href="https://fotos.lucafchala.com/suporte">Tirar uma dúvida</a></p>
  </main>
</body>
</html>`;
}
