// Segundo arquivo do script da galeria (#254): a parte de DOWNLOADS (a folha
// de baixar, o ZIP, as fatias de lote, a fila, "baixar em um toque"). A grade
// não precisa dela para aparecer — só para quando alguém baixa algo —, então
// sai do arquivo principal (/galeria.<hash>.js) e vem como asset imutável
// próprio, buscado no tempo ocioso depois de a grade estar na tela (ou no
// primeiro toque em baixar, o que vier antes).
//
// Mesmo esquema do principal: nome com hash do texto (script-asset.js), cache
// de um ano, minificado no build (build:min), servido de 'self' (a CSP já
// aceita; o principal o injeta com um <script src>, sem eval).
//
// O principal e este são DOIS scripts clássicos e cada um é uma função
// fechada, então não enxergam as variáveis um do outro. A ponte é o objeto
// `window.__galeriaX`: o principal o põe antes de pedir este arquivo (com o
// que este usa dele: D, fotos, vistas, avisa, empilha, noTopo...), e
// este devolve as entradas em `X.dl`. Crase aqui dentro fecha a string.
import { scriptAsset } from './script-asset.js';
import { ZIP_STORE_JS } from './zip-store.js';
import { BAIXAR_MODO_JS } from './baixar-modo.js';
import { APRESENTACAO_JS } from './apresentacao.js';

const SCRIPT_EXTRA = `(function () {
  'use strict';
  // A busca pelo rosto (indice-comum.js) manda a ponte no próprio <script>
  // (galeriaX): assim dois carregamentos ao mesmo tempo não se atropelam.
  const X = (document.currentScript && document.currentScript.galeriaX) || window.__galeriaX;
  const { D, fotos, enderecoDaFoto, semExt, fmtBytes, noTopo, empilha, avisa, extDoNome, favoritas, folha } = X;
  // ---- Downloads ----
  // O arquivo baixado é SEMPRE o do Drive: os mesmos bytes e o mesmo nome. O
  // site não redimensiona, não renomeia, não recodifica. "Tamanho máximo" é o
  // original da pasta do projeto; "para redes" é o arquivo de mesmo nome da
  // pasta do Instagram (f.redes), só nas fotos que têm par lá.
  //
  // Como o arquivo chega ao aparelho:
  //  - Android e computador: download comum (<a download>) — o navegador salva
  //    o arquivo e pronto. Nada de folha de compartilhamento.
  //  - iPhone e iPad: o download comum cai no app Arquivos, longe do Fotos. O
  //    melhor caminho do iOS é a folha do sistema com o ARQUIVO ("Salvar
  //    imagem" põe direto no Fotos, "Salvar N imagens" idem): botão "Salvar no
  //    Fotos". "Baixar arquivo" segue disponível (Arquivos).
  // ---- ZIP no computador (#248) ----
  // Várias fotos viravam vários downloads em sequência, e o Chrome pergunta se
  // o site pode baixar vários arquivos. No computador (ponteiro fino, fora do
  // iOS) a folha oferece também "Baixar em um ZIP": o navegador busca cada
  // arquivo pelo MESMO /baixar/ de sempre (mesmo portão, mesma fila, mesma
  // contagem de "fotos baixadas": cada foto conta uma vez, também no "Tentar
  // de novo") e junta os bytes sem tocar neles, sem compressão. Com o seletor de arquivo (Chrome, Edge) o
  // ZIP é gravado no disco aos poucos; sem ele, é montado em Blob (o navegador
  // o guarda no disco) e por isso o teto é menor. Quem passa do teto continua
  // com o download foto a foto, que não tem limite.
  ${ZIP_STORE_JS}
  ${BAIXAR_MODO_JS}
  function noComputador() {
    try { return !IOS && matchMedia('(hover:hover) and (pointer:fine)').matches; } catch (e) { return false; }
  }
  const ZIP_COM_DISCO = typeof window.showSaveFilePicker === 'function';
  // O melhor jeito para ESTE aparelho (baixar-modo.js, puro e testado).
  function modoDoAparelho() {
    return escolheModo({ ios: IOS, salvaNoFotos: salvaNoFotos, computador: noComputador(), discoZip: ZIP_COM_DISCO, compartilhaArquivos: !IOS && !noComputador() && aceitaArquivoDeTeste() });
  }
  function pesoDe(v) {
    return function (f) { const a = arquivoDe(f, v); return a && a.bytes ? a.bytes : (f.pesoEst || 0); };
  }
  function barraDeProgresso() {
    const p = document.createElement('progress');
    p.className = 'g-prog';
    p.max = 1;
    p.value = 0;
    p.setAttribute('aria-hidden', 'true');
    if (folhaOps) folhaOps.appendChild(p);
    return p;
  }
  // Espera UM toque numa nova ação (o seletor de arquivo e a folha do iOS só
  // abrem dentro de um toque). Devolve false se cancelaram ou fecharam a janela.
  /** @type {((ok: boolean) => void) | null} */
  let acordaEspera = null;
  function encerraEspera() { if (acordaEspera) { const f = acordaEspera; acordaEspera = null; f(false); } }
  function esperaToque(rotulo, msg) {
    return new Promise(function (resolve) {
      if (!folhaOps || !folhaMsg) { resolve(false); return; }
      const b = botaoAcao(rotulo, true);
      folhaMsg.textContent = msg;
      b.addEventListener('click', function () { acordaEspera = null; b.remove(); resolve(true); });
      acordaEspera = function (ok) { b.remove(); resolve(ok); };
      folhaOps.appendChild(b);
      b.focus();
    });
  }
  let zipVivo = false;
  /** @param {Set<string>} [jaContadas] o "Tentar de novo" não soma outra vez o que já veio */
  async function baixaZip(todos, v, botao, jaContadas) {
    if (!folhaMsg || !folhaOps || !todos.length) return;
    if (zipVivo || filaViva) { folhaMsg.textContent = 'Já há um download em andamento. Espere ele terminar.'; return; }
    const contadas = jaContadas || new Set();
    let sumidas = 0;
    const minha = geracao;
    const modo = ZIP_COM_DISCO ? 'zip-disco' : 'zip-partes';
    const teto = ZIP_COM_DISCO ? PARTE_ZIP_DISCO_BYTES * 1.1 : PARTE_ZIP_BYTES * 2;
    // Um vídeo maior que o teto não cabe em parte nenhuma: parava o ZIP inteiro
    // depois de baixado. Vai à parte, direto, no fim.
    const grandes = todos.filter(function (f) { return pesoDe(v)(f) > teto; });
    const lista = todos.filter(function (f) { return grandes.indexOf(f) < 0; });
    const pedacos = partesDeZip(lista, modo, pesoDe(v));
    const total = lista.length;
    const nomeDe = function (i) { return (D.slug || 'fotos') + (pedacos.length > 1 ? '-parte-' + (i + 1) + '-de-' + pedacos.length : '') + '.zip'; };
    zipVivo = true;
    let cancelado = false;
    const cancelar = botaoAcao('Cancelar', false);
    cancelar.setAttribute('data-acao', 'cancela-zip');
    cancelar.addEventListener('click', function () { cancelado = true; filaCancelada = true; encerraEspera(); });
    folhaOps.appendChild(cancelar);
    const barra = barraDeProgresso();
    if (total) avisa('Montando o ZIP com ' + total + ' arquivos' + (pedacos.length > 1 ? ' em ' + pedacos.length + ' partes' : ''));
    let somado = 0;
    let feitas = 0;
    let ok = false;
    /** @type {any} */
    let gravavel = null;
    try {
      for (let p = 0; p < pedacos.length; p++) {
        const grupo = pedacos[p];
        const sufixo = pedacos.length > 1 ? 'Parte ' + (p + 1) + ' de ' + pedacos.length + ': ' : '';
        const partes = [];
        gravavel = null;
        // O seletor de arquivo precisa do toque: na primeira parte abre ANTES
        // de buscar a primeira foto; nas seguintes, depois de um toque novo.
        if (ZIP_COM_DISCO) {
          if (p > 0 && !await esperaToque('Gravar a parte ' + (p + 1) + ' de ' + pedacos.length, 'Parte ' + p + ' de ' + pedacos.length + ' pronta. Toque para escolher onde gravar a próxima.')) throw new Error('Cancelado.');
          try {
            const h = await window.showSaveFilePicker({ suggestedName: nomeDe(p), types: [{ description: 'ZIP', accept: { 'application/zip': ['.zip'] } }] });
            gravavel = await h.createWritable();
          } catch (e) {
            if (e && e.name === 'AbortError') throw new Error('Cancelado.');
            gravavel = null;
          }
          if (!gravavel && grupo.reduce(function (t, f) { return t + pesoDe(v)(f); }, 0) > PARTE_ZIP_BYTES * 2) throw new Error('Não foi possível gravar o arquivo. Use o download foto a foto.');
        }
        const z = criaZipStore(async function (u8) { if (gravavel) await gravavel.write(u8); else partes.push(u8); });
        let daParte = 0;
        let naParte = 0;
        for (let k = 0; k < grupo.length; k++) {
          if (cancelado || minha !== geracao) throw new Error('Cancelado.');
          folhaMsg.textContent = 'Montando o ZIP. ' + sufixo + (k + 1) + ' de ' + grupo.length + ' (' + fmtBytes(somado) + ' no total). Deixe esta janela aberta.';
          let arq;
          try {
            arq = await buscaNaFila(grupo[k], v, minha, botao, contadas.has(grupo[k].id));
          } catch (e) {
            // Foto que saiu do álbum (404): as outras seguem.
            if (!e || !e.sumiu) throw e;
            sumidas++;
            barra.value = (feitas + sumidas) / total;
            continue;
          }
          contadas.add(grupo[k].id);
          naParte++;
          if (cancelado || minha !== geracao) throw new Error('Cancelado.');
          somado += arq.size;
          daParte += arq.size;
          if (daParte > teto) throw new Error('Esta parte passou do limite de ' + fmtBytes(teto) + '. Baixe foto a foto.');
          await z.adiciona(arq.name, new Uint8Array(await arq.arrayBuffer()));
          feitas++;
          barra.value = (feitas + sumidas) / total;
        }
        // Parte em que nada sobrou: não entrega um ZIP vazio.
        if (!naParte) {
          if (gravavel) { await gravavel.abort(); gravavel = null; }
          continue;
        }
        await z.fim();
        if (gravavel) { await gravavel.close(); gravavel = null; }
        else linkBlobZip(new Blob(partes, { type: 'application/zip' }), nomeDe(p));
        // Navegadores seguram vários downloads seguidos: um respiro entre as partes.
        if (!ZIP_COM_DISCO && p + 1 < pedacos.length) await new Promise(function (r) { setTimeout(r, 1200); });
      }
      ok = true;
    } catch (e) {
      // Folha fechada ou reaberta para outra foto: a mensagem é dela.
      if (minha !== geracao) return;
      const denovo = function () { baixaZip(todos, v, botao, contadas); };
      if (e && e.ocupado) mostraOcupado(denovo);
      else if (e && e.tentar) mostraTentar(e.message, denovo);
      else folhaMsg.textContent = (e && e.message) || 'Não foi possível montar o ZIP.';
    } finally {
      zipVivo = false;
      filaCancelada = false;
      cancelar.remove();
      barra.remove();
      if (gravavel) { try { await gravavel.abort(); } catch (e2) { /* já fechado */ } }
    }
    if (ok && minha === geracao) {
      let aParte = '';
      if (grandes.length) {
        const soma = { baixadas: 0, sumidas: 0 };
        folhaMsg.textContent = 'Baixando à parte o que não cabe no ZIP…';
        const r = await baixaNaFila(grandes, v, contadas, minha, botao, soma);
        if (minha !== geracao) return;
        const n = grandes.length;
        sumidas += soma.sumidas;
        aParte = r === true
          ? (soma.baixadas ? (soma.baixadas === 1 ? '1 vídeo grande demais para o ZIP foi baixado' : soma.baixadas + ' vídeos grandes demais para o ZIP foram baixados') + ' à parte.' : '')
          : (n === 1 ? '1 vídeo é grande demais para o ZIP' : n + ' vídeos são grandes demais para o ZIP') + ' e não terminou de baixar: abra o vídeo na galeria e baixe por lá.';
        if (!feitas && aParte) { folhaMsg.textContent = aParte; return; }
        aParte = aParte && ' ' + aParte;
      }
      if (!feitas) { folhaMsg.textContent = textoDasSumidas(0, sumidas); return; }
      folhaMsg.textContent = 'ZIP pronto: ' + feitas + ' arquivos, ' + fmtBytes(somado) + (pedacos.length > 1 ? ', em ' + pedacos.length + ' partes.' : '.') + (sumidas ? ' ' + naoEstao(sumidas) + '.' : '') + aParte;
      avisa('ZIP com ' + feitas + ' arquivos pronto');
    }
  }
  function linkBlobZip(blob, nome) {
    const url = URL.createObjectURL(blob);
    linkDireto(url, nome);
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  // A ÚNICA checagem de plataforma da página (de resto vale detectar recurso,
  // nunca modelo de aparelho). Aqui não dá: canShare({ files }) existe no
  // Android, no iOS e no desktop, e só o iOS tem o "Salvar imagem" que põe a
  // foto no Fotos. Safari e Chrome do iOS são ambos WebKit, e o iPadOS finge
  // ser um Mac (plataforma MacIntel) mas é o único "Mac" com tela de toque. O
  // userAgentData não ajuda: o WebKit não o tem. A regra de "não decidir por
  // aparelho" vale para a RESOLUÇÃO das imagens, que segue por pixels físicos.
  function ehIOS() {
    try {
      if (/iP(hone|ad|od)/.test(navigator.userAgent || '')) return true;
      return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    } catch (e) { return false; }
  }
  const IOS = ehIOS();
  function podeCompartilharArquivos(arquivos) {
    try { return typeof navigator.canShare === 'function' && navigator.canShare({ files: arquivos }); } catch (e) { return false; }
  }
  function aceitaArquivoDeTeste() {
    try { return podeCompartilharArquivos([new File(['x'], 'x.jpg', { type: 'image/jpeg' })]); } catch (e) { return false; }
  }
  // iOS 15+ com Web Share de arquivo: sem isso, só "Baixar arquivo".
  const salvaNoFotos = IOS && aceitaArquivoDeTeste();

  const folhaT = document.getElementById('g-folha-t');
  const folhaOps = document.getElementById('g-folha-ops');
  const folhaMsg = document.getElementById('g-folha-msg');
  /** @type {Element | null} */
  let focoAntes = null;
  let geracao = 0;

  // semConta (c=0): o pedido NÃO é um download para a contagem de baixadas —
  // o botão Compartilhar do visualizador, e a nova busca de um arquivo que o
  // iPhone recusou salvar no Fotos (a primeira busca dele já contou). O
  // servidor serve o mesmo arquivo; só não soma em "Fotos baixadas".
  function urlBaixar(f, v, semConta) {
    // f.cap (só na busca pelo rosto, que mistura eventos): o capítulo da foto.
    const cap = f.cap !== undefined ? f.cap : D.cap;
    return '/galeria/' + encodeURIComponent(D.slug) + (cap ? '/' + encodeURIComponent(cap) : '') + '/baixar/' + f.id + '?v=' + v + (semConta ? '&c=0' : '');
  }
  // ---- Fila de download (item 1g.4a) ----
  // O Google pode recusar o arquivo quando ele é muito baixado (o servidor
  // responde 503 "ocupado" com Retry-After; o limite por IP responde 429).
  // Nenhum erro cru: UMA espera (o Retry-After, ou FILA_ESPERA_PADRAO_S se não
  // vier; teto FILA_ESPERA_MAX_S) com contagem e Cancelar, e UMA tentativa a
  // mais. Se falhar de novo, a folha diz que o Google está ocupado e oferece
  // "Tentar de novo" à mão. Uma tentativa por vez nesta aba (filaViva).
  const FILA_ESPERA_PADRAO_S = 30;
  const FILA_ESPERA_MAX_S = 120;
  const MSG_OCUPADO = 'O Google está com muitos downloads agora.';
  let filaViva = false;
  let filaCancelada = false;
  function segundosDe(r) {
    const s = Number.parseInt(r.headers.get('Retry-After') || '', 10);
    return s > 0 ? Math.min(s, FILA_ESPERA_MAX_S) : FILA_ESPERA_PADRAO_S;
  }
  // Foto oculta ou apagada depois de a lista ser montada: não é erro do lote.
  function naoEstao(n) { return n === 1 ? '1 não está mais no álbum' : n + ' não estão mais no álbum'; }
  function textoDasSumidas(baixadas, sumidas) {
    if (!baixadas) return sumidas === 1 ? 'Esta foto não está mais no álbum.' : 'Nenhuma destas fotos está mais no álbum.';
    return (baixadas === 1 ? '1 baixada' : baixadas + ' baixadas') + '; ' + naoEstao(sumidas) + '.';
  }
  // Pergunta "está pronto?" sem baixar o arquivo (?p=1: o servidor pede só o
  // primeiro byte ao Drive e responde 204). Rede fora ou resposta estranha:
  // segue para o download direto, como antes da fila.
  async function sondaDownload(f, v) {
    let r;
    try { r = await fetch(urlBaixar(f, v, true) + '&p=1', { credentials: 'same-origin' }); } catch (e) { return { ok: true }; }
    if (r.status === 204 || r.status === 200) return { ok: true };
    if (r.status === 429 || r.status === 503) return { espera: segundosDe(r) };
    if (r.status === 404) return { sumiu: true };
    let msg = '';
    try { msg = (await r.json()).error || ''; } catch (e) { msg = ''; }
    return { erro: msg || 'Não foi possível baixar esta foto agora.' };
  }
  function rotuloDoBotao(botao, texto) {
    if (!botao) return;
    const forte = botao.querySelector('strong');
    const alvo = forte || botao;
    if (!botao.dataset.orig) botao.dataset.orig = alvo.textContent || '';
    alvo.textContent = texto === null ? botao.dataset.orig : texto;
    if (texto === null) delete botao.dataset.orig;
  }
  // m:ss, para a contagem ("0:20").
  function fmtEspera(s) { return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  // Espera s segundos mostrando a contagem no botão; a mensagem da folha (que
  // é aria-live) muda só no início e a cada 10 s, para o leitor de tela não
  // narrar cada segundo. Devolve false se cancelaram ou fecharam a janela.
  function esperaNaFila(s, minha, botao) {
    return new Promise(function (resolve) {
      const total = Math.ceil(s);
      let resta = total;
      const passo = function () {
        if (minha !== geracao || filaCancelada) { resolve(false); return; }
        if (resta <= 0) { resolve(true); return; }
        rotuloDoBotao(botao, 'Tentando de novo em ' + fmtEspera(resta) + '…');
        if (folhaMsg && (resta === total || resta % 10 === 0)) folhaMsg.textContent = MSG_OCUPADO + ' Tentando de novo em ' + fmtEspera(resta) + '…';
        resta--;
        setTimeout(passo, 1000);
      };
      passo();
    });
  }
  function botaoCancelarFila() {
    const c = document.createElement('button');
    c.type = 'button';
    c.className = 'g-btn';
    c.textContent = 'Cancelar';
    c.setAttribute('data-acao', 'cancela-fila');
    c.addEventListener('click', function () { filaCancelada = true; });
    return c;
  }
  // Erro de "ocupado" depois da segunda tentativa: quem chamou mostra
  // mostraOcupado() com o botão para tentar de novo.
  function ocupadoErro() {
    const e = /** @type {any} */ (new Error(MSG_OCUPADO + ' Tente de novo em alguns minutos.'));
    e.ocupado = true;
    return e;
  }
  // Folha com o aviso e um botão "Tentar de novo" (um toque manual; no ZIP, o
  // seletor de arquivo do sistema exige esse toque de qualquer forma).
  function mostraOcupado(tentar) {
    if (!folhaMsg || !folhaOps) return;
    mostraTentar(MSG_OCUPADO + ' Tente de novo em alguns minutos.', tentar);
  }
  // Erro que vale para todas as fotos (rede, servidor): para e deixa repetir.
  function mostraTentar(msg, tentar) {
    if (!folhaMsg || !folhaOps) return;
    folhaMsg.textContent = msg;
    const b = botaoAcao('Tentar de novo', true);
    b.setAttribute('data-acao', 'tenta-de-novo');
    b.addEventListener('click', function () { b.remove(); tentar(); });
    folhaOps.appendChild(b);
    b.focus();
  }
  // O mesmo para quem busca o arquivo na memória (iPhone, "Salvar no Fotos",
  // ZIP): 503/429 viram UMA espera e UMA nova tentativa; a segunda falha vira
  // ocupadoErro().
  async function buscaNaFila(f, v, minha, botao, semConta) {
    filaViva = true;
    filaCancelada = false;
    const cancelar = botaoCancelarFila();
    let mostrouCancelar = false;
    try {
      try {
        return await buscaArquivo(f, v, semConta);
      } catch (e) {
        if (!e || !e.espera) throw e;
        if (!mostrouCancelar && folhaOps) { folhaOps.appendChild(cancelar); mostrouCancelar = true; }
        if (!await esperaNaFila(e.espera, minha, botao)) throw new Error(minha !== geracao ? 'Cancelado.' : 'Cancelado. Toque para tentar de novo.');
      }
      try {
        return await buscaArquivo(f, v, semConta);
      } catch (e) {
        if (e && e.espera) throw ocupadoErro();
        throw e;
      }
    } finally {
      filaViva = false;
      rotuloDoBotao(botao, null);
      if (mostrouCancelar) cancelar.remove();
    }
  }
  // Baixa a lista, UM arquivo por vez: sonda; se estiver ocupado, UMA espera e
  // UMA nova sonda; se ainda estiver, devolve o índice da foto que ficou para
  // o chamador oferecer "Tentar de novo" a partir dela. Se estiver pronto,
  // dispara o download direto (o mesmo <a download> de sempre). Foto que saiu
  // do álbum (404) é pulada e contada em "soma". Devolve true se a lista
  // acabou, false se cancelaram, { k, erro } se um erro parou na foto k.
  async function baixaNaFila(lista, v, jaContadas, minha, botao, soma) {
    filaViva = true;
    filaCancelada = false;
    const cancelar = botaoCancelarFila();
    let mostrouCancelar = false;
    try {
      for (let k = 0; k < lista.length; k++) {
        const f = lista[k];
        let sumiu = false;
        for (let tentativa = 0; ; tentativa++) {
          if (minha !== geracao || filaCancelada) return false;
          const s = await sondaDownload(f, v);
          if (minha !== geracao || filaCancelada) return false;
          if (s.sumiu) { sumiu = true; break; }
          if (s.erro) return { k: k, erro: s.erro };
          if (s.ok) break;
          if (tentativa >= 1) return k;
          if (!mostrouCancelar && folhaOps) { folhaOps.appendChild(cancelar); mostrouCancelar = true; }
          if (!await esperaNaFila(s.espera, minha, botao)) return false;
        }
        rotuloDoBotao(botao, null);
        if (sumiu) { soma.sumidas++; continue; }
        soma.baixadas++;
        linkDireto(urlBaixar(f, v, !!jaContadas && jaContadas.has(f.id)), D.amigavel ? arquivoDe(f, v).nome : '');
        if (k + 1 < lista.length) await new Promise(function (r) { setTimeout(r, 700); });
      }
      return true;
    } finally {
      filaViva = false;
      rotuloDoBotao(botao, null);
      if (mostrouCancelar) cancelar.remove();
    }
  }

  // O que a versão entrega para a foto: nome e peso do arquivo (ou null).
  // Com "nomes amigáveis" o nome é o que o servidor vai pôr no arquivo.
  function nomeAmigavelDe(f, nome) {
    if (!D.amigavel || !f.cauda) return nome;
    const ext = extDoNome(nome);
    return D.amigavel[f.s] + f.cauda + (ext ? '.' + ext : '');
  }
  function arquivoDe(f, v) {
    const a = v === 'redes' ? f.redes : { nome: f.nome, bytes: f.bytes };
    return a ? { nome: nomeAmigavelDe(f, a.nome), bytes: a.bytes } : a;
  }
  function daVersao(lista, v) {
    return v === 'redes' ? lista.filter(function (f) { return !!f.redes; }) : lista;
  }
  function somaBytes(lista, v) {
    return lista.reduce(function (t, f) { const a = arquivoDe(f, v); return t + (a && a.bytes ? a.bytes : 0); }, 0);
  }
  function linkDireto(url, nome) {
    const a = document.createElement('a');
    a.href = url;
    a.download = nome || '';
    // Download passa pelo Worker (cota do Drive): nada de robô seguindo.
    a.rel = 'nofollow';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  const TIPOS = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', gif: 'image/gif', tif: 'image/tiff', tiff: 'image/tiff', mov: 'video/quicktime', mp4: 'video/mp4', m4v: 'video/mp4' };
  // "Salvar no Fotos" segura o arquivo INTEIRO na memória da aba do Safari:
  // vídeo acima disto só sai como "Baixar arquivo" (o download vai direto para
  // o disco, em fluxo).
  const VIDEO_FOTOS_MAX = 100e6;
  function erroQuePara(msg) {
    const e = /** @type {any} */ (new Error(msg));
    e.tentar = true;
    return e;
  }
  // Os bytes vêm como o servidor mandou; o nome é o do Drive (X-Nome-Arquivo).
  // O tipo só diz à folha do sistema que é imagem (se o Drive mandou
  // octet-stream, vale a extensão) — não toca em byte nenhum.
  async function buscaArquivo(f, v, semConta) {
    let r;
    try { r = await fetch(urlBaixar(f, v, semConta), { credentials: 'same-origin' }); } catch (e) { throw erroQuePara('Sem conexão. Confira a internet e tente de novo.'); }
    if (r.status === 429 || r.status === 503) {
      // Fila (item 1g): quem chamou decide se espera e tenta de novo.
      const e = /** @type {any} */ (new Error('Muita gente baixando esta foto agora. Tente de novo em alguns minutos.'));
      e.espera = segundosDe(r);
      throw e;
    }
    if (r.status === 404) {
      const e = /** @type {any} */ (new Error('Esta foto não está mais no álbum.'));
      e.sumiu = true;
      throw e;
    }
    if (!r.ok) {
      let msg = '';
      try { msg = (await r.json()).error || ''; } catch (e) { msg = ''; }
      throw erroQuePara(msg || 'O Google recusou a foto (' + r.status + ').');
    }
    const blob = await r.blob();
    let nome = '';
    try { nome = decodeURIComponent(r.headers.get('X-Nome-Arquivo') || ''); } catch (e) { nome = ''; }
    nome = nome || arquivoDe(f, v).nome;
    let tipo = blob.type;
    if (!tipo || (tipo.indexOf('image/') !== 0 && tipo.indexOf('video/') !== 0)) {
      const ext = (nome.match(/[.]([A-Za-z0-9]+)$/) || [])[1];
      tipo = (ext && TIPOS[ext.toLowerCase()]) || (f.video ? 'video/mp4' : 'image/jpeg');
    }
    return new File([blob], nome, { type: tipo });
  }

  function opcao(titulo, detalhe) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'g-op';
    const t = document.createElement('strong');
    t.textContent = titulo;
    const d = document.createElement('span');
    d.textContent = detalhe;
    b.appendChild(t);
    b.appendChild(d);
    return b;
  }
  function botaoAcao(texto, primario) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'g-btn' + (primario ? ' g-prim' : '');
    b.textContent = texto;
    return b;
  }

  // Texto de cada versão na folha. Nome e peso são os do arquivo que SERÁ
  // baixado; com várias fotos, "para redes" diz quantas têm a versão.
  function detalheDaVersao(lista, v) {
    const com = daVersao(lista, v);
    const total = somaBytes(com, v);
    if (lista.length === 1) {
      const f = lista[0];
      const a = arquivoDe(f, v);
      const dim = v === 'max' && f.w && !f.estimada && !f.video ? ' · ' + f.w + ' × ' + f.h + ' px' : '';
      return (v === 'redes' ? 'Da pasta do Instagram, qualidade original' : 'O arquivo original') + (f.semNome ? '' : ' · ' + a.nome) + dim + (a.bytes ? ' · ' + fmtBytes(a.bytes) : '');
    }
    if (v === 'redes') {
      const so = com.length === lista.length ? 'As ' + lista.length + ' fotos' : com.length + ' de ' + lista.length + ' fotos têm esta versão (as outras ficam de fora)';
      return so + ' · arquivos da pasta do Instagram, qualidade original' + (total ? ' · ' + fmtBytes(total) + ' no total' : '');
    }
    return 'Os arquivos originais, qualidade original' + (total ? ' · ' + fmtBytes(total) + ' no total' : '');
  }

  // Foto com uma versão só (sem a de redes, que é a única que pode faltar:
  // o tamanho máximo é o original e sempre existe), fora do iPhone e sem
  // Live Photo: não há o que escolher, então baixa direto e avisa embaixo
  // (4.8.0, pedido do dono). No iPhone a folha fica: é nela que se escolhe
  // entre "Salvar no Fotos" e "Baixar arquivo", e o iOS só abre a folha do
  // sistema dentro de um toque.
  function semEscolha(lista) {
    if (lista.length !== 1 || IOS) return false;
    const f = lista[0];
    return !f.redes && !f.live;
  }
  let diretoEmCurso = false;
  async function baixaDireto(f) {
    // Toque duplo durante a sonda, ou fila de outro download andando: um por vez.
    if (diretoEmCurso || filaViva || zipVivo) { avisa('Já há um download em andamento. Espere ele terminar.'); return; }
    diretoEmCurso = true;
    try {
      avisa('Download iniciado');
      const s = await sondaDownload(f, 'max');
      if (s.ok) { linkDireto(urlBaixar(f, 'max', false), D.amigavel ? arquivoDe(f, 'max').nome : ''); return; }
      if (s.sumiu) { avisa('Esta foto não está mais no álbum.'); return; }
      if (s.erro) { avisa(s.erro); return; }
      // Ocupado (429/503): a espera tem contagem e Cancelar, e isso mora na
      // folha. Abre a folha e já começa a fila por ela.
      abreFolha([f], true);
      const b = folhaOps && (folhaOps.querySelector('.g-op[data-v="max"]') || folhaOps.querySelector('.g-op'));
      if (b) /** @type {HTMLElement} */ (b).click();
    } finally {
      diretoEmCurso = false;
    }
  }

  // ---- "Baixar" do visor em um toque, tamanho máximo (02/12/2026) ----
  // Android e computador: o download direto do original (baixaDireto). iPhone
  // e iPad: o arquivo vem para a memória e a folha do sistema abre com ele
  // ("Salvar imagem" põe no Fotos). O iOS só abre a folha dentro de um toque:
  // se o arquivo demorou e o toque venceu, o próprio botão vira "Salvar no
  // Fotos" e o toque seguinte abre a folha. Ocupado (429/503): a janela com a
  // fila, como antes. O iPhone recusou: download comum (app Arquivos).
  let umToque = 0;
  /** @type {(() => void) | null} */
  let umToquePronto = null;
  /** @type {HTMLElement | null} */
  let umToqueBotao = null;
  /** @param {HTMLElement} botao @param {string} texto @param {string} estado */
  function rotuloGrande(botao, texto, estado) {
    const t = botao.querySelector('.g-bg-t');
    if (t) t.textContent = texto;
    botao.classList.toggle('g-bg-ocupado', estado === 'ocupado');
    botao.classList.toggle('g-bg-pronto', estado === 'pronto');
    if (estado === 'ocupado') botao.setAttribute('aria-busy', 'true'); else botao.removeAttribute('aria-busy');
  }
  // Trocou de foto ou fechou o visor: o que estava preparado fica para trás.
  function soltaUmToque() {
    umToque++;
    umToquePronto = null;
    if (umToqueBotao) rotuloGrande(umToqueBotao, 'Baixar', '');
    umToqueBotao = null;
  }
  /** @param {Foto} f @param {HTMLElement} botao */
  async function baixaUmToque(f, botao) {
    if (tiraDica) tiraDica();
    if (umToquePronto) { const g = umToquePronto; umToquePronto = null; g(); return; }
    const grande = f.video && f.bytes > VIDEO_FOTOS_MAX;
    if (!IOS || !salvaNoFotos || grande) { baixaDireto(f); return; }
    if (umToqueBotao || filaViva || diretoEmCurso) { avisa('Já há um download em andamento. Espere ele terminar.'); return; }
    const minha = ++umToque;
    umToqueBotao = botao;
    rotuloGrande(botao, 'Preparando…', 'ocupado');
    /** @type {File} */
    let arq;
    try {
      arq = await buscaArquivo(f, 'max');
    } catch (e) {
      if (minha !== umToque) return;
      soltaUmToque();
      if (e && e.espera) {
        abreFolha([f], true);
        const bloco = folhaOps && folhaOps.querySelector('.g-ver[data-v="max"]');
        const salvar = bloco && bloco.querySelector('.g-prim');
        if (salvar) /** @type {HTMLElement} */ (salvar).click();
        return;
      }
      avisa((e && e.message) || 'Não foi possível preparar a foto.');
      return;
    }
    if (minha !== umToque) return;
    let r = 'recusou';
    if (podeCompartilharArquivos([arq])) {
      r = await compartilhaLote([arq], function (acao, msg) {
        if (minha !== umToque) return;
        rotuloGrande(botao, 'Salvar no Fotos', 'pronto');
        avisa(msg || 'Pronto: toque em Salvar no Fotos');
        umToquePronto = function () { rotuloGrande(botao, 'Abrindo…', 'ocupado'); acao(); };
      });
    }
    if (minha !== umToque) return;
    soltaUmToque();
    if (r === 'ok') { avisa(f.video ? 'Vídeo enviado pelo menu do iPhone' : 'Foto enviada pelo menu do iPhone'); return; }
    // O arquivo já foi buscado (e contado): o download comum sai com c=0.
    linkDireto(urlBaixar(f, 'max', true), D.amigavel ? arquivoDe(f, 'max').nome : '');
    avisa('O iPhone não aceitou salvar direto no Fotos. Baixando como arquivo (app Arquivos).');
  }

  // Dica de uma vez só (02/12/2026): na primeira foto aberta neste aparelho,
  // um balão aponta o "Baixar". Some no toque, ao passar a foto, ao fechar ou
  // em 6 s. Sem armazenamento (aba anônima bloqueada), não aparece: mostrar
  // a cada abertura cansaria.
  const DICA_BAIXAR = 'g-dica-baixar';
  /** @type {(() => void) | null} */
  let tiraDica = null;
  function mostraDicaBaixar(pswp) {
    // No vídeo, o rodapé é dos controles (som, barra): a dica espera uma foto.
    const atual = pswp ? X.vistas[pswp.currIndex] : null;
    if (!atual || atual.video) return;
    try {
      if (localStorage.getItem(DICA_BAIXAR)) return;
      localStorage.setItem(DICA_BAIXAR, '1');
    } catch (e) { return; }
    if (!pswp || !pswp.element) return;
    const raiz = pswp.element;
    const d = document.createElement('div');
    d.className = 'g-dica-baixar';
    d.setAttribute('role', 'status');
    d.textContent = IOS && salvaNoFotos ? 'Toque em Baixar para salvar no Fotos, em qualidade máxima' : 'Toque em Baixar para ter a foto em qualidade máxima';
    raiz.appendChild(d);
    raiz.classList.add('g-com-dica');
    let saiu = false;
    const tira = function () {
      if (saiu) return;
      saiu = true;
      tiraDica = null;
      d.classList.add('sai');
      raiz.classList.remove('g-com-dica');
      setTimeout(function () { d.remove(); }, 220);
    };
    tiraDica = tira;
    setTimeout(tira, 6000);
    d.addEventListener('click', tira);
    pswp.on('change', tira);
    pswp.on('close', tira);
  }

  // Muitas fotos de uma vez: antes de começar, pergunta (na própria folha, não
  // window.confirm). O tamanho é o estimado do original; "Baixar" segue para a
  // escolha de versão e o modo do aparelho (ZIP, lotes no Fotos ou fila).
  function pedeConfirmacao(lista) {
    if (!folha || !folhaT || !folhaOps || !folhaMsg) return;
    encerraEspera();
    geracao++;
    if (folha.hidden) focoAntes = document.activeElement;
    const n = lista.length;
    const coisa = lista.some(function (f) { return f.video; }) ? 'arquivos' : 'fotos';
    const bytes = somaBytes(lista, 'max');
    folhaT.textContent = 'Baixar as ' + n + ' ' + coisa + '?';
    folhaMsg.textContent = '';
    folhaOps.replaceChildren();
    const p = document.createElement('p');
    p.className = 'g-conf';
    p.textContent = (bytes ? 'São cerca de ' + fmtBytes(bytes) + ' (tamanho total estimado). ' : '') + 'Pode demorar.';
    const linha = document.createElement('div');
    linha.className = 'g-conf-a';
    const nao = botaoAcao('Cancelar', false);
    nao.setAttribute('data-acao', 'conf-cancela');
    nao.addEventListener('click', function () { fechaFolha(); });
    const sim = botaoAcao('Baixar', true);
    sim.setAttribute('data-acao', 'conf-baixa');
    sim.addEventListener('click', function () { abreFolha(lista, false, true); });
    linha.appendChild(nao);
    linha.appendChild(sim);
    folhaOps.appendChild(p);
    folhaOps.appendChild(linha);
    mostraFolha(sim);
  }

  /** @param {any[]} lista @param {boolean} [comFolha] abre a folha mesmo sem escolha @param {boolean} [confirmada] a pessoa já confirmou o download em massa */
  function abreFolha(lista, comFolha, confirmada) {
    if (!folha || !folhaT || !folhaOps || !folhaMsg || !lista.length) return;
    if (!comFolha && semEscolha(lista)) { baixaDireto(lista[0]); return; }
    if (precisaConfirmar(lista.length) && !confirmada) { pedeConfirmacao(lista); return; }
    encerraEspera();
    geracao++;
    if (folha.hidden) focoAntes = document.activeElement;
    const soVideos = lista.every(function (f) { return f.video; });
    const temVideo = lista.some(function (f) { return f.video; });
    // Busca pelo rosto: só há o código do Drive (semNome), que não se mostra.
    folhaT.textContent = lista.length === 1 ? 'Baixar ' + (lista[0].semNome ? '1 foto' : semExt(arquivoDe(lista[0], 'max').nome)) : 'Baixar ' + lista.length + (temVideo ? ' arquivos' : ' fotos');
    folhaMsg.textContent = IOS && salvaNoFotos ? 'No iPhone: toque em Salvar no Fotos e, na janela que abrir, em Salvar ' + (soVideos ? 'vídeo' : 'imagem') + '.' : '';
    folhaOps.replaceChildren();
    const um = lista.length === 1 ? lista[0] : null;
    // "Para redes" só entra se ao menos uma foto da lista tem a versão.
    const versoes = daVersao(lista, 'redes').length ? [['redes', 'Para redes sociais'], ['max', 'Tamanho máximo']] : [['max', 'Tamanho máximo']];
    /** @type {HTMLElement | null} */
    let primeiro = null;
    // Os botões de ZIP (#248) vêm depois de tudo, para não mudar a ordem dos de sempre.
    const zips = [];
    versoes.forEach(function (par) {
      const v = par[0];
      const el = usaLotes(daVersao(lista, v)) ? blocoIOS(lista, v, par[1]) : blocoComum(lista, v, par[1]);
      folhaOps.appendChild(el.raiz);
      if (el.extra) zips.push(el.extra);
      if (!primeiro) primeiro = el.foco;
    });
    // Live Photo (item 1f): o vídeo de poucos segundos que acompanha a foto,
    // como arquivo à parte. Mesmo caminho do download de qualquer arquivo.
    if (um && um.live) {
      const lv = {
        id: um.live.id, w: 0, h: 0, nome: um.live.nome, bytes: um.live.bytes, redes: null, autor: um.autor, cauda: um.cauda,
        s: um.s, el: um.el, img: um.img, estimada: true, alt: um.alt, video: true, dur: 0, live: null,
      };
      const el = IOS ? blocoIOS([lv], 'max', 'Baixar vídeo do Live Photo') : blocoComum([lv], 'max', 'Baixar vídeo do Live Photo');
      folhaOps.appendChild(el.raiz);
    }
    zips.forEach(function (z) { folhaOps.appendChild(z); });
    mostraFolha(/** @type {HTMLElement} */ (primeiro));
  }

  function usaLotes(alvo) {
    return IOS || (alvo.length > CONFIRMA_ACIMA && modoDoAparelho() === 'compartilha-lotes');
  }

  // Android e computador: um botão por versão, o toque baixa. Computador com
  // mais de CONFIRMA_ACIMA fotos: o botão principal já é o ZIP (em partes, se
  // preciso) e o um a um fica logo abaixo.
  function blocoComum(lista, v, titulo) {
    const com = daVersao(lista, v);
    const muitas = precisaConfirmar(com.length);
    const zipa = noComputador() && com.length > 1;
    const b = opcao(zipa && muitas ? titulo + ', um por um' : titulo, detalheDaVersao(lista, v));
    b.dataset.v = v;
    b.addEventListener('click', function () { baixaComum(com, v, null, false, b); });
    if (!zipa) return { raiz: b, foco: b };
    const partes = partesDeZip(com, ZIP_COM_DISCO ? 'zip-disco' : 'zip-partes', pesoDe(v)).length;
    const quanto = partes > 1 ? 'Em ' + partes + ' partes, uma após a outra' : 'Um arquivo só';
    const z = opcao(muitas ? titulo + ' (ZIP)' : titulo + ' em um ZIP', quanto + ', sem perguntas do navegador · os mesmos arquivos, qualidade original');
    z.dataset.zip = '1';
    z.addEventListener('click', function () { baixaZip(com, v, z); });
    return muitas ? { raiz: z, foco: z, extra: b } : { raiz: b, foco: b, extra: z };
  }

  // iPhone e iPad: a versão com "Salvar no Fotos" (principal) e "Baixar
  // arquivo" (Arquivos).
  function blocoIOS(lista, v, titulo) {
    const raiz = document.createElement('div');
    raiz.className = 'g-ver';
    raiz.dataset.v = v;
    const t = document.createElement('div');
    t.className = 'g-ver-t';
    const st = document.createElement('strong');
    st.textContent = titulo;
    const sd = document.createElement('span');
    sd.textContent = detalheDaVersao(lista, v);
    t.appendChild(st);
    t.appendChild(sd);
    raiz.appendChild(t);
    const acoes = document.createElement('div');
    acoes.className = 'g-ver-a';
    const alvo = daVersao(lista, v);
    const grande = alvo.some(function (f) { return f.video && f.bytes > VIDEO_FOTOS_MAX; });
    // iPhone: Salvar no Fotos. Android (muitas fotos): Web Share com arquivos.
    const lotesOk = IOS ? salvaNoFotos : alvo.length > CONFIRMA_ACIMA && modoDoAparelho() === 'compartilha-lotes';
    const baixar = botaoAcao(IOS ? 'Baixar arquivo' : 'Baixar um por um', !lotesOk || grande);
    baixar.addEventListener('click', function () { baixaComum(alvo, v, null, false, baixar); });
    let foco = baixar;
    if (grande) {
      const aviso = document.createElement('span');
      aviso.textContent = 'Vídeo grande: baixe como arquivo (app Arquivos) e salve no Fotos de lá.';
      t.appendChild(aviso);
    }
    if (lotesOk && !grande) {
      const nLotes = lotesDeCompartilhar(alvo, pesoDe(v)).length;
      const rotulo = alvo.length > 1
        ? (IOS ? 'Salvar ' + alvo.length + ' fotos no Fotos' : 'Salvar ' + alvo.length + ' fotos') + (nLotes > 1 ? ' · ' + nLotes + ' lotes' : '')
        : 'Salvar no Fotos';
      const salvar = botaoAcao(rotulo, true);
      // Quando o arquivo está pronto, o próximo toque é de quem o espera (o
      // iOS só abre a folha dentro de um toque).
      /** @type {(() => void) | null} */
      let aoToque = null;
      salvar.addEventListener('click', function () {
        if (aoToque) { const f = aoToque; aoToque = null; f(); return; }
        salvarNoFotos(alvo, v, salvar, rotulo, function (f) { aoToque = f; });
      });
      acoes.appendChild(salvar);
      foco = salvar;
    }
    acoes.appendChild(baixar);
    raiz.appendChild(acoes);
    return { raiz: raiz, foco: foco };
  }

  // Reaberta por cima de si mesma, não empilha.
  function mostraFolha(primeiro) {
    if (!folha) return;
    if (folha.hidden) empilha({ g: 'folha' });
    folha.hidden = false;
    primeiro.focus();
  }

  // "Baixar tudo" (v3.7.2): pelo próprio site, a mesma fila do "Baixar"
  // da seleção (uma por vez, espera quando o Google segura, lotes no iPhone).
  // Com filtro ligado (um ano, um fotógrafo), o que está na tela.
  function abreFolhaTudo() {
    if (!folha || !folhaT || !folhaOps || !folhaMsg) return;
    encerraEspera();
    geracao++;
    if (folha.hidden) focoAntes = document.activeElement;
    folhaT.textContent = 'Baixar tudo';
    folhaMsg.textContent = '';
    folhaOps.replaceChildren();
    /** @type {HTMLElement | null} */
    let primeiro = null;
    const naTela = X.vistas.length ? X.vistas : fotos;
    if (naTela.length) {
      const filtrado = naTela.length !== fotos.length;
      const n = naTela.length;
      const b = opcao(filtrado ? 'Baixar as ' + n + ' da tela' : 'Baixar todas (' + n + ')', filtrado ? 'Só o que o filtro mostra · você escolhe o tamanho' : 'Uma por vez, pelo site · você escolhe o tamanho');
      b.addEventListener('click', function () { abreFolha(naTela.slice()); });
      folhaOps.appendChild(b);
      primeiro = b;
    }
    const nFav = favoritas().length;
    if (nFav) {
      const b = opcao('Baixar as favoritas (' + nFav + ')', 'Fica só neste aparelho · você escolhe o tamanho');
      b.addEventListener('click', function () { abreFolha(favoritas()); });
      folhaOps.appendChild(b);
      if (!primeiro) primeiro = b;
    }
    mostraFolha(primeiro || /** @type {HTMLElement} */ (folha.querySelector('[data-acao="fechar-folha"]')));
  }

  // Compartilhar a foto aberta (botão Compartilhar do visualizador, v4.4.0):
  // manda o LINK da foto (?foto=código), nunca o arquivo. O link abre direto
  // nela, com a prévia (imagem e título) no WhatsApp; o arquivo continua em
  // Baixar. Sem o menu do sistema, copia o link. Nada é baixado do servidor:
  // não gasta o limite de downloads nem espera o Google.
  async function compartilhaFoto(f) {
    const link = location.origin + enderecoDaFoto(f.id);
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: document.title, url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      avisa('Link copiado');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(link);
        avisa('Link copiado');
      } catch (e2) {
        avisa('Não foi possível compartilhar. Copie o endereço da página.');
      }
    }
  }

  /** @param {boolean} [peloVoltar] a entrada do histórico já saiu */
  function fechaFolha(peloVoltar) {
    if (!folha || folha.hidden) return;
    // Fechar a folha encerra a fila (geracao++). Sem aviso, quem fechou para
    // "esperar lá fora" achava que a foto ainda viria (#271): diz que parou e
    // como voltar, no aviso de baixo, que fica visível com a folha fechada.
    if (filaViva) avisa('Download cancelado ao fechar a janela. Toque em Baixar de novo para voltar à fila.');
    encerraEspera();
    geracao++;
    folha.hidden = true;
    if (!peloVoltar && noTopo('folha')) history.back();
    if (focoAntes && typeof (/** @type {HTMLElement} */ (focoAntes)).focus === 'function') (/** @type {HTMLElement} */ (focoAntes)).focus({ preventScroll: true });
  }

  // Download comum, um <a download> por arquivo, em fila (o navegador pede
  // permissão uma vez para vários). O nome vem do Content-Disposition do
  // servidor: o do Drive, exato. No iPhone é o "Baixar arquivo" (vai para o
  // app Arquivos).
  //
  // jaContadas: ids que já foram buscados (e contados) por buscaArquivo —
  // o iPhone recusou salvar no Fotos e o mesmo arquivo vem de novo como
  // download; esses saem com c=0 para a contagem não dobrar. manterAberta:
  // não fecha a folha sozinha (o texto que o chamador pôs nela precisa ser
  // lido — fechar em 900 ms o escondia).
  function baixaComum(lista, v, jaContadas, manterAberta, botao, soma) {
    if (!folhaMsg || !lista.length) return;
    // Já há uma fila andando nesta aba: uma tentativa por vez.
    if (filaViva || zipVivo) { folhaMsg.textContent = 'Já há um download em andamento. Espere ele terminar.'; return; }
    const minha = geracao;
    // Atravessa os "Tentar de novo": o aviso do fim conta o lote inteiro.
    const conta = soma || { baixadas: 0, sumidas: 0 };
    // v3.9.4: o toque responde NA HORA, embaixo (antes só depois da fila, no
    // topo) — sem resposta, a pessoa toca de novo e baixa duas vezes.
    avisa(lista.length > 1 ? 'Download de ' + lista.length + ' fotos iniciado' : 'Download iniciado');
    folhaMsg.textContent = lista.length > 1
      ? 'Baixando ' + lista.length + ' fotos. Se o navegador perguntar, permita vários downloads.'
      : 'Preparando o download…';
    baixaNaFila(lista, v, jaContadas, minha, botao, conta).then(function (saiu) {
      if (minha !== geracao) return;
      // Número: a foto de índice saiu ficou ocupada depois da segunda
      // tentativa; o resto da lista espera o botão "Tentar de novo".
      if (typeof saiu === 'number') {
        const resto = lista.slice(saiu);
        mostraOcupado(function () { baixaComum(resto, v, jaContadas, manterAberta, botao, conta); });
        return;
      }
      if (saiu && typeof saiu === 'object') {
        const resto = lista.slice(saiu.k);
        mostraTentar(saiu.erro, function () { baixaComum(resto, v, jaContadas, manterAberta, botao, conta); });
        return;
      }
      if (!saiu) {
        // Cancelou ou desistiu.
        if (filaCancelada && folhaMsg) folhaMsg.textContent = 'Cancelado.';
        return;
      }
      // Faltou foto: a folha fica aberta para a pessoa ler quantas.
      if (conta.sumidas) { if (folhaMsg) folhaMsg.textContent = textoDasSumidas(conta.baixadas, conta.sumidas); return; }
      if (folhaMsg && !manterAberta) folhaMsg.textContent = lista.length > 1
        ? 'Baixando ' + lista.length + ' fotos. Se o navegador perguntar, permita vários downloads.'
        : 'Download iniciado.';
      if (!manterAberta) setTimeout(function () { if (minha === geracao) fechaFolha(); }, lista.length > 1 ? 2500 : 900);
    });
  }

  // Lotes para a folha de compartilhar: ela segura os arquivos todos na
  // memória da aba, que no iPhone é pequena. Até LOTE_COMPARTILHAR_FOTOS (10)
  // fotos e LOTE_COMPARTILHAR_BYTES por vez (baixar-modo.js); o resto vem no
  // lote seguinte, com um toque (o iOS exige um por compartilhamento).
  function emLotes(lista, v) {
    return lotesDeCompartilhar(lista, pesoDe(v));
  }

  // Abre a folha do sistema com os arquivos. Logo depois de preparar, o toque
  // original já pode ter vencido (baixar 20 MB demora): tenta na hora e, se o
  // iOS recusar por falta de toque (NotAllowedError), pede UM toque no botão.
  // Devolve 'ok', 'recusou' (cai no download comum). Fechar a folha do sistema
  // sem escolher (AbortError) deixa o botão pronto para abrir de novo.
  function compartilhaLote(arquivos, pedeToque) {
    return new Promise(function (resolve) {
      const tenta = function (comToque) {
        let p;
        try { p = navigator.share({ files: arquivos }); } catch (e) { resolve('recusou'); return; }
        p.then(function () { resolve('ok'); }, function (e) {
          if (e && e.name === 'AbortError') { pedeToque(function () { tenta(true); }, 'Cancelado. Toque para abrir a janela de novo.'); return; }
          if (e && e.name === 'NotAllowedError' && !comToque) { pedeToque(function () { tenta(true); }, ''); return; }
          resolve('recusou');
        });
      };
      tenta(false);
    });
  }

  async function salvarNoFotos(lista, v, botao, rotulo, defineAoToque, soma, jaContadas) {
    if (!folhaMsg) return;
    const minha = geracao;
    const lotes = emLotes(lista, v);
    const conta = soma || { baixadas: 0, sumidas: 0 };
    const contadas = jaContadas || new Set();
    const sumiram = new Set();
    // Deste lote em diante, sem as que já saíram do álbum.
    const restoDe = function (i) { return lotes.slice(i).reduce(function (t, l) { return t.concat(l); }, []).filter(function (f) { return !sumiram.has(f.id); }); };
    botao.disabled = true;
    const barra = barraDeProgresso();
    const volta = function () { botao.disabled = false; botao.textContent = rotulo; barra.remove(); };
    for (let i = 0; i < lotes.length; i++) {
      const lote = lotes[i];
      const parte = lotes.length > 1 ? ' · lote ' + (i + 1) + ' de ' + lotes.length : '';
      barra.value = i / lotes.length;
      /** @type {File[]} */
      const arquivos = [];
      try {
        for (let k = 0; k < lote.length; k++) {
          if (minha !== geracao) return;
          folhaMsg.textContent = (lotes.length > 1 ? 'Lote ' + (i + 1) + ' de ' + lotes.length + ': preparando ' : 'Preparando ') + (k + 1) + ' de ' + lote.length + '…';
          try {
            arquivos.push(await buscaNaFila(lote[k], v, minha, botao, contadas.has(lote[k].id)));
            contadas.add(lote[k].id);
          } catch (e) {
            if (!e || !e.sumiu) throw e;
            sumiram.add(lote[k].id);
            conta.sumidas++;
          }
        }
      } catch (e) {
        volta();
        if (minha !== geracao) return;
        // O que falta (este lote e os seguintes) volta com o botão.
        const falta = restoDe(i);
        const denovo = function () { salvarNoFotos(falta, v, botao, rotulo, defineAoToque, conta, contadas); };
        if (e && e.ocupado) mostraOcupado(denovo);
        else if (e && e.tentar) mostraTentar(e.message, denovo);
        else folhaMsg.textContent = (e && e.message) || 'Não foi possível preparar a foto.';
        return;
      }
      if (minha !== geracao) return;
      if (!arquivos.length) continue;
      // O iOS conhece os tipos que aceita: se recusar estes arquivos, o
      // download comum (Arquivos) é o caminho que sobra.
      let r = 'recusou';
      if (podeCompartilharArquivos(arquivos)) {
        r = await compartilhaLote(arquivos, function (acao, msg) {
          if (minha !== geracao) return;
          botao.disabled = false;
          botao.textContent = arquivos.length > 1 ? 'Salvar ' + arquivos.length + (IOS ? ' imagens' : ' fotos') + parte : (IOS ? 'Salvar no Fotos' : 'Salvar foto');
          folhaMsg.textContent = msg || (IOS ? 'Pronto. Toque no botão e, na janela do iPhone, em Salvar imagem.' : 'Pronto. Toque no botão e escolha onde salvar.') + (lotes.length > 1 ? ' Depois, toque no botão de novo para o próximo lote.' : '');
          defineAoToque(function () { botao.disabled = true; acao(); });
          botao.focus();
        });
      }
      if (minha !== geracao) return;
      if (r !== 'ok') {
        volta();
        // O que já foi buscado (e contado) acima sai com c=0.
        // A folha fica aberta: a explicação abaixo é o que a pessoa precisa ler.
        baixaComum(restoDe(i), v, contadas, true, null, conta);
        folhaMsg.textContent = IOS ? 'O iPhone não aceitou salvar direto no Fotos. Baixando como arquivo (app Arquivos).' : 'O aparelho não aceitou compartilhar os arquivos. Baixando um por um.';
        return;
      }
      conta.baixadas += arquivos.length;
      if (i + 1 < lotes.length) botao.textContent = 'Preparando o lote ' + (i + 2) + ' de ' + lotes.length + '…';
    }
    volta();
    // Não diz "salvou": a pessoa pode ter escolhido WhatsApp ou AirDrop em vez
    // de "Salvar imagem", e a página não fica sabendo.
    const menu = IOS ? 'menu do iPhone' : 'menu de compartilhar';
    const enviadas = conta.baixadas > 1 ? conta.baixadas + ' fotos enviadas pelo ' + menu : 'Foto enviada pelo ' + menu;
    if (conta.sumidas) {
      folhaMsg.textContent = conta.baixadas ? enviadas + '; ' + naoEstao(conta.sumidas) + '.' : textoDasSumidas(0, conta.sumidas);
      return;
    }
    fechaFolha();
    avisa(enviadas);
  }
${APRESENTACAO_JS}
  X.dl = { abreFolha, abreFolhaTudo, compartilhaFoto, fechaFolha, baixaUmToque, soltaUmToque, mostraDicaBaixar, apresenta };
})();
`;

/** Os botões da folha (.g-btn): o mesmo da galeria, para a busca pelo rosto reaproveitar. */
export const BTN_CSS = `.g-btn{display:inline-flex;align-items:center;justify-content:center;gap:.4rem;font:inherit;font-size:.85rem;font-weight:500;min-height:44px;padding:.5rem 1rem;border-radius:999px;border:1px solid var(--border);background:var(--bg-card-2);color:var(--text);text-decoration:none;cursor:pointer;white-space:nowrap;transition:transform .12s cubic-bezier(.23,1,.32,1),border-color .12s}
.g-btn:active{transform:scale(.97)}
.g-btn[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}`;

/** O CSS da folha de baixar e do aviso flutuante (galeria e busca pelo rosto). */
export const FOLHA_CSS = `/* Folha de download: por cima do visualizador (o PhotoSwipe usa z-index 100000). */
.g-folha{position:fixed;inset:0;z-index:100010;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.55);opacity:1;transition:opacity .2s var(--sai),display .2s allow-discrete,overlay .2s allow-discrete}
.g-folha[hidden]{display:none;opacity:0;transition-duration:.14s}
@starting-style{ .g-folha{opacity:0} }
.g-folha-c{transition:transform .2s var(--sai),opacity .2s var(--sai);width:min(30rem,100%);background:var(--bg-card-2);color:var(--text);border-radius:16px 16px 0 0;padding:1.1rem 1.1rem calc(1.1rem + env(safe-area-inset-bottom));box-sizing:border-box;max-height:100vh;max-height:100dvh;overflow-y:auto;overscroll-behavior:contain;box-shadow:0 -10px 40px rgba(0,0,0,.4)}
.g-folha[hidden] .g-folha-c{transform:translateY(16px);opacity:0;transition-duration:.14s}
@starting-style{ .g-folha-c{transform:translateY(16px);opacity:0} }
@media (min-width:700px){ .g-folha{align-items:center} .g-folha-c{border-radius:16px} .g-folha[hidden] .g-folha-c{transform:scale(.96)} @starting-style{ .g-folha-c{transform:scale(.96);opacity:0} } }
.g-folha-t{font-weight:600;font-size:.95rem;margin-bottom:.8rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.g-op{display:flex;flex-direction:column;align-items:flex-start;gap:.15rem;width:100%;text-align:left;font:inherit;padding:.8rem .9rem;margin-bottom:.5rem;border-radius:10px;border:1px solid var(--border);background:var(--bg-page);color:var(--text);cursor:pointer}
.g-op{text-decoration:none;min-height:44px;transition:transform .12s cubic-bezier(.23,1,.32,1),border-color .12s}
.g-op:active{transform:scale(.985)}
@media (hover:hover){ .g-op:hover{border-color:var(--text-dim)} }
.g-op strong{font-size:.9rem;font-weight:600}
.g-op span{font-size:.76rem;color:var(--text-muted)}
.g-op.g-pronto{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
.g-op.g-pronto span{color:var(--accent-text);opacity:.8}
.g-op[disabled]{opacity:.6;cursor:progress}
/* iPhone/iPad: cada versão tem dois botões (Salvar no Fotos / Baixar arquivo). */
.g-ver{margin-bottom:.6rem;padding:.8rem .9rem;border-radius:10px;border:1px solid var(--border);background:var(--bg-page)}
.g-ver-t{display:flex;flex-direction:column;gap:.15rem;margin-bottom:.65rem}
.g-ver-t strong{font-size:.9rem;font-weight:600}
.g-ver-t span{font-size:.76rem;color:var(--text-muted);overflow-wrap:anywhere}
.g-ver-a{display:flex;flex-wrap:wrap;gap:.5rem}
.g-ver-a .g-btn{flex:1 1 9rem}
.g-ver-a .g-prim{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
.g-ver-a .g-btn[disabled]{opacity:.6;cursor:progress}
.g-conf{font-size:.95rem;line-height:1.45;margin:0 0 .9rem;color:var(--text)}
.g-conf-a{display:flex;gap:.6rem}
.g-conf-a .g-btn{flex:1 1 0;min-height:48px}
.g-conf-a .g-prim{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
.g-prog{display:block;width:100%;height:6px;margin:.2rem 0 .7rem;accent-color:var(--accent)}
.g-folha-msg{font-size:.8rem;color:var(--text-muted);min-height:1.2em;margin:.2rem 0 .6rem}
.g-folha-rod{display:flex;justify-content:space-between;align-items:center;gap:.5rem}
.g-folha-rod a{font-size:.78rem;color:var(--text-muted)}
.g-aviso-flut{position:fixed;left:16px;right:16px;width:fit-content;max-width:26rem;margin-inline:auto;text-align:center;text-wrap:balance;bottom:calc(84px + env(safe-area-inset-bottom));z-index:100020;background:#111;color:#f0ebe5;font-size:.82rem;padding:.55rem .9rem;border-radius:20px;box-shadow:0 6px 24px rgba(0,0,0,.35);pointer-events:none;opacity:0;transform:translateY(8px);transition:opacity .2s var(--sai),transform .2s var(--sai)}
.g-aviso-flut.on{opacity:1;transform:none}`;

/** Quanto o aviso flutuante fica na tela: cresce com o texto, porque 2,6 s não dão para ler uma frase. */
export const JS_TEMPO_DO_AVISO = 'function tempoDoAviso(t) { return 2600 + Math.max(0, String(t).length - 35) * 60; }';

/** A folha de baixar (a que a galeria-extra preenche) e o aviso flutuante. */
export const FOLHA_HTML = `<div class="g-folha" id="g-folha" hidden role="dialog" aria-modal="true" aria-labelledby="g-folha-t">
  <div class="g-folha-c">
    <p class="g-folha-t" id="g-folha-t">Baixar</p>
    <div id="g-folha-ops"></div>
    <p class="g-folha-msg" id="g-folha-msg" aria-live="polite"></p>
    <div class="g-folha-rod"><button type="button" class="g-btn" data-acao="fechar-folha">Fechar</button></div>
  </div>
</div>
  <div class="g-aviso-flut" id="g-aviso-flut" role="status" aria-live="polite"></div>`;

export const GALERIA_EXTRA_JS = scriptAsset('galeria-extra', SCRIPT_EXTRA);
