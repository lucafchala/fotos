// O script do painel, no navegador: o estado, a partida, os cliques delegados, as abas e o menu "Mais ações". É texto
// dentro de crase: uma crase solta aqui fecha a string. Quem junta os pedaços é painel-js.js.

import { jsonParaScript } from '../html.js';
import { ICONES } from './painel-cartao.js';

export const INICIO_JS = `
    // Daqui até o fecha-script tudo vive dentro de um template literal: uma
    // crase solta, em comentário ou string, encerra a string e quebra o módulo.
    // Ícones: a MESMA fonte do servidor.
    const ICONES = ${jsonParaScript(ICONES)};
    // O que só um pedaço do painel usa (src/navegador/) vem quando é preciso, uma vez.
    const pedidos = {};
    function modulo(nome) {
      if (!pedidos[nome]) pedidos[nome] = new Promise(function(ok, falha) {
        const s = document.createElement('script');
        s.src = MODULOS[nome];
        s.onload = ok;
        s.onerror = function() { delete pedidos[nome]; s.remove(); falha(new Error('sem conexão. Tente de novo.')); };
        document.head.appendChild(s);
      });
      return pedidos[nome];
    }
    // Menu "Mais ações" aberto agora (no máximo um). Declarado aqui em cima:
    // renderEventList() o fecha e roda já na inicialização.
    let menuAberto = null;
    // As capas já aceitam arrastar? Aqui em cima pelo mesmo motivo: recuperar um
    // rascunho desenha a lista de capas na inicialização.
    let ordenando = false;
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
    // servidor ficam em dashboardHTML, com escape (html.js) e safeUrl (urls.js)).
    const ajudaCard = { esc: esc, safeUrl: safeUrl, rotulo: st => STATUS_LABELS[st] || st, atrasado: isOverdue, icones: ICONES };
    // Espelha isOverdue() da versão SSR acima — mesma regra, dois contextos
    // (Worker no request inicial, browser depois de cada ação).
    function isOverdue(e) {
      const st = e.status || 'entregue';
      if (!e.promisedDate || st === 'entregue' || st === 'arquivado') return false;
      return e.promisedDate < hojeEmSaoPaulo();
    }
    // Cópia de hojeEmSaoPaulo() de datas.js (#192): o navegador do dono pode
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

    // Ao abrir uma janela, o foco vai para dentro dela logo depois. Quem já está num campo não o
    // perde: numa máquina lenta isto atrasa, a pessoa já digitava, e a barra de espaço caía no
    // botão "Fechar".
    function focaAoAbrir(janela, alvo, ms) {
      setTimeout(function() {
        const a = document.activeElement;
        if (!janela.isConnected || (a && janela.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
        const el = alvo();
        if (el) el.focus();
      }, ms);
    }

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
`;
