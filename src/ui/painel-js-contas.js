// O script do painel, no navegador: as planilhas CSV e a aba Contas. É texto
// dentro de crase: uma crase solta aqui fecha a string. Quem junta os pedaços é dashboard.js.

import { CATEGORIAS as CATEGORIAS_CONTAS, COLUNAS_CSV, REPETE as REPETE_CONTAS, TIPOS as TIPOS_CONTAS } from '../contas.js';
import { jsonParaScript } from '../html.js';

export const CONTAS_JS = `
    // ---- CSV helpers (BOM + escaping) ----
    // Espelha csvCell() de csv.js PASSO A PASSO, e as três etapas importam na
    // ordem em que estão. Este bloco já dizia "matches server" enquanto fazia só
    // a citação: os exports do navegador (solicitações de remoção, métricas)
    // saíam sem a defesa contra INJEÇÃO DE FÓRMULA que o export do servidor tem
    // desde sempre — e é justamente o do navegador que carrega "message" e
    // "value", texto cru digitado por visitante.
    //
    // O ataque: Excel/Sheets executam uma célula que começa com =, +, -, @, TAB
    // ou CR ao abrir o arquivo — uma fórmula HYPERLINK exfiltra a linha ao lado
    // com um clique. As aspas do CSV não bloqueiam isso (são citação, não escape
    // de fórmula), e quem abre o arquivo é o admin, com os dados pessoais dos
    // titulares na tela. O apóstrofo à frente é o que a planilha lê como "isto
    // é texto". Sem crase em nenhum comentário daqui: este bloco vive dentro de
    // um template literal, e uma crase solta encerra a string e quebra o módulo.
    function toCSV(cols, rows){
      function cell(v){
        if (v == null) return '';
        var s = String(v);
        s = s.replace(/[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f]/g, '');
        if (/^[-=+@\\t\\r]/.test(s)) s = "'" + s;
        return /[",\\r\\n]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s;
      }
      return '\\uFEFF' + [cols.map(cell).join(',')].concat(rows.map(function(r){ return cols.map(function(c){ return cell(r[c]); }).join(','); })).join('\\r\\n') + '\\r\\n';
    }
    function downloadCSV(name, cols, rows){ var b=new Blob([toCSV(cols,rows)],{type:'text/csv;charset=utf-8'}); var u=URL.createObjectURL(b); var a=document.createElement('a'); a.href=u; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){URL.revokeObjectURL(u);},1000); }
    function csvDate(){ return hojeEmSaoPaulo(); }

    // ---- Contas (v6.11.0) ----
    // Declarado com var: switchTab() pode chamar carregaContas() na abertura
    // da página, antes de o script chegar aqui (TDZ com let).
    var contas;
    var CT_TIPOS = ${jsonParaScript(TIPOS_CONTAS)};
    var CT_REPETE = ${jsonParaScript(REPETE_CONTAS)};
    var CT_CATS = ${jsonParaScript(CATEGORIAS_CONTAS)};
    function reaisDe(c) { return (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
    function diaBR(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4); }
    // O estado do formulário: o tipo e a data do último lançamento ficam para o
    // próximo (lançar várias doações do mesmo dia), ctBase é o que havia quando
    // ele abriu (para saber se há algo digitado) e ctDia, o dia em que abriu.
    var ctTipo, ctData, ctBase, ctDia, ctFiltro;
    var CT_NOMES = { doacao: ['doação', 'doações'], rendimento: ['rendimento', 'rendimentos'], gasto: ['gasto', 'gastos'], previsto: ['gasto previsto', 'gastos previstos'], fixo: ['custo que se repete', 'custos que se repetem'] };
    var CT_CHIPS = { doacao: 'Doações', rendimento: 'Rendimentos', gasto: 'Gastos', previsto: 'Previstos', fixo: 'Repetem' };

    // As contas da lista, puras: tests/contas-painel.test.js as executa.
    // Espelha centavosDe() de src/contas.js, só para o aviso de repetido: quem
    // decide o valor gravado é o servidor. O teste compara as duas.
    function ctCentavos(texto) {
      const s = String(texto).replace(/R\\$|\\s/g, '');
      const m = /^([1-9]\\d{0,2}(?:\\.\\d{3})+|\\d+)(?:,(\\d{1,2}))?$/.exec(s) || /^(\\d+)(?:\\.(\\d{1,2}))?$/.exec(s);
      if (!m) return null;
      const c = Number(m[1].replace(/\\./g, '')) * 100 + Number((m[2] || '').padEnd(2, '0'));
      return c > 0 && c <= 100000000 ? c : null;
    }
    // Os que já existem com o mesmo tipo, dia e valor. É aviso, não trava: duas
    // pessoas doarem R$ 20 no mesmo dia é comum.
    function ctIguais(ls, l) {
      return ls.filter(x => x.id !== l.id && x.tipo === l.tipo && x.data === l.data && x.centavos === l.centavos);
    }
    // O livro por dia, do mais novo para o mais velho; no mesmo dia, o lançado
    // por último primeiro. Previsto e custo que se repete ainda não aconteceram:
    // vão juntos no fim, na ordem em que vencem.
    function ctPorDia(ls) {
      const dias = {}, porVir = [];
      ls.forEach(l => { if (l.tipo === 'previsto' || l.tipo === 'fixo') porVir.push(l); else (dias[l.data] = dias[l.data] || []).unshift(l); });
      return {
        dias: Object.keys(dias).sort().reverse().map(d => ({ data: d, itens: dias[d] })),
        porVir: porVir.sort((a, b) => a.data.localeCompare(b.data)),
      };
    }
    // "6 doações, R$ 145,00 · 1 gasto, R$ 37,24": o que se confere com o extrato.
    function ctSoma(ls, nomes, reais) {
      return Object.keys(nomes).map(t => {
        const de = ls.filter(l => l.tipo === t);
        // Custo por mês somado com custo por ano não quer dizer nada: só a contagem.
        return de.length ? de.length + ' ' + nomes[t][de.length === 1 ? 0 : 1] + (t === 'fixo' ? '' : ', ' + reais(de.reduce((n, l) => n + l.centavos, 0))) : '';
      }).filter(Boolean).join(' · ');
    }
    function ctSemana(iso) { return new Date(iso + 'T12:00:00Z').toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' }).replace('.', ''); }

    // Abrir a seção recomeça o formulário vazio com a data de hoje: a data que
    // ficou do último lote, dias depois, seria a errada sem ninguém notar. Vem
    // antes da leitura: sem resposta do site, os campos já são só os do tipo.
    function abreContas() {
      if (!contasSujo()) { ctData = ''; contasLimpaForm(); }
      carregaContas();
    }
    async function carregaContas() {
      const tentar = document.getElementById('ct-tentar');
      try { mostraContas(await api('GET', '/api/contas')); tentar.hidden = true; } catch (err) {
        document.getElementById('ct-estado').textContent = err.message || 'As contas não abriram.';
        tentar.hidden = false;
      }
    }
    // ok: o texto do toast (ou uma função da resposta); vazio, sem toast.
    // aoErrar: recebe a mensagem no lugar do toast.
    async function gravaContas(corpo, ok, aoErrar) {
      const errou = aoErrar || (m => toast(m, 'err'));
      if (!contas) { errou('As contas ainda não carregaram. Toque em "Tentar de novo", no alto.'); return null; }
      try {
        const r = await api('POST', '/api/contas', Object.assign({ rev: contas.rev }, corpo));
        mostraContas(r);
        if (ok) toast(typeof ok === 'function' ? ok(r) : ok, 'ok');
        return r;
      } catch (err) {
        if (err.status === 409) {
          // Outra aba gravou, ou o envio anterior chegou e a resposta se perdeu.
          // A lista vem de novo sozinha; o que está digitado fica.
          const achado = () => { const l = corpo.lancamento && corpo.lancamento.id && contas.lancamentos.find(x => x.id === corpo.lancamento.id); return l ? JSON.stringify(l) : ''; };
          const antes = achado();
          await carregaContas();
          // O próprio lançamento em edição mudou: salvar de novo passaria por cima.
          errou(antes && achado() !== antes
            ? 'Este lançamento mudou em outra aba desde que você o abriu. Confira na lista como ele está: salvar de novo grava o que está neste formulário.'
            : 'As contas mudaram desde que você abriu. A lista já está atualizada: confira se o lançamento não está nela e tente de novo.');
        } else errou(err.message || 'Não foi possível salvar. Tente de novo.');
        return null;
      }
    }
    function contasAviso(texto, tipo) {
      const el = document.getElementById('ct-aviso');
      el.textContent = texto;
      el.className = 'ct-aviso ct-larga ' + tipo;
    }
    // O que está digitado e ainda não foi salvo. Num lançamento novo, tipo e data
    // não contam: já vêm preenchidos.
    function contasDigitado() {
      const v = id => document.getElementById(id).value.trim(), m = id => document.getElementById(id).checked;
      const o = [v('ct-valor'), v('ct-descricao'), v('ct-original'), v('ct-nota'), m('ct-estimado'), m('ct-devolver')];
      return JSON.stringify(v('ct-id') ? o.concat(v('ct-tipo'), v('ct-data'), v('ct-categoria'), v('ct-cada')) : o);
    }
    function contasSujo() { return !!ctBase && contasDigitado() !== ctBase; }
    function contasTextosSujos() {
      return !!contas && (document.getElementById('ct-onde').value.trim() !== contas.onde || document.getElementById('ct-obs').value.trim() !== contas.nota);
    }
    function contasTextosEstado() { document.getElementById('ct-textos-estado').textContent = contasTextosSujos() ? 'Há alterações não salvas.' : ''; }
    function mostraContas(r) {
      const primeira = !contas;
      // Os textos acompanham o servidor só enquanto ninguém mexe neles: lançar um
      // gasto não pode apagar o que está sendo digitado, e deixá-los parados
      // faria "Salvar textos" desfazer o que outra aba salvou.
      // Um a um: com um só mexido, o outro continua acompanhando.
      const livre = (id, campo) => primeira || document.getElementById(id).value.trim() === contas[campo];
      const ondeLivre = livre('ct-onde', 'onde'), notaLivre = livre('ct-obs', 'nota');
      contas = r;
      const t = r.totais;
      document.getElementById('ct-estado').textContent = r.publicado ? 'A página está publicada.' : 'A página está fora do ar: só você a vê.';
      const pub = document.getElementById('ct-publicar');
      pub.hidden = false;
      pub.textContent = r.publicado ? 'Tirar do ar' : 'Publicar';
      const quadros = [['Recebido em doações', t.recebido, t.nDoacoes + (t.nDoacoes === 1 ? ' doação' : ' doações')], ['Gastos do site', t.pago, ''], ['Saldo', t.saldo, t.rendimentos ? 'com ' + reaisDe(t.rendimentos) + ' de rendimento' : ''],
        ['Livre', t.livre, t.reservado ? 'já sem ' + reaisDe(t.reservado) + ' previstos' : '']];
      // Sem nada a devolver, "guardado" repetiria o saldo.
      if (t.aDevolver) quadros.push(['A devolver para você', t.aDevolver, 'só você vê'], ['Deve haver guardado', t.guardado, 'até você se devolver']);
      const d = r.duracao;
      if (d) quadros.push(d.semSaldo ? ['O saldo livre paga até', 'Sem saldo livre', ''] : ['O saldo livre paga até', d.alem ? '10 anos ou mais' : diaBR(d.ate), d.alem ? '' : d.meses < 1 ? 'menos de um mês' : 'cerca de ' + d.meses + (d.meses === 1 ? ' mês' : ' meses')]);
      if (r.meta) quadros.push(['Falta para a meta', r.meta.falta, 'site pago até ' + diaBR(r.meta.ate)]);
      const res = document.getElementById('ct-resumo');
      res.hidden = false;
      res.innerHTML = quadros.map(q => '<div class="resumo-card"><div class="resumo-num">' + esc(typeof q[1] === 'number' ? reaisDe(q[1]) : q[1]) + '</div><div class="resumo-lab">' + esc(q[0]) + '</div>' + (q[2] ? '<div class="resumo-delta">' + esc(q[2]) + '</div>' : '') + '</div>').join('');
      document.getElementById('ct-devolvido').hidden = !t.aDevolver;
      contasLista();
      document.getElementById('ct-historico').innerHTML = r.historico.slice().reverse().map(h => '<li>' + esc(new Date(h.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })) + ': ' + esc(h.texto) + '</li>').join('');
      if (ondeLivre) document.getElementById('ct-onde').value = r.onde;
      if (notaLivre) document.getElementById('ct-obs').value = r.nota;
      contasTextosEstado();
      contasIgual();
    }
    function contasFiltra(tipo) { ctFiltro = tipo; contasLista(); }
    function contasLista() {
      const todos = contas.lancamentos;
      const tipos = Object.keys(CT_CHIPS).filter(t => todos.some(l => l.tipo === t));
      if (ctFiltro && !tipos.includes(ctFiltro)) ctFiltro = '';
      const ls = ctFiltro ? todos.filter(l => l.tipo === ctFiltro) : todos;
      const filtro = document.getElementById('ct-filtro');
      filtro.hidden = tipos.length < 2;
      // Redesenhar tira o foco do botão que acabou de ser tocado: ele volta.
      const comFoco = filtro.contains(document.activeElement);
      filtro.innerHTML = [''].concat(tipos).map(t => '<button type="button" class="chip" data-onclick="contasFiltro" data-tipo="' + t + '" aria-pressed="' + (t === (ctFiltro || '')) + '">' + (t ? CT_CHIPS[t] : 'Tudo') + '</button>').join('');
      if (comFoco) filtro.querySelector('[aria-pressed="true"]').focus();
      document.getElementById('ct-lista-desc').textContent = !todos.length ? 'Nenhum lançamento ainda. O primeiro que você lançar aparece aqui, com a conta de cada dia.' : ctSoma(ctFiltro ? ls : ls.filter(l => l.tipo !== 'fixo' && l.tipo !== 'previsto'), CT_NOMES, reaisDe);
      const linha = l => {
        const entra = l.tipo === 'doacao' || l.tipo === 'rendimento';
        const vir = l.tipo === 'previsto' || l.tipo === 'fixo';
        const nome = l.descricao || CT_TIPOS[l.tipo];
        const quando = !vir ? '' : l.tipo === 'fixo' ? 'cobra em ' + diaBR(l.data) : 'previsto para ' + diaBR(l.data) + (l.data < hojeEmSaoPaulo() ? ' (já passou: se foi pago, toque em Virou gasto)' : '');
        const det = [quando, l.tipo === 'rendimento' ? CT_TIPOS[l.tipo] : '', CT_CATS[l.categoria] || '', l.original, l.estimado ? 'aproximado' : '', l.devolver ? 'a devolver para você' : '', l.nota].filter(Boolean).join(' · ');
        return '<li' + (vir ? ' class="ct-vir"' : '') + '><b>' + esc(nome) + (det ? '<small>' + esc(det) + '</small>' : '') + '</b><span class="ct-v' + (entra ? ' entra' : '') + '">' + (entra ? '+ ' : l.cada ? '' : '− ') + esc(reaisDe(l.centavos)) + (l.cada ? ' ' + CT_REPETE[l.cada] : '') + '</span>' +
          '<span class="ct-bt">' + (vir ? '<button type="button" class="btn-sm" data-onclick="contasVirouGasto" data-id="' + esc(l.id) + '" aria-label="Virou gasto: ' + esc(nome + ', ' + reaisDe(l.centavos)) + '">Virou gasto</button>' : '') +
          '<button type="button" class="btn-sm" data-onclick="contasEditar" data-id="' + esc(l.id) + '" aria-label="Editar ' + esc(nome + ' de ' + diaBR(l.data) + ', ' + reaisDe(l.centavos)) + '">Editar</button></span></li>';
      };
      const grupo = (titulo, soma, itens) => '<div class="ct-dia"><h3>' + esc(titulo) + '</h3><span>' + esc(soma) + '</span></div><ul class="ct-itens">' + itens.map(linha).join('') + '</ul>';
      const d = ctPorDia(ls);
      document.getElementById('ct-lista').innerHTML = d.dias.map(x => grupo(ctSemana(x.data) + ', ' + diaBR(x.data), ctSoma(x.itens, CT_NOMES, reaisDe), x.itens)).join('')
        + (d.porVir.length ? grupo('Por vir', '', d.porVir) : '');
    }
    function contasCampos() {
      const tipo = document.getElementById('ct-tipo').value;
      document.querySelectorAll('#ct-form [data-ct-so]').forEach(el => { el.toggleAttribute('hidden', !el.getAttribute('data-ct-so').split(' ').includes(tipo)); });
      document.getElementById('ct-data-t').textContent = tipo === 'fixo' ? 'Próxima cobrança' : 'Data';
      // Num custo novo, a data de hoje já preenchida tiraria a primeira cobrança
      // da estimativa (só contam as de amanhã em diante): melhor pedir a data.
      const data = document.getElementById('ct-data');
      if (!document.getElementById('ct-id').value) {
        if (tipo === 'fixo' && data.value === hojeEmSaoPaulo()) data.value = '';
        else if (tipo !== 'fixo' && !data.value) data.value = hojeEmSaoPaulo();
      }
      contasIgual();
    }
    // Enquanto se digita: já existe um igual nesse dia? E o botão de repetir, que
    // muda com o tipo escolhido.
    function contasIgual() {
      if (!contas) return;
      const v = id => document.getElementById(id).value;
      const l = { id: v('ct-id'), tipo: v('ct-tipo'), data: v('ct-data'), centavos: ctCentavos(v('ct-valor')) };
      const iguais = l.centavos ? ctIguais(contas.lancamentos, l) : [];
      const texto = !iguais.length ? '' : 'Atenção: ' + (iguais.length === 1 ? 'já há um lançamento igual' : 'já há ' + iguais.length + ' iguais') + ' em ' + diaBR(l.data) + ' (' + (iguais[0].descricao || CT_TIPOS[l.tipo]) + ', ' + reaisDe(l.centavos) + '). Se este é outro, pode ' + (l.id ? 'salvar' : 'lançar') + '.';
      const el = document.getElementById('ct-igual');
      if (el.textContent !== texto) el.textContent = texto;
      document.getElementById('ct-repetir').hidden = !!l.id || !contas.lancamentos.some(x => x.tipo === l.tipo);
    }
    // l: o lançamento a editar; com repete, ele serve de modelo para um novo.
    function contasPreenche(l, repete) {
      const val = (id, v) => { document.getElementById(id).value = v; };
      const edita = !!l && !repete;
      val('ct-id', edita ? l.id : '');
      val('ct-tipo', l ? l.tipo : ctTipo || 'doacao');
      val('ct-data', edita ? l.data : ctData || hojeEmSaoPaulo());
      val('ct-valor', l ? (l.centavos / 100).toFixed(2).replace('.', ',') : '');
      val('ct-categoria', l && l.categoria ? l.categoria : 'servidor');
      val('ct-cada', l && l.cada ? l.cada : 'mes');
      val('ct-descricao', l ? l.descricao : '');
      val('ct-original', l ? l.original : '');
      // A observação é daquele lançamento ("fatura ainda não fechou") e vai para a
      // página pública: não se repete.
      val('ct-nota', edita ? l.nota : '');
      document.getElementById('ct-estimado').checked = !!(l && l.estimado);
      document.getElementById('ct-devolver').checked = !!(l && l.devolver);
      document.getElementById('ct-form-t').textContent = edita ? 'Editar lançamento' : 'Novo lançamento';
      document.getElementById('ct-salvar').textContent = edita ? 'Salvar' : 'Lançar';
      document.getElementById('ct-cancelar').hidden = !edita;
      document.getElementById('ct-apagar').hidden = !edita;
      contasAviso('', '');
      contasCampos();
      ctDia = hojeEmSaoPaulo();
      // Repetir já é algo digitado: sair sem lançar avisa.
      if (!repete) ctBase = contasDigitado();
    }
    function contasLimpaForm() { contasPreenche(null); }
    /** Fecha a edição e devolve o id que estava aberto. */
    function contasSaiDaEdicao() {
      const id = document.getElementById('ct-id').value;
      contasLimpaForm();
      return id;
    }
    // De volta ao lugar da lista de onde a edição saiu: no celular o formulário
    // fica no alto da página, e era preciso procurar a linha de novo.
    function contasVoltaPara(id) {
      const btn = Array.from(document.querySelectorAll('#ct-lista [data-onclick="contasEditar"]')).find(b => b.dataset.id === id) || document.getElementById('ct-lista-t');
      btn.scrollIntoView({ block: 'center' });
      btn.focus({ preventScroll: true });
    }
    async function contasPodeTrocar() {
      return !contasSujo() || confirmDialog({ title: 'Descartar o que está no formulário?', message: 'Há um lançamento digitado e ainda não salvo.', confirmLabel: 'Descartar', cancelLabel: 'Voltar ao formulário', danger: true });
    }
    async function contasEditar(id) {
      const l = contas && contas.lancamentos.find(x => x.id === id);
      if (!l || !await contasPodeTrocar()) return;
      contasPreenche(l);
      document.getElementById('ct-form-t').scrollIntoView({ block: 'center' });
      document.getElementById('ct-valor').focus({ preventScroll: true });
    }
    // A fatura chegou. O previsto passa a ser o gasto (o mesmo lançamento, para
    // não contar duas vezes); o custo que se repete fica e serve de modelo.
    async function contasVirouGasto(id) {
      const l = contas && contas.lancamentos.find(x => x.id === id);
      if (!l || !await contasPodeTrocar()) return;
      const hoje = hojeEmSaoPaulo();
      contasPreenche(l, l.tipo === 'fixo');
      document.getElementById('ct-tipo').value = 'gasto';
      document.getElementById('ct-data').value = l.tipo === 'previsto' && l.data < hoje ? l.data : hoje;
      // O valor da fatura é o exato: "aproximado" sai junto.
      document.getElementById('ct-estimado').checked = false;
      contasCampos();
      contasAviso('Confira a data e o valor da fatura antes de salvar.', '');
      document.getElementById('ct-form-t').scrollIntoView({ block: 'center' });
      const valor = /** @type {HTMLInputElement} */ (document.getElementById('ct-valor'));
      valor.focus({ preventScroll: true });
      valor.select();
    }
    async function contasRepetir() {
      const tipo = document.getElementById('ct-tipo').value;
      const l = contas && contas.lancamentos.filter(x => x.tipo === tipo).pop();
      if (!l || !await contasPodeTrocar()) return;
      contasPreenche(l, true);
      const valor = /** @type {HTMLInputElement} */ (document.getElementById('ct-valor'));
      valor.focus();
      valor.select();
    }
    async function contasApagar() {
      const id = document.getElementById('ct-id').value;
      const l = contas && contas.lancamentos.find(x => x.id === id);
      if (!l) return;
      const ok = await confirmDialog({ title: 'Apagar lançamento', message: (l.descricao || CT_TIPOS[l.tipo]) + ', ' + diaBR(l.data) + ', ' + reaisDe(l.centavos) + '. O registro de mudanças guarda que ele existiu.', confirmLabel: 'Apagar', danger: true });
      if (!ok) return;
      if (await gravaContas({ acao: 'apagar', id: id }, 'Lançamento apagado.')) { contasLimpaForm(); contasVoltaPara(''); }
    }
    async function contasPublicar(btn) {
      if (!contas) return;
      const vai = !contas.publicado;
      const ok = await confirmDialog(vai
        ? { title: 'Publicar a prestação de contas', message: 'Qualquer pessoa com o link vê o total das doações, os gastos e o saldo. O álbum ganha um link para ela.', confirmLabel: 'Publicar' }
        : { title: 'Tirar a página do ar', message: 'A página e o link no álbum somem. Os lançamentos continuam aqui.', confirmLabel: 'Tirar do ar' });
      if (!ok) return;
      btn.disabled = true;
      await gravaContas({ acao: 'ajustar', publicado: vai }, vai ? 'Página publicada. O link aparece no álbum em até 1 min.' : 'Página fora do ar em até 1 min.');
      btn.disabled = false;
    }
    async function contasDevolvido(btn) {
      if (!contas) return;
      const n = contas.lancamentos.filter(l => l.devolver).length;
      const ok = await confirmDialog({ title: 'Já me devolvi ' + reaisDe(contas.totais.aDevolver), message: 'Confirme só depois de tirar esse valor do dinheiro das doações. A marca "Eu adiantei" sai de ' + n + (n === 1 ? ' gasto' : ' gastos') + '. Nada muda na página pública.', confirmLabel: 'Já me devolvi' });
      if (!ok) return;
      btn.disabled = true;
      // Um gasto aberto para edição ainda teria a marca, e salvar a poria de volta.
      const sujo = contasSujo();
      if (await gravaContas({ acao: 'devolvido' }, 'Pronto: nada a devolver.')) { if (sujo) document.getElementById('ct-devolver').checked = false; else contasLimpaForm(); }
      btn.disabled = false;
    }
    async function contasTextos(btn) {
      btn.disabled = true;
      const r = await gravaContas({ acao: 'ajustar', onde: document.getElementById('ct-onde').value, nota: document.getElementById('ct-obs').value }, 'Textos salvos.');
      // O servidor apara espaços: o campo fica igual ao que foi gravado.
      if (r) { document.getElementById('ct-onde').value = r.onde; document.getElementById('ct-obs').value = r.nota; contasTextosEstado(); }
      btn.disabled = false;
    }
    function contasExportar() {
      if (!contas || !contas.lancamentos.length) return toast('Nenhum lançamento para exportar.', 'err');
      downloadCSV('contas-' + csvDate() + '.csv', ${JSON.stringify(COLUNAS_CSV)}, contas.lancamentos.map(l => ({
        id: l.id, tipo: l.tipo, data: l.data, descricao: l.descricao, categoria: l.categoria, valor: (l.centavos / 100).toFixed(2).replace('.', ','),
        original: l.original, devolver: l.devolver ? 'sim' : '', estimado: l.estimado ? 'sim' : '', nota: l.nota, cada: l.cada,
      })));
    }
    document.getElementById('ct-tipo').addEventListener('change', contasCampos);
    document.getElementById('ct-form').addEventListener('submit', async function(ev) {
      ev.preventDefault();
      const v = id => document.getElementById(id).value;
      const btn = document.getElementById('ct-salvar');
      const id = v('ct-id'), tipo = v('ct-tipo'), data = v('ct-data');
      btn.disabled = true;
      btn.textContent = 'Salvando…';
      contasAviso('', '');
      // O que se digitasse durante o envio seria apagado com o formulário.
      const form = document.getElementById('ct-form'), foco = document.activeElement;
      form.inert = true;
      const r = await gravaContas({ acao: 'salvar', lancamento: { id: id || undefined, tipo: tipo, data: data, valor: v('ct-valor'), categoria: v('ct-categoria'), cada: v('ct-cada'), descricao: v('ct-descricao'), original: v('ct-original'), nota: v('ct-nota'),
        estimado: document.getElementById('ct-estimado').checked, devolver: document.getElementById('ct-devolver').checked } }, id ? 'Lançamento salvo.' : '', m => contasAviso(m, 'err'));
      btn.disabled = false;
      btn.textContent = id ? 'Salvar' : 'Lançar';
      form.inert = false;
      if (!r) { if (foco && form.contains(foco)) foco.focus({ preventScroll: true }); return; }
      if (id) { contasVoltaPara(contasSaiDaEdicao()); return; }
      // O próximo costuma ser do mesmo tipo e do mesmo dia: ficam os dois.
      ctTipo = tipo;
      ctData = tipo === 'fixo' || data === hojeEmSaoPaulo() ? '' : data;
      const novo = r.lancamentos[r.lancamentos.length - 1];
      contasLimpaForm();
      contasAviso('Lançado: ' + (novo.descricao || CT_TIPOS[tipo]) + ', ' + reaisDe(novo.centavos) + ', em ' + diaBR(data) + '.' + (tipo === 'doacao' ? ' O dia ficou com ' + ctSoma(r.lancamentos.filter(l => l.tipo === tipo && l.data === data), CT_NOMES, reaisDe) + '.' : ''), 'ok');
      document.getElementById('ct-valor').focus({ preventScroll: true });
    });
    document.getElementById('ct-form').addEventListener('input', contasIgual);
    ['ct-onde', 'ct-obs'].forEach(id => document.getElementById(id).addEventListener('input', contasTextosEstado));
    // A página aberta de um dia para o outro guardava a data de ontem.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && ctDia && ctDia !== hojeEmSaoPaulo() && !contasSujo() && !document.getElementById('ct-id').value) { ctData = ''; contasLimpaForm(); } });
    document.getElementById('ct-arquivo').addEventListener('change', async function() {
      const campo = document.getElementById('ct-arquivo');
      const arq = campo.files[0];
      campo.value = '';
      if (!arq || !contas) return;
      if (arq.size > 900000) return toast('Arquivo grande demais.', 'err');
      // O Excel em português costuma salvar CSV em Windows-1252: lido como UTF-8,
      // "Domínio" iria para a página com os acentos estragados.
      const bytes = await arq.arrayBuffer();
      let csv;
      try { csv = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { csv = new TextDecoder('windows-1252').decode(bytes); }
      const troca = document.getElementById('ct-substituir').checked;
      const ok = await confirmDialog({ title: troca ? 'Trocar todos os lançamentos' : 'Importar lançamentos', message: arq.name + ': as linhas com id já existente são atualizadas, as outras entram como novas. ' + (troca ? 'Os lançamentos que não estiverem no arquivo são apagados. Antes, uma cópia do que há hoje é baixada: importar essa cópia desfaz a troca.' : 'Nada é apagado.'), confirmLabel: troca ? 'Trocar' : 'Importar', danger: troca });
      if (!ok) return;
      if (troca && contas.lancamentos.length) contasExportar();
      const r = await gravaContas({ acao: 'importar', csv: csv, substituir: troca }, r => r.novos + ' novos, ' + r.atualizados + ' atualizados' + (r.removidos ? ', ' + r.removidos + (r.removidos === 1 ? ' apagado' : ' apagados') : '') + '.');
      // Desmarca depois de usar: esquecida, a opção apagaria na próxima vez.
      if (r) document.getElementById('ct-substituir').checked = false;
    });
`;
