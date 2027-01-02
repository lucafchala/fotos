// O script do painel, no navegador: a lista de projetos, o andamento da indexação, quem saiu da busca pelo rosto e as
// fotos apagadas. É texto
// dentro de crase: uma crase solta aqui fecha a string. Quem junta os pedaços é painel-js.js.

export const LISTA_JS = `
    // ---- O que se deriva da lista de projetos ----
    // A aba "Entre Nós" (cartões do álbum; some sem projeto com abertura) e os
    // pedidos de acesso dos projetos só para aprovados, em Pedidos. Redesenhado
    // junto com a lista, então um projeto salvo/apagado já aparece aqui.
    function renderDerivados() {
      const albuns = events.filter(e => e.galeriaAbertura);
      const btnEn = document.getElementById('tab-btn-entrenos');
      if (btnEn) btnEn.hidden = albuns.length === 0;
      if (!albuns.length && document.getElementById('tab-entrenos').classList.contains('active')) {
        switchTab('events', document.querySelector('.tab[data-tab="events"]'));
      }
      const alvo = document.getElementById('en-projetos');
      if (alvo) alvo.innerHTML = albuns.map(cartaoEntreNos).join('');
      const aprov = events.filter(e => e.accessType === 'aprovacao' || e.controleAprovacao === true);
      const bloco = document.getElementById('bloco-pedidos-acesso');
      if (bloco) {
        bloco.hidden = aprov.length === 0;
        document.getElementById('pedidos-acesso-lista').innerHTML = aprov.map(e =>
          '<li><a href="/acesso/' + encodeURIComponent(e.slug) + '" target="_blank" rel="noopener">' + esc(e.title || e.slug) + '</a><span class="at-dica">/' + esc(e.slug) + '</span></li>').join('');
      }
    }
    function cartaoEntreNos(e) {
      const ROTULO_ESTILO = { mosaico: 'Mosaico', 'tela-cheia': 'Foto em tela cheia', recordacao: 'Álbum de recordação', linha: 'Linha do tempo' };
      const id = esc(e.id);
      const quando = e.lancarEm ? new Date(e.lancarEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
      const selos = [
        ROTULO_ESTILO[e.galeriaEstilo] || 'Mosaico',
        e.buscaRosto ? 'busca pelo rosto' : '',
        e.buscaTexto ? 'busca nas fotos' : '',
        e.pixChave ? 'Pix' : '',
        e.previaSenha ? 'prévia com senha' : '',
        e.editoraSenha ? 'editora com senha' : '',
        quando ? 'lança ' + quando : '',
      ].filter(Boolean).map(t => '<span class="status-badge st-acesso">' + esc(t) + '</span>').join('');
      const abertura = String(e.galeriaAbertura || '');
      const btn = (acao, icone, rotulo) => '<button type="button" class="btn-sm" data-atalho="' + acao + '" data-id="' + id + '">' + icone + '<span>' + rotulo + '</span></button>';
      return '<div class="bloco at-bloco en-cartao" id="en-' + id + '">'
        + '<h3>' + esc(e.title || e.slug) + ' <span class="at-dominio">/' + esc(e.slug) + '</span></h3>'
        + '<div class="evt-selos">' + selos + '</div>'
        + '<p class="bloco-desc" style="margin-top:.6rem">' + esc(abertura.length > 160 ? abertura.slice(0, 160) + '…' : abertura) + '</p>'
        + '<div class="at-acoes">'
        + btn('editar', ICONES.editar, 'Editar o álbum')
        + btn('apagadas', ICONES.excluir, 'Fotos apagadas')
        + btn('saidas', ICONES.ocultar, 'Quem saiu da busca')
        + btn('qr', ICONES.qr, 'QR code…')
        + (e.driveUrl ? btn('pastas', ICONES.pasta, 'Pastas e links…') : '')
        + '<a class="btn-sm" href="/' + esc(e.slug) + '" target="_blank" rel="noopener">' + ICONES.abrir + '<span>Abrir a página</span></a>'
        + '<a class="btn-sm" href="/galeria/' + esc(e.slug) + '" target="_blank" rel="noopener">' + ICONES.galeria + '<span>Ver galeria</span></a>'
        + '</div></div>';
    }

    // ---- Event List ----
    function renderEventList() {
      renderDerivados();
      const list = document.getElementById('evt-list');
      const count = document.getElementById('evt-count');
      fechaMenus();
      const filter = filtroStatusAtual();
      const catFilter = document.getElementById('category-filter')?.value || '';
      const q = (document.getElementById('evt-search')?.value || '').trim();
      const byStatus =
        filter === 'todos' ? events :
        filter === 'ativos' ? events.filter(e => (e.status || 'entregue') !== 'arquivado') :
        events.filter(e => (e.status || 'entregue') === filter);
      const byCategory = catFilter ? byStatus.filter(e => (e.category || '') === catFilter) : byStatus;
      // A busca que perdoa erro (src/navegador/busca.js) vem na primeira letra; enquanto
      // não chega, vale o texto igual.
      const textoDo = e => [e.title, e.slug, e.category].join(' ');
      const achados = q && window.fotosBusca ? window.fotosBusca(byCategory.map(textoDo))(q) : null;
      if (q && !achados) modulo('busca').then(renderEventList, () => { /* sem rede, fica a igual */ });
      const filtered = !q ? byCategory : byCategory.filter((e, i) => achados ? achados.achou[i] : textoDo(e).toLowerCase().includes(q.toLowerCase()));
      // Ordem escolhida (data é a de sempre); o destaque vai sempre primeiro.
      const ordem = (document.getElementById('evt-ordem') || {}).value || 'data';
      const POS_STATUS = { 'em-edicao': 0, 'em-revisao': 1, 'entregue': 2, 'arquivado': 3 };
      const sorted = [...filtered].sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        if (ordem === 'titulo') return (a.title || '').localeCompare(b.title || '', 'pt-BR');
        if (ordem === 'status') {
          const d = (POS_STATUS[a.status || 'entregue'] ?? 2) - (POS_STATUS[b.status || 'entregue'] ?? 2);
          return d || byDate(b) - byDate(a);
        }
        if (ordem === 'prazo') {
          const pa = a.promisedDate || '', pb = b.promisedDate || '';
          if (pa && !pb) return -1;
          if (!pa && pb) return 1;
          if (pa !== pb) return pa < pb ? -1 : 1;
        }
        return byDate(b) - byDate(a);
      });
      // Seleção é só do que está à vista: um filtro que esconde um card tira ele da
      // seleção, e a quantidade a digitar na confirmação é a da lista que aparece.
      if (massMode) {
        const visiveis = new Set(sorted.map(e => e.id));
        for (const id of [...selectedIds]) if (!visiveis.has(id)) selectedIds.delete(id);
        updateMassCount();
        const selAll = document.getElementById('mass-selall');
        if (selAll) selAll.checked = sorted.length > 0 && sorted.every(e => selectedIds.has(e.id));
      }
      const noun = n => n === 1 ? 'projeto' : 'projetos';
      // A conta é sempre a da lista que aparece: com uma categoria escolhida,
      // "Todos" contava todos os eventos do site, não os da categoria.
      count.textContent = q
        ? \`\${sorted.length} \${noun(sorted.length)} \${achados && achados.parecido ? 'parecido' : 'encontrado'}\${sorted.length !== 1 ? 's' : ''}\`
        : filter === 'todos' ? \`\${sorted.length} \${noun(sorted.length)}\` :
          filter === 'ativos' ? \`\${sorted.length} \${noun(sorted.length)} ativo\${sorted.length !== 1 ? 's' : ''}\` :
          \`\${sorted.length} \${noun(sorted.length)} (\${STATUS_LABELS[filter]})\`;
      if (sorted.length === 0) {
        // Com categoria, a frase diz a combinação — "Nenhum projeto ainda" era
        // falso numa categoria vazia de um site cheio de eventos.
        const naCategoria = 'Nenhum projeto' +
          (filter === 'todos' ? '' : filter === 'ativos' ? ' ativo' : ' com status "' + STATUS_LABELS[filter] + '"') +
          ' na categoria "' + esc(catFilter) + '".';
        list.innerHTML =
          q ? \`<p class="empty">Nenhum projeto encontrado para "\${esc(q)}".</p>\` :
          catFilter ? '<p class="empty">' + naCategoria + '</p>' :
          filter === 'ativos' && events.length > 0 ? '<p class="empty">Nenhum projeto ativo — todos foram arquivados.</p>' :
          (filter === 'todos' || filter === 'ativos') ? '<p class="empty">Nenhum projeto ainda. Toque em "Novo projeto" para criar o primeiro.</p>' :
          \`<p class="empty">Nenhum projeto com status "\${STATUS_LABELS[filter]}".</p>\`;
        return;
      }
      list.innerHTML = sorted.map(e => cardProjeto(e, ajudaCard, massMode ? selectedIds.has(e.id) : null)).join('');
      pintaRostos();
    }

    // ---- Progresso da indexação nos cartões e no topo da edição ----
    // Uma conta só (GET /api/rosto/progresso) alimenta os dois. Com pendência e
    // a aba visível, renova a cada 20 s; concluído ou aba oculta, para.
    var rostoProg = null;
    var rostoToken = true;
    var rostoTimer = 0;
    function rostoTexto(p) {
      if (!p) return 'Rostos: aguardando a primeira contagem';
      if (!p.total) return 'Rostos: sem fotos ainda';
      const feitas = p.total - p.pendentes;
      if (!p.pendentes) return 'Rostos: tudo indexado';
      return 'Rostos: ' + Number(feitas).toLocaleString('pt-BR') + ' de ' + Number(p.total).toLocaleString('pt-BR') + ' (' + Math.floor(feitas * 100 / p.total) + '%)';
    }
    function rostoPendente() {
      return !!rostoProg && Object.keys(rostoProg).some(function(k) { return !rostoProg[k] || rostoProg[k].pendentes > 0; });
    }
    function pintaUm(el, slug) {
      if (!el) return;
      if (!rostoProg || !(slug in rostoProg)) { el.hidden = true; return; }
      const p = rostoProg[slug];
      el.textContent = rostoTexto(p) + (!rostoToken && (!p || p.pendentes) ? ' · token do indexador não configurado' : '');
      el.classList.toggle('pend', !p || p.pendentes > 0);
      el.hidden = false;
    }
    function pintaRostos() {
      document.querySelectorAll('[data-rosto-slug]').forEach(function(el) { pintaUm(el, el.getAttribute('data-rosto-slug')); });
      const ev = events.find(function(x) { return x.id === editingId; });
      pintaUm(document.getElementById('rosto-topo'), ev && ev.buscaRosto ? ev.slug : '');
    }
    function agendaRostos() {
      clearTimeout(rostoTimer);
      if (!rostoPendente() || document.hidden) return;
      rostoTimer = setTimeout(carregaRostos, 20000);
    }
    async function carregaRostos() {
      if (!events.some(function(e) { return e.buscaRosto; })) return;
      try {
        const r = await api('GET', '/api/rosto/progresso');
        rostoProg = r.projetos || {};
        rostoToken = r.token !== false;
        pintaRostos();
      } catch (err) { /* o indicador só fica como estava */ }
      agendaRostos();
    }
    document.addEventListener('visibilitychange', function() { if (!document.hidden) carregaRostos(); else clearTimeout(rostoTimer); });

    async function indexarAgora(btn) {
      const ev = events.find(function(x) { return x.id === editingId; });
      const msg = document.getElementById('rosto-indexar-msg');
      if (!ev || !ev.slug) return;
      btn.disabled = true;
      msg.textContent = 'Pedindo...';
      try {
        const r = await api('POST', '/api/rosto/indexar', { slug: ev.slug });
        msg.textContent = r.mensagem || 'Indexação pedida.';
        carregaRostos();
      } catch (err) {
        msg.textContent = err.message;
      }
      setTimeout(function() { btn.disabled = false; }, 5000);
    }

    // ---- Quem saiu da busca pelo rosto (v3.8.9): a data e a contagem; desfazer ----
    // Sem foto e sem nome: o site não guarda de quem é a selfie. O que o dono
    // vê é QUANDO e QUANTOS rostos cada saída apagou, que é o que denuncia
    // alguém tirando os outros da busca (várias saídas seguidas).
    // Quanto falta da leitura dos rostos deste álbum. O indexador conta
    // no fim de cada execução; sem a conta (nunca rodou), a linha diz isso. Uma
    // falha aqui não tira nada do painel: a linha só fica escondida.
    async function mostraProgresso(ev) {
      const caixa = document.getElementById('rosto-progresso');
      caixa.hidden = true;
      caixa.textContent = '';
      if (!ev || !ev.slug || !ev.buscaRosto) return;
      const marca = ev.id;
      try {
        const r = await api('GET', '/api/rosto/saidas?slug=' + encodeURIComponent(ev.slug));
        if (editingId !== marca) return;
        const p = r.progresso;
        const num = function(n) { return Number(n).toLocaleString('pt-BR'); };
        if (!p) {
          caixa.textContent = 'Leitura dos rostos: o indexador ainda não contou as fotos deste álbum.';
        } else if (!p.total) {
          caixa.textContent = 'Leitura dos rostos: o álbum ainda não tem fotos.';
        } else {
          const feitas = p.total - p.pendentes;
          const pct = Math.floor(feitas * 100 / p.total);
          const quando = p.em ? new Date(p.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
          caixa.textContent = 'Leitura dos rostos: ' + num(feitas) + ' de ' + num(p.total) + ' fotos (' + pct + '%). '
            + (p.pendentes ? 'Faltam ' + num(p.pendentes) + '.' : 'Tudo lido.')
            + (quando ? ' Contado em ' + quando + '.' : '');
        }
        caixa.hidden = false;
      } catch (err) {
        caixa.hidden = true;
      }
    }

    async function carregaSaidas(btn) {
      const caixa = document.getElementById('f-saidas');
      const ev = events.find(x => x.id === editingId);
      if (!ev) return;
      btn.disabled = true;
      caixa.hidden = false;
      caixa.textContent = 'Carregando...';
      try {
        const r = await api('GET', '/api/rosto/saidas?slug=' + encodeURIComponent(ev.slug));
        caixa.textContent = '';
        const quandoBR = function(t) { return new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };
        if (r.apagaEm) {
          const fim = document.createElement('div');
          fim.textContent = r.apagaBloqueado
            ? 'Busca desligada: o índice de rostos deste álbum fica guardado (o site não apaga índices). Religar a busca e salvar tira a marca.'
            : 'Busca desligada: o índice de rostos deste álbum será apagado em ' + quandoBR(r.apagaEm) + '. Religar a busca e salvar cancela.';
          caixa.appendChild(fim);
        }
        // Erros do indexador com a mensagem inteira (R1): o log do Actions é
        // público e só diz o tipo. textContent, nunca HTML: a mensagem vem da AWS.
        const erros = Array.isArray(r.errosIndexador) ? r.errosIndexador : [];
        if (erros.length) {
          const tit = document.createElement('div');
          tit.textContent = 'Últimos erros do indexador (30 dias):';
          const ule = document.createElement('ul');
          ule.style.cssText = 'padding-left:1.1rem;margin:0 0 .5rem';
          erros.forEach(function(er) {
            const li = document.createElement('li');
            li.style.cssText = 'overflow-wrap:anywhere';
            li.textContent = quandoBR(er.quando) + ' — ' + er.tipo + (er.vezes > 1 ? ' (' + er.vezes + ' vezes)' : '') + (er.slug ? '' : ' [parou a execução]') + (er.mensagem ? ': ' + er.mensagem : '');
            ule.appendChild(li);
          });
          caixa.appendChild(tit);
          caixa.appendChild(ule);
        }
        if (!r.saidas.length) {
          const nada = document.createElement('div');
          nada.textContent = 'Ninguém saiu da busca deste álbum.';
          caixa.appendChild(nada);
          return;
        }
        const ul = document.createElement('ul');
        ul.style.cssText = 'padding-left:1.1rem;margin:0';
        r.saidas.forEach(function(sd) {
          const li = document.createElement('li');
          li.textContent = quandoBR(sd.em) + ' — ' + sd.removidas + (sd.removidas === 1 ? ' rosto apagado ' : ' rostos apagados ');
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn-sm';
          b.textContent = 'Desfazer';
          b.dataset.onclick = 'desfazSaida';
          b.dataset.id = sd.id;
          li.appendChild(b);
          ul.appendChild(li);
        });
        const aviso = document.createElement('div');
        aviso.textContent = 'Desfazer é para quando alguém tirou OUTRA pessoa da busca. A pessoa volta a ser achada só nas fotos que entrarem daqui em diante: o índice não é refeito. Limite de ' + r.tetoDoDia + ' saídas por dia no site.';
        caixa.appendChild(ul);
        caixa.appendChild(aviso);
      } catch (err) {
        caixa.textContent = 'Não foi possível carregar: ' + err.message;
      } finally {
        btn.disabled = false;
      }
    }

    // "Faixa da página" (#249): quantas fotos o dono já marcou na galeria, o
    // link para escolher lá e o botão que esvazia. Só existe com o projeto salvo.
    function mostraFaixa(e) {
      const n = e && Array.isArray(e.faixaFotos) ? e.faixaFotos.length : 0;
      document.getElementById('faixa-n').textContent = n === 1 ? '1 foto' : n + ' fotos';
      const link = document.getElementById('faixa-link');
      link.href = e && e.slug ? '/galeria/' + encodeURIComponent(e.slug) : '#';
      document.getElementById('faixa-limpar').hidden = !n;
      document.getElementById('faixa-linha').hidden = !(e && e.slug);
    }
    async function limparFaixa() {
      const ev = events.find(x => x.id === editingId);
      if (!ev) return;
      const ok = await confirmDialog({ title: 'Limpar a faixa', message: 'As fotos saem da faixa da página do projeto. Elas continuam na galeria.', confirmLabel: 'Limpar' });
      if (!ok) return;
      try {
        const r = await api('POST', '/api/galeria/faixa', { slug: ev.slug, limpar: true });
        acompanhaRevs(r.revs);
        ev.faixaFotos = [];
        mostraFaixa(ev);
        toast('Faixa limpa.');
      } catch (err) {
        toast(err.message || 'Erro ao limpar a faixa.', 'err');
      }
    }

    async function desfazSaida(btn) {
      const ev = events.find(x => x.id === editingId);
      if (!ev) return;
      const ok = await confirmDialog({ title: 'Desfazer saída da busca', message: 'A pessoa volta a aparecer na busca pelo rosto nas fotos que entrarem daqui em diante. As fotos de antes da saída não voltam: o índice não é refeito. Use só quando alguém tirou outra pessoa da busca.', confirmLabel: 'Desfazer', danger: true });
      if (!ok) return;
      btn.disabled = true;
      try {
        await api('POST', '/api/rosto/desfazer', { slug: ev.slug, id: btn.dataset.id });
        toast('Saída desfeita. A pessoa volta a ser achada nas fotos novas.');
        await carregaSaidas(document.getElementById('f-saidas-btn'));
      } catch (err) {
        btn.disabled = false;
        toast(err.message || 'Erro ao desfazer.', 'err');
      }
    }

    // ---- Fotos apagadas recentemente (galeria; 30 dias, só id/nome/autor/data) ----
    async function carregaApagadas(btn) {
      const caixa = document.getElementById('f-apagadas');
      const ev = events.find(x => x.id === editingId);
      if (!ev) return;
      btn.disabled = true;
      caixa.hidden = false;
      caixa.textContent = 'Carregando...';
      try {
        const r = await api('GET', '/api/galeria/apagadas?slug=' + encodeURIComponent(ev.slug));
        caixa.textContent = '';
        if (!r.fotos.length) { caixa.textContent = 'Nenhuma foto apagada nos últimos ' + r.retencaoDias + ' dias.'; return; }
        const ul = document.createElement('ul');
        ul.style.cssText = 'padding-left:1.1rem;margin:0';
        r.fotos.forEach(function(f) {
          const li = document.createElement('li');
          li.style.overflowWrap = 'anywhere';
          const onde = [f.capitulo, f.secao].filter(Boolean).join(' / ');
          const quando = new Date(f.sumiuEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
          li.textContent = f.nome + ' — ' + f.autor + (onde ? ' — ' + onde : '') + (f.captura ? ' — tirada em ' + f.captura : '') + ' — notada em ' + quando;
          ul.appendChild(li);
        });
        const aviso = document.createElement('div');
        aviso.textContent = 'Guardado por ' + r.retencaoDias + ' dias. Uma foto movida para uma pasta sem acesso público também aparece aqui: para o Google, as duas somem igual (#269). Se foi engano, quem enviou pode reenviar; arquivos apagados vão para a lixeira de quem é dono do arquivo.';
        caixa.appendChild(ul);
        caixa.appendChild(aviso);
      } catch (err) {
        caixa.textContent = 'Não foi possível carregar: ' + err.message;
      } finally {
        btn.disabled = false;
      }
    }
`;
