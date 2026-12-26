# fotos.lucafchala.com

Site de entrega de fotos do fotógrafo **Luca F. Chala** — galeria pública,
álbum colaborativo com domínio próprio e busca pelo rosto, painel
administrativo, Termos com autorização de uso de imagem (LGPD), pedidos de
remoção, métricas, backup e PWA — rodando em **um único Cloudflare Worker**,
com JavaScript puro e HTML renderizado no servidor, sem framework e sem bundler
(o único passo de build é a minificação da galeria e do painel, `build:min`).

- Produção: <https://fotos.lucafchala.com> e o álbum da Turma 2026 em
  <https://entrenos2026.com> (lançado).
- Versão atual: **6.27.x** — o que mudou está no [CHANGELOG](./CHANGELOG.md).
  O número só sobe quando quem usa nota a mudança; a regra está no comentário
  de `VERSAO`, em `src/config.js`.
- Referência completa: [docs/REFERENCIA.md](./docs/REFERENCIA.md).

## O que o site faz

> **Mantenha este arquivo em dia.** Mudou algo que quem usa nota? Este README
> muda no mesmo PR: a lista abaixo e a linha "Versão atual".
> `tests/versao.test.js` reprova se a versão ficar para trás.

### Para quem visita

- **Página inicial.** Os eventos em cartões, com busca e filtro de categoria.
  Ao chegar ao fim da lista, os próximos 12 entram sozinhos (4.5.0); o botão
  "Carregar mais" continua para quem navega pelo teclado.
- **Página do projeto.** Capa em carrossel, descrição, data, créditos e o botão
  "Ver e baixar as fotos", que abre uma janela com o passo a passo e o botão
  da galeria, igual em projetos públicos e de família (nos de família o aceite
  fica dentro dela). Desde a 6.1.0 a página de um projeto público com fotos não
  oferece mais o Drive, e desde a 6.1.6 o cartão abre a página do projeto.
- **Galeria própria.** As fotos da pasta do Drive dentro do site, em grade
  justificada na proporção real, sem recorte. O visualizador abre na resolução
  física da tela, tem zoom até o original, teclado e link direto para uma foto
  (`#foto=<id>`).
- **Capítulos por subpasta.** Com a opção ligada, `/galeria/<projeto>` vira um
  índice de cartões, um por subpasta de primeiro nível, e cada capítulo abre em
  `/galeria/<projeto>/<capítulo>`. Contadores, download, pedido de remoção e
  aviso ao autor são por capítulo; capítulo vazio some do índice.
- **Créditos por autor.** "Fotos: Ana e Bruno", filtro por fotógrafo,
  "Foto: Nome" no visualizador e JSON-LD por autor. O campo `pasta = Nome`
  define o autor de cada subpasta, e `* = Nome` cobre o resto. O e-mail do autor
  nunca sai do servidor.
- **Todas as mídias da pasta.** Vídeos (com a duração), Live Photos (o vídeo
  curto de mesmo nome vira parte da foto) e fotos HEIC/HEIF do iPhone entram na
  galeria. O vídeo abre como fachada com "Tocar": nada do Google carrega antes
  do toque.
- **Download em resolução completa.** "Tamanho máximo" entrega o original do
  Drive, byte a byte; "Para redes" entrega o arquivo correspondente da pasta
  "Para o Instagram". O site não redimensiona nem recodifica. O download tem
  fila: quando o Google recusa, espera **uma vez** (com contagem e "Cancelar"),
  tenta uma vez mais e, se falhar, mostra "Tentar de novo" (6.8.0).
- **Baixar tudo.** O botão "Baixar tudo" baixa as fotos do evento pelo próprio
  site; com um filtro ligado (um ano, um fotógrafo), só o que está na tela.
  Acima de 10 fotos a folha **pergunta antes** (com o tamanho estimado) e baixa
  do melhor jeito do aparelho (6.8.0, #248): no computador, num **ZIP** só (no
  disco, ou em partes de 300 MB); no iPhone, no iPad e no Android com a folha de
  compartilhar, em lotes de 10; sem isso, uma a uma pela fila. Desde a 3.7.2 a galeria do visitante não
  leva à pasta do Drive: com atalhos e subpastas o Drive não junta tudo, e quem
  não é dono da pasta de destino não entra.
- **Filtro por ano.** Evento com seções que são anos (2026, 2025…) ganha as
  etiquetas "Todos os anos", "2026"… que filtram a página.
- **Salvar por aparelho.** Android e computador baixam o arquivo direto. No
  iPhone e no iPad, "Salvar no Fotos" abre a folha do sistema com o arquivo
  exato, e "Baixar arquivo" salva no app Arquivos.
- **Favoritas.** O coração é a única marca (desde a 4.4.0 a antiga "Seleção",
  o ✓, faz parte das favoritas). No visualizador, o toque duplo (ou o clique
  duplo) favorita a foto e um coração salta no ponto (6.1.0); o zoom fica na
  pinça, na lupa e no clique simples. Com o filtro "Favoritas" ligado, o topo
  oferece "Baixar" e "Compartilhar"; este manda um link `#sel=…` com até 300
  fotos. As favoritas ficam só no aparelho, e o link compartilhado não é
  gravado no servidor; álbuns de família e privados continuam pedindo o passe.
  Num álbum com vários eventos, cada um conta e mostra só as suas favoritas, e
  abrir um não apaga as dos outros.
- **Compartilhar uma foto.** No visualizador, "Compartilhar" manda o link da
  foto (`?foto=`), com a prévia no WhatsApp. Não manda o arquivo nem gasta o
  limite de downloads.
- **Vídeo tocado no site (4.4.0).** O vídeo toca no próprio visualizador,
  como nos reels: começa mudo, o toque pausa e há barra de progresso. Vem pela
  rota `/galeria/<slug>/video/<id>`, com `Range` e limite próprio por IP. Se
  ela falhar, a página usa o player do Drive.
- **Leve no celular e nítida na tela (4.4.0).** A grade é virtual: só os
  blocos perto da tela têm miniaturas, e com 3.000 fotos ela abre e rola sem
  travar. As miniaturas vêm na densidade cheia da tela. O "modo leve" (teto de
  2×) só liga se o aparelho travar. Na rolagem rápida, as fotos da tela vêm
  antes das que o dedo já passou. Com a rede muito ruim (2G, ou miniaturas
  levando mais de 6 s), a tela vem primeiro numa versão baixa, que sobe para
  a cheia quando a tela está pronta e o dedo para.
- **Fotos novas desde a última visita.** Marca "nova", chip "Só as novas" e
  "N novas" no cartão do capítulo. A última visita fica só no `localStorage` do
  visitante; nada vai ao servidor e não há cookie novo.
- **Pedir remoção.** Link discreto sob a legenda da foto, com miniatura,
  e-mail, motivo (sou eu / menor de idade / outro) e mensagem opcional. O pedido
  vai ao painel e por e-mail ao dono; a foto continua na galeria até ele
  decidir. O formulário funciona com teclado e leitor de tela, e o botão de
  enviar diz por que espera a verificação de segurança (6.0.x).
- **Capítulo sem fotos não é erro.** Evento que ainda não recebeu fotos diz
  "Ainda não há fotos aqui", sem a caixa vermelha.
- **Prévia de link no WhatsApp.** Cartão Open Graph por capítulo e no índice,
  com capa e contagem. Em álbum de família ou privado o cartão sai genérico.
- **PWA.** Manifest, ícones PNG e instalação como app a partir do `/dashboard`;
  as páginas públicas não pedem instalação.
- **Acesso controlado por projeto (6.8.0, #136).** O dono liga senha, código
  por e-mail (com lista de e-mails e domínios) e/ou pedido com aprovação; entra
  quem passar por qualquer um. A tela de entrada é feita para o celular. Uma
  porta só vale para a página, a galeria, as fotos, os downloads e as buscas.
  Com "Disponível até" (#441), a galeria encerra sozinha na data (aviso nos 14
  dias antes), sem apagar nada.
- **Lançamento marcado.** Antes da hora, qualquer projeto mostra uma tela com
  contagem regressiva, a data por extenso e "Adicionar à agenda" (.ics) (6.8.0).
- **Faixa de fotos escolhidas.** O dono marca até 24 fotos e a página do
  projeto mostra a faixa, que abre a galeria na foto (6.8.0, #249).
- **Acesso por tipo de álbum.** A galeria de álbuns públicos abre sem login e
  sem o portão do Drive. Família e privados usam o passe de 12 h emitido pelo
  portão do Drive, que combina Turnstile e aceite dos Termos, validados no
  servidor; se o portão travar, há um código por e-mail como último recurso.
  Álbuns "Em breve" continuam fechados, com o mesmo 404 de rota inexistente.
- **Busca e compartilhamento.** Galerias de álbuns públicos saem com
  `index, follow`, entram no sitemap e têm JSON-LD; os downloads ficam fora dos
  buscadores. O botão Compartilhar usa o menu do aparelho no celular e copia o
  link no computador.
- **Suporte e orçamento.** `/suporte` reúne WhatsApp, e-mail e formulário. O
  botão "Pedir orçamento" da página `/sobre` leva ao formulário com um modelo de
  mensagem já preenchido.

### O álbum com página especial (`entrenos2026.com`)

Um projeto com **Texto de abertura** vira um álbum com página própria e
domínio próprio. O guia completo está em [docs/ALBUM.md](./docs/ALBUM.md).

- **Abertura e linha do tempo.** Quatro estilos de abertura, os eventos em
  ordem de ano, quem fotografou, recado final e Pix para apoiar o projeto.
  Cada evento mora em `entrenos2026.com/<evento>`. A faixa de eventos mostra
  "N de 25", e as setas de anterior/próximo seguem a mesma ordem (6.0.8).
- **Busca pelo rosto.** A pessoa tira uma selfie (a câmera pega três quadros em
  sequência: de frente, virar, sorrir) e vê as fotos em que aparece, em todos
  os eventos ("minhas fotos"). A busca é em etapas: a 1ª selfie procura sozinha
  e as outras só entram se achar menos de 50 fotos. No pico, a tela espera com
  contagem e "Cancelar" (6.8.0). Usa a Amazon Rekognition
  (São Paulo); o índice é montado por um indexador no GitHub Actions. Há
  "Não quero aparecer na busca", e o índice de rostos nunca é apagado sozinho (o índice inteiro; os rostos de foto
  oculta, ou fora do álbum há 30 dias, saem)
  (6.0.0). Vale também na galeria de página única, junto com a busca nas fotos
  (6.5.0). Guia, custos e LGPD: [docs/ROSTO.md](./docs/ROSTO.md).
- **Procurar nas fotos.** Busca por texto (o número da camisa, uma faixa) e
  por coisas que aparecem nas fotos. Cada projeto escolhe quais leituras rodam
  (6.8.0).
- **Mandar suas fotos.** O botão leva cada pessoa à pasta de envio certa do
  Drive, por evento. Sem pasta de envio, abre a pasta do álbum. O envio pelo
  próprio site (`/enviar`, sem abrir o Drive, com crédito de quem enviou) está
  pronto no código, mas fica desligado até o dono configurar o OAuth do Google
  (#320, [docs/ENVIO.md](./docs/ENVIO.md)).
- **Links diretos.** O endereço do álbum com um `#` no fim já abre a função:
  `entrenos2026.com/#enviar` (e `#enviar/<evento>`, direto no evento),
  `#rosto`, `#busca=<palavra>`, `#avisar`, `#apoiar` (6.2.0). Lista completa:
  [docs/ALBUM.md](./docs/ALBUM.md), "Links diretos para cada função".
- **Evento só para a turma.** Um evento do álbum (a festa de formatura) que
  aparece na linha do tempo com um cadeado e só abre para quem pediu acesso
  com o nome e a confirmação do rosto pela câmera e foi aprovado pelo dono
  ou pela editora, em
  `entrenos2026.com/acesso`. A lista dos formandos só marca "na lista" ou
  "fora da lista"; busca pelo rosto própria; "fechar todos" de emergência
  (6.3.0). Guia: [docs/ALBUM.md](./docs/ALBUM.md), "Evento só para a turma".
- **Créditos por pasta.** Cada subpasta tem o seu fotógrafo; o filtro de
  fotógrafos segue a ordem das linhas dos créditos (5.2.1).
- **Lançamento.** O Entre Nós já foi lançado. Antes disso, nada do álbum era
  público (agora ou com dia e hora marcados). Existe uma prévia com senha para quem testa, e a editora do
  álbum tem acesso próprio ao painel.
- **Extras.** "A turma em números" (`/numeros`), ajuda (`/ajuda`), aviso no
  celular quando chegam fotos novas (Web Push) e o cartão "minhas fotos" para
  os stories (só no álbum; a galeria comum não o oferece, 6.8.0).
- **Prestação de contas (6.11.0).** `/contas` mostra o total das doações, cada
  gasto, o saldo, até quando ele paga o site (6.12.0) e a meta de
  mantê-lo no ar até dezembro de 2028 (6.13.0), sem nomes; o dono lança
  e publica em painel → Contas.
- **Originais no R2, só sob demanda.** O primeiro download de uma foto a grava
  no Cloudflare R2 e ela fica lá **30 dias**; o cron não pré-copia nem aquece
  (6.8.0). Quando muita gente baixa a mesma foto, a conta do Drive não trava.

### Para o dono

- **Painel `/dashboard`.** Login com senha (PBKDF2) e sessão de 24 h em cookie
  HTTP-only. Uma navegação só: barra lateral no computador e barra de baixo no
  celular, com as abas **Projetos**, **Pedidos**, **Métricas**, **Contas**, **Entre Nós** e
  **Ajustes** (redesenho de 6.8.0, pensado para o celular; o menu "⋯" do
  projeto tem 5 itens e a edição é em abas, uma delas "Recursos com custo").
- **Projetos.** Criar, editar, duplicar, excluir, ordenar, destacar, ocultar,
  marcar "Em breve", definir status e prazo, guardar notas privadas, até 6 fotos
  de capa, descrição por foto, link do Drive e link extra. A seleção em massa
  aplica categoria ou tipo de acesso a vários projetos.
- **Relatório para o cliente (6.8.0, #439, #265).** `/dashboard/relatorio/<slug>`
  é uma página A4 para imprimir ou salvar em PDF, com as 10 fotos mais baixadas
  (o site conta os downloads de cada foto).
- **Ordem entre câmeras (6.8.0, #440).** "Ajuste de horário por pasta"
  (`pasta = ±HH:MM`) acerta o relógio de uma câmera só na ordenação.
- **Pedidos.** Pedidos de remoção agrupados por evento, com miniatura,
  identificação, e-mail, motivo, mensagem e o estado dos e-mails. "Remover da
  galeria" esconde a foto e avisa quem pediu e o autor; "Manter na galeria"
  avisa os dois. "Responsável por um menor" tem prioridade. O pedido feito na
  página do evento com o link da foto vale o mesmo que o da galeria. Remover vale
  para as cópias da mesma foto em outros projetos, e a que ainda aparecer fica
  marcada como "Ainda no ar". O cartão diz até quando responder, e o pedido
  parado gera um lembrete por e-mail. Depois de remover, o painel leva ao
  arquivo de cada pasta do Drive, para apagar lá. As fotos ocultas num projeto
  que aparecem em outro ficam no fim da aba.
- **Métricas.** Visitas, aberturas do Drive, aberturas da galeria, fotos
  baixadas, taxa de abertura, comparação com o período anterior, gráfico de
  acessos por dia, tabela, CSV, média por dia da semana, modos do portão e a
  curva de cada projeto. A aba **Galeria** mostra aberturas por dia, fotos
  baixadas por versão (redes e tamanho máximo), baixadas por abertura, ranking
  por capítulo e CSV.
- **QR code por projeto e capítulo.** No menu "⋯" do projeto, com o link do
  índice ou de cada capítulo, **Baixar PNG** e **Baixar SVG** em alta resolução,
  com o título embaixo.
- **Pastas e links do projeto.** No menu "⋯", uma janela com o link da pasta
  do Drive, de cada capítulo e das pastas de quem sobe dentro dele (chala,
  mag), lidas na hora, mais as pastas "para redes" e de vídeos. No evento só
  para a turma, também a página da festa e as duas páginas de aprovar (6.4.0).
- **Atalhos.** Na aba Entre Nós e em Ajustes, as funções do site e do álbum, cada
  uma com o link (o mesmo que se manda à turma), as páginas de aprovar da
  festa, e as janelas de pastas e QR de cada projeto (6.4.0).
- **Atualização automática com período.** 10 min, 1 h, 6 h ou 24 h. Desligada, a
  galeria mostra a última lista durável até o dono tocar em "Atualizar agora" —
  é a moderação de uma pasta colaborativa.
- **Aviso de fotos apagadas.** Cada releitura compara a lista com o snapshot
  durável, identifica o que sumiu do Drive e manda um e-mail-resumo ao dono,
  com cópia ao autor quando há e-mail nos créditos. O painel lista "Fotos
  apagadas recentemente" por 30 dias.
- **Aviso por e-mail ao autor.** Quando chega um pedido de remoção de foto dele,
  quando o dono decide e quando oculta ou devolve a foto. O aviso nunca leva o
  e-mail nem a mensagem de quem pediu; é um por foto e tipo a cada 24 h, com
  teto de 20 por dia.
- **Backup e restauração.** Uma cópia por dia dos projetos, das categorias e da
  prestação de contas, guardada por 30 dias e restaurável em Ajustes. Backup JSON v3 com eventos, categorias, pedidos,
  registro de consentimento e a prestação de contas (6.11.0). A restauração só acrescenta, valida cada linha e é
  pulada na prévia. Há lembrete de backup e exportação CSV de consentimentos,
  pedidos e métricas.
- **Prévia de PR.** Cada PR ganha um site com o mesmo código e configuração de
  produção, mas com KV, D1 e Durable Objects próprios. A prévia tem faixa
  "PRÉVIA", `noindex`, Turnstile de teste e o menu **Testes**, que simula falhas
  de Turnstile, e-mail, portão lotado, banco fora, Drive e rede lenta.
- **Ajustes do site.** Selo de agenda (frase curta no topo da galeria e da
  `/sobre`) e categorias que alimentam os filtros e o formulário.
- **Página do projeto.** "Mais vídeos" aceita vídeo e playlist do YouTube; o
  campo "Ordem das pastas" ordena os capítulos e as seções; "Tags no topo da
  página" escolhe o que aparece acima do título.
- **Busca pelo rosto no painel.** Liga e desliga por projeto, mostra quanto
  falta da leitura dos rostos, o estado e os erros do indexador e a lista de
  quem saiu da busca.
- **Conta e segurança.** Login com Turnstile invisível, que se renova sozinho
  com a página aberta (5.2.8). Trocar a senha pede a senha atual e revoga as
  outras sessões. Sair dos outros aparelhos, confirmações digitadas para ações
  sensíveis, limite de tentativas de login por IP e teto de tamanho em todo
  pedido.

### Privacidade e LGPD

- **Termos com autorização de uso de imagem.** O aceite é registrado no D1, na
  tabela `image_use_consent`, com retenção de cerca de 5 anos. O registro entra
  no backup v3.
- **Documentos legais em `/legal`.** Termos e privacidade têm páginas próprias;
  o pacote de conformidade fica em `/legal` (ROPA, RIPD, LIA, retenção,
  transferência internacional, direitos do titular, resposta a incidentes,
  política de segurança da informação e declaração de acessibilidade).
- **Remoção por aprovação.** O pedido não apaga nada sozinho: a foto continua no
  ar até o dono decidir. Ocultar tira a foto do site, inclusive das capas, sem
  mexer no Drive.
- **Sem rastreamento de terceiros por padrão.** Fontes servidas pela própria
  origem, sem Google Fonts, e nenhum CDN de terceiro. O Web Analytics da
  Cloudflare é opcional, controlado por token. O player do Drive só carrega
  depois do toque. O `robots.txt` e o `llms.txt` liberam busca, resposta de IA e
  treino de IA nas páginas públicas (decisão do dono, v3.11.0); álbum de
  família e privado continua `noindex` e fora dos sitemaps.
- **Indexação.** Sitemaps de páginas, galerias e fotos (as fotos com o endereço
  do próprio site, o que permite tirar uma da busca com urgência), e aviso direto ao
  IndexNow (Bing, Yandex e outros) quando uma página pública entra ou sai
  (`src/indexnow.js`, a cada 15 min, só em produção). O Google não usa
  IndexNow: para ele vale o sitemap.
- **Consentimento em álbum restrito.** Família e privado se apoiam no
  consentimento, não em senha. No caminho sem Turnstile, o visitante informa o
  nome e cada IP abre no máximo 3 álbuns restritos diferentes por dia.
- **Dados sob controle.** A última visita e as favoritas ficam no navegador; o
  servidor guarda o que precisa para entregar, medir e registrar consentimento.
  A política de retenção e o ROPA descrevem cada dado e seu prazo.

### Aguenta pico

- **Cache em degraus.** A lista do Drive é servida da memória do isolate,
  depois da Cache API e depois do snapshot no D1. Lista vencida sai na hora,
  sem esperar o Google.
- **Uma leitura por vez.** Um lease curto no Durable Object garante que só uma
  requisição relê o Drive; as outras recebem "Carregando as fotos…" e atualizam
  sozinhas. O teste de 200 requisições simultâneas prende no máximo uma
  listagem.
- **Limites por IP em degraus.** Ver, abrir capítulo, ver foto e baixar não
  barram 300 pessoas atrás do mesmo IP — a rede da escola ou o Wi-Fi do evento
  conta como um IP só. Os limites antiabuso ficam em pedidos de remoção,
  formulários e login. O download tem um balde de fichas (6 mil de rajada, 20
  mil por hora) e, esgotado, responde 429 com `Retry-After`.
- **Fila no navegador.** Quando o Google recusa um arquivo muito baixado, o
  Worker tenta de novo e responde 503 com espera de 20 a 60 s; a página espera
  uma vez, com a contagem "Tentando de novo em…" e "Cancelar", tenta mais uma e,
  se falhar, mostra "Tentar de novo" (6.8.0). Fechar a janela de download encerra
  a espera (#271).
- **Fotos pelo próprio site.** As miniaturas e as fotos do visualizador saem
  de `/f/<id>/<largura>`, com cópia no Cloudflare R2 e no cache da
  Cloudflare. Só fotos de álbum do site, assinadas, e nunca uma foto oculta
  ou apagada do Drive. As capas da página do projeto (6.13.0) e da home
  (6.14.1), e a imagem do cartão de link das duas, usam a mesma rota; se ela
  falhar, as capas vêm do Google.
- **Workers Paid.** O site roda no plano pago da Cloudflare desde 07/11/2026 (3.7.0), o
  que libera pastas grandes inteiras e mais CPU por pedido. O ensaio de carga
  ([docs/ENSAIO-DE-CARGA.md](./docs/ENSAIO-DE-CARGA.md)) mede o pico antes de
  um lançamento.
- **Custo de CPU medido.** A requisição de um capítulo com 6.000 itens leva
  cerca de 6,4 ms, abaixo da meta de 10 ms que o projeto se impôs.

## Como funciona

```
Visitante
   │  HTTPS
   ▼
Cloudflare Worker  (src/index.js)
   ├─ Workers KV (FOTOS) ── eventos, sessões, categorias
   ├─ D1 (CONSENT_DB) ───── consentimento, snapshot da galeria, fotos apagadas
   ├─ Durable Objects ───── contadores, métricas, rate limit
   ├─ Cache API ─────────── lista do Drive em cache
   ├─ R2 ───────────────── cópia de miniaturas e originais do álbum
   ├─ Drive API / lh3 ───── listagem, originais e miniaturas
   ├─ Rekognition ───────── selfie (Worker) e índice (indexador)
   └─ Resend ────────────── e-mails transacionais
```

- O visitante pede uma página ao Worker; o Worker decide a rota e monta o HTML
  no servidor.
- O KV guarda o estado principal: eventos, sessões e categorias.
- O D1 guarda o consentimento, o snapshot da lista e o registro de fotos
  apagadas.
- Os Durable Objects guardam contadores, métricas e rate limit, sem uma escrita
  de KV por visita.
- A Drive API lista a pasta e entrega o original; as miniaturas e as fotos do
  visualizador saem de `/f/`, pelo Worker, com cópia no R2; o
  `lh3.googleusercontent.com` é a origem e a reserva.
- O Resend envia pedidos de remoção, códigos de acesso, suporte e alertas.
- A Cache API e o snapshot no D1 seguram a lista quando o Drive demora.
- O R2 guarda só o que está em uso: a miniatura e o original vão para lá na
  primeira vez que alguém os pede. A miniatura some em 7 dias; o original, em
  30 dias (sem renovar). Não há pré-cópia nem aquecimento (6.8.0). A faxina de
  verdade é o lifecycle do bucket, que o dono liga uma vez
  ([docs/REFERENCIA.md](./docs/REFERENCIA.md#pré-cópia-para-o-r2-490)).
- O indexador da busca (`scripts/rosto-indexa.mjs`, no GitHub Actions) passa
  pelas fotos novas, manda à Rekognition e grava o resultado no site. Ele
  nunca apaga o índice de rostos sozinho.

## Começar

Requer **Node.js 22 ou mais novo**. O Wrangler 4 se recusa a rodar em versões
anteriores.

```bash
npm install          # dependências de desenvolvimento
npx wrangler login   # uma vez por máquina
npm run dev          # servidor em http://localhost:8787
```

O `npm run dev` usa KV, D1 e R2 **locais** (`.wrangler/state`), vazios no
começo. `--remote` usa os recursos de produção: não use para testar. Mesmo em dev, o painel pede senha: no primeiro
acesso, se `admin_password` não existir, a tela de login vira a tela de criação
de senha.

Antes de abrir PR:

```bash
npm test             # Vitest: suíte unit + suíte workers
npm run lint         # ESLint em src/, tests/ e scripts/
npm run typecheck    # tsc
```

Os roteiros de navegador usam `playwright-core` e precisam de um Chromium. O
caminho padrão é `/opt/pw-browsers`; se o seu Chromium estiver em outro lugar,
aponte `PLAYWRIGHT_BROWSERS_PATH` para ele. Rode um roteiro de cada vez.

```bash
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm run verifica:galeria
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm run verifica:celular
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm run verifica:evento
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm run verifica:painel
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm run verifica:previa
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm run verifica:envio
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm run verifica:navegador
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm run verifica:novidades
```

O roteiro `verifica:celular` aceita outro projeto com
`--slug=<slug>` (ou `VERIFICA_SLUG`); o padrão é `entrenos2026`.

`verifica:galeria` cobre a galeria própria, a resolução por aparelho, o zoom,
os downloads exatos, as favoritas, o vídeo no site, a grade virtual, o modo
rede ruim e o "Pedir remoção". `SO_CENARIO=<trecho>` roda só os cenários com
o trecho no nome. `verifica:celular` abre a página
principal do álbum e a de um evento em 5 telas de celular e reprova vazamento
lateral, alvo de toque menor que 44 px, campo que faz o iPhone dar zoom e texto
menor que 11 px; também abre a página de um evento com o user agent do
Instagram (iPhone e Android) e do Safari e confere a faixa do navegador
embutido. `verifica:evento` é a véspera de evento:
portão do Drive, 429, código por e-mail e álbum restrito sem Turnstile.
`verifica:painel` dirige o painel logado no iPhone, no Android e no computador.
`verifica:previa` cobre a faixa e o menu "Testes" da prévia. `verifica:envio`
cobre a página "Mandar suas fotos" (envio pelo site, `docs/ENVIO.md`) contra o
Google simulado. `verifica:navegador`
roda contra o `wrangler dev`; os outros usam o `src/index.js` de verdade num
servidor local.

A galeria e o painel vão minificados (esbuild). Depois de mexer em
`src/ui/galeria.js`, `src/ui/galeria-extra.js` ou `src/ui/dashboard.js`, rode `npm run build:min`; o teste
`script-min` reprova se esquecer. Duas medições à mão (precisam de Chromium):
`node --import ./scripts/node-com-workers.mjs scripts/mede-velocidade.mjs` (o
painel) e `node scripts/mede-visualizador.mjs` (o visualizador).

Se você editar `docs/legal/`, `fonts/`, `vendor/` ou o SVG dos ícones, regere o
módulo correspondente antes de commitar:

```bash
npm run build:legal
npm run build:fonts
npm run build:vendor
npm run build:icons
npm run build:min
```

## Deploy

- **Merge na `main` é deploy.** O push publica sozinho; a verificação acontece
  antes, na prévia do PR.
- **Prévia por PR.** Cada PR ganha um site com dados próprios, faixa "PRÉVIA" e
  `noindex`.
- **Olha a produção.** Depois de cada deploy verde, um workflow abre o site no
  Chromium, no celular e no computador, e reprova por erro de script, CSP ou
  imagem quebrada (#135). Não reverte nada.
- **Migrações D1.** O `deploy.yml` aplica as migrações antes de o código novo
  servir; se o esquema estiver quebrado, o deploy para.
- **Publicação e reversão.** O workflow sobe uma versão sem tráfego, promove a
  mesma versão, roda o smoke em produção e reverte sozinho se o smoke reprovar.
- **Rollback.** Actions → Deploy → Run workflow com o `version_id` da versão boa
  anterior; depois, `git revert` para `main` e produção não divergirem.
- **Domínios.** `fotos.lucafchala.com` e `entrenos2026.com` são Custom
  Domains do mesmo Worker, ligados no painel da Cloudflare (não no
  `wrangler.toml`). Um domínio de álbum leva a raiz direto à galeria do
  projeto: a lista fica em `DOMINIOS_DE_ALBUM`, em `src/config.js`. Domínio
  novo também entra no widget do Turnstile.
- **Álbum com página especial.** Apresentação, lançamento, destaque no site e nos outros sites, Pix: [docs/ALBUM.md](./docs/ALBUM.md). Busca pelo rosto: [docs/ROSTO.md](./docs/ROSTO.md).
- **Detalhes.** [Deploy](./docs/REFERENCIA.md#deploy) e
  [Prévia de PR](./docs/REFERENCIA.md#prévia-de-pr-testar-antes-do-merge).

## Documentação

| Arquivo | Para que serve |
| --- | --- |
| [RETOMADA.md](./RETOMADA.md) | Por onde voltar depois de um tempo: estado, rotina e as armadilhas que já custaram horas. |
| [docs/REFERENCIA.md](./docs/REFERENCIA.md) | Manual técnico completo: rotas, dados, deploy, segurança e o porquê de cada decisão. |
| [CHANGELOG.md](./CHANGELOG.md) | O que mudou em cada versão, da 2.0.0 à 6.27. |
| [SECURITY.md](./SECURITY.md) | Política de segurança, modelo de ameaça, escopo e como reportar uma vulnerabilidade. |
| [TODO.md](./TODO.md) | Orçamento de cota, regras vivas, ideias não priorizadas e decisões de não fazer. Tarefas ficam nas Issues. |
| [docs/PLANO-PAGO.md](./docs/PLANO-PAGO.md) | O Workers Paid: o que mudou, o que não desfazer. |
| [docs/revisao-2026-11-16.md](./docs/revisao-2026-11-16.md) | A revisão geral de novembro de 2026: achados, medições e o que ficou. |
| [docs/acoes-manuais.md](./docs/acoes-manuais.md) | O que só uma pessoa faz num painel, com o prompt pronto. |
| [docs/PAINEL.md](./docs/PAINEL.md) | O painel por dentro: seções, blocos, cada ação e seu endpoint, como verificar. |
| [docs/VERIFICACAO.md](./docs/VERIFICACAO.md) | Como rodar e dirigir o site de verdade, no navegador, em vez de confiar só nos testes. |
| [docs/RELEASE.md](./docs/RELEASE.md) | Checklist de publicação, rollback e passos manuais na Cloudflare. |
| [docs/ALBUM.md](./docs/ALBUM.md) | O álbum com página especial: domínio, lançamento, links, R2 e Pix. |
| [docs/ROSTO.md](./docs/ROSTO.md) | Busca pelo rosto e nas fotos: indexador, custos, LGPD e o que nunca apagar. |
| [docs/ENVIO.md](./docs/ENVIO.md) | "Mandar suas fotos" pelo site, sem abrir o Drive. |
| [docs/ENSAIO-DE-CARGA.md](./docs/ENSAIO-DE-CARGA.md) | Como medir o pico contra a prévia antes de um lançamento. |
| [docs/MANUAL.md](./docs/MANUAL.md) | Manual de uso do painel, para o dono e a editora. |
| [docs/BRANCHES.md](./docs/BRANCHES.md) | Branches, PR empilhado, Dependabot, "um merge por vez" e proteção da `main`. |
| [docs/legal/](./docs/legal/) | Pacote de conformidade LGPD: ROPA, RIPD, LIA, retenção, transferência, direitos, incidentes e acessibilidade. |
| [CLAUDE.md](./CLAUDE.md) / [llms.md](./llms.md) | Instruções para sessão de agente: ferramentas, verificação e o que não fazer. |

## Contato

Site: <https://fotos.lucafchala.com> · Instagram: [@lucafchala](https://instagram.com/lucafchala) · Suporte: <suporte@lucafchala.com> · WhatsApp: <https://wa.me/5511989211178>
