# Verificação — como rodar e dirigir o site de verdade

`npm test` não prova que o site funciona. Prova que as funções fazem o que as
funções fazem.

Isso não é retórica. Nesta base de código, a interface inteira já ficou morta
com **todos os testes verdes**: um nonce na CSP aplicada desativou os ~63
handlers inline, e os testes conferiam o *texto* da política, não o efeito dela.
Só apareceu abrindo o site num navegador.

Este documento é o caminho para fazer isso em poucos minutos.

---

## 0. As duas suítes — e por que a segunda existe

```bash
npm run test:unit      # node, com dublês
npm run test:workers   # dentro do workerd, com DO/KV/D1 de verdade
npm test               # as duas
```

A `unit` é a de sempre: rápida, com dublês nossos, boa para lógica e
roteamento. A `workers` roda o mesmo código **dentro do runtime da Cloudflare**
(via `@cloudflare/vitest-plugin`), com Durable Objects, KV e D1 reais —
simulados pelo miniflare, mas com o comportamento da plataforma.

A segunda não é luxo, e a história de por que ela existe é curta: o teste que
afirma que o contador é **atômico** passava na `unit` e estava errado. O dublê
serializava as chamadas porque nós escrevemos o dublê assim. Rodando no
workerd, 100 incrementos simultâneos deram **3** — o assentamento lia o KV, e
I/O externo abre o portão de entrada do objeto.

A regra que sai disso: **o que a PLATAFORMA garante, teste na plataforma.**
Aritmética, validação e caminho de falha podem morar na `unit`; atomicidade,
persistência e isolamento, não.

---

## 1. Wrangler dev — o mais simples

```bash
npx wrangler dev
```

Sobe o Worker de verdade com KV e D1 locais. Serve para clicar no site. Não
serve para os fluxos que dependem de dados semeados (evento com Drive, pedido de
remoção existente) — para esses, use o harness.

---

## 2. Harness local — Worker real, dependências simuladas

O harness roda **o `src/index.js` de verdade** com:

- **KV e D1 em memória**, semeados com eventos, um pedido de remoção e uma senha
  de admin;
- **Turnstile e Resend interceptados** — nada sai da máquina;
- `SIGNING_SECRET` presente, para exercitar nonce de página e token de formulário.

É a montagem que pegou a catástrofe da CSP, o loop de recarregamento do portão
do Drive e o colapso da galeria sem JavaScript.

Desde out/2026 ele **está versionado**: `scripts/worker-local.mjs` exporta
`sobeWorker()` (sobe o Worker num servidor HTTP local, devolve a URL, o KV e a
lista de `escritas`) e `entraNoPainel()` (faz o login pelo formulário de
verdade, com o campo do Turnstile). Ele precisa do gancho que troca
`cloudflare:workers` pelo dublê da suíte — rode com
`node --import ./scripts/node-com-workers.mjs seu-roteiro.mjs`. É o que o
`npm run verifica:painel` usa (§3). O esqueleto abaixo continua valendo para
entender o que ele faz:

```js
// serve.mjs
import worker from './src/index.js';
const store = new Map();
const FOTOS = {
  async get(k) { return store.has(k) ? store.get(k) : null; },
  async put(k, v) { store.set(k, v); },          // logue aqui para contar escritas
  async delete(k) { store.delete(k); },
  async list({ prefix = '' } = {}) {
    return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })),
             list_complete: true, cursor: null };
  },
};
store.set('events', JSON.stringify([/* ao menos um evento com slug e driveUrl */]));
store.set('admin_password', await hashPassword('Senha-De-Teste-2026!'));

const env = { FOTOS, ADMIN_EMAIL: 'admin@example.com',
              TURNSTILE_SECRET_KEY: 'test', SIGNING_SECRET: 'x'.repeat(40) };

// Turnstile e Resend não podem sair da caixa:
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input?.url || input);
  if (url.includes('challenges.cloudflare.com')) return new Response('{"success":true}');
  if (url.includes('api.resend.com')) return new Response('{}');
  return realFetch(input, init);
};
// …e um http.createServer que repassa para worker.fetch(request, env, ctx).
```

**Três pegadinhas ao escrever o harness:**

1. **`admin_password` semeado vence `ADMIN_PASSWORD`.** `getAdminHash()` lê o KV
   primeiro. Se semear o hash, a variável de ambiente é ignorada — e você
   perde tempo achando que o login quebrou.
2. **`ctx.waitUntil` precisa ser coletado e aguardado.** Contador de visitas,
   alerta de login e dedupe rodam fora do caminho da resposta. Um harness que
   descarta as promessas mede o nada.
3. **O login do painel exige token do Turnstile** (#175) sempre que
   `TURNSTILE_SECRET_KEY` existe — e aqui o widget nunca carrega, então
   nenhum navegador produz token. Sem token, a resposta é
   `/dashboard?error=ts`, com senha certa ou errada. Mande
   `cf-turnstile-response` no POST (qualquer valor: o `fetch` interceptado
   aprova), ou, no navegador, acrescente o campo ao formulário antes de
   enviar (`page.evaluate` criando um `<input type="hidden"
   name="cf-turnstile-response">`). Deixar o secret de fora também entra — o
   login cai em "Turnstile indisponível" e segue só com a senha — mas aí o
   caminho testado não é o de produção.

---

## 3. Navegador de verdade

**O roteiro versionado vem primeiro:** com o `wrangler dev` de pé e projetos
semeados (§1–2), `npm run verifica:navegador` abre toda página do sitemap no
Chromium e confere o que só um navegador enxerga — erro de script, qualquer
mensagem de CSP, fonte que não carregou, galeria sem JavaScript, lightbox, login.
Sai com 1 se algo falhar. O que segue aqui é para a verificação específica da
sua mudança, que nenhum roteiro genérico cobre.

**Na CI:** os roteiros que não precisam do `wrangler dev` — `verifica:painel`,
`verifica:galeria`, `verifica:celular`, `verifica:evento`, `verifica:previa` e
`verifica:envio` — rodam em todo push
e PR, no job *Roteiros no navegador (Chromium)* do `checks.yml` (#232). O
`verifica:navegador` não: ele precisa de um Worker de pé com projetos
semeados.

Chromium está pré-instalado em `/opt/pw-browsers`:

```js
import { chromium } from 'playwright-core';
import { readdirSync } from 'fs';
const d = readdirSync('/opt/pw-browsers').find(x => x.startsWith('chromium-'));
const browser = await chromium.launch({
  executablePath: `/opt/pw-browsers/${d}/chrome-linux64/chrome`,
  args: ['--no-sandbox'],
});
```

**O que sempre vale a pena verificar:**

```js
page.on('pageerror', e => erros.push(e.message));
page.on('console', m => {
  // QUALQUER mensagem de CSP é erro: desde o #126 a política estrita é a
  // aplicada, e não existe mais Report-Only para descontar.
  if (/Content[ -]Security[ -]Policy|\[Report Only\]/i.test(m.text())) erros.push(m.text());
});
```

Uma mensagem de CSP no console é um `<script>` sem nonce ou um handler inline
que **não executou**: a interface quebrando, com a suíte inteira verde. Sete dos oito
roteiros versionados já fazem isto, todos menos o `verifica:celular` (`scripts/vigia-csp.mjs`, a definição
única do filtro), servem cada página com os cabeçalhos de verdade e, antes de
tudo, abrem uma página-canário com um script e um handler sem nonce: se o vigia
não os vir, ou a política não os bloquear, o roteiro reprova — "nenhuma
violação" é uma checagem de ausência e passaria sozinha com o vigia cego.

### Erros de método que já custaram tempo

- **`isVisible()` significa "tem caixa", não "é visível".** O honeypot fica em
  `x=-9999` e `isVisible()` devolve `true`. Está correto — ele precisa de caixa
  para bots caírem nele.
- **`textContent` inclui o corpo dos `<script>`.** Procurar `onerror=` na página
  acusa código legítimo dentro de um script.
- **Procurar a string `github.com` acusa a prosa** dos documentos, que citam a
  regra. O invariante é sobre **onde o clique leva** — compare `host` de cada
  `href`, resolvido contra a origem do site.
- **`networkidle` é lento** nestas páginas (~1 min por documento). Para uma
  varredura rápida use `load`.

### Véspera de evento — `npm run verifica:evento`

Roteiro versionado para o que só aparece com público: **não precisa do
`wrangler dev`** — renderiza a página com o `eventHTML()` de verdade, servida
com `htmlSecurityHeaders()` (os cabeçalhos reais, CSP estrita inclusive: até o
#126 saía sem cabeçalho nenhum), e intercepta a rede (Turnstile simulado,
`/api/drive-link` e `/api/drive-code` respondendo o que cada cenário pede, `lh3`
devolvendo um PNG de 1 px e registrando a largura/formato pedidos). Cobre:

- **fotos por aparelho** — iPhone 390@3, três Androids (360@2, Pixel 412@2,625,
  Galaxy 384@3,75) e desktop: a largura é a menor da escada 800/1200/1600 que
  cobre a tela em pixels físicos, WebP, a 1ª foto baixada uma vez só, ›› troca
  a foto, zoom pede `w2400`; economia de dados não pré-carrega vizinhas;
- **capas pela rota do site (#137)** — com `/f/` de pé, nada vai ao lh3, a 1ª
  foto baixa uma vez só e o zoom pede `w2400` pela rota; com `/f/` em 404, a
  capa, o lightbox e o ›› vêm do lh3 na mesma largura e a página para de
  insistir;
- **a home com as capas pela rota (#137)** — grade e destaque: com `/f/` de pé,
  nada vai ao lh3; com `/f/` em 404, cada capa volta ao lh3 e aparece;
- **capa lenta (CLS, #141)** — o `lh3` segura a foto: a caixa do carrossel e a
  da foto única já nascem com o tamanho final (3:2 da largura, teto de 72vh),
  no iPhone e no desktop, e quando a foto chega nada abaixo se mexe (CLS do
  `PerformanceObserver` ≈ 0); trocar de foto não muda a altura;
- **largura da janela de AGORA** — o lightbox abre na largura da tela em pixels
  físicos e, com o celular deitado, a próxima foto vem na largura da janela
  deitada; clique na faixa escura fora da foto fecha o lightbox;
- **Turnstile só com intenção** — nenhum pedido ao `challenges.cloudflare.com`
  antes de a pessoa interagir; abrir o portão carrega o script uma vez e libera
  o link; a primeira rolagem já pré-aquece o desafio;
- **429** — mostra a contagem, espera o `retryAfter` e libera sozinho; num 429
  sem fim, 1 + 5 esperas e para (sem martelar);
- **erro comum** — uma tentativa automática e para; num 404 a caixa de erro
  **não** oferece o código por e-mail (não é bloqueio);
- **VPN/bloqueador** — Turnstile no `error-callback` → o modal já abre com a
  opção do código por e-mail; código errado mostra a mensagem do servidor,
  código certo libera;
- **Web Analytics da Cloudflare** — com o token, o beacon (script de outro
  host) carrega pelo nonce e pelo host em `script-src` e fala com o
  `cloudflareinsights.com` pelo `connect-src`;
- **CSP** — nenhuma mensagem de CSP no console de nenhuma das páginas abertas
  (um veredito só, que diz qual cenário acusou);
- **álbum restrito com o Turnstile bloqueado (#146)** — o pedido do script é
  abortado, como um bloqueador faz: num álbum de família o campo do nome abre
  sozinho e obrigatório, o aceite sem nome não pede o link (a dica diz o que
  falta), digitar não dispara pedido a cada tecla e, ao sair do campo, o pedido
  leva o nome inteiro; o 403 do teto (`usarEmail`) abre o código por e-mail com
  a frase do servidor; o 400 com `campo: "nome"` numa página que não esperava
  pedir abre o campo sem tela de erro; num álbum público o nome segue opcional.

- **texto alternativo por foto (`photoAlts`)** — o carrossel troca o `alt` junto
  com a foto (descrição vazia = título do projeto), o visualizador abre e navega
  com o `alt` da foto da vez e, com uma foto só (sem carrossel), a imagem da
  capa também usa a descrição. Foi esse roteiro que mostrou a capa única
  ignorando o texto.

Uma exceção no meio de um cenário (um campo que não apareceu) vira FALHA com o
erro, e o relatório sai do mesmo jeito — antes o roteiro caía sem imprimir as
falhas já registradas. 93 checagens em 30/10/2026 (6 delas do axe, §Acessibilidade).

Prova o comportamento do **script da página**. O do servidor (balde de fichas,
código, limites) está na suíte: `tests/drive-gate.test.js` e, para a
atomicidade do balde, `tests/workers/counters.workers.test.js`.

Dois tropeços do roteiro: o PNG de 1 px deixa a `<img>` pequena demais para o
`click()` do Playwright (use `dispatchEvent`), e `navigator.connection` só
existe no Chromium — para simular economia de dados, `addInitScript` com
`Object.defineProperty`.

### Painel — `npm run verifica:painel`

Roteiro versionado do painel **logado**, contra o `src/index.js` de verdade
(o harness do §2, `scripts/worker-local.mjs`), semeado com eventos, categorias
e pedidos de remoção. Faz o "pronto quando" do #220 em três aparelhos —
iPhone 390@3, Android 360@2 e computador 1440@1 —, como o dono faria:

1. entrar pelo formulário de login (todo elemento com `hidden` está mesmo
   escondido); os filtros da lista e a conta ("1 evento ativo", "Todos" com uma
   categoria conta só a categoria, a lista vazia diz a combinação de filtros);
   no computador, a lista percorrida pelo Tab, e a seleção só com o que está à vista;
2. criar um evento (com o atalho que abre o bloco "Prazo e status"); a página
   atrás da folha fica `inert`, a folha nova não tira o foco de quem já está
   num campo, e fechar com só a URL digitada pergunta antes de descartar; no
   computador, a folha inteira percorrida pelo Tab;
3. editar e marcar entregue (o bloco recolhido mostra o resumo, e acompanha
   colar e remover fotos; a "Descrição das fotos" é salva uma por linha, aparada,
   e volta ao reabrir); o "Novas fotos": ligar marca a hora, desligar e
   religar na mesma edição reinicia, salvar sem mexer mantém (lido do KV);
4. ocultar pelo menu "⋯" sem desfazer o que outro aparelho editou (no celular,
   folha embaixo com itens de 48 px; no computador, teclado: foco no 1º item,
   seta, Esc devolve o foco);
5. resolver um pedido de remoção (o selo da navegação cai de 2 para 1); no
   computador, Pedidos percorrido pelo Tab;
6a. **Pedidos da galeria**, com semente própria: três pedidos de visitantes
   (um de menor, com prioridade; um de foto que o dono já tinha escondido), a
   miniatura lh3, o álbum, o texto "a foto continua na galeria até você
   decidir" e só dois botões por pedido: "Remover da galeria" (a foto entra em
   `fotosOcultas` e o pedido é resolvido) e "Manter na galeria" (a foto fica ou
   volta; os IDs das outras não mudam); botões de 44 px no celular;
6b. **QR code**: abre a edição do projeto, "QR code…" (`#fa-qr`), espera o QR,
   baixa o PNG e o SVG de verdade, desenha cada um num canvas da página e
   decodifica com o jsqr (devDependency) para conferir que levam ao link do
   projeto; título no SVG, botões de 44 px no celular, Esc fecha, devolve o foco
   a esse botão, com a edição ainda aberta, e fechá-la destrava o painel; sem erro de JS nem de CSP;
6. as Métricas com a série sintética: os números do período comparados com o
   anterior, o gráfico (7 e 30 dias; a cruz no mouse, no toque e no teclado; a
   dica que não cobre o ponto; o anel de foco), "Ver como tabela", dia da
   semana, portão, foco num projeto e o CSV da série; no computador, a seção
   percorrida pelo Tab;
7. trocar a senha, recarregar (volta para a mesma seção), sair; a senha antiga
   é recusada e a nova entra; no computador, baixar o backup (o arquivo
   `fotos-backup-AAAA-MM-DD.json`) e conferir que Ajustes com texto não salvo
   pergunta ao recarregar;
8. a sessão cai no meio de uma edição (a chave da sessão é apagada no KV):
   desligar e religar o aviso conta como alteração; salvar leva ao login **sem**
   o "Sair do site?" do navegador; entrar de novo devolve a edição aberta, e
   salvá-la grava a nota e reinicia o contador;
9. excluir o evento de teste (confirmação digitada, com botões de 44 px no
   celular; a página atrás fica `inert` e volta a responder); no computador, por
   último, o backup com a sessão caída leva ao login.

"Percorrida pelo Tab" é a função `varreFoco()`: anda pelo Tab como quem usa
teclado e, em cada parada, exige um contorno de foco à vista (no próprio
elemento, no trilho do toggle — o checkbox é invisível — ou na caixa em volta,
como a do campo da URL) e que nenhuma caixa que rola ou corta (`overflow`) o
esconda. Foi assim que apareceram os toggles sem foco nenhum e os chips com o
contorno cortado pela faixa que rola.

No caminho: navegação no lugar certo (barra de baixo no celular, lateral no
computador), nada vazando para o lado **em nenhuma seção**, alvos de toque de
44 px (botões, campos e seletores), campo de 16 px (o iPhone não dá zoom),
contorno de foco nos campos, a aba tocada com o branco da ativa, nenhum erro
de JS, nenhuma mensagem de CSP no console, e que o fluxo só gravou no KV as
chaves esperadas (`events`, `removal_request:<id>` do pedido resolvido,
`admin_password`, sessão) — 17 escritas por aparelho (18 no computador) e 6 chaves apagadas (sessões e o que o projeto excluído deixava), 370 checagens no total (8 delas do axe, §Acessibilidade)
(duas são a página-canário da CSP),
em ~45 s. Os alvos de toque são medidos em Eventos, na folha do formulário, em
Pedidos e em Ajustes. Os pedidos semeados vêm nos dois formatos que produção tem logo
depois do deploy da v2.0: um no array antigo `removal_requests`, outro na
chave própria.
`VERIFICA_PRINTS=/caminho` salva as capturas de cada seção, do formulário e
do menu.

Dois tropeços que o roteiro ensinou:

- **No celular emulado, `window.innerWidth` cresce junto com o vazamento.** O
  navegador alarga a janela de layout e afasta a página, e
  `scrollWidth - innerWidth` dá zero com a página quebrada. O roteiro compara
  com a largura do APARELHO e olha `visualViewport.scale`. Um bloco de
  Ajustes 25 px largo demais passou da primeira vez por causa disso.
- **`waitForSelector('#overlay:not(.open)')` nunca resolve**: espera o
  elemento ficar VISÍVEL, e o overlay fechado é `display:none`. Use
  `waitForSelector('#overlay.open', { state: 'hidden' })`.

### Galeria própria — `npm run verifica:galeria`

Roteiro versionado da galeria própria (`/galeria/<slug>`).
Também **não precisa do `wrangler dev` nem da Drive API**: renderiza a página
com o `galeriaHTML()` de verdade, servida com os cabeçalhos reais do painel
(CSP inclusive), e intercepta a rede — o `lh3` devolve uma imagem gerada **na
largura pedida** (com o `sharp`; sem ele, 1 px, e a largura é conferida pela
URL), e o proxy de download devolve um arquivo com os cabeçalhos do servidor.
Cobre:

- **grade por aparelho** — desktop 1440@1, Retina 1440@2, iPhone 390@3,
  Android 360@2 e Pixel 412@2,625: linhas justificadas (cada uma fecha na
  largura, ±2 px), miniatura na densidade cheia da tela (largura × DPR real,
  sem o modo leve, desde a 4.4.0), carga preguiçosa, WebP, sem rolagem
  lateral; tema escuro;
- **rede muito ruim** (4.4.0, cenários "Rede muito ruim: 2G" e "…: medida")
  — com o Chrome anunciando 2G, ou com as primeiras miniaturas levando 6,5 s,
  a página entra no modo (`#g-main[data-rede]`), a tela pede primeiro a
  versão de 1 pixel por pixel da tela, e depois as da tela sobem para a
  densidade cheia. O visualizador abre baixo e sobe com a foto parada, sem
  subir as vizinhas. Com a rede de volta, as subidas rápidas tiram a página
  do modo;
- **visualizador** — abre na menor largura da escada que cobre a foto exibida
  em pixels físicos; o zoom sobe a resolução por degraus até o original
  (desktop: roda; iPhone: pinça; o duplo toque favorita), e no zoom pede a resolução máxima
  que a tela ampliada pede; setas, Esc, link direto `#foto=`; o **voltar**
  fecha a camada de cima (folha, depois foto) e fica na galeria;
  "Compartilhar" manda o link da foto (`?foto=`), não o arquivo, e sem menu
  do sistema copia o link;
- **downloads** (arquivo em qualidade original) — a folha oferece "para redes"
  só nas fotos que têm arquivo na pasta do Instagram (a sem par oferece só
  "tamanho máximo") e mostra o **nome e o peso do arquivo** que sairá; no
  computador e no Android, `<a download>` pela rota (URL de foto e versão
  conferidas; o nome vem do servidor, e nenhum Web Share é chamado). No
  **iPhone** (UA de iPhone) e no **iPad** (plataforma Mac com toque): "Salvar
  no Fotos" entrega ao `navigator.share` o `File` com o nome e os **bytes
  exatos** (256 valores, comparados em base64), "Baixar arquivo" é download
  comum, botões com 44 px ou mais; sem `canShare` de arquivos, só "Baixar
  arquivo". O nome exato no cabeçalho e a passagem dos bytes pelo servidor
  estão em `tests/galeria.test.js`;
- **favoritas** (4.4.0: o coração é a única marca) — não há botão
  "Selecionar", barra de seleção nem ✓; o coração da miniatura marca sem
  abrir a foto, e o leitor de tela ouve "favorita"; com o filtro ligado, o
  topo oferece "Baixar" e "Compartilhar". Com uma foto sem versão do
  Instagram, a folha diz "2 de 3 fotos têm esta versão" e baixa só essas em
  "para redes" (as três em "tamanho máximo"); no iPhone, uma só folha do
  sistema com os arquivos exatos. A seleção antiga do aparelho entra nas
  favoritas, sem repetir, e a chave antiga sai;
- **cabeçalho** — chips por seção (com contagem, a atual marcada, tocar leva
  até a seção), filtro "Favoritas", "Baixar tudo" e "voltar ao topo" (foco
  no título);
- **cabeçalho que sobe** — rolando, em 390, 320 e 1280 px ficam presos só os
  botões e os filtros, e em 844 × 390 (deitado) nada; o nome do evento
  aparece inteiro; o foco do teclado em "Todos os eventos" traz o bloco de
  volta; a lista de eventos abre com a barra à vista;
- **ocultar do dono** — logado, o botão do olho grava e alterna: a foto
  oculta aparece apagada, com o selo "Oculta", a faixa do dono conta
  quantas estão ocultas, no celular (360 px) a barra do visualizador cabe
  com o contador numa linha, e o visitante não vê nem botão nem selo;
- **pedir remoção** (cenário 6e) — o link "Pedir remoção" sob a legenda
  (alvo de 44 px, sem ícone na barra, alcançável pelo Tab), o Turnstile só
  carrega ao abrir o diálogo, Enter abre com o foco no motivo e Esc fecha
  devolvendo o foco com o visualizador aberto, validação do e-mail, o corpo
  enviado, a confirmação ("o fotógrafo vai analisar e você recebe a resposta
  por e-mail"), a foto **continua** na grade (o pedido não a esconde) e o
  visualizador segue, recusa 403, Turnstile bloqueado, 360 px, tema escuro e
  o dono sem link;
- **vídeos e Live Photos** (item 1f; tocado no site desde a 4.4.0) — selo de
  play com a duração e selo LIVE na grade; nada de vídeo nem do Google antes
  de abrir. No visualizador o vídeo toca pela rota do site (mudo, em loop,
  inline, sem controles nativos, ocupando o slide), sem nada do Drive; o
  toque pausa e continua, a barra de espaço pausa, fechar ou trocar de slide
  pausa, e voltar retoma com o som que a pessoa escolheu. Se a rota falha, o
  slide cai na fachada do player do Drive; sem a liberação na CSP, nada de
  vídeo sai;
- **fotos novas** (item j) — com a última visita guardada no `localStorage`,
  só o que chegou depois ganha a marca "nova" (e ", nova" no rótulo), o chip
  "Só as novas" mostra a contagem e filtra, a primeira visita não marca nada
  e sem `localStorage` a página funciona; no índice de capítulos, "N novas";
- **centenas de fotos** — 800 fotos: todas as miniaturas na grade, só as da
  tela pedidas ao carregar, refazer a grade (`resize`) em menos de 250 ms e,
  depois de rolar 12 mil px, menos da metade pedida e poucas tarefas longas
  (o roteiro reprova se a carga preguiçosa virar ansiosa). Com a grade
  virtual (4.4.0), confere também que menos da metade das fotos fica no DOM,
  no começo e no fim, e que a última foto está lá. `MEDE_GRADE=1` acrescenta
  os cenários "Medida N" (300, 1.300 e 3.000 fotos, CPU 4×), que não
  reprovam: imprimem o tempo até a grade, as tarefas longas e os elementos;
- **carga da página** — `fetchpriority=high` só na primeira linha (a do
  LCP); `eager` só o que cai na primeira tela, o resto `lazy`; miniatura no
  menor degrau que cobre largura × DPR (degraus de 100 px até 800); o CSS do
  PhotoSwipe fora do HTML servido (entra com o visualizador, antes do
  `<style>` da página: mesma cascata); coração da miniatura em CSS, sem `<svg>`
  por foto; no celular até 430 px, a pré-carga da primeira foto pede o mesmo
  arquivo que a `<img>` (um pedido só);
- **alt das fotos** — na grade e no visualizador, "<evento> — foto i de n"
  (SEO e leitor de tela), em todos os aparelhos;
- **tocar na seção** — o título para logo abaixo da barra, perto e longe do
  começo, e também depois de girar o celular (6.19.1);
- **sem a chave** — a página mostra o passo a passo, sem erro de JS nem CSP;
- **CSP** — os cenários principais (grade, visualizador, link direto, downloads,
  "Salvar na galeria", seleção, a página de erro) conferem que nenhuma mensagem
  de CSP foi ao console. Alguns curtos ("Ícone de dúvida", "Compartilhar sem
  menu") não conferem.

152 checagens em 30/10/2026 (6 delas do axe, §Acessibilidade); 403 em
17/11/2026, na 4.4.0. O axe espera a folha de download terminar de entrar:
medido no meio da transição, o contraste saía misturado com o fundo.
`SO_CENARIO=<trecho> npm run verifica:galeria` (e `verifica:painel`) roda só os
cenários com o trecho no nome. O PhotoSwipe (visualizador) roda sob a CSP estrita
sem nenhuma mensagem de violação. O zoom máximo do visualizador ("pede o
ORIGINAL") oscilou uma vez em dez com a máquina carregada; rode os roteiros
um de cada vez.

`VERIFICA_PRINTS=/caminho npm run verifica:galeria` salva as capturas (grade
por aparelho, visualizador, folha de download, seleção, tema escuro) — olhe-as:
o roteiro prova o comportamento, não a aparência.

Prova o comportamento da **página**. O do servidor (quem vê, Drive
API, cache, proxy que não é aberto, indexação por tipo de álbum, sitemaps de
imagens, downloads fora do robô) está em `tests/galeria.test.js`, e o que só
o workerd garante (bundle byte a byte, Cache API de verdade) em
`tests/workers/galeria.workers.test.js`.

Um tropeço: **`page.route` não intercepta o `<a download>`** — a navegação vira
download antes de passar pela rota, e o Chromium sugere o nome pela URL. Por
isso o roteiro confere a URL do download (foto e variante), e o nome do arquivo
(`Content-Disposition`) fica com a suíte. Para ver o nome de verdade no
navegador, sirva o `src/index.js` num servidor HTTP local (§2) — com o
`fetch` do Node interceptando `www.googleapis.com` e o `lh3`.

### Acessibilidade automática — axe-core nos quatro roteiros

`scripts/axe.mjs` exporta `verificaAxe(page, registra, nome)`: roda o
[axe-core](https://github.com/dequelabs/axe-core) na página **como ela está
naquele instante** e registra UMA checagem (`axe (WCAG A/AA): <nome>`), que
falha com a regra, o impacto, o total de nós, os 3 primeiros seletores e a
mensagem do primeiro nó (no contraste, as cores e a razão medida). Regras: tags
`wcag2a`, `wcag2aa`, `wcag21a` e `wcag21aa` (`best-practice` fica de fora; o
contraste de cor, ligado). O `axe-core` é **devDependency**: lido de
`node_modules` pelo roteiro, nunca vai para `src/` nem para o navegador de quem
visita o site.

- **A CSP continua valendo.** `page.addScriptTag({ content })` cria um `<script>`
  inline sem nonce, e a política estrita o barra. O código entra por
  `page.evaluate` (CDP, `Runtime.evaluate`), sem `bypassCSP`: o vigia de
  `scripts/vigia-csp.mjs` segue enxergando qualquer violação do app.
- **Onde roda** (25/10/2026, 18 checagens): `verifica:galeria` — grade em
  desktop e iPhone, tema escuro (grade e visualizador), visualizador aberto e a
  folha de download; `verifica:evento` — carrossel e lightbox em iPhone e
  desktop (claro) e iPhone (escuro; o roteiro ganhou a opção `escuro`);
  `verifica:painel` — tela de login, lista de eventos e Métricas, em claro e
  escuro (cenário novo "axe, tema …", desktop 1440).
- **Exceção só estreita:** `verificaAxe(..., { ignorar: [{ regra, seletor,
  motivo }] })` descarta UMA regra num seletor exato, com o motivo escrito. Não
  há como desligar uma regra inteira. Hoje a lista está vazia.
- **Achados reais na primeira rodada, corrigidos em `src/ui/`** (e com teste em
  `tests/contraste-publico.test.js`): galeria — `color-contrast` do selo
  "Prévia" (dourado `#8a6428` → `#7d5a22`) e do texto apagado
  (`#6b6460` → `#665f5b`) sobre o cartão `#e5e1db` no tema claro; evento —
  "‹ voltar" sobre a foto (fundo da pílula `.45` → `.6` de preto: com foto
  clara dava 3,2:1), rodapé no escuro (`#777` → `#888`, 4,42 → 5,5:1) e o link
  do aviso de cookies sem sublinhado (`link-in-text-block`, 1,08:1 com o texto
  ao redor). A página da galeria passou a entrar no teste de contraste dos
  tokens (só mede o que é usado como `color:`).
- **Prova de que o axe enxerga** (mutação, restaurada depois): tirar o `alt` de
  `#c-img` (evento) → `image-alt` crítico; tirar o `aria-label` das fotos da
  galeria → `link-name` em 244 nós; tirar o `aria-label` do filtro de
  categoria do painel → `select-name` crítico.

Limite honesto: o axe acha só uma parte dos problemas de WCAG (a conta
costuma ser citada em 30–40%). Verde aqui quer dizer "nenhum defeito que uma
máquina enxerga nessas telas e estados", não "acessível": falta leitor de tela
de verdade, e o contraste contra FOTO real (texto sobre imagem) o axe só mede
contra a imagem de teste.

### Envio pelo site — `npm run verifica:envio`

A página "Mandar suas fotos" (`src/ui/enviar.js`) num Chromium de celular
(390 px), contra o `src/index.js` de verdade (o harness do §2) com a
credencial do envio e o **Google simulado** no `externo` do
`worker-local.mjs` (token, lista das pastas, "já existe este fp?", espaço,
sessão retomável com 308 + `Range`). Cada byte que chega ao "Drive" fica
guardado, e o roteiro confere o arquivo inteiro, na pasta certa, com o
crédito, uma vez só:

- escolher 6 arquivos: o repetido (mesmo conteúdo, outro nome) e o `.exe`
  ficam de fora com aviso; um grupo por dia; o evento sugerido pela data da
  foto (o resumo com `dd` é semeado numa Cache API de mentira); sem evento ou
  sem a declaração, não envia;
- o passe recusado (rápido demais para o `form_token`) para tudo e mostra o
  motivo, e "Tentar de novo" envia;
- o 401 atrasado: dois arquivos em paralelo levam 401 com o passe antigo, o
  segundo renova e o primeiro chega depois; conta UM passe de renovação;
- duplicata de outro aparelho: nenhuma sessão nova;
- parte perdida no caminho (a retomada passa por `/api/envio/estado`) e
  internet caindo e voltando (o envio segue sozinho);
- pausar, recarregar a página e escolher as mesmas fotos: continua na MESMA
  sessão, sem outro Turnstile;
- alvos de 44 px, sem rolagem lateral, axe, nenhum erro de JS, nenhuma
  mensagem de CSP. Uma coluna legível no computador.

O que ele **não** prova: o Google de verdade (escopo do token, a resposta real
a uma sessão vencida), o seletor de fotos do iPhone (HEIC, Live Photo) e o
Turnstile de verdade.

### Álbum no celular — `npm run verifica:celular`

A página do álbum (nos estilos de `GALERIA_ESTILOS`) e a de um evento em 5
telas de celular (320 a 844 px): nada vaza para os lados, alvos de 44 px, campo
sem zoom no iPhone, nenhum texto menor que 11 px; as janelas (rosto, busca)
cabem na tela; o visor e o "Minhas fotos". Capturas em `CAPTURAS`.

Desde a v3.11.0, também o **navegador de dentro de um app**: a página do evento
com o user agent do Instagram no iPhone e no Android, e do Safari. Nada na
entrada; ao tocar em "Baixar tudo", a faixa aparece, cabe na tela, tem alvos de
44 px; no Android traz "Abrir no Chrome" (`intent://`, com volta sem Chrome), no iPhone só o caminho
pelo menu; "Fechar" esconde; no Safari, nunca aparece. O que ele **não** prova:
o navegador do Instagram de verdade (o user agent é trocado num Chromium), nem
que o `intent://` abre o Chrome num Android real.

Desde a 4.5.0, também a **página inicial** (cenário "Início"): `galleryHTML()`
com 40 eventos num celular de 390 px. Rolar até o fim mostra os 40 (começa
com 12), o "Carregar mais" some com tudo à mostra, a busca "Evento 3" ainda
filtra (11) e não há erro de JS.

### Prévia de PR — `npm run verifica:previa`

Roteiro da faixa "PRÉVIA" e do menu **Testes** (`src/previa.js`), contra o
`src/index.js` de verdade com `AMBIENTE = "previa"` — o harness do §2, com o
Turnstile de mentira do `verifica:evento` (entrega ficha) e o Resend
interceptado anotando cada envio (a chave recusada da prévia leva 401, como
no Resend de verdade). No iPhone 390@3 e no computador 1440@1:

- a faixa no topo, 44 px, de ponta a ponta, sem nada vazando para o lado; o
  menu cabe na tela (rola por dentro), toda opção tem 44 px, e **nada da
  página cobre o menu aberto** — o roteiro pergunta ao navegador o que está no
  centro de cada opção (`elementFromPoint`); foi assim que o aviso de cookies
  por cima do menu apareceu;
- **portão lotado** de verdade no servidor: a página mostra "muita gente
  acessando agora" com a contagem; "Voltar tudo ao normal" e o mesmo portão
  libera o link;
- **KV fora**: o painel cai no "temporariamente indisponível" e a faixa segue
  lá, com a saída — a página não tinha `<body>` e a faixa não entrava (o
  roteiro pegou; hoje ela é documento de verdade, e a faixa entra mesmo em
  página sem `<body>`);
- no painel: **tudo para o dono** + resolver um pedido = o e-mail vai para o
  dono com o destinatário no assunto; **gerar métricas de exemplo** volta
  com o menu aberto e o aviso, e o gráfico de acessos enche; apagar e zerar
  avisam; no computador, o menu abre pelo teclado;
- nenhum erro de JS, nenhuma mensagem de CSP no console.

`VERIFICA_PRINTS=/caminho npm run verifica:previa` salva as capturas (menu,
lotado, KV fora, painel, aviso, métricas).

Um tropeço que o roteiro ensinou: **a faixa vem antes do conteúdo da página**,
com formulários próprios (as ações). Um `document.querySelector('form')` pega
o dela, não o da página — o `entraNoPainel()` do harness fazia isso e o login
falhava só na prévia. Seletor pelo que se quer (`form[action="/dashboard/login"]`).
Os scripts do site usam id, classe ou `data-action` (a faixa usa `previa-*` e
`data-acao`, de propósito), então não esbarram nela.

**Os segredos da prévia, sem conta da Cloudflare.** O que o build publica
(`npm run previa`, README "Prévia de PR") se prova sem token nenhum:
`tests/previa-publica.test.js` roda o **wrangler de verdade** apontado para uma
API falsa (`CLOUDFLARE_API_BASE_URL`) e confere a publicação que chega — os
segredos como `secret_text`, `AMBIENTE = "previa"`, o KV `fotos-previa` e
nunca o de produção, nenhum valor no log. Do lado de lá, na prévia publicada,
o sinal é `config.signing` no `/api/healthz`: o script sempre leva um
`SIGNING_SECRET`, então `false` quer dizer que o build não rodou o script.

### Sem JavaScript

```js
const ctx = await browser.newContext({ javaScriptEnabled: false });
```

A galeria já usou masonry calculado por JS, e sem ele os cards colapsavam para
4px e se empilhavam no mesmo ponto. Hoje é uma grade uniforme em CSS puro, sem
depender de script — mantenha assim, e teste com JS desligado qualquer mudança
de layout.

---

## 4. Dirigindo os endpoints direto

Para o que não precisa de navegador. Todos exigem `Sec-Fetch-Site: same-origin`
(o portão de CSRF roda antes do roteamento):

```bash
# CSRF: escrita cross-site tem de morrer antes de qualquer handler
curl -s -o /dev/null -w '%{http_code}\n' -X POST http://localhost:8787/api/events \
  -H 'Sec-Fetch-Site: cross-site' -H 'Content-Type: application/json' -d '{}'   # 403

# HEAD responde como GET, sem corpo e sem gravar em KV
curl -sI -o /dev/null -w '%{http_code}\n' http://localhost:8787/            # 200

# Login real → o cookie de sessão. O token é obrigatório com o secret do
# Turnstile configurado (§2, pegadinha 3); sem ele: Location /dashboard?error=ts
curl -s -i -X POST http://localhost:8787/dashboard/login \
  -H 'Content-Type: application/x-www-form-urlencoded' -H 'Sec-Fetch-Site: same-origin' \
  -d 'password=Senha-De-Teste-2026!' -d 'cf-turnstile-response=teste' | grep -i set-cookie
```

**Cuidado com o rate limit ao repetir testes**: `/api/removal-request` e o login
têm limites por IP. Reiniciar o harness zera tudo, porque o KV é em memória.

---

## 5. Rodando o smoke test do deploy localmente

Um check do `deploy.yml` já ficou dois deploys sem nunca executar — `set -e`
fazia a primeira falha esconder as seguintes — e era incapaz de passar. Por isso
o smoke saiu do YAML para `scripts/smoke.sh`, o **mesmo** script que o
`deploy.yml` roda contra a produção depois de promover. Rode contra o
`wrangler dev` antes de subir:

```bash
npm run smoke:local     # = bash scripts/smoke.sh http://127.0.0.1:8787
```

Ele relata cada checagem e só reprova no fim, então uma falha não esconde as
outras.

O que ele compara com o Worker mora em variáveis no próprio `smoke.sh`: o
destino do login recusado, o tipo e o cache da fonte. O parser que acha a
fonte pré-carregada é o `scripts/fonte-do-preload.mjs`. O
`tests/smoke.test.js` confere cada um contra o Worker (#181). Se ele reprovar
depois de você mexer no login ou nas fontes, atualize o smoke **no mesmo PR**.
Do contrário, quem reprova é o smoke em produção, e ele dispara a reversão.

Duas coisas que confundem na primeira vez:

- **Com o secret do Turnstile no `.dev.vars`, o login recusado tem de ser
  `?error=ts`**, como em produção. O smoke descobre pelo healthz
  (`config.turnstile`) se o secret existe. Sem secret, a recusa vem da senha
  (`?error=1`), e o smoke aceita.
- **Cada execução faz um login, e o rate limit aceita 10 por IP a cada janela
  de 10 minutos.** Com o secret configurado, a 11ª execução seguida recebe
  `?error=1` do rate limit, e a linha "login sem token barrado" reprova. Não
  é defeito: espere a janela virar.

---

### O navegador dos roteiros vem com limites desligados

O Playwright abre o Chromium com proteções a menos, e um defeito que só aparece com elas
passa no roteiro e chega a quem usa. Três já custaram caro (26/12/2026):

| Desligado por padrão | O que ficava escondido | Onde está ligado |
| --- | --- | --- |
| `--disable-ipc-flooding-protection` (200 trocas de endereço em 10 s; no Safari, 100, com erro) | o visor trocava o endereço a cada foto e travava com a seta apertada (6.35.4) | `verifica-galeria.mjs` |
| `--disable-back-forward-cache` (a página anterior guardada na memória) | o botão voltar reabrir a tela de quem já saiu (no dash, reabria) | `verifica-painel.mjs`, `verifica-novidades.mjs` |
| `--disable-popup-blocking` | `window.open` depois de um `await`, que o navegador de verdade barra | em nenhum: o site não usa `window.open` |

Roteiro novo que mexa com histórico, com a volta ou com janela: ligue a proteção dele com
`ignoreDefaultArgs`.

---

## 5b. Olhar a produção depois do deploy

```bash
npm run olha:producao                          # produção
OLHA_PRINTS=/tmp/prints npm run olha:producao  # e guarda os prints
```

Abre a home, `/suporte` e um projeto público (o primeiro de `/api/recentes`) no
celular e no computador e reprova por erro de script, mensagem de CSP, imagem
quebrada na primeira tela, página que rola para o lado, página que chega sem
compressão ou com o script de robôs da Cloudflare de volta (6.18.3), e se o download de
uma foto não disser o tamanho (só os cabeçalhos são lidos; o Workers descarta o
`Content-Length` de um corpo feito em JS, e nenhum teste local vê, 6.35.1). O workflow **Olha a
produção** faz isso sozinho depois de cada Deploy verde e guarda os prints por 7
dias (#135). Ele **não reverte** nada: quem reverte é o smoke. As fotos saem
borradas nos prints, porque o repositório é público, e a visita não entra na
contagem (`fotos-olha-producao` em `ROBO_UA_RE`).

---

## 6. Checklist antes de abrir PR

- [ ] `npm test` e `npm run lint`
- [ ] **O bug foi reintroduzido e o teste falhou?** Se o teste passa com o bug de
      volta, ele não testa o que você acha. Reintroduza o defeito **como ele
      aconteceria** (ordem, momento, ambiente), não só apagando a linha da
      correção: apagar o `finally` inteiro derrubava o teste antigo das
      degradações; trocar a ordem (o defeito real) não derrubava
- [ ] **Que rota, ambiente ou momento o teste não exercita?** A mutação só
      prova o código que o teste já roda. Pergunte também: a tarefa nasce
      dentro do `waitUntil` ou antes da chamada? O navegador de verdade tem a
      API que o teste supõe? Há outra rota que entrega a mesma coisa?
- [ ] **Interruptor ou promessa de texto** (opção do painel, frase dos Termos,
      "tira do Google"): liste TODAS as rotas que a frase cobre e teste cada
      uma, com o controle ligado e desligado — não só a função que mudou
- [ ] **O título de cada teste novo tem um `expect` que o prova.** "Fica no
      healthz" pede um `expect` sobre o healthz, não sobre o status 200. A
      cobertura sobe do mesmo jeito sem ele
- [ ] **Código executável em documento** (script k6, comando de exemplo) é
      extraído e rodado por um teste, como `tests/ensaio-de-carga.test.js`; o
      que não dá para rodar leva no próprio documento o rótulo "nunca
      executado"
- [ ] **Navegador de app no roteiro:** além do user agent, tire as APIs que o
      app não tem (`addInitScript` apagando `PushManager` e `Notification`,
      como no `verifica:celular`). Só trocar o user agent deixou o botão de
      avisos à vista no roteiro e escondeu dois defeitos (o `#av-btn` que não
      existe no app e o `[hidden]` vencido pelo `display` da classe)
- [ ] **Tudo que escreve fora do site** (Drive, e-mail, AWS) tem trava de
      ambiente NO CÓDIGO, com teste "credencial completa + prévia =
      desligado"; lista de segredos de script de deploy não é trava
- [ ] Mexeu em UI, CSP ou rota → `npm run verifica:navegador` e a verificação
      específica da mudança num navegador, console limpo
- [ ] Mexeu no portão do Drive, no carrossel/fotos da página de projeto ou em
      limite por IP → `npm run verifica:evento`
- [ ] Mexeu na galeria própria (`src/ui/galeria.js`, `src/drive.js`, `vendor/`)
      → `npm run verifica:galeria`, e olhe as capturas (`VERIFICA_PRINTS`)
- [ ] Mexeu no painel (`src/ui/dashboard.js`) → `npm run verifica:painel`, e
      olhe as capturas no celular; mexeu no card de evento → também
      `tests/painel.test.js` (ele aplica a transformação do deploy)
- [ ] Mexeu na prévia (`src/previa.js`) ou numa página que ela marca → `npm
      run verifica:previa`, e olhe as capturas do menu no celular
- [ ] Mexeu em login, healthz, fontes ou algo que o smoke olha → `npm run smoke:local`
      (é o que decide a reversão automática em produção)
- [ ] Mexeu em `deploy.yml` → passo extraído e rodado local
- [ ] Mexeu em `docs/legal/` → `npm run build:legal` e os dois commitados
- [ ] Adicionou `put()` em caminho público → calculou o pior caso contra as
      franquia de escritas do KV (1000/dia no gratuito; no pago, 1 milhão/mês e depois cobra)
- [ ] O check do CodeQL acusou alerta que você não consegue abrir → rode o
      CodeQL localmente (`llms.md`, "CodeQL local") antes de mexer às cegas
