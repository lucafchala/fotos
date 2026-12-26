# O painel por dentro

Referência do painel administrativo (`/dashboard`) como ele é desde o redesenho
em blocos de out/2026 (#220): o mapa das seções, o que cada bloco faz e **qual
endpoint cada ação chama**, como o card de evento é montado (é código que vira
texto, e isso tem regras), o formulário e o passo a passo para acrescentar um
campo, as decisões de acessibilidade e de celular, e como verificar sem confiar
só no `npm test`.

O README tem o resumo (seção "Painel administrativo `/dashboard`"). A armadilha
mais cara, em umas trinta linhas, está em `RETOMADA.md` §5.14 — leia antes de
mexer no card. O resto está aqui.

Tudo mora em **um arquivo**, `src/ui/dashboard.js` (~6 000 linhas): o CSS, o
HTML e o script da página são uma template string; o script sai minificado em `/painel.<hash>.js`
(`npm run build:min`). `loginHTML()`
desenha a tela de entrada, `dashboardHTML()` desenha o painel, e
`cardProjetoPainel()` e `ICONES` são exportados à parte (§5).

> **Vocabulário.** O painel chama de *projeto* cada item da lista (a chave
> `events` do KV, o mesmo nome do código antigo e da API). *Evento* fica para o
> acontecimento em si e para um evento dentro do álbum Entre Nós (capítulo, ou o
> só para aprovados).

## Sumário

- [1. Para quem e por quê](#1-para-quem-e-por-quê)
- [2. O mapa](#2-o-mapa)
- [3. Navegação: computador e celular](#3-navegação-computador-e-celular)
- [4. Projetos](#4-projetos)
- [5. O card: uma função, dois lados](#5-o-card-uma-função-dois-lados)
- [6. O formulário de evento](#6-o-formulário-de-evento)
- [7. Pedidos de remoção](#7-pedidos-de-remoção)
- [8. Métricas](#8-métricas)
- [9. Ajustes](#9-ajustes)
- [10. Endpoints: o que a página chama](#10-endpoints-o-que-a-página-chama)
- [11. A página por dentro](#11-a-página-por-dentro)
- [12. Acessibilidade](#12-acessibilidade)
- [13. Celular: as decisões](#13-celular-as-decisões)
- [14. Segurança e cota](#14-segurança-e-cota)
- [15. Como verificar](#15-como-verificar)
- [16. Armadilhas](#16-armadilhas)
- [17. Pendências e limitações conhecidas](#17-pendências-e-limitações-conhecidas)
- [18. Histórico do redesenho](#18-histórico-do-redesenho)
- [Documentos relacionados](#documentos-relacionados)

---

## 1. Para quem e por quê

O painel tem **um usuário**: o dono, sozinho, e mais pelo celular do que pelo
computador — no evento, logo depois de entregar as fotos. Foi esse o pedido
que originou o redesenho (#220, aberto em 29/09/2026): o painel tinha crescido
por acréscimo e, no celular, "dava para usar, mas não era confortável".

O que ele guarda é o que o site mostra (eventos, categorias, selo de agenda)
mais dados pessoais (pedidos de remoção, com e-mail e telefone, e o log de
consentimento). Por isso: falha fechado, não é indexável, nada fica em cache
(`Cache-Control: no-store`) e "Sair" manda o navegador limpar o que guardou
(`Clear-Site-Data`). Sessão e senha estão no README, em "Autenticação e
segurança"; o portão de CSRF, em "Rotas HTTP".

O que o painel **não** faz: não hospeda fotos (ficam no Drive; o site só guarda
o link), não edita imagem e não tem mais de um usuário.

> **Redesenho da 6.8.0 (foco no celular).** As abas passam a ser **Projetos, Pedidos, Métricas, Contas, Entre Nós e Ajustes** (a aba Entre Nós só aparece com um álbum de domínio próprio); o menu "⋯" do projeto tem 5 itens; a edição do projeto é em abas (Básico, Fotos, Galeria, Vídeo, Acesso, Página, Entre Nós e **Recursos com custo**, que explica o que gasta na AWS e que nada é cobrado do cliente) e abre em tela cheia no celular; o link do relatório fica na edição. Nenhuma função some, só muda de lugar, e os endpoints são os mesmos. O JS do painel é o arquivo `/painel.<hash>.js` (imutável, gerado por `npm run build:min`). As seções abaixo descrevem os blocos; quando um nome de aba divergir, vale este parágrafo. Novos campos do projeto: Acesso (senha, código por e-mail, aprovação, "Disponível até", lançamento com contagem), Galeria ("Ajuste de horário por pasta") e Busca (leituras do projeto). Relatório: `/dashboard/relatorio/<slug>`.

### O que o redesenho decidiu

| Decisão | Por quê |
| --- | --- |
| **Navegação de app**: barra de baixo no celular, lateral no computador | O polegar alcança a barra de baixo; abas no topo exigiam rolar de volta |
| **Uma coisa por bloco**: cada bloco tem título, uma frase do que faz e os controles | Antes, "Config." misturava agenda, categorias, backup, planilhas e senha numa rolagem só |
| **O estado é escrito, não colorido**: selos "Destaque", "Oculto", "Atrasado"… | A cor de um ícone exige lembrar o código — e não diz nada a quem não distingue cores |
| **Ação com rótulo; o resto no menu "⋯"**, com a exclusão separada | Eram seis botões de ícone do mesmo tamanho, sem rótulo (só `title`), e o de excluir ficava ao lado do de duplicar |
| **Formulário em blocos recolhíveis**, o essencial primeiro | ~20 campos numa coluna só: chegar em "Acesso" ou "Prazo e status" era rolar por tudo |
| **Ação destrutiva ou global pede digitar** | Um toque errado no celular não pode apagar um evento nem trocar a senha |
| **O servidor não mudou**: mesmos endpoints, mesmos ids, nenhuma escrita a mais no KV | É redesenho de interface, não de dados — e a cota de escrita é de 1000/dia (`TODO.md`, "Cota e custo") |
| **Nada de handler inline** | A CSP estrita depende disso (`RETOMADA.md` §5.1): tudo por listener delegado (`data-onclick`, `data-action`) |

---

## 2. O mapa

| Navegação | `data-tab` | Seção | O que tem | O que carrega |
| --- | --- | --- | --- | --- |
| **Projetos** | `events` | `#tab-events` | filtros, lista de cards, "Selecionar vários"; o formulário (§6) abre por cima | nada: a lista já vem no HTML e em `events` no script |
| **Pedidos** | `requests` | `#tab-requests` | pedidos de remoção, um bloco por evento | `GET /api/removal-requests`, **já na abertura da página** (o selo da navegação precisa da contagem) |
| **Métricas** | `metrics` | `#tab-metrics` | filtros, números do período, gráficos (acessos por dia, dia da semana, portão), projetos do período, total desde o início | `GET /api/metrics` e `GET /api/metrics/diario?dias=180` **a cada vez** que a seção abre (e no "Atualizar") |
| **Entre Nós** | `entrenos` | `#tab-entrenos` | só com álbum de domínio próprio: fotos apagadas, quem saiu da busca, os links e o QR de cada álbum | desenhada no servidor (`atalhosAlbunsHTML`) |
| **Contas** | `contas` | `#tab-contas` | a prestação de contas das doações (6.11.0; ver abaixo): lançar, resumo, lista por dia com filtro, planilha CSV, textos, publicar | `GET /api/contas` **a cada vez** que a seção abre |
| **Ajustes** | `settings` | `#tab-settings` | Site, Dados, Conta, Links (`atalhosSiteHTML`) e Sobre | nada: o selo de agenda vem no HTML e as categorias, em JSON no script |

```
Projetos
  cabeçalho ........ título · contagem · [Selecionar vários] · [+ Novo projeto]
  bloco de filtros . busca · categoria · chips de status
  barra de seleção . (só no modo "Selecionar vários")
  lista ............ um card por evento
Pedidos
  um bloco por evento ... pendentes em cima · "N resolvidas" recolhido
Métricas
  filtros .......... período (7 · 30 · 90 dias) · projeto
  resumo ........... Visitas · Abriram o Drive · Taxa de abertura · Hoje
  Acessos por dia .. gráfico de linhas · "Ver como tabela" · CSV
  Dia da semana .... média de visitas por dia da semana
  Portão ........... Como passaram pelo portão (Verificação automática · Código por e-mail · Sem JavaScript)
  Projetos ......... Projetos no período (ordem: Visitas · Abriram o Drive · Taxa)
  Baixadas ......... Fotos baixadas na galeria: para redes × tamanho máximo, por dia
  Total ............ Total desde o início: nota ("visitante único por hora") · tabela Projeto · Visitas · Drive · Taxa · Galeria · Galeria ↓
Entre Nós
  um bloco por álbum com domínio ... para a turma · para quem cuida · [Pastas e links…] [QR code…]
  um bloco por evento só para aprovados ... a página da festa · as duas páginas de aprovar
Ajustes
  Site ............. Selo de agenda · Categorias
  Dados ............ Backup dos dados · Exportar planilhas · Restaurar backup (sensível)
  Conta ............ Trocar a senha do painel (sensível)
  Links ............ o site (galeria, suporte, legais) · operação (status, healthz, prévias)
  Sobre ............ Versão do site e o que ela trouxe (só leitura)
Formulário de evento (folha por cima de tudo)
  Básico · Fotos · Galeria · Vídeo · Acesso · Página · Recursos com custo · Entre Nós (abas)
```

**Atalhos (6.4.0).** Pedido do dono: "integre todas as funções do site e do
entrenos no dashboard". Cada função que tem endereço vira um link noutra aba:
no álbum, os mesmos links diretos de [ALBUM.md](./ALBUM.md) ("Links diretos
para cada função": `#enviar`, `#rosto`, `#sair-da-busca`, `#buscar`, `#avisar`,
`#apoiar`, `/numeros`, `/ajuda`) mais `/entrar` (a editora) e a galeria do
álbum no fotos; no evento só para aprovados, a página da festa e as duas
páginas de aprovar. O que é de um projeto abre as janelas do menu "⋯" (as
pastas do Drive e o QR). A aba é desenhada só no servidor, a partir da lista
de projetos (`atalhosHTML`, `src/ui/dashboard.js`), e **não escreve link do
Drive nenhum**: a janela "Pastas e links…" busca na hora, só para o dono. Os
endereços do site são relativos (valem também na prévia permanente); os do
álbum são os do domínio dele (`DOMINIOS_DE_ALBUM`). Função nova com endereço
próprio entra aqui no mesmo PR. Testes: `tests/atalhos.test.js`.

**Contas (6.11.0).** O livro das doações e o controle da página pública
`/contas`. As regras do dinheiro moram em `src/contas.js`; o painel só mostra o
que `totais()` calcula. Cinco tipos de lançamento: doação, rendimento, gasto, gasto
previsto e custo que se repete (6.12.0). Todo gasto sai das doações. "Eu adiantei: falta devolver para
mim" marca o que o dono pagou e ainda não tirou do dinheiro guardado: o resumo
soma quanto devolver e quanto deve haver guardado até lá, e "Já me devolvi"
(6.12.0) limpa todas as marcas de uma vez. Essa marca, as
doações uma a uma e o registro de mudanças **não saem na página pública**. De
uma doação o servidor guarda só data e valor, mesmo que venha mais. Importar um
CSV atualiza por `id` e não apaga; só com "apagar o que não estiver no arquivo"
marcado (6.12.0) saem os lançamentos ausentes, cada um no registro, e antes disso
o painel baixa uma cópia do que havia. Coluna que falta no arquivo mantém o valor
atual, e arquivo com aspas que não fecham é recusado. A página nasce fora do ar (404); o dono
logado vê a prévia em `/contas`. Testes: `tests/contas.test.js`.

**Lançar e conferir.** O uso real é o dono com o extrato do banco ao lado, no
celular, passando várias doações de uma vez; já ficaram doações de fora. Por isso:

- o formulário vem **antes** do resumo (no computador, parado ao lado da lista) e
  abre em Doação, com três campos; depois de lançar, o tipo e a data ficam e o foco
  volta ao valor. Reabrir a seção, ou virar o dia, volta a data para hoje;
- a lista vem **por dia** (`ctPorDia`), do mais novo para o mais velho, com a
  contagem e a soma de cada tipo no título do dia (`ctSoma`): é o que se compara com
  o extrato. Previstos e custos que se repetem ficam no fim, em "Por vir";
- um lançamento igual (tipo, dia e valor: `ctIguais`) **avisa e não impede**: duas
  doações de R$ 20 no mesmo dia são comuns;
- "Virou gasto", nos previstos e nos custos que se repetem, é para quando a fatura
  chega: o previsto passa a ser o gasto (o mesmo lançamento, sem contar duas
  vezes) e o custo que se repete fica onde está e gera um gasto novo. Nada é salvo
  antes de você conferir a data e o valor.
- "Repetir o último" copia o último do tipo escolhido, menos a observação, que é
  daquele lançamento e vai para a página pública;
- a resposta aparece **no formulário** (`#ct-aviso`): com o teclado aberto, o toast
  nasce atrás dele. Só a edição e o resto da seção usam toast;
- "Apagar…" mora na edição, e não em cada linha: um botão a menos ao lado do dedo.

**Não perder o digitado em Contas.** Um 409 (outra aba gravou, ou o envio chegou e a
resposta se perdeu) recarrega a lista sozinho e mantém o formulário. Editar ou
repetir por cima de algo digitado pergunta antes, e sair da página também
(`contasSujo` e `contasTextosSujos`, somados ao `beforeunload` de Ajustes). Os
textos da página acompanham o servidor só enquanto ninguém mexe neles.

`ctCentavos` espelha `centavosDe` só para o aviso de repetido; quem decide o valor é
o servidor. Testes: `tests/contas-painel.test.js` e o bloco "Contas" do
`verifica:painel`.

**Até quando o saldo paga o site (6.12.0).** O "custo que se repete" tem valor,
frequência (mês ou ano) e a data da próxima cobrança. Ele **não é gasto**: não
sai do saldo, e cada cobrança é lançada como gasto quando vem. `duracao()` paga
as próximas cobranças em ordem de data com o saldo **livre** até uma não caber,
e a página diz o mês. A data anda sozinha quando passa. Sem nenhum custo desses,
a estimativa não aparece; sem saldo livre, a página diz isso em vez de um prazo.
Uma cobrança já lançada como "gasto previsto" não deve ser também a próxima do
custo que se repete: contaria duas vezes. Ela não conta doação futura nem rendimento.

**A meta (6.13.0).** `META` em `src/contas.js` é 31/12/2028: quando se forma quem
estava no 1º ano do ensino médio nas fotos (decisão do dono). `meta()` soma as
cobranças até lá e tira o saldo livre: é o "falta para a meta", que aparece **só no
painel**. O topo de `/contas` mostra o prazo e o custo por mês, **nem o total que
falta nem o saldo** (decisão do dono); o saldo fica no quadro "O que entrou e o que
saiu", e tirá-lo da página quebraria a prestação de contas. Depois da data, ou com a meta paga, a página deixa de pedir.

**Como a página nasce.** O servidor entrega o HTML com a lista de eventos **já
desenhada** (primeira pintura sem esperar o JS), os eventos e as categorias como
JSON dentro do script (`let events = …`, com as notas privadas — mais um motivo
para o `no-store`) e o resto do script. O JS então liga os tratadores,
redesenha a lista, carrega os pedidos (para o selo), reabre o formulário se
houver rascunho de uma sessão que expirou (§6) e volta para a seção em que o
dono estava (§3).

---

## 3. Navegação: computador e celular

**Uma `<nav>` só.** As seções são botões de uma única `<nav class="nav">`.
No computador ela mora numa barra lateral; no celular, a *mesma* nav vira a
barra de baixo — onde o polegar alcança — e a marca, com "Ver site" e "Sair",
fica numa barra de cima. Quem muda de lugar é o CSS: o HTML tem um elemento só,
então não há dois "Sair" nem duas listas de seções para manter sincronizadas
(`tests/painel.test.js` confere: uma nav, uma saída).

| Largura / condição | O que muda |
| --- | --- |
| celular (sem media query) | barra de cima `sticky` (marca, "Ver site", "Sair") e nav `fixed` embaixo, em uma coluna por aba visível; o conteúdo reserva 88 px embaixo para a nav não cobrir o último bloco; o toast sobe para ficar acima dela |
| `min-width: 600px` | o formulário vira diálogo centralizado (`88vh`, cantos arredondados nos quatro lados) em vez de folha colada embaixo (`92vh`) |
| `min-width: 700px` | filtros em duas colunas; card em três colunas (miniatura, texto, ações à direita); menu "⋯" como lista suspensa |
| `max-width: 699px` | menu "⋯" como folha de baixo, com fundo escuro (`#menu-fundo`) e itens de 48 px (§13) |
| `min-width: 900px` | barra lateral: grade de 232 px + conteúdo; marca em cima, nav na vertical, "Ver site"/"Sair" e a versão do site no pé; blocos de Ajustes em duas colunas; toast a 1,5 rem da borda de baixo, centralizado na janela (sem a nav por baixo) |
| `max-width: 899px` | campos com `font-size: 16px` (§13) |
| `pointer: coarse` | alvos de toque de 44 px, campos inclusive (§13) |
| `prefers-reduced-motion` | transições e animações desligadas |

A barra lateral é `position: sticky` com `height: 100vh` numa grade de duas
colunas — fica sempre à vista, e na prática não se distingue de uma `fixed`. A
barra de baixo do celular é `fixed` de verdade.

**A seção aberta é lembrada.** `switchTab()` grava o nome da seção no
`sessionStorage` (`painel:secao`) e, na carga, `voltaParaSecao()` volta para
ela. Recarregar a página — ou o reload automático de 1,8 s depois de restaurar
um backup — não manda mais o dono de volta para Projetos. É `sessionStorage` e
não `localStorage` de propósito: morre com a aba, e "Sair" o apaga junto (a
resposta do logout leva `Clear-Site-Data: "cache", "storage"`, numa página 200,
porque o Safari o ignora num redirecionamento, 6.35.2; conferido no Chromium:
depois do "Sair", o `sessionStorage` está vazio — a seção, o período das
Métricas e o rascunho já não existem).

**O selo de Pedidos.** `#requests-badge` fica dentro do botão de Pedidos. O
script só troca o número — `loadRequests()` roda na abertura da página e depois
de cada pedido resolvido, então a contagem aparece sem o dono abrir a seção — e
esconde o selo (atributo `hidden`) quando não há pendentes. Até a v2.0, com zero
pendentes, o `display` da classe vencia o `hidden` e o selo vazio aparecia; a
regra `[hidden]{display:none!important}` resolveu (§16).

---

## 4. Projetos

### 4.1 Cabeçalho e filtros

O cabeçalho tem o título, a contagem (`#evt-count`), **Selecionar vários**
(`#mass-toggle`) e **+ Novo projeto**. Logo abaixo, **um bloco só** com três
filtros que se combinam (E lógico) e rodam inteiros no navegador, sobre o array
`events` já carregado — nenhuma chamada:

- **Busca** (`#evt-search`): título, URL (slug) ou categoria; ignora
  maiúsculas, mas acento conta.
- **Categoria** (`#category-filter`): "Todas as categorias" ou uma da lista.
- **Ordem** (`#evt-ordem`): data, título, status ou prazo.
- **Chips de status** (`#status-filter`): Todos, Ativos (tudo menos arquivados),
  Em edição, Em revisão, Entregues, Arquivados. São botões com `aria-pressed`,
  só um pressionado; no celular rolam de lado. Antes era um `<select>`: abrir a
  lista e escolher, dois passos em vez de um.

A ordem é a do site — destaque primeiro, depois data decrescente (`byDate()`
espelha `eventTime()` do servidor). A primeira pintura do servidor já usa o
recorte padrão ("Todos"), para a lista não mudar de tamanho quando o script
assume.

| Situação | Texto sob o título | Lista vazia diz |
| --- | --- | --- |
| com busca | "N projeto(s) encontrado(s)" | `Nenhum projeto encontrado para "<busca>".` — a busca aparece aparada e em minúsculas, como foi comparada |
| chip Todos | "N projeto(s)" | `Nenhum projeto ainda. Toque em "Novo projeto" para criar o primeiro.` |
| chip Ativos | "N projeto(s) ativo(s)": "1 projeto ativo", "3 projetos ativos" | `Nenhum projeto ativo — todos foram arquivados.` |
| chip de um status | "N projeto(s) (Em edição)" | `Nenhum projeto com status "Em edição".` |
| categoria escolhida, sem busca | o mesmo do chip, contando só a categoria | a combinação: `Nenhum projeto na categoria "X".`, `Nenhum projeto ativo na categoria "X".` ou `Nenhum projeto com status "Em edição" na categoria "X".` |

A contagem é sempre a da lista que aparece, com a categoria já aplicada. Na
lista vazia, a busca manda: com busca, a frase é a da busca; sem busca e com
categoria, é a da combinação; só sem os dois valem as frases dos chips.

### 4.2 O card

Cada evento é um card (`.evt-item`, `id="evt-<id>"`), desenhado por
`cardProjetoPainel()` (§5):

| Parte | O que mostra |
| --- | --- |
| Miniatura | `thumbnailUrl` (64 × 64 px); sem capa, um ícone de câmera; imagem que falha ao carregar some (`data-onerror="hide"`) |
| Título | `title`, uma linha, com reticências |
| Linha de meta | `/slug · dd/mm/aaaa · categoria · prazo dd/mm`, uma linha, com reticências (no celular, categoria e prazo podem ficar cortados). A data do evento é um dia de calendário: vira dd/mm/aaaa **por texto**, sem passar por `Date`, que a moveria de fuso. O "prazo" só aparece enquanto o evento não está entregue nem arquivado |
| Selos | o estado, escrito (tabela abaixo) |
| **Editar** | abre o formulário preenchido |
| **Galeria** | link para `/galeria/<slug>`, na mesma aba — a [galeria própria](./REFERENCIA.md#galeria-própria), onde o dono também oculta fotos |
| **⋯** | o menu "Mais ações" (§4.3) |
| Caixa de seleção | só no modo "Selecionar vários", antes da miniatura (`aria-label="Selecionar <título>"`) |

| Selo | Aparece quando | Classe |
| --- | --- | --- |
| Em edição, Em revisão, Entregue, Arquivado | sempre (o status; `entregue` quando falta; um status desconhecido, vindo de um backup, aparece como texto cru, nunca como "undefined") | `st-<status>` |
| Atrasado | `promisedDate` já passou **em São Paulo** e o status não é entregue nem arquivado | `st-atrasado` |
| Destaque | `pinned` | `st-destaque` |
| Oculto | `visible === false` (o card também fica esmaecido) | `st-oculto` |
| Em breve | `comingSoon` | `st-embreve` |
| Lança… | há lançamento marcado | — |
| Só aprovados | `accessType` é `aprovacao` | `st-acesso` |
| Privado / Familiar | `accessType` é `private` / `family` (o público não ganha selo) | `st-acesso` |

"Hoje" é o de São Paulo, não o do navegador nem o UTC (#192): o servidor usa
`hojeEmSaoPaulo()` de `utils.js`, e o script tem uma cópia presa à do servidor
por `tests/security.test.js` ("pares cliente/servidor"); `tests/fuso.test.js`
prende o lado do servidor (a função e o selo "Atrasado" da primeira pintura às
22:30). Sem isso, um evento aparecia "Atrasado" às 21:00 do próprio dia
prometido.

### 4.3 O menu "⋯"

| Item | `data-action` | O que faz | Chamada |
| --- | --- | --- | --- |
| Destacar na galeria / Remover destaque | `pin` | alterna `pinned` | `PUT /api/events/<id>` com `{ pinned }` |
| Ocultar da galeria / Mostrar na galeria | `vis` | alterna `visible` | `PUT /api/events/<id>` com `{ visible }` |
| Lançar agora… | `lancar` | só em projeto oculto ou "Em breve" | — |
| Duplicar | `dup` | abre o formulário de "novo evento" preenchido | nenhuma até salvar (`POST /api/events`) |
| Excluir… | `del` | pede digitar o título; depois exclui | `DELETE /api/events/<id>` |

Abrir a página, galeria, QR code, pastas e links, pedidos e relatório são botões no topo da edição (`#form-acoes`).

O que cada ação significa de verdade:

- **Ocultar não tira a página do ar**: "não visível" é *não listado*. O projeto
  some da galeria, do sitemap e da auditoria, mas segue abrindo por link direto
  (com `noindex`) — de propósito, para as prévias já enviadas a clientes
  continuarem funcionando (`handleEventPage`). O card ganha o selo "Oculto".
- **Destacar não limita a um**: o servidor não desmarca os outros destaques
  (há teste: "criar um projeto destacado não desfaz o destaque anterior"). A
  galeria só dá o layout de largura cheia quando existe **exatamente um**; com
  mais de um, todos vão para o começo da grade com a etiqueta "Em destaque".
- **Duplicar** copia os dados do original, com o título terminando em
  " (cópia)" e o slug em branco (precisa ser único). A cópia **nasce oculta** e
  sem o que um clone não deve herdar calado: destaque, data prometida, senhas,
  busca pelo rosto, leituras pagas, lançamento marcado e destaque máximo. As
  `fotosOcultas` vão junto enquanto a pasta do Drive for a mesma. Nada é criado
  até o dono salvar.
- **Excluir** apaga o evento **e os contadores dele** (`views:<slug>`,
  `drive_clicks:<slug>`), para um projeto novo que reaproveite o slug não herdar
  números. Não há desfazer; o backup é a rede de segurança.

**Comportamento do menu.** Abre com o foco no primeiro item. Setas para cima e
para baixo andam entre os itens (dando a volta); `Esc` fecha e **devolve o foco**
ao "⋯" que abriu; `Tab`, clique fora (inclusive no fundo escuro), trocar de
seção ou redesenhar a lista também fecham. Só um menu fica aberto por vez
(`menuAberto`). Enquanto uma ação do card corre (destacar, ocultar, excluir),
os botões dele ficam desabilitados (`setRowBusy`). Marcação: `aria-haspopup`,
`aria-expanded`, `role="menu"`, `role="menuitem"`, `role="separator"`.

### 4.4 Selecionar vários

"Selecionar vários" liga o modo de seleção (`massMode`): cada card ganha uma
caixa, e aparece a barra com **Todos** (marca os cards visíveis), a contagem,
um select de categoria + **Aplicar categoria** e um select de acesso +
**Aplicar acesso**. Aplicar chama `POST /api/events/bulk-category`
(`{ ids, category }`) ou `POST /api/events/bulk-access` (`{ ids, accessType }`)
e **pede digitar a quantidade** de eventos selecionados. Depois, o modo se
desliga e o toast diz quantos mudaram — o servidor só conta quem de fato mudou
de valor. "Cancelar seleção" desmarca tudo.

A seleção só tem o que está **à vista**. Um filtro ou uma busca que esconde um
card tira ele da seleção (`renderEventList()` poda `selectedIds` a cada
redesenho), e a quantidade a digitar na confirmação é a da lista que aparece.
Antes, a seleção sobrevivia ao filtro: o dono via 1 card e a confirmação falava
em 5. Ao redesenhar, `#mass-selall` fica marcado só se todo card visível está
marcado — e o mesmo vale a cada caixa marcada ou desmarcada, sem esperar o
redesenho (antes, desmarcar um card deixava o "Todos" marcado).

---

## 5. O card: uma função, dois lados

### Por quê

A lista de eventos é desenhada **duas vezes**: pelo servidor (a primeira
pintura, sem esperar o JS) e pelo script da página (depois de cada ação, busca
e filtro). Até out/2026 eram dois templates escritos à mão, e cada mudança no
card tinha de cair nos dois — o comentário do CSS antigo admitia consertar "só
no CSS" justamente para não mexer duas vezes. É a família de bugs que o
`TODO.md` descreve em "Uma regra escrita duas vezes é corrigida uma vez só".

Agora há **uma função**, `cardProjetoPainel(e, h, marcado)`, exportada de
`src/ui/dashboard.js`:

| Parâmetro | O que é |
| --- | --- |
| `e` | o evento |
| `h` | os ajudantes do lado que chama: `esc`, `safeUrl`, `rotulo(status)`, `atrasado(evento)` e `icones` |
| `marcado` | `null` fora do modo de seleção; no modo, `true`/`false` diz se a caixa vem marcada |

- **Servidor.** `dashboardHTML()` chama `cardProjetoPainel(e, ajudaServidor, null)`
  para cada evento. `ajudaServidor` usa `escape`/`safeUrl` de `utils.js` e a
  `isOverdue` do servidor.
- **Navegador.** O script da página recebe o **código** da função, por
  `Function.prototype.toString()`, entre parênteses:
  `const cardProjeto = (<código>);`. Ela é chamada com `ajudaCard`: cópias de
  `esc` e `safeUrl` do próprio script, presas às do servidor pelos pares de
  `tests/security.test.js`, e uma `isOverdue` que usa a cópia de
  `hojeEmSaoPaulo` (essa também presa). A `isOverdue` e os rótulos de status
  do script são comparados com os do servidor em `tests/painel-pares.test.js`.
  Os ícones (`ICONES`, SVG em linha, herdam a cor do texto) vão como dado
  (`jsonParaScript`): o card redesenhado no navegador usa exatamente os mesmos
  desenhos.

Os parênteses importam: fazem do texto uma *expressão*, cujo valor vai para
`cardProjeto`. O nome que o bundler tenha dado à função (ele pode renomeá-la) não
importa — o script nunca a chama por ele.

### As duas regras

**1. Nada de fora dela.** No navegador não existe o escopo do módulo. Tudo o
que a função usa chega pelo parâmetro `h`. Uma referência solta a algo do
módulo (`escape`, `ICONES`, `STATUS_LABELS_SSR`…) funciona no servidor e estoura
no navegador, no primeiro redesenho. O bundler também pode renomear o que é de
fora (hoje o deploy não minifica, mas nada impede que passe a minificar).

**2. Nenhuma função que ganhe nome lá dentro.** O wrangler empacota com esbuild
e `keepNames`: toda função que ganha nome é embrulhada num `__name(fn, "nome")`,
e `__name` é um auxiliar definido **no topo do bundle**:

```js
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
```

O navegador não tem esse auxiliar. Um card com uma função nomeada dentro dava
`ReferenceError: __name is not defined` no primeiro redesenho. O que o esbuild
embrulha (testado com o esbuild do wrangler):

| Dentro do card | Com `keepNames` |
| --- | --- |
| `function f() {}` | embrulha em `__name` |
| `const f = () => …` ou `const f = function () {}` | embrulha |
| propriedade de objeto, `{ f: x => … }` | embrulha |
| `.map(x => …)`, função anônima passada como argumento, IIFE | não embrulha (não ganha nome) |
| nenhuma função | — |

O card de hoje não tem função nenhuma lá dentro: só concatenação de texto,
`push` e `join`. Os itens do menu, por exemplo, partem de um **texto**
(`itemMenu`, o começo comum do `<button>`), não de um auxiliar. Precisa de um
auxiliar? Ele entra em `h`, nos dois lados (`ajudaServidor` em `dashboardHTML` e
`ajudaCard` no script).

O `__name(cardProjetoPainel, "cardProjetoPainel")` que o esbuild põe **depois**
da função é um comando à parte: o `toString()` devolve só o texto da função,
sem ele.

### O quase-acidente

A primeira versão do card montava os itens do menu com um auxiliar,
`const item = (…) => …`, dentro dele. A suíte inteira passou — ela roda o fonte
cru, sem empacotar — e o painel em produção quebraria no primeiro redesenho.
Foi pego **montando o bundle de verdade**, não por teste nenhum:

```bash
npx wrangler deploy --dry-run --outdir /tmp/bundle   # não publica nada
grep -n "function cardProjetoPainel" /tmp/bundle/index.js
```

Entre `function cardProjetoPainel(` e o `__name(cardProjetoPainel, …)` que vem
depois do fecha-chaves, não pode haver outro `__name(`. (O bundle tem centenas
de usos de `__name`; nenhum dentro do card.) É a lição do `TODO.md`, "O que
roda em produção é o bundle, não o fonte".

### Como os testes prendem isso

`tests/painel.test.js`, no bloco "card de evento: uma função só":

1. **o script da página leva o código da função, inteiro** (`const cardProjeto = (…);`);
2. **o texto injetado roda sozinho**, via `new Function`, sem o escopo do módulo,
   e devolve o mesmo card que o servidor, em todos os ramos (16 variações:
   destaque, oculto, em breve, privado, familiar, atrasado, arquivado, sem capa,
   `javascript:` na capa, data lixo, dado hostil…) e nos três estados de
   `marcado`;
3. **sobrevive ao empacotamento do deploy**: o teste passa o card pelo
   `transformSync` do **esbuild que o próprio wrangler usa** (resolvido a partir
   do wrangler, para acompanhar se um dia as versões divergirem), com
   `keepNames`, exige que não haja `__name(` dentro do corpo e roda o resultado
   isolado;
4. **o servidor desenha a lista com a mesma função**.

### Mudando o card

1. Edite só `cardProjetoPainel`. Use `h.*` e concatenação de texto; nenhuma função.
2. Dado que vem do evento entra **sempre** por `h.esc(...)`; URL, por
   `h.esc(h.safeUrl(...))` — `esc()` fecha o atributo, mas só `safeUrl()` mata o
   esquema `javascript:`, e um backup restaurado pode trazer um (§14).
3. O CSS do card está no `<style>` de `dashboardHTML`.
4. Ramo novo? Acrescente uma variação em `VARIACOES` e uma asserção de conteúdo
   em `tests/painel.test.js`.
5. `npx vitest run tests/painel.test.js`; depois
   `VERIFICA_PRINTS=/tmp/prints npm run verifica:painel` e **olhe as capturas**
   (§15).

---

## 6. O formulário de evento

### 6.1 Anatomia

Uma folha (`#overlay` → `#sheet`, `role="dialog"` `aria-modal="true"`) por cima
da página: cabeçalho com o título ("Adicionar projeto" / "Editar: <título>") e o
fechar, corpo rolável e rodapé **fixo** com **Cancelar** e **Salvar**
(`#submit-btn`). O corpo é dividido em oito abas (`ftab-*` / `bf-*`,
`irParaBloco`); só a aba escolhida aparece.

| Aba (`id`) | Título | Campos principais |
| --- | --- | --- |
| `bf-basico` | Básico | `f-slug`, `f-title`, `f-date`, `f-category`, `f-long`; seção `bf-producao` (`f-status`, `f-promised`, `f-notes`) |
| `bf-fotos` | Fotos | `f-drive`, lista de capas, `f-photo-alts`, `f-drive-ig` |
| `bf-galeria` | Galeria | capítulos, atualização e período, `f-destaque-maximo`, fotos apagadas, `f-ordem`, `f-creditos`, `f-ajuste`, nomes amigáveis |
| `bf-video` | Vídeo | `f-youtube`, `f-youtube-mais`, `f-drive-videos` |
| `bf-acesso` | Acesso | `f-access` (inclui `aprovacao`), `f-album-pai`, `f-aparelhos`, `f-cartao-album`, `f-ctl-*`, `f-visible`, `f-comingsoon`, `f-lancar-em`, `f-lancar-contagem`, `f-disp-ate` |
| `bf-pagina` | Página | `f-credits`, faixa, `f-alert-*`, `f-tags-topo`, `f-purl` |
| `bf-pagos` | Recursos com custo | `f-busca-rosto`, leituras "Palavras e números" e "Objetos e cenas", indexar agora, quem saiu |
| `bf-album` | Entre Nós | `f-abertura`, `f-estilo`, `f-recado`, `f-pix-*`, `f-previa-*`, `f-editora-*` |

- **Resumo ao vivo** (`atualizaResumos`): o bloco recolhido mostra o essencial
  na própria linha — `/slug`; "pasta ligada · 2 capas"; "2 vídeos"; "Público ·
  oculto · em breve"; "Em edição · prazo 20/11"; "aviso de novidade ligado". Some
  quando o bloco abre.
- **Erro de validação** (`mostraCampo`): abre o bloco do campo e põe o foco nele
  — senão o aviso falaria de algo que não está à vista.
- **Rótulos**: todo `<label>` tem `for=` apontando para o campo (os toggles usam
  o `<label class="toggle">` em volta). A lista de capas, que não é um campo só,
  é um `role="group"` nomeado por "Fotos de capa".
- **Teclado**: `Esc` fecha, `Ctrl/⌘+Enter` salva, e o foco fica preso na folha
  (Tab e Shift+Tab dão a volta, inclusive pelos `summary`). Ao fechar, o foco
  volta a quem abriu.
- **Projeto novo**: o foco vai para o slug 100 ms depois de abrir — se ninguém
  já estiver num campo da folha (§16).
  **Edição**: o slug é somente leitura — o servidor aceitaria a troca, mas o
  painel não oferece.

### 6.2 Os campos e o que o servidor faz com eles

| Campo | Payload | Servidor (`normalizeEventFields`) |
| --- | --- | --- |
| `f-slug` | `slug` | `validateSlug`: ≤ 60, minúsculas, números e hífen, sem hífen nas pontas, não reservado (`sobre`, `api`, `galeria`…); único (409) |
| `f-title` | `title` | ≤ 200; obrigatório na criação |
| `f-date` | `date` | `AAAA-MM-DD` ou vazio |
| `f-category` | `category` | um nome da lista de categorias, ou o vazio ("Sem categoria", que tira a categoria do evento); um nome fora da lista mantém o valor anterior |
| `f-long` | `longDescription` | ≤ 5000 |
| `f-drive` | `driveUrl` | `https://` (`toHttps`), ≤ 2000; obrigatório na criação |
| lista de capas | `photos` e `thumbnailUrl` (= a primeira) | até 6, `toHttps` em cada. Na edição a capa segue a lista: esvaziá-la tira a capa; um `PUT` sem `photos` (o "Destacar") não mexe nela |
| `f-drive-ig` | `driveUrlInstagram` | `toHttps` |
| `f-creditos` | `galeriaCreditos` | uma linha por autor, `pasta = Nome` (opcional `<email@example.com>` no fim; o e-mail só existe no painel e no backup, nunca na página, no JSON-LD, no sitemap ou nas APIs públicas); até 20 linhas, nome ≤ 80, e-mail ≤ 120 (`normalizaCreditos`). Subpasta de primeiro nível com esse nome vira "Foto: Nome". **Linha `* = Nome`** (item h; ex.: `* = Turma 2026`): define o autor das fotos que **não** estão em pasta de autor, no lugar do autor padrão de sempre; aceita e-mail opcional (o aviso ao autor também vale para ele) e só vale se o nome não for vazio. Uma pasta do Drive chamada `*` nunca vira pasta de autor. A linha entra na chave do cache da lista: mudar o autor padrão não serve a lista antiga. **Aviso ao autor:** com e-mail na linha, o autor recebe um e-mail curto quando (a) chega um pedido de remoção de foto dele, (b) você decide ("Remover da galeria" / "Manter na galeria") ou (c) você oculta/devolve a foto pelo botão da galeria. O e-mail leva projeto, seção, miniatura, link da foto, a categoria do motivo e a data; nunca o e-mail nem a mensagem de quem pediu. No máximo um aviso por foto e tipo a cada 24 h; teto de 20 avisos/dia (`AUTOR_AVISO_DIA`) — passado o teto o aviso é pulado e aparece no `/healthz`; falha do Resend nunca atrapalha a ação. Foto de autor sem e-mail (inclusive o padrão, sem a linha `*` com e-mail) não gera aviso |
| `f-nomes-amigaveis` | `nomesAmigaveis` | `=== true` (padrão desligado). Muda **só o nome do arquivo** no download (`Content-Disposition`): `<Título> - <Seção> - <Autor> - <AAAA-MM-DD HHhMMmSS>.<ext>`; sem data de captura, entra o número da foto na seção (3 dígitos); nome repetido ganha `-2`, `-3`. Os bytes e o EXIF são os do Drive; o nome é calculado no servidor (`src/nomes.js`) |
| `f-galeria-capitulos` | `galeriaCapitulos` | `=== true` (padrão desligado). Com a opção ligada, `/galeria/<projeto>` é um **índice** com um cartão por subpasta de primeiro nível da pasta do Drive (nome sem o número de ordem; anos do mais novo ao mais antigo, depois ordem natural) e cada subpasta abre em `/galeria/<projeto>/<capítulo>`, a galeria completa dela. O índice custa 1 chamada ao Drive; a capa e a contagem do cartão vêm de um resumo no cache, preenchido quando o capítulo é aberto (antes disso o cartão mostra "Ver fotos"). Fotos soltas na raiz não aparecem; "Pastas e links…" avisa se houver alguma (#266). Capítulo cujo resumo guardado diz 0 fotos **não aparece para o visitante** (o dono o vê com a marca "vazio"); capítulo sem resumo ainda aparece normalmente; com todos vazios o visitante lê "As fotos estão chegando". Ocultas, pedidos de remoção e favoritas continuam por ID de foto, no projeto. Contadores: `galeria_views:<projeto>` e `galeria_views:<projeto>:<capítulo>`. Os links de download antigos (sem capítulo) levam à foto dentro do capítulo dela (6.10.0). **Fotos novas (3.1, item j):** o cartão do capítulo mostra "N novas" (as fotos que chegaram desde a última visita *daquele visitante*, guardada só no `localStorage` dele; até 100, sem contar as ocultas) e, dentro do capítulo, o chip "Só as novas" filtra a grade; o servidor não guarda nada do visitante |
| `f-galeria-auto` + `f-galeria-periodo` | `galeriaAtualizacaoAuto` + `galeriaPeriodo` | Atualização da lista do Drive. **Automática** (padrão, ligada): a galeria relê a pasta quando passa o **período** (10 min padrão; 1 h, 6 h ou 24 h; qualquer outro valor vira 10 min), só quando alguém abre a página. **Desligada**: a lista fica congelada na última foto durável (tabela `galeria_snapshot` do D1, migração `0003`) até o dono tocar em **Atualizar agora** (`?atualizar=1`, só logado) na faixa do dono da galeria ou no link do painel. Serve de **moderação**: a pasta do Drive é colaborativa (qualquer um com o link envia e apaga) e congelar a lista impede que uma foto indevida apareça sozinha. A foto durável só é regravada quando o conteúdo muda (hash); o "Atualizar agora" sempre marca a data, mas com a lista igual só a data anda e o JSON não é regravado (#268); sem foto ainda, lê uma vez e guarda. Vale também para a lista de capítulos e para cada capítulo (uma linha por pasta). A pasta do Instagram não tem foto durável: desligada, é relida só a cada 24 h. A faixa do dono mostra "Atualizada em <data/hora>". Sem o banco D1, tudo funciona (a lista só não fica congelada). Capítulo que sai da pasta do álbum (lista completa e não vazia), pasta do projeto trocada ou capítulos ligados/desligados: as linhas do arranjo anterior deixam de valer em `/f/` e, quando os arquivos saíram do lugar, eles passam pela fila de sumidas; a linha não é apagada, e volta a valer se a pasta voltar. Apagar o projeto apaga as linhas dele |
| `f-youtube` | `youtubeId` | só o ID de 11 caracteres (`youtubeIdFrom`); link que não é do YouTube vira vazio |
| `f-creditos` (ordem) | `galeriaCreditos` | a ordem das linhas também é a ordem dos botões de fotógrafo do filtro da galeria (`ordemDosAutores`); autor que não está nas linhas (crédito assinado) vem depois |
| `f-tags-topo` | `tagsTopo` | uma tag por linha (até 8, 40 caracteres), na ordem acima do título da página; `data` e `vídeos` são as tags do site, o resto é texto livre; linha omitida some; vazio = data e vídeos (`tagsTopoFrom`) |
| `f-ordem` | `galeriaOrdem` | um nome de subpasta do Drive por linha (até 60); as citadas vêm primeiro, o resto na ordem de sempre; casa sem maiúscula/acento. Com capítulos ligados ordena os capítulos (`comOrdemDoDono`, em `alvoDaGaleria` e `capitulosOuNulo`; o slug não muda); desligado ordena as seções da página única (`comOrdemDasSecoes`, em `listaPasta`; a raiz fica primeiro, e a linha "Imprensa" leva também "Imprensa/Dia 1") |
| `f-youtube-mais` | `youtubeMais` | uma linha por vídeo **ou playlist**; até 5, sem repetir; `vertical` no fim da linha ou link de Shorts marca vertical (`youtubeMaisFrom`). Playlist = link `/playlist?list=` ou `/embed/videoseries?list=` (gravada como `{ id, vertical:false, lista:true }`; `watch?v=X&list=Y` continua sendo o vídeo X). A página mostra só o link "Ver playlist no YouTube" (sem player nem miniatura) |
| `f-drive-videos` | `driveUrlVideos` | `toHttps`; o selo "Vídeos" da galeria aparece com esta pasta ou com `f-youtube` preenchidos, e nunca em projeto "Em breve" |
| `f-access` = **Só aprovados** + `f-album-pai`, `f-aparelhos`, `f-cartao-album` | `accessType: 'aprovacao'`, `albumPai`, `aparelhosPorPessoa`, `cartaoNoAlbum` | Evento só para a turma (6.3.0, `docs/ALBUM.md`). Os três campos só aparecem com "Só aprovados" escolhido (`mostraAprovacao`). `albumPai` tem de ser o slug de um álbum de `DOMINIOS_DE_ALBUM`, diferente do próprio; a pasta do Drive não pode ser a do álbum nem um evento dele (`erroDoEventoSoParaAprovados`, `pastaDentroDoAlbum`: 400). `aparelhosPorPessoa` 1 a 5 (padrão 2). O slug não muda depois de criado (400), e "Só aprovados" não entra no "Aplicar acesso em massa" (400). `acessoGeracao` não vem do formulário: só o "Fechar todos" a sobe. O card ganha o selo "Só aprovados" |
| `f-access` | `accessType` | `public`, `private`, `family` ou `aprovacao` |
| `f-visible` | `visible` | `!== false` |
| `f-comingsoon` | `comingSoon` | `=== true` |
| `f-status` | `status` | um dos quatro; senão o anterior |
| `f-promised` | `promisedDate` | `AAAA-MM-DD` ou vazio; nunca aparece em página pública |
| `f-notes` | `internalNotes` | ≤ 5000; só o painel vê |
| `f-credits` | `eventCredits` | ≤ 200 |
| `f-purl` | `projectUrl` | `toHttps`, ≤ 2000 |
| `f-alert-active`, `f-alert-kind`, `f-alert-expires` | `photosAlert` | `normalizePhotosAlert`: ativo, `addedAt`, horas (0 = não expira; teto de 1 ano) e tipo (`fotos` / `videos`) |

**Vídeos e Live Photos nas métricas (3.1, item 1f).** O download de um vídeo (ou do vídeo de um Live Photo) conta em "Fotos baixadas" como versão *tamanho máximo*; "para redes" não existe para vídeo. Abrir um vídeo no visualizador não conta como download.

**Fotos apagadas recentemente** (botão no mesmo bloco da galeria, ao editar o evento): a cada releitura da lista, as fotos que estavam na foto durável anterior e sumiram são conferidas no Drive (`files.get`, em lotes de no máximo 10 por passada: o que não couber fica numa fila e o cron de 5 em 5 minutos continua; resposta inconclusiva do Drive é tentada de novo até 8 vezes; listagem truncada não conclui nada: o que ela deixou de fora fica guardado até uma leitura completa). Inexistente ou na lixeira = **apagada**; ainda existe em outra pasta pública = **movida** (só log). Uma foto movida para uma pasta **sem acesso público** também dá 404 e entra como apagada: o e-mail e o painel avisam que pode ser só uma mudança de lugar (#269). Mais de 10 de uma vez: o primeiro e-mail traz a contagem e os nomes conferidos, e cada lote seguinte confirmado manda o seu (tabela `galeria_sumidas_pendentes`, migração `0006`). Cada releitura com apagadas manda **um** e-mail-resumo ao dono (`ADMIN_EMAIL`; teto de 10/dia, depois só o painel e o healthz) e, para cada autor com e-mail nos créditos, uma cópia só com as fotos dele (teto `AUTOR_AVISO_DIA`). A mesma foto não é avisada duas vezes. **Foto oculta que some não é avisada nem entra na lista** (#511): é o dono apagando do Drive o que tirou do ar, e o e-mail convidaria o autor a mandá-la de novo. A lista (tabela `galeria_apagadas`, migração `0004`) guarda id, nome do arquivo, autor, capítulo, seção e data de captura por **30 dias** e depois é apagada; não guarda e-mail, GPS nem dado de visitante. Apagar o projeto apaga as linhas dele. Arquivos apagados vão para a lixeira de quem é dono do arquivo: quem enviou pode reenviar.

O `pinned` **não** está no formulário: é o item "Destacar" do menu.

**Fotos de capa.** Até 6 (`photoList`); a primeira é a "capa da galeria", com
pré-visualização maior. "Escolher do Drive" (#217) abre as fotos do projeto
numa grade (com capítulos, primeiro se escolhe um): tocar marca, na ordem em que
vão entrar; tocar de novo desmarca; "Usar" acrescenta no fim da lista, e falta
salvar. Não aparecem vídeos nem fotos ocultas, e o que já é capa não se escolhe
de novo. Uma capa que foi ocultada depois continua na lista, com o aviso "oculta:
não aparece ao público" (6.13.1): o site a pula, e a próxima vira a capa da galeria. Usa a pasta **salva**: num projeto novo, ou com o link do Drive
trocado, salve antes. "Colar vários links" abre uma caixa de texto, um link
por linha, e respeita o limite (o toast diz quantos entraram). Links do Drive
(`/file/d/…`, `/open?id=…`, `/uc?…id=…`) viram `lh3.googleusercontent.com/d/<id>`
ao sair do campo (`convertDriveUrl`) e de novo ao salvar. O contrato de
`convertDriveUrl` é que tudo que ela produz sobreviva ao `toHttps()` do
servidor — senão o painel salvaria um link que a página pública descarta.

O formulário manda a lista inteira e `thumbnailUrl: photos[0] || ''`, e o
servidor faz a capa seguir a lista: tirar a última foto e salvar tira também a
capa do evento (a foto retirada não fica no card da galeria nem no topo da
página do projeto). Duas exceções, de propósito: um `PUT` sem `photos` (o
"Destacar") não mexe na capa, e o registro antigo que só tem `thumbnailUrl`, sem
fotos na lista, a mantém quando o painel devolve o evento inteiro (o
"Ocultar"). O teste é `tests/index.test.js`, "editar as fotos de capa".

**Aviso de novidade.** O toggle `f-alert-active` mostra o tipo ("Novas fotos" /
"Novos vídeos") e a expiração (nunca, 1, 6, 24, 48 ou 168 h). O relógio **não
reinicia** ao salvar de novo um aviso que já estava ativo (o formulário guarda
`wasActive` ao abrir e reaproveita o `addedAt`). **Desligar e religar na mesma
edição reinicia** ao salvar, como a dica do campo promete ("Ao reativar o aviso,
o contador reinicia."): desligar zera o `wasActive`, sem precisar salvar o
"desligado" no meio. Por isso desligar e religar já conta como alteração
(fechar pergunta "Descartar alterações?") e vai no rascunho da sessão que
expirou (§6.3).

**Validação do cliente.** Slug (`/^[a-z0-9][a-z0-9\-]*$/`), título e pasta do
Drive são obrigatórios; slug repetido é recusado antes de ir ao servidor. A
checagem do cliente é **mais frouxa** que a do servidor (aceita hífen no fim e
não conhece os slugs reservados): quem decide é o servidor, e o toast mostra a
mensagem dele ("URL inválida.", "A URL /sobre já é uma página do site. Escolha
outra."). O formulário continua aberto em qualquer erro.

**Ajuda longa.** Texto de ajuda de mais de umas duas linhas no celular (no
formulário e em Ajustes) sai de `ajuda(id, curta, mais)`: o essencial fica à
vista e o resto num `<details class="saiba">` ("Saiba mais", 44 px de toque no
celular; fecham ao reabrir o formulário). Aviso de risco (o que fica exposto,
apagado, cobrado ou é dado pessoal) vai na parte à vista. O campo descreve os
dois pedaços, `aria-describedby="<id>-curta <id>-mais"`, nunca a caixa: texto
recolhido some da descrição dela (`tests/ajuda-recolhida.test.js`).

**Tab.** Depois de cada Tab, o campo focado rola para ficar inteiro à vista
(o navegador não rola o que já aparece pela metade).

**Depois de salvar.** A lista local é atualizada com o evento que o servidor
devolveu e redesenhada, a folha fecha sem pedir confirmação e o toast diz
"Projeto adicionado! O site mostra em até 1 min." / "Projeto atualizado! O site
mostra em até 1 min.". Esse prazo é o da página pública: até 30 s do cache de
cada isolate, mais até 30 s para o KV chegar aos outros locais da Cloudflare
(`cacheTtl: 30` nas leituras públicas) — por isso o aviso diz o prazo, e não só
"salvo". Se o link do YouTube não foi
reconhecido, o servidor o guardou vazio — um segundo toast avisa, no lugar do
"salvo", para o dono não achar que o vídeo está na página. O mesmo vale para
"Mais vídeos": se o servidor guardou menos links do que foram enviados (até 5)
— link não reconhecido ou repetido —, o toast diz "Salvo, mas algum link em
"Mais vídeos" não foi reconhecido (ou repetiu). Confira a lista."

### 6.3 Sujo, rascunho e `beforeunload`

`snapshotForm()` serializa os campos; `formSnapshot` guarda o valor de quando a
folha abriu. É a diferença entre os dois que define "sujo" (`isFormDirty()`),
mais senha digitada ou "Tirar a senha" marcada — que ficam fora do instantâneo
para não ir ao rascunho. A lista de e-mails, que chega depois, entra no
instantâneo quando chega (e não passa por cima da recuperada do rascunho):

- **Fechar sujo** (Esc, clique fora, "Cancelar" ou o ×) pede "Descartar
  alterações?". Fechar depois de salvar não pede.
- **Fechar a aba** (ou recarregá-la) com o formulário sujo dispara o aviso
  nativo "Sair do site?" (`beforeunload`) — menos na saída para o login de uma
  sessão expirada, em que o rascunho já foi guardado (abaixo).
- **Sessão expirada no meio da edição.** `api()` recebe 401, guarda o rascunho
  com `stashDraft()` — que grava o instantâneo em `sessionStorage`
  (`fotos:draft`), só se o formulário estiver aberto e sujo — e manda para o
  login. Quando guardou, o aviso nativo de saída **não** aparece
  (`saindoComRascunho`; o `beforeunload` só pergunta se o rascunho não foi
  guardado): as alterações voltam sozinhas. Depois de entrar, `restoreDraft()`
  reabre o formulário com o que estava digitado — inclusive o "desligar e religar
  o aviso de novidade" — e avisa ("Sua sessão tinha expirado. Recuperei o que
  você estava editando."). O rascunho vale 1 h, é de uma tentativa só (se falhar,
  não insiste), é descartado se o evento foi apagado nesse meio-tempo e **não
  atualiza** o `formSnapshot` — ele é justamente "alterações não salvas", e
  fechar sem salvar continua pedindo confirmação. É `sessionStorage` e não
  `localStorage` porque o rascunho pode ter notas internas e deve morrer com a
  aba. Volta tudo; o slug, só num evento novo (na edição ele é só leitura, e o
  `openForm` já o preencheu). Só `api()` faz isso: o CSV de
  consentimentos e o backup não passam por ela (§10), mas o backup chama o mesmo
  `vaiParaOLogin()` no 401. Ajustes sujo continua pedindo o "Sair do site?" mesmo
  nessa saída (§9). (Conferido no Chromium
  pelo `verifica:painel`, §15.2: abre um evento, religa o aviso, escreve uma
  nota, apaga a sessão no servidor e salva — vai ao login sem o "Sair do
  site?" —, entra de novo e a edição volta; salvar grava a nota e reinicia o
  contador.)

### 6.4 Acrescentar um campo: o passo a passo

Os quatro lugares do formulário espelham uns aos outros, e o comentário em
`snapshotForm` já pede: "keep the two in sync when adding a field". Um campo que
entra no `submitForm` e esquece o `snapshotForm` salva certo, mas não conta como
alteração (fechar sem salvar não avisa) e some do rascunho.
`tests/painel-pares.test.js` prende as quatro funções entre si e contra o HTML
do formulário (todo `id="f-…"`): esquecer o campo novo em qualquer uma reprova.
Esta é a lista:

**Servidor.** Sem isto, o campo é descartado em silêncio: `normalizeEventFields`
só copia o que conhece.

1. `DEFAULT_EVENT` (`src/config.js`): o valor inicial — e o de projetos antigos
   que não têm o campo.
2. `normalizeEventFields` (`src/rota-projetos.js`): normalização e teto. Criar e editar
   passam por ela.
3. Se o valor vira URL, id ou enum **e pode vir de um backup**:
   `sanitizeRestoredEvent` e as listas `RESTORE_*`. O restore não passa por
   `normalizeEventFields`.
4. Campo novo **ao lado** do antigo; nunca mude o formato de um existente. O
   deploy reverte sozinho quando o smoke reprova, e a versão anterior leria o
   formato novo errado — foi por isso que `youtubeMais` nasceu ao lado de
   `youtubeId` (#209).

**Cliente.** A tríade e o resto:

5. **HTML**: um `.field` dentro do bloco `bf-*` certo, com `<label for="f-novo">`
   (toggle: `<label class="toggle-label" for>` + `<label class="toggle">`). O
   teste confere que todo `for=` aponta para um `id` que existe, que não sobrou
   rótulo solto e que todo campo tem nome — o que não tem rótulo visível leva
   `aria-label` (§12).
6. **`openForm`** — preenche o campo, e dá o valor padrão do evento novo.
7. **`snapshotForm`** — entra no instantâneo: é o que decide "sujo" e o que vai
   para o rascunho.
8. **`submitForm`** — entra no `body` enviado.
9. **`restoreDraft`** — volta do rascunho.
10. **`atualizaResumos`** — se a mudança deve aparecer na linha do bloco
    recolhido.
11. **`cardProjetoPainel`** — só se o dono precisa ver o dado na lista (§5).
12. Usou uma propriedade de DOM nova no script? Acrescente-a em
    `tests/helpers/scripts-embutidos.d.ts`: o tsc dos scripts embutidos usa
    listas fechadas.

**Verificação.** `npx vitest run tests/painel.test.js tests/painel-pares.test.js tests/scripts-embutidos.test.js`,
`npm run verifica:painel` e, se o campo faz parte do que o dono faz no dia a
dia, um passo no roteiro.

Uma exceção, e uma ressalva: o **`pinned`** não está no formulário (o destaque
é pelo menu "⋯"); e o **slug** entra em `snapshotForm` (senão, num evento novo,
digitar só a URL e fechar não perguntava nada), mas o `restoreDraft` só o devolve num
evento novo — na edição ele é somente leitura.

---

## 7. Pedidos de remoção

Quem pede para tirar uma foto do ar (LGPD) usa o formulário da página pública
(README, "Sistema de solicitação de remoção"). Aqui o dono vê e responde.

**A ajuda** ("O que cada botão faz") nasce recolhida: aberta, empurrava o primeiro
pedido para fora da tela do celular.

**Agrupamento.** Um bloco por evento, com o título, o slug em monoespaçada e o
selo "N pendente(s)". Dentro do bloco, os pendentes ficam em cima e os
resolvidos ficam recolhidos sob um botão "▶ N resolvida(s)" (abre como "▼").
Os grupos seguem a ordem do pedido mais recente de cada evento. Sem nenhum
pedido: "Nenhum pedido de remoção ainda."

**Cada pedido** mostra: estado (pendente/resolvido), data, **Tipo** (Número da
foto, Link da foto ou Arquivo enviado), **Identificação**, nome do arquivo (o
arquivo em si só vai por e-mail; nunca fica no KV), **E-mail**, **Telefone**
(registro antigo, que só tem `contact`, mostra "Contato"), **Mensagem** e o
estado dos três e-mails: "aviso enviado ao seu e-mail" (ao dono), "confirmação
enviada" (ao solicitante) e "aviso de resolução enviado", em verde. Um status
que existe e não é `sent` aparece como o texto do erro, em vermelho (`error: …`
nos três; "skipped: teto de e-mails do dia atingido" também nos três;
"skipped: RESEND_API_KEY não configurada" só no aviso ao dono). Nos
e-mails ao solicitante, status vazio (sem a chave do Resend, ou pedido sem
e-mail) não mostra nada.

**"Marcar como resolvido e avisar por e-mail".** Pede confirmação antes (o e-mail afirma que a foto saiu). `PUT /api/removal-requests/<id>/resolve` marca o
pedido, grava `resolvedAt` e **envia o e-mail de resolução ao solicitante**
(assunto "Solicitação atendida — <título do projeto>"; só sai com
`RESEND_API_KEY` configurada e se o pedido tem e-mail). A ordem certa é: remover
a foto do Drive primeiro, resolver depois — o painel não remove nada, porque o
site nunca hospedou a foto. Depois da resposta, a lista é recarregada e o selo
da navegação atualiza sozinho.

- O botão fica desabilitado enquanto a requisição corre: um duplo clique
  mandava dois `PUT` simultâneos, os dois liam o pedido ainda em aberto e a
  pessoa recebia dois e-mails.
- O servidor também protege a repetição em sequência: resolver um pedido que já
  está resolvido devolve o gravado, sem reenviar nada.
- Se o KV recusar a gravação (cota), a resposta diz se o e-mail já saiu — o dono
  não resolve de novo às cegas.
- A franquia de e-mail (Resend) é a mais apertada depois do KV (`TODO.md`); cada
  resolução gasta um.

**Pedido que chegou sem a foto (6.34.0).** **Registrar pedido**, no alto da aba, é para
o que veio por WhatsApp, e-mail ou pessoalmente: o link da foto, quem pediu, o dia em
que chegou (o prazo conta dele) e, se quiser, o contato e o que a pessoa disse. No que
veio pelo formulário só com um número ou um arquivo, o cartão tem **Indicar a foto**.
Nos dois, o pedido passa a ter "Remover da galeria", como os da galeria. Sem e-mail no
pedido, o aviso lembra de responder à pessoa.

**Pedidos feitos pela galeria** ("Pedir remoção desta foto", README). Vêm
com `origem: 'galeria'` e mostram a **miniatura da foto** (lh3, 160 px) com
link para o álbum, o motivo (sou eu / menor de idade / outro) e, para menor, o
selo de **prioridade**. O pedido **não esconde a foto**: ela continua na
galeria até você decidir (o card diz "a foto continua na galeria até você
decidir", ou "a foto está oculta da galeria" se você já a tinha escondido). Em
vez de só "Marcar como resolvido", os botões decidem a foto:

- **Remover da galeria**: a foto vai para `fotosOcultas` (sai do site em até
  2 minutos), aqui e nos outros projetos em que o mesmo arquivo está (6.20.0,
  #496); o pedido é resolvido e **quem pediu** recebe o e-mail de atendido; o
  **autor** da foto (se tem e-mail nos créditos) é avisado. O aviso na tela diz de
  onde mais ela saiu. Apague também a foto no Drive, nas duas pastas. Se o projeto já está no teto de fotos
  ocultas, o painel responde 409 em português.
- **Manter na galeria**: a foto fica (ou volta, se estava oculta), o pedido é
  resolvido, e quem pediu recebe um e-mail explicando que a foto foi mantida;
  o autor também é avisado.

`PUT /api/removal-requests/<id>/resolve` aceita `{desfecho: 'removida' |
'mantida_na_galeria'}`; os nomes antigos `mantida` e `devolvida` continuam
valendo para pedidos e telas antigas. Sem corpo, nada muda no evento. No modo
galeria do dono, a foto oculta a pedido leva o selo **"Oculta a pedido"**.
Custo no KV: 1 escrita do evento (se o desfecho a muda) mais 1 do pedido.
Cobertura: `tests/galeria-remocao.test.js` e o cenário "Pedidos da galeria" do
`verifica:painel`.

**O prazo (6.21.0, #499).** O cartão pendente diz até quando responder (15 dias
depois do pedido, ou 48 h quando envolve menor, o que o site promete), em vermelho nos últimos 3 dias e quando
venceu. Um lembrete por e-mail sai às 9h nos dias 3, 7, 10, 13 e 15 (de menor de
idade, desde o dia seguinte ao pedido), e a cada 5 dias depois do prazo.

**"Ainda no ar" (6.20.0, #496).** Um pedido já resolvido como removido volta para
os pendentes, e conta no selo, se a foto ou uma cópia dela ainda aparece em algum
projeto: decidido antes de a remoção valer para as cópias, uma pasta copiada
depois, ou alguém a mostrou de novo na galeria. O cartão diz onde. **Ocultar agora**
tira de todos os lugares; **Deixar na galeria** pergunta antes e registra que a
pessoa voltou atrás. Com duas ou mais, **Ocultar todas** faz uma de cada vez.
Nenhum manda e-mail: a pessoa já recebeu a resposta. Cenário "Fotos removidas ainda
no ar" do `verifica:painel`. Vale para sempre: 180 dias depois da resposta o pedido
sai do painel com os dados de quem pediu, mas o site guarda qual era a foto (6.28.0,
#519). Se ela reaparecer, o cartão volta só com ela.

**"Falta apagar do Drive" (6.22.0, #501).** Depois de "Remover da galeria" ou
"Ocultar agora", uma folha traz o link de cada arquivo que ainda está numa pasta do
Drive (a do pedido primeiro, depois as cópias), junto do que seria o aviso comum. O
site não tem como apagar lá. Os mesmos links ficam no cartão resolvido, que só fica
apagado quando não falta nada, e a lista recolhida diz quantos faltam ("▶ 3
resolvidas · 1 com arquivo no Drive"). O link some quando a lista da pasta é relida
sem o arquivo: na próxima atualização da galeria. Se o projeto tem a pasta "Para o
Instagram" ou a de vídeos, a versão que está lá entra na mesma lista (6.29.0, #522);
no cartão, ela chega um instante depois dos outros links. Às segundas, o lembrete das
9h traz os links do que ainda não foi apagado.

**"Tire também do Google" (6.30.0, #525).** A mesma folha traz os passos no Search
Console e o endereço da foto e o de cada cópia, com um botão para copiar. Vem aberto
no pedido que envolve menor (e a folha abre mesmo sem nada no Drive); nos outros,
recolhido em "A foto já aparece no Google?". Só para galeria que o Google pode ler. O
painel não tem como fazer o pedido: a ferramenta exige a conta do dono.

**"A pessoa voltou atrás" (6.26.0, #513).** O olho da galeria recusa mostrar de novo
uma foto que saiu a pedido, ela ou uma cópia, para o dono e para a editora: na
galeria nada diz por que ela está oculta, e um toque por engano a punha de volta no
ar. Se quem pediu mudou de ideia, o dono registra no cartão resolvido, com
confirmação; o pedido passa a "mantida na galeria" e o olho volta a funcionar.

**O arquivo que alguém manda de novo (6.27.0, #518).** Nada a fazer no painel: o
envio pelo site recusa, e o que voltar direto pela pasta do Drive é ocultado na
leitura seguinte dela. O dono recebe um e-mail com o link, e o cartão resolvido volta
a dizer que falta apagar do Drive. Vale para o mesmo arquivo (nome e tamanho):
renomeado ou exportado de novo, ele passa.

**"Fotos ocultas num projeto aparecem em outro" (6.25.0, #507).** No fim da aba, um
bloco recolhido que só existe quando há alguma. Ocultar pelo olho vale só para
aquele projeto, e a editora do álbum não fica sabendo que a mesma foto está no
projeto do evento. **Ocultar também** a tira de onde ela aparece; **Deixar assim**
não mexe em nada e não a mostra mais. Não conta no selo nem manda e-mail, e as de
um pedido de remoção ficam no "Ainda no ar". É buscado ao abrir a aba; se a busca
falhar, o bloco não aparece.

Os pedidos são carregados na abertura da página (para o selo) e recarregados a
cada resolução. Falha ao carregar: o motivo, e o botão "Tentar de novo".

---

## 8. Métricas

Desde a v2.0 (#215) a seção é um painel de gráficos. Ela faz **duas leituras em
paralelo**, cada uma com o seu erro — uma falhar não apaga a outra da tela —, ao
abrir e a cada **↻ Atualizar** (que não é automático: uma leitura de minuto em
minuto renovaria a sessão para sempre, e o painel esquecido aberto nunca cairia
por inatividade):

- `GET /api/metrics` — os **totais desde sempre**, uma linha por projeto
  (`{ slug, title, views, driveClicks }`, por visitas decrescentes);
- `GET /api/metrics/desempenho`, depois das outras duas: o bloco
  **Desempenho para os visitantes** (#134). As faixas bom, médio e ruim são as
  do Google para Web Vitals. Uma falha aqui não mexe no resto da aba;
- `GET /api/metrics/diario?dias=180` — a **série por dia**:
  `{ hoje, dias[], primeiroDia, projetos: { <slug>: { views[], driveClicks[] } }, gate: { turnstile[], email[], noscript[] }, gateTotal }`,
  com os dias de São Paulo. Projeto excluído não aparece (só slugs que existem).

**O filtro não pede nada ao servidor**: tudo o que muda com ele é recortado e
desenhado no navegador a partir daquela leitura de 180 dias. "atualizado às
HH:MM" (`#metrics-atualizado`) diz a hora da última leitura.

De cima para baixo, na ordem em que se lê:

1. **Filtros**, numa linha acima de tudo o que eles mudam: o período
   (`#metrics-periodo`: 7, 30 ou 90 dias, `aria-pressed`; 30 de início, e o
   escolhido volta ao recarregar — `sessionStorage`, chave `painel:periodo`) e
   o projeto (`#metrics-projeto`: "Todos os projetos" ou um, em ordem
   alfabética).
2. **Os números do período** (`#metrics-resumo`): **Visitas**, **Abriram o
   Drive**, **Taxa de abertura** (abriram ÷ visitas) e **Hoje** (visitas de
   hoje, com quantos abriram o Drive). Os três primeiros comparam com o período
   anterior de mesmo tamanho — "▲ 60% vs. 30 dias antes"; a taxa, em pontos
   percentuais; o leitor de tela ouve "alta de"/"queda de" no lugar da seta.
   Sem série por dia ainda (logo depois do deploy da v2.0), são três blocos com
   os totais "desde o início", como antes.
3. **Acessos por dia** (`#bloco-acessos`): um gráfico de linhas, **um eixo
   só**, com Visitas (azul), Abriram o Drive (laranja) e Abriram a galeria, legenda com os totais
   e o pico marcado e escrito na descrição ("Pico: 64 visitas em dom, 04/10").
   O SVG é desenhado na largura medida — girar o celular redesenha.
   - **A cruz**: o ponteiro (mouse, dedo, caneta) mostra o dia e os dois
     números numa dica (`#dica-acessos`) que **nunca cobre o ponto que
     descreve** — vai ao lado da cruz; no celular, se não couber, acima do
     ponto mais alto, abaixo do mais baixo, no vão entre os dois ou, em último
     caso, acima do gráfico. No toque, a dica fica até tocar fora.
   - **Teclado**: com o gráfico em foco (`tabindex="0"`), ← e → andam um dia,
     Home e End vão às pontas, Esc esconde; cada passo é anunciado ao leitor de
     tela (`#acessos-anuncio`, `aria-live`).
   - **Antes da v2.0 não há dia**: a linha fica em branco (não é zero) e uma
     nota diz desde quando a contagem existe.
   - **Ver como tabela** (`#acessos-ver-tabela`, `aria-expanded`) abre
     `#acessos-tabela`, do dia mais recente ao mais antigo — o mesmo dado, para
     quem não lê gráfico.
   - **⬇ CSV**: `metricas-por-dia-AAAA-MM-DD.csv`, colunas `dia`, `slug`,
     `titulo`, `visitas`, `abriram_drive` — a série inteira que o painel tem,
     a partir do primeiro dia contado.
4. **Dia da semana** (`#grafico-semana`): a média de visitas de cada dia da
   semana no período, em sete colunas. "Dia mais movimentado: …" fica escrito
   embaixo (`#semana-leitura`, `aria-live`); tocar numa coluna lê o número
   dela.
5. **Como passaram pelo portão** (`#grafico-portao`): quantos acessos ao Drive
   o portão liberou por **modo de verificação** — Verificação automática
   (Turnstile), Código por e-mail e Sem JavaScript —, com a contagem e o %. É o
   número que faltava para calibrar os baldes depois de um evento (#230): muito
   "código por e-mail" ou "sem JavaScript" costuma ser bloqueador de anúncio ou
   rede que atrapalha a verificação. Vale para todos os projetos — a contagem
   (`gate:<modo>`) é só um número, sem projeto nem IP.
6. **Projetos no período** (`#metrics-ranking`): cada projeto com visitas,
   Drive e taxa, uma barra na ordem escolhida (`#metrics-ordem`: Visitas,
   Abriram o Drive, Taxa) e a curva das visitas por dia. **Tocar num projeto
   foca os gráficos nele** (`aria-pressed`, e a tela rola até o gráfico);
   tocar de novo volta a todos. No fim, quantos projetos não tiveram visita.
7. **Total desde o início** (`#metrics-body`): a tabela de antes da v2.0 —
   Projeto (título e `/slug`), Visitas (com uma barra proporcional atrás do
   número), Drive, Taxa (Drive ou galeria ÷ visitas), Galeria (aberturas,
   uma por hora por navegador) e Galeria ↓ (downloads da galeria feitos por
   visitante — "para redes" e "tamanho máximo"); clicar no cabeçalho ordena (a primeira vez,
   decrescente; a segunda inverte; ▲/▼ e `aria-sort` dizem o sentido). Inclui o
   que o KV contava antes do Durable Object, por isso é maior que a soma dos
   dias. **⬇ CSV** (`#metrics-export`, escondido sem dados):
   `metricas-AAAA-MM-DD.csv`, colunas `title`, `slug`, `views`, `driveClicks`,
   `galeriaViews`, `baixarRedes`, `baixarMax`. Os cartões do topo, o gráfico
   de acessos (com a linha da galeria), o bloco "Fotos baixadas na galeria",
   os chips do ranking ("Abriram a galeria", "Fotos baixadas") e o CSV por
   dia (`abriram_galeria`, `baixadas_redes`, `baixadas_max`) seguem a mesma
   contagem (v3.0).
   A nota lembra: conta **visitante único por hora, não recarregamento** (cookie
   `fv_<slug>` de 1 h; HEAD e prefetch também não contam) — recarregar para
   testar não mexe no número, de propósito.

**Aba "Galeria" (v3.1).** Acima de tudo isto há duas abas (`role="tablist"`,
`#metrics-abas`): **Geral** (o que está descrito acima) e **Galeria**. Setas
esquerda/direita, Home e End trocam de aba (tabindex móvel, `aria-selected`,
`aria-controls`); os filtros de período e de projeto valem para as duas. A aba
Galeria mostra, para o recorte escolhido:

- três cartões: **Abriram a galeria**, **Fotos baixadas** e **Baixadas por
  abertura** (fotos baixadas ÷ aberturas; é uma razão e pode passar de 1, pois
  quem abre baixa várias), cada um comparado com o período anterior de mesmo
  tamanho;
- a curva de **aberturas por dia** e a de **fotos baixadas por dia** ("para
  redes" e "tamanho máximo"), com as mesmas cores da aba Geral e o mesmo
  "Ver como tabela";
- o **ranking por capítulo** (`#galeria-capitulos`), só para um projeto com
  capítulos ligados: aberturas de cada capítulo no período e a diferença para o
  anterior. O nome vem do slug da pasta (o painel não guarda o nome do
  capítulo), então "festa-de-formatura" aparece como "Festa de formatura";
- **⬇ CSV** (`#galeria-csv`): `galeria-por-dia-AAAA-MM-DD.csv`, colunas `dia`,
  `slug`, `capitulo`, `aberturas`, `baixadas_redes`, `baixadas_max`.

O servidor devolve os capítulos em `capitulos` na resposta de
`/api/metrics/diario` (`{ <slug>: { <capitulo>: [aberturas por dia] } }`),
lidos do contador `galeria_views:<slug>:<capitulo>`, que a abertura da página do
capítulo já soma — nenhuma chamada nova. Não há top de fotos mais baixadas: o
site não conta por foto (só por capítulo), e começar a contar por foto
multiplicaria as chaves do contador.

Estados: "Carregando…"; série que não carregou ("Não deu para carregar a
contagem por dia. Toque em “Atualizar”…", e o resto da seção segue com os
totais); nenhum dia contado ainda ("A contagem por dia começa com a versão
2.0…"); "Erro ao carregar métricas." (os totais); "Nenhuma visualização
ainda." (nenhum projeto).

**Do lado do servidor** (`src/counters.js`, `handleMetricsDiario` em
`src/rota-metricas.js`): cada incremento soma também no balde do dia,
`d:<AAAA-MM-DD>:<chave do total>`, no **mesmo** Durable Object e na **mesma**
gravação do total — nenhuma chamada a mais por visita. A série é podada depois
de **400 dias** (`METRICAS_RETENCAO_DIAS`, uma vez por dia, no primeiro
incremento), e `?dias=` vai de 1 a 180 (`METRICAS_DIAS_MAX`; 90 se ausente).

**Testes**: as contas são funções puras do script da página — escala do eixo,
recorte por período e projeto, variação, pico, média por dia da semana, marcas
do eixo x, o desenho das linhas, colunas e da curva — e
`tests/metricas-painel.test.js` as tira do template e executa no node. O
servidor está em `tests/metricas.test.js`, e a
gravação atômica do total com o balde do dia, na suíte `workers`. No navegador,
o `npm run verifica:painel` semeia uma série sintética e confere gráfico,
filtros, cruz no mouse, no toque e no teclado, a dica que não cobre o ponto,
tabela, CSV e o foco num projeto (§15.2).

**Na prévia de PR**, o menu "Testes" da faixa tem **Gerar 90 dias de métricas
de exemplo** — a mesma série sintética do `verifica:painel` —, para ver tudo
isto com números sem esperar meses de visitas (README, "Prévia de PR").

---

## 9. Ajustes

Cinco grupos: Site, Dados, Conta, Links e Sobre, com um índice de atalhos no topo
(`.indice`: no celular a seção tem quatro telas de altura). Cada bloco tem título, uma frase do
que faz e os controles; o de Sobre não tem controle nenhum — mostra a versão do
site (`VERSAO`, `src/config.js`) e a lista do que ela trouxe.

| Grupo | Bloco | Controles | Chamada | Confirmação |
| --- | --- | --- | --- | --- |
| **Site** | Selo de agenda | campo `#agenda-texto` (≤ 80 caracteres; Enter salva) e **Salvar** | `PUT /api/settings/agenda` `{ texto }` | — |
| | Categorias | chips com × (`data-cat-del`), campo `#cat-new` (≤ 40; Enter cria) e **Adicionar** | `POST /api/categories` · `POST /api/categories/delete` | excluir pede **digitar o nome**; avisa em quantos eventos a categoria está |
| **Dados** | Backup dos dados | **⬇ Baixar backup JSON** e a linha `#backup-ultimo` ("Último backup: …") | `GET /api/backup` | — |
| | Exportar planilhas | **Consentimentos**, **Pedidos de remoção**, **Métricas: totais** e **Métricas por dia** (CSV) | `GET /api/consent/export` · `GET /api/removal-requests` · `GET /api/metrics` · `GET /api/metrics/diario?dias=180` | — |
| | Dados de uma pessoa | `#ti-nome`, `#ti-email`, `#ti-telefone` (o que souber; Enter procura) e **Procurar**. A folha lista o que achou, com o igual marcado e o parecido não; **Preparar resposta** dá o texto, para copiar ou baixar | `POST /api/titular` | — |
| | **Cópias automáticas** *(sensível)* | escolha do dia (`#copia-dia`), **⬇ Baixar** e **↩ Restaurar esta cópia** | `GET /api/backup/copias`, `GET /api/backup/copias/<dia>` e `POST /api/backup/restore` | restaurar: digitar `RESTAURAR` |
| | **Restaurar backup** *(sensível)* | arquivo `#restore-file` (`.json`) e **↩ Restaurar backup** | `POST /api/backup/restore` | digitar `RESTAURAR` |
| **Conta** | **Trocar a senha do painel** *(sensível)* | `#cur-pass` (senha atual, desde a 5.2.3), `#new-pass`, `#new-pass2` e **Salvar nova senha** | `PUT /api/settings/password` `{ atual, password }` | digitar `TROCAR` |
| | Sair dos outros aparelhos | botão `data-onclick="revokeOtherSessions"` | `POST /api/sessions/revoke-others` | simples: "Encerrar sessões", sem digitar |
| **Sobre** | Versão (`#bloco-versao`) | só leitura: "Versão X.Y.Z" e "O que mudou nas últimas versões" (até cinco, em uma linha cada; troque ao publicar uma versão que o dono note) | — | — |

Os dois blocos **sensíveis** têm borda vermelha e o selo "Pede confirmação
digitada": mudam dados globais ou a credencial. É o que sobrou da antiga "zona de
perigo", agora no lugar de cada ação em vez de num cartão à parte.

- **Selo de agenda.** Uma frase curta no topo da galeria e da /sobre ("Agendando
  para janeiro/2027"); vazio, o selo some (a chave `agenda` é apagada). O servidor
  limpa o texto (uma linha, sem espaço sobrando, ≤ 80); o site público lê com
  cache de 30 s, e o KV leva até mais 30 s para chegar aos outros locais: o
  toast diz "até 1 min" (§6.2). **Fora do backup**: é uma frase, redigitada em
  segundos.
- **Categorias.** Alimentam os filtros da galeria e do painel e o select do
  formulário. Até a primeira alteração valem Formatura, Casamento, Ensaio, Evento
  e Outro; o máximo é 30, de até 40 caracteres, sem repetir (maiúsculas não
  contam). Excluir uma categoria a tira de todos os eventos que a usavam.
- **Backup.** `fotos-backup-AAAA-MM-DD.json`, versão 3: eventos, categorias,
  pedidos de remoção (com e-mail e telefone de quem pediu), a prestação de
  contas, quem saiu da busca pelo rosto e o registro de
  consentimento (com IP e aparelho de cada aceite; até 1500 no plano gratuito e
  30 000 no pago, os mais recentes —
  o completo é o `wrangler d1 export`, `docs/RELEASE.md`), então o arquivo pede
  cuidado: guardar protegido e apagar no prazo do registro. O toast lê o
  cabeçalho `X-Backup-Consentimento` (`avisoDoBackup()`) e avisa em vermelho
  quando o registro veio só em parte ou não veio (D1 fora), e também
  `X-Backup-Contas` e `X-Backup-Saidas`. O bloco do painel diz o que não entra. A **cópia automática** (6.24.0, #505, `src/copia-diaria.js`) sai todo dia à meia-noite de São Paulo com os projetos, as categorias e a prestação de contas, dura 30 dias e mora no KV do site: protege de um erro, não da perda da conta. Lista de projetos vazia não vira cópia. Os pedidos de remoção e os aceites não entram nela. O download é um `fetch`
  (`downloadBackup()`) e depois um `<a download>` com o blob, como o CSV. Com a
  sessão expirada, o 401 leva ao login pelo mesmo `vaiParaOLogin()` do `api()`:
  antes, o navegador mostrava o JSON do erro.
- **Lembrete de backup.** Sob o botão, a linha `#backup-ultimo` diz "Último
  backup: hoje", "ontem" ou "há N dias (dd/mm/aaaa)" — a conta é por dia de São
  Paulo (`hojeEmSaoPaulo`); nunca baixado ou há mais de 30 dias, vira aviso em
  âmbar. A chave `backup:ultimo` (o instante da **entrega**, não o de gravar o
  arquivo) é gravada por `GET /api/backup`; o `HEAD` não conta. Depois do
  download, a linha muda no lugar, sem recarregar a página.
- **Planilhas.** O CSV de consentimentos vem do servidor (D1; 503 sem o banco
  provisionado); os de pedidos e de métricas (totais e por dia) são montados no
  navegador por `toCSV()`, com BOM, citação e a defesa contra injeção de
  fórmula (`=`, `+`, `-`, `@`, TAB, CR iniciais ganham um apóstrofo) — o export
  do navegador é justamente o que carrega texto cru digitado por visitante.
- **Restaurar.** *Merge*, nada é apagado: eventos com o mesmo `id` são
  atualizados só se o do backup for mais recente; categorias são unidas; pedidos
  entram por `id`; aceites do registro de consentimento só entram se faltarem
  (nunca alteram um existente; não entram na prévia). A confirmação diz quantos
  aceites o arquivo traz, e o toast conta o que entrou ("Restaurado: N
  adicionados, M atualizados, K ignorados (sem id ou URL válida)", mais
  `textoConsentRestaurado()` para o registro) e a página recarrega em 1,8 s
  — voltando para Ajustes (§3).
- **Trocar a senha.** O mínimo é 12 caracteres (a política completa está em
  `validatePassword`, `src/security.js`): três tipos de caractere, ou uma frase
  de 20 ou mais. O cliente só confere "preenchida", "iguais" e o mínimo; o resto é
  do servidor, e o toast mostra o motivo. A sessão de quem trocou continua; as
  outras são revogadas pela mesma `encerraOutrasSessoes` do "Sair dos outros
  aparelhos" (§14).
- **Sair dos outros aparelhos.** Encerra a sessão do painel em todos os aparelhos
  menos o atual; em outro local, pode levar até 30 s. É a mesma função da troca de
  senha (`encerraOutrasSessoes`, `src/utils.js`): grava primeiro o marcador
  `admin_sessions_corte` no KV (TTL de 25 h) e depois apaga os outros registros. O
  `verifySession` consulta o marcador **antes** de renovar o `lastSeen` — sem ele,
  o cache do KV deixava um aparelho revogado entrar por até 30 s e a renovação
  ressuscitava a sessão por mais 24 h. A confirmação é simples, sem digitar, e o
  toast conta "N sessões encerradas."
- **Sair com algo não salvo.** A nova senha, a categoria nova, o texto do selo
  e o arquivo escolhido para restaurar pedem "Sair do site?" ao recarregar ou
  sair (`ajustesSujos()`, no `beforeunload`). Na saída para o login por sessão
  expirada o pedido vale mesmo com o rascunho guardado: o texto de Ajustes não
  vai para o rascunho, e ficar na página é o jeito de copiá-lo. O restaurar tira
  o arquivo do campo quando dá certo, para o recarregamento de 1,8 s não
  perguntar.

### Confirmação digitada

`confirmDialog(opts)` é o diálogo temático do painel (não existe mais
`alert()`/`confirm()` nativo). Com `opts.typeToConfirm`, o botão de confirmar
fica **desabilitado** até o texto digitado bater com o esperado — sem diferenciar
maiúsculas e ignorando espaços nas pontas. O que se digita:

| Ação | Digita |
| --- | --- |
| Excluir projeto | o título do projeto |
| Excluir categoria | o nome da categoria |
| Aplicar categoria/acesso em massa | a quantidade de projetos selecionados |
| Restaurar backup | `RESTAURAR` |
| Trocar a senha | `TROCAR` |
| Descartar alterações do formulário | nada: confirmação simples |

O diálogo prende o foco entre o campo, "Cancelar" e o botão; `Esc` cancela;
`Enter` confirma quando liberado, menos com o foco em "Cancelar", onde cancela; o
que apaga ou descarta (`danger`) começa com o foco em "Cancelar". `opts.cancelLabel`
troca o texto desse botão ("Continuar editando"). O foco volta a quem o abriu.

---

## 10. Endpoints: o que a página chama

Nenhum endpoint mudou no redesenho; a v2.0 acrescentou o da série por dia
(`/api/metrics/diario`, §8) e, depois dela, o "Sair dos outros aparelhos" trouxe
`/api/sessions/revoke-others`. Todo `/api/*` daqui exige sessão
(`checkAuth`) e, para escrita, passa pelo portão de CSRF do roteador (README,
"Rotas HTTP").

**Duas pessoas mexendo ao mesmo tempo (v6.19.10, #494).** Mudanças em projetos
diferentes ficam as duas, mesmo com segundos de diferença: o servidor refaz a
segunda em cima da primeira (`src/gravacao.js`). No **mesmo** projeto, quem salva o
formulário por último recebe o 409 da linha "Salvar edição". Qualquer escrita daqui
pode responder 409 com "Nada foi salvo: outra mudança estava sendo gravada ao mesmo
tempo", se em 9 s não houve vez; é só tentar de novo.

| Ação (função) | Método e caminho | Corpo | Resposta e observações |
| --- | --- | --- | --- |
| Salvar evento novo (`submitForm`) | `POST /api/events` | o payload do formulário (§6.2) | 201 com o evento; 400 (slug, título ou Drive), 409 (slug repetido) |
| Salvar edição (`submitForm`) | `PUT /api/events/<id>` | idem | o evento salvo; 400 se o link do Drive não for reconhecido (sem `https://`, o de `drive.google.com` é completado); 404; 409 se a URL estiver em uso, ou se o `updatedAt` enviado (o do projeto quando o formulário abriu) já não for o salvo: nada é gravado e o digitado fica no formulário |
| Destacar (`togglePin`) | `PUT /api/events/<id>` | `{ pinned }` | só o que veio muda |
| Ocultar/Mostrar (`toggleVisible`) | `PUT /api/events/<id>` | `{ visible }` — só o que muda, como o Destacar (mandar o evento inteiro desfazia o que outro aparelho tivesse editado) | o evento salvo, inteiro |
| Excluir (`deleteEvent`) | `DELETE /api/events/<id>` | — | `{ deleted: true }`; apaga também os contadores do slug |
| Aplicar categoria em massa | `POST /api/events/bulk-category` | `{ ids, category }` | `{ updated, category }` |
| Aplicar acesso em massa | `POST /api/events/bulk-access` | `{ ids, accessType }` | `{ updated, accessType, revs }` (`revs`: `updatedAt` de antes e depois de cada projeto, para o painel não levar 409 da própria mudança); "Só aprovados" é recusado (400): ele precisa do álbum pai. Quem já é "Só aprovados" não sai dele em lote: é pulado e contado em `pulados` |
| Criar categoria | `POST /api/categories` | `{ name }` | 201 `{ categories }`; 409 (repetida, ou 30 no máximo) |
| Excluir categoria | `POST /api/categories/delete` | `{ name }` | `{ categories, cleared }` |
| Salvar selo de agenda | `PUT /api/settings/agenda` | `{ texto }` | `{ texto }` já limpo |
| Trocar a senha | `PUT /api/settings/password` | `{ atual, password }` | `{ ok: true }`; 400 sem a senha atual ou com o motivo da política; 403 com a senha atual errada (conta para o alerta de força bruta); 429 no limite de tentativas do login |
| Sair dos outros aparelhos (`revokeOtherSessions`) | `POST /api/sessions/revoke-others` | — | `{ ok: true, encerradas }`; preserva a sessão atual e encerra as outras (noutro local, até 30 s); grava o marcador `admin_sessions_corte` no KV |
| Baixar backup | `GET /api/backup` | — | arquivo `.json`, por `fetch` e blob; grava `backup:ultimo` (o lembrete de Ajustes → Dados; o `HEAD` não conta); 401 leva ao login (`vaiParaOLogin()`) |
| Restaurar backup | `POST /api/backup/restore` | o JSON do backup | `{ ok, added, updated, skipped, total, slugsRepetidos?, removidas?, contasAdded?, saidasAdded?, removalRequestsLeft? }`; no backup v2, também `categories` (a contagem gravada, não a lista), `categoriesDropped` (se passou de 30) e `removalRequestsAdded` — na prévia de PR, `removalRequestsSkipped` no lugar dos pedidos |
| Planilha de consentimentos | `GET /api/consent/export` | — | CSV (`fetch` e blob); 503 sem D1 |
| Dados de uma pessoa (`procuraPessoa`, `mostraPessoa`) | `POST /api/titular` | `{ nome, email, telefone, escolhidos? }` | `{ grupos, falhas }`; com `escolhidos`, `{ texto }`. Lugar que não respondeu aparece na folha, e a resposta não é oferecida |
| Planilha de pedidos | `GET /api/removal-requests` | — | CSV montado no navegador |
| Planilha de métricas (`exportMetricsCSV`) | `GET /api/metrics` (se ainda não carregou) | — | CSV montado no navegador: `metricas-AAAA-MM-DD.csv` |
| Planilha da série por dia (`exportSerieCSV`) | `GET /api/metrics/diario?dias=180` (se ainda não carregou) | — | CSV montado no navegador: `metricas-por-dia-AAAA-MM-DD.csv` |
| Carregar pedidos (`loadRequests`) | `GET /api/removal-requests` | — | lista, mais recente primeiro |
| O que resta nas pastas ao lado (`completaPedidos`) | `GET /api/removal-requests?pastas=1` | — | a mesma lista, com a pasta do Instagram e a de vídeos no `noDrive`; só se algum pedido tem `pastasAoLado` |
| Registrar pedido (`pedidoDeFora`) | `POST /api/removal-requests` | `{ link, motivo, recebidoEm, email, telefone, mensagem }` | o pedido gravado; 400 com o que falta. Nenhum e-mail sai |
| Indicar a foto (`pedidoDeFora(id)`) | `PUT /api/removal-requests/<id>/qual` | `{ link }` | o pedido com a foto; 400 se ela não está em galeria nenhuma, 409 se ele já tem uma |
| Resolver pedido (`resolveRequest`) | `PUT /api/removal-requests/<id>/resolve` | `{ desfecho }` (pedido da galeria) | o pedido atualizado, o e-mail ao solicitante e, se for o caso, `tambem`, `noDrive`, `semVaga` ou `semConferirCopias` |
| Foto removida que ainda aparece (`fotoRemovidaNoAr`) | `POST /api/removal-requests/<id>/foto` | `{ ocultar }` | `{ id, tambem?, noDrive?, semVaga?, semConferirCopias?, revs }`; 404 se o pedido não foi resolvido como removido |
| Rosto | `GET /api/rosto/progresso` e `/saidas`; `POST /api/rosto/indexar` e `/desfazer` | — | progresso do indexador e quem saiu da busca |
| Faixa e fotos | `POST /api/galeria/faixa`, `GET /api/galeria/apagadas`, `GET /api/pasta-fotos` | — | faixa de fotos escolhidas, apagadas e a grade do "Escolher do Drive" |
| Controle de acesso | `GET /api/controle/lista`, `POST /api/controle/encerrar` | — | quem entrou; encerrar acessos |
| Contas | `GET /api/contas`, `POST /api/contas` | — | prestação de contas |
| Carregar métricas (`loadMetrics`) | `GET /api/metrics` e `GET /api/metrics/diario?dias=180`, em paralelo | — | os totais: `[{ slug, title, views, driveClicks, galeriaViews, baixarRedes, baixarMax }]`; a série: `{ hoje, dias, primeiroDia, projetos, gate, gateTotal }` (§8). Cada uma com o seu erro |
| Entrar | `POST /dashboard/login` (formulário) | senha e token do Turnstile | 302 para `/dashboard` |
| Sair | `POST /dashboard/logout` (formulário) | — | página que limpa o navegador (`Clear-Site-Data` e script) e segue para `/dashboard` |

`GET /api/categories` existe no servidor, mas a página não a usa: as categorias
chegam no HTML e nas respostas das mutações. O link "Galeria" do card
(`GET /galeria/<slug>`) e o "Abrir a página" do formulário (`GET /<slug>`)
são navegações, não chamadas de API.

**Entrar e sair.** A tela de login (`loginHTML`) não mudou no redesenho e mora na
mesma URL: `GET /dashboard` devolve o login ou o painel conforme a sessão. Não
existe cadastro de primeiro acesso — sem hash no KV e sem o secret
`ADMIN_PASSWORD`, a resposta é 503 "Painel não configurado". O botão "Entrar" só
habilita quando o Turnstile devolve o token (ou, se o widget não carregar em 5 s,
com um aviso de bloqueador). Três recusas, escolhidas pelo `?error=`: "Senha
incorreta" (`1`; é também o que aparece quando o limite por IP — 10 tentativas a
cada 10 min e 60 por dia — estoura), "a verificação anti-robô não passou" (`ts`,
igual com a senha certa ou errada) e "o banco de dados do site não respondeu"
(`kv`: a senha pode estar certa).

**O que `api()` faz com a resposta.** Todo `fetch` do painel passa por `api()`,
com duas exceções: a planilha de consentimentos (`exportConsentCSV` chama o
`fetch` direto, para receber o CSV como blob) e o backup (`downloadBackup()`,
também um `fetch`). Na planilha um 401 vira só o toast com a mensagem do
servidor; no backup ele leva ao login, pelo mesmo `vaiParaOLogin()` do `api()`.
Em `api()`: JSON
de ida e de volta; **401** → `vaiParaOLogin()`: guarda o rascunho (`stashDraft()`,
§6.3) e navega para `/dashboard` (o login) — o erro lançado ainda chega ao `catch` de quem
chamou, então um toast "Não autorizado." pode piscar antes de a página trocar;
qualquer outro erro vira `Error(data.error)` e quem chamou o mostra num toast.
Um **503** (KV fora do ar) não é 401 de propósito: o aviso diz o que houve e a
sessão segue intacta para quando o banco voltar.

---

## 11. A página por dentro

### Estado

Tudo em variáveis do script (`let`/`const` no topo):

| Variável | Guarda |
| --- | --- |
| `events`, `categories` | cópia local dos dados; cada ação bem-sucedida a atualiza e redesenha — a página **não** rebusca a lista |
| `massMode`, `selectedIds` | modo de seleção e os ids marcados |
| `editingId`, `photoList`, `formSnapshot`, `lastFocused` | o formulário aberto: qual evento (`null` = novo), as capas, o instantâneo do "sujo" e quem tinha o foco |
| `saindoComRascunho` | `true` quando `vaiParaOLogin()` (no 401 do `api()` e do backup) leva ao login com o rascunho guardado: é o que cala o `beforeunload` do formulário (§6.3). Não cala o aviso de Ajustes (§9) |
| `agendaSalvo` | o selo como está salvo: o "sujo" de Ajustes compara com ele (§9) |
| `menuAberto` | o menu "⋯" aberto agora (no máximo um) |
| `metricsData`, `metricsSort`, `metricsLoaded` | os totais desde o início e a ordenação da tabela |
| `serieDiaria`, `metricsPeriodo`, `metricsProjeto`, `metricsOrdem`, `recorteAtual` | a série por dia (uma leitura de 180 dias) e o que o dono escolheu nos filtros; trocar o filtro redesenha daqui, sem pedir nada ao servidor. O período volta ao recarregar (`sessionStorage`, `painel:periodo`) |
| `geoAcessos`, `cruzIdx`, `tabelaAcessosAberta`, `dicasSemana` | o gráfico de acessos: medidas do SVG, o dia sob a cruz, a tabela aberta e as dicas das colunas da semana |
| `requestsLoaded` | se a lista de pedidos já chegou |

A lista local é a do carregamento da página: outro aparelho editando ao mesmo
tempo só aparece depois de recarregar.

### Eventos: delegação, nunca `on*=`

A política aplicada é a estrita (desde o #126) e não aceita handler inline:
`script-src` tem o nonce e nenhum `'unsafe-inline'`, então todo `onclick=` para
de funcionar (`RETOMADA.md` §5.1). Além disso, as listas são
refeitas por `innerHTML` — um listener ligado a um card sumiria no primeiro
redesenho. Então não há `on*=` em lugar nenhum, e tudo é delegado, em contêineres
que sobrevivem:

| Atributo | Tratador | Onde |
| --- | --- | --- |
| `data-onclick="<nome>"` | um `switch` no listener de clique do `document` | botões estáticos: navegação, cabeçalhos, formulário, ajustes |
| `data-onchange`, `data-oninput`, `data-keydown` | listeners do `document` | filtros, "Todos" da seleção, aviso de novidade; Enter nos campos de categoria e agenda |
| `data-action` (+ `data-id`, `data-i`, `data-gi`, `data-sort` ou `data-slug`, conforme a ação) | listener do contêiner | `#evt-list` (`edit`, `dup`, `del`, `pin`, `vis`, `menu`), `#photo-list` (`removePhoto`), `#requests-body` (`resolveRequest`, `toggleResolved`), `#metrics-body` (`sortMetrics`), `#metrics-ranking` (`focaProjeto`) |
| `data-cat-del` | listener de `#cat-list` | o × da categoria |
| `data-onerror="hide"`, `data-onload="show"` | listeners de **captura** no `document` | `error` e `load` não borbulham |

Botão novo e estático: `data-onclick="nome"` e um `case` no `switch`. Botão novo
dentro de uma lista: `data-action="nome"` e uma linha no listener do contêiner.

### Ids que são contrato

Estes ids são usados pelo script, pelos testes e pelo roteiro de navegador;
renomeie com `grep`: `#evt-list`, `#evt-count`, `#evt-search`,
`#category-filter`, `#status-filter`, `#mass-toggle`, `#mass-bar`, `#menu-fundo`,
`#requests-body`, `#requests-badge`, `#metrics-periodo`, `#metrics-projeto`,
`#metrics-ordem`, `#metrics-atualizado`, `#metrics-resumo`, `#bloco-acessos`,
`#grafico-acessos`, `#dica-acessos`, `#acessos-legenda`, `#acessos-ver-tabela`,
`#acessos-tabela`, `#acessos-anuncio`, `#grafico-semana`, `#semana-leitura`,
`#grafico-portao`, `#metrics-ranking`, `#metrics-body`, `#metrics-export`,
`#cat-list`, `#cat-new`, `#agenda-texto`, `#restore-file`, `#cur-pass`, `#new-pass`,
`#new-pass2`, `#app`, `#overlay`, `#sheet`, `#submit-btn`, `#photo-list`,
`#toast`, `#tab-<seção>`, `#evt-<id do evento>`, `#bf-<bloco>`, `#f-<campo>` e
`[data-resumo]`.

### Toast

`toast(msg, 'ok' | 'err')`: uma caixa no rodapé (acima da barra de baixo no
celular), verde ou vermelha, que some depois do tempo de ler: 3 s num texto curto,
6 s ou mais num erro, 12 s no máximo (`pointer-events: none`; um novo aviso substitui o anterior na hora) e é uma região viva (§12). O retorno de
ação, no painel todo:
**toast** para o resultado, **spinner e "Salvando…"** no botão do formulário,
**botões desabilitados** enquanto a requisição corre (`setRowBusy`, "Marcar como
resolvido") e **"Carregando…"** nas seções que buscam dados.

**Sem rede**, `api()` diz em português que não houve resposta e que o digitado
continua na tela; num envio, avisa que pode não ter chegado (a resposta também se
perde no caminho). Antes saía o texto do navegador, "Failed to fetch". Pedidos que
não abrem mostram o motivo e um "Tentar de novo".

---

## 12. Acessibilidade

**O que existe.**

- **Marcos**: `<aside>` (marca, navegação e saída), `<nav aria-label="Seções do
  painel">`, `<main>`, e cada seção é uma `<section>` com `aria-labelledby` e um
  único `<h1>`. Em Ajustes, `<h2>` para o grupo e `<h3>` para o bloco. Só a seção
  ativa existe para o leitor de tela (as outras são `display: none`).
- **Seção atual**: `aria-current="page"` no botão ativo da nav.
- **Chips de status**: `aria-pressed`, dentro de um `role="group"` com nome.
- **Menu "⋯"**: `aria-haspopup`, `aria-expanded`, `role="menu"` e `menuitem`, nome
  com o título do evento ("Mais ações: Formatura 2026"), teclado e devolução do
  foco (§4.3). Ícones são `aria-hidden`.
- **Formulário**: diálogo modal com foco preso, `Esc`, retorno do foco, o
  `<details>`/`<summary>` nativo para os blocos (estado e teclado de graça) e
  **nome para todo campo**: rótulo ligado por `for=`, `aria-label` ou `<label>`
  em volta. Placeholder não é nome (some ao digitar): o "Quando o aviso some",
  a caixa de colar links e as URLs das fotos (`aria-label="URL da foto N"`,
  escritas no script) levam `aria-label`, e as miniaturas das fotos, que são
  decorativas, `alt=""`. `tests/painel.test.js` confere o HTML do servidor campo
  a campo.
- **Confirmação digitada**: diálogo com `role="dialog"` e `aria-modal`, foco
  preso, `Esc` e `Enter`.
- **Foco visível** em botões, links, chips, abas da nav, `summary`, campos e no
  gráfico de acessos: contorno de 2 px em `#c0a060`. Nos campos a regra é
  própria e leva `!important`, para vencer o `outline: none` que cada campo traz
  e os estilos em linha; a caixa do slug, que corta o que passa da borda
  (`overflow: hidden`), leva o contorno em volta (`:focus-within`); nos toggles,
  cujo checkbox é invisível (`opacity: 0`), o contorno vai no trilho
  (`.toggle input:focus-visible ~ .toggle-track`); as faixas de chips que rolam
  para o lado (`.chips`, `.bf-atalhos`) têm 4 px de recheio, devolvidos por
  margem negativa, para a rolagem não cortar o contorno; o gráfico leva um anel
  de 2 px por `box-shadow`. O roteiro percorre a lista, a folha e as Métricas
  pelo Tab e exige, em cada parada, um contorno à vista e sem corte (§15).
- **Movimento**: `prefers-reduced-motion` desliga transições e animações.
- **O que está atrás de um diálogo fica `inert`** desde a v2.0: com a folha do
  formulário ou uma confirmação aberta, `#app` (e a folha, quando a
  confirmação abre por cima dela) não recebe foco nem é lido pelo leitor de
  tela — o foco preso pelo teclado não segurava quem navega por outros
  caminhos. Ao fechar, cada um volta ao que era.
- **Avisos**: o toast é uma região viva (`role="status"`, `aria-live="polite"`,
  `aria-atomic="true"`) desde a v2.0 — o leitor de tela anuncia "Evento
  atualizado!" e os erros sem tirar o foco de onde a pessoa está.
- **Contraste AA** (4,5:1) desde a v2.0: `--text3` passou de `#555` (~2,5:1) a
  `#8a8a8a` (5,3:1 sobre os blocos). O texto vermelho e o verde de "enviado" e
  "Entregue" têm tokens próprios, `--red-texto` (`#e07070`) e `--verde-texto`
  (`#4a9a4a`); o `--red` (`#c0392b`, 3,4:1 sobre os blocos) ficou para borda e
  fundo — só o `:hover` do × de excluir (categoria e foto) ainda o usa como cor
  de texto. As dicas dos rótulos ("(opcional)", "(só você vê)") são uma classe,
  `.dica-rotulo`, na cor do rótulo. `tests/painel.test.js` mede cada token de
  texto sobre `--bg`, `--bg2` e `--bg3`, mede cada selo de status sobre a
  própria cor translúcida no card e recusa cor de texto `#…` escrita em estilo
  em linha — então toda cor nova é uma classe ou um token que o teste mede, e
  uma abaixo de 4,5:1 reprova a suíte. Ele **não** mede as cores de texto
  escritas em outras regras de CSS (o aviso verde do toast, o selo "pendente"
  dos pedidos, o `:hover` do × de excluir) nem o texto dos gráficos em SVG.
- **Métricas**: o gráfico de acessos anda pelo teclado e é anunciado ao leitor
  de tela, e tem a mesma informação em tabela ("Ver como tabela") — §8.
- **Zoom liberado**: a `<meta viewport>` não tem `maximum-scale` nem
  `user-scalable=no`. É por isso que os campos têm 16 px (§13) em vez de se
  proibir o zoom.
- `lang="pt-BR"`.

---

## 13. Celular: as decisões

**A seta dos seletores.** `appearance: none` tira também a seta, e um `<select>`
ficava igual a uma caixa de texto. Uma regra só (`select{…}`, perto do fim do CSS)
desenha a seta em todos, com `!important`, porque o `background:` abreviado das
outras regras apagaria a imagem.

O pedido do #220 é "só pelo celular e sem zoom". O que isso virou:

**Campos com 16 px abaixo de 900 px.** O Safari do iPhone dá zoom ao tocar num
campo com letra menor que 16 px, e a tela fica torta até a pessoa desfazer com
dois dedos. `@media (max-width: 899px) { input, select, textarea { font-size:
16px !important } }` — o `!important` vence estilos em linha antigos de alguns
selects. A regra é por **largura**, e a de toque (abaixo) por **dispositivo de
entrada**: o zoom é problema de tela pequena; o dedo é problema de qualquer tela
sensível ao toque.

**Alvos de toque de 44 px** (WCAG 2.5.5) sob `@media (pointer: coarse)`:
`.btn-sm`, `.act`, `.chip`, `.menu-item`, `.btn-resolve`, `.btn-danger`,
`.req-resolved-toggle` e os botões das confirmações (`.confirm-foot button`)
ganham `min-height: 44px`; todo campo também (`input`,
menos caixas de seleção e botões de opção, e `select`: a busca, o filtro de
categoria, o seletor de projeto das Métricas, o select da barra de seleção); e
`.icon-btn` fica 44 × 44. A nav tem 52 px e o `summary` dos blocos do
formulário, 52 px. A caixa de seleção do card e a de "Todos" (17 × 17) ganham
área de toque de 44 × 44 pelo rótulo em volta (`label.evt-check-alvo`;
`label.mass-selall`, com 44 px de altura), e os toggles têm 44 px de altura, com
o trilho de 26 px no meio (o rótulo ao lado também liga e desliga). No toque,
"Adicionar foto" entra na lista de 44 px e o × de excluir categoria vira 44 × 44
(o chip cresce junto). O roteiro mede botões, `a.act`, campos, seletores e
`summary` à vista em Eventos (com a nav e, com o modo de seleção ligado, as
caixas e o "Todos"), na folha do formulário (com os seis blocos abertos, e os
toggles), em Pedidos e em Ajustes, mais o seletor de projeto das Métricas, os
itens da folha do menu "⋯" (48 px) e os botões da confirmação de excluir (§15).

**Sem realce azul do toque.** `-webkit-tap-highlight-color: transparent` em
botões, links e `summary`: cada controle tem o próprio estado.

**Nada pode ser mais largo que a tela.** O defeito real, achado montando o
roteiro: um bloco de Ajustes 25 px largo demais fazia o celular **afastar a
página inteira** (zoom para fora) e a barra de baixo saía do lugar. A receita é
uma grade com coluna `1fr` e um campo de texto numa linha flex — o campo não
encolhe abaixo da largura natural. Daí `grid-template-columns: minmax(0, 1fr)` e
`min-width: 0` nos blocos (`.grade-blocos`, com o comentário no CSS). Tabela larga
rola **dentro** do bloco (`.bloco-tabela`), as linhas de filtro rolam de lado,
e as linhas do card cortam com reticências em vez de empurrar.

**A barra de seleção em massa.** Com "Selecionar vários" ligado, a barra tem
"Todos", a contagem e os dois pares (um select com o seu botão). Em 390 px os
dois pares não cabem numa linha: o "Aplicar acesso" saía pela direita (a barra
tinha 398 px). No celular, cada par ocupa uma linha inteira (`.mass-par`, com o
select que encolhe); no computador, continua tudo numa linha. O roteiro mede a
barra com o modo ligado nos dois celulares (§15.2).

**A barra de baixo e o conteúdo.** O conteúdo reserva `88px` embaixo para a nav
não cobrir o último bloco, e o toast sobe `80px` para ficar acima dela. Ambos
somam `env(safe-area-inset-bottom)` — mas a `<meta viewport>` do painel não tem
`viewport-fit=cover` (só a galeria própria tem), então o navegador já mantém o
conteúdo fora do entalhe e esses `env()` valem 0 hoje. Estão prontos para o dia
em que o painel declarar `viewport-fit=cover`.

**O menu como folha de baixo** (`< 700px`): o polegar alcança e o texto cabe
inteiro; a folha ocupa a largura da tela e os itens têm 48 px. O fundo escuro
(`#menu-fundo`, `z-index` 35) fica entre a nav (30) e o menu (40), e fecha ao
toque. Os 48 px têm de vir **depois** do bloco `pointer: coarse`, que dá 44 px a
`.menu-item` (mesma especificidade: vence o que vem por último no CSS) — por
isso há um `@media (pointer: coarse) and (max-width: 699px)` logo abaixo dele.
Sem esse bloco, os itens ficariam em 44 px num celular de verdade; o roteiro
confere ≥ 48 px (§15.2).

**O formulário.** No celular é uma folha colada embaixo (`92vh`), com o "Salvar"
fixo no rodapé — não rola junto com os campos.

---

## 14. Segurança e cota

### No cliente

- **Todo dado vira texto.** Em `innerHTML`, todo valor guardado passa por `esc()`
  (os cinco caracteres, inclusive `'`), e toda URL por `esc(safeUrl(...))`. As
  duas cópias do navegador são presas às do servidor por testes que as extraem do
  fonte e as executam lado a lado (`tests/security.test.js`, "pares
  cliente/servidor"). O motivo está em `tests/rendered-pages.test.js`, "painel:
  dado guardado não vira marcação": o restore de backup é o único caminho que
  grava eventos sem passar por `normalizeEventFields`, e um backup adulterado
  plantava marcação dentro do painel logado.
- **JSON dentro do `<script>`** passa por `jsonParaScript()`: `<` e `>` viram
  `\u003c` e `\u003e`, para um título com `</script>` não fechar o bloco.
- **Sem handler inline** (§11): é o que faz o painel funcionar sob a política
  estrita (nonce, nenhum `'unsafe-inline'` em `script-src`), que é a aplicada
  desde o #126. O `<script>` do painel leva o nonce da requisição; um handler
  novo não executaria (`RETOMADA.md` §5.1).
- **Confirmação digitada** para o que apaga ou muda o que é global (§9).
- **`sessionStorage`**, nunca `localStorage`, para o rascunho, a seção e o período
  das Métricas: morrem com a aba e com o "Sair".
- **Cabeçalhos** da página (`adminHtmlSecurityHeaders`): `no-store`, `noindex`,
  `Referrer-Policy: no-referrer`.
- **CSV**: a defesa contra injeção de fórmula tem de existir nas duas cópias
  (`csvCell()` no servidor, `toCSV()` no navegador); já faltou numa delas.

### Cota de escrita do KV

A cota é de **1000 escritas por dia para a conta inteira**. O redesenho não
acrescentou nenhuma; as que vieram depois dele — o marcador `admin_sessions_corte`
e o lembrete `backup:ultimo` — são uma por ação, e o `verifica:painel` as prende
por fluxo (§15).

| Ação | Escritas no KV |
| --- | --- |
| criar, editar, excluir, ocultar, destacar, aplicar em massa | 1, em `events` (a cópia de sobrevivência vai para a Cache API, não para o KV) |
| criar categoria / excluir categoria | 1, em `categories` (+1 em `events` se a exclusão limpou eventos) |
| salvar o selo de agenda | 1, em `agenda` (ou 1 exclusão, se vazio) |
| resolver pedido | 1, só na chave do pedido, `removal_request:<id>` (+ 1 e-mail) — desde a v2.0 (#198) |
| trocar a senha | 1, em `admin_password` + 1 no marcador `admin_sessions_corte` (+ exclusões das outras sessões) |
| sair dos outros aparelhos | 1, no marcador `admin_sessions_corte` (+ 1 `list` e 1 exclusão por sessão encerrada) |
| restaurar backup | `events` e `categories`, mais 1 por pedido de remoção novo (`removal_request:<id>`, até 500 por arquivo; na prévia, nenhum) |
| baixar backup | 1, em `backup:ultimo` (o `HEAD` não conta) |
| entrar | 1, em `admin_session:<token>` |
| sessão em uso | o `lastSeen` é reescrito **no máximo a cada 10 min** |

Leituras: algumas por ação (a sessão é lida em toda chamada). As páginas públicas
usam um cache de 30 s por isolate, e o KV leva até mais 30 s para chegar aos
outros locais da Cloudflare (`cacheTtl: 30`): uma mudança no painel pode levar
até 1 min para aparecer no site. O painel lê sempre o KV fresco (`getEvents(env,
true)`).

Desde o #198 há também a operação `list` do KV: abrir o painel (`loadRequests()`
roda na carga, para o selo de pedidos), recarregar a lista depois de resolver um
pedido, a planilha de pedidos, o backup, o restore de um backup com pedidos e o
cron diário listam o prefixo `removal_request:` (`src/pedidos.js`). O plano
gratuito permite 1000 `list` por dia na conta (`TODO.md`, "Cota e custo") —
folga de sobra para um dono só, porque o painel não relê sozinho. Nunca ponha um
`list` em caminho público.

---

## 15. Como verificar

`npm test` prova que as funções fazem o que as funções fazem — não que o painel
funciona (`docs/VERIFICACAO.md`; `TODO.md`, "Teste verde não é verificação"). O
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
remoção e trocar a senha, só pelo celular e sem zoom" — roda inteiro aqui; falta
o dono usar no celular dele e, gostando, fechar o #220 (`RETOMADA.md` §8).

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

---

## 16. Armadilhas

**O script da página é uma template string.** Tudo entre o `<script>` e o seu
fechamento vive dentro de um template literal do módulo — e isso tem regras que
nem o lint do fonte nem a suíte veem direto:

- **Nada de crase** em comentário, nem em string: uma crase solta encerra a
  string e quebra o módulo. Use aspas simples ou duplas.
- **`${`** é interpolação em qualquer lugar, comentário inclusive.
- **Barra invertida dobrada.** Regex e escapes escritos com uma barra só são
  engolidos pelo template: `\d` vira `d` em silêncio (o regex continua válido e
  errado) e `'\n'` vira uma quebra de linha **de verdade dentro** de um literal de
  string do script (erro de sintaxe). Escreva `\\d`, `'\\n'`, `\\x00`, como o
  arquivo todo faz (`/^\\d{4}-\\d{2}-\\d{2}$/`, `.split('\\n')`).
- **`</script`** em qualquer lugar do script — comentário, string — fecha o
  bloco. Por isso os comentários dizem "fecha-script".
- **O card é a exceção**: `cardProjetoPainel` é código de módulo, não parte do
  template, e usa barras normais (`/^\d{4}-\d{2}-\d{2}$/`). Quem o lê no
  navegador recebe o texto já resolvido. São duas zonas de escape no mesmo
  arquivo.
- **O lint olha o que SAI**, não o fonte: `tests/scripts-embutidos.test.js`
  renderiza o painel e passa o `<script>` pelo ESLint e pelo tsc. Pega erro de
  sintaxe, variável indefinida e `const` usado antes de declarar; **não** pega
  `\d` que virou `d`.

**Comentário HTML que cita tag confunde os varredores.** Os testes contam
marcação com expressões regulares sobre o HTML inteiro, comentários incluídos
(`<nav class="nav"` deve aparecer **uma** vez; `<details class="bloco-form" id=…`,
seis; todo `<label` precisa de `for=`; o teste de fechamento precoce conta
`<script` e `</script`). Um comentário que reproduz a marcação de uma dessas tags
(a nav com a sua classe, por exemplo) vira uma ocorrência a mais, e um teste
reprova por um motivo que não é de ninguém. **No HTML, escreva em palavras** ("a
nav", "o rótulo"), como os comentários do arquivo fazem. Dentro do `<style>` o
varredor de tags órfãs pula o bloco, e os comentários de CSS do arquivo citam tags
à vontade — mas os contadores de `tests/painel.test.js` leem o HTML inteiro: não
escreva ali o texto exato que eles procuram.

**`hidden` perdia para `display`.** O atributo `hidden` é só uma regra do
navegador (`display: none`), e **qualquer** `display:` escrito no CSS do projeto
a vence. Foi assim que o selo de Pedidos (`.tab-badge`, `inline-flex`) aparecia
vazio — um círculo vermelho — com zero pendentes, e o resumo das Métricas
(`grid`) deixava uma folga vazia. Desde a v2.0 a base do CSS tem
`[hidden] { display: none !important }`, e `hidden` esconde sempre; as regras
`[hidden]` por classe saíram. O roteiro confere, na carga, que todo elemento
com `hidden` está mesmo com `display: none`. Para mostrar algo, tire o
`hidden` — não troque o `style.display`.

**`const` do topo e a inicialização.** O script chama coisas na carga
(`renderEventList()`, `restoreDraft()`…) antes de definir o resto. Uma função
declarada é içada; um `const` não — chamado antes da linha dele, dá erro de TDZ,
e os `try/catch` ao redor da inicialização o **engolem** (só um `console.error`).
O comentário em `DRAFT_KEY` descreve o caso: `restoreDraft()` roda na carga,
antes de uma declaração mais embaixo; o erro de TDZ seria engolido e o rascunho
nunca voltaria. Por isso `DRAFT_KEY` e `menuAberto` estão no topo. Tudo que a
inicialização usa vai acima das chamadas dela.

**A lista é refeita por `innerHTML`.** Listener ligado a um card some. Delegue no
contêiner (§11). `load` e `error` não borbulham: por isso os listeners de captura
no `document`.

**Os pares são extraídos por expressão regular do fonte.** `esc`, `safeUrl`,
`hojeEmSaoPaulo` e `convertDriveUrl` são achadas por padrões como
`function esc\(s\) \{[\s\S]*?\n {4}\}`: cada uma precisa **manter o recuo de 4
espaços e fechar numa linha só com `    }`**; `byDate` é uma linha terminada em
`;`. O `tests/metricas-painel.test.js` usa a mesma técnica para as 13 funções
das contas dos gráficos de Métricas (`escalaMetricas`, `recorteMetricas`,
`svgLinhas`…): cada uma começa em `    function nome(`, com 4 espaços, e fecha em
`    }` — ou na própria linha, as de uma linha só. Se o teste não achar, ele diz
que precisa ser reapontado — não conserte afrouxando o padrão.

**Dois conjuntos de ajudantes do card.** `ajudaServidor` (em `dashboardHTML`) e
`ajudaCard` (no script) precisam ter as mesmas chaves, e **nenhum teste unitário
as compara**: a de `tests/painel.test.js` é do próprio teste. Uma chave nova só no
servidor dá `TypeError` no primeiro redesenho do navegador — o `try/catch` da
carga o engole e a lista "funciona" (a do servidor continua lá) até a primeira
ação. Quem pega é o roteiro de navegador.

**O card e o bundle**: §5.

**Verificando no celular emulado, o vazamento some.** No Chromium com `isMobile`,
um conteúdo mais largo que a tela faz o navegador alargar a janela de layout:
`window.innerWidth` **cresce junto**, e `scrollWidth - innerWidth` dá zero com a
página quebrada. Num teste com um bloco de 415 px em tela de 390: `innerWidth` e
`scrollWidth` foram os dois a 431. O roteiro compara `scrollWidth` com a largura do
**aparelho** (390) e olha a escala do `visualViewport`. Foi assim que o bloco de
Ajustes 25 px largo demais passou da primeira vez.

**`waitForSelector('#overlay:not(.open)')` nunca resolve.** Espera o elemento
ficar *visível*, e a folha fechada é `display: none`. Use
`waitForSelector('#overlay.open', { state: 'hidden' })`.

**Foco automático com atraso não pode roubar o foco.** `openForm` põe o foco no
slug com um `setTimeout` de 100 ms (só no evento novo), depois que a folha abre.
Até a v2.0 o timer focava sempre — e quem já tinha tocado noutro campo nesse
intervalo perdia o foco no meio da digitação: o texto caía no slug. O
`verifica:painel` falhava assim de vez em quando (a URL da pasta do Drive dentro
do slug, e "URL inválida" ao salvar). Agora o timer só foca se o foco ainda não
estiver dentro da folha (`#overlay`), e o roteiro prende isso ("a folha nova
não tira o foco de quem já está num campo"). Vale para qualquer foco
automático: confira onde o foco está antes de mudá-lo.

**O toast dura 3 s.** Uma checagem que espera outro toast logo depois de uma ação
lê o antigo. O roteiro chama `someAviso()`, que tira o aviso da vez na hora, em
vez de esperar os 3 s.

**Teste que conta tentativas contra um limite de janela fixa precisa parar o
relógio.** Os limites de login usam janelas alinhadas ao relógio
(`Math.floor(Date.now() / (windowSecs * 1000))`, em `src/counters.js`: 10 min na
rajada, 15 min no alerta de senhas erradas). Um teste que cai na virada (xx:00,
xx:10…) vê a contagem zerar no meio e falha sem defeito no código — foi o que a
CI viu em 11/10/2026, às 12:30:00. `tests/security.test.js` ("rate limit do
login não se auto-sabota") e `tests/login-turnstile.test.js` param o `Date` no
meio de uma janela (`vi.useFakeTimers({ toFake: ['Date'] })`).

**O login mora em `/dashboard`.** Esperar "a URL ser `/dashboard`" já vale antes
do `POST`; `entraNoPainel()` espera a **navegação do envio**.

**Um Worker local por vez.** `sobeWorker()` troca o `fetch` global e `fecha()` o
restaura. Dois abertos ao mesmo tempo restauram o `fetch` na ordem errada.

**O Chromium do roteiro está em en-US.** Nas capturas, `<input type="date">` mostra
`mm/dd/yyyy`; num celular em pt-BR mostra dd/mm/aaaa. `fill()` aceita ISO.

---

## 17. Pendências e limitações conhecidas

Estado em 12/10/2026, contra o código (as primeiras foram achadas em 10/10). Cada
uma foi reproduzida no Chromium ou conferida no fonte. Quando alguma for
corrigida, apague a linha — e as referências a ela nas outras seções (`grep
§17`), se houver. O que já foi corrigido na v2.0 está em §18.

**Comportamentos a conhecer**

- **Mudanças no painel levam até 1 min para aparecer no site**: 30 s do cache do
  isolate, mais até 30 s para o KV chegar aos outros locais da Cloudflare
  (`cacheTtl: 30` nas leituras públicas). O toast de salvar diz o prazo (§6.2).

**Verificação**

- O roteiro mede alvos de toque em todas as seções que visita, e liga o modo
  "Selecionar vários" para medir as caixas e a barra; o Tab percorre a lista, a
  folha, as Métricas, Pedidos e Ajustes (no computador).

---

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

## Documentos relacionados

- [`docs/REFERENCIA.md`](./REFERENCIA.md) — o resumo do painel, rotas, autenticação, galeria própria.
- [`RETOMADA.md`](../RETOMADA.md) §5.14 — o card e o bundle; §5.1 — a CSP e o handler inline.
- [`docs/VERIFICACAO.md`](./VERIFICACAO.md) — o harness local (§2), o navegador de verdade (§3) e `verifica:painel`.
- [`TODO.md`](../TODO.md) — "Cota e custo" (a cota), "Uma regra escrita duas vezes", "O que roda em produção é o bundle".
- [`src/ui/dashboard.js`](../src/ui/dashboard.js), [`tests/painel.test.js`](../tests/painel.test.js), [`scripts/verifica-painel.mjs`](../scripts/verifica-painel.mjs), [`scripts/worker-local.mjs`](../scripts/worker-local.mjs), [`scripts/node-com-workers.mjs`](../scripts/node-com-workers.mjs).
