# Pendências — fotos.lucafchala.com

Ação concreta ("fazer X") vive como **Issue do GitHub**, não como linha aqui —
veja a aba [Issues](https://github.com/lucafchala/fotos/issues) do
repositório. Este arquivo guarda o que **não** é uma tarefa: o orçamento de
cota que decide o resto, as regras vivas que já custaram caro o suficiente
para merecer registro, ideias não comprometidas e decisões de não fazer.

> Quando uma entrada daqui deixar de valer — uma regra que o código tornou
> obsoleta, uma ideia que virou Issue e foi entregue — **apague-a**. Não a
> transforme em relato do que foi feito: o histórico de quem fez o quê fica no
> `git log` e nos PRs, não aqui.

> 🔀 **Por que Issue, e não uma linha aqui.** Uma tarefa concreta tracked em
> dois lugares é a família de bug mais cara deste projeto (ver
> [Regras vivas](#regras-vivas) → "Uma regra escrita duas vezes é corrigida
> uma vez só"), e isso vale para tracking também. Os itens de ação que viviam
> neste arquivo até 2026-09 foram migrados para Issues — a Issue é o único
> lugar de cada um daqui em diante.

---

## Cota e custo — a restrição que decide o resto

> **O projeto está no Workers Paid desde 07/11/2026** (`WORKERS_PLANO = "pago"`
> no `wrangler.toml`, desde a 3.7.0). [`docs/PLANO-PAGO.md`](./docs/PLANO-PAGO.md)
> guarda o histórico da decisão e o que mudou. Os números desta seção são da
> era do plano gratuito: ficam como medida de quanto cada visitante custa, não
> como teto.

**O que muda com o pago:** no gratuito, estourar uma cota fazia as coisas
**pararem**; no pago, elas **continuam e cobram**. A pergunta "quanto isso
custa de cota?" continua vindo antes de "quanto isso melhora o site?", agora
em dinheiro: escrita por visitante, repetição automática sem teto e laço no
cron viram fatura. O mesmo vale para a AWS: cada foto indexada pela
Rekognition custa, e **o índice de rostos nunca é apagado sozinho** (6.0.0),
para não pagar duas vezes (o índice inteiro; rostos de foto oculta, ou fora do
álbum há 30 dias, saem).

**O que não muda com dinheiro:** 1 escrita por segundo na mesma chave do KV, e
o teto do R2 que o próprio site se impõe (`R2_LIMITE_GB`).

### O orçamento, medido

O limite mais apertado é **escrita em KV: 1000/dia para a conta inteira**,
compartilhada com o `status.lucafchala.com`. Medido no harness do
[`docs/VERIFICACAO.md`](./docs/VERIFICACAO.md), com 40 visitantes simulados:

| item | custo |
| --- | --- |
| visitante engajado, tráfego **espalhado** | **4 escritas** |
| visitante engajado, em **rajada** (chegam juntos) | **~2,1 escritas** |
| POST de lixo em `/api/track-drive` | 0 |
| status page (amostra de latência, regime normal) | ~48/dia |
| **teto prático** | **~250 a ~475 visitantes/dia**, conforme o formato do tráfego |

Esse número é da era em que rate limit e contadores viviam no KV. Hoje os
quatro saíram de lá: os dois rate limits (`drive-link` e `drive`) e os dois
contadores (`views`, `drive_clicks`) são Durable Objects, e **um visitante não
gasta mais nenhuma escrita de KV**. O que ainda grava em KV é o painel — lista
de eventos, sessões, pedidos de remoção — e o `cron:last` (o consentimento é D1).

Os outros limites não chegam perto — 28 eventos contra 1 GB de KV, uma linha de
consentimento por liberação contra 100 mil linhas/dia no D1, um punhado de
requisições por visitante contra 100 mil/dia. **As fotos passam
pelo Worker** desde a 3.8.3 (`/f/<id>/<largura>`, com cópia no R2 e no cache da
Cloudflare): cada miniatura vista é uma requisição, e é isso que domina a conta
de requisições.

**A conta que mudaria isso é repetição automática no cliente.** Um celular
que repete sozinho sem teto vale centenas de visitantes: o portão do Drive já
fez 27 pedidos em 8 s por celular num laço de erro (out/2026). Toda repetição
automática tem teto e, quando o servidor diz quanto esperar (`Retry-After`),
espera — ver `RETOMADA.md` §5.12.

**Escrita de Durable Object por visitante** (100 mil linhas/dia, plano
gratuito, para a conta inteira): 2 da visualização (o total e, desde a v2.0, o
balde do dia — na MESMA gravação, nenhuma chamada a mais), ~1 do balde do
portão (+1 do alarme quando o balde nasce), 2 da liberação pelo portão (o modo
de verificação, `gate:<modo>`, total e dia — v2.0) e ~3 do clique (o balde
do clique e o contador, total e dia). Um visitante que vê, passa pelo portão e
abre o Drive fica em ~8 linhas; um evento de 750 pessoas, em ~6 mil. Folga de
sobra — mas é o número a olhar se um dia a contagem por dia ganhar mais
dimensões.

**Pedir remoção pela galeria (v3.1, por aprovação)**: o pedido não oculta a
foto, então custa só as 2 escritas do pedido (o registro e o carimbo dos
e-mails), mais 1 a 2 linhas no RateLimiter (`galeria-remocao` por IP e, passado
o limite que chega ao painel, `galeria-remocao-email`). "Remover da galeria"
gasta 2 (evento + pedido), "Manter na galeria" 1 a 2 (pedido, mais o evento se a
foto estava oculta). Com o limite de 30 pedidos por IP/dia no painel, o pior
dia de um IP fica em ~60 escritas de KV, contra as ~1000/dia da conta. Vigiar
se a galeria abrir para muito público.

**Pedidos de remoção, um por chave (v2.0, #198)**: as escritas não mudaram (2
por pedido — o pedido e o carimbo dos e-mails; 1 por "resolver"), e a migração
do array antigo é uma vez só (≤ 500 escritas, no primeiro cron depois do
deploy). O que é novo é a **operação `list` do KV**: abrir o painel (o selo
de pedidos pendentes da navegação), baixar o backup, restaurar e o cron listam
o prefixo `removal_request:`. O plano
gratuito permite **1000 `list` por dia** na conta (e 1000 exclusões — a poda
do cron gasta dessas) — longe disso para um dono só, porque o painel não fica
relendo sozinho. Nunca ponha um `list` em caminho público. As leituras vão em
lote: uma operação a cada 100 pedidos no teto de operações por invocação; a
cota diária de leitura conta chave por chave (100 mil/dia).

**A prévia de PR gasta da mesma conta.** O KV, o D1 e os Durable Objects das
prévias são separados dos de produção, mas a COTA é da conta: escrita de KV,
linhas de DO, e-mail do Resend (se a chave for a mesma). Testar à vontade num
dia de evento não é boa ideia; o "zerar os limites" da prévia deixa de fora,
de propósito, o teto diário de códigos por e-mail.

**E-mail (Resend)** é a franquia mais apertada depois do KV, e é UMA para
tudo: confirmação e aviso de remoção, suporte, alertas ao dono e o código de
acesso por e-mail do portão. O código tem teto próprio
(`EMAIL_CODE_DAILY_CAP` = 40/dia em `src/config.js`) para nunca calar os
outros; subir esse número é decisão de orçamento de e-mail, não de UX.

**Galeria própria** (`/galeria/<slug>`, aberta ao público desde 29/10/2026 —
#235). A grade e o visualizador saem de `/f/`,
pelo Worker (1 requisição por foto vista, com cache de 4 h). Além disso, há o
**download**: cada um passa pelo Worker (o proxy que esconde a chave e põe o
nome exato do arquivo) — 1 requisição de Worker + 1 subrequest por foto (o
download "para redes" soma a listagem da pasta do Instagram, em cache 10 min,
até 6 subrequests frios), só repassando o corpo, sem processar imagem (a CPU
não cresce com o tamanho do arquivo). Um "baixar 30 para redes" são 30 requisições; 750 pessoas × 20
downloads = 15 mil, que cabe nas 100 mil/dia mas deixa de ser irrelevante —
a distribuição já abriu (29/10/2026), e este é o número a olhar no dia. E
cada download feito por visitante (não pelo dono) soma agora no Durable
Object ~3 linhas escritas por foto (a ficha do limite por IP, `GALERIA_BAIXAR_BUCKET`,
mais o total e o dia da contagem; 750 pessoas × 20 downloads ≈ 45 mil linhas,
dentro das 100 mil/dia — o outro número a olhar num evento grande; o dono
não gasta nenhuma). A página custa 1 requisição + até 30
subrequests à Drive API a cada 10 min por pasta e data center (Cache API; até
26 da pasta do projeto + 6 da do Instagram na mesma visita, ≈ 47 com o resto,
abaixo das 50; é a conta do gratuito, no pago valem os `*_PAGO`), e
**nenhuma escrita de KV**. O limite que aparece primeiro num pico é o do
Google, não o nosso: a Drive API recusa o original de um arquivo muito baixado
(`downloadQuotaExceeded`, #233) — desde a v3.0 isso vale também para o *para
redes*, que agora é o arquivo da pasta do Instagram pela Drive API (antes era o
lh3, que seguia funcionando); a cópia no R2 (30 dias) é o que evita repetir a
ida ao Google.

### O que acontece se estourar (no gratuito; no pago, vira cobrança)

Nada de catastrófico, e isso é resultado de trabalho, não sorte:

1. **As fotos continuam saindo.** A recusa de escrita é isolada e o portão do
   Drive deixa passar quem já tinha passado na verificação (fail-open
   deliberado, ver [SECURITY.md](./SECURITY.md#rate-limits-fail-open-when-they-cannot-be-recorded)).
2. **Param até a virada UTC:** contador de visitas, contador de cliques, rate
   limit e abertura de sessão nova no painel.
3. **O dono é avisado.** O `/api/healthz` acusa em `problems`, o painel de
   status vira `degraded` e dispara e-mail.

---

## Regras vivas

O que sobrou de entregas passadas porque **continua sendo regra**, não relato.
O contexto de cada uma está no `git log` e nos PRs.

### Ao editar qualquer documento em `docs/legal/` ou o `SECURITY.md`

1. Rode **`npm run build:legal`** e commite o `src/content/legal-docs.js`
   gerado. A CI regenera e compara — esquecer derruba o build, de propósito:
   sem isso a página publicada mostraria um texto diferente do documento
   oficial.
2. **Nunca edite `src/content/legal-docs.js` à mão.** Ele é gerado.
3. **Não acrescente link para o GitHub** em página nenhuma. Só o "Código-fonte"
   do rodapé pode. A CI verifica, e o renderizador rebaixa qualquer link de
   GitHub a texto puro de qualquer forma.
4. Documento novo entra em `DOCS`, em `scripts/build-legal-docs.mjs` — é de lá
   que saem o slug, o card da Central, a rota e o sitemap, todos de uma lista só.
5. Slug é **contrato público** (está no sitemap, pode estar salvo por alguém).
   Renomear quebra link de fora.

### `/api/healthz` público diz qual controle está desligado — decisão mantida

O que vaza é que o `SIGNING_SECRET` falta, logo o nonce de página e os tokens de
formulário estão off. Para um atacante isso vale reusar um token Turnstile entre
páginas — e **os slugs já são públicos**, estão no `sitemap.xml`. É controle de
abuso, não de confidencialidade. Esconder custaria a sinalização que se provou
útil: foi essa mensagem que fez um secret vazio ser descoberto. No estado normal
(`problems: []`) não há vazamento nenhum.

**Se o modelo de ameaça mudar**, o caminho é servir o detalhe só com sessão de
admin e deixar público apenas `{ ok, kv, latências, cron }`. O painel de status
já degrada sozinho quando os campos faltam. Não faça isso sem necessidade: o
custo é perder o alarme.

### Uma regra escrita duas vezes é corrigida uma vez só

É a família de bugs mais cara desta base, e ela não aparece como bug: aparece
como duas cópias que concordavam quando foram escritas. Três achados
independentes, todos do mesmo formato:

| a regra | corrigida em | esquecida em |
| --- | --- | --- |
| precedência do `__Host-session` | `verifySession()` | `handleLogout()`, `handleChangePassword()` |
| guarda de injeção de fórmula em CSV | `csvCell()` (utils.js) | `toCSV()` do painel, que dizia "matches server" |
| ordenação por `createdAt` | `trimRequests()` (tolerante) | listagem do painel e da API (lançava) |

O caso do cookie é o mais instrutivo: a correção original foi documentada no
SECURITY.md como concluída (*"logout already did"*), e **a documentação estava
errada** — o logout limpava o cookie do browser, não revogava a sessão certa no
KV. Ninguém mentiu; o autor leu "logout já apaga o cookie" e escreveu "logout já
está certo".

**Na prática, ao corrigir qualquer controle:** antes de escrever a correção,
`grep` pelo padrão que está sendo corrigido e conte os chamadores. Se houver
mais de um, a correção é **extrair o leitor/validador único** e apontar todos
para ele — não editar o que estava na tela. E o teste que prende isso afirma a
**concordância** entre as cópias, nunca só o comportamento de uma delas.

O resto dos pares foi auditado e **hoje concorda**: `esc()`/`escape()`,
`safeUrl()`/`toHttps()`, `byDate()`/`eventTime()`, `convertDriveUrl()` (que não
tem par, mas cujo produto tem de sobreviver ao `toHttps()` do servidor) e as
regex de e-mail/telefone dos dois lados do formulário de remoção. O que garante
que continuem concordando é `describe('pares cliente/servidor')` em
`tests/security.test.js`: ele extrai cada função de dentro do template literal
e a executa lado a lado com a do servidor.

**Par novo entra lá.** Reimplementar no painel algo que já existe em `utils.js`
é aceito — o browser não tem `import` para dentro de um template literal. O que
não é aceito é a cópia nova ficar sem a linha correspondente nesse teste.

### O smoke roda depois da promoção, e a reversão é automática

O pipeline sobe a versão sem tráfego (`versions upload`), promove, roda
`scripts/smoke.sh` contra a produção e **reverte sozinho** se reprovar. O smoke
antes da promoção saiu: a Cloudflare não dá URL de versão a Worker com Durable
Object (#179; `RETOMADA.md` §5.11). A checagem antes do merge é a prévia do PR.

Duas coisas que não podem ser afrouxadas:

1. **O smoke roda igual** no `wrangler dev` e em produção. Checagem que só
   funciona num alvo não entra no script.
2. **Publicar direto é explícito.** Só o input `unversioned: true` faz isso, por
   causa de um limite real (`versions upload` não aplica migração de Durable
   Object, erro **10211**), e o resumo do job avisa.

O smoke **não** usa `set -e`: cada checagem roda e o relatório sai inteiro. A
primeira falha escondendo as seguintes foi o que deixou um check estruturalmente
incapaz de passar por três deploys sem ninguém ver.

### Comparar URL como texto é a família de bugs desta base

Três achados independentes vieram daí — host aceito por prefixo
(`https://fotos.lucafchala.com.exemplo.com`), desescape duplo abrindo o atributo
`href`, e um teste que checava GitHub por `includes()`. Antes de confiar em
qualquer checagem de origem/host, releia com esse olhar: quem decide host é
`new URL()` comparando `host`, nunca `startsWith`. A exceção é regra de
**negação** (rebaixar GitHub a texto), onde alcance a mais erra para o lado
seguro.

### CodeQL mora nas Settings, não no YAML

Já roda pelo *default setup* do GitHub (Settings → Code security), cobrindo
`javascript-typescript` e `actions`. Um job no `security.yml` seria "advanced
configuration" e o GitHub recusa as duas ao mesmo tempo. Para elevar o rigor,
mude a *query suite* para `security-extended` nas Settings.

### `wrangler.toml` é a fonte da verdade da observabilidade

O `wrangler deploy` **desliga o que não está declarado ali**, mesmo que tenha
sido ligado no painel. Como o deploy roda a cada push na `main`, um bloco
`[observability]` ausente faz o log parar de ser gravado sem ninguém ter mexido
em nada — e a descoberta viria no meio de um incidente. O bloco está fixado; não
o remova.

### Etapa de CI que nunca chegou a rodar não é etapa que passa

`set -e` faz a primeira falha esconder todas as seguintes: um check do smoke
test ficou estruturalmente incapaz de passar por três deploys porque algo antes
dele sempre falhava primeiro. Rodar o passo inteiro localmente contra o Worker
de verdade, antes de subir, custa dois minutos.

### O passo que garante o portão precisa garantir também o pré-requisito dele

(O portão de preview saiu do `deploy.yml`, #179; a lição fica.)

O deploy com portão de preview estreou e morreu no primeiro uso: o
`versions upload` funcionou, mas a Cloudflare não devolveu URL de preview
nenhuma, porque **Preview URLs estavam desligadas no Worker** — e nada no
repositório era capaz de ligá-las. `preview_urls` é configuração
*não-versionada*: `versions upload` só a **lê**; quem a escreve é
`wrangler deploy` / `triggers deploy`. Com a chave ausente do `wrangler.toml`,
o wrangler manda `undefined` e o valor do servidor prevalece para sempre.

É o mesmo formato do que já estava escrito aqui sobre `[observability]`, e
mesmo assim passou: a lição não é "declare observabilidade", é **toda
configuração não-versionada que o pipeline depende precisa estar no
`wrangler.toml` e ser conferida em runtime**. Declarar não basta quando o
comando que aplica não é o comando que roda.

Repetiu-se com os crons (19/11/2026): `crons = ["*/5 * * * *"]` ficou um mês
no `wrangler.toml` sem chegar à Cloudflare, que seguiu só com o das 03:00.
Desde a 4.9.1 o deploy confere e aplica os crons pela API
(`scripts/aplica-crons.mjs`). Ao declarar outra configuração não-versionada,
confira se algum passo do deploy a aplica de fato.

O portão em si funcionou como projetado — recusou promover o que não pôde
verificar, e produção seguiu na versão anterior. Um portão que falha fechado
falhando é um portão funcionando.

### `bash -e` mata o step antes da mensagem que explicaria o step

O passo do upload tinha dois `echo "::error::…"` escritos exatamente para o
caso "não veio URL de preview". Quando esse caso aconteceu, o log trouxe só
`Process completed with exit code 1` — nenhuma das duas.

A causa: `grep` sem correspondência sai com **1**; com `set -o pipefail` a
atribuição herda esse 1; e o runner executa todo bloco `run:` com `bash -e`.
O script morria **na atribuição**, três linhas antes do diagnóstico.

Duas consequências práticas:

1. Toda captura cuja ausência é um caso previsto termina em `|| true`, e quem
   decide é o `if` seguinte — não o `set -e`.
2. Bloco `run:` é código e passou a ser conferido como código
   (`scripts/verifica-shell-dos-workflows.py`, chamado pelo `checks.yml`). Era
   o único executável do repositório sem verificação nenhuma, e foi
   precisamente onde o defeito morou.

Vale junto com *Etapa de CI que nunca chegou a rodar não é etapa que passa*:
lá, a primeira falha escondia as seguintes; aqui, escondia a explicação da
própria falha.

### Não espere por um sinal que você não controla — derive e prove

(O portão de preview saiu do `deploy.yml`, #179; a lição fica.)

O portão de preview travou duas vezes esperando o wrangler IMPRIMIR a URL. Na
segunda, `previews_enabled` já estava `true` (lido e confirmado no servidor,
antes e depois) e mesmo assim nada foi impresso: quem barrava era
`metadata.has_preview`, campo da resposta do upload decidido só do lado do
servidor, sem flag nem configuração que o altere.

Enquanto a condição de avanço foi "a ferramenta me contou", o pipeline ficou
refém de uma decisão que não era nossa. A saída não foi insistir nem afrouxar o
portão: foi **derivar** a URL da mesma fórmula que o wrangler usa e **provar**
que ela responde antes de aceitá-la — descartando-a se não responder.

A regra geral: quando um passo depende de um sinal que outro sistema pode
simplesmente não emitir, procure o que dá para **construir e verificar por
conta própria**. Verificação de primeira mão vale mais que a flag de metadados
que você estava esperando — uma diz o que a API acha, a outra diz o que existe.
Só não vale trocar "esperar o sinal" por "supor o sinal": construir sem provar
seria pior que o problema original, porque o portão continuaria verde.

### Portão que não pode passar não é portão — é pipeline parado

O portão de preview travou três deploys seguidos. As duas primeiras causas eram
nossas e foram corrigidas. A terceira não: a Cloudflare simplesmente não serve
URL de preview de versão para este Worker (404 vinte vezes, com
`previews_enabled` verdadeiro no servidor e `has_preview` falso — campo decidido
só do lado dela).

A tentação era manter o vermelho "porque o portão é sagrado". Mas um portão que
nunca pode passar não protege ninguém: garante que nada é publicado e empurra a
próxima pessoa a publicar POR FORA do workflow, sem verificação alguma. O
remédio virava a doença.

O critério que sobrou, e que vale para qualquer portão daqui em diante:

1. **Nunca afrouxe em silêncio.** O resumo do job diz, toda vez, se a
   verificação rodou antes ou depois da promoção.
2. **Se não dá para verificar antes, verifique depois e DESFAÇA sozinho.**
   Exposição de segundos com reversão automática é muito melhor que exposição
   indefinida — que era o comportamento anterior a todo este trabalho.
3. **Registre por que o caminho forte saiu.** Se a Cloudflare passar a dar URL
   de versão a Worker com Durable Object, o portão pode voltar: reabra o #179.

O que NÃO se faz é o que teria sido mais fácil: apagar a verificação e chamar o
deploy de verde.

### Regex de URL num log casa com a URL errada

A extração da URL de preview usava `https://[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev`
— que casa também com `https://fotos.lucafchala.workers.dev`, a rota de
**produção**. Se as Preview URLs estivessem ligadas, o portão poderia ter
rodado o smoke contra produção e aprovado a versão nova sem nunca tê-la
tocado: um portão que existe só no nome, e que ninguém teria motivo para
desconfiar, porque estaria verde.

Extração de log ancora no rótulo que a ferramenta imprime
(`Version Preview URL:`), não no formato do que se espera achar. Quando o
formato for a única pista, ele precisa ser específico o bastante para não
casar com o vizinho perigoso.

### `${{ }}` dentro de `run:` é código — e `grep` confere linha, não valor

O `version_id` do rollback manual entrava no shell como
`if [ -n "${{ inputs.version_id }}" ]`. O Actions cola a expressão no TEXTO do
script antes de o bash rodar: um valor com `"; comando; "` era executado num
job com o token da Cloudflare e `contents: write`, e um typo virava output e
só estourava no `versions deploy` (#164). Input entra por `env:` e é lido como
`"$VARIAVEL"`; o `verifica-shell-dos-workflows.py` recusa `${{ inputs.* }}` em
qualquer `run:`.

A validação trouxe a segunda lição: `printf '%s' "$V" | grep -qE '^uuid$'`
aprova um valor de DUAS linhas com um UUID na primeira — o grep ancora por
linha — e a segunda linha ia parar no `$GITHUB_OUTPUT`. Valor inteiro se
confere com `[[ "$V" =~ ${UUID_RE:?} ]]`; o `:?` derruba o passo se a regra
sumir do `env:`, em vez de uma regex vazia aprovar tudo.

### Passo best-effort é passo que ninguém lê

`d1 migrations apply` falhava com `duplicate column name: access_type` em
**todo deploy desde 09/08** — vinte execuções — sem nunca aparecer para
ninguém, porque o passo era `continue-on-error: true`. O `continue-on-error`
não distinguia "a coluna já estava lá" de "o esquema não tem a coluna que o
código escreve", que é a diferença entre irrelevante e perder a prova de
autorização de uso de imagem.

O problema real era pior que o ruído: `migrations apply` processa os arquivos
em ordem e para no primeiro erro. Com a `0002` travada, uma `0003` **nunca**
seria aplicada — a próxima mudança de esquema entraria em produção sem o
esquema, e o sintoma apareceria num `INSERT`, em runtime.

Best-effort precisa ter três desfechos, não dois: **funcionou**,
**não deu para saber** (segue, com aviso) e **está quebrado** (para). Um passo
que só sabe dizer "ok" e "ignore" não está reportando nada.

### Comparação com NaN nunca é a guarda que parece

`parseInt('ab', 10)` é `NaN`, e `NaN` reprova as **duas** pontas de uma faixa:
`NaN < 1` e `NaN > 12` são ambas falsas, então `if (m < 1 || m > 12) return`
deixava a data malformada passar e `formatDatePT` publicava "NaN de undefined de
2026" na página do projeto. Quem valida número vindo de texto usa
`Number.isInteger()` (ou `Number.isFinite()`) **antes** da faixa — a faixa
sozinha é um portão que parece fechado.

O mesmo raciocínio já aparece em `toCount()` e em `Counter.#valido()`, que
recusam `NaN` explicitamente; `formatDatePT` era o que faltava.

### Corpo JSON válido não é corpo utilizável

`request.json()` só **lança** quando o texto não é JSON. `null`, `42`, `"oi"` e
`[]` atravessam o `catch` inteiros, e aí a primeira leitura de propriedade
(`body.slug`) lança TypeError já dentro do handler — onde só o catch-all do
`fetch()` pega, respondendo 500 **e** disparando o e-mail de alerta. Quatro
bytes anônimos num POST viravam 500 e queimavam a janela de 15 min do alerta,
escondendo a próxima falha de verdade.

Todo handler passa por `readJsonBody()` (`src/respostas.js`), que devolve objeto ou
`null`. **Não volte a chamar `request.json()` direto num handler novo.**

### Fixture que você escreveu concorda com o parser que você escreveu

Parser de formato de arquivo (EXIF, contêiner de imagem, protocolo) testado só
contra bytes montados à mão passa com o parser errado: os dois carregam a mesma
suposição, porque saíram da mesma cabeça. O strip de HEIC passou em seis testes
sintéticos e recusou **todo** HEIC de verdade na primeira tentativa — o nome do
item (`Exif`) colado ao tamanho da caixa seguinte formava a assinatura que a
varredura final procurava. É o mesmo erro do contador em dublê de Durable
Object (`RETOMADA.md` §5.3), em outra roupa: **não teste contra dublê aquilo
que o formato é que define.** Gere ao menos uma amostra com um codificador de
verdade e congele no repositório.

---

### Espião não sabe quem o chamou

`vi.spyOn(crypto.subtle, 'deriveBits')` conta chamadas de **qualquer** lugar.
O teste "o PBKDF2 roda mesmo sem token" (o canário de CPU do smoke, #175)
passou com o defeito dentro — a verificação posta antes do hash —, porque o
`getAdminHash()`, com o KV vazio, semeia o `ADMIN_PASSWORD` fazendo um PBKDF2
próprio, e esse chamado satisfazia o espião. Só apareceu reintroduzindo o
defeito de propósito. Teste com espião precisa de um estado em que o **único**
caminho possível até o espião seja o que está sendo testado (aqui: hash já
gravado, espião criado depois) — e a prova de que isso vale é o teste
reprovar com o defeito de volta, não passar sem ele.

---

### Teste verde não é verificação

`npm test` prova que as funções fazem o que as funções fazem, não que o site
funciona — ver [`docs/VERIFICACAO.md`](./docs/VERIFICACAO.md). Nesta base a
suíte inteira já passou verde sobre a CSP matando ~68 handlers inline e sobre a
galeria ilegível sem JS. Mudança em página pública ou no painel se verifica com
browser.

### O que roda em produção é o bundle, não o fonte

A suíte roda `src/` cru; o deploy roda o que o esbuild do wrangler fez dele.
Quase sempre é a mesma coisa — até o código virar TEXTO: o card de evento do
painel vai ao navegador por `toString()` (`docs/PAINEL.md`), e o esbuild, com
`keepNames`, embrulha toda função nomeada num `__name(...)` que só existe no
topo do bundle. A suíte passava inteira; o painel em produção quebraria no
primeiro redesenho. Código que sai como texto se testa **depois** da mesma
transformação do deploy (`tests/painel.test.js` faz isso), e quando houver
dúvida sobre o que o bundle faz, monte-o: `npx wrangler deploy --dry-run
--outdir <pasta>` não publica nada.

---

## Ideias não priorizadas

Nada aqui está comprometido — é material para escolher quando sobrar tempo.
O que já foi escolhido saiu desta lista e virou Issue dentro do
[roadmap (#204)](https://github.com/lucafchala/fotos/issues/204), dividido em
fases; o que sobra abaixo são ideias que ainda não entraram em nenhuma fase.

### Engajamento do visitante

- **Livro de visitas** — recado dos convidados no fim da página do evento, com
  moderação no dashboard. Cuidado: é escrita pública, com custo de cota por
  visitante e moderação — contrário ao critério do roadmap.
- **Stories estilo Instagram** — 5–10 fotos como highlights no topo da página.

### UX

- **Link nominado por convidado** — `/casamento-ana-joao?guest=marina` mostra
  "Olá, Marina!" no topo. Toque pessoal sem login.

### Velocidade (depois da 6.8.0)

- **CLS de fonte com `size-adjust`**: a troca da fonte reserva da Inter move o
  texto um pouco. Resolver com `size-adjust` na `@font-face` mexe na aparência
  de todo o site, então **precisa da aprovação do dono** antes.
- **Montar só a aba aberta no painel.** Hoje as seis abas são montadas juntas;
  montar a aba ao abrir poupa CPU no celular fraco.
- **`<img>` em lotes para 600+ fotos** na grade (o virtual de hoje cobre 3.000,
  mas cria muitos nós de uma vez).
- **Visualizador sob demanda**: o PhotoSwipe só carregar no primeiro toque em
  uma foto, em vez de em tempo ocioso.

### Guardadas pelo dono (não agora)

- **Prova com marca d'água e Pix**, e **venda de fotos por rosto**: o dono não
  faz trabalho pago no momento; só um tipo de projeto (por exemplo, R$ 300 para
  ir fotografar). Ideia aprovada, sem prazo.
- **Fotos no telão durante o evento**: o dono não envia fotos durante o evento.
- **Recursos pagos** (cobrar do cliente): dá muito trabalho de pagamento; por
  enquanto a aba "Recursos com custo" só explica o gasto.
- **Ordem entre várias câmeras**: existe o ajuste de horário por pasta (#440),
  sem mais investimento: em geral há um fotógrafo só.

### Futuro distante

- **App nativo** (React Native ou Capacitor) — câmera direta, upload em massa,
  push. Hoje o PWA resolve.

---

## Decidido não fazer

- **Sugestão automática das melhores fotos.** O dono já testou ferramentas de
  detecção e nenhuma deu certo. Não reintroduzir sem necessidade nova.
- **Triplicar o teto da busca pelo rosto.** Está caro demais; o teto fica e, no
  pico, parte das pessoas espera (a espera é calma, com contagem e Cancelar).
- **Apagar algo sozinho por validade.** A "Disponível até" só encerra a galeria
  (410); nada é apagado automaticamente.

- **Service Worker para abrir a galeria sem internet** (#142). O ganho é
  pequeno, e uma foto removida a pedido continuaria guardada no aparelho.
- **Por enquanto, não:** depoimentos de clientes (#214), até haver três
  autorizados por escrito; site em inglês (#216), até haver um evento com
  público de fora, porque os Termos do portão pedem revisão jurídica.

- **Pagar por qualquer serviço da Cloudflare ALÉM do Workers Paid** — Cloudflare
  Images, Stream, plano Pro. Registrado aqui para não ser redescutido a cada
  aperto.
  > O **Workers Paid** foi assinado em 07/11/2026, quando o limite medido
  > apertou (pastas grandes do álbum saíam como "Lista parcial"). O R2 também
  > está em uso, com teto próprio (`R2_LIMITE_GB`). Ver
  > [`docs/PLANO-PAGO.md`](./docs/PLANO-PAGO.md).
  - **Cloudflare Images** vende transformação de imagem, que este site não faz —
    o Drive já devolve thumbnail no tamanho pedido (`sizedDriveThumb()`), e a
    hospedagem das capas cabe na franquia do R2.
  - **Plano Pro** é WAF e otimização de imagem. CSP, Turnstile, portão de CSRF e
    rate limit já cobrem o que o WAF compraria aqui.
  - **Stream** não se aplica: o vídeo da página de projeto mora no YouTube
    (não listado, player youtube-nocookie), sem custo nem hospedagem aqui. Os
    vídeos da galeria saem do Drive e do R2, pela rota `/video/`.
  > A exceção que **não** é serviço da Cloudflare: se a conta do Google Drive
  > for pessoal, migrar para Workspace continua em aberto — e por motivo de
  > conformidade (DPA para o art. 33, II), não de armazenamento. Ver
  > [`docs/acoes-manuais.md`](./docs/acoes-manuais.md).
- **Avaliações por estrelas** — foi implementado e removido a pedido do dono.
  Não reintroduzir sem necessidade nova.
- **QR Code com biblioteca de terceiro** — removido junto com a lib quebrada
  (e a entrada de CSP do jsDelivr). O QR voltou sem dependência, gerado pelo
  próprio site (`src/qr.js`, no menu ⋯ do projeto no painel).
- **Contagem de fotos** (manual + auto-contagem opcional via Google Drive API)
  — implementada e removida por completo a pedido: as fotos já vêm numeradas, o
  dado era redundante. Não reintroduzir sem necessidade nova.
- **Monitoramento de uptime terceirizado** (UptimeRobot/HetrixTools/Better
  Stack) — cogitado e descartado a pedido do dono. O monitoramento continua
  100% interno (`status.lucafchala.com`), que em troca ganhou cobertura
  deliberadamente desproporcional em fotos.lucafchala.com. Isso significa
  aceitar conscientemente o ponto único de falha que motivou cogitar um
  terceiro: `status.lucafchala.com` roda na mesma conta Cloudflare que monitora,
  então uma queda de conta inteira (ou do Resend, ou do cron do GitHub Actions)
  só o Uptime Kuma do homelab a detectaria, se
  `KUMA_PUSH_URL` estiver cadastrada. Não reintroduzir sem necessidade nova.
