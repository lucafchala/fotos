// O script do painel, no navegador: a aba Ajustes: senha, outros aparelhos, backup e os dados de uma pessoa (LGPD). É texto
// dentro de crase: uma crase solta aqui fecha a string. Quem junta os pedaços é dashboard.js.

import { PASSWORD_MIN_LENGTH } from '../security.js';

export const AJUSTES_JS = `
    // ---- Change password ----
    async function changePassword() {
      const p0 = document.getElementById('cur-pass').value;
      const p1 = document.getElementById('new-pass').value;
      const p2 = document.getElementById('new-pass2').value;
      if (!p0) return toast('Digite a senha atual.', 'err');
      if (!p1) return toast('Digite a nova senha.', 'err');
      if (p1 !== p2) return toast('As senhas não coincidem.', 'err');
      // Interpola PASSWORD_MIN_LENGTH (security.js) para não divergir do mínimo
      // real do servidor. Regras finas (classes, padrões) ficam só no servidor.
      if (p1.length < ${PASSWORD_MIN_LENGTH}) return toast('Senha muito curta (mínimo ${PASSWORD_MIN_LENGTH} caracteres).', 'err');
      const ok = await confirmDialog({
        title: 'Trocar senha',
        message: 'Você está prestes a trocar a senha de acesso ao painel.',
        confirmLabel: 'Trocar senha',
        danger: true,
        typeToConfirm: 'TROCAR',
      });
      if (!ok) return;
      try {
        await api('PUT', '/api/settings/password', { atual: p0, password: p1 });
        document.getElementById('cur-pass').value = '';
        document.getElementById('new-pass').value = '';
        document.getElementById('new-pass2').value = '';
        toast('Senha alterada com sucesso!', 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao alterar senha.', 'err');
      }
    }

    // ---- Sair dos outros aparelhos ----
    // Confirmação simples, sem digitar: nenhum dado se perde, só as outras
    // sessões caem (e entram de novo com a senha). O servidor diz quantas
    // encerrou; o aviso conta por extenso.
    function avisoSessoesEncerradas(n) {
      if (!n) return 'Nenhuma outra sessão estava aberta.';
      return n === 1 ? '1 sessão encerrada.' : n + ' sessões encerradas.';
    }
    async function revokeOtherSessions(btn) {
      const ok = await confirmDialog({
        title: 'Sair dos outros aparelhos',
        message: 'A sessão do painel será encerrada em todos os outros aparelhos. Esta continua aberta.',
        confirmLabel: 'Encerrar sessões',
      });
      if (!ok) return;
      // Desligado enquanto corre: cada pedido grava o marcador no KV (cota de
      // 1000 escritas por dia), e um duplo toque gastaria duas.
      btn.disabled = true;
      try {
        const res = await api('POST', '/api/sessions/revoke-others');
        toast(avisoSessoesEncerradas(Number(res.encerradas) || 0), 'ok');
      } catch(err) {
        toast(err.message || 'Erro ao encerrar as outras sessões.', 'err');
      } finally {
        btn.disabled = false;
      }
    }

    // ---- Backup ----
    // O lembrete "Último backup: …" de Ajustes → Dados. O servidor guarda só o
    // instante da última entrega (ISO); o texto sai aqui, por dia do CALENDÁRIO
    // de São Paulo (hojeEmSaoPaulo, acima): às 00:10 o backup das 23:50 já é de
    // ontem, embora tenha 20 minutos. Nunca baixado, ou há mais de 30 dias, vira
    // aviso (velho).
    function textoUltimoBackup(iso, agora) {
      const LIMITE_DIAS = 30;
      const quando = iso ? new Date(iso) : null;
      if (!quando || isNaN(quando.getTime())) return { texto: 'Nenhum backup baixado ainda.', velho: true };
      const dia = hojeEmSaoPaulo(quando);
      const dias = Math.round((Date.parse(hojeEmSaoPaulo(agora) + 'T12:00:00Z') - Date.parse(dia + 'T12:00:00Z')) / 86400000);
      // Relógio do navegador atrás do servidor: um backup "do futuro" é de hoje.
      if (dias <= 0) return { texto: 'Último backup: hoje', velho: false };
      if (dias === 1) return { texto: 'Último backup: ontem', velho: false };
      return {
        texto: 'Último backup: há ' + dias + ' dias (' + dia.slice(8, 10) + '/' + dia.slice(5, 7) + '/' + dia.slice(0, 4) + ')',
        velho: dias > LIMITE_DIAS,
      };
    }
    function mostraUltimoBackup() {
      const el = document.getElementById('backup-ultimo');
      if (!el) return;
      const r = textoUltimoBackup(backupUltimo, new Date());
      el.textContent = r.texto;
      el.classList.toggle('aviso', r.velho);
    }
    // O cabeçalho X-Backup-Consentimento diz se o registro de consentimento
    // veio inteiro: sem o D1 o arquivo sai sem ele, e acima do teto só com os
    // aceites mais recentes (docs/RELEASE.md, "Backup do registro de
    // consentimento"). Os dois casos avisam em vermelho: o dono não pode
    // guardar o arquivo achando que a prova de aceite está dentro.
    function avisoDoBackup(consentimento, contas, saidas) {
      if (saidas === 'ausente') return { texto: 'Backup baixado, mas SEM quem saiu da busca pelo rosto (o banco não respondeu). Baixe de novo mais tarde.', tipo: 'err' };
      if (contas === 'ausente') return { texto: 'Backup baixado, mas SEM a prestação de contas (o banco não respondeu). Tente de novo mais tarde.' + (consentimento === 'ausente' || consentimento === 'parcial' ? ' O registro de consentimento também não veio inteiro.' : ''), tipo: 'err' };
      if (consentimento === 'ausente') return { texto: 'Backup baixado, mas SEM o registro de consentimento (o banco não respondeu). Tente de novo mais tarde.', tipo: 'err' };
      if (consentimento === 'parcial') return { texto: 'Backup baixado com só os aceites mais recentes. O registro inteiro sai pelo wrangler d1 export.', tipo: 'err' };
      return { texto: 'Backup baixado.', tipo: 'ok' };
    }
    // O que o restore fez com o registro de consentimento (backup v3) — o que
    // entrou e o que não entrou, dito. Backup v1/v2 não traz a seção: vazio.
    function textoConsentRestaurado(res) {
      let t = '';
      if (res.consentSkipped) t = ' O registro de consentimento não entra na prévia (dados pessoais).';
      else if (typeof res.consentAdded === 'number') {
        const s = n => (n !== 1 ? 's' : '');
        t = ' Consentimento: ' + res.consentAdded + ' aceite' + s(res.consentAdded) + ' novo' + s(res.consentAdded)
          + (res.consentDuplicates ? ', ' + res.consentDuplicates + ' já existia' + (res.consentDuplicates !== 1 ? 'm' : '') : '')
          + (res.consentRejected ? ', ' + res.consentRejected + ' recusado' + s(res.consentRejected) + ' (inválido' + s(res.consentRejected) + ')' : '')
          + (res.consentExpired ? ', ' + res.consentExpired + ' vencido' + s(res.consentExpired) + ' (fora da retenção)' : '')
          + '.';
      } else if (res.consentMissingInBackup) t = ' Este arquivo saiu sem o registro de consentimento.';
      if (res.consentError) t += ' ' + res.consentError;
      return t;
    }
    // Um fetch, e não um link: com a sessão expirada, o navegador mostrava o JSON
    // do erro. O 401 vai ao login, como no api().
    async function downloadBackup() {
      let res;
      try { res = await fetch('/api/backup'); } catch { toast('Sem conexão — o backup não foi baixado.', 'err'); return; }
      if (res.status === 401) { vaiParaOLogin(); return; }
      if (!res.ok) { const data = await res.json().catch(() => ({})); toast(data.error || 'Erro ' + res.status + ' ao baixar o backup.', 'err'); return; }
      let blob;
      try { blob = await res.blob(); } catch { toast('A conexão caiu no meio — o backup não foi baixado.', 'err'); return; }
      salvaArquivo(blob, (/filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '') || [])[1] || 'fotos-backup.json');
      const aviso = avisoDoBackup(res.headers.get('X-Backup-Consentimento'), res.headers.get('X-Backup-Contas'), res.headers.get('X-Backup-Saidas'));
      toast(aviso.texto, aviso.tipo);
      // O servidor já marcou a entrega; aqui a linha de Ajustes muda no lugar,
      // sem recarregar a página.
      backupUltimo = new Date().toISOString();
      mostraUltimoBackup();
    }
    function salvaArquivo(blob, nome) {
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    }

    // ---- Dados de uma pessoa (LGPD, art. 18, #531) ----
    // A busca e o texto da resposta são do servidor (src/titular.js). Aqui só se marca
    // o que é da pessoa: o igual já vem marcado, o parecido não.
    async function procuraPessoa() {
      const p = {};
      ['nome', 'email', 'telefone'].forEach(k => { p[k] = document.getElementById('ti-' + k).value.trim(); });
      const nota = document.getElementById('ti-nota'), btn = document.getElementById('ti-btn');
      if (btn.disabled) return;
      btn.disabled = true;
      nota.textContent = 'Procurando…';
      try {
        const r = await api('POST', '/api/titular', p);
        nota.textContent = '';
        btn.disabled = false;
        mostraPessoa(p, r, btn);
      } catch (err) {
        nota.textContent = err.message || 'Não deu para procurar.';
        btn.disabled = false;
      }
    }

    function mostraPessoa(p, r, btn) {
      const folha = abreFolha('ti-sheet', 'Dados de uma pessoa', '', btn);
      const q = folha.q;
      const achados = r.grupos.flatMap(g => g.achados), iguais = achados.filter(a => a.igual).length;
      const linha = l => '<li><b>' + esc(l[0]) + ':</b> ' + esc(l[1]) + '</li>';
      q('#pa-aviso').textContent = !achados.length ? 'Nada com isso no site.'
        : achados.length + (achados.length === 1 ? ' registro. ' : ' registros. ')
          + (iguais === achados.length ? 'Confira se é mesmo a pessoa.' : (iguais ? 'Já marquei os iguais ao que você escreveu.' : 'Nenhum é igual ao que você escreveu.') + ' Nos outros, marque só o que for dela.');
      q('#pa-corpo').innerHTML =
        (r.falhas.length ? '<p class="pa-alerta" role="alert">Não deu para ler ' + esc(r.falhas.join(', ')) + '. Procure de novo antes de responder.</p>' : '')
        + '<div id="ti-lista">' + r.grupos.map(g => '<fieldset class="ti-grupo"><legend>' + esc(g.titulo) + '</legend>'
          + g.achados.map(a => '<div class="ti-achado"><label><input type="checkbox" value="' + esc(a.id) + '"' + (a.igual ? ' checked' : '') + '><span>' + esc(a.titulo) + '</span></label>'
            + '<ul>' + a.linhas.slice(0, 2).map(linha).join('') + '</ul>'
            + (a.linhas.length > 2 ? '<details><summary>Ver tudo</summary><ul>' + a.linhas.slice(2).map(linha).join('') + '</ul></details>' : '') + '</div>').join('')
          + (g.mais ? '<p class="pa-falta">Há mais ' + g.mais + ' que se parecem. Escreva o nome completo para chegar neles.</p>' : '') + '</fieldset>').join('') + '</div>'
        + '<div id="ti-resposta" hidden><p class="pa-falta">Antes de mandar, confirme que quem pediu é a própria pessoa ou o responsável por ela.</p>'
        + '<div class="field"><label for="ti-texto">Resposta (dá para mudar)</label><textarea id="ti-texto"></textarea></div>'
        + '<div class="export-grid"><button type="button" class="btn-sm" id="ti-volta">Voltar à lista</button><button type="button" class="btn-sm" id="ti-baixa">⬇ Baixar</button></div></div>';
      if (r.falhas.length) return;
      // O botão principal é sempre o próximo passo: preparar e, depois, copiar.
      const passo = document.createElement('button');
      passo.type = 'button';
      passo.id = 'ti-passo';
      passo.className = 'confirm-ok';
      q('.confirm-foot').appendChild(passo);
      const texto = q('#ti-texto');
      const mostra = resposta => {
        q('#ti-lista').hidden = q('#pa-aviso').hidden = resposta;
        q('#ti-resposta').hidden = !resposta;
        passo.textContent = resposta ? 'Copiar resposta' : 'Preparar resposta';
      };
      mostra(false);
      const prepara = async () => {
        const escolhidos = Array.from(q('#ti-lista').querySelectorAll('input:checked'), el => el.value);
        const pronta = await api('POST', '/api/titular', Object.assign({ escolhidos: escolhidos }, p));
        if (!folha.aberta()) return;
        texto.value = pronta.texto;
        mostra(true);
        // Do começo: o cursor fica no fim do que foi posto na caixa.
        texto.setSelectionRange(0, 0);
        texto.scrollTop = 0;
      };
      const copia = async () => {
        try {
          await navigator.clipboard.writeText(texto.value);
          passo.textContent = 'Copiada';
        } catch (e) {
          texto.select();
          passo.textContent = 'Copie à mão';
        }
      };
      passo.addEventListener('click', async () => {
        passo.disabled = true;
        try { await (q('#ti-resposta').hidden ? prepara() : copia()); } catch (err) { toast(err.message || 'Não deu para preparar.', 'err'); }
        passo.disabled = false;
        passo.focus();
      });
      q('#ti-volta').addEventListener('click', () => { mostra(false); passo.focus(); });
      q('#ti-baixa').addEventListener('click', () => salvaArquivo(new Blob([texto.value], { type: 'text/plain;charset=utf-8' }), 'dados-' + csvDate() + '.txt'));
    }

    // As cópias que o site faz sozinho, uma por dia (src/copia-diaria.js).
    async function loadCopias() {
      const sel = document.getElementById('copia-dia');
      let lista = [], nota = '';
      try {
        lista = await api('GET', '/api/backup/copias');
        if (!lista.length) nota = 'Ainda não há nenhuma: a primeira sai na próxima meia-noite.';
      } catch(err) { nota = 'As cópias não apareceram: ' + (err.message || 'erro.'); }
      sel.innerHTML = lista.map(c => '<option value="' + esc(c.dia) + '">' + esc(c.dia.split('-').reverse().join('/')) + (c.projetos ? ' · ' + esc(c.projetos) + (c.projetos === 1 ? ' projeto' : ' projetos') : '') + '</option>').join('');
      ['copia-dia', 'copia-baixa', 'copia-restaura'].forEach(id => { document.getElementById(id).disabled = !lista.length; });
      document.getElementById('copia-nota').textContent = nota;
    }

    async function pegaCopia() {
      const dia = document.getElementById('copia-dia').value;
      try { return { dia: dia, backup: await api('GET', '/api/backup/copias/' + dia) }; }
      catch(err) { toast(err.message || 'Erro.', 'err'); return null; }
    }
    async function baixaCopia() {
      const c = await pegaCopia();
      if (c) salvaArquivo(new Blob([JSON.stringify(c.backup)], { type: 'application/json' }), 'fotos-copia-' + c.dia + '.json');
    }
    async function restauraCopia() {
      const c = await pegaCopia();
      if (c) await restauraDe(c.backup);
    }

    async function restoreBackup() {
      const fileInput = document.getElementById('restore-file');
      const file = fileInput.files[0];
      if (!file) { toast('Selecione um arquivo de backup.', 'err'); return; }
      let backup;
      try { backup = JSON.parse(await file.text()); } catch { toast('Arquivo inválido.', 'err'); return; }
      if (!Array.isArray(backup.events)) { toast('Backup inválido: sem campo "events".', 'err'); return; }
      // Arquivo já usado sai do campo: com ele escolhido, o recarregamento do fim
      // perguntaria "Sair do site?" (ajustesSujos()).
      await restauraDe(backup, () => { fileInput.value = ''; });
    }

    async function restauraDe(backup, feito) {
      const n = backup.events.length;
      const date = backup.backupAt ? new Date(backup.backupAt).toLocaleDateString('pt-BR') : 'data desconhecida';
      // Backup v3 traz o registro de consentimento; v1 e v2, não.
      const aceites = backup.consent && Array.isArray(backup.consent.linhas) ? backup.consent.linhas.length : 0;
      const comAceites = aceites ? ' e ' + aceites + ' aceite' + (aceites !== 1 ? 's' : '') + ' do registro de consentimento' : '';
      const ok = await confirmDialog({
        title: 'Restaurar backup',
        message: 'Restaurar backup de ' + date + ' com ' + n + ' projeto' + (n !== 1 ? 's' : '') + comAceites + '? Os projetos novos entram; um que já existe é substituído se o do arquivo for mais recente. Nada é apagado.',
        confirmLabel: 'Restaurar',
        danger: true,
        typeToConfirm: 'RESTAURAR',
      });
      if (!ok) return;
      try {
        const res = await api('POST', '/api/backup/restore', backup);
        // Ignorados = sem id ou sem URL válida no backup. Dizer quantos é o que
        // separa "restaurei tudo" de "restaurei tudo o que dava".
        const rep = res.slugsRepetidos || [];
        const porQue = [res.skipped > rep.length ? 'sem id ou URL válida' : '', rep.length ? 'endereço já usado por outro projeto: ' + rep.join(', ') : ''].filter(Boolean).join('; ');
        const ignorados = res.skipped ? ', ' + res.skipped + ' ignorado' + (res.skipped !== 1 ? 's' : '') + ' (' + porQue + ')' : '';
        // A cópia era de antes da remoção: o servidor ocultou de novo (6.26.1, #516).
        const removidas = res.removidas ? (res.removidas === 1 ? ' 1 foto removida a pedido continua oculta.' : ' ' + res.removidas + ' fotos removidas a pedido continuam ocultas.') : '';
        const contas = res.contasAdded ? ' Contas: ' + res.contasAdded + ' lançamento' + (res.contasAdded !== 1 ? 's' : '') + ' de volta.' : '';
        const restam = res.removalRequestsLeft ? ' Ficaram de fora ' + res.removalRequestsLeft + ' pedidos de remoção: restaure o mesmo arquivo de novo.' : '';
        const faltaSair = res.saidasLeft ? ' Faltam ' + res.saidasLeft + ' marcas de saída da busca: restaure o mesmo arquivo de novo.' : '';
        // Na prévia de PR os pedidos de remoção do backup ficam de fora (dados
        // pessoais de terceiros) — e o aviso diz isso, em vez de sumirem calados.
        const semPedidos = res.removalRequestsSkipped ? ' Pedidos de remoção não entram na prévia (dados pessoais).' : '';
        // Uma seção que falhou não esconde as outras: cada erro vem na frase.
        const falhas = (res.categoriesError ? ' ' + res.categoriesError : '') + (res.removalRequestsError ? ' ' + res.removalRequestsError : '') + (res.contasError ? ' ' + res.contasError : '') + (res.saidasError ? ' ' + res.saidasError : '');
        toast('Restaurado: ' + res.added + ' adicionados, ' + res.updated + ' atualizados' + ignorados + '.' + removidas + contas + restam + faltaSair + semPedidos + textoConsentRestaurado(res) + falhas, res.consentError || falhas || restam || faltaSair ? 'err' : 'ok');
        if (feito) feito();
        // O relatório do que ficou de fora só existe aqui: com ressalva, a página
        // não recarrega sozinha.
        if (res.skipped || res.removalRequestsSkipped || res.consentSkipped || res.consentRejected || res.consentError || falhas || restam || faltaSair) {
          const recarregar = await confirmDialog({
            title: 'Restauração com ressalvas',
            message: 'Restaurado: ' + res.added + ' adicionados, ' + res.updated + ' atualizados' + ignorados + '.' + removidas + restam + faltaSair + semPedidos + textoConsentRestaurado(res) + falhas,
            confirmLabel: 'Recarregar a página', cancelLabel: 'Ficar aqui',
          });
          if (recarregar) window.location.reload();
        } else setTimeout(() => window.location.reload(), 1800);
      } catch(err) {
        toast(err.message || 'Erro ao restaurar.', 'err');
      }
    }
`;
