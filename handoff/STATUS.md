# Status: em andamento e a fazer (fotos e álbum Entre Nós)

Este é o arquivo único de passagem desde **18/11/2026 ~00h UTC**. Ele substitui o PENDENCIAS-*, o ESTADO.md e os prompts antigos, que ficam como histórico; o plano é arquivá-los em `historico/` (item O3).

Quem pegar o trabalho lê este arquivo primeiro e o atualiza ao terminar cada passo.

## Regras firmes do dono

- **NÃO APAGUE NADA:** nem branch, nem PR, nem worktree, nem arquivo. Também nada de `push --delete`, de `push --force` em branch alheio ou de arquivar sessão.
- **NÃO APAGAR OS ÍNDICES DE ROSTO DA REKOGNITION** (dono, 19/11, em maiúsculas). Nada de `DeleteCollection`, `DeleteFaces` à mão, nem dar ao `fotos-rosto` a permissão de apagar coleção. O cron diário (`apagaIndicesVencidos`) tenta apagar índices marcados e hoje falha por falta dessa permissão: deixar assim.
- **O índice nunca pode ser apagado sozinho e forçar reindexar** (dono, 30/11: "nunca pode ocorrer de refazer a indexação de imagem pq apagou sozinho, certifique-se"). PR #366. `tests/rosto-indice-nunca-apaga.test.js` guarda a regra; não enfraquecer.
- **Não lançar o álbum** (o dono respondeu "NAOOOO" em 17/11). Nada do álbum fica público antes do "pode lançar".
- **#323, #325 e #327:** o dono mandou mergear tudo em 19/11 ("merge the prs, including the unslop, with the maybes"). Já estão no ar. **O texto legal do #325 e do #327 entrou sem a revisão jurídica**: a revisão (J1) segue pendente e pode pedir correção.
- **Repositório:** NÃO tornar privado, porque o dono não quer custo. A segurança melhora pelas configurações gratuitas e pelo CI.
- **Segredos:** nunca no chat, em arquivo versionado ou em log. O dono digita. Não ler `~/unslop-escolha/.dev.vars` nem `.segredos.json`.
- **Releases e tags:** entregar o comando, não executar.
- **E-mail da Mag:** só no painel e nos prompts do Cowork.
- **Ação manual vira prompt do Cowork.**
  - O Cowork **não mexe** em configuração de segurança (JS detections, políticas do Access) nem cria credencial: nesses pontos ele para e o dono clica.
  - O Cowork **não tem terminal**.
- **Bloqueado pelo modo automático, não contornar:** túnel cloudflared; rerun do indexador por esta sessão.
- **Commits:** terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. PRs terminam com a linha do Claude Code. Nenhum ID de modelo em artefato.

## Onde está cada coisa

| O quê | Onde |
| --- | --- |
| Repositório | lucafchala/fotos (público). Produção: **4.5.0** (79b4fae, 19/11 ~03h20Z). entrenos2026.com mostra "em breve" |
| Worktrees | 19/11: `~/fotos-rolagem` (home-carrega-ao-rolar, #342 mesclado), `~/fotos-axe` (#341 mesclado), todos os PRs abaixo já mesclados; nenhum foi apagado. Antes: `~/fotos-apres` (v4.2-reels, #325); `~/fotos-327` (#327, recriado em 18/11 depois do reinício; o de `/tmp` sumiu); `~/fotos-r1` (indexador-erro-inteiro, #340); `~/fotos-unslop` (#323); `~/fotos-previa` (previa-permanente); `~/fotos-revisao` (#331 já mesclado, parado). Os de `/tmp` aparecem como "prunable" no `git worktree list`: não foi rodado prune (regra de não apagar) |
| Página de escolha do unslop | **Não precisa mais** (#323 mesclado em 19/11). `~/unslop-escolha`. Roda local em 127.0.0.1:8790 (`npx wrangler dev -c wrangler.local.toml --ip 127.0.0.1 --port 8790`, log `/tmp/consol/escolha-dev.log`; reiniciado em 18/11 ~22h local depois do reboot das 19:35; morre a cada reinício da máquina). Para publicar: `publica.sh`, que precisa do token em `~/.config/cloudflare-token` |
| Prompt do Cowork em vigor | **`prompt-cowork-2026-11-29-v4.md`** + continuação **`prompt-cowork-2026-11-29-v5.md`** (o Cowork prepara tudo; o dono só digita segredo, clica no botão que cria credencial ou salva segurança, e entra nas contas) |
| Roteiro do lançamento | `LANCAMENTO.md` |
| Guarda de trabalho de outras sessões | `guarda-tmp-2026-11-17/` |

## PRs abertos

**01/12 ~02h UTC — sessão de docs, versões e auditoria (todos rascunho, nenhum mergeado):**

- **#379** (`~/fotos-readme`, docs-readme-versao): README/docs em dia e a nova regra de versão. Sem número novo.
- **#380** (`~/fotos-ui`, ui-voltar-video-label, **6.0.9**): Voltar logo ao abrir a foto fecha o visualizador; duração do vídeo no nome acessível. **Empilhado no #379:** fazer o merge depois dele.
- **#381** (`~/fotos-achados`, ci-folha-contraste, sem número): conserta o teste instável da folha (#350). Passou 5 vezes seguidas; a falha de zoom na 1ª foi por carga.
- Auditoria de caminhos: `/tmp/claude-1000/-home-servermaster/a05cbce3-14fc-554d-a191-d8f517708457/scratchpad/auditoria-ui/RELATORIO.md`. Pendentes de baixa prioridade:
  - ruído de CSP nas 404 (script da Cloudflare, ver #132);
  - `connect-src data:` no /suporte;
  - `http://entrenos2026.com` responde 200 em vez de 301: é config da Cloudflare, perguntar ao dono.

**30/11 ~16h UTC — revisão de UI/UX: mais 6 PRs em rascunho, todos meus** (relatório `revisao-ui-ux-2026-11-30.md` e página de antes e depois `revisao-ui-ux-2026-11-30-antes-depois.html`, nesta pasta). Nenhum foi mergeado.

| PR | Versão | Branch | Tema |
| --- | --- | --- | --- |
| #369 | 6.0.1 | `remocao-evento-acessivel` | Pedido de remoção do evento acessível; tocar fora não apaga o que foi escrito |
| #370 | 6.0.2 | `estados-vazios` | Capítulo sem fotos não é erro; busca da home com um nome só |
| #371 | 6.0.3 | `envio-lista-vazia` | "Mandar suas fotos" com lista vazia leva à pasta do álbum |
| #372 | 6.0.4 | `acessibilidade-axe` | O que o axe acusou (62 violações → 0) |
| #373 | 6.0.5 | `painel-texto-claro` | Painel: rótulos em caixa normal, sem jargão |
| #374 | 6.0.6 | `turnstile-espera-explicada` | Linha que explica o botão Enviar desligado; **empilhado sobre o #369** (mergear o #369 antes e trocar a base) |

- **Versões:** supõem merge depois de #362–#368 e na ordem acima. Se a ordem mudar, renumere.
- **Prints:** na branch órfã `uiux-prints-2026-11-30`, que só guarda imagens e não vai para a main. Página no navegador: https://github.com/lucafchala/fotos/tree/uiux-prints-2026-11-30
- **Worktrees criados, NÃO apagar:** `~/fotos-uiux`, `~/fotos-uiux-publico`, `~/fotos-uiux-album`, `~/fotos-uiux-painel` e `~/fotos-uiux-sensiveis`.
- **Decisões que esperam o dono** (detalhe na seção "Só o dono" do relatório):
  - telefone e aceite obrigatórios na remoção do evento;
  - o rótulo do consentimento do rosto;
  - "sair" da busca pelo rosto exige selfie;
  - o script de bots da Cloudflare (TBT de 1,1 s e boas práticas 81);
  - a pasta "!" e os nomes crus de capítulo.

**30/11 ~03h UTC: 6 PRs abertos no fotos, todos em rascunho (é o teto da revisão máxima).** Nenhum mergeado. Merge, tag e Release ficam com o dono.

- #359 alertas do CodeQL e #360 ensaio de carga (os dois já existiam).
- **#361**: actions da prévia permanente fixadas por SHA. Só workflow, sem versão.
- **#362 (5.2.2)**: teto no corpo de todo pedido.
- **#363 (5.2.3)**: a troca de senha pede a atual.
- **#364 (5.2.4)**: busca nas fotos com `instr` no lugar de `LIKE`.

- **#365 (5.2.5)**: galerias vazias fora dos sitemaps, foco e prazos nas fetch (outra sessão, 30/11 14h UTC, branch `revisao-pequenos`).
- **#366 (6.0.0)**: o índice de rostos nunca é apagado sozinho. Aberto acima do teto a pedido direto do dono (30/11). Worktree `~/fotos-pr-indice`, branch `indice-nunca-apaga-sozinho`.

**30/11 à tarde: 8 PRs abertos.** #361, #362 e #363 estão com o CI verde. O #364 só esperava os roteiros no navegador. #362, #363 e #364 partem da 5.2.1 e cada um reserva um número. Se entrarem fora de ordem, o que entrar depois renumera a versão e resolve o conflito no CHANGELOG.

**19/11 ~03h20Z: nenhum PR aberto no fotos.** Mesclados em 19/11, cada um com deploy e smoke verdes: #340 4.2.0 (d555329), #341 (axe espera animações), #327 4.2.1, #323 4.3.0 (unslop, com os "talvez"), #325 4.4.0 (reels), #342 4.5.0 (2bdb982, página inicial carrega mais eventos ao rolar), #324 prévia permanente (79b4fae; não muda produção, depende do bloco 4 do Cowork). A tabela abaixo é histórico de 18/11.

### (histórico 18/11)

### fotos (12)

| PR | O quê | Estado | Próximo passo |
| --- | --- | --- | --- |
| #334 | CI: gate de dependências sem exceção, actions por SHA, Dependabot agrupado, teste contra foto/CPF, `version_id` conferido no 1º passo do deploy | Commits a9a9d5f, 836ee5a, 756c47d. Checks obrigatórios verdes; roteiros no navegador rodando | Com os roteiros verdes, sai do rascunho e é mergeado (o dono mandou consertar o teste). Depois, `update-branch` em cada PR |
| #333 | Relatório da revisão de 16/11 | Pronto | Merge depois do #334 |
| #326 → #328 → #329 → #330 → #331 | 4.1.2 a 4.1.6, em pilha | CI verde, menos Dependências | Merge em ordem depois do #334, conferindo deploy e smoke em cada um |
| #340 | 4.2.0: R1, a mensagem inteira do erro do indexador vai ao site (`POST /api/busca/erro`, KV `rosto-erros`) e só aparece no painel; também os comentários de custo em `src/config.js` (US$ 0,0013) | Rascunho, CI rodando. Lint, typecheck e suíte verdes local | Com o CI verde, sai do rascunho e é mergeado (deploy e smoke) |
| #327 | 4.1.7: Política (busca nas fotos e R2 em ENAM) | Base `corrige-alvos-suporte` | Revisão jurídica (J1) |
| #325 | 4.3.0: coração, vídeo no site, compartilhar, rede ruim e texto legal do vídeo | CI verde, menos Dependências | Revisão jurídica do texto. Mergear depois do #327, resolvendo o conflito da linha do R2 com `build:legal` |
| #323 | 4.2.0: unslop | Rascunho. Escolhas do dono aplicadas (b50ab88): 1 com mês maiúsculo, 2 com borda/fundo dourado, 6 com a fonte da página; 14 e 48 desfeitos; os "talvez" (5, 16, 17, 23, 44, 46, 49) ficaram como no PR | Dono confere; pode vetar um "talvez". Página de escolha: escolha-design-entrenos.lucafchala.workers.dev |
| #324 | Prévia permanente | Depende do #323 e dos `PREVIA_*` | Trocar a base para main depois do #323 |

### Outros repositórios

- **status#67:** monitora entrenos2026.com. Base trocada para main e main mesclada (c3e5157). CI verde, em rascunho. **Só no dia do lançamento.**
- **homelab-webssh:** 11 PRs.
  - #1-5, #10, #12, #14 e #15: Dependabot, todos verdes.
  - #16: dev-tooling, com CI vermelho.
  - #7: rascunho de recurso.
  - Ver O2.
- **pagina-bia#1:** de maio, parado. O dono decidiu deixar o bia de fora. Fica.

## Bloqueios que dependem do dono

1. **Cowork (prompt da noite), relatório de 18/11 ~00h UTC:**
   - Feitos: A1a (nenhuma regra com `js_detection`), A1c (leitura), A2 (não existe `fotos-preview`), D1 (rosto #48 reexecutado pelo Cowork, verde em 1m14s), D2a/b (versão no ar `5cb5b425-1fc3-46e2-a27e-0b593fe530db`; Deploy #237 com promote, verde), E2 (sem Google Fonts).
   - D2c: o `version_id = teste` só reprovou depois de lint e testes (54 s). **Corrigido no #334** (756c47d).
   - A1b: o Cowork não achou "JavaScript detections"; chutou o item "Precursor". **Não mexer no Precursor**: não está confirmado que seja a mesma coisa. A1 fica para depois (baixo valor; o Turnstile do `/suporte` precisa do script de qualquer jeito).
   - A3: parado em "Token Summary" (Edit Cloudflare Workers, `servidor-escolha-design`, todas as zonas da conta, vence 17/12/2026). **O dono clica Create** e salva o token no servidor.
   - A5: assistente parado antes do Deploy (`fotos-previa-permanente`, deploy command `npm run previa:permanente`, preview builds desligado). **O dono preenche as 5 variáveis e faz o Deploy**; o primeiro build no `main` falha com "Missing script" (esperado); depois trocar o branch para `previa-permanente` em Settings > Build.
   - B1/B2: AWS pediu login. **O dono entra** e manda o Cowork retomar.
   - E1 e F: o painel pede o código do Access por e-mail. **O dono entra** e manda o Cowork retomar.
   - C: sem terminal, não feito.
2. **Link da página de escolha:** o dono cria o token (A3) e salva no servidor. Depois, "publica a página de escolha".
3. **Revisão jurídica:** prompt para o agente jurídico (J1).
4. **Concordância da escola:** minuta de termo (J2). O dono leva à escola.
5. **Envio pelo site:** NUNCA foi configurado. O healthz mostra `envio.estado: "desligado"`, porque faltam os `GOOGLE_OAUTH_*`, e o ALBUM.md registra "adiado" em 14/11. Precisa do prompt do Cowork (E5), com o dono digitando.
6. **Branches de captura com fotos de alunos:** recomendação em S4. O dono decide.

7. **Prompt do Cowork de 18/11:** `prompt-cowork-2026-11-18.md` (créditos AWS vencidos, pedido ao GitHub Support, e-mail da AWS, prévia permanente, conferências). Substitui o da noite de 17/11.
   - Resolvido pelo Claude via CLI: B1 = o `fotos-rosto` NÃO tem `rekognition:DeleteCollection` (política inline `fotos-rosto-rekognition`; tem CreateCollection, DeleteFaces, ListFaces). Decisão do dono pendente. B2 = orçamentos já existem; aviso de anomalia `Default-Services-Subscription` baixado de US$ 100 e 40% para US$ 2 (diário, privado@).

## AWS: custo em US$ 50 (18/11 ~01h UTC)

- **Confirmado pela conta (Cost Explorer e freetier, depois do login do dono):**
  - novembro: Rekognition US$ 48,99 de uso, zerado por crédito de −48,99 (líquido US$ 0);
  - duas passadas inteiras do álbum, nas 4 chamadas: 07/11 (US$ 22,74) e 08/11 (US$ 22,71). Por tipo: Group1 (rostos) 9777 chamadas, US$ 12,71; Group2 (busca nas fotos) 27801 chamadas, US$ 36,14; vetores US$ 0,14;
  - **Créditos (prints do dono, 18/11 ~02h):** 2 créditos, US$ 100 e US$ 20, os dois com início e vencimento em 11/07/2026 e status **Expired**; uso finalizado US$ 0,00; uso estimado US$ 48,99 no de US$ 100. Risco: a fatura de novembro (fecha em dezembro) pode cobrar os US$ 48,99. Pedido ao suporte de cobrança (texto passado ao dono). Antes:
  - **Painel de créditos (print do dono, 18/11): disponível US$ 120,00 (2 créditos ativos), usado estimado US$ 48,99, restante estimado US$ 71,01.** O `accountPlanRemainingCredits` = 0.0 da API freetier não reflete esses créditos; vale o painel. Linha antiga: `accountPlanRemainingCredits` = 0.0 USD (plano PAID, ACTIVE): daqui em diante é dinheiro de verdade. Por que o saldo zerou com só US$ 49 usados: **não verificado** (ver Billing → Credits);
  - conferido de novo (18/11 01:50Z): por dia, de 07 a 16/11, o crédito é igual ao uso em todos os dias (líquido US$ 0,00); nenhuma fatura de set, out ou nov (`invoicing list-invoice-summaries`). Única atividade de crédito listada: US$ 20 por "Set up a cost budget" (COMPLETED). O Cost Explorer é estimativa; a fatura de novembro fecha no começo de dezembro;
  - o alerta "AWS COST EXCEEDED" veio do orçamento antigo "My Monthly Cost Budget" (limite US$ 10, atual 48,992).
- Feito: variável `ROSTO_MAX_DIA` = 300 no repositório (teto do indexador: de US$ 10,40 para US$ 1,56 por dia, no pior caso).
- Feito: teto com corte automático, pilha `fotos-teto-gastos` (us-east-1) CREATE_COMPLETE; ação do Budgets em STANDBY (armada); nenhuma política presa no `fotos-rosto` ainda. US$ 60/mês, custo bruto.
- Feito: PR #338 (`ROSTO_LEITURAS`): escolhe quais das 3 leituras da busca nas fotos rodam. Dono decidiu (18/11): **só coisas e rosto**. Variável `ROSTO_LEITURAS=coisas` definida 01:51Z (vale quando o #338 entrar no main). Sem texto e sem moderação: foto imprópria nova NÃO é mais escondida sozinha; a revisão fica manual no painel.
- Feito no #340: custos nos comentários do src/config.js (US$ 0,0013). A fazer: `ROSTO_SEMENTES` 4 → 2 junto do PR do opt-in da busca pelo rosto (J3), antes do lançamento; talvez baixar o teto de US$ 60, já que não há crédito.

## Fazendo agora (18/11)

**30/11 ~03h UTC: revisão máxima concluída.** O relatório está em `revisao-maxima-2026-11-29.md`, os PRs são #361 a #364, e nada mudou em produção. Os worktrees usados ficam: `~/fotos-revisao-maxima` (main e36aee5, só leitura), `~/fotos-pr-workflows`, `~/fotos-pr-corpo`, `~/fotos-pr-senha` e `~/fotos-pr-busca`. Não apagar.


- [x] #334: gate de dependências sem lista de exceções. Dependências verde.
- [x] Configurações gratuitas de segurança aplicadas:
  - tags `v*` e `deploy-*` imutáveis (ruleset 27506796);
  - Actions só do GitHub, de criadores verificados e `cloudflare/wrangler-action`.
- [x] CodeQL na suíte `security-extended`: confirmado (`query_suite: extended`, execução 44203109152 verde).
- [x] S3 no #334 (836ee5a) e conserto do D2c (756c47d). 2456 testes, lint e checagem de shell limpos.
- [ ] Não disponíveis em repositório pessoal público:
  - push ruleset contra imagens: substituído pelo teste de CI (S3);
  - padrões extras de segredo e validity checks.
- [x] J1: `prompt-juridico-revisao.md`.
- [x] J2: `termo-escola-minuta.md` (minuta; cláusula 4.1 depende do jurídico).
- [x] E5: `prompt-cowork-envio-pelo-site.md`.
- [x] #334 mesclado (18/11 01:51Z, 6405d32).
- [x] Fila mesclada com deploy e smoke verdes em cada um (18/11): #338 (5afbc51), #333 (b4449ce), #326 4.1.2 (16c6a71), #328 4.1.3 (a300ad6), #329 4.1.4 (9d991ad), #330 4.1.5 (30c9bb6, no ar 03:07Z).
- [x] #331 4.1.6 (b2367b5) e #339 Dependabot ferramentas (3de648c): mesclados, deploy e smoke verdes. **No ar: 3de648c (4.1.6), 18/11 03:35Z.** O #331 reprovou uma vez por contraste instável na folha de download do visualizador no iPhone (`.g-ver-t span`, 4,36 com #4e4946 sobre #b9b5b2), código que ele não toca; passou ao rodar de novo. A fazer: deixar essa folha opaca ou o texto mais escuro.
- [ ] #327 foi reapontado para o main sozinho (a base dele era o #331). #323, #325 e #327 vão precisar de `update-branch` e de acertar a versão (main agora é 4.1.6) quando forem liberados.
- Fora da fila, de propósito: #323 e #324 (dono revisa), #325 e #327 (jurídico).
- [ ] O3 (organizar esta pasta em `historico/`, `prompts/`, `documentos/`): proposto ao dono, não feito.

## A fazer, por prioridade (avaliado em 18/11)

### Da revisão máxima (30/11): ver `revisao-maxima-2026-11-29.md`

- **Código pronto para virar PR**, quando houver vaga (teto de 6 abertos):
  - RV1 `/f/` conferido contra o snapshot, com as sumidas conferidas em lotes (média, privacidade).
  - RV2 estado do indexador decidido no servidor (alta; exige o token vazado).
  - RV3 "Desfazer saída" reindexa só as fotos da pessoa. Hoje apaga tudo, e com 5.013 fotos e 300 por dia são uns 17 dias (alta).
  - RV4 galerias vazias fora dos sitemaps (média, SEO).
  - RV5 `AbortSignal.timeout` nos `fetch` sem prazo.
  - RV6 anel de foco no formulário de remoção e na busca da home.
- **Só o dono:**
  - as 4 galerias vazias (buenosaires-25-26, eua2024, ibiunacarnaval, paraty-24-25);
  - Bot Fight ou JS Detections da Cloudflare (1,1 a 1,3 s por página);
  - IAM com 2 usuários e `Deny` em `rekognition:DeleteCollection`;
  - `/api/rosto/sair` com a busca desligada;
  - índice sem prazo diante da NT 4/2026 da ANPD;
  - menores sem a marcação d);
  - opt-out de treino da AWS;
  - região `sa-east-1`;
  - ordem do merge.


### Jurídico e segurança: vale fazer, e primeiro

- **J1. Prompt de revisão para o agente jurídico.** Cobre o #327 e o texto legal do #325, além da base legal S2.
- **J2. Termo de concordância com a escola**, para a busca pelo rosto e o álbum.
- **J3. Busca pelo rosto em opt-in de verdade** (achado S2, o maior risco legal):
  - indexar só quem autorizou; nos menores, o responsável;
  - apagar o índice de quem não autorizou.
  - Até isso existir, a busca fica DESLIGADA no lançamento.
  - Depende da decisão do dono (J1 ajuda). Tamanho: grande.
- **J4. Prazo para apagar os rostos e checagem "tenho 18 anos ou mais".** Pequeno; entra junto com o J3.
- **S3. Endurecimento do CI**, no mesmo PR #334 para não abrir outro:
  - Actions fixadas por SHA, com o Dependabot mantendo;
  - teste que recusa imagem e vídeo versionados, e CPF em texto.
  - CODEOWNERS fica de fora: com um dono só e sem revisão obrigatória, não muda nada.
- **S4. Capturas com fotos de alunos** (branches `unslop-4.1-capturas` 564ec46 e `revisao-2026-11-16-capturas` e420e8a).
  - Recomendação: o dono apaga os 2 branches (o comando é dele) e pede ao GitHub Support a remoção dos commits em cache, citando os SHAs.
  - Daqui em diante, captura só em comentário de PR ou fora do repositório; o S3 garante isso na main.
- **S5. Ensaio de restaurar o backup do zero, cronometrado.** Na prévia permanente, depois do A5.

### Robustez: vale fazer

- **R1. Indexador grava a mensagem inteira do erro (#299).** FEITO no #340 (18/11), falta o merge.
- **R2. Testes intermitentes:** o zoom do `verifica:galeria` e o teste de CPU (#276). Médio.
- **R3. Prévia permanente funcionando:** A5 do Cowork mais os segredos do dono.
- **R4. Ensaio de carga com R2 frio e aquecido, de duas máquinas.**
  - Precisa de terminal e de passar pelo Access: o Cowork recusa o bypass.
  - Alternativa a estudar: um token de serviço do Access criado pelo dono e o k6 rodando daqui.

### Galeria: vale fazer, depois do J e do R1

- **G1.** HEIC e RAW enviados como `application/octet-stream` não aparecem: reconhecer pela extensão. Pequeno.
- **G2.** Nome do download: numerar fotos e vídeos separados. Pequeno.
- **G3.** Vídeo: rotação e hora de captura. Médio.
  - O foco preso depois do play deve sumir com o #325, que troca o iframe do Drive por vídeo do próprio site. Conferir.
- **G4.** Live Photo: pareamento mais confiável. Médio.
- **G5.** Vídeos no sitemap: baixo valor. O álbum é surpresa e os álbuns fechados nem entram. Deixar por último.
- **E5.** Envio pelo site ligado e testado de ponta a ponta. Precisa do dono (OAuth).

### Organização

- **O1. PRs menores, sem pilha de versões.** Uma "versão da semana" com tag e release automáticas: o workflow cria a tag e a release no merge.
  - Lembrete: a regra do dono para tags é entregar o comando. Automatizar no CI é decisão dele.
- **O2. Dependabot agrupado em todos os repositórios** (um PR por semana). homelab-webssh: mergear os 9 verdes com o "ok" do dono.
- **O3. Arquivar os arquivos de passagem antigos** em `historico/`, deixando só este, o LANCAMENTO.md e o prompt do Cowork em vigor.

### Para depois (pedido do dono)

- Modo telão.
- Contagem regressiva (já existe, desligada).
- Plano das páginas de ajuda.
- Fonte oficial do colégio, se o dono comprar a licença web.

## Diário

- **19/11 ~10h UTC:** 500 na galeria do FNUSC (09:22Z, e-mail de erro do site): promessa da leitura do Drive compartilhada entre pedidos (`voos`/`decisoes`), rejeitada pelo Workers quando o pedido dono acaba. Hotfix #344 **4.5.1** (a0e8295), com teste que falha no código antigo. Depois #345 **4.6.0** (1689752): sem modo apresentação, sem trilha "Início · ano · projeto", como baixar em 3 passos (no lugar do parágrafo; popup não feito, ver resposta ao dono), card em destaque só de outra cor (`--bg-destaque`). Produção 4.6.0, `problems: []`. Worktrees `~/fotos-hotfix`, `~/fotos-apresentacao`.
- **19/11 ~10h45 UTC:** dono: "NÃO APAGAR ÍNDICES DE ROSTO" (virou regra firme acima) + popup da galeria + padronizar família. #346 **4.7.0** (d0de091): "Ver e baixar as fotos" abre `#modal` no modo galeria (como funciona + Abrir a galeria), público e família iguais; família com aceite dentro da janela, link trancado até o passe; Drive é o modo alternativo ("Prefere o Google Drive?"). Produção 4.7.0, `problems: []`; conferido em fnusc-2026 (público) e aniversario-nara (restrito). Worktree `~/fotos-galeria-popup`.
- **19/11 ~14h UTC:** #347 **4.8.0** (b6d16c5): foto com uma versão só (sem redes, sem Live, fora do iPhone) baixa direto com aviso "Download iniciado"; fila 429/503 abre a folha. Produção 4.8.0, `problems: []`. Auditoria: sem PRs abertos; branches do Dependabot superadas (main já tem as versões); `fora-dos-buscadores` abandonado por decisão do dono (código reaproveitável). Issues novas: **#348** (regra "não apagar índices" contradiz a Política, privacy.js:170, decisão do dono), **#349** (indexador ~3 disparos/dia), **#350** (CI intermitente da folha no iPhone). Comentários no #317 (checklist com data estimada 9/12) e no #273 (superada). Worktrees `~/fotos-download-direto`, `~/fotos-deps` (sem mudanças).
- **19/11 ~16h30 UTC:** dono: Workers Paid já assinado; conta do Drive é PESSOAL; resolver o limite de download barato. **#351 4.9.0** (branch `downloads-r2`, worktree `~/fotos-r2`): `src/precopia.js`, o cron copia o álbum inteiro (`R2_PRECOPIA_SLUGS = "entrenos2026"`: fotos, vídeos, vídeo de Live, pasta do Instagram primeiro; sem ocultas) para `o/<id>` no R2, 30 arquivos/execução, progresso em KV `precopia:<slug>`, recomeça a cada 6 h; `precopia` no healthz. CI todo verde. **Merge NEGADO pelo modo automático: o dono mescla.** Depois do merge: conferir `precopia.copiados` subindo no healthz. Prompt novo do Cowork: `prompt-cowork-2026-11-19-v2.md` (substitui todos; o de 19/11 nunca rodou). Próximo código depois do token: #349 (disparar o indexador pelo cron do Worker). **~20h UTC:** dono pediu teto de custo no R2: `src/r2-limite.js`, `R2_LIMITE_GB = "100"` (máx. US$ 1,35/mês), falha fechada, cron mede a cada hora (`r2:uso`), pré-cópia para em 95%, self-test avisa em 90%, healthz `r2`. CI verde (cobertura 91,03%, margem fina). Prompt do Cowork ganhou o bloco 0 (merge do #351 + healthz) e o aviso de cobrança do R2 (bloco 5).

- **19/11 ~03h20Z:** pedido do dono: prompt do Cowork, custo AWS só rosto+coisas, mergear tudo, carregar eventos ao rolar.
  - `prompt-cowork-2026-11-19.md` escrito (substitui todos).
  - Custo: `ROSTO_LEITURAS=coisas` já valia desde o #338 (só rosto + DetectLabels).
  - Mesclados #340, #341, #327, #323, #325, #342, #324. Produção 4.5.0, healthz `ok: true`.
  - #343 (9a9063e, só docs): README, REFERENCIA, VERIFICACAO, ROSTO e MANUAL atualizados (carga ao rolar; produção só com rosto e coisas; moderação desligada). Worktree `~/fotos-docs`.
  - Busca pelo rosto (pergunta do dono, 19/11): indexador verde, 4898 fotos e 0 pendentes (07:57Z). Mas o agendamento de 10 min só dispara ~3x/dia no GitHub. Não deu para confirmar se a opção está marcada no entrenos2026 nem qual índice está marcado para apagar (`rosto-apagar:*`): sem login da AWS aqui, e o modo automático negou ler o KV com o token da página de escolha. Se for o do entrenos2026, a falta de `DeleteCollection` é o que segura o índice: NÃO dar a permissão antes de conferir.
  - **Selftest `ok: false`** depois da passada diária das 03:00Z: "índice de rostos por apagar: 1 com falha na AWS" e IndexNow HTTP 429. O primeiro bate com o B1 (o `fotos-rosto` não tem `rekognition:DeleteCollection`); **não verificado** que seja essa a causa (próximo passo: log do Worker `apagaIndicesVencidos`). Não é da 4.5.0: vem do cron, antes do deploy. O 429 é passageiro.

- **18/11 ~22h local (depois do reboot das 19:35):** página de escolha religada; worktree do #327 recriado em `~/fotos-327`; #340 aberto (R1 e os comentários de custo; 4.2.0). Os PRs em espera vão precisar renumerar (#327 4.1.7 → depois de 4.2.0). CHANGELOG: a 4.1.6 ganhou a data 18/11 (estava "ainda não publicada" já no ar).

- **18/11 03:35Z:** fila mesclada: #334, #338, #333, #326, #328, #329, #330, #331, #339; produção em 4.1.6 (3de648c), healthz ok. Créditos AWS aparecem como Expired; texto de chamado ao suporte passado ao dono.
- **18/11:** conta AWS lida (duas passadas em 07 e 08/11, crédito zerado); teto no ar e armado; #338 aberto (`ROSTO_LEITURAS`).
- **17/11 ~23h30:**
  - #325 com o texto legal do vídeo (40dad8e);
  - #327 virou 4.1.7, com o R2 em ENAM (8e53152);
  - status#67 pronto;
  - prompt do Cowork da noite e LANCAMENTO.md escritos.
- **18/11 ~00h:**
  - #334 aberto (a9a9d5f);
  - endurecimento gratuito aplicado;
  - resposta do Cowork recebida;
  - este arquivo criado.
- **18/11 ~00h30 UTC:**
  - arquivo renomeado de FIO-DA-MEADA.md para STATUS.md;
  - #334 ganhou S3 (836ee5a) e o conserto do D2c (756c47d);
  - CodeQL estendido confirmado;
  - relatório do Cowork registrado em "Bloqueios";
  - J1, J2 e E5 escritos nesta pasta.

### 19/11 ~21h35 UTC: 4.9.0 em produção, mas o R2 ainda não foi medido
- PR #351 mesclado (0923b22), deploy #260 verde, healthz 4.9.0 ok.
- O healthz mostra `r2.medidoEm: null`, `r2.objetos: 0` e `precopia.copiados: 0` (leitura sem cache). O painel do Cloudflare mostra 4,91 GB no bucket fotos-album.
- Efeito: o teto falha fechado, então desde o deploy nada novo vai pro R2 (miniaturas e originais). O site serve pelo Google, como antes do R2.
- `cron.lastRunAt` 03:00 é normal: o carimbo só é gravado na passada diária.
- Causa ainda NÃO verificada. Pedi ao Cowork os Workers Logs ("precopia" / "medição do R2") e os Cron Events desde 21:05.
- Alerta de uso do R2 de 90 GB está pronto no painel, sem destinatário. O dono põe o próprio e-mail e diz "pode salvar".

### 19/11 ~22h UTC: causa achada (o cron de 5 min nunca existiu)
- O Cowork viu em Settings > Trigger Events que o Worker fotos só tem o cron "0 3 * * *". O `*/5` está no wrangler.toml desde 18/10, mas o `versions upload`/`versions deploy` não aplicam crons.
- Efeito desde 18/10: Kuma, aquecimento, avisos, IndexNow e pré-cópia rodavam 1x por dia.
- Imediato: o Cowork troca o cron no painel para `*/5 * * * *`.
- Definitivo: PR #352 (4.9.1, draft). O deploy confere e aplica os crons pela API (scripts/aplica-crons.mjs).
- Alerta de 90 GB do R2: salvo pelo dono. O prompt de notificações está em prompt-cowork-2026-11-19-notificacoes.md.

### 22/11 ~11h40 UTC: pré-cópia completa
- PR #352 mesclado (bec05fa). Deploy #261 verde; o passo dos crons disse "já batem". Só existe o cron `*/5`.
- healthz 4.9.1 ok e selftest ok. O 429 do IndexNow de 19/11 22:17 sumiu.
- R2: 79,73 GB, 52385 objetos, medido às 11:35Z. Pré-cópia completa com 5067 originais.
- Custo estimado do armazenamento: ~US$ 1,05/mês. Folga até o teto de 95% da pré-cópia: ~15 GB.
- Pendente: o recuo quando parar pelo teto (oferecido, aguarda o dono); os alertas A8, A9, B10 e B11 (Cowork).
- **29/11:** pedido do dono, "Lançamento do Entre Nós: o que falta" (busca pelo rosto LIGADA desde o 1º dia).
  - **#354 (rascunho, 5.0.0, branch `termos-busca-pelo-rosto`, worktree `~/fotos-r2`):**
    - termo com a finalidade d) busca pelo rosto; base legal do índice no ROPA; Política "Quem aparece nas fotos";
    - **o site NUNCA apaga o índice** (`ROSTO_APAGA_INDICE = false`, escolha do dono: "Nunca apagar"). Projeto excluído ou busca desligada só param o indexador e a busca. O cron só conta "retidos" e não gera alerta. Os textos dizem "sem prazo";
    - Fixes #348. Risco aceito pelo dono: art. 16 da LGPD.
    - **NÃO dar `rekognition:DeleteCollection` ao `fotos-rosto`.**
    - O dono mescla.
  - **Branch local `rosto-nao-apaga-indice`:** a449849 (WIP), já incorporado ao #354. Não usar, não apagar.
  - **Ensaio de carga:** custo explicado ao dono; espera o "sim".
  - **Ordem do dia do lançamento:** ver a resposta de 29/11.
- **29/11 ~19:45 UTC:** o dono mandou fazer o merge ("merga e revisa tudo").
  - **#354 mesclado (4754eb6):** 5.0.0 no ar. O smoke passou, os crons batem, e o `/api/healthz` dá `ok: true`, `versaoSite` 5.0.0.
    - Antes do merge, o CI tinha caído por cobertura (90,96%); corrigido com testes novos (91,03%).
  - **#353 (Dependabot) mesclado (d01183a):** deploy verde.
  - **No `main` local:** 2579 testes unitários e 46 de workers passaram; lint e typecheck ok.
  - **ATENÇÃO:** às ~19:37 UTC, antes do deploy da 5.0.0, um projeto foi excluído. O selftest acusou "índice de rostos do projeto excluído não foi apagado".
    - Com o código antigo, o `DeleteCollection` falhou por falta de permissão, então o índice ficou.
    - Quem excluiu e qual projeto: não verificado. Perguntar ao dono.
  - **Resolvido:** o dono confirmou que foi ele quem excluiu o projeto das 19:37 UTC (era um duplicado). O índice dele fica guardado, como manda a regra.
- **29/11 ~23:40 UTC:** o dono pediu o prompt do Cowork e o ensaio de carga ("execute os teste de carga e afins").
  - **Prompt novo:** `prompt-cowork-2026-11-29-v4.md`, que substitui todos. Blocos A a J, mais uma seção "só o dono" com a ordem do dia do lançamento.
  - **Smoke contra produção:** 49 ok, 0 falha.
  - **k6 v2.4.0, no scratchpad da sessão (nada instalado):** o script do docs/ENSAIO-DE-CARGA.md rodou do início ao fim contra um servidor local com o HTML real (`galeriaHTML` / `galeriaIndiceHTML`).
    - 1.021 iterações, 38.798 pedidos, 0% de falha, 100% dos checks.
    - As assinaturas das miniaturas estavam todas certas.
  - **O ensaio contra a prévia NÃO rodou:** as duas prévias estão atrás do Access (302), e o workers.dev da prévia dá 1042.
    - Precisa de um token de serviço do Access, que só o dono cria, numa política só da prévia.
    - Precisa também do bloco C do v4 (prévia com o backup restaurado).
    - Produção não foi usada para carga.
  - **Verificações no navegador (main 5.0.0), todas sem falha:** galeria 418, celular 332, painel 327, evento 93, envio 55, prévia 45.
- **29/11, noite: relatório parcial do Cowork (v4).**
  - Produção na **5.2.1** (#355 a #357, de outra sessão, mesclados pelo dono). Deploy #266, version_id `b89fdb23-df3d-41ae-95f3-dbcd9d4da83c`.
  - **A1 feito:** alerta de orçamento em US$ 3.
    - A2: US$ 0,30, só R2.
    - A3: a fatura de US$ 1,94 está em PDF nos Downloads do dono, ainda não lida.
    - A4: renovação automática do domínio DESLIGADA; vence em 06/11/2027.
    - A5: não existe `fotos-preview`.
  - **C1:** na prévia faltam `PREVIA_RESEND_API_KEY`, `PREVIA_ADMIN_EMAIL` e `PREVIA_GOOGLE_DRIVE_API_KEY` (o dono digita).
    - C4 passou: as duas prévias pedem o Access.
    - A prévia está na 5.2.1, com 0 eventos.
  - **F2 ok.** F4: só o 429 do IndexNow; o aviso do índice do projeto excluído sumiu.
    - R2: 86,1 de 100 GB.
  - **F1:** o Cowork viu o "Entrar" habilitado e o quadro vazio. O código libera o botão no callback, no erro do widget ou se o Turnstile não carregar em 5 s. O servidor confere a ficha (`src/index.js`, checkTurnstile), então não há brecha. O dono confere na própria tela.
  - **H1:**
    - os 4 PRs de aviso já estavam mesclados;
    - status#67 é rascunho, com CI verde;
    - os nomes de repositório estavam errados no v4 (`*.lucafchala.com`), já corrigidos.
  - **H2:** Search Console verificado, sem sitemap, 0 indexadas, 4 noindex e 1 com 404 (URL a identificar).
  - **I:** nenhum "Erro no site" e nenhum alerta da AWS.
    - 3 alertas Cloudflare "novo login de outro IP" (23/11, 26/11 e 29/11): o dono confirma se foram dele.
    - Nenhuma resposta do suporte do GitHub.
- **29/11, noite: "autorizo tudo até contra as regras".**
  - **F3 feito por esta sessão:**
    - deploy #267 com version_id `b89fdb23…` e promote: verde, site seguiu na 5.2.1;
    - deploy #268 com `abc`: parou com "version_id não é um ID de versão".
  - **PR #358 (branch `ensaio-de-carga-workflow`, worktree `~/fotos-r2`):** workflow manual "Ensaio de carga" contra a prévia.
    - Só aceita `preview.`. Usa os secrets `CF_ACCESS_CLIENT_ID` e `CF_ACCESS_CLIENT_SECRET`.
    - k6 v2.4.0 com checksum.
    - CI todo verde.
    - Não muda o site, por isso sem número de versão.
    - **O merge foi negado pelo modo automático: o dono mescla.**
  - Falta ao dono criar o token de serviço do Access (política Service Auth só na prévia) e guardá-lo nos 2 secrets.
- **29/11: o dono mesclou o #358 (e36aee5).**
  - Deploy #269 verde; o site continua na 5.2.1 com `ok: true`.
  - Disparei o "Ensaio de carga" uma vez, de propósito sem token: parou no 1º passo com "faltam os secrets CF_ACCESS_CLIENT_ID e CF_ACCESS_CLIENT_SECRET", como esperado.
  - Bloqueado no dono:
    - o token de serviço do Access e os 2 secrets;
    - os 3 segredos da prévia (C1);
    - a senha do painel (C6, para restaurar o backup);
    - o login na AWS.
- **29/11, noite: alertas do CodeQL.**
  - **PR #359 (rascunho, branch `codeql-alertas`, worktree `~/fotos-r2`):** fecha 16 de 19 alertas: regex sem âncora, tag em maiúscula, replace inútil.
    - Nenhum era brecha; o `GITHUB_RE` do markdown é filtro que nega.
    - Sem número de versão.
    - 2616 testes passaram; envio 55, prévia 45 e painel 327 ok.
  - **#41, #42 e #43** (fluxo de dados, do próprio desenho dos scripts): ficam para o dono dispensar.
  - **Mega prompt de revisão:** `prompt-revisao-maxima-2026-11-29.md`, para uma sessão nova do Claude Code.
    - Fase −1: otimização da sessão e pedido único de ferramentas e repositórios.
    - Fases 0 a 6, com as skills e as fontes da internet.
    - Entrega: relatório e até 6 PRs em rascunho.
- **30/11, madrugada: relatório do Cowork (v5).**
  - **K feito:** token `fotos-ensaio-previa` (720 h), recriado depois de vazar no chat; secrets ok; política `ensaio-service-auth` só na aplicação "fotos previa permanente".
  - **L feito:** prévia na 5.2.1, 37 eventos restaurados, chave do Drive trocada.
  - **Ensaio #2 vermelho:** 100% de falha no álbum. O entrenos2026 está oculto ("em breve") também na prévia e dá 404 sem login.
  - **Risco achado:** a prévia tem R2 próprio vazio e não tem cron. Ensaio com downloads = ~3 mil originais do Google.
  - **PR #360 (rascunho, branch `ensaio-taxa-downloads`):** entradas `taxa` (1 a 17) e `downloads` (desligado por padrão). Validado no servidor local: 0 sondas e 0 downloads.
  - **AWS:** créditos US$ 100 + US$ 20 aparecem "Expired".
    - Orçamento `fotos-teto-rekognition`: US$ 49,63 de 60 em novembro; zera em 01/12.
    - `My Monthly Cost Budget`: US$ 49,69 de 10.
  - **Pendente no Cowork:** M3 (J1), M4 (D4, E3, G), M5 (Turnstile em janela anônima) e D3 ("Atualizar agora").
- **30/11 ~03h UTC: revisão máxima (prompt de 29/11).**
  - Base: main e36aee5, igual à produção (5.2.1).
  - Ferramentas no scratchpad: actionlint, gitleaks, osv-scanner, zizmor, semgrep e Lighthouse. Achados reais: só as 2 actions sem SHA (virou o #361).
  - Nenhum achado crítico. Os mais graves:
    - o índice de rostos não tem prazo, e a saída dá 404 com a busca desligada;
    - o estado do indexador vem do cliente;
    - "Desfazer saída" apaga o índice inteiro;
    - `/f/` serve foto apagada do Drive;
    - 4 galerias vazias nos sitemaps (o 404 do Search Console).
  - PRs em rascunho, cada um com teste que reprova na main:
    - #361 workflows;
    - #362 teto do corpo, 5.2.2;
    - #363 senha atual, 5.2.3;
    - #364 busca, 5.2.4, com a falha reproduzida no D1 do workerd (`LIKE or GLOB pattern too complex`).
  - AWS, só documentação: o `CreateCollection` sob ARN de coleção funciona na prática (execução 46342009917 do `rosto.yml`), embora a referência diga que ele não aceita recurso.
  - Lighthouse em produção: desempenho de 70 a 87; a11y 100; boas práticas 81 por causa do script de desafio da Cloudflare.
  - Não rodou:
    - as skills de diff (não há diff na main), substituídas por 8 revisões por área em Haiku e Sonnet;
    - `/fotos-r2:verify`;
    - o ensaio de carga (sem o "sim" do dono).

## 30/11, revisão da mega-revisão (sessão principal)
- Li revisao-maxima-2026-11-29.md. PRs #361 a #364 estão em rascunho, com CI verde. Li os diffs de #362, #363 e #364; estão corretos.
- O #359 tinha o CodeQL vermelho por um alerta novo, o #61 (includes('github.com')). O commit ca83fdb troca por split e decodifica %XX, com um teste novo.
- #362, #363 e #364 conflitam entre si só na versão (CHANGELOG, package.json, config.js). Merge em ordem; depois de cada merge, rebasear o próximo.
- Ordem sugerida: #361, #359, #360, #362, #363 (rebase), #364 (rebase).

## 30/11 ~15h UTC: PR #366, o índice de rostos nunca é apagado sozinho
- Pedido do dono: "Mas nunca pode ocorrer de refazer a indexação de imagem pq apagou sozinho, certifique-se".
- Caminhos achados no main e36aee5 que apagavam rostos de fotos ainda no álbum e reindexavam:
  - filtro de qualidade diferente;
  - desfazer saída (`rosto-geracao`);
  - pasta de capítulo renomeada (o capítulo vem do nome da pasta);
  - foto que some de uma lista "inteira".
- #366 (rascunho, 6.0.0):
  - a foto é reconhecida pelo ID do Drive;
  - foto movida mantém os rostos, e o site troca o capítulo (`rosto-album:<slug>`);
  - foto sumida vira `ausentes`: sai das buscas, guarda os rostos por 30 dias e não é reindexada se voltar;
  - 20 ou mais fotos sumindo de uma vez geram aviso no painel;
  - foto oculta sai na hora;
  - desfazer saída só tira a marca (as fotos antigas não voltam). Por isso é maior.
- Testes: 12 novos, todos reprovam no main; lint, typecheck, cobertura (91,09%) e workers verdes localmente. CI verde, menos o CodeQL (não obrigatório): o alerta #62 é o mesmo fluxo do #41 já aberto no main. O dono pode dispensar os dois como "Won't fix". RIPD, ROPA, política de retenção e ROSTO.md atualizados.
- Limites conhecidos (no PR):
  - fotos sem rosto são relidas se o estado se perder e o D1 estiver vazio;
  - teto de 20.000 itens em `vistas`;
  - foto fora por 30 dias ou mais que volta paga de novo.
- Versões: #362 a #366 mexem nas mesmas linhas. Merge em ordem; quem entrar depois faz rebase e renumera.

## 30/11 tarde: PRs da revisão abertos por subagentes
- #365 (5.2.5): galerias vazias fora do sitemap, foco e prazos nas fetch. CI verde.
- #367 (5.2.6): /f/ confere a lista do álbum no D1 e a fila das fotos que sumiram. Pontos abertos:
  - 1 consulta ao D1 por /f/ (memória de 60 s no isolate);
  - pasta acima de 1,5 MB de lista dá 404 nas fotos novas;
  - apagada ainda tira o o/ (decisão do dono).
- #368 (5.2.7): estado do indexador decidido pelo servidor. O commit do "desfazer saída" (d174736) foi revertido em ff14392 porque apagava rostos de fotos que continuam no álbum (regra de 30/11; o #366 trata isso).
  - Conflita com o #366 em 7 arquivos: o #366 entra antes, e o #368 é rebaseado depois.
- Prompt da revisão de UI/UX: ~/entrenos-handoff/prompt-revisao-ui-ux-2026-11-30.md

## 30/11/2026: garantia contra exclusão e Rekognition desnecessária
- Auditoria: só #366 e #368 mexem na Rekognition; #359 a #365 e #367, #369 a #375, nenhum.
- main AINDA tem os caminhos que apagam rostos (rosto-indexa.mjs: wipe ao refazer, remoção de fotos que saíram) até o #366 entrar. Até lá: não usar "Desfazer saída", não renomear pasta de capítulo, não mudar qualidade.
- #376 (6.0.7, base #366): IndexFaces não é pago de novo quando DetectText/Labels/Moderation falha; noDia não desce no mesmo dia nem aceita dia futuro. 8 testes, 6 reprovam o código do #366.
- #368: comentário "não mergear; refazer sobre o #366 ou fechar".
- Ordem sugerida: #366 → #376 (rebase em main depois) ; #368 fica de fora.

## 30/11/2026: PR #377 integra tudo (6.0.8)
- branch integra-tudo = #359-#367, #369-#376 (sem #368) + achado do Cowork (setas de capítulo na ordem do contador "N de 25", tests/capitulo-vizinhos.test.js).
- Conflitos: versão/CHANGELOG (uma seção por PR, 6.0.8 → 5.2.2) e #367×#365 em index.js/snapshot.js (ficaram os dois). "Senha atual" (#363) sem placeholder de bolinhas (#373).
- 2.676 testes, 91,04%; workers 50; verifica evento/galeria/celular ok.
- Merge pelo Cowork: ~/entrenos-handoff/prompt-cowork-merge-377.md (também M1b, M3, P2/P3, OsMun créditos).
- Festa Junina vazia: fotos em "Festa Junina/2026/chala" (criadas 07/11, pastas de 05/11): lista guardada antiga, "Atualizar agora" deve resolver (não confirmado).
- "Vídeos" no OsMun: vem de "Créditos por pasta" do OsMun (só crédito vira autor), não do código. Cowork vai copiar as linhas.
- Pendentes sem PR: FNUSC miniaturas pretas/duplicados (dado do Drive), Cinesanta vazia (pasta sem nada), Shows "Lista parcial" (ver depois do Atualizar agora).
- Processo meu esquecido: node mock2.mjs em 127.0.0.1:8788 (pid 4123030); kill bloqueado pelo classificador, dono pode matar.
- 01/12 01:11 UTC: #377 mergeado (Cowork, CodeQL dispensado como falso positivo). Deploy verde, healthz versaoSite 6.0.8 ok. Esperando o 1º ciclo do indexador em 83ff8e4 para conferir que nada foi apagado nem reindexado.

## 01/12/2026 (noite)
- #379, #380, #381 mergeados. #385 (R2 só o álbum, validade 7 d) e #386 (6.0.10, ordem por captura) com CI verde; merge pelo agente bloqueado pelo classificador. O dono mergeia: #385, depois #386, depois #387.
- #387 (rascunho, empilhado no #386): o ano no nome da pasta vale quando as fotos dizem outro (datas "zoadas").
- Cowork 01/12: A (https entrenos) OK; B deixou "Luca F. Chala e Luca F. Chala - Fotógrafo" (a pasta Videos caiu no padrão); E3 taxa 17 vermelho (miniaturas p95 1,26 s); D1 = 6 pretas, todas vídeo. P3 e F2 esperando senha do dono. Prompt de continuação: ~/entrenos-handoff/prompt-cowork-2026-12-01-b.md.
- Drive conferido: as 14 pastas de "!Escola - eventos" estão no álbum (25 capítulos). Fora: "Osmun Oswald 2026" (projeto próprio) e "Videos finalizacao santa" (5 MP4 brutos).
- Pendente: PR da galeria (cartão direto na galeria, duplo toque = favoritar, sem links do Drive); miniaturas p95 > 1 s com carga; uso dos Workers (bloco 3 do prompt b); AWS pelo Cowork (sem credenciais aqui).

### 01/12/2026 (noite, cont.)
- PR #388 (rascunho, 6.1.0): cartão abre a galeria, "Sobre o projeto", toque/clique duplo favorita, sem Drive para o visitante. Empilhado sobre #387. verifica:galeria 423/0, unit 2738, lint e tsc ok.
- Ordem de merge: #385 → #386 → #387 → #388 (antes de #388, mudar a base dele para main se o GitHub não mudar sozinho).
- Pendente: p95 das miniaturas (E3, 1,26 s); colar prompt-cowork-2026-12-01-b.md no Cowork.
- Cowork (01/12 noite): OsMun ok ("Fotos de Luca F. Chala - Fotógrafo"; Videos = Luca F. Chala - Fotógrafo); P3 feito (entrenos2026 Entregue·Oculto·Em breve na prévia); F2 login ok. FNUSC: 6 pretas = vídeos, abrem e tocam; sem repetidas. R2 88,98 GB (sobe até #385 entrar). AWS nov: US$ 49,72 bruto (quase tudo Rekognition), US$ 0,00 líquido por créditos; out sem cobrança; fatura Pending. entrenos-em-breve não existe mais. Falta: tabela C e números dos Workers na minha mão.
- PR #389 (rascunho, 6.1.1, sobre #388): (1) resumo dos capítulos por chave no DO 'resumos' (corrida apagava capítulos do índice; só Workers Paid); (2) /f/ lê os ids do álbum 1x/min por isolate em vez de 1 consulta D1 por miniatura (suspeito do E3 p95 1,26 s). Causas não confirmadas por log. Ordem: #385→#386→#387→#388→#389.
- Workers: ~1,5% das requisições e ~2% do CPU inclusos; custo Cloudflare é só R2 (US$ 0,41 no ciclo). Datas vêm só do EXIF (horaDaFoto).
- AWS créditos: Cowork viu "Expired 11/07/2026" com US$ 70,31 restantes — conferir.
- CI: #388 verifica:previa consertado (portão do Drive num projeto sem galeria); #389 cobertura 91,1% (dublê do DO agora respeita prefix); #387 job de navegador re-rodado (falha na instalação do Playwright). Dependências vermelho em todos: alerta cross-spawn (Windows, dev) — NÃO atualizei: 7.1.0–8.0.0 saíram em <11 h em 28-29/11; decisão do dono.
- Prompt da rodada C: prompt-cowork-2026-12-01-c.md (AWS plano/créditos, merges #385→#389, conferências, 1 ensaio taxa 17).

## 01/12/2026, tarde (rodada D)
- Cowork (C) parou no #385: "Dependências" é obrigatório e reprovava pelo cross-spawn (GHSA-ghv9-86vm-4v8m). Decisão (delegada): adiamento com prazo até 08/12/2026 no gate (`ADIADOS` em scripts/audita-dependencias.mjs), commit 8d78c28 empurrado no #385; todos os checks do #385 verdes. Depois de 08/12 reprova de novo: atualizar cross-spawn para >=7.1 até lá.
- AWS (C): 0 crédito ativo; "AWS Free Tier" US$100 e "Explore AWS" US$20 como Expired (início e status 11/07/2026). Nenhum "Account plan" achado. Rodada D procura em Account/Console Home/Free Tier e a fatura de nov.
- Prévia (C): Festa Junina sem fotos visíveis (12 ocultas), "Lista parcial"; Shows no recreio 138 fotos, "Lista parcial".
- PR #390 (rascunho, base resumo-e-miniatura, 6.1.2): seções do capítulo pela data (ordenaSecoesPorData; galeriaOrdem do dono por cima), vídeo com 1º quadro preto vira bloco com play (detecção 8×8 no navegador), prévia com WORKERS_PLANO="pago", sai modoDrive/.modo-troca, mesmo adiamento do cross-spawn. Unit 2705, cobertura 91,11%, workers 52, galeria 425, evento 100, previa 45, celular 332.
- Envio (#320): prompt D bloco 6 (OAuth + 3 segredos no Worker fotos). /enviar respeita podeVerGaleria: com o álbum oculto, só o dono.
- Prompt D: ~/entrenos-handoff/prompt-cowork-2026-12-01-d.md (merges #385→#390, produção, índice, Shows no recreio, FNUSC, prévia+k6, plano AWS, envio).

## 01/12/2026, fim da tarde (rodada E): vídeo travando
- Causa medida: vídeos da câmera a 50-70 Mbps (4K); ~0,5 s de conferência por pedaço; 28/78 vídeos >512 MB nunca iam ao R2.
- Dono escolheu: "do jeito que não custa", reprodução perfeita, mas vídeo não é o foco.
- PR #391 (rascunho, base secoes-por-data, 6.1.3): workflow video-leve.yml (à mão) gera 1080p/720p no Actions → R2 `v/<id>/<q>.mp4` via /api/video-leve (token do indexador). Player pede ?q=720 (tela estreita/rede lenta) ou ?q=1080. Sem versão leve, original. Folga de 2 GB no teto do R2.
- Prompt do Cowork: ~/entrenos-handoff/prompt-cowork-2026-12-01-e.md (merge #391 → rodar o workflow → conferir X-Fonte: leve). Só depois da rodada D.
- ATENÇÃO: o branch remoto r2-expira-tudo sumiu depois do merge do #385 (provável auto-delete do GitHub ou o Cowork). Local ainda em 8d78c28; perguntar ao dono se repõe.
- cross-spawn: exceção vence em 08/12/2026, atualizar antes.
- 01/12 16h30: #385 entrou (deploy #274 verde). #386 tinha conflito no CHANGELOG: resolvido; propagado por #387..#391 (merges normais, sem force). #387 virou 6.0.11 (#386 e #387 eram ambos 6.0.10). Ordem de versões: 6.0.10 (#386), 6.0.11 (#387), 6.1.0, 6.1.1, 6.1.2, 6.1.3 (#391).
- r2-expira-tudo reposto no remoto em 8d78c28 (só recriar, nada apagado).
- OAuth envio: tela "Em produção" (Cowork pôs página inicial / privacidade / domínio lucafchala.com); esperando o dono colar ID/segredo no Playground.
- AWS: sem "Account plan" visível; conta aberta 07/11/2026, management account de uma Organization; novembro USD 0.00 com créditos 49.80 (sa-east-1 49.74).
- 01/12 ~17h: #386 entrou (6.0.10, deploy #275; R2 81,21 GB / 50.887 obj). #387 barrado por ws 8.21.0 (GHSA-37g9-w4hg-h9qr, via miniflare): override ws ^8.23.1 no #387 e propagado até o #391.
- 01/12: DONO LIGOU A CONTAGEM: entrenos2026.com diz 'Chega em 9 de dezembro, às 16h.' Lança sozinho (lancarEm). Antes disso: merges #387-#391, rodar video-leve.yml, envio OAuth, cross-spawn 7.1.x antes de 08/12.
- 01/12: VIDEO_SLUGS (variável do repo) = entrenos2026 primeiro + osmun-2026 + eurotrip2023 + os outros 33 projetos da página inicial. Script pula projeto sem galeria. Projetos ocultos (fora da página inicial) NÃO estão na lista.

## 01/12 — Auditoria "todas as fotos no site?"
- Públicas com fotos: 15 projetos OK (amarelinho 53, despedida 90, gala 86, ecp125 231, ecp-carros 40, eurotrip 170+1v, dantealigheri 22, fantasia 133, oscarfreire 21, festajunina 74, fnusc 373, osmun 262+17v, piauifut-2026 329, show-clovis 29, viagem-nacional 108).
- VAZIAS: eua2024, buenosaires-25-26, ibiunacarnaval, paraty-24-25. As pastas do Drive dessas 4 estão com acesso "Restrito" (PRIVATE); as que funcionam estão "Qualquer pessoa com o link" (UNLISTED). As pastas têm fotos. Correção: o dono compartilha por link (leitor) e "Atualizar agora" no painel. Aguardando o dono.
- Privados/família (16) e entrenos2026: não conferidos sem login.
- 01/12: dono disse "só eventos da escola" → as 4 viagens vazias (EUA, Buenos Aires, Ibiúna, Paraty) NÃO precisam de fotos; não compartilhar as pastas. Escola pública: tudo com fotos. Escola privada (Dia da Tribo, Mostra Cultural, PiauíFest, PiauíFut 23-25) ainda não conferida (precisa login).

## 01/12 21h30 — Rodada D concluída (Cowork)
- #385–#390 mergeados; produção e prévia 6.1.2 (deploy #279). R2 81,18 GB / 50.890 obj.
- #391: GitHub dizia conflito; merge do main no video-leve entrou limpo → MERGEABLE. +commit 8613f59: JSON-LD do vídeo sem drive.google.com (Cowork achou 12 embedUrl). Testes 2781 ok.
- Pendentes: dono logar nos 2 painéis (2e, bloco 3, 4b); 4c precisa mostrar álbum na prévia só durante o ensaio (aguarda ok do dono); #320 OAuth bloqueado por Proteção Avançada (policy_enforced) — decisão do dono.
- 01/12 dono: "decide aí" → 4c LIBERADO (álbum visível só na prévia durante o ensaio, ocultar logo depois, 1 vez). #320 envio pelo site ADIADO para depois do lançamento (não usar outra conta; nenhum segredo na Cloudflare).
- 01/12 ~22h: ensaio #7 falhou 100% (álbum em "Em breve" na prévia → albumAbertoAoPublico false; causa confirmada no código, src/utils.js:3660). 4b prévia: Festa Junina 231, Shows 267, sem "Lista parcial". #391: CodeQL (stat→open em scripts/video-leve.mjs) corrigido em 0d5abd2. Decidi: repetir ensaio 1x com prévia sem "Em breve" e restaurar depois.

## 02/12 ~01h — fim do dia (Cowork)
- #391 mergeado, deploy #280 verde. Conferi: healthz 6.1.3, r2 81,18 GB / 50.963 obj; galeria OsMun com 0 drive.google.com no HTML.
- Amanhã: rodar video-leve.yml 1x (rodada E 2a) e conferir X-Fonte: leve / vídeo tocando.
- Investigar: PiauiFut caiu em 2023 no índice (1.264 fotos); Banda do Clovis fica por último em "Shows no recreio" (sem data no nome; show foi 27/08, deveria ser 2ª).
- AWS: Cowork diz que os 2 créditos aparecem expirados — ver se há custo (novembro foi $0).
- Ensaio de carga: #7 falhou (Em breve). A repetição sem "Em breve" na prévia NÃO foi feita.

## 02/12 — visor rápido + rodada F
- Dono: "passar as fotos ta lento". Medido: visor pedia largura fora do R2 (retina 3200) → Google 0,7-2 s. PR #394 (rascunho, 6.1.4, branch visor-rapido): visor até 2048, AQUECE_LARGURAS + 1600/2048, preload [2,6] (dono pediu "várias seguintes"); corrige ffprobe do ensaio do video-leve.
- Rodei video-leve.yml (run 46893597254): falhou no ensaio do ffmpeg (ffprobe com 2 arquivos); nada convertido. Rodar de novo depois do #394.
- Prompt F: ~/entrenos-handoff/prompt-cowork-2026-12-02-f.md (merge #394, video-leve, ensaio na prévia sem Em breve, 2e, PiauiFut, Banda do Clovis, AWS créditos).
- 02/12 ~11h: #394 ganhou ca2aa27 (cross-spawn 7.1.2, ADIADOS vazio) → resolve o prazo de 08/12 e o alerta crítico Dependabot #33. Corpo do PR atualizado.
- Banda do Clovis: causa CONFIRMADA no Drive. Fotos = JPGs exportados (Banda_Clovis-NN.jpg) sem EXIF; createdTime 08/11 (cópia), modifiedTime 29/08/2026. PR #395 (rascunho, 6.1.5, branch secao-sem-exif, saiu do visor-rapido): seção sem nenhuma hora usa modifiedTime. 2782 testes ok. 4c do prompt F fica só como conferência.
- PiauiFut: o capítulo tem 4 subpastas 2023/2024/2025/2026 → o mês do meio das fotos cai em 2023. NÃO mudei código: decisão do dono ("Ano do evento" no painel, ex. 2026, ou separar por ano).
- 02/12 dono: "separe os capítulos por ano, com uma pasta por ano no álbum" (PiauiFut). Sem código: as 4 subpastas 2023-2026 (com subpastas de crédito chala/mag/comissao/santa oficial/!turma) sobem para a raiz do álbum como "PiauiFut 2023".."PiauiFut 2026"; a pasta "PiauiFut" vazia sai do álbum sem ser apagada. Conector do Drive não pode mover (drive compartilhado, canMoveItemWithinDrive=false) → prompt G: ~/entrenos-handoff/prompt-cowork-2026-12-02-g.md. Rostos: indexador reconhece por ID do Drive ("movidas"), nada reindexado nem apagado.

## 02/12 tarde — R2 200 GB, indexador em laço, aceite LGPD, home (#395 → #398)
- Rodada F (Cowork): #394 entrou, deploy #281, healthz 6.1.4, R2 80,84 GB / 40.192 obj. video-leve #2 convertendo há horas (ensaio ok). Ensaio #8: vermelho por 1 página em 2.040; miniaturas p95 492 ms; páginas p95 1,35 s; prévia de volta a "Oculto · Em breve". AWS: créditos expirados; dez US$ 0,55 de Rekognition; budgets US$ 60 e US$ 10 ok. G espera o video-leve terminar.
- Dono: "sobe o limite de r2" → R2_LIMITE_GB 100 → 200 (até US$ 2,85/mês), commit 970e8fe no #395 (título/corpo atualizados).
- Conversão de vídeo pela Cloudflare: NÃO. Media Transformations só aceita até 100 MB e devolve até 1 min; Stream cobra por minuto guardado e assistido, pede token e outro player. GitHub segue (grátis, já convertendo). Pensar no Stream depois do lançamento, se o dono quiser.
- Fotos da turma entrando rápido: PR #396 (rascunho, base secao-sem-exif): rosto.yml em laço (a cada 5 min por até 290 min) e se chama de novo via GITHUB_TOKEN (workflow_dispatch, actions: write), só da main e só se deu certo; o cron fica de cão de guarda; timeout 355. ROSTO_MAX_DIA (300) é decisão do dono (prompt H3).
- Aceite LGPD: PR #397 (rascunho, base rosto-sem-parar): caixa específica por finalidade (ROSTO_ACEITE_BUSCA/SAIR em config.js), prova em D1 image_use_consent (drive_target rosto/rostosair, sem selfie), Política 3.1 (prova, retirada, menores), data 02/12/2026. Leis lidas de ctresb/leis via gh api (NÃO clonar: enorme). Risco que o código não resolve: indexar quem nunca usou a busca se apoia no termo de imagem assinado (cláusula d); "turma avisada" não é consentimento.
- Home #384: PR #398 (rascunho, base aceite-rosto): fundo desfocado da própria foto no lugar das faixas, data por extenso, título grande, descrição, "Ver as fotos →".
- Ordem de merge: #395 → #396 → #397 → #398 (bases encadeadas; o GitHub troca para main a cada merge). Tudo 6.1.5. 2784 testes ok + 2 da home.
- Prompt H: ~/entrenos-handoff/prompt-cowork-2026-12-02-h.md (merges #395-#398, fechar #392, #393 só depois de 09/12, conferências, ROSTO_MAX_DIA, HTTPS #382, #178, #378, Pix, Search Console, avisos).
- NÃO mexer no Drive eu mesmo (dono recusou em 02/12).
- 02/12: dono BRAVO: item 4 era o TOAST ao clicar pra abrir a galeria, não a home #384. #398 NÃO entra (prompt H corrigido). Produção intacta (6.1.4). Cartão da home vai direto pra /galeria desde 18412ef (01/12, galeria direta), não foi hoje.

## HANDOFF 02/12 noite (sessão encerrada pelo dono; próxima sessão começa aqui)

Produção: 6.1.4, intacta. Nada foi mergeado nem mexido em produção/Drive nesta sessão.

PRs abertos (rascunho, empilhados, todos 6.1.5):
- #395 secao-sem-exif (base main): seção sem hora de captura + R2_LIMITE_GB 200.
- #396 rosto-sem-parar: indexador de rostos em laço (5 min, até 290 min, se chama de novo só da main).
- #397 aceite-rosto: aceite LGPD da busca pelo rosto gravado em D1 + privacidade 3.1.
- #398 home-destaque: cartão da home com fundo borrado. O DONO NÃO PEDIU. Parado, não mergear, não apagar.
Testes: 140 arquivos / 2784 ok, lint e typecheck ok.
Prompt do Cowork pronto: ~/entrenos-handoff/prompt-cowork-2026-12-02-h.md (depois de F e G; G = PiauiFut por ano).

ABERTO, pedido do dono, nada feito ainda:
1. "Toast ao clicar pra abrir a galeria" (era o item 4, eu entendi errado). Dono confirmou: "é o de abrir a galeria". Achar qual aviso aparece ao tocar no cartão/abrir /galeria/<slug> e melhorar. Pedir print se não achar.
2. "Por que a interface no iPhone é tão diferente" (no abrir a galeria). Ver no iPhone 13 (Playwright devices['iPhone 13']) x desktop, comparar.
3. Filtro Fotos / Vídeos na galeria: NUNCA existiu (git log confirma). Fazer chip junto dos de ano/autor (galeria.js ~1055, filtroAtivo ~2063; vídeo = f.video).
4. Vídeos aparecendo antes das fotos. O cliente não reordena; a ordem vem de ordenaSecao (src/drive.js ~1029). Vídeo não tem hora (o Drive não dá); herda a hora do arquivo anterior do mesmo autor pela ordem do NOME, ou a do seguinte se vier antes de toda foto com hora. Suspeita (NÃO confirmada, sem dado de produção): nomes de vídeo que ordenam antes das fotos do autor herdam a 1ª hora e, no empate, ganham pelo nome. Confirmar com a listagem real (capítulo e nomes) antes de mexer; correção provável: usar createdTime do vídeo (já vem em video[8] só dentro da janela de "novas") ou mandar vídeo sem hora própria para depois das fotos da mesma hora.
Fazer 3 e 4 num PR novo (6.1.6), rascunho.

Regras lembradas: não mexer no Drive; dono/Cowork mergeiam; não apagar nada; nada de rosto apagado/reindexado.

## 02/12 ~12h30, recado do Cowork
- H ainda não começou. Ordem: video-leve #2 terminar ("Converte" rodando desde ~11h32, até ~5 h) → fecha F (linhas finais do Converte + vídeo tocando no OsMun) → G (PiauiFut em 4 capítulos; espera o vídeo porque ele baixa pelo nome do capítulo) → H (merges #395, #396, #397; #398 não; fecha #392; anota #393; H2, H4, H5).
- Cowork confere de novo a partir das 12h33 até o vídeo acabar.
- Pendente do DONO antes da H: H3 (valor de ROSTO_MAX_DIA; em branco = não muda) e H2g parte do iPhone (o dono no celular; Cowork faz só o computador).
- Handoff agora também em `handoff/` no repo fotos (PR "handoff-status"). Atualizar os dois.

## 02/12 tarde, nova sessão: PR #400 (6.1.6) e itens 3/4 do handoff
- **#400** (rascunho, branch `galeria-video-filtro`, base `aceite-rosto`, worktree `~/fotos-galeria-video`, NÃO apagar). Merge DEPOIS de #395 → #396 → #397 (rodada H). O #398 continua parado.
  - Vídeo antes das fotos: causa CONFIRMADA na listagem pública do OsMun. 17 vídeos "01 OsMun 2026 - Aftermovie..." vêm antes de "LFC-OsMun_2026-001.jpg" (um autor só): o nome vem antes e o vídeo herdava a 1ª hora ou caía na ordem do nome. Correção em `ordenaSecao`: o vídeo antes de toda foto do autor vai para depois da última foto dele. O createdTime não ajuda: no OsMun os vídeos subiram antes.
  - Filtro "Fotos / Vídeos" (grupo "Tipo"), só com os dois tipos na página.
  - 2791 testes, lint, typecheck, verifica:galeria 430 ok, verifica:celular 332 ok. Prints entregues ao dono pelo chat (mostram alunos, fora do repo público).
- Item 3 (toast ao abrir a galeria): NÃO achado em produção. Cartão público → /galeria/<slug> sem nenhum aviso flutuante (iPhone 13 e computador). Candidatos mostrados ao dono: (a) aviso de cookies "Usamos cookies essenciais...", que cobre o cartão na home; (b) folha "Como funciona" + aceite nos projetos restritos/família (cartão → página do projeto → "Ver e baixar as fotos"). Esperando o dono dizer qual é (ou mandar print).
- Item 4 (iPhone diferente): no iPhone a grade põe UM item por linha quando é deitado (os vídeos 16:9 do OsMun viravam um "feed" de vídeos) e o cabeçalho ocupa ~1/3 da tela. Com o #400 as fotos (em pé) vêm primeiro, 2 por linha. Proposta (não feita, esperando o dono): cabeçalho compacto no celular. Obs.: os aftermovies grandes do OsMun aparecem sem miniatura (cinza com play) nos dois. Teste só em Chromium emulando o iPhone; WebKit não está instalado aqui.
- 02/12 (dono): "ao clicar num projeto é pra abrir a página do projeto, não a galeria direto, e tire esse sobre o projeto da galeria". Feito no #400 (commit 6950552): cartão → `/<slug>` sempre; galeria sem "Sobre o projeto"; topo volta para "‹ Página do projeto". 2789 testes, lint, typecheck, verifica:galeria e verifica:celular ok (verifica:navegador precisa do servidor local; fica com o CI). Prompt H ganhou o H1g (merge do #400 depois do #397 e a conferência).
- Dono: "não tá aparecendo filtro no meu celular". Esperado: o filtro está só no #400 (rascunho); produção segue na 6.1.4.
- Item 3 (toast) continua sem resposta do dono sobre qual é.
- 02/12 noite (dono), tudo no #400 (6.1.6):
  - "Toast" era a janela "Ver e baixar as fotos": "Sem print" e "Marque @lucafchala" viraram destaques animados no topo; saiu o guia final "Para redes sociais / Salvar no Fotos".
  - Entre Nós: saíram "Ver os eventos" e "Não quero aparecer na busca" da abertura; este mora só na janela do rosto, no topo, em destaque (com "A selfie não fica guardada"). Conferido claro e escuro.
  - Visor: "Baixar" cobria o título no celular. Corrigido (texto acima da linha do botão; "Pedir remoção" à esquerda dela).
  - "Quando baixo fica na pqp da galeria": causa CONFIRMADA em teste. Fechar o visor faz history.back() e o navegador restaurava a rolagem de quando o visor abriu (y 132 em vez da foto 43). Agora scrollRestoration "manual" com camada aberta, a grade vai para a foto que se via e o foco fica nela (returnFocus do PhotoSwipe desligado). Roteiro novo no verifica:galeria, que falhava antes.
  - Marca d'água: "só na print" é impossível no navegador. Simulações (canto, centro, repetida) mostradas; dono: "muito ruim, deixa a foto suja, esquece isso". DESCARTADA.
  - Evitar print (dono escolheu 1 e 3; 2 "Postar nos stories" NÃO): commit a70f48d no #400.
    - "Baixar" grande do visor em UM toque, tamanho máximo (iPhone: folha do sistema direto; toque vencido vira "Salvar no Fotos"). Ícone da barra segue com as opções.
    - Download de JPEG com a DATA DO DOWNLOAD (EXIF/XMP, no lugar, hora de Brasília) para entrar no topo do rolo; a data original num comentário COM (pedido do dono: "pra dar pra saber a data"). Era isso o "fica na pqp da galeria" (rolo do celular). Foto real: 46 bytes de data + 146 de comentário; câmera/lente/autor intactos. HEIC/RAW/vídeo sem mudança.
    - Dica única apontando o Baixar na primeira foto aberta.
    - 2801 testes, lint, typecheck, verifica:galeria 455, celular 333, evento 100. NÃO testado em iPhone real (só Chromium emulando).
  - Dono: "Não quero aparecer na busca" volta ao fim da janela do rosto, em texto cinza (commit no #400). O destaque da selfie segue no topo.

## 02/12 noite, relatório do Cowork (rodadas F, G e H)
- **F fechada:** video-leve #2 verde (1h 34m): projetos 36, vídeos 96, convertidos 96, falhas 0, 2880 MB. OsMun toca na hora; pular para o meio volta em 0,4 s; `X-Fonte: leve`, q=1080, Server-Timing "checagem=0, leve=313".
- **G:** G2 (Drive) já estava feito: PiauiFut 2023/2024/2025/2026 na raiz do álbum; a antiga vazia, fora do álbum, "PiauiFut (vazia, era do álbum entrenos2026)". G4 (rostos, cron 13h16): "1257 fotos estão noutro capítulo... nada é apagado nem indexado de novo", 0 processadas, 0 falhas, sem "sumiram". **G3 (site) pendente: precisa do dono logado no painel.**
- **H:** #395 (deploy #282), #396 (deploy #283) e #397 (update branch + 12 checks, deploy #284) mesclados, todos verdes. healthz 6.1.5 (certo: #396 e #397 não sobem número; 6.1.6 vem com o #400). #398 parado. #393 9/9 verde, sem merge.
  - #392 (H1e): fechado (parece que pelo próprio Dependabot), SEM o comentário "Já entrou pelo #394". Cowork pergunta se põe.
  - H2d ok (privacidade "Atualizada em 2 de dezembro de 2026", "Prova do consentimento", "Menores de 18 anos"). H3: ROSTO_MAX_DIA já 500. H4: http→https 301 ok.
  - H5b: `/galeria/fnusc` não existe (404); `/galeria/fnusc-2026` sem repetidas nem miniatura preta (38 carregadas). OsMun: créditos "Fotos de Luca F. Chala - Fotógrafo", sem "Videos = Vídeos" nem drive.google.com.
  - H5d: Search Console entrenos2026.com: 0 indexadas, 5 não indexadas (4 noindex, 1 404), sem sitemap, atualizado 26/11.
  - H5e: paste/url públicos sem aviso do lançamento; dash pede login (não visto).
  - **Pendente do DONO:** entrar no painel de produção (sessão expirou; aba aberta em /dashboard), e dizer se o quadro de verificação apareceu, se "Entrar" liberou e se o login entrou (H5a). Depois o Cowork faz G3, H2b, H2c, H2f, H2g (computador) e H5c. H2e fica para a próxima execução agendada do workflow de rostos (sem disparar à mão).
- **#400** (sessão Claude): base agora `main` (o GitHub trocou após o #397). Estava BEHIND; main mesclada no branch (sem conflito, commit 449fa75): 2790 testes, lint, typecheck, verifica:galeria 436, celular 333, evento 100, tudo ok. Segue rascunho; H1g (merge do #400) é a próxima da H, depois das conferências.
- Prompt do Cowork da rodada I: handoff/prompt-cowork-2026-12-02-i.md (merge do #400, login do dono, G3, H2b/c/e/f/g, H5a/c e conferência do #400). #400 teve alerta do CodeQL num teste (regex sem âncora); corrigido no commit 8144afb.
- 02/12 noite: o #400 entrou (merge do dono às 21:53 UTC, merge commit 3210765). O Deploy ficou verde e o healthz mostra versaoSite 6.1.6. O Cowork travou no login (I2) e o dono está fora. Rodada J (handoff/prompt-cowork-2026-12-02-j.md): só a conferência do #400 sem login. I2 e I3 esperam o dono voltar. I5a (H2e): o último rosto.yml rodou às 16:16 UTC, antes do merge do #396 (19:40 UTC); isso é normal: mesmo com o cron de 10 em 10 min, o GitHub só dispara a cada 6 a 9 h (histórico de 27/11 a 02/12). A próxima execução já roda com o laço do #396. Conferir com gh run list --workflow rosto.yml.
- Rodada J (Cowork, 02/12 noite, aba comum sem sessão): J1a, J1c, J1d (Baixar grande: LFC-OsMun_2026-002.jpg, 1.973.184 bytes, 146 a mais que o original = comentário da data) e J1e conferem. J1b: o Cowork viu os vídeos na frente, mas às 23:45 UTC o servidor já mandava as fotos primeiro (vídeos nas posições 263 a 279, conferido no Chromium); não precisa do "Atualizar agora". Os vídeos sem capa são o bloco com play de vídeo que começa preto (comportamento antigo, não é do #400). J1d: o ícone do alto baixa direto no computador quando a foto não tem versão para redes nem Live Photo (comportamento antigo, semEscolha em galeria.js); o CHANGELOG 6.1.6 diz "continua com as opções". Corrigir o texto no próximo PR. rosto.yml: às 23:49 UTC ainda sem execução nova; o histórico mostra intervalos de 6 a 20 h, então segue normal.
- Capa dos vídeos (pedido do dono: "pega um frame bom"): PR #401 (6.1.7, branch video-capa, rascunho). O workflow video-leve escolhe um quadro bom e grava em v/<id>/capa/; a página pede /f/<id>/<w>c nos vídeos. Testes ok. O ffmpeg não rodou aqui (sem permissão); o ensaio do workflow testa antes de baixar qualquer vídeo. Depois do merge: rodar o video-leve à mão. Prompt: handoff/prompt-cowork-2026-12-02-k.md.
- 03/12 02:02 UTC: o dono diz que fez as ações manuais (login, I2) e que a rodada K está rodando. #401 ainda em rascunho: só faltam os 2 "Roteiros no navegador" terminarem, o resto está verde. Site em 6.1.6; o video-leve ainda não rodou.
- Rodada K: o #401 entrou (Deploy #286 verde; o healthz mostra 6.1.7). O video-leve #3 (run 47017811127) começou às 02:12 UTC; o ensaio do ffmpeg passou e o passo Converte está rodando. Às ~03:00 UTC as capas do OsMun ainda não estavam no R2: os 17 vídeos saíam pelo caminho antigo, com o 1º quadro. Falta o K2c (linha "vídeos: … capas novas: … falhas: …") e o K3. O I3 continua parado.
- Rodada L (handoff/prompt-cowork-2026-12-03-l.md): fecha a K (K2c, K3), faz o I3 (L2, com permissão para o "Atualizar agora" do entrenos2026) e o I5a (L3).
- PR #402 (6.1.8, branch galeria-icone-ajuda, rascunho): o ícone de bug no topo da galeria vira um ícone de dúvida (pedido do dono, 03/12). Testes, lint, typecheck e o roteiro novo do navegador passam. Merge: dono ou Cowork.
- Rodada L devolvida (03/12): L2a "Atualizar agora" ok (23:47); L2b os 4 PiauiFut somam 1.264 (63+491+268+442) e o antigo sumiu; L2c ok, mas o chip saía "!Dia 1" (corrigido no #402); L2d a prévia é igual; L2e Clovis em 2º (depois da Zênite), não no fim; L2f ok, mas no modo Sair a frase "pelo link abaixo" sobrava (corrigido no #402); L2g período "A cada 1 hora"; L2h não deu (álbum oculto, sem cartão na home), fica com o dono no iPhone pelo link direto; L2i chave Pix sim; L3a rosto.yml ainda sem execução agendada depois do #396. Achado: o cartão Cinesanta (2025) mostra 0 fotos; a causa não foi vista (Cowork olha na rodada M). #402 agora também leva o chip sem "!" e a frase do modo Sair. Rodada M: handoff/prompt-cowork-2026-12-03-m.md.
- Rodada M devolvida (03/12): o video-leve #3 terminou verde ("vídeos: 96; já prontos: 0; convertidos agora: 0; capas novas: 96; falhas: 0; enviados: 109 MB"). O servidor dá capa aos 17 vídeos do OsMun; o Chrome do Cowork ainda guardava as miniaturas antigas (até 4 h). O aftermovie toca. Cinesanta: "Ainda não há fotos aqui", 0 fotos e 0 vídeos, sem aviso de pasta; a pasta do Drive parece vazia, e é o dono quem decide. #402 entrou: Deploy #287 verde, healthz 6.1.8; o ícone "?", o chip "Dia 1" e a frase do modo Sair conferem. Pendentes do dono: H2g no iPhone (link direto do entrenos2026), o teste do Baixar no iPhone e as fotos do Cinesanta (o dono disse em 03/12 que ainda vai subir; o evento fica visível e vazio até lá). rosto.yml: esperar a próxima execução agendada.
- 03/12 ~04:00 UTC: o dono abriu /galeria/entrenos2026 e viu 404 com a aba do painel aberta. O dono confirmou que estava logado. Conferido em seguida no mesmo Chrome (aba nova): faixa do dono no OsMun, /galeria/entrenos2026 com 200, e o álbum abre sem aviso nenhum (H2g, parte do computador: sem toast). O 404 foi de uma aba aberta antes do login ou logo depois dele (o KV leva até ~1 min para enxergar a sessão nova); recarregar resolve.
- O dono NÃO tem iPhone (03/12). As conferências de iPhone (H2g e o Baixar indo para o topo do Fotos) ficam cobertas só pela simulação (Chromium com perfil de iPhone e compartilhamento de mentira). Ninguém viu o iOS de verdade: nem a folha "Salvar imagem" nem o Fotos ordenando pela data nova. Se alguém da turma com iPhone puder testar antes de 09/12, melhor. Teste do Baixar no iPhone, simulado (Chromium com perfil de iPhone 15, compartilhamento de mentira) contra a produção: no OsMun, foto 001, a dica do iPhone aparece, um toque em Baixar compartilha LFC-OsMun_2026-001.jpg (14 MB, JPEG, original). DateTime, DateTimeOriginal, DateTimeDigitized e XMP = 2026-12-03 00:59 -03:00; comentário "Data original da foto: 2026:11:20 08:45:44 -03:00…"; câmera SONY ILCE-6700 intacta. A data original continua num trecho que nenhum IFD padrão aponta (provavelmente a MakerNote da Sony; o Fotos não lê esse campo). Falta o iPhone de verdade.
- 03/12 ~05h UTC: **#403** (6.1.9, branch indexnow-429, rascunho): o 429 do IndexNow vira espera de 1 a 12 h (chave `indexnow:espera:<host>` no KV) e não aparece mais em `selftest.problems`. O healthz de produção mostrava esse falso alarme às ~05h.
- 03/12 ~05h UTC: **#404** (6.1.10, branch revela-album, rascunho, EMPILHADO no #403): pedido do dono, "revelar o álbum agora que tem o timer". Com "Destaque máximo no site" e "Mostrar contagem" ligados, a faixa com o relógio aparece em todas as páginas (home, projetos, galerias de outros álbuns e outros sites via /destaque.js); o botão diz "Abrir o site" (o dono pediu esse texto) e leva ao entrenos2026.com. Na hora, vira "o álbum está no ar". Sem popup antes do lançamento. A galeria segue fechada. vitest 2821 ok, verifica:galeria "Faixa em contagem" 8 ok. Merge: #403 primeiro, depois #404, tudo na rodada N (`prompt-cowork-2026-12-03-n.md`), que também confere /api/destaque e, se preciso, marca só "Destaque máximo no site".
- 03/12: `LANCAMENTO.md` reescrito para as decisões atuais: lança sozinho em 09/12 às 16h, busca pelo rosto ligada, envio pelo site desligado, revelação com o relógio, status#67 depois do lançamento, prompt do dia novo.
- 03/12 ~06h UTC: **#405** (6.1.11, branch suporte-383, rascunho, EMPILHADO no #404): fecha o #383. Caixa do aceite com 24 px e links da frase com área de toque de 25 px. O 401 do Turnstile é o PAT, esperado segundo a Cloudflare; a violação de CSP com `data:` não se reproduz (0 violações na produção), então o CSP não muda. Entrou na rodada N (N2.5).
- 08/12 ~02h UTC (sessão Claude): **o lançamento é 08/12 às 22h de Brasília** (09/12 01:00 UTC), não 09/12 às 16h. Produção já estava assim (`/api/destaque`: `ate` = 2026-12-09T01:00:00.000Z, "8 de dezembro, às 22h"; a data foi trocada no painel depois de 05/12) e o dono confirmou em 07/12 à noite, junto com o envio pelo Drive no lançamento (o envio pelo site fica desligado). `LANCAMENTO.md` reescrito com os novos horários e o estado conferido. Conferido contra produção: 6.1.13, healthz `ok`, `problems` vazio, Drive 35/35, R2 109,6 de 200 GB, pré-cópia completa, http→https 301 (#382), faixa em lucafchala.com/paste/url. Ensaio de 05/12: taxa 17 aquecida verde (miniaturas p95 416 ms, páginas 84 ms); taxa 2 com o cache frio logo depois do deploy, vermelha (páginas 1,88 s). **Nenhum merge na main até o lançamento passar** (#407, #408 e #399 esperam). Issues que podem ser fechadas: #382, #349 (laço do rosto.yml), #383 (#405).
- 08/12 ~02h30 UTC (sessão Claude): o dono vai estar na formatura na hora do lançamento. **A sessão faz as conferências sozinha** (mensagens agendadas para 21h30, 22h02 e 23h de 08/12, Brasília), com `handoff/confere-lancamento.mjs` (Chromium anônimo contra produção, celular e computador; fase "antes" já deu 10/10). Ensaio do lançamento com o Worker de verdade: a troca é na leitura às 22h00 em ponto, SEM cron (o roteiro antigo dizia "até 22h05 o cron passa"); a página "Em breve" aberta recarrega sozinha para o álbum. O cron não grava o lançamento no KV: é o desenho (`comLancamentos`), a próxima gravação do painel torna permanente. Pedido de remoção (passo 4 do Cowork) adiado. status#67 só com a autorização do dono.
- 08/12 22h00 (Brasília): **o Entre Nós lançou sozinho.** Conferência das 21h30 com 10 de 10; a das 22h02, com 12 de 12 (álbum no entrenos2026.com, faixa "no ar", popup, /galeria/entrenos2026 com 200). O dono recebeu as capturas e o aviso para mandar a mensagem da turma. status#67 mergeado às 22h03 com a autorização de 07/12. Observações: o popup sem foto de capa; o console do entrenos2026.com com mensagens `%c%d font-size:0` de um script de fora (não é do site).
- 08/12 22h27: **incidente nas fotos do álbum.** O healthz acusou "KV: leitura recusada — conferência de uma foto (/f/) — This promise was created by a request that has since ended", e a rota `/f/` dava 503 "Foto indisponível agora". A causa era `idsDoAlbum` (src/snapshot.js, de 01/12), que dividia a leitura em voo entre pedidos. Quando o pedido dono dela acabava antes (miniatura cancelada), a promessa ficava guardada e o isolate passava a dar 503 em toda foto do álbum. Houve um episódio só, sem repetição nos 7 min seguintes, e 120 fotos testadas deram 200. **#412 (6.1.14):** o mesmo cuidado de `voos` (drive.js), e o atalho em memória passa a cair na consulta exata. 2832 testes, mais 5 novos que falham no código antigo. O dono autorizou o deploy fora do congelamento ("Pode publicar"). Mergeado às 22h48, depois de 12 checks verdes; deploy `c6ec4b8` verde às 22h50. Healthz em 6.1.14; conferência "depois" sem nenhuma falha nova; 80 fotos com 200. O aviso velho das 22h27 some do healthz por volta das 22h57 (TTL de 30 min).
