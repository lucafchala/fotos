# Painel: duas seções antigas

Saíram do [`PAINEL.md`](../PAINEL.md): a tabela de cada checagem do roteiro (que é o
próprio `scripts/verifica-painel.mjs`) e o histórico do redesenho de outubro de 2026.

## 15. Como verificar

`npm test` prova que as funções fazem o que as funções fazem — não que o painel
funciona (`docs/VERIFICACAO.md`). O
painel tem três camadas, e nenhuma substitui a outra:

| Camada | Prova | Não prova |
| --- | --- | --- |
| **Testes** (`npm test`; rodam na CI) | o card idêntico nos dois lados e depois do bundle; a estrutura; os selos; o contraste e os nomes dos campos; as contas dos gráficos de Métricas; dado hostil vira texto; o script emitido passa no lint e no tsc | que o painel abre, que o menu abre, que nada vaza para o lado |
| **`npm run verifica:painel`** (local e na CI, Chromium) | o fluxo do dono por aparelho, no Worker de verdade; layout; CSP; chaves do KV | o Safari do iPhone em si; o que só a plataforma garante (workerd, cota real) |
| **Olhar as capturas** (`VERIFICA_PRINTS`) | a aparência: o roteiro prova comportamento, não beleza | — |

**`verifica:painel`, `verifica:galeria`, `verifica:evento`, `verifica:previa`,
`verifica:celular` e `verifica:envio` rodam na CI**, em todo push e PR, no job *Roteiros no navegador (Chromium)* do
`checks.yml` (#232). O `verifica:navegador` não: ele precisa de um Worker de pé
com projetos semeados. Rodar o `verifica:painel` e olhar as capturas continua
sendo item do checklist do PR (`.github/pull_request_template.md`).

### 15.1 O que os testes prendem

| Arquivo | O que prende sobre o painel |
| --- | --- |
| `tests/painel.test.js` (23 testes) | as quatro garantias do card (§5); o conteúdo do card (ações com rótulo e menu, rótulos do menu conforme o estado, selos escritos, data em dd/mm/aaaa por texto, modo de seleção, dado hostil); a estrutura (uma nav com as seis seções e uma só saída, o selo de pedidos com lugar próprio, oito abas, todo `for=` apontando para um `id`, chips com um só pressionado, cinco grupos em Ajustes — Site, Dados, Conta, Links, Sobre — com os dois blocos sensíveis, a versão igual à do `package.json`, lista vazia); a acessibilidade (o toast como região viva; o contraste AA dos tokens de texto sobre os três fundos e de cada selo de status sobre a própria cor; nenhuma cor de texto `#…` em estilo em linha; nome para todo campo — rótulo, `aria-label` ou `<label>` em volta — e o `aria-label` das URLs de foto) |
| `tests/metricas-painel.test.js` (19 testes) | as contas dos gráficos de Métricas (v2, #215), tiradas do script do painel como a página as recebe e executadas no node: a escala do eixo nunca corta o maior valor, dia sem contagem não vira zero, comparação só com base inteira, nenhum `NaN` no SVG, rótulos do eixo x terminando em hoje |
| `tests/contas-painel.test.js` | Contas: o agrupamento por dia, a contagem e a soma, o aviso de repetido, e o valor digitado lido como o servidor lê |
| `tests/painel-uso.test.js` | o aviso sem rede em português, o tempo do toast, o índice de Ajustes apontando para grupos que existem, a seta dos seletores |
| `tests/scripts-embutidos.test.js` | o `<script>` que o painel **emite** passa no lint (`no-undef`, `no-use-before-define`…) e no tsc, com os tipos de `tests/helpers/scripts-embutidos.d.ts` |
| `tests/rendered-pages.test.js` | o JavaScript emitido é sintaticamente válido (`vm.Script`) e `<script>`/`</script>` ficam balanceados; "painel: dado guardado não vira marcação" (id, status e miniatura hostis); "estrutura do HTML emitido" (nenhuma tag órfã nem aberta) |
| `tests/security.test.js` | "pares cliente/servidor": `esc`, `safeUrl`, `hojeEmSaoPaulo`, `byDate` e `convertDriveUrl` extraídos do fonte e executados contra os do servidor; os endpoints que o painel chama (destaque, CRUD, backup, senha…) |
| `tests/fuso.test.js` | "Atrasado" na virada do dia em São Paulo (às 22:30 ainda é o mesmo dia): a função do servidor e o selo da primeira pintura — não a cópia do script |
| `tests/index.test.js` | "editar as fotos de capa" (4 testes): a capa segue a lista (tirar a última foto tira a capa, trocar a primeira troca), o registro antigo só com capa a mantém no "Ocultar", e um `PUT` sem `photos` (o "Destacar") não mexe nela |
| `tests/agenda.test.js` | o selo de agenda chega ao campo do painel, escapado |
| `tests/galeria.test.js` | o card leva a `/galeria/<slug>` |
| `tests/login-turnstile.test.js` | o login com Turnstile: sem token não se entra, a resposta é a mesma com senha certa ou errada, e a tela traz o widget com o botão desabilitado até o token |

### 15.2 `npm run verifica:painel`

```bash
npm run verifica:painel                       # = node --import ./scripts/node-com-workers.mjs scripts/verifica-painel.mjs
VERIFICA_PRINTS=/tmp/prints npm run verifica:painel   # salva as capturas
```

Não precisa do `wrangler dev`. Sai com 1 se alguma checagem falhar, e roda em uns
40 segundos (mais devagar com a máquina ocupada): o aviso da vez sai na hora, por
`someAviso()`, em vez de se esperar os 3 s dele. Roda também na CI (§15, acima).

**Como funciona.**

- `scripts/worker-local.mjs` sobe o **`src/index.js` de verdade** num servidor
  HTTP local, sem mudar uma linha: KV em memória (um `Map`; cada `put` fica em
  `escritas`), Durable Objects de verdade (as classes de `src/counters.js` sobre
  armazenamento em memória, `tests/helpers/do.js`), Turnstile que aprova, Resend
  que aceita (e anota cada envio em `emails`) e **qualquer outro host recebendo
  599** — nada sai da máquina, e um
  `fetch` novo esquecido aparece como erro em vez de ir à internet. É o "harness
  local" de `docs/VERIFICACAO.md` §2, agora versionado.
- `scripts/node-com-workers.mjs` é um gancho de resolução do Node, registrado
  com `--import` **antes** do primeiro import: troca `cloudflare:workers` (que só
  existe no workerd) pelo dublê de `tests/stubs/cloudflare-workers.js` — o mesmo
  que o vitest usa por `resolve.alias`. Um lugar só decide o que esse módulo é
  fora do workerd.
- `entraNoPainel()` faz o login pelo **formulário de verdade**. O widget do
  Turnstile nunca carrega ali, então o token vai num campo escondido criado na
  hora, e o envio é por `form.submit()` (o script do login segura o clique até o
  widget devolver um token). Aceita uma senha (a semeada, se não disser outra) e
  lança "login recusado" quando o servidor a recusa — é assim que o roteiro prova
  que a senha antiga deixou de entrar.
- Cada aparelho ganha um Worker novo (a troca de senha de um não atrapalha o
  outro): **iPhone 390 × 844 @3**, **Android 360 × 780 @2** (os dois com toque e
  `isMobile`) e **computador 1440 × 900 @1**. Cada cenário roda dentro de
  `cenario()`, que registra a exceção e segue: uma falha não esconde as outras
  (a mesma lição do `smoke.sh`).
- A semente é um painel com cara de uso real: cinco eventos (um destaque, um
  familiar, um "Em edição" com prazo vencido, um "Em breve" em revisão, um oculto
  e privado), quatro categorias, o selo de agenda e dois pedidos de remoção
  pendentes — um no array antigo `removal_requests` e outro na chave própria
  `removal_request:<id>`, os dois formatos que produção tem logo depois do
  deploy da v2.0 (#198). As **Métricas** ganham uma série sintética de 100 dias
  (`metricasDeExemplo()`, de `src/previa.js` — a mesma das "métricas de
  exemplo" da prévia), mais um histórico anterior à série num dos projetos, para
  o "Total desde o início" ser maior que a soma dos dias. As datas dos eventos
  não dependem do dia em que roda: o prazo
  vencido é de janeiro/2026 e o outro, de 2099. As capas do `lh3`
  são interceptadas e viram um pixel (vermelho — por isso as miniaturas das
  capturas são quadrados vermelhos).
- Chromium: `CHROMIUM_PATH`, ou o `chromium-<n>/chrome-linux64/chrome` mais novo em
  `PLAYWRIGHT_BROWSERS_PATH` (padrão `/opt/pw-browsers`, onde ele vem
  pré-instalado nas sessões). Sem esse diretório — é o caso da CI —,
  `chromiumLocal()` devolve `undefined` e o playwright-core usa o Chromium que o
  `checks.yml` instala (`npx playwright-core install --with-deps chromium`).

**O fluxo**, em cada aparelho: entrar → criar um evento → editar e marcar
entregue → ocultar pelo menu → resolver um pedido → métricas → trocar a senha (a
antiga é recusada, a nova entra) → "Sair dos outros aparelhos" (um segundo
aparelho logado cai no login; este fica) → a sessão cair no meio de uma edição (e
o rascunho voltar) → excluir o evento de teste. No computador, o roteiro também
baixa o backup — e a linha "Último backup" passa a dizer hoje — e confere o aviso
de Ajustes sujo (depois de trocar a senha), e, no fim, vê o backup com a sessão
caída levar ao login.

**O que cada checagem quer dizer** (237 em 18/10/2026: duas da página-canário da
CSP, 77 em cada celular e 81 no computador; o número muda quando alguém
acrescenta uma — não é contrato):

| Checagem | O que prova / se falhar, olhe |
| --- | --- |
| a navegação é a barra de baixo, de ponta a ponta (celular) / a barra lateral (computador) | a caixa da `nav.nav`: no celular, a borda de baixo na borda da tela e largura cheia; no computador, colada à esquerda e alta. CSS da estrutura (§3) |
| **nada vaza para o lado, em nenhuma seção** (página na escala 1) | para cada seção, `scrollWidth` do documento ≤ largura do **aparelho** e `visualViewport.scale` ≥ 0,99. É o defeito do §13; em qual seção falhou vem no detalhe |
| todo elemento com hidden está mesmo escondido | na carga, todo `[hidden]` com `display: none` calculado. Uma classe com `display` vencia o `hidden` (§16): o selo de Pedidos vazio e o resumo das Métricas |
| (celular) todo alvo de toque da lista tem pelo menos 44 px | botões, `a.act`, campos (`input` menos caixas de seleção) e seletores à vista de `#tab-events`, e as abas da nav; **só** a seção Eventos (o modo de seleção, na linha seguinte) |
| (celular) no modo "Selecionar vários", cada caixa e o "Todos" têm 44 px, e o toque no canto de cima de uma caixa cai no rótulo | liga `#mass-toggle`; conta as `label.evt-check-alvo` (uma por card, cada uma com 44 × 44) e mede a `label.mass-selall` (44 px de altura); `elementFromPoint` 3 px dentro do canto de cima do primeiro card, fora dos 17 px da caixa, devolve o rótulo. Desliga de novo antes do resto do roteiro. Sem o rótulo, ou com a caixa de 17 px, falha |
| (celular) com "Selecionar vários" ligado, a barra cabe no aparelho | `#mass-bar`: `scrollWidth` ≤ `clientWidth` + 1, e a borda direita de cada elemento dela ≤ a largura do **aparelho**, não de `innerWidth`. Sem os pares empilhados, a barra tinha 398 px e cortava o "Aplicar acesso" (§13) |
| (celular) todo alvo de toque da folha do formulário / de Pedidos / de Ajustes tem pelo menos 44 px | a mesma medida (`alvosPequenos()`), na folha com os seis blocos abertos, em `#tab-requests` e em `#tab-settings`. Pegou o "Adicionar foto" (35–40 px) e o × de excluir categoria (20 px) |
| (celular) os toggles da folha têm 44 × 44, e o toque 3 px abaixo da borda de cima do primeiro cai nele | cada `label.toggle` à vista em `#overlay`, medido com os blocos abertos (antes de fechá-los): 44 × 44, e `elementFromPoint` no primeiro. Com o toggle de 26 px, falha |
| (celular) campo com letra de 16 px | `font-size` calculado de `#evt-search` ≥ 16 |
| a lista mostra os 5 eventos; o card escreve o estado; o card mostra o prazo | o card nos casos da semente: "Em edição" e "Atrasado" no evento atrasado; "prazo 10/01" |
| filtros: a conta é a da lista, no singular quando é um, e a lista vazia diz a combinação | chip Ativos → "5 eventos ativos"; com a categoria Casamento → "1 evento ativo"; chip Todos → "1 evento" e um card; chip Em edição → `Nenhum evento com status "Em edição" na categoria "Casamento".`; sem filtro, de volta → "5 eventos" (§4.1) |
| (computador) o "Todos" acompanha as caixas | com "Todos" marcado, desmarca a primeira caixa: o "Todos" desmarca; remarca: ele volta. Sem o acerto no `change` da lista, só o próximo redesenho o corrigia |
| (computador) a seleção só tem o que está à vista | liga o modo, marca "Todos" (5 selecionados), filtra para "Em edição" (um card): a conta diz "1 selecionado" e um só card está marcado. Depois, o filtro volta e o modo se desliga. Sem a poda (§4.4), a conta ficava em 5 |
| (computador) campo em foco ganha o contorno de 2 px (busca e categoria) | o `outline` calculado de `#evt-search` e de `#category-filter`, com o foco no teclado: `solid 2px rgb(192, 160, 96)` (§12) |
| (computador) no Tab, toda parada da lista / da folha / das Métricas / de Pedidos / de Ajustes mostra o contorno de foco, sem corte | `varreFoco()`: anda pelo Tab, como quem usa teclado, a partir de `#evt-search` (lista), do slug com os seis blocos abertos (folha), do chip "7 dias" (Métricas), do primeiro botão de Pedidos (com um Tab antes, para o foco ser de teclado) e do campo do selo (Ajustes). Em cada parada — campos, toggles, botões, chips, `summary`, o gráfico — exige um contorno à vista (no próprio elemento, no trilho do toggle ou na caixa em volta; `outline` ou o anel de `box-shadow`) que nenhum ancestral com `overflow` corte. O detalhe diz qual parada e qual caixa. Foi o que achou os toggles sem foco e os chips cortados pela faixa que rola (§12) |
| com a folha do formulário aberta, a página atrás fica inert; fechada a folha, a página volta a responder | `#app.inert` (§12) — `openForm` liga, `closeForm` desliga |
| a folha nova não tira o foco de quem já está num campo | com a folha de evento novo recém-aberta, o foco vai para o título; 250 ms depois, continua lá — o foco automático da URL (100 ms) só vem se ninguém estiver num campo (§16) |
| o atalho abre o bloco recolhido | `irParaBloco` em "Prazo e status" |
| criar um evento; o evento novo aparece, "Em edição" | `POST /api/events` pelo formulário, e a lista redesenhada **no navegador** (o card de `toString()`) |
| o aviso de criar diz quando o site mostra a mudança | a regex `/O site mostra em até 1 min/` no toast da criação (§6.2) |
| evento novo com só a URL: fechar pergunta antes de descartar | digita só o slug e fecha: aparece o "Descartar alterações?" (o slug entra no `snapshotForm`), e "Cancelar" mantém a folha |
| bloco recolhido mostra o resumo | `atualizaResumos` ("Em edição") |
| colar e remover fotos atualiza o resumo do bloco | cola dois links pelo "Colar vários links": o resumo de "Fotos e Drive" diz "2 capas"; remove uma: "1 capa" (remove a outra no fim — nada é salvo) |
| "Escolher do Drive" mostra as 8 fotos, sem o vídeo, e cabe na tela | abre a janela com um Drive simulado (`driveFalso`) e mede miniaturas, alvos e bordas |
| marcar, desmarcar e usar põe as fotos nos campos, na ordem | confere os endereços gravados nos campos: os mesmos de um link colado |
| o que já é capa não se escolhe de novo, e Esc fecha só a janela | reabre a janela: as duas capas vêm desabilitadas, e o foco volta ao botão |
| editar e marcar entregue; o card passa a dizer "Entregue" | `PUT /api/events/<id>` e o redesenho |
| o aviso de editar diz quando o site mostra a mudança | a mesma regex, no toast da edição (§6.2) |
| "Novas fotos": religar reinicia o contador; salvar sem mexer, não | liga o aviso e salva (grava a hora); edita de novo, liga-desliga-liga sem salvar no meio e salva (a hora muda); salva sem mexer (a hora fica). Lido do KV do `worker-local` (§6.2) |
| "⋯" abre o menu | `aria-expanded="true"` e o menu visível |
| (celular) o menu é uma folha embaixo, ao alcance do polegar, com itens de 48 px | a caixa do menu termina abaixo de 60% da altura da tela e todo item mede pelo menos 48 px (§13: a ordem das regras de toque no CSS) |
| (computador) menu no teclado | o foco entra no 1º item ("Destacar"), a seta desce ("Ocultar"), `Esc` fecha e devolve o foco ao "⋯" |
| "Ocultar da galeria" pelo menu, e o card ganha o selo "Oculto" | `PUT` com `{ visible }`, toast e selo |
| "Ocultar" não desfaz o que outro aparelho editou | antes do clique, o roteiro grava um `eventCredits` novo direto no KV (como outro aparelho faria); depois do Ocultar, o KV tem `visible: false` **e** o `eventCredits` de lá — o `PUT` manda só `{ visible }` (§10) |
| a navegação avisa 2 pedidos pendentes | `#requests-badge` com a contagem da semente |
| resolver um pedido (e o aviso da navegação cai para 1) | `PUT …/resolve` e `loadRequests()` atualizando o selo |
| métricas abrem com os números do período | os seis `.resumo-lab`: Visitas, Abriram o Drive, Abriram a galeria, Fotos baixadas, Taxa de abertura, Hoje |
| a aba tocada fica com o branco da ativa | a cor de `nav.nav [data-tab="metrics"]` depois do toque (ou do clique), passada a transição: `rgb(240, 235, 229)`. No toque a aba fica "em hover", e a cor do hover apagava a da ativa |
| (celular) o seletor de projeto das métricas tem 44 px | altura de `#metrics-projeto` ≥ 44 |
| o número vem comparado com o período anterior | o primeiro `.resumo-delta` diz "vs. 30 dias antes" (a seta, e "alta de"/"queda de" para o leitor de tela) |
| gráfico de 30 dias, três linhas e a legenda | o SVG de `#grafico-acessos` com `data-pontos="30"`, três `path` de linha e três itens em `#acessos-legenda` |
| "7 dias" redesenha o gráfico com 7 pontos | o chip do período (`aria-pressed`) e `data-pontos="7"` — sem pedir nada ao servidor |
| tocar (celular) / passar o mouse (computador) no gráfico mostra o dia e os dois números | `#dica-acessos` visível, com "Visitas" e "Abriram o Drive" |
| a dica cabe na tela | a caixa da dica entre 0 e a largura do aparelho |
| a dica não cobre o ponto que descreve (5 posições) | em cinco lugares do gráfico, nenhum ponto visível da cruz cai dentro da caixa da dica (§8). No celular a dica não cabe ao lado da cruz no meio — foi assim que o primeiro desenho escondia o próprio ponto |
| (computador) no teclado, a seta anda um dia e o leitor de tela ouve; Esc esconde a dica | foco em `#grafico-acessos`, `ArrowLeft` troca o dia da dica e escreve em `#acessos-anuncio`; `Escape` esconde |
| (computador) o gráfico em foco tem o anel dourado | o `box-shadow` calculado de `#grafico-acessos` com o foco: `rgb(192, 160, 96) 0px 0px 0px 2px` (§12) |
| (celular) tocar fora do gráfico esconde a dica | o toque no canto da tela fecha a dica |
| "Ver como tabela" abre os 7 dias | `#acessos-tabela` com 7 linhas e `aria-expanded="true"` no botão |
| dia da semana com 7 colunas | as `[data-coluna]` de `#grafico-semana` |
| modos do portão com contagem e % | as três `.barra-rot` de `#grafico-portao`, cada uma com um "%" |
| tocar num projeto foca os gráficos nele; tocar de novo volta a todos | o item do ranking com `aria-pressed="true"`, o `#metrics-projeto` escolhido e o primeiro número do resumo mudando; de novo, o filtro vazio |
| CSV da série por dia | o download `metricas-por-dia-AAAA-MM-DD.csv`, que começa com `dia,slug,titulo,visitas,abriram_drive` |
| aba Galeria das métricas (3.1) | `role=tablist` com `aria-selected`/`tabindex`, abas de 44 px no toque, cartões "Abriram a galeria", "Fotos baixadas" e "Baixadas por abertura" com a variação, as duas curvas, o ranking de capítulos ("Abertura", "Cerimonia", "Festa") só no projeto com capítulos, o CSV `galeria-por-dia-AAAA-MM-DD.csv` com `,festa,`, setas/Home/End no teclado e a volta para Geral |
| as métricas desenhadas não vazam para o lado | a mesma medida do vazamento, com os gráficos desenhados |
| ajustes em cinco grupos (o último diz a versão) | `.grupo-titulo`: Site, Dados, Conta, Links, Sobre |
| trocar a senha | a confirmação digitada (`TROCAR`) e o toast |
| com o segundo aparelho dentro, há duas sessões abertas | um segundo contexto do navegador entra com a senha nova; o KV passa de uma para duas `admin_session:*` |
| "Sair dos outros aparelhos" pede uma confirmação simples (sem digitar) e o aviso diz "1 sessão encerrada." | abre o `confirmDialog` **sem** campo de digitação, confirma, e o toast conta as sessões; o botão volta a habilitar |
| no KV só fica a sessão deste, e o corte (o marcador de revogação) fica gravado | depois do clique sobra só a `admin_session` deste, e `admin_sessions_corte` traz `antes` (número) e `exceto` (o sha256 do token atual) |
| o outro aparelho, no gesto seguinte, cai no login — mesmo com o registro posto de volta no KV (o marcador o recusa) | o registro apagado é recolocado no KV à mão (a renovação de um local com cache velho); a próxima ação cai no login |
| o registro ressuscitado é apagado de novo | o `verifySession` derruba e apaga o registro que o marcador recusou |
| este aparelho continua logado depois do corte (a sessão dele é mais velha que o corte) | recarregar devolve o painel, não o login |
| recarregar a página volta para a mesma seção | `sessionStorage` e `voltaParaSecao()` |
| a senha antiga não entra mais | depois do "Sair", `entraNoPainel()` com a senha da semente lança "login recusado" |
| entrar de novo com a senha nova | entra com a senha nova pelo formulário e chega à `nav.nav` sem `?error=` |
| (computador) "Baixar backup" baixa `fotos-backup-AAAA-MM-DD.json`, com a lista de eventos | `waitForEvent('download')`: o nome casa `/^fotos-backup-.*\.json$/` e o JSON tem `events`. Grava só `backup:ultimo` no KV (§9, §14) |
| (todos) sem backup baixado, a linha de Ajustes avisa "Nenhum backup baixado ainda." em âmbar | `#backup-ultimo` com esse texto, a classe `aviso` e o fundo âmbar calculado (a semente não tem `backup:ultimo`) |
| (computador) "Baixar backup" muda a linha para "Último backup: hoje", sem recarregar e sem o aviso | assim que o `fetch` do backup termina, `#backup-ultimo` vira "Último backup: hoje" e perde o âmbar, sem reload |
| (computador) recarregar a página mantém "Último backup: hoje" | o servidor gravou `backup:ultimo` no download e a página o leu na abertura |
| (computador) Ajustes com texto não salvo: recarregar pergunta "Sair do site?" uma vez, e a página fica | `#cat-new` preenchido e `reload()`: um diálogo `beforeunload` (dispensado, a recarga para e o texto continua). Uma marca na janela prova que não recarregou (§9) |
| (computador) Ajustes sem texto não salvo: recarregar não pergunta nada | campo limpo e `reload()`: nenhum diálogo, e a marca some, porque a página recarregou |
| desligar e religar o aviso conta como alteração (fechar pergunta antes de descartar) | numa edição aberta, liga-desliga-liga o aviso de novidade e fecha: aparece o "Descartar alterações?" (o `snapshotForm` inclui `alertWasActive`), e "Cancelar" mantém a folha |
| com a sessão caída, salvar leva ao login sem o "Sair do site?" | apaga as sessões do KV, escreve uma nota e salva: a página navega para o formulário de login e nenhum diálogo nativo (`beforeunload`) aparece (§6.3) |
| entrar de novo devolve a edição aberta | depois do login, a folha reabre com a nota no campo e o toast "Sua sessão tinha expirado. Recuperei…" |
| salvar o rascunho grava a nota e reinicia o contador do aviso religado | no KV, `internalNotes` é a nota, `photosAlert.active` é verdadeiro e `addedAt` mudou |
| excluir (com a confirmação digitada) | digita o título; o toast diz "excluído" e o card some |
| com a confirmação aberta, a página atrás fica inert; fechada, volta a responder | `#app.inert` durante o `confirmDialog` e o estado de antes devolvido ao fechar |
| (computador) "Baixar backup" com a sessão caída leva ao login, sem o JSON do erro | no fim do roteiro, para não precisar de sessão depois: apaga as sessões do KV e clica no backup; o 401 leva ao `form[action="/dashboard/login"]` (§9) |
| (celular) os botões da confirmação têm 44 px | as alturas de `.confirm-foot button` na confirmação de excluir (eram 40) |
| nenhum erro de JS | nenhum `pageerror` na sessão toda |
| nenhuma mensagem de CSP no console | nenhuma mensagem de CSP no console, aplicada ou report-only (o filtro é o de `scripts/vigia-csp.mjs`); o roteiro abre com a página-canário que prova que o vigia enxerga um script e um handler sem nonce e que a política os bloqueia |
| o fluxo só grava o que deve no KV (17 escritas; 18 no computador) | as chaves gravadas ⊆ `admin_password`, `admin_session:*`, `admin_sessions_corte`, `events`, `removal_request:*` (+ `backup:ultimo`, só no computador). É o guarda da cota (§14): uma chave nova aqui tem de ser decisão, não surpresa |

As dezessete escritas por aparelho são: a sessão do login; seis em `events`
(criar, editar e marcar entregue, os três salvamentos do aviso "Novas fotos",
ocultar); uma em `removal_request:<id>` (resolver — só a chave do pedido
resolvido, #198); a senha **e** o marcador `admin_sessions_corte` da troca de
senha; o marcador do "Sair dos outros aparelhos"; a sessão do segundo aparelho
(entra e logo cai); duas sessões novas do aparelho do roteiro (depois da troca de
senha e depois da queda simulada); e duas em `events` (salvar o rascunho
recuperado e excluir). O computador grava ainda uma em `backup:ultimo` ao baixar
o backup — 18 no total, porque só ele baixa. A senha antiga recusada não grava
nada.

**O que o roteiro não prova.** Chromium emulando um celular não é o Safari do
iPhone: o roteiro prova os **critérios** que causam o zoom (fonte menor que 16
px, conteúdo mais largo que a tela), não o Safari. O "pronto quando" do #220 —
"entrar, criar e editar um evento, marcar entregue, responder um pedido de
remoção e trocar a senha, só pelo celular e sem zoom" — roda inteiro aqui.

### 15.3 Escrevendo uma checagem nova

- Use `registra(ok, nome, detalhe)` dentro de `cenario()`; o `detalhe` só
  aparece na falha — ponha nele o valor medido.
- Depois de uma ação que mostra toast, chame `someAviso(page)` antes da próxima
  que também espera um toast: o aviso fica na tela por 3 s ou mais, e `aviso()` leria o antigo.
  `someAviso()` o tira na hora, como o temporizador dele faria.
- Para esperar a folha fechar: `waitForSelector('#overlay.open', { state:
  'hidden' })` (§16).
- Toque no celular, clique no computador: `aciona(locator, toque)`.
- Vai checar foco? Use `varreFoco(page, escopo, inicio)`: ela anda pelo Tab e
  devolve as paradas sem contorno à vista ou com o contorno cortado.
- Mexeu no que o fluxo grava no KV? Atualize a lista permitida **de propósito**.

### 15.4 Olhando o bundle de verdade

Código que vira texto se testa **depois** da transformação do deploy — o teste do
card faz isso. Para ver o que o deploy realmente publica (§5):
`npx wrangler deploy --dry-run --outdir <pasta>`; não publica nada.

## 18. Histórico do redesenho

**Antes** (o painel que o #220 descreve: "~1900 linhas de template" quando foi
aberto). Ele tinha crescido por acréscimo:

- **Quatro abas de texto no topo** — Eventos, Métricas, Config., Solicitações —,
  com o contador de pendentes grudado no texto da última. Rolar de volta para o
  topo era o preço de trocar de seção.
- **Seis botões de ícone por linha de evento**, todos do mesmo tamanho e sem
  rótulo (destaque, olho, galeria, editar, duplicar, lixeira; só `title` e
  `aria-label`). O estado — destaque e oculto — era a **cor** de dois ícones, e o
  filtro de status um `<select>`. Em 360 px sobrava pouco para o título, e a
  correção foi "só no CSS", com um comentário admitindo que o card era escrito
  duas vezes.
- **Um formulário de ~20 campos numa coluna só**, sem rótulos ligados aos campos
  (não havia `for=`: tocar no texto não focava o campo, e o leitor de tela lia o
  campo sem nome).
- **"Config." misturando** selo de agenda, categorias, backup, planilhas e senha
  numa rolagem só; a "zona de perigo" era a única separação.
- **Dois pontos de quebra de layout** (599 e 600 px).

**O pedido** (#220, do dono, em 29/09/2026, "para um momento mais calmo"): barra
de baixo no celular; formulário em blocos recolhíveis, o essencial primeiro;
botões de verdade — 44 px, "Salvar" fixo no rodapé, ação destrutiva separada e
com confirmação; lista em cartões com filtro rápido de status; retorno de ação
(carregando, salvo, erro). Restrições que não mudam: sem build de front-end, sem
handler inline, sem escrita a mais no KV, scripts emitidos no lint e no tsc,
pares cliente/servidor presos. **Pronto quando**: o dono consegue, só pelo celular
e sem zoom, entrar, criar e editar um evento, marcar entregue, responder um
pedido de remoção e trocar a senha.

**Depois** (10/10/2026):

- uma nav com ícone e rótulo (Eventos, Pedidos, Métricas, Ajustes), barra
  lateral ou de baixo conforme a tela;
- filtros em um bloco só, com chips de status;
- o card com miniatura maior, linha de meta e estado escrito; "Editar" e "Galeria"
  com rótulo; o resto no "⋯", com a exclusão separada — e **uma função só** para
  o servidor e o navegador (e o achado do `keepNames`, §5);
- o formulário em seis blocos recolhíveis, com atalhos, resumos e validação que
  abre o bloco certo;
- Ajustes em três grupos e ações sensíveis marcadas; Métricas ganharam os blocos
  de resumo (o contêiner existia vazio);
- 16 px nos campos, alvos de 44 px, sem realce de toque, e o vazamento lateral
  corrigido (`minmax(0, 1fr)`);
- `tests/painel.test.js` e `npm run verifica:painel` (e, para ele, o
  `worker-local.mjs`, o gancho `node-com-workers.mjs` e o harness do
  `docs/VERIFICACAO.md` §2, agora versionado).

**O que não mudou**: os endpoints, os ids dos campos, `data-onclick` e
`data-action`, a tela de login e as escritas no KV.

**Depois do redesenho, na v2.0** (o mesmo PR #236):

- a seção **Métricas** virou o painel de gráficos do §8 (#215), com o endpoint
  novo da série por dia;
- **Ajustes** ganhou o quarto grupo, **Sobre**, com a versão do site (2.0.0) e o
  resumo do que ela trouxe; a versão também aparece na barra lateral;
- o texto passou a **contraste AA** (inclusive os selos e as linhas de e-mail dos
  pedidos), o **toast virou região viva**, o que fica atrás de um diálogo passou
  a `inert`, todo campo ganhou nome e contorno de foco, e no celular os campos
  têm 44 px e os itens do menu "⋯", 48 px (§12, §13);
- a **lista de eventos** conta e explica o que mostra: a contagem é a da lista
  filtrada (com uma categoria escolhida, não o site inteiro), "1 evento ativo"
  no singular, e a lista vazia diz a combinação de filtros (§4.1);
- o **aviso de novidade** desligado e religado na mesma edição reinicia o
  contador, como a dica do campo prometia (§6.2);
- esvaziar as **fotos de capa** tira a capa do evento — antes a antiga ficava, e
  uma foto retirada continuava no card da galeria e no topo da página do
  projeto (§6.2);
- a **sessão que cai no meio de uma edição** leva ao login sem o "Sair do site?"
  do navegador, e o rascunho volta ao entrar (§6.3);
- o **selo de Pedidos** não aparece mais vazio com zero pendentes: `hidden`
  esconde sempre, em toda a página (§16);
- "**Sem categoria**" tira a categoria de um evento (o servidor recusava o
  vazio), e "**Ocultar/Mostrar**" manda só a visibilidade — mandava o evento
  inteiro e desfazia o que outro aparelho tivesse editado (§10);
- o formulário percebe a **URL digitada** num evento novo (fechar pergunta, e o
  rascunho a devolve) e o resumo do bloco acompanha **adicionar, remover e colar
  fotos**; a folha nova não rouba mais o foco de quem já está num campo (§16);
- a **aba ativa** fica branca também no celular (o hover do toque a apagava);
  "Adicionar foto", os botões das confirmações e o × de excluir categoria
  passaram a 44 px no toque; e o CSS do desenho antigo que nada usava saiu;
- os **pedidos de remoção** passaram a uma chave por pedido (#198): resolver
  grava só o registro do pedido (§14);
- as páginas curtas do painel ("temporariamente indisponível", "não
  configurado") viraram documento de verdade, legíveis no celular;
- numa **prévia de PR**, a faixa "PRÉVIA" fica por cima do painel, com o menu
  "Testes" (README, "Prévia de PR");
- nas telas de toque, as caixas do "Selecionar vários" e os toggles passaram a
  receber o toque em 44 × 44 (o tamanho visível segue o mesmo; §13);
- a **seleção em massa** só tem o que está à vista (filtrar tira da conta o que
  saiu da lista, §4.4), e a barra do "Selecionar vários" empilha os pares no
  celular (§13);
- o **backup** com a sessão expirada leva ao login, em vez de mostrar o JSON do
  erro, e Ajustes com texto não salvo pergunta antes de sair (§9);
- o **"Sair dos outros aparelhos"** (Ajustes → Conta) encerra a sessão do painel
  nos outros aparelhos pelo marcador `admin_sessions_corte` no KV — a mesma
  `encerraOutrasSessoes` da troca de senha —, e o **lembrete do último backup**
  (Ajustes → Dados) diz quando foi o último download, pela chave `backup:ultimo`;
  o roteiro do painel passou a 235 checagens (hoje, 17 escritas por aparelho e 18
  no computador).

---
