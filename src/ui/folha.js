// A folha de baixar e o aviso flutuante: o HTML e o CSS que a galeria, o índice do álbum e a
// busca pelo rosto põem na página. Quem a faz funcionar é galeria-js-extra.js.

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
