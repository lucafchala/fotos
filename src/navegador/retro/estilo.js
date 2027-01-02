// O CSS do tocador da retrospectiva. Entra na página junto com ele, no primeiro toque.
export const CSS = `.rt{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#000;color:#fff;overflow:hidden;font-family:inherit}
.rt:focus{outline:0}
.rt::backdrop{background:#000}
.rt-palco{position:absolute;inset:0;margin:auto;width:min(100vw,calc(100dvh*9/16));height:min(100dvh,calc(100vw*16/9));overflow:hidden;background:#0a0a0a;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:manipulation}
@media (min-width:700px){.rt-palco{border-radius:18px;height:min(94dvh,calc(100vw*16/9));width:min(100vw,calc(94dvh*9/16))}}
.rt-tela{display:block;width:100%;height:100%}
.rt-barras{position:absolute;z-index:3;left:10px;right:10px;top:max(10px,env(safe-area-inset-top));display:flex;gap:4px}
.rt-barras i{flex:1;height:3px;border-radius:2px;background:rgba(255,255,255,.38);overflow:hidden;box-shadow:0 0 2px rgba(0,0,0,.5)}
.rt-barras b{display:block;height:100%;width:100%;background:#fff;transform:scaleX(0);transform-origin:0 50%}
.rt button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.rt button:focus-visible{outline:3px solid #f9de4b;outline-offset:-3px}
.rt-ic{position:absolute;z-index:4;top:calc(max(10px,env(safe-area-inset-top)) + 8px);width:44px;height:44px;display:grid;place-items:center;filter:drop-shadow(0 1px 3px rgba(0,0,0,.7))}
.rt-ic svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2.25;stroke-linecap:round;stroke-linejoin:round}
.rt-x{right:4px}.rt-pausa{right:48px}.rt-som{right:92px}
/* Sobre o amarelo e o papel, o branco some. */
.rt-claro .rt-ic{color:#243580;filter:none}.rt-claro .rt-barras i{background:rgba(36,53,128,.28);box-shadow:none}.rt-claro .rt-barras b{background:#243580}
.rt-zona{position:absolute;z-index:2;top:0;bottom:0;width:34%}
.rt-antes{left:0}.rt-depois{right:0;width:66%}
.rt-fala{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.rt-espera{position:absolute;z-index:3;left:50%;top:50%;width:44px;height:44px;margin:-22px;border-radius:50%;border:4px solid rgba(255,255,255,.3);border-top-color:#f9de4b;animation:rt-gira .9s linear infinite}
@keyframes rt-gira{to{transform:rotate(1turn)}}
.rt-fim{position:absolute;z-index:5;left:0;right:0;bottom:0;padding:5rem 1.1rem max(1.1rem,env(safe-area-inset-bottom));display:grid;gap:.6rem;background:linear-gradient(180deg,rgba(10,10,10,0),#0a0a0a 4.4rem);animation:rt-sobe .45s cubic-bezier(.2,.8,.3,1)}
@keyframes rt-sobe{from{transform:translateY(40px);opacity:0}}
.rt .rt-b{min-height:50px;padding:.6rem 1rem;border-radius:999px;font-weight:700;font-size:1rem;line-height:1.25;text-align:center}
.rt .rt-b1{background:var(--rt-sol,#f9de4b);color:#141a33}
.rt .rt-b2{background:rgba(255,255,255,.14)}
.rt-linha{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:.6rem}
.rt .rt-linha .rt-b{font-size:.875rem;font-weight:600;padding:.5rem .4rem}
.rt-nota{margin:0;text-align:center;font-size:.8125rem;line-height:1.4;color:#cfc9c2}
.rt-prog{position:relative;overflow:hidden}
.rt-prog::before{content:"";position:absolute;inset:0;background:rgba(20,26,51,.22);transform-origin:0 50%;transform:scaleX(var(--p,0))}
.rt-prog span{position:relative}
.rt-escolhe{position:absolute;z-index:6;inset:0;background:#0a0a0a;display:flex;flex-direction:column}
.rt-escolhe h2{margin:0;padding:calc(max(14px,env(safe-area-inset-top)) + 6px) 60px 0 1.1rem;font-size:1.25rem}
.rt-escolhe p{margin:.3rem 1.1rem .8rem;font-size:.875rem;color:#cfc9c2}
.rt-grade{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:0 1.1rem 1rem;align-content:start;overscroll-behavior:contain}
.rt .rt-opc{position:relative;padding:0;aspect-ratio:3/4;border-radius:8px;overflow:hidden;background:#1d1d1d}
.rt-opc img{width:100%;height:100%;object-fit:cover;display:block}
.rt-opc span{position:absolute;left:0;right:0;bottom:0;padding:1.2rem .4rem .35rem;font-size:.6875rem;line-height:1.25;text-align:left;background:linear-gradient(transparent,rgba(0,0,0,.82))}
.rt .rt-escolhe .rt-b{margin:0 1.1rem max(1.1rem,env(safe-area-inset-bottom))}
@media (prefers-reduced-motion:reduce){.rt-fim{animation:none}}`;
