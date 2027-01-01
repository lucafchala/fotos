// O painel (/dashboard): a página das seis abas. O estilo está em painel-css.js, a tela de
// login em login.js e o script do navegador nos painel-js-*.js, juntados aqui em ordem e
// servidos como arquivo (`PAINEL_JS`). Guia: docs/PAINEL.md.

import { ACESSO_APARELHOS_MAX, COPIA_DIAS, DOMINIOS_DE_ALBUM, PEDIDO_PRAZO_DIAS, VERSAO } from '../config.js';
import { CATEGORIAS as CATEGORIAS_CONTAS, REPETE as REPETE_CONTAS, TIPOS as TIPOS_CONTAS } from '../contas.js';
import { hojeEmSaoPaulo, sortEvents } from '../datas.js';
import { escape, fontPreloadHTML, jsonParaScript } from '../html.js';
import { semHashes } from '../projeto-regras.js';
import { AGENDA_MAX_LEN } from '../projetos.js';
import { PASSWORD_MIN_LENGTH } from '../security.js';
import { safeUrl } from '../urls.js';
import { ajuda, atalhosAlbunsHTML, atalhosSiteHTML } from './painel-atalhos.js';
import { cardProjetoPainel, ICONES, STATUS_LABELS_SSR } from './painel-cartao.js';
import { BASE, PAINEL_CSS } from './painel-css.js';
import { AJUSTES_JS } from './painel-js-ajustes.js';
import { CONTAS_JS } from './painel-js-contas.js';
import { FERRAMENTAS_JS } from './painel-js-ferramentas.js';
import { FORMULARIO_JS } from './painel-js-formulario.js';
import { INICIO_JS } from './painel-js-inicio.js';
import { LISTA_JS } from './painel-js-lista.js';
import { METRICAS_JS } from './painel-js-metricas.js';
import { PEDIDOS_JS } from './painel-js-pedidos.js';
import { PROJETO_JS } from './painel-js-projeto.js';
import { scriptAsset } from './script-asset.js';

/**
 * @param {import('../tipos.js').Evento[]} events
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
  /** @param {import('../tipos.js').Evento} e */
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
    ${BASE}${PAINEL_CSS}  </style>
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
          <li><strong>Remover da galeria</strong> esconde a foto em até 2 minutos, aqui e nos outros projetos em que ela estiver. O arquivo continua no Drive, e o pedido resolvido diz em que pasta.</li>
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
            ${ajuda('dica-galeria-auto', `Ligada, a galeria relê a pasta do Drive quando passa o <strong>período</strong> abaixo e alguém abre a página (com a busca ligada, também sem ninguém abrir). <strong>Desligada, a lista fica congelada</strong>: o que foi enviado ou apagado no Drive só aparece quando você toca em <em>Atualizar agora</em>.`,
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
    // cardProjetoPainel() de painel-cartao.js, inteiro (toString), entre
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
const PAINEL_SCRIPT = INICIO_JS + LISTA_JS + FORMULARIO_JS + PROJETO_JS + PEDIDOS_JS + METRICAS_JS + AJUSTES_JS + CONTAS_JS + FERRAMENTAS_JS;

export const PAINEL_JS = scriptAsset('painel', PAINEL_SCRIPT);
