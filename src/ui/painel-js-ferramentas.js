// O script do painel, no navegador: exportar, destacar, categorias, edição em massa, e o que todos usam: api(), esc(),
// safeUrl() e o toast. É texto
// dentro de crase: uma crase solta aqui fecha a string. Quem junta os pedaços é dashboard.js.

export const FERRAMENTAS_JS = `
    // ---- Exports ----
    async function exportMetricsCSV() {
      try {
        let data = metricsData;
        if (!metricsLoaded) { data = await api('GET', '/api/metrics'); }
        if (!data || !data.length) return toast('Nenhuma métrica para exportar.', 'err');
        const rows = data.map(m => ({ title: m.title, slug: m.slug, views: m.views || 0, driveClicks: m.driveClicks || 0, galeriaViews: m.galeriaViews || 0, baixarRedes: m.baixarRedes || 0, baixarMax: m.baixarMax || 0 }));
        downloadCSV('metricas-' + csvDate() + '.csv', ['title', 'slug', 'views', 'driveClicks', 'galeriaViews', 'baixarRedes', 'baixarMax'], rows);
      } catch(err) {
        toast(err.message || 'Erro ao exportar métricas.', 'err');
      }
    }

    // A série por dia inteira que o painel tem (até 180 dias, a partir do
    // primeiro dia contado), um projeto por linha e dia: abre direto numa
    // tabela dinâmica. Projeto sem nenhuma visita na janela não entra.
    async function exportSerieCSV() {
      try {
        const d = serieDiaria || await api('GET', '/api/metrics/diario?dias=180');
        if (!d || !d.primeiroDia) return toast('Ainda não há contagem por dia para exportar.', 'err');
        const ini = Math.max(0, d.dias.findIndex(x => x >= d.primeiroDia));
        const rows = [];
        for (const slug of Object.keys(d.projetos).sort()) {
          const p = d.projetos[slug];
          for (let i = ini; i < d.dias.length; i++) {
            const de = arr => (arr && arr[i]) || 0;
            rows.push({ dia: d.dias[i], slug: slug, titulo: tituloDoProjeto(slug), visitas: de(p.views), abriram_drive: de(p.driveClicks),
              abriram_galeria: de(p.galeria), baixadas_redes: de(p.baixarRedes), baixadas_max: de(p.baixarMax) });
          }
        }
        if (!rows.length) return toast('Nenhuma visita contada por dia ainda.', 'err');
        downloadCSV('metricas-por-dia-' + csvDate() + '.csv', ['dia', 'slug', 'titulo', 'visitas', 'abriram_drive', 'abriram_galeria', 'baixadas_redes', 'baixadas_max'], rows);
      } catch(err) {
        toast(err.message || 'Erro ao exportar métricas por dia.', 'err');
      }
    }

    async function exportRemovalCSV() {
      try {
        const data = await api('GET', '/api/removal-requests');
        if (!data || !data.length) return toast('Nenhuma solicitação para exportar.', 'err');
        downloadCSV('solicitacoes-remocao-' + csvDate() + '.csv',
          ['createdAt', 'eventSlug', 'eventTitle', 'method', 'value', 'email', 'phone', 'message', 'fotoId', 'motivo', 'prioridade', 'ocultada', 'desfecho', 'resolved', 'resolvedAt'], data);
      } catch(err) {
        toast(err.message || 'Erro ao exportar solicitações.', 'err');
      }
    }

    async function exportConsentCSV() {
      try {
        const res = await fetch('/api/consent/export', { credentials: 'same-origin' });
        if (res.status === 401) { vaiParaOLogin(); return; }
        if (res.ok) {
          const blob = await res.blob();
          const u = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = u; a.download = 'consentimentos-' + csvDate() + '.csv';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(u), 1000);
        } else {
          const data = await res.json().catch(() => ({}));
          toast(data.error || 'Erro ao exportar consentimentos.', 'err');
        }
      } catch(err) {
        toast(err.message || 'Erro ao exportar consentimentos.', 'err');
      }
    }

    // ---- Pin ----
    async function togglePin(id) {
      const ev = events.find(e => e.id === id);
      if (!ev) return;
      const newPinned = !ev.pinned;
      setRowBusy(id, true);
      try {
        const salvo = await api('PUT', \`/api/events/\${id}\`, { pinned: newPinned });
        events = events.map(e => e.id === id ? salvo : e);
        renderEventList();
        toast(newPinned ? 'Projeto destacado na galeria.' : 'Destaque removido.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao alterar destaque.', 'err');
      } finally {
        setRowBusy(id, false);
      }
    }

    // ---- Categories ----
    function catOptionsHTML(selected) {
      return ['<option value="">Sem categoria</option>']
        .concat(categories.map(c => '<option value="' + esc(c) + '"' + (c === selected ? ' selected' : '') + '>' + esc(c) + '</option>'))
        .join('');
    }
    function catFilterOptionsHTML(selected) {
      return ['<option value="">Todas as categorias</option>']
        .concat(categories.map(c => '<option value="' + esc(c) + '"' + (c === selected ? ' selected' : '') + '>' + esc(c) + '</option>'))
        .join('');
    }
    function refreshCategorySelects() {
      const f = document.getElementById('f-category');
      if (f) { const v = f.value; f.innerHTML = catOptionsHTML(v); }
      const m = document.getElementById('mass-cat');
      if (m) { const v = m.value; m.innerHTML = catOptionsHTML(v); }
      const cf = document.getElementById('category-filter');
      if (cf) { const v = cf.value; cf.innerHTML = catFilterOptionsHTML(v); }
    }
    function renderCategoryManager() {
      const el = document.getElementById('cat-list');
      if (!el) return;
      if (!categories.length) { el.innerHTML = '<span class="cat-empty">Nenhuma categoria ainda.</span>'; return; }
      el.innerHTML = categories.map(c =>
        '<span class="cat-chip">' + esc(c) +
        '<button type="button" title="Excluir" aria-label="Excluir categoria ' + esc(c) + '" data-cat-del="' + esc(c) + '">×</button></span>'
      ).join('');
    }
    document.getElementById('cat-list')?.addEventListener('click', function(ev) {
      const btn = ev.target.closest('[data-cat-del]');
      if (btn) deleteCategory(btn.dataset.catDel);
    });
    async function saveAgenda() {
      const input = document.getElementById('agenda-texto');
      try {
        const res = await api('PUT', '/api/settings/agenda', { texto: input.value || '' });
        input.value = res.texto;
        agendaSalvo = res.texto;
        toast(res.texto ? 'Selo salvo. A galeria mostra em até 1 min.' : 'Selo removido.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao salvar o selo.', 'err');
      }
    }
    async function createCategory() {
      const input = document.getElementById('cat-new');
      const name = (input.value || '').trim();
      if (!name) return toast('Digite o nome da categoria.', 'err');
      try {
        const res = await api('POST', '/api/categories', { name });
        categories = res.categories;
        input.value = '';
        renderCategoryManager();
        refreshCategorySelects();
        toast('Categoria criada.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao criar categoria.', 'err');
      }
    }
    async function deleteCategory(name) {
      const inUse = events.filter(e => e.category === name).length;
      const warn = inUse > 0 ? ' Ela será removida de ' + inUse + ' projeto' + (inUse !== 1 ? 's' : '') + '.' : '';
      const ok = await confirmDialog({
        title: 'Excluir categoria',
        message: 'Excluir a categoria "' + name + '"?' + warn,
        confirmLabel: 'Excluir',
        danger: true,
        typeToConfirm: name,
      });
      if (!ok) return;
      try {
        const res = await api('POST', '/api/categories/delete', { name });
        categories = res.categories;
        events.forEach(e => { if (e.category === name) e.category = ''; });
        acompanhaRevs(res.revs);
        renderCategoryManager();
        refreshCategorySelects();
        renderEventList();
        toast('Categoria excluída.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao excluir categoria.', 'err');
      }
    }

    // ---- Mass edit ----
    function toggleMassMode(force) {
      massMode = typeof force === 'boolean' ? force : !massMode;
      if (!massMode) selectedIds.clear();
      document.getElementById('mass-bar').style.display = massMode ? 'flex' : 'none';
      document.getElementById('mass-toggle').textContent = massMode ? 'Cancelar seleção' : 'Selecionar vários';
      const selAll = document.getElementById('mass-selall');
      if (selAll) selAll.checked = false;
      renderEventList();
      updateMassCount();
    }
    function toggleSelectAll(checked) {
      document.querySelectorAll('#evt-list .evt-check').forEach(cb => {
        cb.checked = checked;
        if (checked) selectedIds.add(cb.dataset.id); else selectedIds.delete(cb.dataset.id);
      });
      updateMassCount();
    }
    function updateMassCount() {
      const el = document.getElementById('mass-count');
      if (el) el.textContent = selectedIds.size + ' selecionado' + (selectedIds.size !== 1 ? 's' : '');
    }
    async function applyMassCategory() {
      if (selectedIds.size === 0) return toast('Selecione ao menos um projeto.', 'err');
      const category = document.getElementById('mass-cat').value;
      const ids = [...selectedIds];
      const ok = await confirmDialog({
        title: 'Aplicar em massa',
        message: (category ? 'Aplicar a categoria "' + category + '" a ' : 'Tirar a categoria de ') + ids.length + ' projeto' + (ids.length !== 1 ? 's' : '') + '? Essa ação não pode ser desfeita em lote.',
        confirmLabel: 'Aplicar',
        danger: true,
        typeToConfirm: String(ids.length),
      });
      if (!ok) return;
      try {
        const res = await api('POST', '/api/events/bulk-category', { ids, category });
        events.forEach(e => { if (selectedIds.has(e.id)) e.category = category; });
        acompanhaRevs(res.revs);
        toggleMassMode(false);
        toast(res.updated + ' projeto' + (res.updated !== 1 ? 's' : '') + ' atualizado' + (res.updated !== 1 ? 's' : '') + '.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao aplicar categoria.', 'err');
      }
    }
    async function applyMassAccess() {
      if (selectedIds.size === 0) return toast('Selecione ao menos um projeto.', 'err');
      const accessType = document.getElementById('mass-access').value;
      const accessLabel = { public: 'Público', private: 'Privado', family: 'Familiar' }[accessType] || accessType;
      const ids = [...selectedIds];
      const ok = await confirmDialog({
        title: 'Aplicar em massa',
        message: 'Aplicar o tipo de acesso "' + accessLabel + '" a ' + ids.length + ' projeto' + (ids.length !== 1 ? 's' : '') + '? Essa ação não pode ser desfeita em lote.',
        confirmLabel: 'Aplicar',
        danger: true,
        typeToConfirm: String(ids.length),
      });
      if (!ok) return;
      try {
        const res = await api('POST', '/api/events/bulk-access', { ids, accessType });
        events.forEach(e => { if (selectedIds.has(e.id) && e.accessType !== 'aprovacao') e.accessType = accessType; });
        acompanhaRevs(res.revs);
        toggleMassMode(false);
        const pulou = res.pulados
          ? ' ' + res.pulados + (res.pulados === 1 ? ' é "Só aprovados" e ficou como estava' : ' são "Só aprovados" e ficaram como estavam') + ': isso só muda no formulário do projeto.'
          : '';
        toast(res.updated + ' projeto' + (res.updated !== 1 ? 's' : '') + ' atualizado' + (res.updated !== 1 ? 's' : '') + '.' + pulou, 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao aplicar tipo de acesso.', 'err');
      }
    }

    // ---- API helper ----
    // Também o backup (que não passa por api()) chama esta: o 401 tem de ter o
    // mesmo destino em toda parte.
    function vaiParaOLogin() {
      // Session expired — send back to login instead of a confusing toast on
      // every action. stashDraft() first so an in-progress edit isn't lost
      // (and, once it is stashed, without the browser's "leave site?").
      saindoComRascunho = stashDraft();
      window.location.href = '/dashboard';
    }
    async function api(method, path, body) {
      // Sem rede, o fetch lança em inglês ("Failed to fetch"), e era isso que
      // aparecia no aviso. "Pode não ter chegado": num envio, a resposta também
      // se perde no caminho, então não dá para prometer que nada foi salvo.
      const res = await fetch(path, {
        method,
        headers: body && method !== 'GET' ? { 'Content-Type': 'application/json' } : {},
        body: body && method !== 'GET' ? JSON.stringify(body) : undefined,
      }).catch(() => { throw new Error('Sem conexão com o site. ' + (method === 'GET' ? 'Confira a internet e tente de novo.' : 'O que você digitou continua aqui; pode não ter chegado. Confira a internet e tente de novo.')); });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        vaiParaOLogin();
        throw new Error(data.error || 'Sessão expirada.');
      }
      if (!res.ok) throw Object.assign(new Error(data.error || 'O site respondeu com erro ' + res.status + '. Espere um minuto e tente de novo.'), { status: res.status });
      return data;
    }

    // ---- Escape ----
    // Mirrors html.js's escaper — defined locally since the browser has no
    // module import. Also escapes ' since values land in single-quoted attrs.
    function esc(s) {
      // Only null/undefined become '' — a truthiness check would also swallow
      // 0, rendering "0 views" as a blank cell.
      if (s === null || s === undefined) return '';
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#x27;');
    }

    // Mirrors urls.js's safeUrl/toHttps, same reason as esc() above. Always
    // pairs with esc(): esc() closes the attribute but doesn't kill the scheme,
    // safeUrl() kills the scheme but returns a raw URL — a backup restore can
    // put a javascript: URL in the KV verbatim, so both are needed together.
    function safeUrl(u) {
      if (typeof u !== 'string') return '';
      const v = u.startsWith('http://') ? 'https://' + u.slice(7) : u;
      // Prefix check instead of regex: an escaped slash in a template literal
      // reads as lint noise for the same test.
      return v.slice(0, 8).toLowerCase() === 'https://' ? v : '';
    }

    // ---- Toast ----
    function toast(msg, type) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.className = 'toast show' + (type ? ' ' + type : '');
      clearTimeout(el._t);
      // Tempo para ler: 3 s bastam para "Evento salvo.", não para um erro de duas
      // frases que diz o que fazer.
      const ms = Math.min(12000, Math.max(type === 'err' ? 6000 : 3000, String(msg).length * 70));
      el._t = setTimeout(() => { el.classList.remove('show'); }, ms);
    }
`;
