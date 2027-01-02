// O CSS do painel. `BASE` (cores, campos, foco, o aviso âmbar) vale também na tela de login.

import { fontFaceCSS } from '../html.js';

export const BASE = `
${fontFaceCSS()}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#0d0d0d;--bg2:#141414;--bg3:#1a1a1a;--border:#222;--borda-campo:#6a6a6a;--text:#f0ebe5;--text2:#999;--text3:#8a8a8a;--accent:#f0ebe5;--red:#c0392b;--red-texto:#e07070;--green:#27ae60;--verde-texto:#4a9a4a;--radius:10px}
body{font-family:'Inter',sans-serif;background:var(--bg);color:var(--text);min-height:100vh;-webkit-text-size-adjust:100%}
input,textarea,select,button{font-family:inherit;font-size:inherit}
button{cursor:pointer}
/* Sem o retângulo azul do toque (Android): cada botão tem o próprio estado. */
button,a,summary{-webkit-tap-highlight-color:transparent}
:focus-visible{outline:2px solid #c0a060;outline-offset:2px}
/* O atributo hidden esconde sempre. Sem isto, qualquer classe com display
   (inline-flex, grid) vence o [hidden] do navegador: o selo de Pedidos
   aparecia vazio — um círculo vermelho — com zero pendentes. */
[hidden]{display:none!important}
/* Campo em foco com o mesmo contorno, por cima dos outline:none de cada
   campo (só a borda mudava, de #222 para #3a3a3a: 1,7:1 sobre o fundo, menos
   que os 3:1 que o foco precisa). O !important é o que vence as regras com
   classe e os estilos em linha. */
input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #c0a060!important;outline-offset:1px}
/* O aviso âmbar (atenção que não é erro). Mora aqui, e não no CSS do login,
   porque o painel o usa também (o lembrete de backup, em Ajustes): uma regra,
   uma cor, dois lugares. */
.aviso{background:#1a1408;border:1px solid #3a2c10;color:#e0b870;font-size:.8rem;padding:.75rem 1rem;border-radius:8px;margin-bottom:1rem}
`;

export const PAINEL_CSS = `
    /* ================================================================
       Estrutura do painel (redesenho em blocos, out/2026)
       ----------------------------------------------------------------
       Uma <nav> só, com as seis seções. No computador (>= 900 px) ela
       mora numa barra lateral fixa; no celular, a MESMA nav vira uma barra
       de baixo, ao alcance do polegar, e a marca + "Ver site"/"Sair" ficam
       numa barra de cima. Nada é desenhado duas vezes no HTML: só o CSS
       muda de lugar — então não há dois botões "Sair" para manter.
       Dentro de cada seção, tudo é BLOCO (.bloco): um cartão com título,
       uma frase do que ele faz e os controles. Uma coisa por bloco.
       ================================================================ */
    .app{min-height:100vh}
    .lateral{position:sticky;top:0;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding:.75rem 1rem;padding-top:calc(.75rem + env(safe-area-inset-top));background:var(--bg);border-bottom:1px solid var(--border)}
    .marca{font-size:.85rem;font-weight:300;letter-spacing:.18em;text-transform:lowercase;color:var(--text2);white-space:nowrap}
    .marca strong{font-weight:600;color:var(--text)}
    .lateral-pe{display:flex;align-items:center;gap:.5rem}
    .lateral-pe form{margin:0}
    .versao{display:none;font-size:.7rem;color:var(--text3);text-align:center;font-variant-numeric:tabular-nums}
    .novidades{margin:.75rem 0 0 1.1rem;display:flex;flex-direction:column;gap:.5rem;font-size:.82rem;color:var(--text2);line-height:1.5;max-width:70ch}
    .novidades strong{color:var(--text);font-weight:600}
    .btn-sm{display:inline-flex;align-items:center;gap:.35rem;background:none;border:1px solid var(--border);color:var(--text2);padding:.45rem .875rem;border-radius:8px;font-size:.75rem;font-weight:500;text-decoration:none;transition:border-color .2s,color .2s}
    .btn-sm:hover{border-color:#444;color:var(--text)}
    /* navegação: barra de baixo no celular */
    .nav{position:fixed;left:0;right:0;bottom:0;z-index:30;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;background:rgba(13,13,13,.97);border-top:1px solid var(--border);padding:.35rem .25rem calc(.35rem + env(safe-area-inset-bottom))}
    .tab{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.2rem;min-height:52px;background:none;border:none;border-radius:10px;color:var(--text3);font-size:.68rem;font-weight:500;letter-spacing:.02em;transition:color .2s,background .2s}
    .tab[hidden]{display:none}
    .tab svg{width:20px;height:20px;flex-shrink:0}
    .tab.active{color:var(--text)}
    .tab.active svg{color:#c0a060}
    /* Só nas outras: no toque, a aba recém-tocada fica "em hover", e a cor do
       hover (mesma especificidade, depois no CSS) apagava o branco da ativa. */
    .tab:not(.active):hover{color:var(--text2)}
    .tab-badge{position:absolute;top:.25rem;left:calc(50% + 4px);display:inline-flex;align-items:center;justify-content:center;background:#c0392b;color:#fff;font-size:.6rem;font-weight:700;min-width:16px;height:16px;padding:0 4px;border-radius:8px}
    .conteudo{padding:1.25rem 1rem calc(88px + env(safe-area-inset-bottom));max-width:1100px}
    /* Tela estreita (320 px, ou letra grande): "Sair" encostava na borda e
       "Ver site" quebrava em duas linhas. */
    .lateral-pe .btn-sm{white-space:nowrap}
    @media(max-width:359px){.marca{letter-spacing:.04em;font-size:.8rem}.tab{font-size:.62rem;letter-spacing:0;white-space:nowrap}}
    /* computador: barra lateral */
    @media(min-width:900px){
      .app{display:grid;grid-template-columns:232px 1fr}
      .lateral{position:sticky;top:0;height:100vh;flex-direction:column;align-items:stretch;justify-content:flex-start;gap:1.5rem;padding:1.5rem 1rem;border-bottom:none;border-right:1px solid var(--border)}
      .marca{padding:0 .5rem}
      .nav{position:static;display:flex;flex-direction:column;gap:.25rem;background:none;border:none;padding:0}
      .tab{flex-direction:row;justify-content:flex-start;gap:.7rem;min-height:42px;padding:0 .75rem;font-size:.85rem}
      .tab.active{background:var(--bg3)}
      .tab-badge{position:static;margin-left:auto}
      .lateral-pe{margin-top:auto;flex-direction:column;align-items:stretch}
      .versao{display:block;order:3}
      .lateral-pe .btn-sm{justify-content:center;width:100%}
      .conteudo{padding:2rem 2.5rem 3rem}
    }
    /* seções */
    .panel{display:none}
    .panel.active{display:block}
    .secao-cabeca{display:flex;align-items:flex-end;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:1.25rem}
    .secao-cabeca h1{font-size:1.35rem;font-weight:600;letter-spacing:-.01em}
    .secao-sub{font-size:.8rem;color:var(--text3);margin-top:.2rem}
    .secao-passos{margin:.45rem 0 0;padding-left:1.1rem;line-height:1.55}
    .secao-passos li+li{margin-top:.2rem}
    .secao-ajuda summary,.ct-planilha summary{cursor:pointer;min-height:44px;display:inline-flex;align-items:center;font-size:.82rem;color:var(--text2)}
    /* O display flex tira a setinha do <summary>, e sem ela nada diz que abre. */
    .secao-ajuda summary::before,.ct-planilha summary::before,.ct-hist summary::before,#ocultas-fora summary::before{content:'▸';width:1.1rem;color:var(--text3)}
    .secao-ajuda[open] summary::before,.ct-planilha[open] summary::before,.ct-hist[open] summary::before,#ocultas-fora [open] summary::before{content:'▾'}
    #ocultas-fora .bloco-desc{margin-bottom:.75rem}
    .secao-ajuda .secao-passos{margin-top:0}
    .secao-acoes{display:flex;gap:.5rem;flex-wrap:wrap}
    /* blocos */
    .bloco{background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:1.25rem;margin-bottom:1rem}
    .bloco-cabeca{display:flex;align-items:flex-start;justify-content:space-between;gap:.75rem;margin-bottom:1rem}
    .bloco-cabeca .btn-sm{white-space:nowrap}
    .bloco h2,.bloco h3{font-size:.95rem;font-weight:600}
    .bloco-desc{font-size:.78rem;color:var(--text3);line-height:1.55;margin-top:.25rem;max-width:68ch}
    .bloco.sensivel{border-color:rgba(192,57,43,.55)}
    .bloco.sensivel h3{color:var(--red-texto)}
    .sensivel-aviso{display:inline-block;font-size:.75rem;font-weight:600;color:var(--red-texto);border:1px solid rgba(192,57,43,.5);border-radius:4px;padding:.15rem .45rem;margin-bottom:.6rem}
    .grupo{margin-bottom:2rem}
    .grupo-titulo{font-size:.85rem;font-weight:600;color:var(--text3);margin:0 0 .75rem .15rem}
    /* minmax(0,1fr), e não 1fr: um campo de texto dentro de uma linha flex
       não encolhe abaixo da largura "natural" dele, e numa coluna 1fr isso
       alargava o bloco além da tela do celular — o navegador então afastava a
       página inteira (zoom para fora) e a barra de baixo saía do lugar. */
    .grade-blocos{display:grid;gap:1rem;grid-template-columns:minmax(0,1fr)}
    .grade-blocos .bloco{margin-bottom:0;min-width:0}
    /* Os de dentro não têm margem: sem esta, o bloco depois da grade (em
       Métricas, "Projetos no período") encostava nela. */
    .grade-blocos + .bloco{margin-top:1rem}
    @media(min-width:900px){.grade-blocos{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
    .btn-add{display:inline-flex;align-items:center;gap:.4rem;background:var(--accent);color:#0a0a0a;border:none;padding:.6rem 1.1rem;border-radius:9px;font-size:.82rem;font-weight:600;transition:opacity .18s}
    .btn-add:hover{opacity:.85}
    /* contas: no celular, lançar vem primeiro; no computador, o formulário fica
       parado ao lado da lista, para conferir enquanto lança. */
    .ct-grade{display:grid;gap:1rem;grid-template-columns:minmax(0,1fr);margin-bottom:1rem}
    .ct-grade>.bloco,#ct-resumo{margin-bottom:0}
    .ct-form{display:grid;gap:0 .75rem;grid-template-columns:repeat(2,minmax(0,1fr));margin-top:1rem}
    .ct-larga{grid-column:1/-1}
    @media(max-width:359px){.ct-form{grid-template-columns:minmax(0,1fr)}}
    .ct-form .field>span,#tab-contas .bloco>.field>span{font-size:.75rem;color:var(--text2)}
    .ct-marca{display:flex;align-items:center;gap:.6rem;min-height:44px;font-size:.82rem;color:var(--text2)}
    .ct-form .secao-acoes{margin-top:.5rem}
    .ct-aviso{font-size:.8rem;line-height:1.5;color:var(--text2);margin-top:.75rem}
    .ct-aviso:empty{display:none}
    .ct-aviso.ok{color:#7ecf7e}
    .ct-aviso.err{color:var(--red-texto)}
    .ct-igual{font-size:.8rem;line-height:1.5;color:#e0b870;margin-bottom:.5rem}
    #tab-contas .bloco>.field{margin-top:1rem}
    #ct-resumo .resumo-num{font-size:1.2rem;white-space:nowrap}
    /* No celular os oito quadros viram linhas de um bloco só: ocupavam uma tela
       e meia entre o formulário e a lista. */
    @media(max-width:699px){
      #ct-resumo{display:block;background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:.4rem 1.25rem}
      #ct-resumo .resumo-card{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 1rem;background:none;border:0;border-radius:0;padding:.55rem 0}
      #ct-resumo .resumo-card+.resumo-card{border-top:1px solid var(--border)}
      #ct-resumo .resumo-num{grid-area:1/2/3/3;font-size:1rem}
      #ct-resumo .resumo-lab,#ct-resumo .resumo-delta{grid-column:1;margin:0}
    }
    @media(min-width:700px){#ct-resumo{grid-template-columns:repeat(4,minmax(0,1fr))}}
    @media(min-width:1100px){
      .ct-grade{grid-template-columns:350px minmax(0,1fr);align-items:start}
      #ct-resumo{grid-area:1/1/2/3}
      #ct-novo{grid-area:2/1;position:sticky;top:1rem}
      #ct-lancados{grid-area:2/2}
    }
    .ct-dia{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.1rem 1rem;margin-top:1.25rem;padding-bottom:.5rem;border-bottom:1px solid var(--border);font-size:.82rem}
    .bloco .ct-dia h3{font-size:.82rem}
    .ct-dia span{color:var(--text2);font-variant-numeric:tabular-nums}
    .ct-itens{list-style:none}
    .ct-itens li{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:0 .75rem;align-items:center;padding:.3rem 0;font-size:.85rem}
    .ct-itens li+li{border-top:1px solid var(--border)}
    .ct-bt{display:flex;flex-wrap:wrap;gap:.5rem}
    @media (max-width:600px){.ct-itens .ct-vir .ct-bt{grid-column:1/-1;padding:.25rem 0 .35rem}}
    .ct-itens b{font-weight:500;overflow-wrap:anywhere}
    .ct-itens .ct-v{font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right}
    .ct-itens .ct-v.entra{color:var(--verde-texto)}
    .ct-itens small{display:block;color:var(--text3);font-size:.75rem;font-weight:400;line-height:1.45;overflow-wrap:anywhere}
    .ct-planilha{border-top:1px solid var(--border);margin-top:1.25rem;padding-top:.25rem}
    .ct-hist summary,#ocultas-fora summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:.85rem}
    .ct-hist ol{padding-left:1.2rem;font-size:.78rem;color:var(--text3);line-height:1.7;overflow-wrap:anywhere}
    /* projetos: busca e filtros num bloco só */
    .filtros{display:grid;gap:.625rem;padding:1rem}
    @media(min-width:700px){.filtros{grid-template-columns:2fr 1fr;align-items:center}}
    .filtros input,.filtros select{width:100%;background:var(--bg);border:1px solid var(--borda-campo);color:var(--text);padding:.65rem .8rem;border-radius:9px;font-size:.85rem;outline:none;transition:border-color .2s;-webkit-appearance:none}
    .filtros-selects{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:.5rem}
    .filtros input:focus,.filtros select:focus{border-color:#9a9a9a}
    /* Faixa de chips que rola para o lado: a rolagem corta o que passa da
       caixa, e o contorno de foco passa 4 px do chip — daí os 4 px de recheio,
       devolvidos por uma margem negativa (nada sai do lugar). */
    .chips{grid-column:1 / -1;display:flex;gap:.4rem;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;padding:4px 4px calc(4px + .1rem);margin:-4px}
    .chips::-webkit-scrollbar{display:none}
    .chip{flex-shrink:0;min-height:40px;padding:0 .9rem;border-radius:999px;border:1px solid var(--border);background:none;color:var(--text2);font-size:.8rem;font-weight:500;transition:background .2s,color .2s,border-color .2s}
    .indice{margin-bottom:1rem}
    a.chip{display:inline-flex;align-items:center;text-decoration:none}
    /* A barra de cima do celular é fixa: sem isto, ela cobria o título do grupo. */
    .grupo-titulo{scroll-margin-top:5.5rem}
    .chip:hover{border-color:#3a3a3a;color:var(--text)}
    .chip[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:#0a0a0a}
    /* lista de projetos */
    .evt-list{display:flex;flex-direction:column;gap:.625rem}
    .evt-item{position:relative;display:grid;grid-template-columns:auto 1fr;gap:.75rem .9rem;align-items:center;background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:.85rem}
    .evt-item.com-check{grid-template-columns:auto auto 1fr}
    .evt-thumb,.evt-thumb-ph{width:64px;height:64px;border-radius:10px;object-fit:cover;background:var(--bg3);flex-shrink:0}
    .evt-thumb-ph{display:flex;align-items:center;justify-content:center;color:var(--text3)}
    .evt-info{min-width:0}
    .evt-name{font-size:.92rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .evt-meta{font-size:.72rem;color:var(--text3);margin-top:.15rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .evt-slug{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
    .evt-selos{display:flex;flex-wrap:wrap;gap:.3rem;margin-top:.45rem}
    .rosto-ind{margin-top:.4rem;font-size:.75rem;color:var(--text2,var(--text3));line-height:1.4}
    .rosto-ind[hidden]{display:none}
    .rosto-ind.pend::before{content:'';display:inline-block;width:.45rem;height:.45rem;border-radius:50%;background:var(--accent,#c9a96e);margin-right:.4rem;vertical-align:middle}
    #rosto-topo{margin:0;padding:.75rem 1.25rem 0;flex-shrink:0}
    .evt-item.hidden-evt .evt-name{color:var(--text3)}
    .evt-item.hidden-evt .evt-thumb{opacity:.5}
    .evt-actions{grid-column:1 / -1;display:flex;gap:.5rem;align-items:center}
    .act{display:inline-flex;align-items:center;justify-content:center;gap:.4rem;min-height:40px;padding:0 .9rem;background:none;border:1px solid var(--border);border-radius:9px;color:var(--text2);font-size:.8rem;font-weight:500;text-decoration:none;transition:border-color .2s,color .2s,background .2s}
    .act:hover{border-color:#3a3a3a;color:var(--text)}
    .act svg{width:15px;height:15px;flex-shrink:0}
    .act-edit{flex:1}
    .act-gal{flex:1}
    .act-mais{width:44px;padding:0;margin-left:auto}
    .act:disabled,.menu-item:disabled{opacity:.45;cursor:wait}
    /* botão só de ícone: fechar o formulário, remover foto da lista */
    .icon-btn{background:none;border:1px solid var(--border);color:var(--text3);width:36px;height:36px;border-radius:8px;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:border-color .2s,color .2s}
    .icon-btn:hover{border-color:#3a3a3a;color:var(--text)}
    .icon-btn.danger:hover{border-color:var(--red);color:var(--red)}
    @media(min-width:700px){
      .evt-item{grid-template-columns:auto 1fr auto}
      .evt-item.com-check{grid-template-columns:auto auto 1fr auto}
      .evt-actions{grid-column:auto}
      .act-edit,.act-gal{flex:none}
    }
    /* menu "Mais ações" do projeto: lista suspensa no computador, folha de
       baixo no celular (o polegar alcança e o texto cabe inteiro) */
    .mais{position:relative}
    .menu{position:absolute;right:0;top:calc(100% + 6px);z-index:40;min-width:230px;background:#171717;border:1px solid #2a2a2a;border-radius:12px;padding:.35rem;box-shadow:0 18px 40px rgba(0,0,0,.55)}
    .menu-item{text-decoration:none;display:flex;align-items:center;gap:.6rem;width:100%;min-height:42px;padding:0 .75rem;background:none;border:none;border-radius:8px;color:var(--text2);font-size:.85rem;text-align:left;text-decoration:none}
    .menu-item:hover,.menu-item:focus-visible{background:var(--bg3);color:var(--text)}
    .menu-item svg{width:16px;height:16px;flex-shrink:0}
    .menu-item.danger{color:var(--red-texto)}
    .menu-sep{height:1px;background:#262626;margin:.3rem .25rem}
    @media(max-width:699px){
      .menu{position:fixed;left:.5rem;right:.5rem;top:auto;bottom:calc(.5rem + env(safe-area-inset-bottom));min-width:0;border-radius:16px;padding:.5rem}
      .menu-item{min-height:48px;font-size:.92rem}
      .menu-fundo{position:fixed;inset:0;z-index:35;background:rgba(0,0,0,.55)}
      /* A barra de seleção no celular: cada par (select + botão) numa linha, sem passar da tela */
      .mass-apply{margin-left:0;width:100%}
      .mass-par{flex:1 1 100%}
      .mass-par select{flex:1;min-width:0}
    }
    @media(min-width:700px){.menu-fundo{display:none}}
    .metrics-nota{font-size:.75rem;color:var(--text3);line-height:1.5;margin:0;max-width:60ch}
    .metrics-resumo{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.75rem;margin-bottom:1rem}
    .resumo-card{background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:1rem}
    .resumo-num{font-size:1.5rem;font-weight:600;line-height:1.1}
    .resumo-lab{font-size:.78rem;color:var(--text3);margin-top:.3rem}
    .resumo-det{font-size:.75rem;color:var(--text2);margin-top:.25rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    /* ---- Métricas v2 (#215) ----------------------------------------------
       Cores dos gráficos: a paleta validada para o fundo dos blocos (#141414)
       — azul = Visitas, laranja = Abriram o Drive, verde-água = modos do
       portão. Contraste e separação para daltonismo conferidos com o
       validador da skill de dataviz (docs/PAINEL.md, "Métricas"). Texto NUNCA
       usa a cor da série: números e rótulos ficam na tinta do texto, e a
       marca colorida ao lado é que identifica a série. */
    /* Abas das métricas (Geral | Galeria): role=tablist, setas/Home/End. */
    .abas-met{display:flex;gap:.25rem;border-bottom:1px solid var(--border);margin:0 0 1rem;padding:4px 4px 0}
    .aba-met{flex:0 0 auto;min-height:44px;padding:0 1.1rem;background:none;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;color:var(--text2);font-size:.88rem;font-weight:500}
    .aba-met:hover{color:var(--text)}
    .aba-met[aria-selected="true"]{color:var(--text);border-bottom-color:var(--accent)}
    .metrics-resumo.galeria-resumo{margin-bottom:1rem}
    .cap-rank{display:flex;flex-direction:column;gap:.5rem;margin:.75rem 0 0;padding:0;list-style:none}
    .cap-item{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.3rem .75rem;align-items:center}
    .cap-nome{min-width:0;font-size:.86rem;font-weight:600;overflow-wrap:anywhere}
    .cap-num{font-size:.78rem;color:var(--text2);font-variant-numeric:tabular-nums;white-space:nowrap}
    .cap-item .barra-trilho{grid-column:1 / -1}
    .filtros-metricas{display:flex;flex-wrap:wrap;align-items:center;gap:.6rem;padding:.75rem}
    .filtros-metricas .chips{flex:0 1 auto}
    .filtros-metricas select{flex:1 1 200px;min-width:0;background:var(--bg);border:1px solid var(--borda-campo);color:var(--text);padding:.6rem .8rem;border-radius:9px;font-size:.85rem;outline:none;-webkit-appearance:none}
    .filtros-metricas select:focus{border-color:#9a9a9a}
    .metrics-atualizado{align-self:center;font-size:.72rem;color:var(--text3)}
    .resumo-delta{font-size:.72rem;color:var(--text2);margin-top:.35rem;line-height:1.4;font-variant-numeric:tabular-nums}
    .resumo-num{font-variant-numeric:tabular-nums}
    .bloco-acoes{display:flex;flex-wrap:wrap;gap:.5rem;justify-content:flex-end}
    .legenda{display:flex;flex-wrap:wrap;gap:.35rem 1.1rem;margin:0 0 .6rem;font-size:.78rem;color:var(--text2)}
    .legenda span{display:inline-flex;align-items:center;gap:.45rem}
    .legenda i{display:inline-block;width:18px;height:3px;border-radius:2px}
    .legenda b{color:var(--text);font-weight:600;font-variant-numeric:tabular-nums}
    /* pan-y: no celular, arrastar na vertical ainda rola a página; na
       horizontal, percorre os dias. */
    .grafico{position:relative;width:100%;min-width:0;touch-action:pan-y;-webkit-tap-highlight-color:transparent;outline:none;border-radius:8px}
    .grafico:focus-visible{box-shadow:0 0 0 2px #c0a060}
    .grafico svg{display:block;max-width:100%;height:auto}
    .grafico-vazio{display:flex;align-items:center;justify-content:center;min-height:180px;padding:1rem;text-align:center;font-size:.82rem;color:var(--text2);line-height:1.55;border:1px dashed #2c2c2a;border-radius:10px}
    .dica{position:absolute;top:0;left:0;z-index:5;pointer-events:none;background:#1f1f1e;border:1px solid #383835;border-radius:10px;padding:.5rem .7rem;font-size:.76rem;color:var(--text);box-shadow:0 10px 24px rgba(0,0,0,.5);white-space:nowrap}
    .dica-dia{color:var(--text2);margin-bottom:.3rem}
    .dica-linha{display:flex;align-items:center;gap:.45rem;line-height:1.6}
    .dica-linha i{display:inline-block;width:10px;height:10px;border-radius:3px;flex-shrink:0}
    .dica-linha b{margin-left:auto;padding-left:1rem;font-weight:600;font-variant-numeric:tabular-nums}
    .barras{display:flex;flex-direction:column;gap:.85rem;margin-top:1rem}
    .barra-rot{display:flex;justify-content:space-between;gap:.75rem;font-size:.8rem;color:var(--text2);margin-bottom:.35rem}
    .barra-rot b{color:var(--text);font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
    .barra-trilho{height:10px;background:var(--bg3);border-radius:4px;overflow:hidden}
    .barra-trilho i{display:block;height:100%;min-width:2px;border-radius:0 4px 4px 0}
    .chips + .ranking{margin-top:.75rem}
    .ranking{display:flex;flex-direction:column;gap:.35rem}
    .rank-item{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.4rem .75rem;align-items:center;width:100%;min-height:44px;text-align:left;background:none;border:1px solid transparent;border-radius:10px;padding:.6rem .65rem;color:var(--text);transition:background .2s,border-color .2s}
    .rank-item:hover{background:var(--bg3)}
    .rank-item[aria-pressed="true"]{border-color:#3987e5;background:rgba(57,135,229,.08)}
    .rank-nome{min-width:0;font-size:.86rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .rank-num{font-size:.75rem;color:var(--text2);font-variant-numeric:tabular-nums;white-space:nowrap}
    .rank-barra{grid-column:1 / -1;display:flex;align-items:center;gap:.75rem;min-width:0}
    .rank-barra .barra-trilho{flex:1;height:6px}
    .rank-barra svg{flex-shrink:0}
    .rank-resto{font-size:.75rem;color:var(--text3);margin:.5rem .65rem 0}
    .tabela-rolavel{max-height:360px;overflow:auto;-webkit-overflow-scrolling:touch;margin-top:.75rem;border:1px solid var(--border);border-radius:10px}
    .tabela-rolavel .metrics-table td,.tabela-rolavel .metrics-table th{padding:.5rem .75rem;font-variant-numeric:tabular-nums}
    .faixa-perf{font-size:.75rem;color:var(--text2)}
    .faixa-perf[data-faixa="bom"]{color:#7ccf8a}
    .faixa-perf[data-faixa="médio"]{color:#e0b84c}
    .faixa-perf[data-faixa="ruim"]{color:#ff8a80}
    .perf-erros-t{font-size:.85rem;margin:1.1rem 0 .4rem}
    .perf-erros{list-style:none;padding:0;margin:0}
    .perf-erros li{display:flex;justify-content:space-between;gap:1rem;padding:.45rem 0;border-bottom:1px solid var(--border);font-size:.8rem}
    .perf-erros code{overflow-wrap:anywhere;min-width:0}
    .perf-erros span{flex:none;color:var(--text2)}
    .tabela-rolavel .metrics-table tbody th{border-bottom-color:#161616}
    .tabela-rolavel .metrics-table tbody tr:last-child th{border-bottom:none}
    .tabela-rolavel .metrics-table thead th{position:sticky;top:0;background:var(--bg2)}
    .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
    /* Métricas no celular: os botões de um bloco descem para baixo do texto
       em vez de espremê-lo numa coluna; o número de cada projeto vai para a
       linha de baixo do nome (o nome inteiro importa mais); a tabela do total
       perde o endereço do projeto, que já está no nome. */
    #tab-metrics .bloco-cabeca{flex-wrap:wrap}
    #tab-metrics .bloco-cabeca > div:first-child{flex:1 1 240px;min-width:0}
    @media(max-width:599px){
      .rank-item{grid-template-columns:minmax(0,1fr)}
      .rank-num{white-space:normal}
      .metrics-table .slug-mini{display:none}
      #metrics-body .metrics-table td,#metrics-body .metrics-table th{padding-left:.5rem;padding-right:.5rem}
      #metrics-body .views-bar{left:.5rem}
    }
    /* status badge */
    .status-badge{display:inline-block;font-size:.72rem;font-weight:600;padding:.15rem .45rem;border-radius:3px;margin-left:.4rem;vertical-align:middle;border:1px solid currentColor;line-height:1.4}
    .st-em-edicao{color:#c8880a;background:rgba(200,136,10,.08)}
    .st-em-revisao{color:#4a8ac8;background:rgba(74,138,200,.08)}
    .st-entregue{color:var(--verde-texto);background:rgba(74,154,74,.08)}
    .st-arquivado{color:var(--text3);background:rgba(138,138,138,.08)}
    /* Lembrete de entrega (issue #139): não é um status de produção, é um
       aviso sobre um status — por isso é um badge à parte, não um 5º valor
       de EVENT_STATUSES. */
    .st-atrasado{color:var(--red-texto);background:rgba(224,112,112,.1)}
    /* Selos do card de projeto: o estado que antes só aparecia na cor de um
       ícone (estrela dourada, olho cortado) agora é escrito. */
    .evt-selos .status-badge{margin-left:0}
    .st-destaque{color:#c0a060;background:rgba(192,160,96,.1)}
    .st-oculto{color:#8a8a8a;background:rgba(138,138,138,.08)}
    .st-embreve{color:#6aa8e0;background:rgba(106,168,224,.08)}
    .st-acesso{color:#b48ad0;background:rgba(180,138,208,.08)}
    /* metrics table */
    .metrics-table{width:100%;border-collapse:collapse}
    .metrics-table th{text-align:left;font-size:.78rem;font-weight:500;color:var(--text3);padding:.5rem .75rem;border-bottom:1px solid var(--border)}
    .metrics-table td{padding:.75rem;border-bottom:1px solid #161616;font-size:.85rem}
    .metrics-table tr:last-child td{border-bottom:none}
    .views-badge{background:var(--bg3);padding:.2rem .6rem;border-radius:20px;font-size:.75rem;font-weight:500;color:var(--text2)}
    /* ajustes: os blocos usam .bloco; aqui só o que é deles */
    .bloco .field:last-of-type{margin-bottom:.75rem}
    /* Lembrete de backup: em dia, só texto; sem backup ou com mais de 30 dias,
       ganha o .aviso (BASE). A margem de baixo do aviso sai: o botão que vem
       depois já tem a dele. */
    .backup-ultimo{font-size:.8rem;color:var(--text2);margin-top:1rem}
    .backup-ultimo.aviso{margin-bottom:0}
    .arquivo{background:var(--bg);border:1px solid var(--border);color:var(--text);padding:.6rem .75rem;border-radius:9px;font-size:.82rem;width:100%}
    /* form overlay */
    .overlay{position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:100;display:none;align-items:flex-end;justify-content:center}
    @media(min-width:600px){.overlay{align-items:center}}
    .overlay.open{display:flex}
    .sheet{background:var(--bg);width:100%;max-width:680px;height:92vh;max-height:92vh;border-radius:16px 16px 0 0;display:flex;flex-direction:column;overflow:hidden}
    @media(min-width:600px){.sheet{border-radius:16px;height:88vh;max-height:88vh}}
    /* Celular: a edição é uma tela cheia (não uma folha flutuante); cabeçalho e
       abas ficam no topo, Salvar fica embaixo, ambos respeitando a área segura. */
    @media(max-width:599px){
      .sheet{height:100vh;height:100dvh;max-height:none;border-radius:0}
      .sheet-head{padding-top:calc(.75rem + env(safe-area-inset-top));padding-left:calc(1rem + env(safe-area-inset-left));padding-right:calc(1rem + env(safe-area-inset-right))}
      .sheet-body{padding:1rem;overflow-x:hidden;overscroll-behavior:contain}
      .sheet-foot{padding:.75rem 1rem calc(.75rem + env(safe-area-inset-bottom))}
      .sheet-foot button{min-height:48px}
    }
    .sheet-head{display:flex;align-items:center;justify-content:space-between;padding:1.25rem 1.25rem 1rem;border-bottom:1px solid var(--border);flex-shrink:0}
    /* O nome do projeto fica à vista em todas as abas; comprido, corta. */
    .sheet-head h2{font-size:.95rem;font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-right:.75rem}
    .sheet-body{flex:1;overflow-y:auto;padding:1.25rem;-webkit-overflow-scrolling:touch}
    .sheet-foot{padding:1rem 1.25rem;border-top:1px solid var(--border);display:flex;gap:.75rem;flex-shrink:0;position:sticky;bottom:0;background:var(--bg);z-index:1}
    /* Tela de edição do projeto: ações no topo, abas, painéis, barra de salvar
       fixa embaixo (.sheet-foot). No celular as abas rolam na horizontal. */
    .form-acoes{display:flex;gap:.4rem;flex-wrap:wrap;padding:.75rem 1.25rem;border-bottom:1px solid var(--border);flex-shrink:0}
    .form-acoes[hidden]{display:none}
    .form-acoes .btn-sm{min-height:36px}
    .form-acoes svg{width:14px;height:14px;flex-shrink:0}
    @media(max-width:599px){.form-acoes{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.form-acoes::-webkit-scrollbar{display:none}.form-acoes .btn-sm{flex-shrink:0;white-space:nowrap}}
    .bf-abas{display:flex;gap:.25rem;overflow-x:auto;scrollbar-width:none;padding:.4rem 1rem 0;border-bottom:1px solid var(--border);flex-shrink:0;-webkit-overflow-scrolling:touch}
    .bf-abas::-webkit-scrollbar{display:none}
    .ftab{flex-shrink:0;min-height:44px;padding:0 .9rem;background:none;border:none;border-bottom:2px solid transparent;color:var(--text3);font-size:.85rem;font-weight:500;white-space:nowrap;cursor:pointer;border-radius:8px 8px 0 0}
    .ftab:hover{color:var(--text2)}
    .ftab[aria-selected="true"]{color:var(--text);border-bottom-color:#c0a060}
    .ftab:focus-visible{outline:2px solid #c0a060;outline-offset:-2px}
    .bloco-form[hidden]{display:none}
    .bf-dica{font-size:.75rem;color:var(--text3);line-height:1.5;margin:0 0 1rem}
    .bf-resumo{font-size:.75rem;color:var(--text3);margin:0 0 .5rem;min-height:1em}
    .bf-resumo:empty{display:none}
    .bf-resumo-inline{font-size:.75rem;font-weight:400;color:var(--text3);margin-left:.4rem}
    .bf-sec{margin:1.5rem 0 0;padding-top:1.25rem;border-top:1px solid var(--border)}
    .bf-sec:first-of-type{margin-top:0}
    .bf-sec-tit{font-size:.9rem;font-weight:600;margin:0 0 .5rem}
    /* A seta e o 44 px são do celular; no computador o alvo pode ser menor. */
    /* Sem isto o navegador tira o texto fechado da árvore de acessibilidade, e
       o campo que o descreve só leria a primeira frase. Com display:none, quem
       é citado por aria-describedby continua lido. */
    .saiba:not([open])::details-content{content-visibility:visible}
    .saiba:not([open])>div{display:none}
    .saiba>summary{display:inline-flex;align-items:center;gap:.35rem;min-height:44px;cursor:pointer;list-style:none;color:var(--text2);border-radius:4px}
    .saiba>summary::-webkit-details-marker{display:none}
    .saiba>summary::before{content:'▸';display:inline-block;width:.8rem;color:var(--text3)}
    .saiba[open]>summary::before{content:'▾'}
    .saiba>summary:focus-visible{outline:2px solid #c0a060;outline-offset:2px}
    @media(min-width:900px){.saiba>summary{min-height:32px}}
    .avancado{border:1px solid var(--border);border-radius:12px;background:var(--bg2);margin:.5rem 0 1rem}
    .avancado>summary{display:flex;align-items:center;gap:.5rem;min-height:44px;padding:0 1rem;cursor:pointer;list-style:none;font-size:.85rem;font-weight:500;color:var(--text2);border-radius:12px}
    .avancado>summary::-webkit-details-marker{display:none}
    .avancado>summary::before{content:'';width:7px;height:7px;border-right:2px solid var(--text3);border-bottom:2px solid var(--text3);transform:rotate(-45deg);transition:transform .2s}
    .avancado[open]>summary::before{transform:rotate(45deg)}
    .avancado>summary:focus-visible{outline:2px solid #c0a060;outline-offset:-2px}
    .avancado>.field{margin:0 1rem 1.125rem}
    .avancado>summary+.field{margin-top:.25rem}
    @media(min-width:900px){.sheet{max-width:820px}}
    /* form fields */
    .field{display:flex;flex-direction:column;gap:.45rem;margin-bottom:1.125rem}
    .field label,.rotulo-campo{font-size:.8125rem;font-weight:500;color:var(--text3)}
    /* A dica dentro do rótulo — "(opcional)", "(só você vê)". Na cor do rótulo
       (era #555 fixo, 2,5:1 sobre o bloco); o que a separa é a caixa baixa. */
    .dica-rotulo{font-weight:400;text-transform:none;letter-spacing:.02em}
    .field label.toggle-label{font-size:.85rem;font-weight:400;letter-spacing:0;text-transform:none;color:var(--text)}
    .field input,.field textarea,.field select{width:100%;background:var(--bg2);border:1px solid var(--borda-campo);color:var(--text);padding:.8rem .875rem;border-radius:8px;font-size:.9rem;outline:none;transition:border-color .2s;-webkit-appearance:none}
    .field input:focus,.field textarea:focus{border-color:#9a9a9a}
    .field textarea{resize:vertical;min-height:100px;line-height:1.55}
    .field-hint{font-size:.7rem;color:var(--text3);line-height:1.5}
    .field-hint a{color:var(--text2);text-decoration:underline;text-underline-offset:2px}
    .slug-prefix{display:flex;align-items:center;background:var(--bg2);border:1px solid var(--border);border-radius:8px;overflow:hidden}
    .slug-prefix span{padding:.8rem 0 .8rem .875rem;color:var(--text3);font-size:.9rem;white-space:nowrap}
    .slug-prefix input{border:none;border-radius:0;padding-left:.3rem;background:transparent}
    /* O campo da URL mora na caixa com o prefixo, que corta o que passa da
       borda (overflow:hidden): o contorno de foco vai na caixa inteira. */
    .slug-prefix:focus-within{outline:2px solid #c0a060;outline-offset:1px}
    .slug-prefix input:focus-visible{outline:none!important}
    /* toggle */
    .toggle-row{display:flex;align-items:center;justify-content:space-between;gap:1rem}
    .toggle-label{font-size:.85rem;color:var(--text)}
    .toggle{position:relative;width:44px;height:26px;flex-shrink:0}
    .toggle input{opacity:0;width:0;height:0;position:absolute}
    .toggle-track{position:absolute;inset:0;background:var(--bg3);border-radius:13px;transition:background .2s;cursor:pointer}
    .toggle-track::after{content:'';position:absolute;width:20px;height:20px;border-radius:50%;background:#fff;top:3px;left:3px;transition:transform .2s}
    .toggle input:checked~.toggle-track{background:#4caf50}
    .toggle input:checked~.toggle-track::after{transform:translateX(18px)}
    /* O checkbox de verdade é invisível (opacity:0) e o contorno de foco some
       junto com ele: no teclado, o contorno vai no trilho. */
    .toggle input:focus-visible~.toggle-track{outline:2px solid #c0a060;outline-offset:2px}
    /* photo list */
    .photo-list{display:flex;flex-direction:column;gap:.5rem;margin-bottom:.625rem}
    .photo-row-inner{display:flex;align-items:center;gap:.5rem}
    .photo-num{display:grid;place-items:center;width:28px;height:44px;margin-left:-.35rem;flex-shrink:0;border:0;background:none;color:var(--text3);cursor:grab;touch-action:none;border-radius:6px}
    .photo-num:hover{color:var(--text)}
    .arrastando{opacity:.35}
    .sortable-drag{cursor:grabbing}
    .photo-row-inner input{flex:1;background:var(--bg2);border:1px solid var(--borda-campo);color:var(--text);padding:.65rem .75rem;border-radius:7px;font-size:.82rem;outline:none;transition:border-color .2s;min-width:0}
    .photo-row-inner input:focus{border-color:#9a9a9a}
    .photo-mini{width:36px;height:36px;border-radius:5px;object-fit:cover;flex-shrink:0;background:var(--bg3);display:none}
    .photo-badge{font-size:.65rem;font-weight:500;letter-spacing:.06em;color:#4a8a4a;background:#091409;border:1px solid #162016;padding:.2rem .5rem;border-radius:4px;display:inline-block;margin-top:.3rem;margin-left:1.5rem}
    .photo-oculta{color:#d9a441;background:#1a1305;border-color:#3a2b0c}
    .btn-add-photo{display:inline-flex;align-items:center;gap:.4rem;background:none;border:1px dashed var(--border);color:var(--text3);padding:.55rem 1rem;border-radius:7px;font-size:.78rem;font-weight:500;transition:border-color .2s,color .2s;margin-top:.25rem}
    .btn-add-photo:hover{border-color:#3a3a3a;color:var(--text2)}
    /* buttons */
    .btn-primary{flex:1;background:var(--accent);color:#0a0a0a;border:none;padding:.875rem;border-radius:9px;font-size:.875rem;font-weight:600;transition:opacity .18s}
    .btn-primary:hover{opacity:.88}
    .btn-secondary{flex:1;background:none;border:1px solid var(--border);color:var(--text2);padding:.875rem;border-radius:9px;font-size:.875rem;font-weight:500;transition:border-color .2s}
    .btn-secondary:hover{border-color:#3a3a3a}
    .btn-danger{background:none;border:1px solid var(--red);color:var(--red-texto);padding:.75rem 1.25rem;border-radius:8px;font-size:.8rem;font-weight:500;transition:background .2s}
    .btn-danger:hover{background:rgba(192,57,43,.1)}
    /* toast */
    .toast{position:fixed;bottom:calc(80px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%) translateY(20px);background:#1e1e1e;border:1px solid #2e2e2e;color:var(--text);padding:.7rem 1.25rem;border-radius:8px;font-size:.82rem;opacity:0;transition:opacity .25s,transform .25s;z-index:200;pointer-events:none;width:max-content;max-width:calc(100vw - 2rem);text-align:center;line-height:1.45}
    .toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
    @media(min-width:900px){.toast{bottom:1.5rem}}
    /* a tabela de métricas rola de lado dentro do bloco, em vez de vazar */
    .bloco-tabela{overflow-x:auto;padding:.5rem}
    .toast.ok{border-color:#1e3a1e;background:#0e1e0e;color:#7ecf7e}
    .toast.err{border-color:#3a1010;background:#180808;color:var(--red-texto)}
    /* empty */
    .empty{text-align:center;color:var(--text3);padding:3rem 0;font-size:.85rem}
    /* requests */
    .req-item{background:var(--bg2);border:1px solid var(--border);border-radius:9px;padding:1rem;margin-bottom:.625rem}
    .req-item.resolved{opacity:.45}
    .req-header{display:flex;align-items:flex-start;justify-content:space-between;gap:.75rem;margin-bottom:.5rem}
    .req-date{font-size:.68rem;color:var(--text3);white-space:nowrap;flex-shrink:0;text-align:right;line-height:1.5}
    .req-prazo.perto{color:var(--red-texto);font-weight:600}
    .req-body{font-size:.8rem;color:var(--text2);line-height:1.55;display:flex;flex-direction:column;gap:.2rem}
    .req-badge{display:inline-block;font-size:.75rem;font-weight:600;padding:.2rem .55rem;border-radius:4px;background:var(--bg3);color:var(--text3);margin-bottom:.4rem}
    .req-foto{display:flex;gap:.75rem;align-items:flex-start;margin-bottom:.5rem;font-size:.8rem;color:var(--text2);line-height:1.55}
    .req-foto img{width:80px;height:80px;object-fit:cover;border-radius:6px;background:var(--bg3);flex:none}
    .req-foto>div{display:flex;flex-direction:column;gap:.2rem;min-width:0;overflow-wrap:anywhere}
    .req-foto a,.req-body a{color:inherit}
    .req-prio{font-weight:600;color:var(--red-texto)}
    .req-acoes{display:flex;flex-wrap:wrap;gap:.5rem}
    .req-badge.prio{margin-left:.3rem;background:#2a0d0d;color:var(--red-texto);border:1px solid #4a1a1a}
    .req-badge.pending{background:#1a0e00;color:#c8880a;border:1px solid #2e1c00}
    /* Situação dos e-mails de um pedido. A falha era #b04040 em linha (3,2:1)
       — justo a linha que o dono precisa ler. */
    .req-mail{font-size:.7rem}
    .req-mail.ok{color:var(--verde-texto)}
    .req-mail.falhou{color:var(--red-texto)}
    .btn-resolve{background:none;border:1px solid var(--border);color:var(--text3);padding:.4rem .875rem;border-radius:6px;font-size:.72rem;font-weight:500;margin-top:.625rem;transition:border-color .2s,color .2s}
    .btn-resolve:hover{border-color:var(--green);color:var(--green)}
    .btn-resolve:disabled{opacity:.5;cursor:wait}
    .req-group{margin-bottom:1.75rem}
    .req-group-head{display:flex;align-items:center;flex-wrap:wrap;gap:.375rem;padding:.5rem 0;border-bottom:1px solid var(--border);margin-bottom:.75rem}
    .req-group-title{font-size:.85rem;font-weight:600}
    .req-group-slug{font-size:.7rem;color:var(--text3);font-family:monospace}
    .req-pending-badge{background:#1a0e00;color:#c8880a;border:1px solid #2e1c00;font-size:.62rem;font-weight:600;padding:.18rem .5rem;border-radius:4px;margin-left:auto}
    .req-resolved-toggle{background:none;border:none;cursor:pointer;font-size:.75rem;color:var(--text3);padding:.35rem 0;transition:color .2s;display:inline-flex;align-items:center;gap:.3rem;user-select:none;margin-bottom:.25rem}
    .req-resolved-toggle:hover{color:var(--text2)}
    /* field row */
    .field-row{display:grid;grid-template-columns:1fr 1fr;gap:.875rem}
    /* mass edit */
    .mass-bar{display:flex;align-items:center;gap:.75rem;flex-wrap:wrap;background:var(--bg2);border:1px solid var(--border);border-radius:9px;padding:.625rem .875rem;margin-bottom:1rem}
    .mass-selall{display:inline-flex;align-items:center;gap:.4rem;font-size:.78rem;color:var(--text2);cursor:pointer}
    .mass-selall input,.evt-check{width:17px;height:17px;accent-color:#c0a060;cursor:pointer;flex-shrink:0}
    #mass-count{font-size:.75rem;color:var(--text3)}
    .mass-apply{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin-left:auto}
    .mass-par{display:flex;gap:.5rem;align-items:center}
    .mass-apply select{background:var(--bg);border:1px solid var(--border);color:var(--text);padding:.45rem .6rem;border-radius:7px;font-size:.78rem;outline:none;-webkit-appearance:none}
    .evt-check-alvo{display:inline-flex;align-items:center;justify-content:center;cursor:pointer;margin-right:.25rem}
    /* category manager */
    .cat-list{display:flex;flex-wrap:wrap;gap:.5rem;margin-bottom:1.125rem}
    .cat-chip{display:inline-flex;align-items:center;gap:.4rem;background:var(--bg3);border:1px solid var(--border);border-radius:20px;padding:.35rem .4rem .35rem .8rem;font-size:.78rem;color:var(--text2)}
    .cat-chip button{background:none;border:none;color:var(--text3);width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:1rem;line-height:1;transition:background .2s,color .2s}
    .cat-chip button:hover{background:rgba(192,57,43,.15);color:var(--red)}
    .cat-empty{font-size:.78rem;color:var(--text3)}
    .cat-add{display:flex;gap:.5rem}
    .cat-add input{flex:1;min-width:0;background:var(--bg2);border:1px solid var(--borda-campo);color:var(--text);padding:.6rem .75rem;border-radius:7px;font-size:.82rem;outline:none}
    .cat-add input:focus{border-color:#9a9a9a}
    /* required marker */
    .req-star{color:var(--red-texto)}
    /* bigger cover preview */
    .photo-cover-preview{display:none;width:100%;height:72px;object-fit:cover;border-radius:7px;background:var(--bg3);margin-top:.4rem;margin-left:1.5rem;border:1px solid var(--border);max-width:calc(100% - 1.5rem)}
    /* inline spinner */
    .spinner{display:inline-block;width:13px;height:13px;border:2px solid rgba(10,10,10,.35);border-top-color:#0a0a0a;border-radius:50%;vertical-align:-2px;margin-right:.45rem;animation:spin .6s linear infinite}
    /* Em fundo escuro (as janelas de pastas e de QR): o mesmo indicador, claro. */
    .spinner-claro{border-color:rgba(240,235,229,.25);border-top-color:var(--text)}
    @keyframes spin{to{transform:rotate(360deg)}}
    /* metrics: sortable headers + inline bar */
    .metrics-table th.sortable{cursor:pointer;user-select:none}
    .metrics-table th.sortable:hover{color:var(--text2)}
    .sort-ind{font-size:.6rem;margin-left:.25rem;color:var(--text2)}
    .views-cell{position:relative}
    .views-bar{position:absolute;left:.75rem;top:50%;transform:translateY(-50%);height:60%;background:#3987e5;opacity:.22;border-radius:3px;z-index:0;pointer-events:none}
    .views-cell .views-badge{position:relative;z-index:1}
    /* export buttons group */
    .export-grid{display:flex;flex-wrap:wrap;gap:.5rem}
    /* QR code do projeto (#251) */
    .qr-sheet{max-width:440px}
    .qr-sheet .confirm-body{padding-bottom:.75rem}
    .qr-seletor{display:block;font-size:.78rem;color:var(--text2);margin:.75rem 0}
    .qr-seletor select{display:block;width:100%;margin-top:.35rem;background:var(--bg2);border:1px solid var(--border);color:var(--text);padding:.7rem .875rem;border-radius:8px;font-size:.875rem}
    .qr-tela{display:block;margin:.75rem auto;max-width:100%;height:auto;background:#fff;border-radius:8px}
    .qr-url{font-size:.75rem;color:var(--text3);overflow-wrap:anywhere;text-align:center}
    .qr-sheet .confirm-foot{flex-wrap:wrap}
    /* Aba Atalhos (v6.4.0) */
    .at-dominio{font-size:.75rem;font-weight:400;color:var(--text3);margin-left:.35rem}
    .at-sub{font-size:.75rem;font-weight:600;color:var(--text2);margin:1rem 0 .25rem}
    .at-lista{list-style:none;margin:0;padding:0}
    .at-lista li{display:flex;flex-wrap:wrap;align-items:baseline;gap:.15rem .6rem;padding:.4rem 0;border-top:1px solid var(--border)}
    .at-lista li:first-child{border-top:0}
    .at-lista a{color:var(--text);font-size:.85rem;text-decoration:underline;text-underline-offset:2px;display:inline-block;min-height:24px;padding:.15rem 0;overflow-wrap:anywhere}
    .at-dica{font-size:.75rem;color:var(--text3)}
    .at-acoes{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:1rem}
    .at-acoes .btn-sm svg{width:15px;height:15px}
    /* Escolher as capas do Drive (#217) */
    /* .confirm-sheet vem depois e fixa 400px: aqui a grade precisa de mais. */
    .confirm-sheet.ed-sheet{max-width:720px;height:calc(100dvh - 2rem)}
    .ed-sheet .confirm-body{flex:1;min-height:0}
    .ed-sheet select{width:100%;margin:.5rem 0}
    .ed-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:.4rem;margin-top:.5rem}
    .ed-foto{position:relative;aspect-ratio:1;padding:0;border:0;border-radius:6px;overflow:hidden;background:var(--border);cursor:pointer}
    .ed-foto img{width:100%;height:100%;object-fit:cover;display:block}
    .ed-foto[aria-pressed="true"]{outline:3px solid var(--accent);outline-offset:-3px}
    .ed-foto[aria-pressed="true"]::after{content:attr(data-n);position:absolute;top:.3rem;right:.3rem;min-width:1.5rem;height:1.5rem;line-height:1.5rem;border-radius:1rem;background:var(--accent);color:var(--bg);font-size:.8rem;font-weight:700;text-align:center}
    .ed-mais{margin-top:.75rem}
    /* Pastas e links do projeto (v6.4.0) */
    .pa-sheet{max-width:480px;max-height:calc(100dvh - 2rem);display:flex;flex-direction:column}
    .pa-sheet .confirm-body{overflow-y:auto;padding-bottom:.75rem}
    .pa-sec{font-size:.75rem;font-weight:600;color:var(--text2);margin:1rem 0 .35rem}
    .pa-lista,.pa-filhas{list-style:none;margin:0;padding:0}
    .pa-lista>li{padding:.4rem 0;border-top:1px solid var(--border)}
    .pa-lista>li:first-child{border-top:0}
    .pa-filhas{display:flex;flex-wrap:wrap;gap:.35rem .5rem;margin-top:.35rem;padding-left:1rem}
    .pa-sheet a{color:var(--text);font-size:.85rem;text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere;display:inline-block;min-height:24px;padding:.15rem 0}
    .pa-filhas a{font-size:.8rem;color:var(--text2)}
    .pa-nota{font-size:.75rem;color:var(--text3);margin-top:.35rem}
    .pa-falta{margin:.9rem 0 .35rem}
    .pa-google{margin-top:1rem;border-top:1px solid var(--border);padding-top:.35rem}
    .pa-google summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:.85rem;color:var(--text)}
    .pa-google summary::before{content:'▸';width:1.1rem;color:var(--text3)}
    .pa-google[open] summary::before{content:'▾'}
    .pa-google .pa-falta{margin-top:0;font-size:.8rem;line-height:1.55;color:var(--text2)}
    .pa-google .pa-falta a{font-size:inherit;display:inline;padding:0}
    .pa-endereco{display:flex;align-items:center;gap:.6rem}
    .confirm-sheet.ti-sheet{max-width:640px}
    .ti-sheet .confirm-foot{padding-top:1rem}
    #rp-form{margin-top:1rem}
    .ti-grupo{border:0;border-top:1px solid var(--border);margin:1rem 0 0;padding:.7rem 0 0;min-width:0}
    .ti-grupo legend{float:left;width:100%;font-size:.85rem;font-weight:600;color:var(--text);margin-bottom:.35rem}
    .ti-achado{clear:both;padding:.35rem 0 .6rem}
    .ti-achado label{display:flex;align-items:center;gap:.6rem;min-height:44px;font-size:.88rem;color:var(--text);cursor:pointer}
    .ti-achado input{width:20px;height:20px;flex:none;accent-color:#c0a060;color-scheme:dark}
    .ti-achado ul{list-style:none;margin:0;padding:0 0 0 calc(20px + .6rem);font-size:.8rem;line-height:1.55;color:var(--text2);overflow-wrap:anywhere}
    .ti-achado b{font-weight:500;color:var(--text)}
    .ti-achado summary{cursor:pointer;min-height:44px;display:flex;align-items:center;margin-left:calc(20px + .6rem);font-size:.8rem;color:var(--text2);text-decoration:underline;text-underline-offset:3px;list-style:none}
    .ti-achado summary::-webkit-details-marker{display:none}
    #ti-resposta .field{margin:.6rem 0 .75rem}
    #ti-resposta textarea{height:45vh}
    .pa-endereco code{flex:1;min-width:0;font-size:.72rem;overflow-wrap:anywhere;color:var(--text2)}
    .pa-alerta{font-size:.8rem;line-height:1.5;color:var(--red-texto);border:1px solid var(--red);border-radius:8px;padding:.6rem .75rem;margin:.5rem 0 0}
    /* confirm dialog */
    .confirm-sheet{background:var(--bg);width:100%;max-width:400px;border-radius:14px;border:1px solid var(--border);overflow:hidden;margin:0 1rem}
    .confirm-body{padding:1.5rem 1.5rem 1.25rem}
    .confirm-body h3{font-size:.95rem;font-weight:600;margin-bottom:.5rem}
    .confirm-body p{font-size:.82rem;color:var(--text2);line-height:1.55}
    .confirm-type-label{display:block;font-size:.78rem;color:var(--text2);margin-top:1rem}
    .confirm-type-label strong{color:var(--text)}
    .confirm-type-input{display:block;width:100%;margin-top:.5rem;background:var(--bg2);border:1px solid var(--borda-campo);color:var(--text);padding:.7rem .875rem;border-radius:8px;font-size:.875rem;outline:none;transition:border-color .2s}
    .confirm-type-input:focus{border-color:#9a9a9a}
    .confirm-foot{padding:0 1.5rem 1.5rem;display:flex;gap:.75rem;justify-content:flex-end}
    .confirm-foot button{padding:.7rem 1.25rem;border-radius:8px;font-size:.82rem;font-weight:500;border:1px solid var(--border);background:none;color:var(--text2);transition:border-color .2s,color .2s,background .2s}
    .confirm-foot .confirm-cancel:hover{border-color:#3a3a3a;color:var(--text)}
    .confirm-foot .confirm-ok{background:var(--accent);color:#0a0a0a;border-color:var(--accent);font-weight:600}
    .confirm-foot .confirm-ok:hover{opacity:.88}
    .confirm-foot .confirm-ok.danger{background:none;border-color:var(--red);color:var(--red-texto)}
    .confirm-foot .confirm-ok.danger:hover{background:rgba(192,57,43,.1)}
    .confirm-foot .confirm-ok:disabled{opacity:.4;cursor:not-allowed;pointer-events:none}
    /* Sem isto, o ícone do calendário saía preto sobre o fundo preto. */
    input[type=date],input[type=datetime-local]{color-scheme:dark}
    /* Todo seletor do painel tira a aparência do sistema, e a seta ia junto: o
       campo parecia caixa de texto. A seta é desenhada aqui, em dois triângulos,
       num lugar só; o !important vence o "background:" abreviado de cada regra
       (e dos estilos em linha), que apagaria a imagem. */
    select{-webkit-appearance:none!important;appearance:none!important;padding-right:2.1rem!important;text-overflow:ellipsis;background-image:linear-gradient(45deg,transparent 50%,var(--text2) 50%),linear-gradient(135deg,var(--text2) 50%,transparent 50%)!important;background-position:calc(100% - 18px) 50%,calc(100% - 13px) 50%!important;background-size:5px 5px!important;background-repeat:no-repeat!important}
    /* Celular (#220: "só pelo celular e sem zoom"):
       - campo com letra menor que 16 px faz o Safari do iPhone dar zoom ao
         tocar, e a tela fica torta até a pessoa desfazer com dois dedos. O
         !important vence os estilos em linha antigos de alguns selects;
       - alvo de toque de pelo menos 44 px (WCAG 2.5.5) em tudo que se toca. */
    @media(max-width:899px){
      input,select,textarea{font-size:16px!important}
    }
    @media(pointer:coarse){
      .btn-sm,.act,.chip,.menu-item,.btn-resolve,.btn-danger,.req-resolved-toggle,.confirm-foot button,.btn-add-photo{min-height:44px}
      input:not([type=checkbox]):not([type=radio]),select{min-height:44px}
      .icon-btn{width:44px;height:44px}
      /* O × de excluir categoria tem 20 × 20 no desenho; no toque, 44 × 44 —
         o chip cresce junto, e o recheio de cima e de baixo sai. */
      .cat-chip{padding:0 0 0 .8rem}
      .cat-chip button{width:44px;height:44px}
      .btn-sm{padding:0 1rem}
      /* Toque: o tamanho visível fica igual; só a área que recebe o toque vai a
         44 × 44. O trilho do toggle segue com 26 px, no meio dela; a margem
         negativa da caixa usa o recheio do card, e o título perde pouca largura. */
      .toggle{height:44px}
      .toggle-track{top:9px;bottom:9px}
      .evt-check-alvo{min-width:44px;min-height:44px;margin:0 -.25rem 0 -.6rem}
      .mass-selall{min-height:44px}
    }
    /* No celular o menu é uma folha, com itens de 48 px (a regra de
       max-width:699px lá em cima); o bloco de toque acima, que vem depois no
       CSS, os baixava para 44. */
    @media(pointer:coarse) and (max-width:699px){
      .menu-item{min-height:48px}
    }
    /* reduced motion */
    @media (prefers-reduced-motion: reduce){
      *,*::before,*::after{transition:none!important;animation-duration:.001ms!important;animation-iteration-count:1!important}
      .toast{transition:opacity .001ms!important}
      .spinner{animation:none!important;border-top-color:#0a0a0a;border-right-color:transparent}
      .spinner-claro{border-top-color:var(--text)!important}
    }
`;
