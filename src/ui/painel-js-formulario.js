// O script do painel, no navegador: o formulário de projeto: abrir, rascunho, blocos, capas coladas e salvar. É texto
// dentro de crase: uma crase solta aqui fecha a string. Quem junta os pedaços é painel-js.js.

export const FORMULARIO_JS = `
    // ---- Form open/close ----
    // prefill (used by duplicateEvent) opens the "new event" form pre-filled
    // from an existing event, but id stays null so submitForm() POSTs a new
    // event instead of PUTing the source one.
    function openForm(id, prefill) {
      editingId = id || null;
      aberturas++;
      document.getElementById('rosto-indexar-msg').textContent = '';
      ctlRecuperada = null;
      copiaDe = !id && prefill ? { drive: String(prefill.driveUrl || ''), fotosOcultas: [...(prefill.fotosOcultas || [])] } : null;
      const e = id ? events.find(ev => ev.id === id) : (prefill || null);
      revAberta = String((id && e && e.updatedAt) || '');
      formAlbum = !!(id && e && String(e.galeriaAbertura || '').trim());
      document.getElementById('form-title').textContent = id ? 'Editar: ' + ((e && e.title) || 'projeto') : 'Adicionar projeto';
      const slugEl = document.getElementById('f-slug');
      slugEl.value = e ? e.slug : '';
      slugEl.readOnly = !!id;
      slugEl.style.opacity = id ? '.5' : '1';
      document.getElementById('f-title').value = e ? (e.title || '') : '';
      document.getElementById('f-long').value = e ? (e.longDescription || '') : '';
      document.getElementById('f-drive').value = e ? (e.driveUrl || '') : '';
      document.getElementById('f-drive-ig').value = e ? (e.driveUrlInstagram || '') : '';
      document.getElementById('f-creditos').value = e ? (e.galeriaCreditos || '') : '';
      document.getElementById('f-ajuste').value = e ? (e.galeriaAjusteHorario || '') : '';
      document.getElementById('f-ordem').value = e ? (e.galeriaOrdem || '') : '';
      document.getElementById('f-tags-topo').value = e ? (e.tagsTopo || '') : '';
      document.getElementById('f-abertura').value = e ? (e.galeriaAbertura || '') : '';
      document.getElementById('f-estilo').value = (e && e.galeriaEstilo) || 'mosaico';
      document.getElementById('f-recado').value = e ? (e.galeriaRecado || '') : '';
      document.getElementById('f-pix-chave').value = e ? (e.pixChave || '') : '';
      document.getElementById('f-pix-nome').value = e ? (e.pixNome || '') : '';
      document.getElementById('f-pix-cidade').value = e ? (e.pixCidade || '') : '';
      document.getElementById('f-nomes-amigaveis').checked = !!(e && e.nomesAmigaveis);
      document.getElementById('f-galeria-capitulos').checked = !!(e && e.galeriaCapitulos);
      document.getElementById('f-busca-rosto').checked = !!(e && e.buscaRosto);
      document.getElementById('f-busca-leitura-texto').checked = leiturasDe(e).includes('texto');
      document.getElementById('f-busca-leitura-coisas').checked = leiturasDe(e).includes('coisas');
      document.getElementById('f-destaque-maximo').checked = !!(e && e.destaqueMaximo);
      // Projeto novo nasce DESLIGADO (17/12, pedido do dono); projeto que já existe
      // e nunca gravou o campo segue ligado, como sempre foi (o servidor lê "!== false").
      document.getElementById('f-galeria-auto').checked = !!e && e.galeriaAtualizacaoAuto !== false;
      document.getElementById('f-galeria-periodo').value = String(e && e.galeriaPeriodo || 600);
      document.getElementById('f-apagadas').hidden = true;
      document.getElementById('f-saidas').hidden = true;
      document.getElementById('f-saidas-btn').disabled = !(e && e.slug && id);
      mostraProgresso(e);
      pintaRostos();
      document.getElementById('f-apagadas-btn').disabled = !(e && e.slug && id);
      document.getElementById('f-galeria-agora').href = e && e.slug ? '/galeria/' + encodeURIComponent(e.slug) + '?atualizar=1' : '#';
      document.getElementById('f-drive-videos').value = e ? (e.driveUrlVideos || '') : '';
      document.getElementById('f-youtube').value = e && e.youtubeId ? 'https://youtu.be/' + e.youtubeId : '';
      // Vertical volta como link de Shorts: o servidor o reconhece como
      // vertical, então editar e salvar sem mexer não perde a proporção.
      document.getElementById('f-youtube-mais').value = e && Array.isArray(e.youtubeMais)
        ? e.youtubeMais.map(v => v.lista ? 'https://www.youtube.com/playlist?list=' + v.id : v.vertical ? 'https://www.youtube.com/shorts/' + v.id : 'https://youtu.be/' + v.id).join('\\n')
        : '';
      document.getElementById('f-date').value = e ? (e.date || '') : '';
      document.getElementById('f-credits').value = e ? (e.eventCredits || '') : '';
      mostraFaixa(e);
      document.getElementById('f-purl').value = e ? (e.projectUrl || '') : '';
      document.getElementById('f-promised').value = e ? (e.promisedDate || '') : '';
      document.getElementById('f-visible').checked = e ? (e.visible !== false) : true;
      document.getElementById('f-comingsoon').checked = e ? (e.comingSoon === true) : false;
      document.getElementById('f-lancar-em').value = isoParaLocal(e && e.lancarEm);
      document.getElementById('f-lancar-contagem').checked = !!(e && e.lancarContagem === true);
      // A senha da prévia nunca volta ao navegador: só "definida" ou não.
      document.getElementById('f-previa-senha').value = '';
      document.getElementById('f-previa-senha').setAttribute('placeholder', e && e.previaSenha ? 'definida (digite outra para trocar)' : 'nenhuma');
      document.getElementById('f-previa-remover').checked = false;
      document.getElementById('f-previa-tirar').hidden = !(e && e.previaSenha);
      document.getElementById('f-editora-senha').value = '';
      document.getElementById('f-editora-senha').setAttribute('placeholder', e && e.editoraSenha ? 'definida (digite outra para trocar)' : 'nenhuma');
      document.getElementById('f-editora-remover').checked = false;
      document.getElementById('f-editora-tirar').hidden = !(e && e.editoraSenha);
      // Controle de acesso (#136) e validade (#441). A senha nunca volta ao
      // navegador (só "definida" ou não); a lista de e-mails é lida à parte.
      document.getElementById('f-ctl-senha').value = '';
      document.getElementById('f-ctl-senha').setAttribute('placeholder', e && e.controleSenha ? 'definida (digite outra para trocar)' : 'nenhuma');
      document.getElementById('f-ctl-senha-remover').checked = false;
      document.getElementById('f-ctl-senha-tirar').hidden = !(e && e.controleSenha);
      document.getElementById('f-ctl-email').checked = !!(e && e.controleEmail === true);
      document.getElementById('f-ctl-aprov').checked = !!(e && e.controleAprovacao === true);
      document.getElementById('f-ctl-dias').value = String(e && e.controleDias ? e.controleDias : 30);
      document.getElementById('f-disp-ate').value = isoParaSP(e && e.disponivelAte);
      document.getElementById('f-ctl-emails').value = '';
      carregaListaDoControle(e);
      document.getElementById('f-status').value = e?.status || 'entregue';
      document.getElementById('f-access').value = e?.accessType || 'public';
      document.getElementById('f-album-pai').value = e && e.albumPai ? e.albumPai : (document.querySelector('#f-album-pai option')?.getAttribute('value') || '');
      document.getElementById('f-aparelhos').value = String(e && e.aparelhosPorPessoa ? e.aparelhosPorPessoa : 2);
      document.getElementById('f-cartao-album').checked = !(e && e.cartaoNoAlbum === false);
      mostraAprovacao();
      mostraSoAlbum();
      document.getElementById('f-category').value = e?.category || '';
      document.getElementById('f-notes').value = e?.internalNotes || '';
      const alertActive = e?.photosAlert?.active === true;
      const alertActiveEl = document.getElementById('f-alert-active');
      alertActiveEl.checked = alertActive;
      alertActiveEl.dataset.wasActive = alertActive ? '1' : '0';
      document.getElementById('f-alert-expires').value = String(e?.photosAlert?.expiresAfterHours ?? 24);
      document.getElementById('f-alert-kind').value = e?.photosAlert?.kind === 'videos' ? 'videos' : 'fotos';
      toggleAlertOpts(alertActive);
      const initPhotos = e
        ? (Array.isArray(e.photos) && e.photos.length ? e.photos : e.thumbnailUrl ? [e.thumbnailUrl] : [])
        : [];
      photoList = [...initPhotos];
      renderPhotoList();
      document.getElementById('f-photo-alts').value = Array.isArray(e?.photoAlts) ? e.photoAlts.join('\\n') : '';
      closePastePhotos();
      // Todo formulário abre igual: o essencial aberto, o resto recolhido com
      // o resumo à vista. Rola para o topo (o sheet guardava a rolagem anterior).
      document.querySelectorAll('.avancado,.saiba').forEach(d => { d.open = false; });
      irParaBloco('bf-basico', true);
      atualizaAcoesForm(e, id);
      mostraIndexar();
      atualizaResumos();
      lastFocused = document.activeElement;
      document.getElementById('overlay').classList.add('open');
      // A página atrás da folha fica "inert": o foco preso pelo teclado não
      // segurava o leitor de tela, que navega por outros caminhos.
      document.getElementById('app').inert = true;
      document.body.style.overflow = 'hidden';
      // A URL ganha o foco quando a folha termina de abrir — a não ser que
      // alguém já esteja num campo dela: quem toca rápido (ou um roteiro que
      // preenche) perdia o foco no meio da digitação, e o texto ia parar na URL.
      if (!id) setTimeout(() => { if (!document.getElementById('overlay').contains(document.activeElement)) slugEl.focus(); }, 100);
      formSnapshot = snapshotForm();
    }

    // Mirrors the fields submitForm() reads into its save payload (plus
    // photoList) — keep the two in sync when adding a field.
    function snapshotForm() {
      const val = id => document.getElementById(id)?.value ?? '';
      const chk = id => document.getElementById(id)?.checked ?? false;
      return JSON.stringify({
        // O slug também: num evento novo, digitar só a URL e fechar não
        // perguntava nada, e o rascunho de sessão expirada voltava sem ela.
        slug: val('f-slug'),
        title: val('f-title'), long: val('f-long'), drive: val('f-drive'),
        driveIg: val('f-drive-ig'), creditos: val('f-creditos'), ajuste: val('f-ajuste'), ordem: val('f-ordem'), tagsTopo: val('f-tags-topo'), abertura: val('f-abertura'), estilo: val('f-estilo'), recado: val('f-recado'), pixChave: val('f-pix-chave'), pixNome: val('f-pix-nome'), pixCidade: val('f-pix-cidade'), nomesAmigaveis: chk('f-nomes-amigaveis'), galeriaCapitulos: chk('f-galeria-capitulos'), buscaRosto: chk('f-busca-rosto'), buscaLeituras: [chk('f-busca-leitura-texto') && 'texto', chk('f-busca-leitura-coisas') && 'coisas'].filter(Boolean), destaqueMaximo: chk('f-destaque-maximo'), galeriaAuto: chk('f-galeria-auto'), galeriaPeriodo: val('f-galeria-periodo'), driveVideos: val('f-drive-videos'), youtube: val('f-youtube'), youtubeMais: val('f-youtube-mais'), date: val('f-date'), credits: val('f-credits'), purl: val('f-purl'),
        promised: val('f-promised'),
        visible: chk('f-visible'), comingSoon: chk('f-comingsoon'), lancarEm: val('f-lancar-em'), lancarContagem: chk('f-lancar-contagem'), status: val('f-status'),
        accessType: val('f-access'), category: val('f-category'), notes: val('f-notes'),
        ctlEmail: chk('f-ctl-email'), ctlAprov: chk('f-ctl-aprov'), ctlDias: val('f-ctl-dias'), dispAte: val('f-disp-ate'), ctlEmails: val('f-ctl-emails'),
        albumPai: val('f-album-pai'), aparelhos: val('f-aparelhos'), cartaoNoAlbum: chk('f-cartao-album'),
        alertActive: chk('f-alert-active'), alertExpires: val('f-alert-expires'), alertKind: val('f-alert-kind'),
        // Desligar e religar o aviso nesta edição reinicia o contador ao
        // salvar (ver toggleAlertOpts no despacho) — muda o que é gravado,
        // então conta como alteração e vai junto no rascunho.
        alertWasActive: document.getElementById('f-alert-active')?.dataset.wasActive ?? '',
        photos: photoList,
        photoAlts: document.getElementById('f-photo-alts')?.value ?? '',
      });
    }
    // Senha digitada ou "Tirar a senha" não entram no retrato (ele vai para o
    // rascunho), mas fechar também as perde.
    function senhaMexida() {
      return ['previa', 'editora', 'ctl'].some(n => document.getElementById('f-' + n + '-senha').value !== ''
        || document.getElementById('f-' + n + (n === 'ctl' ? '-senha-remover' : '-remover')).checked);
    }
    function isFormDirty() {
      return document.getElementById('overlay').classList.contains('open') && (snapshotForm() !== formSnapshot || senhaMexida());
    }

    // ---- Rascunho de emergência (sessão expirada) ----
    // A sessão expira por inatividade (2h); api() manda para o login no 401 e,
    // sem isto, o que estava sendo editado se perdia. sessionStorage (não
    // localStorage) porque o rascunho pode conter notas internas e deve
    // morrer com a aba.
    function stashDraft() {
      if (!document.getElementById('overlay').classList.contains('open')) return false;
      if (snapshotForm() === formSnapshot) return false; // nada que o rascunho guarde
      try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
          editingId, at: Date.now(), form: snapshotForm(), copiaDe, revAberta, ctlListaPronta,
        }));
        return true;
      } catch (_) { return false; }
    }

    function restoreDraft() {
      let raw = null;
      try {
        raw = sessionStorage.getItem(DRAFT_KEY);
        sessionStorage.removeItem(DRAFT_KEY); // só uma tentativa: se falhar, não fica insistindo
      } catch (_) { return; }
      if (!raw) return;

      let d;
      try { d = JSON.parse(raw); } catch (_) { return; }
      if (!d || !d.form || Date.now() - d.at > DRAFT_MAX_AGE_MS) return;
      // O evento pode ter sido apagado enquanto a sessão estava expirada.
      if (d.editingId && !events.some(e => e.id === d.editingId)) return;

      let f;
      try { f = JSON.parse(d.form); } catch (_) { return; }

      openForm(d.editingId || undefined);
      copiaDe = d.copiaDe || null;
      // A versão que o rascunho editava, não a de agora: senão ele desfaria calado o que mudou no meio.
      if (typeof d.revAberta === 'string') revAberta = d.revAberta;
      // Sem a lista lida antes da queda, o campo do rascunho está vazio e não vale.
      if (d.ctlListaPronta) ctlRecuperada = String(f.ctlEmails ?? '');
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ''; };
      const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };
      if (!d.editingId) set('f-slug', f.slug); // na edição o slug é só leitura
      set('f-title', f.title); set('f-long', f.long); set('f-drive', f.drive);
      set('f-drive-ig', f.driveIg); set('f-creditos', f.creditos); set('f-ajuste', f.ajuste); set('f-ordem', f.ordem); set('f-tags-topo', f.tagsTopo); set('f-abertura', f.abertura); if (f.estilo) set('f-estilo', f.estilo); set('f-recado', f.recado); set('f-pix-chave', f.pixChave); set('f-pix-nome', f.pixNome); set('f-pix-cidade', f.pixCidade); setChk('f-nomes-amigaveis', f.nomesAmigaveis); setChk('f-galeria-capitulos', f.galeriaCapitulos); setChk('f-busca-rosto', f.buscaRosto); setChk('f-busca-leitura-texto', leiturasDe(f).includes('texto')); setChk('f-busca-leitura-coisas', leiturasDe(f).includes('coisas')); setChk('f-destaque-maximo', f.destaqueMaximo); setChk('f-galeria-auto', f.galeriaAuto); set('f-galeria-periodo', f.galeriaPeriodo); set('f-drive-videos', f.driveVideos); set('f-youtube', f.youtube); set('f-youtube-mais', f.youtubeMais); set('f-date', f.date); set('f-credits', f.credits);
      set('f-purl', f.purl); set('f-promised', f.promised); set('f-status', f.status); set('f-access', f.accessType);
      if (typeof f.ctlEmail === 'boolean') { setChk('f-ctl-email', f.ctlEmail); setChk('f-ctl-aprov', f.ctlAprov); set('f-ctl-dias', f.ctlDias || '30'); set('f-disp-ate', f.dispAte); set('f-ctl-emails', f.ctlEmails); mostraControle(); }
      set('f-category', f.category); set('f-notes', f.notes); set('f-alert-expires', f.alertExpires);
      if (f.albumPai) set('f-album-pai', f.albumPai); if (f.aparelhos) set('f-aparelhos', f.aparelhos); if (typeof f.cartaoNoAlbum === 'boolean') setChk('f-cartao-album', f.cartaoNoAlbum);
      mostraAprovacao();
      set('f-alert-kind', f.alertKind || 'fotos');
      setChk('f-visible', f.visible); setChk('f-comingsoon', f.comingSoon); set('f-lancar-em', f.lancarEm); setChk('f-lancar-contagem', f.lancarContagem);
      setChk('f-alert-active', f.alertActive);
      // Desligado e religado antes de a sessão cair: o contador ainda recomeça.
      if (f.alertWasActive === '0') document.getElementById('f-alert-active').dataset.wasActive = '0';
      toggleAlertOpts(!!f.alertActive);
      if (Array.isArray(f.photos)) { photoList = [...f.photos]; renderPhotoList(); }
      if (typeof f.photoAlts === 'string') document.getElementById('f-photo-alts').value = f.photoAlts;
      atualizaResumos();
      // NÃO atualiza formSnapshot: o rascunho é justamente "alterações não
      // salvas", e fechar sem salvar tem que continuar pedindo confirmação.
      toast('Sua sessão tinha expirado. Recuperei o que você estava editando.', 'ok');
    }

    // skipCheck=true is used right after a successful save, where there's
    // nothing left to discard.
    async function closeForm(skipCheck) {
      if (!skipCheck && isFormDirty()) {
        const ok = await confirmDialog({
          title: 'Descartar alterações?',
          message: 'Você tem alterações não salvas neste projeto.',
          confirmLabel: 'Descartar',
          cancelLabel: 'Continuar editando',
          danger: true,
        });
        if (!ok) return;
      }
      document.getElementById('overlay').classList.remove('open');
      document.getElementById('app').inert = false;
      document.body.style.overflow = '';
      editingId = null;
      // Salvar redesenha a lista: o botão "Editar" de onde se veio já é outro.
      const cartao = lastFocused && !lastFocused.isConnected && lastFocused.dataset && lastFocused.dataset.id;
      const linha = cartao && document.getElementById('evt-' + cartao);
      const volta = cartao ? linha && linha.querySelector('.act-edit') : lastFocused;
      if (volta && typeof volta.focus === 'function') {
        try { volta.focus(); } catch (e) {}
      }
      lastFocused = null;
    }

    // Ajustes com algo não salvo (senha, categoria nova, selo, arquivo do
    // restaurar) ou Contas (o lançamento e os textos da página): sair daqui
    // perde isso, e o rascunho só cobre o formulário de evento.
    function ajustesSujos() {
      const val = id => (document.getElementById(id)?.value || '');
      const arquivo = /** @type {HTMLInputElement | null} */ (document.getElementById('restore-file'));
      return val('new-pass') !== '' || val('new-pass2') !== ''
        || val('agenda-texto').trim() !== agendaSalvo
        || val('cat-new').trim() !== ''
        || contasSujo() || contasTextosSujos()
        || !!(arquivo && arquivo.files && arquivo.files.length);
    }
    // O "Sair do site?" vale também na saída para o login por sessão expirada,
    // quando Ajustes está sujo: o texto de lá não foi para o rascunho, e ficar na
    // página é o único jeito de copiá-lo.
    window.addEventListener('beforeunload', function(e) {
      if ((!saindoComRascunho && isFormDirty()) || ajustesSujos()) { e.preventDefault(); e.returnValue = ''; }
    });

    // ---- Form keyboard handling (Esc close, Ctrl/Cmd+Enter submit, focus trap) ----
    document.getElementById('overlay').addEventListener('keydown', function(e) {
      if (e.key === 'Escape') { e.preventDefault(); closeForm(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); submitForm(); return; }
      if (e.key === 'Tab') {
        const sheet = document.getElementById('sheet');
        const focusable = sheet.querySelectorAll('a[href],button:not([disabled]),summary,input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])');
        const items = Array.prototype.filter.call(focusable, el => el.offsetParent !== null || el === document.activeElement);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    // O navegador não rola quando o campo focado já aparece pela metade: quem
    // vai de Tab via a caixa alta (texto de abertura) cortada no rodapé.
    document.getElementById('overlay').addEventListener('keyup', function(e) {
      const a = document.activeElement;
      if (e.key === 'Tab' && a && a.closest('.sheet-body')) a.scrollIntoView({ block: 'nearest' });
    });

    function toggleAlertOpts(on) {
      document.getElementById('alert-opts').style.display = on ? 'block' : 'none';
    }

    // ---- Blocos do formulário (#220) ----
    // Atalho: abre o bloco (se estiver recolhido) e rola até ele.
    function irParaBloco(id, semFoco) {
      let b = document.getElementById(id);
      if (!b) return;
      // "bf-producao" (Prazo e status) mora dentro da aba Básico, e os campos
      // de dentro de um "Avançado" fechado também precisam abrir.
      const painel = /** @type {HTMLElement | null} */ (b.closest('.bloco-form'));
      if (painel) b = painel;
      let av = document.getElementById(id) && document.getElementById(id).closest('details.avancado');
      if (av) av.open = true;
      document.querySelectorAll('#bf-abas .ftab').forEach(t => {
        const sel = t.getAttribute('aria-controls') === b.id;
        t.setAttribute('aria-selected', String(sel));
        t.setAttribute('tabindex', sel ? '0' : '-1');
        // A aba ativa sempre à vista na faixa rolável (no celular a faixa é
        // mais larga que a tela), sem rolar a página: só o scrollLeft da faixa.
        if (sel) { const a = /** @type {HTMLElement} */ (t); const f = a.parentElement; if (f) f.scrollLeft = Math.max(0, a.offsetLeft - (f.clientWidth - a.offsetWidth) / 2); }
      });
      document.querySelectorAll('.sheet-body > .bloco-form').forEach(p => { p.toggleAttribute('hidden', p !== b); });
      const corpo = document.querySelector('.sheet-body');
      if (corpo) corpo.scrollTop = 0;
      if (!semFoco) {
        const alvo = document.getElementById(id);
        if (alvo && alvo !== b && alvo.scrollIntoView) alvo.scrollIntoView({ block: 'start' });
      }
    }
    // Teclado nas abas: setas, Home e End andam entre elas (padrão WAI-ARIA).
    document.getElementById('bf-abas').addEventListener('keydown', function(ev) {
      const abas = Array.from(document.querySelectorAll('#bf-abas .ftab:not([hidden])'));
      const i = abas.indexOf(document.activeElement);
      if (i < 0) return;
      let j = -1;
      if (ev.key === 'ArrowRight') j = (i + 1) % abas.length;
      else if (ev.key === 'ArrowLeft') j = (i - 1 + abas.length) % abas.length;
      else if (ev.key === 'Home') j = 0;
      else if (ev.key === 'End') j = abas.length - 1;
      if (j < 0) return;
      ev.preventDefault();
      abas[j].focus();
      irParaBloco(abas[j].dataset.alvo, true);
    });
    // O topo da tela de edição: o que antes morava no menu "⋯" do card (abrir a
    // página, galeria, QR, pastas e links, pedidos de acesso). Só num projeto
    // que já existe.
    function atualizaAcoesForm(e, id) {
      const caixa = document.getElementById('form-acoes');
      if (!id || !e || !e.slug) { caixa.hidden = true; return; }
      caixa.hidden = false;
      document.getElementById('fa-abrir').href = '/' + encodeURIComponent(e.slug);
      document.getElementById('fa-galeria').href = '/galeria/' + encodeURIComponent(e.slug);
      document.getElementById('fa-pastas').hidden = !(e.driveUrl || e.accessType === 'aprovacao');
      const ped = document.getElementById('fa-pedidos');
      ped.hidden = !(e.accessType === 'aprovacao' || e.controleAprovacao === true);
      ped.href = '/acesso/' + encodeURIComponent(e.slug);
      // Relatório para o cliente (#439): página para imprimir ou salvar em PDF.
      document.getElementById('fa-relatorio').href = '/dashboard/relatorio/' + encodeURIComponent(e.slug) + '?dias=30';
    }
    function formQr(btn) { if (editingId) abreQr(editingId, btn); }
    function formPastas(btn) { if (editingId) abrePastas(editingId, btn); }
    // Erro de validação num campo que está noutra aba (ou num "Avançado"
    // fechado): vai para a aba e põe o foco no campo — senão o aviso fala de
    // algo que não está à vista.
    function mostraCampo(id) {
      const el = document.getElementById(id);
      if (!el) return;
      irParaBloco(id, true);
      el.focus();
    }
    // Resumo de cada bloco, visível quando ele está recolhido: o dono vê o
    // essencial (acesso, status, vídeos) sem abrir nada.
    function atualizaResumos() {
      const val = id => (document.getElementById(id)?.value || '').trim();
      const chk = id => !!document.getElementById(id)?.checked;
      const ddmm = iso => /^\\d{4}-\\d{2}-\\d{2}$/.test(iso) ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';
      const nVideos = (val('f-youtube') ? 1 : 0) + val('f-youtube-mais').split('\\n').filter(l => l.trim()).length;
      const acesso = { public: 'Público', private: 'Privado', family: 'Familiar', aprovacao: 'Só aprovados' }[val('f-access')] || '';
      const capas = photoList.filter(u => (u || '').trim()).length;
      const resumos = {
        'bf-basico': val('f-slug') ? '/' + val('f-slug') : '',
        'bf-fotos': (val('f-drive') ? 'pasta ligada' : 'falta a pasta do Drive') + ' · ' + capas + (capas === 1 ? ' capa' : ' capas'),
        'bf-video': nVideos ? nVideos + (nVideos === 1 ? ' vídeo' : ' vídeos') : 'nenhum',
        'bf-acesso': acesso + (chk('f-visible') ? '' : ' · oculto') + (chk('f-comingsoon') ? ' · em breve' : '') + (val('f-lancar-em') ? ' · lançamento marcado' : '')
          + (val('f-access') !== 'aprovacao' && (val('f-ctl-senha') || (editingId && /** @type {any} */ (events.find(ev => ev.id === editingId))?.controleSenha && !chk('f-ctl-senha-remover')) || chk('f-ctl-email') || chk('f-ctl-aprov')) ? ' · entrada controlada' : '')
          + (val('f-disp-ate') ? ' · disponível até ' + val('f-disp-ate').slice(8, 10) + '/' + val('f-disp-ate').slice(5, 7) : ''),
        'bf-producao': (STATUS_LABELS[val('f-status')] || '') + (ddmm(val('f-promised')) ? ' · prazo ' + ddmm(val('f-promised')) : ''),
        'bf-pagina': chk('f-alert-active') ? 'aviso de novidade ligado' : '',
        // Álbum (v3.8.1): o que está ligado, num relance.
        'bf-pagos': [chk('f-busca-rosto') ? 'busca pelo rosto' : '', [chk('f-busca-leitura-texto') ? 'palavras e números' : '', chk('f-busca-leitura-coisas') ? 'objetos e cenas' : ''].filter(Boolean).join(' + ')].filter(Boolean).join(' · ') || 'desligados',
        'bf-album': val('f-abertura') ? 'apresentação' : 'desligado',
      };
      document.querySelectorAll('[data-resumo]').forEach(el => { el.textContent = resumos[el.dataset.resumo] || ''; });
    }
    document.getElementById('sheet').addEventListener('input', atualizaResumos);
    document.getElementById('sheet').addEventListener('change', atualizaResumos);
    // Os campos do "Só aprovados" (v6.3.0) só aparecem com ele escolhido.
    function mostraAprovacao() {
      const sim = document.getElementById('f-access').value === 'aprovacao';
      document.getElementById('aprov-campos').hidden = !sim;
      const slug = (document.getElementById('f-slug').value || '').trim();
      document.getElementById('aprov-slug').textContent = slug || 'formatura';
      const link = document.getElementById('aprov-pedidos');
      link.hidden = !(sim && editingId && slug);
      if (slug) link.setAttribute('href', '/acesso/' + encodeURIComponent(slug));
    }
    // Controle de acesso (#136): o que aparece depende do que está ligado.
    function mostraControle() {
      const aprovacaoLegada = document.getElementById('f-access').value === 'aprovacao';
      document.getElementById('ctl-campos').hidden = aprovacaoLegada;
      document.getElementById('ctl-nota-aprov').hidden = !aprovacaoLegada;
      document.getElementById('ctl-lista-box').hidden = !document.getElementById('f-ctl-email').checked;
      const slug = (document.getElementById('f-slug').value || '').trim();
      const link = document.getElementById('ctl-pedidos');
      link.hidden = !(editingId && slug && document.getElementById('f-ctl-aprov').checked);
      if (slug) link.setAttribute('href', '/acesso/' + encodeURIComponent(slug));
      document.getElementById('ctl-encerrar-box').hidden = !editingId;
    }
    document.getElementById('f-access').addEventListener('change', mostraControle);
    document.getElementById('f-ctl-email').addEventListener('change', mostraControle);
    // "Indexar agora" e "Quem saiu da busca" só fazem sentido com a busca ligada
    // (e o primeiro, só num projeto já salvo).
    function mostraIndexar() {
      const rosto = document.getElementById('f-busca-rosto').checked;
      const algum = rosto || document.getElementById('f-busca-leitura-texto').checked || document.getElementById('f-busca-leitura-coisas').checked;
      document.getElementById('rosto-indexar-btn').parentElement.hidden = !(algum && editingId);
      document.getElementById('f-saidas-btn').parentElement.hidden = !rosto;
    }
    ['f-busca-rosto', 'f-busca-leitura-texto', 'f-busca-leitura-coisas'].forEach(i => document.getElementById(i).addEventListener('change', mostraIndexar));
    document.getElementById('f-ctl-aprov').addEventListener('change', mostraControle);
    document.getElementById('f-slug').addEventListener('input', mostraControle);
    // O horário da validade é o de São Paulo, em qualquer aparelho (o Brasil
    // não tem horário de verão desde 2019: -03:00).
    function isoParaSP(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
      return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute;
    }
    function spParaIso(v) {
      if (!v) return '';
      const t = Date.parse(v + ':00-03:00');
      return isNaN(t) ? '' : new Date(t).toISOString();
    }
    // A lista de e-mails do projeto, lida ao abrir o formulário (D1, à parte do
    // evento). Enquanto não chega, o campo fica travado e a lista NÃO vai no
    // envio: salvar não apaga o que não foi lido.
    function carregaListaDoControle(e) {
      const caixa = document.getElementById('f-ctl-emails');
      const estado = document.getElementById('ctl-lista-estado');
      caixa.disabled = false;
      ctlListaPronta = false;
      if (!editingId || !(e && e.slug)) { ctlListaPronta = true; estado.textContent = ''; mostraControle(); return; }
      caixa.disabled = true;
      estado.textContent = 'Lendo a lista…';
      const id = editingId;
      api('GET', '/api/controle/lista?slug=' + encodeURIComponent(e.slug)).then(r => {
        if (editingId !== id) return;
        caixa.value = ctlRecuperada ?? (r.texto || '');
        // A lista chega depois do retrato do formulário: entra nele como a salva,
        // senão abrir e fechar já contava como alteração.
        const retrato = JSON.parse(formSnapshot);
        retrato.ctlEmails = r.texto || '';
        formSnapshot = JSON.stringify(retrato);
        caixa.disabled = false;
        ctlListaPronta = true;
        estado.textContent = r.total ? r.total + (r.total === 1 ? ' item na lista.' : ' itens na lista.') : '';
      }).catch(() => {
        if (editingId !== id) return;
        if (ctlRecuperada !== null) { caixa.disabled = false; ctlListaPronta = true; estado.textContent = ''; return; }
        estado.textContent = 'Não consegui ler a lista agora: ela fica como está se você salvar.';
      });
      mostraControle();
    }
    async function encerraEntradas() {
      const e = events.find(ev => ev.id === editingId);
      if (!e) return;
      const ok = await confirmDialog({
        title: 'Encerrar as entradas de "' + (e.title || e.slug) + '"?',
        message: 'Quem entrou pela senha ou por um código de e-mail precisa entrar de novo. A senha e a lista continuam valendo.',
        confirmLabel: 'Encerrar',
        danger: true,
      });
      if (!ok) return;
      try {
        await api('POST', '/api/controle/encerrar', { slug: e.slug });
        toast('Entradas encerradas.', 'ok');
      } catch (err) {
        toast(err.message || 'Não foi possível encerrar agora.', 'err');
      }
    }
    document.getElementById('f-access').addEventListener('change', mostraAprovacao);
    document.getElementById('f-slug').addEventListener('input', mostraAprovacao);

    // ---- Photo list ----
    function renderPhotoList() {
      const container = document.getElementById('photo-list');
      const addBtn = document.getElementById('btn-add-photo');
      const pasteBtn = document.getElementById('btn-paste-photos');
      if (photoList.length === 0) {
        container.innerHTML = '';
      } else {
        container.innerHTML = photoList.map((url, i) => \`
          <div class="photo-row" id="pr-\${i}">
            <div class="photo-row-inner">
              <button type="button" class="photo-num" data-i="\${i}" title="Arraste para mudar a ordem" aria-label="Foto \${i + 1} de \${photoList.length}: arraste, ou use as setas, para mudar a ordem"><svg width="12" height="18" viewBox="0 0 12 18" fill="currentColor" aria-hidden="true"><circle cx="3" cy="3" r="1.6"/><circle cx="9" cy="3" r="1.6"/><circle cx="3" cy="9" r="1.6"/><circle cx="9" cy="9" r="1.6"/><circle cx="3" cy="15" r="1.6"/><circle cx="9" cy="15" r="1.6"/></svg></button>
              <input type="url" value="\${esc(url)}" placeholder="URL da foto" aria-label="URL da foto \${i + 1}"
                data-photo-input data-i="\${i}">
              \${i === 0 ? '' : \`<img class="photo-mini" id="pm-\${i}" src="\${esc(url)}" \${url ? 'style="display:block"' : ''} alt="" data-onerror="hide" data-onload="show">\`}
              <button type="button" class="icon-btn danger" data-action="removePhoto" data-i="\${i}" title="Remover" aria-label="Remover foto">
                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
            \${i === 0 ? '<span class="photo-badge">capa da galeria</span>' : ''}
            <span class="photo-badge photo-oculta" id="po-\${i}" \${capaOculta(url) ? '' : 'hidden'}>oculta: não aparece ao público</span>
            \${i === 0 ? \`<img class="photo-cover-preview" id="pcover" src="\${esc(url)}" \${url ? 'style="display:block"' : ''} alt="" data-onerror="hide" data-onload="show">\` : ''}
          </div>\`).join('');
      }
      if (addBtn) addBtn.style.display = photoList.length >= 6 ? 'none' : 'inline-flex';
      if (pasteBtn) pasteBtn.style.display = photoList.length >= 6 ? 'none' : '';
      const driveBtn = document.getElementById('btn-drive-photos');
      if (driveBtn) driveBtn.style.display = photoList.length >= 6 ? 'none' : '';
      ligaOrdem();
      // Adicionar, remover e colar fotos são cliques, não 'input': o resumo do
      // bloco recolhido ("2 capas") ficava velho até a próxima digitação.
      atualizaResumos();
    }

    // A capa que o dono ocultou na galeria: o site a pula (comCapasVisiveis, em
    // src/drive.js), e sem este aviso ele não saberia por quê.
    function capaOculta(url) {
      const ev = events.find(x => x.id === editingId);
      return !!ev && Array.isArray(ev.fotosOcultas) && ev.fotosOcultas.some(id => String(url || '').includes(id));
    }

    function addPhotoInput(url) {
      if (photoList.length >= 6) return;
      photoList.push(url || '');
      renderPhotoList();
      setTimeout(() => {
        const inputs = document.querySelectorAll('.photo-row-inner input');
        if (inputs.length) inputs[inputs.length - 1].focus();
      }, 50);
    }

    // Arrastar (src/navegador/ordena.js) ou as setas do teclado: a primeira é a capa.
    function movePhoto(de, para) {
      if (para < 0 || para >= photoList.length || de === para) return;
      const alts = document.getElementById('f-photo-alts');
      const linhas = alts.value.split('\\n');
      while (linhas.length < photoList.length) linhas.push('');
      for (const l of [photoList, linhas]) l.splice(para, 0, l.splice(de, 1)[0]);
      alts.value = linhas.join('\\n').replace(/\\n+$/, '');
      renderPhotoList();
      document.getElementById('photo-list').querySelectorAll('.photo-num')[para].focus();
    }
    document.getElementById('photo-list').addEventListener('keydown', function(e) {
      const b = e.target.closest('.photo-num');
      const passo = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (!b || !passo) return;
      e.preventDefault();
      movePhoto(Number(b.dataset.i), Number(b.dataset.i) + passo);
    });
    let ordenando = false;
    function ligaOrdem() {
      if (ordenando || photoList.length < 2) return;
      ordenando = true;
      modulo('ordena').then(function() { window.fotosOrdena(document.getElementById('photo-list'), '.photo-num', movePhoto); }, function() { ordenando = false; });
    }

    function removePhotoInput(i) {
      photoList.splice(i, 1);
      // A descrição casa com a foto pela posição: sai junto.
      const alts = document.getElementById('f-photo-alts');
      const linhas = alts.value.split('\\n');
      linhas.splice(i, 1);
      alts.value = linhas.join('\\n');
      renderPhotoList();
    }

    // ---- Bulk photo paste (one link per line) ----
    function openPastePhotos() {
      document.getElementById('paste-photos-box').style.display = '';
      document.getElementById('paste-photos-input').focus();
    }
    function closePastePhotos() {
      document.getElementById('paste-photos-box').style.display = 'none';
      document.getElementById('paste-photos-input').value = '';
    }
    function commitPastePhotos() {
      const raw = document.getElementById('paste-photos-input').value;
      const lines = raw.split('\\n').map(l => l.trim()).filter(Boolean);
      if (!lines.length) { closePastePhotos(); return; }
      const room = 6 - photoList.length;
      if (room <= 0) { toast('Limite de 6 fotos atingido.', 'err'); return; }
      photoList.push(...lines.slice(0, room));
      renderPhotoList();
      closePastePhotos();
      if (lines.length > room) toast('Só ' + room + ' vaga(s) — o restante foi ignorado.', 'err');
      else toast(lines.slice(0, room).length + ' foto(s) adicionada(s).', 'ok');
    }

    function onPhotoInput(i, el) {
      photoList[i] = el.value;
      if (i === 0) updateCoverPreview(el.value);
    }

    function onPhotoBlur(i, el) {
      const converted = convertDriveUrl(el.value.trim());
      photoList[i] = converted;
      el.value = converted;
      const aviso = document.getElementById('po-' + i);
      if (aviso) aviso.hidden = !capaOculta(converted);
      if (i === 0) { updateCoverPreview(converted); return; }
      const mini = document.getElementById('pm-' + i);
      if (mini) { mini.src = converted; mini.style.display = converted ? 'block' : 'none'; }
    }

    function updateCoverPreview(url) {
      const cover = document.getElementById('pcover');
      if (!cover) return;
      const src = convertDriveUrl((url || '').trim());
      if (src) { cover.src = src; cover.style.display = 'block'; }
      else { cover.removeAttribute('src'); cover.style.display = 'none'; }
    }

    function collectPhotos() {
      return photoList.map(u => comHttps(convertDriveUrl(u.trim()))).filter(Boolean);
    }

    function convertDriveUrl(url) {
      if (!url) return '';
      const fileM = url.match(/drive\\.google\\.com\\/file\\/d\\/([\\w-]+)/);
      if (fileM) return 'https://lh3.googleusercontent.com/d/' + fileM[1];
      const openM = url.match(/drive\\.google\\.com\\/open\\?id=([\\w-]+)/);
      if (openM) return 'https://lh3.googleusercontent.com/d/' + openM[1];
      const ucM = url.match(/drive\\.google\\.com\\/uc\\?.*id=([\\w-]+)/);
      if (ucM) return 'https://lh3.googleusercontent.com/d/' + ucM[1];
      return url;
    }

    // A pasta pelo ID: o mesmo link com "?usp=sharing" continua a mesma pasta.
    function pastaDoLink(u) {
      const m = String(u).match(/(?:folders\\/|[?&]id=)([\\w-]{10,})/);
      return m ? m[1] : String(u).trim();
    }

    // Uma ação deste painel (em lote, faixa, pedido) também carimba o projeto:
    // adianta só quem tinha a versão de antes (ver carimba, rota-projetos.js).
    function acompanhaRevs(revs) {
      for (const [id, par] of Object.entries(revs || {})) {
        const ev = events.find(x => x.id === id);
        if (ev && String(ev.updatedAt || '') === par[0]) ev.updatedAt = par[1];
        if (editingId === id && revAberta === par[0]) revAberta = par[1];
      }
    }

    // O servidor apaga o link que não começa com http(s), e o painel dizia
    // "Projeto atualizado!". Endereço colado sem o começo ganha https://; o que
    // nem parece endereço volta como está, para o envio recusar.
    function comHttps(v) {
      const u = String(v || '').trim();
      return !u || /^https?:/i.test(u) || !/^[a-z0-9-]+(\\.[a-z0-9-]+)+([/?#:]|$)/i.test(u) ? u : 'https://' + u;
    }

    // ---- Submit form ----
    // Um envio por vez: o Ctrl+Enter não olha o botão desabilitado.
    let enviando = false;
    async function submitForm() {
      if (enviando) return;
      const slug = document.getElementById('f-slug').value.trim().toLowerCase();
      const title = document.getElementById('f-title').value.trim();
      const drive = document.getElementById('f-drive').value.trim();

      if (!slug || !/^[a-z0-9][a-z0-9\\-]*$/.test(slug)) {
        mostraCampo('f-slug');
        return toast('URL inválida. Use só letras minúsculas, números e hífens.', 'err');
      }
      if (!title) { mostraCampo('f-title'); return toast('O título é obrigatório.', 'err'); }
      if (!drive) { mostraCampo('f-drive'); return toast('O link do Google Drive é obrigatório.', 'err'); }

      if (!editingId) {
        const conflict = events.find(e => e.slug === slug);
        if (conflict) { mostraCampo('f-slug'); return toast('Já existe um projeto com essa URL.', 'err'); }
      }

      // Lançamento marcado: do relógio deste aparelho para ISO (UTC). Data que
      // já passou é engano (o servidor também recusa); para lançar já, há o
      // "Lançar agora…" do menu, que pede confirmação.
      const lancarLocal = document.getElementById('f-lancar-em').value;
      const lancarEmISO = lancarLocal && !isNaN(new Date(lancarLocal).getTime()) ? new Date(lancarLocal).toISOString() : '';
      const evEditado = /** @type {any} */ (editingId ? events.find(ev => ev.id === editingId) : null);
      const lancarOriginal = evEditado && evEditado.lancarEm ? String(evEditado.lancarEm) : '';
      if (lancarEmISO && Date.parse(lancarEmISO) <= Date.now() && lancarEmISO !== lancarOriginal) {
        mostraCampo('f-lancar-em');
        return toast('A data de lançamento já passou. Para lançar agora, use o menu ⋯ → Lançar agora…', 'err');
      }

      const senhaPrevia = document.getElementById('f-previa-senha').value.trim();
      if (senhaPrevia && senhaPrevia.length < 6) {
        mostraCampo('f-previa-senha');
        return toast('A senha da prévia precisa ter pelo menos 6 caracteres.', 'err');
      }
      const senhaControle = document.getElementById('f-ctl-senha').value.trim();
      if (senhaControle && senhaControle.length < 6) {
        mostraCampo('f-ctl-senha');
        return toast('A senha de entrada precisa ter pelo menos 6 caracteres.', 'err');
      }
      const senhaEditora = document.getElementById('f-editora-senha').value.trim();
      if (senhaEditora && senhaEditora.length < 8) {
        mostraCampo('f-editora-senha');
        return toast('A senha da editora precisa ter pelo menos 8 caracteres.', 'err');
      }

      const links = {};
      for (const [id, nome] of [['f-drive-ig', 'O link do Drive para o Instagram'], ['f-drive-videos', 'O link do Drive dos vídeos'], ['f-purl', 'O link extra do projeto']]) {
        links[id] = comHttps(document.getElementById(id).value);
        if (links[id] && !safeUrl(links[id])) { mostraCampo(id); return toast(nome + ' não é um endereço válido. Cole o link inteiro, começando com https://', 'err'); }
      }
      const photos = collectPhotos();
      const fotoRuim = photoList.findIndex(u => u.trim() && !safeUrl(comHttps(convertDriveUrl(u.trim()))));
      if (fotoRuim >= 0) {
        mostraCampo('f-photo-alts');
        const campo = document.querySelector('[data-photo-input][data-i="' + fotoRuim + '"]');
        if (campo) campo.focus();
        return toast('O link da foto ' + (fotoRuim + 1) + ' não é um endereço válido. Cole o link inteiro, começando com https://', 'err');
      }
      const body = {
        slug,
        title,
        longDescription: document.getElementById('f-long').value.trim(),
        photos,
        photoAlts: document.getElementById('f-photo-alts').value.split('\\n').slice(0, 6).map(t => t.trim().slice(0, 140)),
        thumbnailUrl: photos[0] || '',
        driveUrl: drive,
        driveUrlInstagram: links['f-drive-ig'],
        galeriaCreditos: document.getElementById('f-creditos').value,
        galeriaAjusteHorario: document.getElementById('f-ajuste').value,
        galeriaOrdem: document.getElementById('f-ordem').value,
        tagsTopo: document.getElementById('f-tags-topo').value,
        galeriaAbertura: document.getElementById('f-abertura').value,
        galeriaEstilo: document.getElementById('f-estilo').value,
        galeriaRecado: document.getElementById('f-recado').value,
        pixChave: document.getElementById('f-pix-chave').value,
        pixNome: document.getElementById('f-pix-nome').value,
        pixCidade: document.getElementById('f-pix-cidade').value,
        nomesAmigaveis: document.getElementById('f-nomes-amigaveis').checked,
        galeriaCapitulos: document.getElementById('f-galeria-capitulos').checked,
        buscaRosto: document.getElementById('f-busca-rosto').checked,
        buscaLeituras: [
          document.getElementById('f-busca-leitura-texto').checked && 'texto',
          document.getElementById('f-busca-leitura-coisas').checked && 'coisas',
        ].filter(Boolean),
        buscaTexto: document.getElementById('f-busca-leitura-texto').checked || document.getElementById('f-busca-leitura-coisas').checked,
        destaqueMaximo: document.getElementById('f-destaque-maximo').checked,
        galeriaAtualizacaoAuto: document.getElementById('f-galeria-auto').checked,
        galeriaPeriodo: Number(document.getElementById('f-galeria-periodo').value) || 600,
        driveUrlVideos: links['f-drive-videos'],
        youtubeId: document.getElementById('f-youtube').value.trim(),
        youtubeMais: document.getElementById('f-youtube-mais').value.split('\\n').map(s => s.trim()).filter(Boolean),
        date: document.getElementById('f-date').value,
        eventCredits: document.getElementById('f-credits').value.trim(),
        projectUrl: links['f-purl'],
        promisedDate: document.getElementById('f-promised').value,
        visible: document.getElementById('f-visible').checked,
        comingSoon: document.getElementById('f-comingsoon').checked,
        lancarEm: lancarEmISO,
        previaSenhaNova: document.getElementById('f-previa-senha').value,
        previaRemover: document.getElementById('f-previa-remover').checked,
        editoraSenhaNova: document.getElementById('f-editora-senha').value,
        editoraRemover: document.getElementById('f-editora-remover').checked,
        lancarContagem: document.getElementById('f-lancar-contagem').checked,
        // Controle de acesso (#136) e validade (#441). A lista de e-mails só vai
        // quando foi lida (ou o projeto é novo): senão salvar apagaria a lista.
        controleSenhaNova: senhaControle,
        controleSenhaRemover: document.getElementById('f-ctl-senha-remover').checked,
        controleEmail: document.getElementById('f-ctl-email').checked,
        controleAprovacao: document.getElementById('f-ctl-aprov').checked,
        controleDias: Number(document.getElementById('f-ctl-dias').value) || 30,
        controleEmails: ctlListaPronta ? document.getElementById('f-ctl-emails').value : undefined,
        disponivelAte: spParaIso(document.getElementById('f-disp-ate').value),
        status: document.getElementById('f-status').value,
        accessType: document.getElementById('f-access').value,
        // Só aprovados (v6.3.0). Nos outros tipos o servidor guarda, mas não usa.
        albumPai: document.getElementById('f-access').value === 'aprovacao' ? document.getElementById('f-album-pai').value : '',
        aparelhosPorPessoa: Number(document.getElementById('f-aparelhos').value) || 2,
        cartaoNoAlbum: document.getElementById('f-cartao-album').checked,
        category: document.getElementById('f-category').value,
        internalNotes: document.getElementById('f-notes').value,
        photosAlert: (() => {
          const nowActive = document.getElementById('f-alert-active').checked;
          const wasActive = document.getElementById('f-alert-active').dataset.wasActive === '1';
          const existingAddedAt = editingId ? events.find(ev => ev.id === editingId)?.photosAlert?.addedAt : null;
          return {
            active: nowActive,
            addedAt: nowActive ? (wasActive && existingAddedAt ? existingAddedAt : new Date().toISOString()) : null,
            expiresAfterHours: parseInt(document.getElementById('f-alert-expires').value) || 0,
            kind: document.getElementById('f-alert-kind').value === 'videos' ? 'videos' : 'fotos',
          };
        })(),
      };

      // Campos do álbum só seguem quando o formulário os mostrou. Escondido
      // não é apagado: omitido, o servidor mantém o valor salvo.
      if (!formAlbum) for (const k of ALBUM_CAMPOS) delete (/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (body)))[k];

      // A cópia leva as fotos ocultas enquanto a pasta for a da origem: sem
      // isso, a foto escondida voltava ao público no endereço novo.
      if (!editingId && copiaDe && pastaDoLink(drive) === pastaDoLink(copiaDe.drive)) body.fotosOcultas = copiaDe.fotosOcultas;

      if (editingId) body.updatedAt = revAberta;

      const btn = document.getElementById('submit-btn');
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner" aria-hidden="true"></span>Salvando…';

      let saved = null;
      // Lidos ANTES do envio: o formulário pode já ser de outro projeto na volta.
      const id = editingId, abertura = aberturas;
      enviando = true;
      try {
        if (id) {
          saved = await api('PUT', '/api/events/' + id, body);
          events = events.map(e => e.id === id ? saved : e);
          toast('Projeto atualizado! O site mostra em até 1 min.', 'ok');
        } else {
          saved = await api('POST', '/api/events', body);
          events.push(saved);
          toast('Projeto adicionado! O site mostra em até 1 min.', 'ok');
        }
        renderEventList();
        // Só fecha o formulário que foi enviado: quem abriu outro durante o envio não o perde.
        if (abertura === aberturas) closeForm(true);
        // O que o servidor recusa vira vazio. Salvar em silêncio deixaria o dono
        // achando que o vídeo, a chave ou o lançamento estão valendo.
        const recusas = [];
        if (body.youtubeId && !saved.youtubeId) recusas.push('o link do YouTube não foi reconhecido, o vídeo não vai aparecer');
        else if (Array.isArray(body.youtubeMais) && (saved.youtubeMais || []).length < Math.min(body.youtubeMais.length, 5)) recusas.push('algum link em "Mais vídeos" não foi reconhecido (ou repetiu)');
        if (String(body.pixChave || '').trim() && !saved.pixChave) recusas.push('a chave Pix não foi aceita (CPF não vale), o apoio não vai aparecer');
        // Data que já passou o servidor zera de propósito (projeto já lançado).
        if (body.lancarEm && Date.parse(body.lancarEm) > Date.now() && !saved.lancarEm) recusas.push('a data de lançamento está longe demais, o projeto não vai lançar sozinho');
        if (recusas.length) toast('Salvo, mas ' + recusas.join('; ') + '. Confira no formulário.', 'err');
      } catch(err) {
        toast(err.message || 'Erro ao salvar.', 'err');
      } finally {
        enviando = false;
        btn.disabled = false;
        btn.textContent = 'Salvar';
      }
    }
`;
