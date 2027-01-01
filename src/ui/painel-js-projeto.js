// O script do painel, no navegador: o que se faz com um projeto: confirmar, QR code, capas do Drive, pastas, duplicar,
// apagar, ocultar e lançar. É texto
// dentro de crase: uma crase solta aqui fecha a string. Quem junta os pedaços é dashboard.js.

export const PROJETO_JS = `
    // ---- Themed confirm dialog ----
    // opts.typeToConfirm: when set, the OK button starts disabled and only
    // enables once the visitor types this exact string (trimmed, case-insensitive)
    // into an inline input — used for delete/restore/mass-apply actions where a
    // plain Confirm/Cancel isn't enough friction.
    function confirmDialog(opts) {
      opts = opts || {};
      const title = opts.title || 'Confirmar';
      const message = opts.message || '';
      const confirmLabel = opts.confirmLabel || 'Confirmar';
      const danger = !!opts.danger;
      const cancelLabel = opts.cancelLabel || 'Cancelar';
      const typeToConfirm = opts.typeToConfirm || '';
      return new Promise(function(resolve) {
        const prev = document.activeElement;
        const overlay = document.createElement('div');
        overlay.className = 'overlay open';
        overlay.style.alignItems = 'center';
        overlay.innerHTML =
          '<div class="confirm-sheet" role="dialog" aria-modal="true" aria-labelledby="confirm-title">' +
            '<div class="confirm-body">' +
              '<h3 id="confirm-title">' + esc(title) + '</h3>' +
              (message ? '<p>' + esc(message) + '</p>' : '') +
              (typeToConfirm
                ? '<label class="confirm-type-label">Digite <strong>' + esc(typeToConfirm) + '</strong> para confirmar:' +
                  '<input type="text" class="confirm-type-input" autocomplete="off"></label>'
                : '') +
            '</div>' +
            '<div class="confirm-foot">' +
              '<button type="button" class="confirm-cancel">' + esc(cancelLabel) + '</button>' +
              '<button type="button" class="confirm-ok' + (danger ? ' danger' : '') + '"' + (typeToConfirm ? ' disabled' : '') + '>' + esc(confirmLabel) + '</button>' +
            '</div>' +
          '</div>';
        document.body.appendChild(overlay);
        // Tudo atrás do diálogo fica "inert" — a página e, se estiver aberta, a
        // folha do formulário (o "Descartar alterações?" abre por cima dela).
        // Ao fechar, cada um volta ao que era.
        const atras = [document.getElementById('app'), document.getElementById('overlay')];
        const eraInerte = atras.map(el => !!el && el.inert);
        atras.forEach(el => { if (el) el.inert = true; });
        const okBtn = overlay.querySelector('.confirm-ok');
        const cancelBtn = overlay.querySelector('.confirm-cancel');
        const typeInput = overlay.querySelector('.confirm-type-input');
        function done(val) {
          document.removeEventListener('keydown', onKey, true);
          atras.forEach((el, i) => { if (el) el.inert = eraInerte[i]; });
          overlay.remove();
          if (prev && typeof prev.focus === 'function') { try { prev.focus(); } catch (e) {} }
          resolve(val);
        }
        if (typeInput) {
          typeInput.addEventListener('input', () => {
            okBtn.disabled = typeInput.value.trim().toLowerCase() !== typeToConfirm.trim().toLowerCase();
          });
        }
        function onKey(e) {
          if (e.key === 'Escape') { e.preventDefault(); done(false); }
          else if (e.key === 'Tab') {
            const f = typeInput ? [typeInput, cancelBtn, okBtn] : [cancelBtn, okBtn];
            const idx = f.indexOf(document.activeElement);
            e.preventDefault();
            const next = e.shiftKey ? (idx <= 0 ? f.length - 1 : idx - 1) : (idx === f.length - 1 ? 0 : idx + 1);
            f[next].focus();
          // Com o foco em "Cancelar", Enter cancela: antes confirmava, e apagava.
          } else if (e.key === 'Enter' && document.activeElement === cancelBtn) { e.preventDefault(); done(false); }
          else if (e.key === 'Enter' && !okBtn.disabled) { e.preventDefault(); done(true); }
        }
        okBtn.addEventListener('click', () => done(true));
        cancelBtn.addEventListener('click', () => done(false));
        overlay.addEventListener('click', (e) => { if (e.target === overlay) done(false); });
        document.addEventListener('keydown', onKey, true);
        // O que apaga ou descarta começa no lado seguro.
        setTimeout(() => (typeInput || (danger ? cancelBtn : okBtn)).focus(), 30);
      });
    }

    // ---- QR code do projeto (#251) ----
    // A matriz vem do servidor (GET /api/qr, src/qr.js); aqui só se desenha e
    // se baixa — PNG em alta resolução (canvas) e SVG (vetorial), os dois com o
    // título embaixo. O leitor tem de receber a margem de 4 módulos: ela está
    // dentro da imagem (wm = n + 8).
    function quebraTituloQr(texto, maxChars) {
      const linhas = [];
      let atual = '';
      String(texto).split(' ').forEach(function(p) {
        if (atual && (atual + ' ' + p).length > maxChars) { linhas.push(atual); atual = p; }
        else atual = atual ? atual + ' ' + p : p;
      });
      if (atual) linhas.push(atual);
      return linhas;
    }
    function geometriaQr(qr, titulo) {
      const wm = qr.n + 8;
      const fs = wm / 20;
      const linhas = quebraTituloQr(titulo, Math.floor(wm * 0.92 / (fs * 0.55)));
      return { wm: wm, fs: fs, linhas: linhas, hm: wm + fs * 0.4 + fs * 1.3 * linhas.length + fs * 0.4 };
    }
    function baselineQr(g, i) { return g.wm + g.fs * 0.4 + g.fs * (0.95 + 1.3 * i); }
    function desenhaQr(canvas, qr, titulo, alvoPx) {
      const g = geometriaQr(qr, titulo);
      const s = Math.max(2, Math.floor(alvoPx / g.wm));
      canvas.width = g.wm * s;
      canvas.height = Math.ceil(g.hm * s);
      const c = canvas.getContext('2d');
      c.fillStyle = '#fff';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = '#000';
      qr.linhas.forEach(function(linha, y) {
        for (let x = 0; x < linha.length; x++) if (linha.charAt(x) === '1') c.fillRect((x + 4) * s, (y + 4) * s, s, s);
      });
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      g.linhas.forEach(function(t, i) {
        let px = g.fs * s;
        c.font = '600 ' + px + 'px Arial, Helvetica, sans-serif';
        const larg = c.measureText(t).width;
        if (larg > canvas.width * 0.94) { px = px * canvas.width * 0.94 / larg; c.font = '600 ' + px + 'px Arial, Helvetica, sans-serif'; }
        c.fillText(t, canvas.width / 2, baselineQr(g, i) * s);
      });
    }
    function svgDoQr(qr, titulo) {
      const g = geometriaQr(qr, titulo);
      let d = '';
      qr.linhas.forEach(function(linha, y) {
        let x = 0;
        while (x < linha.length) {
          if (linha.charAt(x) === '1') {
            let f = x;
            while (f < linha.length && linha.charAt(f) === '1') f++;
            d += 'M' + (x + 4) + ' ' + (y + 4) + 'h' + (f - x) + 'v1h-' + (f - x) + 'z';
            x = f;
          } else x++;
        }
      });
      const hm = Math.ceil(g.hm * 100) / 100;
      const textos = g.linhas.map(function(t, i) {
        return '<text x="' + (g.wm / 2) + '" y="' + baselineQr(g, i).toFixed(2) + '" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="600" font-size="' + g.fs.toFixed(3) + '" fill="#000">' + esc(t) + '</text>';
      }).join('');
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + g.wm + ' ' + hm + '" width="' + (g.wm * 20) + '" height="' + Math.ceil(hm * 20) + '">'
        + '<title>' + esc(titulo) + '</title><rect width="100%" height="100%" fill="#fff"/>'
        + '<path d="' + d + '" fill="#000" shape-rendering="crispEdges"/>' + textos + '</svg>';
    }
    function baixaArquivoQr(blob, nome) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = nome;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function() { URL.revokeObjectURL(a.href); }, 4000);
    }
    async function abreQr(id, abridor) {
      const ev = events.find(function(x) { return x.id === id; });
      if (!ev) return;
      const prev = abridor || document.activeElement;
      const overlay = document.createElement('div');
      overlay.className = 'overlay open';
      overlay.style.alignItems = 'center';
      overlay.innerHTML =
        '<div class="confirm-sheet qr-sheet" role="dialog" aria-modal="true" aria-labelledby="qr-titulo">' +
          '<div class="confirm-body">' +
            '<h3 id="qr-titulo">QR code — ' + esc(ev.title || ev.slug) + '</h3>' +
            '<p id="qr-aviso" role="status" aria-live="polite"><span class="spinner spinner-claro" aria-hidden="true"></span>Gerando o QR code…</p>' +
            '<label class="qr-seletor" id="qr-seletor" hidden>Qual link<select id="qr-alvo"></select></label>' +
            '<canvas class="qr-tela" id="qr-tela" hidden role="img" aria-label="QR code"></canvas>' +
            '<div class="qr-url" id="qr-url"></div>' +
          '</div>' +
          '<div class="confirm-foot">' +
            '<button type="button" class="confirm-cancel" id="qr-fechar">Fechar</button>' +
            '<button type="button" class="confirm-cancel" id="qr-svg" disabled>Baixar SVG</button>' +
            '<button type="button" class="confirm-ok" id="qr-png" disabled>Baixar PNG</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(overlay);
      const atras = [document.getElementById('app'), document.getElementById('overlay')];
      const eraInerte = atras.map(function(el) { return !!el && el.inert; });
      atras.forEach(function(el) { if (el) el.inert = true; });
      const q = function(sel) { return overlay.querySelector(sel); };
      let atual = null;
      let capAtual = '';
      function fecha() {
        document.removeEventListener('keydown', onKey, true);
        atras.forEach(function(el, i) { if (el) el.inert = eraInerte[i]; });
        overlay.remove();
        if (prev && typeof prev.focus === 'function') { try { prev.focus(); } catch (e) {} }
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); fecha(); }
        else if (e.key === 'Tab') {
          const f = Array.prototype.filter.call(overlay.querySelectorAll('select, button'), function(el) { return !el.disabled && !el.hidden && !(el.closest('[hidden]')); });
          if (!f.length) return;
          const idx = f.indexOf(document.activeElement);
          e.preventDefault();
          f[e.shiftKey ? (idx <= 0 ? f.length - 1 : idx - 1) : (idx === f.length - 1 ? 0 : idx + 1)].focus();
        }
      }
      document.addEventListener('keydown', onKey, true);
      overlay.addEventListener('click', function(e) { if (e.target === overlay) fecha(); });
      q('#qr-fechar').addEventListener('click', fecha);
      q('#qr-png').addEventListener('click', function() {
        if (!atual) return;
        const tela = document.createElement('canvas');
        desenhaQr(tela, atual, atual.titulo, 1800);
        tela.toBlob(function(blob) { if (blob) baixaArquivoQr(blob, 'qr-' + ev.slug + (capAtual ? '-' + capAtual : '') + '.png'); }, 'image/png');
      });
      q('#qr-svg').addEventListener('click', function() {
        if (!atual) return;
        baixaArquivoQr(new Blob([svgDoQr(atual, atual.titulo)], { type: 'image/svg+xml' }), 'qr-' + ev.slug + (capAtual ? '-' + capAtual : '') + '.svg');
      });
      // Trocar de capítulo depressa: só a resposta do último pedido vale.
      let ultimo = 0;
      async function carrega(cap) {
        const meu = ++ultimo;
        q('#qr-png').disabled = true;
        q('#qr-svg').disabled = true;
        try {
          const r = await api('GET', '/api/qr?slug=' + encodeURIComponent(ev.slug) + (cap ? '&cap=' + encodeURIComponent(cap) : ''));
          if (meu !== ultimo) return null;
          atual = r;
          capAtual = cap;
          const tela = q('#qr-tela');
          tela.hidden = false;
          desenhaQr(tela, r, r.titulo, 320);
          tela.style.width = Math.min(tela.width, 320) + 'px';
          tela.setAttribute('aria-label', 'QR code de ' + r.titulo);
          q('#qr-url').textContent = r.url;
          q('#qr-aviso').textContent = r.destino === 'projeto' ? 'Este projeto ainda não tem pasta do Drive: o QR leva à página do projeto.'
            : r.destino === 'indice' ? 'O QR leva ao índice de eventos do projeto.' : r.destino === 'capitulo' ? 'O QR leva direto a este evento.' : 'O QR leva à galeria do projeto.';
          q('#qr-png').disabled = false;
          q('#qr-svg').disabled = false;
          return r;
        } catch (err) {
          if (meu !== ultimo) return null;
          q('#qr-aviso').textContent = 'Não foi possível gerar o QR code: ' + err.message;
          return null;
        }
      }
      const r0 = await carrega('');
      if (r0 && r0.capitulos && r0.capitulos.length) {
        const sel = q('#qr-alvo');
        const base = document.createElement('option');
        base.value = '';
        base.textContent = 'Índice de todos os eventos';
        sel.appendChild(base);
        r0.capitulos.forEach(function(c) {
          const o = document.createElement('option');
          o.value = c.slug;
          o.textContent = c.nome;
          sel.appendChild(o);
        });
        q('#qr-seletor').hidden = false;
        sel.addEventListener('change', function() { carrega(sel.value); });
      }
      setTimeout(function() { (q('#qr-png').disabled ? q('#qr-fechar') : q('#qr-png')).focus(); }, 30);
    }

    // ---- Botões de projeto fora do menu "⋯" (Entre Nós e os links do álbum) ----
    // Pastas e QR abrem as janelas do projeto; os outros abrem a tela de edição
    // já na aba certa (as fotos apagadas e quem saiu da busca moram lá, ligadas
    // ao projeto aberto).
    document.addEventListener('click', function(ev) {
      const b = ev.target.closest('[data-atalho]');
      if (!b) return;
      const id = b.dataset.id;
      const acao = b.dataset.atalho;
      if (acao === 'pastas') abrePastas(id, b);
      else if (acao === 'qr') abreQr(id, b);
      else if (acao === 'editar') { openForm(id); irParaBloco('bf-album', true); }
      else if (acao === 'apagadas') { openForm(id); irParaBloco('bf-galeria', true); carregaApagadas(document.getElementById('f-apagadas-btn')); }
      else if (acao === 'saidas') { openForm(id); irParaBloco('bf-pagos', true); carregaSaidas(document.getElementById('f-saidas-btn')); }
    });

    // A janela de leitura do Drive: o resto do painel fica inerte, Esc e o
    // toque fora fecham, Tab não sai dela e o foco volta para quem abriu.
    // Usada por "Pastas e links" e por "Escolher do Drive".
    function abreFolha(classe, titulo, lendo, abridor) {
      const prev = abridor || document.activeElement;
      const overlay = document.createElement('div');
      overlay.className = 'overlay open';
      overlay.style.alignItems = 'center';
      overlay.innerHTML =
        '<div class="confirm-sheet pa-sheet" role="dialog" aria-modal="true" aria-labelledby="pa-titulo">' +
          '<div class="confirm-body">' +
            '<h3 id="pa-titulo"></h3>' +
            '<p id="pa-aviso" role="status" aria-live="polite"><span class="spinner spinner-claro" aria-hidden="true"></span><span></span></p>' +
            '<div id="pa-corpo"></div>' +
          '</div>' +
          '<div class="confirm-foot">' +
            '<button type="button" class="confirm-cancel" id="pa-fechar">Fechar</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(overlay);
      const q = function(sel) { return overlay.querySelector(sel); };
      if (classe) q('.confirm-sheet').classList.add(classe);
      q('#pa-titulo').textContent = titulo;
      q('#pa-aviso').lastChild.textContent = lendo;
      const atras = [document.getElementById('app'), document.getElementById('overlay')];
      const eraInerte = atras.map(function(el) { return !!el && el.inert; });
      atras.forEach(function(el) { if (el) el.inert = true; });
      function fecha() {
        document.removeEventListener('keydown', onKey, true);
        atras.forEach(function(el, i) { if (el) el.inert = eraInerte[i]; });
        overlay.remove();
        if (prev && typeof prev.focus === 'function') { try { prev.focus(); } catch (e) {} }
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); fecha(); }
        else if (e.key === 'Tab') {
          // O que está dentro de um "ver mais" fechado não recebe foco: só o título dele.
          const f = Array.prototype.filter.call(overlay.querySelectorAll('a, button, select, input, textarea, summary'), function(el) {
            const dobra = el.closest('details:not([open])');
            return !el.disabled && !el.closest('[hidden]') && (!dobra || el.parentElement === dobra);
          });
          if (!f.length) return;
          const idx = f.indexOf(document.activeElement);
          e.preventDefault();
          f[e.shiftKey ? (idx <= 0 ? f.length - 1 : idx - 1) : (idx === f.length - 1 ? 0 : idx + 1)].focus();
        }
      }
      document.addEventListener('keydown', onKey, true);
      overlay.addEventListener('click', function(e) { if (e.target === overlay) fecha(); });
      q('#pa-fechar').addEventListener('click', fecha);
      setTimeout(function() { const b = q('#pa-fechar'); if (b) b.focus(); }, 30);
      return { q: q, fecha: fecha, aberta: function() { return overlay.isConnected; } };
    }

    // ---- Escolher as capas do Drive (#217) ----
    // As miniaturas saem de /f/ (a cópia do site), e o que vai para o campo é o
    // MESMO endereço que convertDriveUrl() monta de um link colado: nada muda
    // no que é gravado. Tocar marca, tocar de novo desmarca; "Usar" acrescenta
    // no fim da lista, sem apagar as capas que já estão lá.
    async function escolheDoDrive(abridor) {
      const ev = events.find(function(x) { return x.id === editingId; });
      if (!ev || !ev.driveUrl) return toast('Salve o projeto com a pasta do Drive primeiro.', 'err');
      if (document.getElementById('f-drive').value.trim() !== ev.driveUrl) return toast('A pasta do Drive mudou. Salve o projeto antes de escolher as fotos.', 'err');
      const vagas = 6 - photoList.filter(function(u) { return (u || '').trim(); }).length;
      if (vagas <= 0) return toast('Limite de 6 fotos atingido.', 'err');
      const folha = abreFolha('ed-sheet', 'Escolher capas: ' + (ev.title || ev.slug), 'Lendo as fotos…', abridor);
      const q = folha.q;
      const aviso = function(t) { q('#pa-aviso').textContent = t; };
      const corpo = q('#pa-corpo');
      const usar = document.createElement('button');
      usar.type = 'button';
      usar.className = 'confirm-ok';
      usar.disabled = true;
      q('.confirm-foot').appendChild(usar);
      let marcadas = [];
      let pedido = 0;
      const endereco = function(id) { return 'https://lh3.googleusercontent.com/d/' + id; };
      function pinta() {
        usar.disabled = !marcadas.length;
        usar.textContent = marcadas.length ? 'Usar ' + marcadas.length + (marcadas.length === 1 ? ' foto' : ' fotos') : 'Usar';
        corpo.querySelectorAll('.ed-foto').forEach(function(b) {
          const i = marcadas.indexOf(b.dataset.id);
          b.setAttribute('aria-pressed', i >= 0 ? 'true' : 'false');
          b.dataset.n = i >= 0 ? String(i + 1) : '';
        });
      }
      const grade = document.createElement('div');
      grade.className = 'ed-grade';
      const mais = document.createElement('button');
      mais.type = 'button';
      mais.className = 'btn-sm ed-mais';
      mais.textContent = 'Mostrar mais';
      mais.hidden = true;
      let cap = '', proximo = 0;
      async function carrega() {
        const meu = ++pedido;
        mais.disabled = true;
        let r;
        try {
          r = await api('GET', '/api/pasta-fotos?slug=' + encodeURIComponent(ev.slug) + (cap ? '&cap=' + encodeURIComponent(cap) : '') + '&de=' + proximo);
        } catch (err) {
          if (meu === pedido && folha.aberta()) { mais.disabled = false; aviso('Não foi possível carregar: ' + err.message); }
          return null;
        }
        // Trocou de capítulo (ou fechou) enquanto esta resposta vinha: não é mais dela.
        if (meu !== pedido || !folha.aberta()) return null;
        mais.disabled = false;
        const jaTem = photoList.map(convertDriveUrl);
        r.fotos.forEach(function(f, i) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ed-foto';
          b.dataset.id = f.id;
          b.disabled = jaTem.indexOf(endereco(f.id)) >= 0;
          b.setAttribute('aria-label', 'Foto ' + (proximo + i + 1) + (f.nome ? ', ' + f.nome : '') + (b.disabled ? ', já é capa' : ''));
          const img = document.createElement('img');
          img.loading = 'lazy';
          img.decoding = 'async';
          img.alt = '';
          img.src = '/f/' + encodeURIComponent(f.id) + '/400' + (f.k ? '?k=' + encodeURIComponent(f.k) : '');
          b.appendChild(img);
          grade.appendChild(b);
        });
        proximo = r.proximo;
        mais.hidden = proximo === null;
        pinta();
        if (r.total) aviso(r.total + (r.total === 1 ? ' foto' : ' fotos') + '. Toque para marcar, na ordem em que devem aparecer. Cabem mais ' + vagas + '.');
        else aviso(r.caps.length && !cap ? 'Escolha um capítulo.' : 'Não há fotos aqui.');
        return r;
      }
      grade.addEventListener('click', function(e) {
        const b = e.target.closest('.ed-foto');
        if (!b || b.disabled) return;
        const i = marcadas.indexOf(b.dataset.id);
        if (i >= 0) marcadas.splice(i, 1);
        else if (marcadas.length >= vagas) { aviso('Só cabem mais ' + vagas + '. Desmarque uma para trocar.'); return; }
        else marcadas.push(b.dataset.id);
        pinta();
      });
      mais.addEventListener('click', carrega);
      usar.addEventListener('click', function() {
        photoList = photoList.filter(function(u) { return (u || '').trim(); }).concat(marcadas.map(endereco));
        folha.fecha();
        renderPhotoList();
        toast(marcadas.length + (marcadas.length === 1 ? ' foto adicionada.' : ' fotos adicionadas.') + ' Falta salvar o projeto.', 'ok');
      });
      pinta();
      corpo.appendChild(grade);
      corpo.appendChild(mais);
      const primeira = await carrega();
      if (primeira && primeira.caps.length) {
        const sel = document.createElement('select');
        sel.setAttribute('aria-label', 'Capítulo');
        [{ nome: 'Escolha o capítulo…', slug: '' }].concat(primeira.caps).forEach(function(c) {
          const o = document.createElement('option');
          o.value = c.slug;
          o.textContent = c.nome;
          sel.appendChild(o);
        });
        sel.addEventListener('change', function() {
          cap = sel.value; proximo = 0; grade.textContent = ''; mais.hidden = true;
          if (cap) { aviso('Lendo as fotos…'); carrega(); } else { pedido++; aviso('Escolha um capítulo.'); }
        });
        corpo.insertBefore(sel, grade);
      }
    }

    // ---- Pastas e links do projeto (v6.4.0) ----
    // A árvore vem de /api/pastas (lida no Drive na hora). Tudo é montado com
    // createElement/textContent: o nome das pastas vem do Drive.
    async function abrePastas(id, abridor) {
      const ev = events.find(function(x) { return x.id === id; });
      if (!ev) return;
      const folha = abreFolha('', 'Pastas e links: ' + (ev.title || ev.slug), 'Lendo as pastas no Drive…', abridor);
      const q = folha.q;
      function el(tag, cls, texto) {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (texto) n.textContent = texto;
        return n;
      }
      function link(texto, url) {
        const u = String(url || '');
        if (u.indexOf('https://') !== 0 && u.charAt(0) !== '/') return el('span', '', texto);
        const a = el('a', '', texto);
        a.href = u;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        return a;
      }
      let r;
      try {
        r = await api('GET', '/api/pastas?slug=' + encodeURIComponent(ev.slug));
      } catch (err) {
        q('#pa-aviso').textContent = 'Não foi possível carregar: ' + err.message;
        return;
      }
      const corpo = q('#pa-corpo');
      q('#pa-aviso').textContent = '';
      if (r.aprovacao) corpo.appendChild(el('p', 'pa-alerta', 'Os links do Drive não vão para a turma nem para grupo nenhum: quem tem o link vê as fotos sem passar pela aprovação.'));
      if (r.site && r.site.length) {
        corpo.appendChild(el('p', 'pa-sec', 'No site'));
        const ul = el('ul', 'pa-lista');
        r.site.forEach(function(s) { const li = el('li'); li.appendChild(link(s.rotulo, s.url)); ul.appendChild(li); });
        corpo.appendChild(ul);
      }
      corpo.appendChild(el('p', 'pa-sec', 'No Drive'));
      if (!r.raiz) {
        corpo.appendChild(el('p', 'pa-nota', 'Este projeto ainda não tem pasta do Drive.'));
      } else {
        const ul = el('ul', 'pa-lista');
        const topo = el('li');
        topo.appendChild(link('Pasta do projeto', r.raiz));
        ul.appendChild(topo);
        (r.itens || []).forEach(function(p) {
          const li = el('li');
          li.appendChild(link(p.nome, p.url));
          if (p.filhas && p.filhas.length) {
            const sub = el('ul', 'pa-filhas');
            p.filhas.forEach(function(f) { const x = el('li'); x.appendChild(link(f.nome, f.url)); sub.appendChild(x); });
            li.appendChild(sub);
          } else if (p.falhou) {
            li.appendChild(el('p', 'pa-nota', 'O Drive não abriu esta pasta agora.'));
          }
          ul.appendChild(li);
        });
        (r.outras || []).forEach(function(o) { const li = el('li'); li.appendChild(link(o.rotulo, o.url)); ul.appendChild(li); });
        corpo.appendChild(ul);
        if (r.soltas) corpo.appendChild(el('p', 'pa-alerta', (r.soltasMais ? 'Pelo menos ' : '') + (r.soltas === 1 ? '1 foto ou vídeo está solto' : r.soltas + ' fotos ou vídeos estão soltos') + ' na pasta do projeto, fora das subpastas, e não aparece' + (r.soltas === 1 ? '' : 'm') + ' no site. Mova para a subpasta do evento.'));
        if (r.erro) corpo.appendChild(el('p', 'pa-nota', 'O Drive não respondeu agora, então só a pasta do projeto aparece. ' + r.erro));
        else if (r.truncada) corpo.appendChild(el('p', 'pa-nota', 'A lista foi cortada aqui: o resto está dentro da pasta do projeto.'));
      }
    }

    // ---- Row action helpers ----
    function setRowBusy(id, busy) {
      const row = document.getElementById('evt-' + id);
      if (!row) return;
      row.querySelectorAll('.evt-actions button').forEach(b => { b.disabled = busy; });
    }

    // ---- Duplicate ----
    // Abre o "novo projeto" preenchido. A cópia nasce oculta, sem senha e sem o
    // que custa ou publica sozinho: nada disso se herda calado. A URL fica vazia.
    function duplicateEvent(id) {
      const e = events.find(ev => ev.id === id);
      if (!e) return;
      openForm(null, {
        ...e, title: e.title + ' (cópia)', slug: '', visible: false, pinned: false, promisedDate: '',
        previaSenha: '', editoraSenha: '', controleSenha: '',
        buscaRosto: false, buscaTexto: false, buscaLeituras: [], destaqueMaximo: false, lancarEm: '', lancarContagem: false,
      });
      toast('A cópia nasce oculta e sem senha, com busca pelo rosto, leituras, lançamento marcado e destaque máximo desligados. As fotos ocultas continuam ocultas se a pasta for a mesma.' + (e.controleEmail ? ' A lista de e-mails autorizados não vai junto: preencha antes de publicar.' : ''), 'ok');
    }

    // ---- Delete ----
    async function deleteEvent(id) {
      const e = events.find(ev => ev.id === id);
      if (!e) return;
      const ok = await confirmDialog({
        title: 'Excluir projeto',
        message: \`Excluir "\${e.title}"? Essa ação não pode ser desfeita.\`,
        confirmLabel: 'Excluir',
        danger: true,
        typeToConfirm: e.title,
      });
      if (!ok) return;
      setRowBusy(id, true);
      try {
        await api('DELETE', '/api/events/' + id);
        events = events.filter(ev => ev.id !== id);
        renderEventList();
        toast('Projeto excluído.', 'ok');
      } catch(err) {
        setRowBusy(id, false);
        toast(err.message || 'Erro ao excluir.', 'err');
      }
    }

    // ---- Toggle visible ----
    // ---- Lançar agora (v3.5) ----
    // Um clique (com confirmação digitada) faz o que a Fase 7 fazia em três
    // caixinhas: tira do "Em breve", mostra e destaca. Só os campos que mudam,
    // como o "Destacar". Não mexe na busca pelo rosto nem no destaque máximo.
    async function lancarAgora(id) {
      const e = events.find(ev => ev.id === id);
      if (!e) return;
      const ok = await confirmDialog({
        title: 'Lançar "' + (e.title || e.slug) + '" agora?',
        message: 'O projeto sai do "Em breve", fica visível e destacado para todo mundo, na hora. Se tiver "Destaque máximo no site", a faixa aparece em todos os sites. Não dá para desfazer sem que alguém já tenha visto.',
        confirmLabel: 'Lançar agora',
        danger: true,
        typeToConfirm: 'LANÇAR',
      });
      if (!ok) return;
      setRowBusy(id, true);
      try {
        const result = await api('PUT', '/api/events/' + id, { comingSoon: false, visible: true, pinned: true, lancarEm: '', lancarContagem: false });
        events = events.map(ev => ev.id === id ? result : ev);
        renderEventList();
        toast('Lançado! O site mostra em até 1 min.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao lançar.', 'err');
      } finally {
        setRowBusy(id, false);
      }
    }

    // Valor do <input type="datetime-local"> (horário deste aparelho) a partir
    // do ISO gravado.
    function isoParaLocal(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      const p = n => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
    }

    async function toggleVisible(id) {
      const e = events.find(ev => ev.id === id);
      if (!e) return;
      setRowBusy(id, true);
      try {
        // Só o que muda, como o "Destacar". Mandar o evento inteiro, como esta
        // página o conhecia, desfazia o que outro aparelho tivesse editado
        // depois que ela abriu. A resposta é o evento salvo, inteiro.
        const result = await api('PUT', '/api/events/' + id, { visible: e.visible === false });
        events = events.map(ev => ev.id === id ? result : ev);
        renderEventList();
        toast(result.visible !== false ? 'Projeto visível.' : 'Projeto oculto.', 'ok');
      } catch(err) {
        toast(err.message || 'Erro.', 'err');
      } finally {
        setRowBusy(id, false);
      }
    }
`;
