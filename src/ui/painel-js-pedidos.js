// O script do painel, no navegador: a aba Pedidos (remoção de foto). É texto
// dentro de crase: uma crase solta aqui fecha a string. Quem junta os pedaços é painel-js.js.

import { PEDIDO_PRAZO_DIAS, PEDIDO_PRAZO_MENOR_DIAS } from '../config.js';

export const PEDIDOS_JS = `
    // ---- Requests ----
    async function loadRequests() {
      const vez = ++leituraDosPedidos;
      try {
        const data = await api('GET', '/api/removal-requests');
        requestsLoaded = true;
        desenhaPedidos(data);
        if (data.some(r => r.pastasAoLado)) completaPedidos(vez, data);
      } catch(err) {
        // O motivo e a saída: antes era só "Erro ao carregar", e recarregar a
        // página inteira era o único jeito (perdendo o que estivesse aberto).
        document.getElementById('requests-body').innerHTML = '<div class="bloco"><p class="empty">' + esc(err.message || 'Os pedidos não abriram.') + '</p><button type="button" class="btn-sm" data-onclick="loadRequests">Tentar de novo</button></div>';
      }
    }

    // O que resta de cada foto na pasta do Instagram e na de vídeos (6.29.0, #522). O
    // servidor lê o Drive para saber, e demora: os cartões já estão na tela. Só
    // redesenha se apareceu algo, e deixa abertas as listas que estavam abertas.
    async function completaPedidos(vez, antes) {
      let data;
      try { data = await api('GET', '/api/removal-requests?pastas=1'); } catch(err) { return; }
      const quantos = lista => lista.reduce((n, r) => n + (r.noDrive ? r.noDrive.length : 0), 0);
      if (vez !== leituraDosPedidos || quantos(data) === quantos(antes)) return;
      const abertas = [...document.querySelectorAll('[id^="ritems-"]')].filter(x => x.style.display !== 'none').map(x => x.id.slice(7));
      desenhaPedidos(data);
      abertas.forEach(toggleResolved);
    }

    function desenhaPedidos(data) {
        const container = document.getElementById('requests-body');
        // Resolvido, mas a foto ainda aparece em algum lugar (noAr, do servidor):
        // conta e fica à vista como um pendente, porque a promessa não se cumpriu.
        const noAr = r => Array.isArray(r.noAr) && r.noAr.length > 0;
        const aberto = r => !r.resolved || noAr(r);
        // Fora do site e guardada no Drive, que é o normal: o cartão só diz onde.
        const temNoDrive = r => !aberto(r) && Array.isArray(r.noDrive) && r.noDrive.length > 0;
        pedidosNoAr = data.filter(noAr).map(r => r.id);
        const pending = data.filter(aberto).length;
        const badge = document.getElementById('requests-badge');
        if (badge) { badge.textContent = pending > 0 ? String(pending) : ''; badge.hidden = !(pending > 0); }
        if (!data.length) { container.innerHTML = '<div class="bloco"><p class="empty">Nenhum pedido de remoção ainda.</p></div>'; return; }

        const methodLabel = { number: 'Número da foto', url: 'Link da foto', upload: 'Arquivo enviado', galeria: 'Pedido pela galeria', fora: 'Chegou por fora do site, registrado por você' };
        const motivoLabel = { eu: 'Sou eu na foto', menor: 'Responsável por um menor na foto', outro: 'Outro motivo' };
        // Miniatura (a mesma do lh3 que a galeria usa) e o link para o álbum.
        // fotoId só chega aqui com ID de Drive válido (o servidor e o restore
        // conferem), e vai por esc() do mesmo jeito.
        const fotoGaleriaHTML = r => !r.fotoId ? '' : \`
          <div class="req-foto">
            <img src="https://lh3.googleusercontent.com/d/\${esc(r.fotoId)}=w160" width="80" height="80" alt="Foto do pedido" loading="lazy" referrerpolicy="no-referrer">
            <div>
              <span><strong>Álbum:</strong> <a href="/galeria/\${esc(r.eventSlug)}\${r.capSlug ? '/' + esc(r.capSlug) : ''}" target="_blank" rel="noopener">\${esc(r.eventTitle || r.eventSlug)}\${r.capitulo ? ' · ' + esc(r.capitulo) : ''}</a></span>
              \${r.fotoNome ? \`<span><strong>Arquivo:</strong> \${esc(r.fotoNome)}</span>\` : ''}
              \${r.soFoto ? '' : \`<span><strong>Motivo:</strong> \${esc(motivoLabel[r.motivo] || r.motivo || '—')}</span>\`}
            </div>
          </div>\`;
        const statusGaleriaHTML = r => r.origem !== 'galeria' ? '' : \`
          \${r.removidaPorOutro ? '<span class="req-mail ok">já foi removida por outro pedido</span>' : ''}
          <span class="req-mail \${noAr(r) ? 'falhou' : r.desfecho || r.ocultada ? 'ok' : ''}">\${noAr(r) ? 'removida a pedido, mas ainda aparece em: ' + esc(r.noAr.join(', ')) : r.desfecho ? esc(DESFECHO_LABEL[r.desfecho] || r.desfecho) : r.ocultada ? 'a foto está oculta da galeria' : 'a foto continua na galeria até você decidir'}</span>
          \${temNoDrive(r) ? '<span>Guardada no Drive: ' + linksDoDrive(r.noDrive).join(' · ') + '</span>' : ''}\`;
        const botoesGaleriaHTML = r => \`
            <div class="req-acoes">
              <button class="btn-resolve" data-action="decidirFoto" data-desfecho="removida" data-id="\${esc(r.id)}">Remover da galeria</button>
              <button class="btn-resolve" data-action="decidirFoto" data-desfecho="mantida_na_galeria" data-id="\${esc(r.id)}">Manter na galeria</button>
            </div>\`;
        // O site promete responder em ${PEDIDO_PRAZO_DIAS} dias (de menor de idade, em ${PEDIDO_PRAZO_MENOR_DIAS}): o
        // cartão pendente diz até quando.
        const prazoHTML = r => {
          const pedido = new Date(r.createdAt || NaN);
          if (r.resolved || isNaN(pedido.getTime())) return '';
          const ate = new Date(pedido.getFullYear(), pedido.getMonth(), pedido.getDate() + (r.prioridade ? ${PEDIDO_PRAZO_MENOR_DIAS} : ${PEDIDO_PRAZO_DIAS}));
          const hoje = new Date();
          const faltam = Math.round((ate.getTime() - new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime()) / 864e5);
          const dia = ate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
          return '<br><span class="req-prazo' + (faltam <= 3 ? ' perto' : '') + '">' + (faltam < 0 ? 'prazo vencido em ' : 'responder até ') + dia + '</span>';
        };
        const noArHTML = r => noAr(r) ? \`
            <div class="req-acoes">
              <button class="btn-resolve" data-action="fotoNoAr" data-ocultar="1" data-id="\${esc(r.id)}">Ocultar agora</button>
              <button class="btn-resolve" data-action="fotoNoAr" data-ocultar="0" data-id="\${esc(r.id)}">Deixar na galeria</button>
            </div>\` : r.fotoId && (r.desfecho === 'removida' || r.desfecho === 'mantida') ? \`
            <div class="req-acoes"><button class="btn-resolve" data-action="fotoNoAr" data-ocultar="0" data-fora="1" data-id="\${esc(r.id)}">A pessoa voltou atrás</button></div>\` : '';

        // esc() no id como em todo o resto do arquivo. Hoje ele é hexadecimal
        // (generateId, e sanitizeRestoredRequest recusa o que não casar com
        // /^[a-f0-9]{1,64}$/), mas era a última interpolação de DADO sem escape
        // aqui — e a de baixo cai dentro de uma string JS dentro de um atributo
        // HTML, o pior contexto para depender de validação feita noutro arquivo.
        const renderReq = r => \`
          <div class="req-item \${aberto(r) ? '' : 'resolved'}" id="req-\${esc(r.id)}">
            <div class="req-header">
              <span class="req-badge \${aberto(r) ? 'pending' : ''}">\${noAr(r) ? 'Ainda no ar' : r.resolved ? 'Resolvido' : 'Pendente'}</span>
              \${r.prioridade && !r.resolved ? '<span class="req-badge prio">Prioridade</span>' : ''}
              <span class="req-date">\${r.createdAt ? new Date(r.createdAt).toLocaleDateString('pt-BR') : '—'}\${prazoHTML(r)}</span>
            </div>
            \${fotoGaleriaHTML(r)}
            <div class="req-body">
              \${r.prioridade ? '<span class="req-prio">Prioridade: menor de idade</span>' : ''}
              \${statusGaleriaHTML(r)}
              \${r.soFoto ? '<span>Os dados de quem pediu foram apagados 180 dias depois da resposta.</span>' : \`<span><strong>Tipo:</strong> \${esc(methodLabel[r.method] || r.method)}</span>\`}
              \${r.motivo && !r.fotoId ? \`<span><strong>Motivo:</strong> \${esc(motivoLabel[r.motivo] || r.motivo)}</span>\` : ''}
              \${r.value && r.method !== 'galeria' ? \`<span><strong>Identificação:</strong> \${esc(r.value)}</span>\` : ''}
              \${r.method === 'upload' ? \`<span><strong>Arquivo:</strong> \${esc(r.fileName || '—')} (por e-mail)</span>\` : ''}
              \${r.email ? \`<span><strong>E-mail:</strong> \${esc(r.email)}</span>\` : ''}
              \${r.phone ? \`<span><strong>Telefone:</strong> \${esc(r.phone)}</span>\` : ''}
              \${!r.email && !r.phone && r.contact ? \`<span><strong>Contato:</strong> \${esc(r.contact)}</span>\` : ''}
              \${r.message ? \`<span><strong>Mensagem:</strong> \${esc(r.message)}</span>\` : ''}
              \${r.emailStatus ? \`<span class="req-mail \${r.emailStatus === 'sent' ? 'ok' : 'falhou'}" style="margin-top:.25rem">📧 \${r.emailStatus === 'sent' ? 'aviso enviado ao seu e-mail' : esc(r.emailStatus)}</span>\` : ''}
              \${r.confirmEmailStatus === 'sent' ? '<span class="req-mail ok">✉️ confirmação enviada</span>' : r.confirmEmailStatus ? \`<span class="req-mail falhou">✉️ \${esc(r.confirmEmailStatus)}</span>\` : ''}
              \${r.resolvedEmailStatus === 'sent' ? '<span class="req-mail ok">✅ aviso de resolução enviado</span>' : r.resolvedEmailStatus ? \`<span class="req-mail falhou">✅ \${esc(r.resolvedEmailStatus)}</span>\` : ''}
            </div>
            \${!r.resolved ? (r.origem === 'galeria' && r.fotoId ? botoesGaleriaHTML(r) : \`<div class="req-acoes"><button class="btn-resolve" data-action="indicaFoto" data-id="\${esc(r.id)}">Indicar a foto</button><button class="btn-resolve" data-action="resolveRequest" data-id="\${esc(r.id)}">✓ Marcar como resolvido e avisar por e-mail</button></div>\`) : noArHTML(r)}
          </div>\`;

        // Group by project, sorted by most recent first within each group.
        // String(... || '') espelha porCriacaoDesc() no servidor: um registro
        // restaurado de backup pode não ter createdAt, e o .localeCompare direto
        // que estava aqui derrubava a aba inteira ("Erro ao carregar") por causa
        // de um registro só.
        const byProject = {};
        const projectOrder = [];
        [...data].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).forEach(r => {
          if (!byProject[r.eventSlug]) {
            byProject[r.eventSlug] = { title: r.eventTitle, slug: r.eventSlug, pending: [], resolved: [] };
            projectOrder.push(r.eventSlug);
          }
          (aberto(r) ? byProject[r.eventSlug].pending : byProject[r.eventSlug].resolved).push(r);
        });

        const todasHTML = pedidosNoAr.length < 2 ? '' : \`<div class="bloco" id="req-todas-no-ar">
            <h3>\${pedidosNoAr.length} fotos removidas a pedido ainda aparecem no site</h3>
            <p class="bloco-desc">A mesma foto está em outro projeto, ou voltou à galeria. Quem pediu já recebeu a resposta de que ela saiu.</p>
            <div class="req-acoes" style="margin-top:.75rem"><button type="button" class="btn-sm" data-action="ocultaTodasNoAr">Ocultar todas</button></div>
          </div>\`;
        container.innerHTML = todasHTML + projectOrder.map((slug, gi) => {
          const g = byProject[slug];
          const resolvedHTML = g.resolved.length > 0 ? \`
            <button class="req-resolved-toggle" data-action="toggleResolved" data-gi="\${gi}" id="rtoggle-\${gi}">▶ \${g.resolved.length} resolvida\${g.resolved.length !== 1 ? 's' : ''}</button>
            <div id="ritems-\${gi}" style="display:none">\${g.resolved.map(renderReq).join('')}</div>\` : '';
          return \`<div class="req-group bloco">
            <div class="req-group-head">
              <span class="req-group-title">\${esc(g.title)}</span>
              <span class="req-group-slug">/\${esc(g.slug)}</span>
              \${g.pending.length > 0 ? \`<span class="req-pending-badge">\${g.pending.length} pendente\${g.pending.length !== 1 ? 's' : ''}</span>\` : ''}
            </div>
            \${g.pending.map(renderReq).join('')}
            \${resolvedHTML}
          </div>\`;
        }).join('');
    }

    function toggleResolved(gi) {
      const items = document.getElementById('ritems-' + gi);
      const toggle = document.getElementById('rtoggle-' + gi);
      if (!items || !toggle) return;
      const open = items.style.display !== 'none';
      items.style.display = open ? 'none' : 'block';
      const txt = toggle.textContent.replace(/^[▶▼] /, '');
      toggle.textContent = (open ? '▶' : '▼') + ' ' + txt;
    }

    // O que dizer das cópias da foto em outros projetos, depois de ocultar.
    function textoDasCopias(r) {
      return (r && r.tambem ? ' A mesma foto saiu também de: ' + r.tambem.join(', ') + '.' : '')
        + (r && r.semVaga ? ' Em ' + r.semVaga.join(', ') + ' ela continua: o projeto está no teto de fotos ocultas.' : '')
        + (r && r.semConferirCopias ? ' Não deu para conferir se há cópias dela em outros projetos: abra esta aba de novo daqui a pouco.' : '');
    }

    // A foto removida sai do site e fica guardada no Drive (decisão do dono,
    // 28/12/2026): o endereço de cada arquivo, para ele achar (6.22.0, #501).
    function linksDoDrive(arquivos) {
      return arquivos.map(a => '<a href="https://drive.google.com/file/d/' + encodeURIComponent(a.id) + '/view" target="_blank" rel="noopener noreferrer">' + esc(a.onde) + '</a>');
    }

    // Logo depois de remover. O texto do aviso vem junto: por cima do aviso comum,
    // a folha o esconderia. \`atencao\`: algo dele não saiu como devia.
    function mostraOQueFalta(texto, r, atencao) {
      const folha = abreFolha('', r.prioridade ? 'Falta tirar do Google' : 'Foto removida', texto, document.getElementById('h-pedidos'));
      folha.q('#pa-aviso').textContent = texto;
      if (atencao) folha.q('#pa-aviso').classList.add('pa-alerta');
      folha.q('#pa-corpo').innerHTML = tiraDoGoogle(r);
      folha.q('#pa-corpo').addEventListener('click', ev => {
        const btn = ev.target.closest('[data-endereco]');
        if (btn) copiaEndereco(btn);
      });
    }
    /** Há algo a fazer fora do site? Só no Google: o arquivo fica no Drive. */
    const faltaAlgo = r => !!r && !!r.noGoogle;

    // O Google só esquece a foto quando passar de novo, e isso pode levar semanas
    // (6.30.0, #525). Aberto já no pedido que envolve menor: o guia dos direitos
    // manda pedir sempre.
    function tiraDoGoogle(r) {
      if (!r.noGoogle) return '';
      const dominios = new Set(r.noGoogle.map(u => u.split('/')[2])).size;
      return '<details class="pa-google"' + (r.prioridade ? ' open' : '') + '><summary>' + (r.prioridade ? 'Envolve menor: tire também do Google' : 'A foto já aparece no Google?') + '</summary>'
        + '<p class="pa-falta">Ele só esquece a foto quando passar de novo pelo site, e isso pode levar semanas. Para tirar logo, abra <a href="https://search.google.com/search-console/removals" target="_blank" rel="noopener noreferrer">Remoções, no Search Console</a>, toque em "Nova solicitação", marque "Remover todos os URLs com este prefixo" e cole ' + (dominios > 1 ? 'cada endereço (antes, escolha o site dele no alto da página)' : r.noGoogle.length > 1 ? 'cada endereço' : 'o endereço') + ':</p>'
        + '<ul class="pa-lista">' + r.noGoogle.map(u => '<li class="pa-endereco"><code>' + esc(u) + '</code><button type="button" class="btn-sm" data-endereco="' + esc(u) + '">Copiar</button></li>').join('') + '</ul></details>';
    }
    async function copiaEndereco(btn) {
      try {
        await navigator.clipboard.writeText(btn.dataset.endereco);
        btn.textContent = 'Copiado';
      } catch (e) {
        // Sem permissão para copiar: deixa o endereço selecionado, pronto para o Ctrl+C.
        window.getSelection().selectAllChildren(btn.previousElementSibling);
        btn.textContent = 'Copie à mão';
      }
    }

    // Uma foto removida a pedido que ainda aparece: a cópia noutro projeto, ou
    // alguém a mostrou de novo na galeria.
    async function fotoRemovidaNoAr(id, ocultar, btn, fora) {
      // \`fora\`: a foto está oculta em todo lugar, e a galeria recusa mostrar de novo o
      // que saiu a pedido (#513). Registrar que a pessoa voltou atrás libera.
      if (!ocultar && !await confirmDialog(fora ? {
        title: 'A pessoa voltou atrás?',
        message: 'Quem pediu já recebeu a resposta de que a foto saiu. Confirme só se a própria pessoa mudou de ideia. A foto continua oculta até você mostrá-la pelo olho, na galeria.',
        confirmLabel: 'Ela voltou atrás',
      } : {
        title: 'Deixar a foto na galeria?',
        message: 'Quem pediu já recebeu a resposta de que a foto saiu. Deixe só se a pessoa voltou atrás.',
        confirmLabel: 'Deixar na galeria',
      })) return;
      if (btn) btn.disabled = true;
      try {
        const r = await api('POST', '/api/removal-requests/' + id + '/foto', { ocultar: ocultar });
        acompanhaRevs(r && r.revs);
        await loadRequests();
        const texto = ocultar ? 'Foto oculta (some para todos em até 2 min).' + textoDasCopias(r) : fora ? 'Registrado. Para mostrar a foto de novo, use o olho dela na galeria.' : 'A foto fica na galeria.';
        const atencao = !!r && !!(r.semVaga || r.semConferirCopias);
        if (faltaAlgo(r)) mostraOQueFalta(texto, r, atencao);
        else toast(texto, atencao ? 'err' : 'ok');
      } catch(err) {
        toast(err.message || 'Erro.', 'err');
        if (btn) btn.disabled = false;
      }
    }

    // Fotos ocultas num projeto que ainda aparecem em outro (src/rota-ocultas.js,
    // #507). Só existe quando há alguma. Se a busca falhar, nada: é um complemento.
    async function loadOcultasFora() {
      const el = document.getElementById('ocultas-fora');
      let lista;
      try { lista = await api('GET', '/api/galeria/ocultas-fora'); } catch(err) { return; }
      const eraAberto = !!el.querySelector('details[open]');
      el.innerHTML = !lista.length ? '' : '<details class="bloco"' + (eraAberto ? ' open' : '') + '><summary>' + (lista.length === 1 ? '1 foto oculta num projeto aparece em outro' : lista.length + ' fotos ocultas num projeto aparecem em outro') + '</summary>'
        + '<p class="bloco-desc">Ocultar pelo olho da galeria vale só para aquele projeto. Se alguém pediu para tirar a foto, oculte também no outro. Se foi só escolha, deixe assim.</p>'
        + lista.map(o => {
          const dados = ' data-action="ocultaTambem" data-slug="' + esc(o.slug) + '" data-foto="' + esc(o.id) + '"';
          return '<div class="req-item"><div class="req-foto"><img src="https://lh3.googleusercontent.com/d/' + esc(o.id) + '=w160" width="80" height="80" alt="Foto oculta" loading="lazy" referrerpolicy="no-referrer">'
            + '<div><span><strong>Oculta em:</strong> ' + esc(o.oculta) + '</span><span><strong>Aparece em:</strong> ' + esc(o.aparece.join(', ')) + '</span></div></div>'
            + '<div class="req-acoes"><button type="button" class="btn-resolve"' + dados + ' data-ocultar="1">Ocultar também</button><button type="button" class="btn-resolve"' + dados + ' data-ocultar="0">Deixar assim</button></div></div>';
        }).join('') + '</details>';
    }

    async function ocultaTambem(btn) {
      const ocultar = btn.dataset.ocultar === '1';
      btn.disabled = true;
      try {
        const r = await api('POST', '/api/galeria/ocultas-fora', { slug: btn.dataset.slug, foto: btn.dataset.foto, ocultar: ocultar });
        acompanhaRevs(r && r.revs);
        await loadOcultasFora();
        toast(ocultar ? 'Foto oculta também em: ' + (r.tambem || []).join(', ') + ' (some para todos em até 2 min).' : 'Fica como está. Esta foto não aparece mais aqui.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro.', 'err');
        btn.disabled = false;
      }
    }

    // Uma de cada vez: cada uma regrava a lista de projetos, e o banco aceita uma
    // gravação por segundo.
    async function ocultaTodasNoAr(btn) {
      const ids = pedidosNoAr.slice();
      btn.disabled = true;
      let feitas = 0, erro = '';
      for (const id of ids) {
        btn.textContent = 'Ocultando ' + (feitas + 1) + ' de ' + ids.length + '…';
        try {
          const r = await api('POST', '/api/removal-requests/' + id + '/foto', { ocultar: true });
          acompanhaRevs(r && r.revs);
          feitas++;
        } catch(err) { erro = err.message || 'Erro.'; break; }
      }
      await loadRequests();
      toast(feitas + (feitas === 1 ? ' foto oculta' : ' fotos ocultas') + ' (some para todos em até 2 min).' + (erro ? ' Parou aqui: ' + erro : ''), erro ? 'err' : 'ok');
    }

    // ---- O pedido que chegou sem a foto (6.34.0, #535) ----
    // Sem \`id\`, registra o que veio por WhatsApp, e-mail ou pessoalmente. Com ele, diz
    // qual é a foto de um pedido que veio só com o número ou um arquivo.
    function pedidoDeFora(id, btn) {
      const folha = abreFolha('ti-sheet', id ? 'Indicar a foto' : 'Registrar pedido', '', btn);
      const q = folha.q, hoje = csvDate();
      const campo = (chave, rotulo, html, dica) => '<div class="field"><label for="rp-' + chave + '">' + rotulo + '</label>' + html + (dica ? '<p class="bloco-desc" id="rp-' + chave + '-dica">' + dica + '</p>' : '') + '</div>';
      q('#pa-aviso').textContent = id ? 'Com a foto, o pedido ganha "Remover da galeria", que vale em todos os projetos.' : 'Para o que chegou por WhatsApp, e-mail ou pessoalmente. Nenhum e-mail sai agora.';
      q('#pa-corpo').innerHTML = '<form id="rp-form" novalidate>'
        + campo('link', 'Link da foto', '<input type="url" id="rp-link" maxlength="500" autocomplete="off" aria-describedby="rp-link-dica">', 'Abra a foto na galeria, toque em compartilhar e copie.')
        + (id ? '' : campo('motivo', 'Quem pediu', '<select id="rp-motivo"><option value="" disabled selected>Escolha</option><option value="eu">Quem aparece na foto</option><option value="menor">O responsável por um menor na foto</option><option value="outro">Outra pessoa, ou outro motivo</option></select>')
          + campo('dia', 'Chegou em', '<input type="date" id="rp-dia" value="' + hoje + '" max="' + hoje + '" aria-describedby="rp-dia-dica">', 'O prazo da resposta conta deste dia.')
          + campo('email', 'E-mail, se tiver', '<input type="email" id="rp-email" maxlength="200" autocomplete="off" aria-describedby="rp-email-dica">', 'Com ele, a resposta sai sozinha quando você decidir.')
          + campo('telefone', 'Telefone, se quiser guardar', '<input type="tel" id="rp-telefone" maxlength="50" autocomplete="off">')
          + campo('mensagem', 'O que a pessoa disse, se quiser guardar', '<textarea id="rp-mensagem" maxlength="1000"></textarea>'))
        + '<p id="rp-erro" class="pa-alerta" role="alert" hidden></p></form>';
      const salva = document.createElement('button');
      salva.type = 'submit';
      salva.setAttribute('form', 'rp-form');
      salva.className = 'confirm-ok';
      salva.textContent = id ? 'Indicar' : 'Registrar';
      q('.confirm-foot').appendChild(salva);
      setTimeout(() => { if (folha.aberta()) q('#rp-link').focus(); }, 40);
      q('#rp-form').addEventListener('submit', async ev => {
        ev.preventDefault();
        const val = k => { const el = q('#rp-' + k); return el ? el.value.trim() : ''; };
        const erro = q('#rp-erro');
        erro.hidden = true;
        salva.disabled = true;
        try {
          const r = id ? await api('PUT', '/api/removal-requests/' + id + '/qual', { link: val('link') })
            : await api('POST', '/api/removal-requests', { link: val('link'), motivo: val('motivo'), recebidoEm: val('dia'), email: val('email'), telefone: val('telefone'), mensagem: val('mensagem') });
          folha.fecha();
          await loadRequests();
          toast(id ? 'Foto indicada: ' + (r.fotoNome || r.eventTitle) + '.' : 'Pedido registrado em ' + r.eventTitle + '.', 'ok');
        } catch (err) {
          erro.textContent = err.message || 'Não deu para gravar.';
          erro.hidden = false;
          salva.disabled = false;
        }
      });
    }

    async function resolveRequest(id, btn, desfecho) {
      // Desabilitado enquanto a requisição corre: um duplo clique mandava dois
      // PUT simultâneos, os dois liam o pedido ainda em aberto e a pessoa
      // recebia dois e-mails de "Solicitação atendida". A guarda do servidor
      // pega a repetição em sequência; a simultânea só se evita aqui.
      if (btn) btn.disabled = true;
      // Sem desfecho, o e-mail afirma que a foto saiu: não serve para encerrar
      // um pedido repetido, recusado ou ainda não feito.
      if (!desfecho && !await confirmDialog({
        title: 'Resolver e avisar por e-mail?',
        message: 'A pessoa recebe um e-mail dizendo que o pedido foi atendido e que a foto foi removida do arquivo público. Só confirme se a foto já saiu: não serve para encerrar pedido repetido, recusado ou ainda não feito.',
        confirmLabel: 'Enviar e resolver',
      })) { if (btn) btn.disabled = false; return; }
      try {
        // Com desfecho (só nos pedidos da galeria), o servidor também decide a
        // foto: 'removida' = fica oculta, 'mantida_na_galeria' = fica (ou volta) visível.
        const pedido = await api('PUT', '/api/removal-requests/' + id + '/resolve', desfecho ? { desfecho: desfecho } : undefined);
        acompanhaRevs(pedido && pedido.revs);
        await loadRequests();
        // A decisão vale mesmo sem o e-mail (Resend fora, teto do dia), e
        // resolver de novo não reenvia: se a pessoa ficou sem resposta, só o
        // dono pode avisar, então o aviso diz isso em vez de "foi avisada".
        // Já resolvido em outra aba ou aparelho: o servidor devolve o que está
        // gravado e não mexe na foto, então a frase não pode ser a do botão.
        if (desfecho && pedido && pedido.desfecho !== desfecho) {
          toast('Este pedido já estava resolvido' + (DESFECHO_LABEL[pedido.desfecho] ? ': ' + DESFECHO_LABEL[pedido.desfecho] : '') + '. Nada mudou agora.', 'err');
          return;
        }
        const avisada = !!pedido && pedido.resolvedEmailStatus === 'sent';
        // O pedido registrado sem e-mail: a resposta é do dono, por onde a pessoa falou.
        const semEmail = !!pedido && !pedido.email;
        const texto = (desfecho === 'mantida_na_galeria' ? 'Foto mantida na galeria.' : desfecho === 'removida' ? 'Foto removida da galeria.' + textoDasCopias(pedido) : 'Solicitação marcada como resolvida.')
          + (avisada ? ' A pessoa foi avisada por e-mail.' : semEmail ? ' Falta responder à pessoa: o pedido não tem e-mail.' : ' O e-mail de aviso não saiu: responda à pessoa por fora do site.');
        const atencao = (!avisada && !semEmail) || !!(pedido.semVaga || pedido.semConferirCopias);
        if (faltaAlgo(pedido)) mostraOQueFalta(texto, pedido, atencao);
        else toast(texto, atencao ? 'err' : 'ok');
      } catch(err) {
        toast(err.message || 'Erro.', 'err');
        if (btn) btn.disabled = false;
      }
    }
`;
