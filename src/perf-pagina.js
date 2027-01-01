// O script que mede a velocidade na página e manda o resumo (`/api/perf`).

import { noteDegraded } from './degradacao.js';
import { escape } from './html.js';

// Percentual de visitas que enviam o beacon de performance. Cada envio custa
// uma requisição de Worker (cota gratuita: 100 mil/dia), então amostramos: 10%
// já dá volume de sobra para medir tendência sem competir com o tráfego real.
const PERF_SAMPLE_RATE = 0.1;

// Limites do relato de erros de JavaScript que viaja no beacon de performance.
// Os dois lados usam os mesmos números: o cliente já entrega aparado, o
// servidor aplica de novo porque o corpo pode ser forjado.
export const PERF_ERR_MAX = 3;
export const PERF_ERR_LEN = 200;

// Deixa de uma mensagem de erro só o que ajuda a achar o defeito: sem URL
// (com o caminho e a query que ela carrega), sem e-mail, sem token comprido
// (slug de pedido, id do Drive, sessão) e sem quebra de linha. Mensagem de erro
// do browser cita valores da página, e a página do evento tem nome de cliente
// e id de pasta — nada disso deve parar num log.
//
// CÓPIA: perfBootScript() repete esta função à mão dentro do script emitido (o
// browser não importa nada de fora do template literal). tests/perf-beacon.test.js
// extrai a cópia do texto do script e compara as saídas.
/** @param {unknown} v */
export function limparMensagemErro(v) {
  return String(v == null ? '' : v)
    .slice(0, 2000)
    .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s)'"]*/gi, '<url>')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '<email>')
    .replace(/\?[^\s)'"]+/g, '?')
    .replace(/[A-Za-z0-9_-]{24,}/g, '<tok>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, PERF_ERR_LEN);
}

// Depois de quanto tempo o esqueleto passa a DIZER que está esperando.
//
// O par com o atraso de 600 ms do CSS (`.thumb.loading::after`): abaixo dele
// não se mostra nada, porque anunciar uma espera curta é o que a faz ser
// percebida. Acima de 4 s a espera já é evidente, e aí o silêncio é que
// incomoda — o rótulo troca "um retângulo cinza pulsando" por "isto está
// carregando". Só vale para miniatura visível na hora em que o timer dispara:
// marcar as de baixo da dobra faria o visitante rolar até um "carregando…"
// que na verdade nem tinha começado a baixar.
const IMG_SLOW_MS = 4000;

// Script no <head>: precisa existir antes das <img> serem parseadas, senão
// uma imagem já em cache assenta antes dos listeners existirem e o shimmer
// gira para sempre. Duração vem de Resource Timing do próprio browser —
// cross-origin (fotos são do Google) zera os tempos detalhados sem
// Timing-Allow-Origin, mas `duration` continua exposto.
//
// A galeria NÃO carrega mais `onload=`/`onerror=` por <img>. Dois motivos:
// `load` e `error` não borbulham, mas CAPTURAM, então um par de listeners no
// documento cobre toda foto que existir — inclusive as que entram depois — e
// handler inline é justamente o que a CSP estrita (a aplicada, #126) não
// executa. O `<picture>` do
// `srcset` também obrigava: com ele o pai da <img> passa a ser o <picture>,
// não o `.thumb`, e por isso imgSettled sobe por `closest('.thumb')`.
//
// EM `document`, NÃO EM `window` — e isto não é preferência de estilo. Medido
// no Chromium: com o listener na window, `load` de <img> chega ZERO vezes
// (`error` chega, porque erro de recurso também é disparado na window como
// ErrorEvent). No document, os dois chegam. A versão errada não falha
// barulhento: a varredura de `img.complete` do DOMContentLoaded ainda assenta
// as fotos que chegaram cedo, então a galeria parece funcionar e só as fotos
// mais lentas — exatamente as que precisam do esqueleto — giram para sempre.
//
// A varredura de `img.complete` no DOMContentLoaded é cinto de segurança: hoje
// nada escapa (o bloco está no <head>), e ela existe para o dia em que alguém
// mover isto para o fim do <body> sem perceber o acoplamento.
//
// A capa que falhou na rota /f/ (Worker, KV ou R2 com problema, #137) volta ao
// lh3 antes de contar como erro: só a segunda falha deixa o cartão sem foto. A
// que carrega depois de uma falha limpa a marca: no destaque são duas imagens no
// mesmo cartão, e a varredura pode ver a falha antes do evento de erro.
//
// Um beacon por visita (visibilitychange), não por imagem — evitaria repetir
// o mesmo problema de cota que descartou o cache via Worker.
//
// NONCE OBRIGATÓRIO. A versão anterior omitia o atributo quando o argumento
// vinha vazio (`<script${nonce ? …}>`), o que produzia um bloco inline que a
// política estrita bloqueia — e a invariante da CI não pegaria, porque ela
// lê o TEXTO da marcação e ali o `nonce=` aparece dentro do ternário. Ou seja:
// um <script> sem nonce que passa por um gate cujo nome é "todo <script>
// carrega nonce". (Quem pega é tests/rendered-pages.test.js, que confere a
// página RENDERIZADA.)
//
// Hoje os dois chamadores sempre passam o nonce da requisição, então isto
// nunca acontece — e é exatamente por isso que a hora de fechar é agora, antes
// de existir um terceiro chamador que esqueça. Devolver string vazia (em vez
// de lançar) mantém a decisão do arquivo: telemetria não derruba página.
/**
 * @param {string} page
 * @param {boolean} enabled
 * @param {string} nonce nonce da requisição — sem ele o script não é emitido
 */
export function perfBootScript(page, enabled, nonce = '') {
  if (!nonce) {
    // Mensagem sem a palavra literal com sinal de menor: a invariante da CI
    // varre o texto do arquivo e não distingue string de marcação emitida —
    // escrever a tag aqui reprovaria o gate com a própria explicação dele.
    noteDegraded(
      'script de performance não emitido',
      'perfBootScript() foi chamado sem nonce; a página perde o shimmer e o beacon, mas não ganha um bloco inline que a CSP estrita bloquearia'
    );
    return '';
  }
  return `<script nonce="${escape(nonce)}">(function(){
  var busy=function(el,on){if(!el)return;if(on)el.setAttribute('aria-busy','true');else el.removeAttribute('aria-busy');};
  window.imgSettled=function(img,ok){var p=img&&img.closest?img.closest('.thumb'):null;if(!p)return;p.classList.remove('loading','slow');busy(p,false);p.classList.toggle('failed',!ok);if(img.style)img.style.opacity=ok?'':'0';};
  function lh3(t){var m=/[/]f[/]([A-Za-z0-9_-]+)[/]([0-9]+)(j?)[?]k=/.exec(t.currentSrc||t.src||''),p=t.parentNode,s,i;if(!m)return false;
    t.removeAttribute('srcset');if(p&&p.nodeName==='PICTURE'){s=p.querySelectorAll('source');for(i=0;i<s.length;i++)p.removeChild(s[i]);}
    t.src='https://lh3.googleusercontent.com/d/'+m[1]+'=w'+m[2]+(m[3]?'':'-rw');return true;}
  function settle(e){var t=e.target;if(!t||t.tagName!=='IMG'||!t.closest||!t.closest('.thumb,.dq-cartao'))return;if(e.type==='error'&&lh3(t))return;window.imgSettled(t,e.type==='load');}
  document.addEventListener('load',settle,true);
  document.addEventListener('error',settle,true);
  addEventListener('DOMContentLoaded',function(){
    var pend=document.querySelectorAll('.thumb.loading img'),i;
    for(i=0;i<pend.length;i++){if(pend[i].complete&&(pend[i].naturalWidth>0||!lh3(pend[i])))window.imgSettled(pend[i],pend[i].naturalWidth>0);}
    setTimeout(function(){
      var still=document.querySelectorAll('.thumb.loading'),vis=[],k,r;
      for(k=0;k<still.length;k++){r=still[k].getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight)vis.push(still[k]);}
      for(k=0;k<vis.length;k++)vis[k].classList.add('slow');
    },${IMG_SLOW_MS});
  });
  window.perfMark=function(k,v){var m=window.__perf;if(m&&k in m.marks)m.marks[k]=v;};
  window.perfCount=function(k){var m=window.__perf;if(m&&typeof m.marks[k]==='number')m.marks[k]++;};
${enabled ? `  if(Math.random()>=${PERF_SAMPLE_RATE})return;
  var m={page:${JSON.stringify(page)},marks:{filterMs:null,navCount:0}};
  window.__perf=m;
  function pct(a,q){if(!a.length)return null;var s=a.slice().sort(function(x,y){return x-y;});return Math.round(s[Math.min(s.length-1,Math.floor(s.length*q))]);}
  var obs=[],cls=0,cws=0,cwf=0,cwl=0,ix={},nix=0,errs=[],seen={};
  function watch(type,fn,extra){
    try{
      var o=new PerformanceObserver(function(l){fn(l.getEntries());});
      var c={type:type,buffered:true},x;
      if(extra)for(x in extra)c[x]=extra[x];
      o.observe(c);obs.push([o,fn]);
    }catch(e){}
  }
  watch('layout-shift',function(es){
    for(var i=0;i<es.length;i++){
      var e=es[i];
      if(e['hadRecentInput'])continue;
      if(cws&&e.startTime-cwl<1000&&e.startTime-cwf<5000){cws+=e['value'];}else{cws=e['value'];cwf=e.startTime;}
      cwl=e.startTime;
      if(cws>cls)cls=cws;
    }
  });
  watch('event',function(es){
    for(var i=0;i<es.length;i++){
      var e=es[i],id=e['interactionId'];
      if(!id)continue;
      if(!(id in ix)){if(nix>=500)continue;nix++;ix[id]=0;}
      if(e.duration>ix[id])ix[id]=e.duration;
    }
  },{durationThreshold:40});
  function clean(v){return String(v==null?'':v).slice(0,2000).replace(/[a-z][a-z0-9+.-]*:\\/\\/[^\\s)'"]*/gi,'<url>').replace(/[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+/g,'<email>').replace(/\\?[^\\s)'"]+/g,'?').replace(/[A-Za-z0-9_-]{24,}/g,'<tok>').replace(/\\s+/g,' ').trim().slice(0,${PERF_ERR_LEN});}
  function report(k,v){
    if(errs.length>=${PERF_ERR_MAX})return;
    var t=clean(v);
    if(!t||seen['$'+t])return;
    seen['$'+t]=1;errs.push({k:k,m:t});
  }
  window.addEventListener('error',function(e){if(e&&e.message)report('error',e.message);});
  window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason,t=r&&r.message?r.message:r;if(!/^Transition was /.test(t))report('rejection',t);});
  var sent=false;
  function flush(){
    if(sent)return;sent=true;
    var imgs=[],nav=null,lcp=null,fcp=null,inp=null,i;
    try{
      for(i=0;i<obs.length;i++){obs[i][1](obs[i][0].takeRecords());}
      var ds=[];
      for(var id in ix)ds.push(ix[id]);
      ds.sort(function(a,b){return b-a;});
      if(ds.length)inp=Math.round(ds[Math.min(ds.length-1,Math.floor(ds.length/50))]);
    }catch(e){}
    try{
      var rs=performance.getEntriesByType('resource');
      for(i=0;i<rs.length;i++){if(rs[i].initiatorType==='img'&&rs[i].duration>0)imgs.push(rs[i].duration);}
      var ns=performance.getEntriesByType('navigation')[0];
      if(ns)nav={ttfb:Math.round(ns.responseStart),dcl:Math.round(ns.domContentLoadedEventEnd),load:Math.round(ns.loadEventEnd)};
      var le=performance.getEntriesByType('largest-contentful-paint');
      if(le.length)lcp=Math.round(le[le.length-1].startTime);
      var fe=performance.getEntriesByName('first-contentful-paint');
      if(fe.length)fcp=Math.round(fe[0].startTime);
    }catch(e){}
    var body=JSON.stringify({page:m.page,fcp:fcp,lcp:lcp,nav:nav,imgCount:imgs.length,imgP50:pct(imgs,.5),imgP95:pct(imgs,.95),filterMs:m.marks.filterMs,navCount:m.marks.navCount,vw:innerWidth,inp:inp,cls:Math.round(cls*1000)/1000,errs:errs});
    try{navigator.sendBeacon('/api/perf',new Blob([body],{type:'application/json'}));}catch(e){}
  }
  addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')flush();});
  addEventListener('pagehide',flush);` : ''}
})();</script>`;
}
