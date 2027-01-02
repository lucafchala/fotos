// O script do painel, no navegador: a aba Métricas: gráficos, filtros e as contas. É texto
// dentro de crase: uma crase solta aqui fecha a string. Quem junta os pedaços é painel-js.js.

export const METRICAS_JS = `
    // ---- Métricas ----
    // Duas leituras em paralelo, cada uma com o seu erro: o total desde
    // sempre (/api/metrics, como antes) e a série por dia (/api/metrics/diario,
    // v2). Uma falhar não apaga a outra da tela.
    //
    // Por que não atualiza sozinho de minuto em minuto: cada leitura passa
    // pela sessão, e uma sessão que se renova sozinha nunca cai por
    // inatividade — o painel aberto e esquecido num computador ficaria logado
    // para sempre. O botão "Atualizar" faz a mesma leitura quando o dono quer.
    async function loadMetrics(btn) {
      const body = document.getElementById('metrics-body');
      const exportBtn = document.getElementById('metrics-export');
      if (btn) btn.disabled = true;
      const lido = p => p.then(d => ({ ok: true, d: d }), () => ({ ok: false, d: null }));
      const [totais, serie] = await Promise.all([
        lido(api('GET', '/api/metrics')),
        lido(api('GET', '/api/metrics/diario?dias=180')),
      ]);
      if (btn) btn.disabled = false;
      if (totais.ok) {
        metricsLoaded = true;
        metricsData = Array.isArray(totais.d) ? totais.d : [];
        if (exportBtn) exportBtn.style.display = metricsData.length ? 'inline-flex' : 'none';
        if (!metricsData.length) body.innerHTML = '<p class="empty">Nenhuma visualização ainda.</p>';
        else renderMetrics();
      } else {
        if (exportBtn) exportBtn.style.display = 'none';
        body.innerHTML = '<p class="empty">Erro ao carregar métricas.</p>';
      }
      serieDiaria = serie.ok && serie.d && Array.isArray(serie.d.dias) ? serie.d : null;
      const quando = document.getElementById('metrics-atualizado');
      if (quando) quando.textContent = totais.ok || serie.ok ? 'atualizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
      renderOpcoesProjeto();
      renderMetricas();
      // Depois e à parte: depende da Cloudflare e não pode segurar o resto.
      const perf = await lido(api('GET', '/api/metrics/desempenho'));
      renderDesempenho(perf.ok ? perf.d : null);
    }

    // As faixas são as do Google para Web Vitals: até a primeira é bom, até a
    // segunda é médio. O texto diz a faixa; a cor sozinha não diria.
    const DESEMPENHO = [
      { k: 'lcp', nome: 'Foto principal na tela', bom: 2500, medio: 4000, texto: v => (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' s' },
      { k: 'inp', nome: 'Resposta ao toque', bom: 200, medio: 500, texto: v => fmtN(v) + ' ms' },
      { k: 'cls', nome: 'Página pulando', bom: 0.1, medio: 0.25, texto: v => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) },
    ];
    function renderDesempenho(d) {
      const el = document.getElementById('desempenho');
      if (!el) return;
      const aviso = t => { el.innerHTML = '<p class="metrics-nota">' + t + '</p>'; };
      if (!d) return aviso('Não deu para ler agora. Toque em Atualizar para tentar de novo.');
      const paginas = [['gallery', 'Página inicial'], ['event', 'Projeto']].filter(p => d.paginas && d.paginas[p[0]]);
      if (!paginas.length && !(d.erros || []).length) return aviso('Nenhuma medição ainda. A conta usa 1 em cada 10 visitas dos últimos 7 dias.');
      let h = '';
      if (paginas.length) {
        h = '<div class="tabela-rolavel" tabindex="0" role="region" aria-label="Desempenho por página"><table class="metrics-table"><thead><tr><th scope="col">Página</th>'
          + DESEMPENHO.map(m => '<th scope="col">' + m.nome + '</th>').join('') + '</tr></thead><tbody>'
          + paginas.map(p => '<tr><th scope="row">' + p[1] + '</th>' + DESEMPENHO.map(m => {
            const x = d.paginas[p[0]][m.k];
            if (!x) return '<td>—</td>';
            const faixa = x.p75 <= m.bom ? 'bom' : x.p75 <= m.medio ? 'médio' : 'ruim';
            return '<td>' + m.texto(x.p75) + ' <span class="faixa-perf" data-faixa="' + faixa + '">' + faixa + '</span></td>';
          }).join('') + '</tr>').join('') + '</tbody></table></div>';
      }
      const erros = d.erros || [];
      h += '<h3 class="perf-erros-t">Erros mais comuns no navegador</h3>'
        + (erros.length ? '<ul class="perf-erros">' + erros.map(e => '<li><code>' + esc(e.msg || e.tipo) + '</code> <span>' + fmtN(e.n) + (e.n === 1 ? ' vez' : ' vezes') + '</span></li>').join('') + '</ul>'
          : '<p class="metrics-nota">Nenhum nos últimos 7 dias.</p>');
      el.innerHTML = h;
    }

    function renderOpcoesProjeto() {
      const sel = document.getElementById('metrics-projeto');
      if (!sel) return;
      const lista = [...events].sort((a, b) => String(a.title || a.slug).localeCompare(String(b.title || b.slug), 'pt-BR'));
      if (metricsProjeto && !lista.some(e => e.slug === metricsProjeto)) metricsProjeto = '';
      sel.innerHTML = '<option value="">Todos os projetos</option>'
        + lista.map(e => '<option value="' + esc(e.slug) + '">' + esc(e.title || e.slug) + '</option>').join('');
      sel.value = metricsProjeto;
    }

    function tituloDoProjeto(slug) {
      const e = events.find(x => x.slug === slug);
      return e && e.title ? e.title : slug;
    }

    function fmtN(n) { return Math.round(n || 0).toLocaleString('pt-BR'); }

    // Tudo o que depende do filtro, de uma vez.
    function renderMetricas() {
      document.querySelectorAll('#metrics-periodo .chip').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.dias) === metricsPeriodo)));
      recorteAtual = serieDiaria ? recorteMetricas(serieDiaria, metricsPeriodo, metricsProjeto) : null;
      renderResumoMetricas();
      renderGraficoAcessos();
      renderBaixadas();
      renderSemana();
      renderPortao();
      renderRanking();
      renderGaleria();
    }

    function escolhePeriodo(el) {
      const n = Number(el.dataset.dias);
      if (![7, 30, 90].includes(n)) return;
      metricsPeriodo = n;
      try { sessionStorage.setItem('painel:periodo', String(n)); } catch (e) {}
      renderMetricas();
    }
    function escolheProjeto(el) {
      metricsProjeto = el.value || '';
      renderMetricas();
    }
    // Tocar num projeto da lista foca os gráficos nele; tocar de novo volta a
    // todos. Leva a tela até o gráfico, que é o que mudou.
    function focaProjeto(slug) {
      metricsProjeto = metricsProjeto === slug ? '' : slug;
      const sel = document.getElementById('metrics-projeto');
      if (sel) sel.value = metricsProjeto;
      renderMetricas();
      const bloco = document.getElementById('bloco-acessos');
      const calmo = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (bloco && metricsProjeto) bloco.scrollIntoView({ behavior: calmo ? 'auto' : 'smooth', block: 'start' });
    }
    function ordenaRanking(el) {
      if (!['views', 'driveClicks', 'galeria', 'baixadas', 'taxa'].includes(el.dataset.ordem)) return;
      metricsOrdem = el.dataset.ordem;
      if (serieDiaria) renderMetricas(); else renderRanking();
    }
    function alternaTabelaAcessos() {
      tabelaAcessosAberta = !tabelaAcessosAberta;
      renderTabelaAcessos();
    }

    // Os números do topo: o período escolhido, comparado com o período
    // anterior de mesmo tamanho. Sem série por dia ainda (logo depois da
    // atualização), mostra os totais desde o início, como antes.
    function renderResumoMetricas() {
      const el = document.getElementById('metrics-resumo');
      if (!el) return;
      const card = (num, lab, det, dica) => '<div class="resumo-card"' + (dica ? ' title="' + dica + '"' : '') + '><div class="resumo-num">' + num + '</div><div class="resumo-lab">' + lab + '</div>' + (det ? '<div class="resumo-delta">' + det + '</div>' : '') + '</div>';
      const r = recorteAtual;
      if (!r || !serieDiaria.primeiroDia) {
        if (!metricsData.length) { el.hidden = true; return; }
        const totV = metricsData.reduce((t, m) => t + (m.views || 0), 0);
        const totD = metricsData.reduce((t, m) => t + (m.driveClicks || 0), 0);
        const totG = metricsData.reduce((t, m) => t + (m.galeriaViews || 0), 0);
        const totB = metricsData.reduce((t, m) => t + (m.baixarRedes || 0) + (m.baixarMax || 0), 0);
        el.innerHTML = card(fmtN(totV), 'Visitas', 'desde o início')
          + card(fmtN(totD), 'Abriram o Drive', 'desde o início')
          + card(fmtN(totG), 'Abriram a galeria', 'desde o início')
          + card(fmtN(totB), 'Fotos baixadas', 'na galeria, desde o início')
          + card(totV ? pctTaxa(totD + totG, totV) + '%' : '—', 'Taxa de abertura', 'desde o início', DICA_TAXA);
        el.hidden = false;
        return;
      }
      const periodo = 'nos últimos ' + metricsPeriodo + ' dias';
      // Taxa = quem abriu as fotos (Drive OU galeria) ÷ visitas. Desde a
      // galeria (v2.1) ela é o caminho principal: contar só o Drive faria
      // parecer que o interesse caiu.
      const taxa = pctTaxa(r.totD + r.totG, r.totV);
      const taxaAnt = pctTaxa(r.antD + r.antG, r.antV);
      const dV = r.temAnterior ? htmlVariacao(variacao(r.totV, r.antV), '%') : '';
      const dD = r.temAnterior ? htmlVariacao(variacao(r.totD, r.antD), '%') : '';
      const dG = r.temAnterior ? htmlVariacao(variacao(r.totG, r.antG), '%') : '';
      const dB = r.temAnterior ? htmlVariacao(variacao(r.totR + r.totM, r.antB), '%') : '';
      const dT = r.temAnterior && taxa !== null && taxaAnt !== null ? htmlVariacao({ dir: Math.sign(taxa - taxaAnt), valor: Math.abs(taxa - taxaAnt) }, ' p.p.') : '';
      const hojeV = r.views[r.views.length - 1] || 0;
      const hojeD = r.drive[r.drive.length - 1] || 0;
      const hojeG = r.galeria[r.galeria.length - 1] || 0;
      el.innerHTML = card(fmtN(r.totV), 'Visitas', dV || periodo)
        + card(fmtN(r.totD), 'Abriram o Drive', dD || periodo)
        + card(fmtN(r.totG), 'Abriram a galeria', dG || periodo)
        + card(fmtN(r.totR + r.totM), 'Fotos baixadas', dB || (fmtN(r.totR) + ' para redes · ' + fmtN(r.totM) + ' no máximo'))
        + card(taxa === null ? '—' : taxa + '%', 'Taxa de abertura', dT || 'Drive ou galeria ÷ visitas, até 100%', DICA_TAXA)
        + card(fmtN(hojeV), 'Hoje', fmtN(hojeD) + ' Drive · ' + fmtN(hojeG) + ' galeria');
      el.hidden = false;
    }

    function htmlVariacao(v, unidade) {
      if (!v) return '';
      const base = ' vs. ' + metricsPeriodo + ' dias antes';
      if (!v.dir) return 'igual' + base;
      return '<span aria-hidden="true">' + (v.dir > 0 ? '▲' : '▼') + '</span><span class="sr-only">' + (v.dir > 0 ? 'alta de' : 'queda de') + '</span> '
        + v.valor.toLocaleString('pt-BR') + unidade + base;
    }

    // A contagem de aberturas da galeria até 13/12/2026 (v6.5.0) contava também
    // o indexador da busca pelo rosto (o álbum inteiro a cada 5 min) e cada
    // página aberta no domínio do álbum (o cookie de "uma vez por hora" não
    // voltava lá). Os dias antigos não têm como ser corrigidos: o painel avisa.
    const GALERIA_CONTAGEM_CERTA = '2026-12-14';
    const NOTA_GALERIA_INFLADA = 'Até 13/12/2026, “Abriram a galeria” contava também o indexador da busca pelo rosto e cada página aberta no entrenos2026.com: esses dias estão inflados (no Entre Nós, perto de 10 mil por dia a mais). Do dia 14 em diante, a contagem é uma por navegador por hora.';
    // E a de cada capítulo, até a 6.37.2: a página que o Chrome buscava antes do clique não contava.
    const CAPITULO_CONTAGEM_CERTA = '2027-01-03';
    const NOTA_CAPITULO_FALTA = 'Até 02/01/2027, quem passava de um capítulo para outro pelo Chrome quase não entrava na conta: esses dias estão abaixo do real.';
    function renderGraficoAcessos() {
      const box = document.getElementById('grafico-acessos');
      if (!box) return;
      const desc = document.getElementById('acessos-desc');
      const leg = document.getElementById('acessos-legenda');
      const nota = document.getElementById('acessos-nota');
      escondeCruz();
      box.querySelectorAll('svg, .grafico-vazio').forEach(n => n.remove());
      geoAcessos = null;
      const vazio = texto => { leg.innerHTML = ''; nota.textContent = ''; box.insertAdjacentHTML('afterbegin', '<div class="grafico-vazio">' + texto + '</div>'); };
      const r = recorteAtual;
      const quem = metricsProjeto ? tituloDoProjeto(metricsProjeto) : 'todos os projetos';
      if (!serieDiaria) {
        desc.textContent = 'Não deu para carregar a contagem por dia.';
        vazio('Não deu para carregar a contagem por dia. Toque em “Atualizar” para tentar de novo.');
      } else if (!serieDiaria.primeiroDia) {
        desc.textContent = 'Visitas e aberturas do Drive e da galeria por dia — ' + quem + '.';
        vazio('A contagem por dia começa com a versão 2.0 e ainda não há nenhum dia contado. A próxima visita já aparece aqui; os totais desde o início estão no fim da página.');
      } else {
        const largura = Math.max(240, Math.round(box.clientWidth || 0));
        const res = svgLinhas({
          largura: largura,
          altura: largura < 560 ? 220 : 260,
          dias: r.dias,
          rotulosFim: largura >= 560,
          series: [
            { nome: 'Visitas', curto: 'Visitas', cor: COR_VISITAS, valores: r.views },
            { nome: 'Abriram o Drive', curto: 'Drive', cor: COR_DRIVE, valores: r.drive },
            { nome: 'Abriram a galeria', curto: 'Galeria', cor: COR_GALERIA, valores: r.galeria },
          ],
        });
        box.insertAdjacentHTML('afterbegin', res.svg);
        geoAcessos = res.geo;
        const item = (cor, nome, total) => '<span><i style="background:' + cor + '"></i>' + nome + ' <b>' + fmtN(total) + '</b></span>';
        leg.innerHTML = item(COR_VISITAS, 'Visitas', r.totV) + item(COR_DRIVE, 'Abriram o Drive', r.totD) + item(COR_GALERIA, 'Abriram a galeria', r.totG);
        const pico = indicePico(r.views);
        desc.textContent = 'Últimos ' + metricsPeriodo + ' dias, ' + quem + '.'
          + (pico >= 0 ? ' Pico: ' + fmtN(r.views[pico]) + ' visitas em ' + diaLongo(r.dias[pico]) + '.' : '');
        nota.textContent = (serieDiaria.primeiroDia > r.dias[0]
          ? 'A contagem por dia começou em ' + diaLongo(serieDiaria.primeiroDia) + ' (versão 2.0). Antes disso a linha fica em branco: não é zero, é que não havia contagem por dia. Os totais desde o início estão no fim da página. '
          : '') + (r.dias[0] < GALERIA_CONTAGEM_CERTA ? NOTA_GALERIA_INFLADA + ' ' : '')
          + 'O último dia é hoje, ainda em andamento: a queda no fim da linha é só isso.';
      }
      box.setAttribute('aria-label', 'Gráfico de linhas. ' + desc.textContent + (geoAcessos ? ' Use as setas para percorrer os dias, ou abra a tabela.' : ''));
      renderTabelaAcessos();
    }

    // Downloads da galeria por dia, nas duas versões. O mesmo desenho de
    // linhas do gráfico de acessos, sem a cruz (o número de cada dia está na
    // tabela de acessos).
    function renderBaixadas() {
      const box = document.getElementById('grafico-baixadas');
      const desc = document.getElementById('baixadas-desc');
      const leg = document.getElementById('baixadas-legenda');
      if (!box || !desc || !leg) return;
      box.innerHTML = '';
      const r = recorteAtual;
      const quem = metricsProjeto ? tituloDoProjeto(metricsProjeto) : 'todos os projetos';
      if (!serieDiaria || !serieDiaria.primeiroDia || !r) {
        desc.textContent = 'Ainda não há contagem por dia.';
        leg.innerHTML = '';
        return;
      }
      if (!r.totR && !r.totM) {
        desc.textContent = 'Nenhuma foto baixada na galeria nos últimos ' + metricsPeriodo + ' dias — ' + quem + '.';
        leg.innerHTML = '';
        box.innerHTML = '<div class="grafico-vazio">Quando alguém baixar uma foto pela galeria do site, ela aparece aqui.</div>';
        return;
      }
      const largura = Math.max(240, Math.round(box.clientWidth || 0));
      const res = svgLinhas({
        largura: largura,
        altura: largura < 560 ? 180 : 210,
        dias: r.dias,
        rotulosFim: largura >= 560,
        series: [
          { nome: 'Para redes', curto: 'Redes', cor: COR_REDES, valores: r.redes },
          { nome: 'Tamanho máximo', curto: 'Máximo', cor: COR_MAX, valores: r.max },
        ],
      });
      box.innerHTML = res.svg;
      const item = (cor, nome, total) => '<span><i style="background:' + cor + '"></i>' + nome + ' <b>' + fmtN(total) + '</b></span>';
      leg.innerHTML = item(COR_REDES, 'Para redes', r.totR) + item(COR_MAX, 'Tamanho máximo', r.totM);
      desc.textContent = 'Últimos ' + metricsPeriodo + ' dias, ' + quem + ': ' + fmtN(r.totR + r.totM) + ' fotos baixadas.';
      box.setAttribute('aria-label', 'Gráfico de linhas. ' + desc.textContent + ' ' + fmtN(r.totR) + ' para redes e ' + fmtN(r.totM) + ' no tamanho máximo.');
    }

    function renderTabelaAcessos() {
      const t = document.getElementById('acessos-tabela');
      const btn = document.getElementById('acessos-ver-tabela');
      if (!t) return;
      t.hidden = !tabelaAcessosAberta;
      if (btn) {
        btn.setAttribute('aria-expanded', String(tabelaAcessosAberta));
        btn.textContent = tabelaAcessosAberta ? 'Ocultar tabela' : 'Ver como tabela';
      }
      if (!tabelaAcessosAberta) return;
      const r = recorteAtual;
      if (!r || !serieDiaria.primeiroDia) { t.innerHTML = '<p class="empty">Ainda não há contagem por dia.</p>'; return; }
      let linhas = '';
      for (let i = r.dias.length - 1; i >= 0; i--) {
        const sem = r.views[i] === null;
        const n = v => sem ? '—' : fmtN(v);
        linhas += '<tr><td>' + diaLongo(r.dias[i]) + '</td><td>' + n(r.views[i]) + '</td><td>' + n(r.drive[i]) + '</td><td>' + n(r.galeria[i]) + '</td><td>' + n(r.redes[i]) + '</td><td>' + n(r.max[i]) + '</td></tr>';
      }
      t.innerHTML = '<table class="metrics-table"><caption class="sr-only">Acessos por dia, do mais recente ao mais antigo</caption>'
        + '<thead><tr><th scope="col">Dia</th><th scope="col">Visitas</th><th scope="col">Abriram o Drive</th><th scope="col">Abriram a galeria</th><th scope="col">Baixadas para redes</th><th scope="col">Baixadas no máximo</th></tr></thead><tbody>' + linhas + '</tbody></table>';
    }

    // ---- A cruz do gráfico: ponteiro, toque e teclado ----
    function escondeCruz() {
      const box = document.getElementById('grafico-acessos');
      const dica = document.getElementById('dica-acessos');
      if (dica) dica.hidden = true;
      const cruz = box && box.querySelector('.cruz');
      if (cruz) cruz.setAttribute('visibility', 'hidden');
    }
    function mostraCruz(i, anunciar) {
      const box = document.getElementById('grafico-acessos');
      const r = recorteAtual, g = geoAcessos;
      const svg = box && box.querySelector('svg');
      if (!r || !g || !svg) return;
      let ini = 0;
      while (ini < g.n - 1 && r.views[ini] === null) ini++;
      i = Math.max(ini, Math.min(g.n - 1, i));
      cruzIdx = i;
      const x = geoX(g, i);
      const cruz = svg.querySelector('.cruz');
      cruz.setAttribute('visibility', 'visible');
      const linha = cruz.querySelector('line');
      linha.setAttribute('x1', String(x));
      linha.setAttribute('x2', String(x));
      const pontos = cruz.querySelectorAll('circle');
      [r.views, r.drive, r.galeria].forEach((vals, k) => {
        const v = vals[i];
        pontos[k].setAttribute('cx', String(x));
        pontos[k].setAttribute('cy', String(geoY(g, v || 0)));
        pontos[k].setAttribute('visibility', v === null ? 'hidden' : 'visible');
      });
      const linhaDica = (cor, nome, v) => '<div class="dica-linha"><i style="background:' + cor + '"></i>' + nome + '<b>' + (v === null ? '—' : fmtN(v)) + '</b></div>';
      const dica = document.getElementById('dica-acessos');
      dica.innerHTML = '<div class="dica-dia">' + diaLongo(r.dias[i]) + (i === g.n - 1 ? ' (hoje, até agora)' : '') + '</div>'
        + linhaDica(COR_VISITAS, 'Visitas', r.views[i]) + linhaDica(COR_DRIVE, 'Abriram o Drive', r.drive[i]) + linhaDica(COR_GALERIA, 'Abriram a galeria', r.galeria[i]);
      dica.hidden = false;
      // Onde a dica fica: nunca em cima do ponto que ela descreve. Primeiro
      // tenta o alto, AO LADO da cruz (do lado com mais espaço). No celular a
      // dica pode não caber de lado nenhum; aí ela vai, nesta ordem, para cima
      // do ponto mais alto, para baixo do mais baixo, para o vão entre os dois
      // — e, se nada disso couber, para cima do gráfico (sobre a legenda, que
      // ela repete), onde não cobre dado nenhum.
      const escala = svg.getBoundingClientRect().width / g.largura || 1;
      const xPx = x * escala;
      const larg = box.clientWidth, alt = box.clientHeight;
      const dw = dica.offsetWidth, dh = dica.offsetHeight;
      let esq, topo = 0;
      if (xPx - dw - 12 >= 0 && (xPx > larg / 2 || xPx + 12 + dw > larg)) esq = xPx - dw - 12;
      else if (xPx + 12 + dw <= larg) esq = xPx + 12;
      else {
        esq = Math.max(0, Math.min(larg - dw, xPx - dw / 2));
        // Os TRÊS pontos da cruz (a galeria ficava de fora e a dica podia cobri-la).
        const ys = [r.views[i], r.drive[i], r.galeria[i]].filter(v => v !== null && v !== undefined).map(v => geoY(g, v) * escala);
        ys.sort((p, q) => p - q);
        const alto = ys.length ? ys[0] : 0, baixo = ys.length ? ys[ys.length - 1] : 0;
        // O vão entre dois pontos VIZINHOS (com três pontos, o vão entre o mais
        // alto e o mais baixo podia ter o do meio dentro).
        let vao = -1;
        for (let k = 0; k + 1 < ys.length; k++) if (ys[k + 1] - ys[k] >= dh + 20) { vao = ys[k] + 10; break; }
        if (alto - dh - 10 >= 0) topo = alto - dh - 10;
        else if (baixo + 10 + dh <= alt) topo = baixo + 10;
        else if (vao >= 0) topo = vao;
        else topo = -dh - 8;
      }
      dica.style.transform = 'translate(' + Math.round(esq) + 'px,' + Math.round(topo) + 'px)';
      if (anunciar) {
        const an = document.getElementById('acessos-anuncio');
        if (an) an.textContent = diaLongo(r.dias[i]) + ': ' + (r.views[i] === null ? 'sem contagem' : fmtN(r.views[i]) + ' visitas, ' + fmtN(r.drive[i]) + ' abriram o Drive' + (r.galeria[i] === null ? '' : ', ' + fmtN(r.galeria[i]) + ' abriram a galeria'));
      }
    }

    // A semana: média por dia da semana no período.
    const NOMES_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    const PLURAL_SEMANA = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
    function renderSemana() {
      const box = document.getElementById('grafico-semana');
      const leitura = document.getElementById('semana-leitura');
      if (!box) return;
      const r = recorteAtual;
      if (!r || !serieDiaria.primeiroDia) {
        box.innerHTML = '<div class="grafico-vazio">Ainda não há contagem por dia.</div>';
        dicasSemana = [];
        if (leitura) leitura.textContent = '';
        return;
      }
      const sem = mediaPorSemana(r.dias, r.views);
      const fmtMedia = v => v.toLocaleString('pt-BR', { maximumFractionDigits: v < 10 ? 1 : 0 });
      dicasSemana = sem.map((x, w) => NOMES_SEMANA[w] + ': média de ' + fmtMedia(x.media) + ' visitas'
        + (x.dias ? ' (' + x.dias + ' ' + (x.dias === 1 ? NOMES_SEMANA[w].toLowerCase() : PLURAL_SEMANA[w]) + ' no período)' : ' (nenhum no período)'));
      const largura = Math.max(220, Math.round(box.clientWidth || 0));
      box.innerHTML = svgColunas({
        largura: largura, altura: 190, cor: COR_VISITAS,
        rotulos: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'],
        valores: sem.map(x => x.media), dicas: dicasSemana, formata: fmtMedia,
      }) + '<ul class="sr-only">' + dicasSemana.map(t => '<li>' + t + '</li>').join('') + '</ul>';
      let top = -1;
      sem.forEach((x, w) => { if (x.media > 0 && (top < 0 || x.media > sem[top].media)) top = w; });
      if (leitura) leitura.textContent = top >= 0 ? 'Dia mais movimentado: ' + NOMES_SEMANA[top].toLowerCase() + ', com média de ' + fmtMedia(sem[top].media) + ' visitas. Toque numa coluna para ver o número.' : 'Nenhuma visita no período.';
    }

    // O portão: quantos acessos ao Drive foram liberados por cada modo.
    function renderPortao() {
      const el = document.getElementById('grafico-portao');
      if (!el) return;
      const d = serieDiaria;
      if (!d || !d.gate) { el.innerHTML = '<p class="metrics-nota">Sem dados do portão.</p>'; return; }
      const ini = Math.max(0, d.dias.length - metricsPeriodo);
      const modos = [['turnstile', 'Verificação automática'], ['email', 'Código por e-mail'], ['noscript', 'Sem JavaScript']];
      const vals = modos.map(m => (d.gate[m[0]] || []).slice(ini).reduce((t, v) => t + (v || 0), 0));
      const tot = vals.reduce((a, b) => a + b, 0);
      const sempre = Object.values(d.gateTotal || {}).reduce((a, b) => a + (b || 0), 0);
      const rodape = '<p class="metrics-nota">' + fmtN(tot) + ' acesso' + (tot === 1 ? '' : 's') + ' liberado' + (tot === 1 ? '' : 's') + ' nos últimos ' + metricsPeriodo + ' dias'
        + (sempre ? '; ' + fmtN(sempre) + ' desde que esta contagem existe (versão 2.0).' : '.') + '</p>';
      if (!tot) { el.innerHTML = rodape; return; }
      const max = Math.max(...vals);
      el.innerHTML = modos.map((m, i) => '<div><div class="barra-rot"><span>' + m[1] + '</span><b>' + fmtN(vals[i]) + ' · ' + Math.round(vals[i] / tot * 100) + '%</b></div>'
        + '<div class="barra-trilho"><i style="width:' + (vals[i] ? Math.max(1, vals[i] / max * 100) : 0).toFixed(1) + '%;background:' + COR_PORTAO + '"></i></div></div>').join('') + rodape;
    }

    // Cada projeto no período, com a barra da ordem escolhida e a curva das
    // visitas por dia (sparkline).
    function renderRanking() {
      const el = document.getElementById('metrics-ranking');
      if (!el) return;
      const d = serieDiaria;
      if (!d || !d.primeiroDia) { el.innerHTML = '<p class="empty">Ainda não há contagem por dia — os totais estão logo abaixo.</p>'; return; }
      const ini = Math.max(0, d.dias.length - metricsPeriodo);
      const linhas = [];
      for (const slug of Object.keys(d.projetos)) {
        const p = d.projetos[slug];
        const somaDe = arr => (arr || []).slice(ini).reduce((a, b) => a + b, 0);
        const v = p.views.slice(ini);
        const tv = somaDe(p.views), tc = somaDe(p.driveClicks), tg = somaDe(p.galeria);
        const tb = somaDe(p.baixarRedes) + somaDe(p.baixarMax);
        if (!tv && !tc && !tg && !tb) continue;
        linhas.push({ slug: slug, titulo: tituloDoProjeto(slug), views: tv, driveClicks: tc, galeria: tg, baixadas: tb, taxa: taxaAbertura(tc + tg, tv),
          serie: v.map((x, i) => d.dias[ini + i] < d.primeiroDia ? null : x) });
      }
      if (!linhas.length) { el.innerHTML = '<p class="empty">Nenhuma visita nos últimos ' + metricsPeriodo + ' dias.</p>'; return; }
      const k = metricsOrdem;
      linhas.sort((a, b) => (b[k] - a[k]) || (b.views - a.views) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
      const maxV = Math.max(1, ...linhas.map(l => l.views));
      const maxD = Math.max(1, ...linhas.map(l => l.driveClicks));
      const maxG = Math.max(1, ...linhas.map(l => l.galeria));
      const maxB = Math.max(1, ...linhas.map(l => l.baixadas));
      const barra = l => k === 'views' ? { pct: l.views / maxV * 100, cor: COR_VISITAS }
        : k === 'driveClicks' ? { pct: l.driveClicks / maxD * 100, cor: COR_DRIVE }
        : k === 'galeria' ? { pct: l.galeria / maxG * 100, cor: COR_GALERIA }
        : k === 'baixadas' ? { pct: l.baixadas / maxB * 100, cor: COR_REDES }
        : { pct: l.taxa * 100, cor: COR_GALERIA };
      const semVisita = Math.max(0, events.length - linhas.length);
      el.innerHTML = linhas.map(l => {
        const b = barra(l);
        return '<button type="button" class="rank-item" data-action="focaProjeto" data-slug="' + esc(l.slug) + '" aria-pressed="' + (l.slug === metricsProjeto) + '">'
          + '<span class="rank-nome">' + esc(l.titulo) + '</span>'
          + '<span class="rank-num">' + fmtN(l.views) + ' visitas · ' + fmtN(l.driveClicks) + ' Drive · ' + fmtN(l.galeria) + ' galeria · ' + fmtN(l.baixadas) + ' baixadas · ' + (l.views ? Math.round(l.taxa * 100) + '%' : '—') + '</span>'
          + '<span class="rank-barra"><span class="barra-trilho"><i style="width:' + Math.max(1, b.pct).toFixed(1) + '%;background:' + b.cor + '"></i></span>'
          + sparkline(l.serie, 72, 20, COR_VISITAS) + '</span></button>';
      }).join('') + (semVisita ? '<p class="rank-resto">' + semVisita + (semVisita === 1 ? ' projeto sem visita' : ' projetos sem visita') + ' no período.</p>' : '');
    }

    // ---- Métricas: aba Galeria ----
    // Role=tablist com setas, Home e End. Só uma aba na ordem do Tab
    // (tabindex roving); a outra se alcança pelas setas.
    function escolheAbaMetricas(aba, foco) {
      if (aba !== 'geral' && aba !== 'galeria') return;
      metricsAba = aba;
      ['geral', 'galeria'].forEach(function (a) {
        const t = document.getElementById('mtab-' + a);
        const p = document.getElementById('mpanel-' + a);
        const ativa = a === aba;
        if (t) { t.setAttribute('aria-selected', String(ativa)); t.tabIndex = ativa ? 0 : -1; if (ativa && foco) t.focus(); }
        if (p) p.hidden = !ativa;
      });
      if (aba === 'galeria') renderGaleria();
      else renderMetricas();
    }
    document.addEventListener('keydown', function (ev) {
      const t = ev.target && ev.target.closest ? ev.target.closest('[role="tab"][data-aba]') : null;
      if (!t) return;
      const abas = ['geral', 'galeria'];
      let i = abas.indexOf(t.dataset.aba);
      if (ev.key === 'ArrowRight') i = (i + 1) % abas.length;
      else if (ev.key === 'ArrowLeft') i = (i + abas.length - 1) % abas.length;
      else if (ev.key === 'Home') i = 0;
      else if (ev.key === 'End') i = abas.length - 1;
      else return;
      ev.preventDefault();
      escolheAbaMetricas(abas[i], true);
    });

    function nomeDoCapitulo(slug, nomes) {
      if (nomes && Object.hasOwn(nomes, slug)) return nomes[slug];
      const t = String(slug).replace(/-/g, ' ');
      return t.charAt(0).toUpperCase() + t.slice(1);
    }

    function fmtRazao(v) { return v === null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }

    // Desenha a aba Galeria do projeto escolhido (ou da soma de todos).
    function renderGaleria() {
      if (metricsAba !== 'galeria') return;
      const desc = document.getElementById('galeria-desc');
      const res = document.getElementById('galeria-resumo');
      const csv = document.getElementById('galeria-csv');
      const g = serieDiaria && serieDiaria.primeiroDia ? recorteGaleria(serieDiaria, metricsPeriodo, metricsProjeto) : null;
      const quem = metricsProjeto ? tituloDoProjeto(metricsProjeto) : 'todos os projetos';
      const aberturas = document.getElementById('grafico-galeria-aberturas');
      const baixadas = document.getElementById('grafico-galeria-baixadas');
      const bloco = document.getElementById('bloco-galeria-capitulos');
      aberturas.innerHTML = '';
      baixadas.innerHTML = '';
      document.getElementById('galeria-aberturas-legenda').innerHTML = '';
      document.getElementById('galeria-baixadas-legenda').innerHTML = '';
      document.getElementById('galeria-aberturas-desc').textContent = '';
      document.getElementById('galeria-baixadas-desc').textContent = '';
      bloco.hidden = true;
      if (csv) csv.disabled = !g;
      if (!g) {
        desc.textContent = serieDiaria ? 'Ainda não há contagem por dia.' : 'Não deu para carregar a contagem por dia. Toque em Atualizar para tentar de novo.';
        res.hidden = true;
        return;
      }
      desc.textContent = 'Últimos ' + metricsPeriodo + ' dias, ' + quem + (metricsProjeto ? '' : '. Escolha um projeto no filtro para ver os capítulos') + '.';
      const card = (num, lab, det, dica) => '<div class="resumo-card"' + (dica ? ' title="' + dica + '"' : '') + '><div class="resumo-num">' + num + '</div><div class="resumo-lab">' + lab + '</div>' + (det ? '<div class="resumo-delta">' + det + '</div>' : '') + '</div>';
      const baixou = g.totR + g.totM;
      const dG = g.temAnterior ? htmlVariacao(variacao(g.totG, g.antG), '%') : '';
      const dB = g.temAnterior ? htmlVariacao(variacao(baixou, g.antB), '%') : '';
      const dR = g.temAnterior && g.razao !== null && g.razaoAnt !== null
        ? htmlVariacao({ dir: Math.sign(Math.round((g.razao - g.razaoAnt) * 10)), valor: Math.abs(Math.round((g.razao - g.razaoAnt) * 10) / 10) }, '') : '';
      res.innerHTML = card(fmtN(g.totG), 'Abriram a galeria', dG || 'nos últimos ' + metricsPeriodo + ' dias')
        + card(fmtN(baixou), 'Fotos baixadas', dB || (fmtN(g.totR) + ' para redes · ' + fmtN(g.totM) + ' no máximo'))
        + card(fmtRazao(g.razao), 'Baixadas por abertura', dR || 'fotos baixadas ÷ aberturas', 'Fotos baixadas ÷ aberturas da galeria no período. Pode passar de 1: uma pessoa baixa várias fotos.');
      res.hidden = false;

      const largura = Math.max(240, Math.round(aberturas.clientWidth || 0));
      const item = (cor, nome, total) => '<span><i style="background:' + cor + '"></i>' + nome + ' <b>' + fmtN(total) + '</b></span>';
      if (!g.totG) {
        aberturas.innerHTML = '<div class="grafico-vazio">Nenhuma abertura da galeria no período.</div>';
      } else {
        aberturas.innerHTML = svgLinhas({ largura: largura, altura: largura < 560 ? 180 : 210, dias: g.dias, rotulosFim: largura >= 560,
          series: [{ nome: 'Abriram a galeria', curto: 'Galeria', cor: COR_GALERIA, valores: g.galeria }] }).svg;
        document.getElementById('galeria-aberturas-legenda').innerHTML = item(COR_GALERIA, 'Abriram a galeria', g.totG);
        const pico = indicePico(g.galeria);
        document.getElementById('galeria-aberturas-desc').textContent = fmtN(g.totG) + ' aberturas.' + (pico >= 0 ? ' Pico: ' + fmtN(g.galeria[pico]) + ' em ' + diaLongo(g.dias[pico]) + '.' : '')
          + (g.dias[0] < GALERIA_CONTAGEM_CERTA ? ' ' + NOTA_GALERIA_INFLADA : '');
      }
      aberturas.setAttribute('aria-label', 'Gráfico de linhas. Aberturas da galeria por dia, ' + quem + ': ' + fmtN(g.totG) + ' no período.');
      if (!baixou) {
        baixadas.innerHTML = '<div class="grafico-vazio">Nenhuma foto baixada no período.</div>';
      } else {
        baixadas.innerHTML = svgLinhas({ largura: largura, altura: largura < 560 ? 180 : 210, dias: g.dias, rotulosFim: largura >= 560,
          series: [
            { nome: 'Para redes', curto: 'Redes', cor: COR_REDES, valores: g.redes },
            { nome: 'Tamanho máximo', curto: 'Máximo', cor: COR_MAX, valores: g.max },
          ] }).svg;
        document.getElementById('galeria-baixadas-legenda').innerHTML = item(COR_REDES, 'Para redes', g.totR) + item(COR_MAX, 'Tamanho máximo', g.totM);
        document.getElementById('galeria-baixadas-desc').textContent = fmtN(baixou) + ' fotos baixadas.';
      }
      baixadas.setAttribute('aria-label', 'Gráfico de linhas. Fotos baixadas por dia, ' + quem + ': ' + fmtN(g.totR) + ' para redes e ' + fmtN(g.totM) + ' no tamanho máximo.');

      // Capítulos: só com um projeto escolhido que tem capítulos ligados.
      const ev = events.find(function (x) { return x.slug === metricsProjeto; });
      if (ev && ev.galeriaCapitulos) {
        bloco.hidden = false;
        const lista = document.getElementById('galeria-capitulos');
        const dc = document.getElementById('galeria-capitulos-desc');
        if (!g.capitulos.length) {
          dc.textContent = 'Nenhum capítulo foi aberto no período.';
          lista.innerHTML = '';
        } else {
          dc.textContent = 'Aberturas de cada capítulo nos últimos ' + metricsPeriodo + ' dias' + (g.temAnterior ? ', com a variação sobre o período anterior' : '') + '.'
            + (g.dias[0] < CAPITULO_CONTAGEM_CERTA ? ' ' + NOTA_CAPITULO_FALTA : '');
          const max = Math.max(1, g.capitulos[0].total);
          lista.innerHTML = g.capitulos.map(function (c) {
            const v = g.temAnterior ? variacao(c.total, c.ant) : null;
            const delta = v ? ' · ' + (v.dir > 0 ? 'alta de ' : v.dir < 0 ? 'queda de ' : 'igual ') + (v.dir ? v.valor + '%' : '') : '';
            return '<li class="cap-item"><span class="cap-nome">' + esc(nomeDoCapitulo(c.slug, serieDiaria.nomesCapitulos && serieDiaria.nomesCapitulos[metricsProjeto])) + '</span><span class="cap-num">' + fmtN(c.total) + (c.total === 1 ? ' abertura' : ' aberturas') + delta + '</span>'
              + '<span class="barra-trilho"><i style="width:' + Math.max(1, c.total / max * 100).toFixed(1) + '%;background:' + COR_GALERIA + '"></i></span></li>';
          }).join('');
        }
      }
    }

    async function exportGaleriaCSV() {
      try {
        const d = serieDiaria || await api('GET', '/api/metrics/diario?dias=180');
        if (!d || !d.primeiroDia) return toast('Ainda não há contagem por dia para exportar.', 'err');
        const ini = Math.max(0, d.dias.findIndex(function (x) { return x >= d.primeiroDia; }));
        const rows = [];
        for (const slug of Object.keys(d.projetos).sort()) {
          if (metricsProjeto && slug !== metricsProjeto) continue;
          const p = d.projetos[slug];
          const caps = (d.capitulos && d.capitulos[slug]) || {};
          for (let i = ini; i < d.dias.length; i++) {
            const de = function (arr) { return (arr && arr[i]) || 0; };
            rows.push({ dia: d.dias[i], slug: slug, capitulo: '', aberturas: de(p.galeria), baixadas_redes: de(p.baixarRedes), baixadas_max: de(p.baixarMax) });
            for (const cap of Object.keys(caps).sort()) {
              rows.push({ dia: d.dias[i], slug: slug, capitulo: cap, aberturas: de(caps[cap]), baixadas_redes: '', baixadas_max: '' });
            }
          }
        }
        if (!rows.length) return toast('Nenhuma abertura da galeria por dia ainda.', 'err');
        downloadCSV('galeria-por-dia-' + csvDate() + '.csv', ['dia', 'slug', 'capitulo', 'aberturas', 'baixadas_redes', 'baixadas_max'], rows);
      } catch(err) {
        toast(err.message || 'Erro ao exportar a galeria por dia.', 'err');
      }
    }

    // ---- Métricas: contas puras ----
    // Sem DOM e sem estado de fora: tests/painel.test.js tira cada uma deste
    // arquivo e a executa no node (a mesma técnica dos pares cliente/servidor
    // de tests/security.test.js). Se mudar o nome ou a assinatura, o teste
    // avisa que precisa ser reapontado.

    // Escala do eixo y: topo "redondo" e de 3 a 6 linhas de grade, em passos
    // inteiros (contagem de gente não tem meia pessoa).
    function escalaMetricas(max) {
      const alvo = Math.max(4, Math.ceil(max));
      const bruto = alvo / 4;
      const pot = Math.pow(10, Math.floor(Math.log10(bruto)));
      const mult = pot >= 10 ? [1, 2, 2.5, 5, 10] : [1, 2, 5, 10];
      let passo = 10 * pot;
      for (const m of mult) { if (m * pot >= bruto) { passo = m * pot; break; } }
      const topo = Math.ceil(alvo / passo) * passo;
      const marcas = [];
      for (let v = 0; v <= topo; v += passo) marcas.push(v);
      return { topo: topo, marcas: marcas };
    }

    // O recorte do período: os N dias até hoje, somados em todos os projetos
    // (ou só no escolhido), e a soma dos N dias ANTERIORES para a comparação.
    // Dia anterior ao primeiro dia da série vale null — "sem dado", não zero:
    // antes dele a contagem por dia não existia. Comparação só quando o
    // período anterior inteiro já tinha contagem; senão a "queda" seria só o
    // começo da série.
    function recorteMetricas(d, n, slug) {
      const total = d.dias.length;
      const ini = Math.max(0, total - n);
      const projs = slug ? (d.projetos[slug] ? [d.projetos[slug]] : []) : Object.values(d.projetos);
      // Campo ausente vale zero: a série de antes da galeria (v2.2) só tinha
      // visitas e Drive.
      const soma = (campo, i) => projs.reduce((t, p) => t + ((p[campo] && p[campo][i]) || 0), 0);
      const views = [], drive = [], galeria = [], redes = [], max = [];
      for (let i = ini; i < total; i++) {
        const semDado = !d.primeiroDia || d.dias[i] < d.primeiroDia;
        views.push(semDado ? null : soma('views', i));
        drive.push(semDado ? null : soma('driveClicks', i));
        galeria.push(semDado ? null : soma('galeria', i));
        redes.push(semDado ? null : soma('baixarRedes', i));
        max.push(semDado ? null : soma('baixarMax', i));
      }
      const antIni = ini - n;
      const temAnterior = antIni >= 0 && !!d.primeiroDia && d.dias[antIni] >= d.primeiroDia;
      let antV = 0, antD = 0, antG = 0, antB = 0;
      if (temAnterior) {
        for (let i = antIni; i < ini; i++) {
          antV += soma('views', i); antD += soma('driveClicks', i); antG += soma('galeria', i);
          antB += soma('baixarRedes', i) + soma('baixarMax', i);
        }
      }
      const tot = arr => arr.reduce((t, v) => t + (v || 0), 0);
      return {
        dias: d.dias.slice(ini), views: views, drive: drive, galeria: galeria, redes: redes, max: max,
        totV: tot(views), totD: tot(drive), totG: tot(galeria), totR: tot(redes), totM: tot(max),
        antV: antV, antD: antD, antG: antG, antB: antB, temAnterior: temAnterior,
      };
    }

    // A aba Galeria: o recorte de recorteMetricas mais a razão baixadas ÷
    // aberturas (null sem abertura) e, com um projeto escolhido, o ranking de
    // capítulos (aberturas no período e no anterior, do maior para o menor).
    function recorteGaleria(d, n, slug) {
      const r = recorteMetricas(d, n, slug);
      const razao = r.totG > 0 ? (r.totR + r.totM) / r.totG : null;
      const razaoAnt = r.temAnterior && r.antG > 0 ? r.antB / r.antG : null;
      const total = d.dias.length;
      const ini = Math.max(0, total - n);
      const porCap = slug && d.capitulos && d.capitulos[slug] ? d.capitulos[slug] : {};
      const capitulos = Object.keys(porCap).map(function (c) {
        const arr = porCap[c];
        let t = 0, a = 0;
        for (let i = ini; i < total; i++) t += arr[i] || 0;
        if (r.temAnterior) for (let i = ini - n; i < ini; i++) a += arr[i] || 0;
        return { slug: c, total: t, ant: a };
      }).filter(function (c) { return c.total > 0; })
        .sort(function (x, y) { return (y.total - x.total) || x.slug.localeCompare(y.slug, 'pt-BR'); });
      return { dias: r.dias, galeria: r.galeria, redes: r.redes, max: r.max, totG: r.totG, totR: r.totR, totM: r.totM,
        antG: r.antG, antB: r.antB, temAnterior: r.temAnterior, razao: razao, razaoAnt: razaoAnt, capitulos: capitulos };
    }

    // Taxa de abertura = (abriram o Drive + abriram a galeria) ÷ visitas, de 0 a 1
    // e LIMITADA a 100%. Passava de 100%: quem chega à galeria pelo Google abre
    // a URL da galeria direto, sem passar pela página do projeto (que é onde
    // a visita é contada), então as aberturas podem superar as visitas. Mais
    // de 100% não é "mais de todos": é abertura sem visita, e o número honesto
    // para exibir é "100%". Sem visita, 0 (quem exibe mostra "—").
    function taxaAbertura(abertas, visitas) {
      if (!(visitas > 0) || !(abertas > 0)) return 0;
      return Math.min(1, abertas / visitas);
    }

    // O mesmo número em % inteiro para a tela, ou null sem visita.
    function pctTaxa(abertas, visitas) {
      return visitas > 0 ? Math.round(taxaAbertura(abertas, visitas) * 100) : null;
    }

    // Variação de um período para o outro, em % inteiro. null quando não há
    // base (o anterior foi zero): "+∞%" não informa nada.
    function variacao(atual, antes) {
      if (!antes) return null;
      const pct = Math.round((atual - antes) / antes * 100);
      return { dir: Math.sign(pct), valor: Math.abs(pct) };
    }

    // O dia de maior valor (o mais recente, no empate); -1 se nenhum passa de 0.
    function indicePico(valores) {
      let k = -1;
      valores.forEach((v, i) => { if (v !== null && v > 0 && (k < 0 || v >= valores[k])) k = i; });
      return k;
    }

    // Média por dia da semana (0 = domingo). Dia sem dado (null) não entra —
    // senão os dias de antes da contagem puxariam a média para baixo.
    function mediaPorSemana(dias, valores) {
      const soma = [0, 0, 0, 0, 0, 0, 0], qtd = [0, 0, 0, 0, 0, 0, 0];
      dias.forEach((dia, i) => {
        if (valores[i] === null) return;
        const w = new Date(dia + 'T12:00:00Z').getUTCDay();
        soma[w] += valores[i];
        qtd[w]++;
      });
      return soma.map((s, w) => ({ media: qtd[w] ? s / qtd[w] : 0, dias: qtd[w] }));
    }

    function diaCurto(dia) { return dia.slice(8, 10) + '/' + dia.slice(5, 7); }
    function diaLongo(dia) {
      return ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(dia + 'T12:00:00Z').getUTCDay()] + ', ' + diaCurto(dia);
    }

    // Quais dias ganham rótulo no eixo x: todos até 8; acima disso, uns cinco,
    // contados de HOJE para trás (o último rótulo é sempre hoje) e espaçados
    // por igual — o primeiro só entra se não encostar no segundo.
    function marcasX(n) {
      if (n <= 0) return [];
      if (n <= 8) return Array.from({ length: n }, (_, i) => i);
      const passo = Math.ceil((n - 1) / 4);
      const out = [];
      for (let i = n - 1; i >= 0; i -= passo) out.unshift(i);
      if (out[0] !== 0 && out[0] >= passo * 0.75) out.unshift(0);
      return out;
    }

    // Onde fica o dia i e o valor v, na geometria que svgLinhas devolveu.
    function geoX(g, i) { return g.esq + (g.n <= 1 ? g.w / 2 : i * g.w / (g.n - 1)); }
    function geoY(g, v) { return g.cima + g.h - v / g.topo * g.h; }

    // Gráfico de linhas em SVG, como texto (entra por innerHTML). Um eixo y
    // só — nunca dois. Dia sem dado (null) interrompe a linha em vez de
    // desenhá-la no zero. Grade e eixos recessivos; rótulos na tinta do texto;
    // só o pico das visitas leva número. Com espaço (rotulosFim), cada linha
    // leva o nome na ponta — a legenda acima existe sempre.
    function svgLinhas(o) {
      const n = o.dias.length;
      let max = 0;
      o.series.forEach(se => se.valores.forEach(v => { if (v !== null && v > max) max = v; }));
      const escala = escalaMetricas(max);
      const rotY = escala.marcas.map(m => m.toLocaleString('pt-BR'));
      const esq = 10 + 7 * Math.max(...rotY.map(t => t.length));
      const dir = o.rotulosFim ? 62 : 12;
      const cima = 18, baixo = 26;
      const g = { largura: o.largura, altura: o.altura, esq: esq, cima: cima, w: Math.max(10, o.largura - esq - dir), h: Math.max(10, o.altura - cima - baixo), n: n, topo: escala.topo };
      const r1 = v => Math.round(v * 10) / 10;
      const x = i => r1(geoX(g, i));
      const y = v => r1(geoY(g, v));
      let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + o.largura + ' ' + o.altura + '" width="' + o.largura + '" height="' + o.altura + '" aria-hidden="true" focusable="false" data-pontos="' + n + '">';
      escala.marcas.forEach((m, k) => {
        s += '<line x1="' + esq + '" x2="' + r1(esq + g.w) + '" y1="' + y(m) + '" y2="' + y(m) + '" stroke="' + (m === 0 ? '#383835' : '#2c2c2a') + '" stroke-width="1"/>'
          + '<text x="' + (esq - 6) + '" y="' + y(m) + '" dy="0.32em" text-anchor="end" fill="#898781" font-size="11">' + rotY[k] + '</text>';
      });
      marcasX(n).forEach(i => {
        const ancora = n > 1 && i === 0 ? 'start' : n > 1 && i === n - 1 ? 'end' : 'middle';
        s += '<text x="' + x(i) + '" y="' + (cima + g.h + 18) + '" text-anchor="' + ancora + '" fill="#898781" font-size="11">' + diaCurto(o.dias[i]) + '</text>';
      });
      const pontas = [];
      o.series.forEach(se => {
        let d = '', novo = true, ultimo = -1;
        se.valores.forEach((v, i) => {
          if (v === null) { novo = true; return; }
          d += (novo ? 'M' : 'L') + x(i) + ' ' + y(v);
          novo = false;
          ultimo = i;
        });
        if (d) s += '<path d="' + d + '" fill="none" stroke="' + se.cor + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
        if (ultimo >= 0) pontas.push({ x: x(ultimo), y: y(se.valores[ultimo]), cor: se.cor, nome: se.curto || se.nome });
      });
      // Ponta de cada linha: um ponto com anel da cor do fundo (separa as
      // duas quando se encostam) e, com espaço, o nome — afastados se colidem.
      // Com três linhas (visitas, Drive, galeria) os nomes podem se encostar:
      // de cima para baixo, cada um fica pelo menos 13 px abaixo do anterior,
      // e o grupo é recentrado na altura média dos pontos.
      if (o.rotulosFim && pontas.length > 1) {
        const ordem = pontas.slice().sort((a, b) => a.y - b.y);
        let ty = [];
        ordem.forEach((p, k) => { ty.push(k ? Math.max(p.y, ty[k - 1] + 13) : p.y); });
        const desvio = ordem.reduce((t, p, k) => t + (ty[k] - p.y), 0) / ordem.length;
        ty = ty.map(v => v - desvio);
        ordem.forEach((p, k) => { if (Math.abs(ty[k] - p.y) > 0.01) p.ty = ty[k]; });
      }
      pontas.forEach(p => {
        s += '<circle cx="' + p.x + '" cy="' + p.y + '" r="3" fill="' + p.cor + '" stroke="#141414" stroke-width="2"/>';
        if (o.rotulosFim) s += '<text x="' + r1(p.x + 8) + '" y="' + r1(p.ty === undefined ? p.y : p.ty) + '" dy="0.32em" fill="#c9c4be" font-size="11">' + p.nome + '</text>';
      });
      // O pico da primeira série (visitas): o único número dentro do gráfico.
      const pico = o.series.length ? indicePico(o.series[0].valores) : -1;
      if (pico >= 0) {
        const px = x(pico), py = y(o.series[0].valores[pico]);
        const ancora = px < esq + 24 ? 'start' : px > esq + g.w - 24 ? 'end' : 'middle';
        s += '<circle cx="' + px + '" cy="' + py + '" r="4" fill="' + o.series[0].cor + '" stroke="#141414" stroke-width="2"/>'
          + '<text x="' + px + '" y="' + r1(py - 9 < cima ? py + 17 : py - 9) + '" text-anchor="' + ancora + '" fill="#f0ebe5" font-size="11" font-weight="600">' + o.series[0].valores[pico].toLocaleString('pt-BR') + '</text>';
      }
      // A cruz do ponteiro: escondida até alguém passar o dedo ou o mouse.
      s += '<g class="cruz" visibility="hidden"><line x1="0" x2="0" y1="' + cima + '" y2="' + r1(cima + g.h) + '" stroke="#6b6a66" stroke-width="1"/>';
      o.series.forEach(se => { s += '<circle r="4" cx="0" cy="0" fill="' + se.cor + '" stroke="#141414" stroke-width="2"/>'; });
      return { svg: s + '</g></svg>', geo: g };
    }

    // Colunas (dia da semana), com a ponta de dado arredondada em 4 px e
    // presa à linha de base; a área de toque é a faixa inteira da coluna,
    // maior que a marca. Só a maior leva o número.
    function svgColunas(o) {
      const n = o.valores.length;
      const max = Math.max(0, ...o.valores);
      const escala = escalaMetricas(max);
      const rotY = escala.marcas.map(m => m.toLocaleString('pt-BR'));
      const esq = 10 + 7 * Math.max(...rotY.map(t => t.length));
      const cima = 18, baixo = 24, dir = 4;
      const w = Math.max(10, o.largura - esq - dir), h = Math.max(10, o.altura - cima - baixo);
      const banda = w / n;
      const larg = Math.max(4, Math.min(44, banda * 0.72));
      const r1 = v => Math.round(v * 10) / 10;
      const y = v => cima + h - v / escala.topo * h;
      const base = cima + h;
      let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + o.largura + ' ' + o.altura + '" width="' + o.largura + '" height="' + o.altura + '" aria-hidden="true" focusable="false" data-colunas="' + n + '">';
      escala.marcas.forEach((m, k) => {
        s += '<line x1="' + esq + '" x2="' + r1(esq + w) + '" y1="' + r1(y(m)) + '" y2="' + r1(y(m)) + '" stroke="' + (m === 0 ? '#383835' : '#2c2c2a') + '" stroke-width="1"/>'
          + '<text x="' + (esq - 6) + '" y="' + r1(y(m)) + '" dy="0.32em" text-anchor="end" fill="#898781" font-size="11">' + rotY[k] + '</text>';
      });
      let maior = -1;
      o.valores.forEach((v, i) => { if (v > 0 && (maior < 0 || v > o.valores[maior])) maior = i; });
      o.valores.forEach((v, i) => {
        const cx = esq + banda * i + banda / 2, x0 = cx - larg / 2, ty = y(v), alt = base - ty;
        if (alt >= 0.5) {
          const r = Math.min(4, alt, larg / 2);
          s += '<path d="M' + r1(x0) + ' ' + r1(base) + 'V' + r1(ty + r) + 'Q' + r1(x0) + ' ' + r1(ty) + ' ' + r1(x0 + r) + ' ' + r1(ty)
            + 'H' + r1(x0 + larg - r) + 'Q' + r1(x0 + larg) + ' ' + r1(ty) + ' ' + r1(x0 + larg) + ' ' + r1(ty + r) + 'V' + r1(base) + 'Z" fill="' + o.cor + '"/>';
        }
        s += '<text x="' + r1(cx) + '" y="' + (base + 17) + '" text-anchor="middle" fill="#898781" font-size="11">' + o.rotulos[i] + '</text>';
        if (i === maior) s += '<text x="' + r1(cx) + '" y="' + r1(ty - 6) + '" text-anchor="middle" fill="#f0ebe5" font-size="11" font-weight="600">' + o.formata(v) + '</text>';
        s += '<rect x="' + r1(esq + banda * i) + '" y="' + cima + '" width="' + r1(banda) + '" height="' + r1(h + baixo) + '" fill="transparent" data-coluna="' + i + '"><title>' + o.dicas[i] + '</title></rect>';
      });
      return s + '</svg>';
    }

    // Linha pequena (sparkline): só a forma, sem eixo; null interrompe.
    function sparkline(valores, largura, altura, cor) {
      const n = valores.length;
      let max = 0;
      valores.forEach(v => { if (v !== null && v > max) max = v; });
      const r1 = v => Math.round(v * 10) / 10;
      let d = '', novo = true;
      valores.forEach((v, i) => {
        if (v === null) { novo = true; return; }
        const px = n <= 1 ? largura / 2 : 1 + i * (largura - 2) / (n - 1);
        const py = altura - 2 - (max ? v / max * (altura - 4) : 0);
        d += (novo ? 'M' : 'L') + r1(px) + ' ' + r1(py);
        novo = false;
      });
      return '<svg width="' + largura + '" height="' + altura + '" viewBox="0 0 ' + largura + ' ' + altura + '" aria-hidden="true" focusable="false">'
        + (d ? '<path d="' + d + '" fill="none" stroke="' + cor + '" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>' : '') + '</svg>';
    }

    // ---- Total desde o início (a tabela de antes) ----
    function renderMetrics() {
      const body = document.getElementById('metrics-body');
      const key = metricsSort.key;
      const dir = metricsSort.dir === 'asc' ? 1 : -1;
      const taxa = m => taxaAbertura((m.driveClicks || 0) + (m.galeriaViews || 0), m.views || 0);
      const baixou = m => (m.baixarRedes || 0) + (m.baixarMax || 0);
      const num = (m, k) => k === 'driveClicks' ? (m.driveClicks || 0) : k === 'taxa' ? taxa(m) : k === 'baixar' ? baixou(m) : k === 'galeria' ? (m.galeriaViews || 0) : (m.views || 0);
      const rowsData = [...metricsData].sort((a, b) => (num(a, key) - num(b, key)) * dir);
      const maxViews = metricsData.reduce((mx, m) => Math.max(mx, m.views || 0), 0) || 1;
      const ind = k => k === metricsSort.key ? '<span class="sort-ind">' + (metricsSort.dir === 'asc' ? '▲' : '▼') + '</span>' : '';
      const sortAttr = k => k === metricsSort.key ? ' aria-sort="' + (metricsSort.dir === 'asc' ? 'ascending' : 'descending') + '"' : '';
      const rows = rowsData.map(m => {
        const pct = Math.max(2, Math.round((m.views || 0) / maxViews * 100));
        return '<tr>'
          + '<td>' + esc(m.title) + '<span class="slug-mini"><br><span style="font-size:.7rem;color:var(--text3)">/' + esc(m.slug) + '</span></span></td>'
          + '<td class="views-cell"><span class="views-bar" style="width:' + pct + '%"></span><span class="views-badge">' + fmtN(m.views) + '</span></td>'
          + '<td><span class="views-badge">' + fmtN(m.driveClicks) + '</span></td>'
          + '<td><span class="views-badge">' + ((m.views || 0) ? Math.round(taxa(m) * 100) + '%' : '—') + '</span></td>'
          + '<td><span class="views-badge">' + fmtN(m.galeriaViews || 0) + '</span></td>'
          + '<td><span class="views-badge" title="Para redes / tamanho máximo">' + (baixou(m) ? fmtN(m.baixarRedes || 0) + ' / ' + fmtN(m.baixarMax || 0) : '—') + '</span></td>'
          + '</tr>';
      }).join('');
      body.innerHTML = '<table class="metrics-table"><thead><tr>'
        + '<th scope="col">Projeto</th>'
        + '<th scope="col" class="sortable" data-action="sortMetrics" data-sort="views" title="Visitantes únicos por hora"' + sortAttr('views') + '>Visitas' + ind('views') + '</th>'
        + '<th scope="col" class="sortable" data-action="sortMetrics" data-sort="driveClicks" title="Quantos abriram o link do Drive"' + sortAttr('driveClicks') + '>Drive' + ind('driveClicks') + '</th>'
        + '<th scope="col" class="sortable" data-action="sortMetrics" data-sort="taxa" title="' + DICA_TAXA + '"' + sortAttr('taxa') + '>Taxa' + ind('taxa') + '</th>'
        + '<th scope="col" class="sortable" data-action="sortMetrics" data-sort="galeria" title="Quantos abriram a galeria do site"' + sortAttr('galeria') + '>Galeria' + ind('galeria') + '</th>'
        + '<th scope="col" class="sortable" data-action="sortMetrics" data-sort="baixar" title="Fotos baixadas na galeria do site: para redes / tamanho máximo"' + sortAttr('baixar') + '>Galeria ↓' + ind('baixar') + '</th>'
        + '</tr></thead><tbody>' + rows + '</tbody></table>';
    }

    function sortMetrics(key) {
      if (metricsSort.key === key) metricsSort.dir = metricsSort.dir === 'desc' ? 'asc' : 'desc';
      else { metricsSort.key = key; metricsSort.dir = 'desc'; }
      // Uma ordenação só: o cabeçalho clicado também ordena a lista "Projetos
      // no período" (antes eram os chips, que saíram).
      const paraRanking = { views: 'views', driveClicks: 'driveClicks', taxa: 'taxa', galeria: 'galeria', baixar: 'baixadas' };
      if (paraRanking[key]) ordenaRanking({ dataset: { ordem: paraRanking[key] } });
      renderMetrics();
    }
`;
