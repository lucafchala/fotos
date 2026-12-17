# Estado do lançamento do álbum Entre Nós (06/11/2026, ~19h40, depois da 2ª compactação)

Leia isto primeiro depois de uma compactação. O guia técnico completo está em `docs/ALBUM.md` (branch `v3.3.1-ripd` e seguintes) e `docs/ROSTO.md`.

## Regras do dono (sempre)
- Escrever em pt-BR.
- **Não fazer merge nem deploy.** O dono (ou o Cowork, com o "sim" dele) faz os merges, sempre com "Create a merge commit". Nunca usar o "bypass rules".
- **O e-mail da Mag só fica no painel e nos prompts do Cowork**, nunca em código, testes, docs ou commits.
- **Nada do álbum fica público antes do "pode lançar" do dono** e dos testes da Amazon. Pré-lançamento = projeto "Em breve" e não visível.
- Usar modelos grátis (token-saver) para rascunhos. Nunca mandar segredo ou dado pessoal para eles.
- Subagentes: Haiku quando der, senão Sonnet.
- Perguntas vão no fim da mensagem.
- Registrar as mudanças futuras como issues e documentar tudo.
- **Antes de compactar, salvar tudo em arquivo** (este arquivo, `docs/ALBUM.md` e a memória).

## PRs do fotos (lucafchala/fotos)

| PR | O que é | Estado |
|---|---|---|
| #264 | v3.1.0 álbum colaborativo | **MERGEADO**, em produção (3.1.0) |
| #274 | entrenos2026.com + abertura + "em breve" | **MERGEADO** (atualizei a branch com a main) |
| #275 | busca pelo rosto (3.2.0) | **MERGEADO** (Deploy #194 verde) |
| (antigo #275) | 11 checks verdes; o "Roteiros no navegador" foi CANCELADO por tempo (20 min), sem teste falhando. Eu mandei rodar de novo (run 42301859901) |
| #277 | apresentação do álbum, destaque, aviso, Pix, Open Sans (3.3.0) | **MERGEADO** (Deploy #195 verde) |
| #278 | RIPD R9 + ROPA 12/13 (3.3.1) + `docs/ALBUM.md` (comissão, outros sites) | aberto; o job do navegador (push) falhou por ordem de downloads (intermitente, nada a ver com o PR); mandei rodar de novo (run 42308416917) às ~20h20 |
| #279 | "Mandar suas fotos" leva à pasta certa (3.4.0), empilhado sobre o #278; também sobe o limite do job do navegador para 30 min | aberto, 1996 testes passando localmente |

Outros repositórios (aviso de lançamento, mergear depois do #277 em produção): lucafchala.com#44, dash.lucafchala.com#37, paste.lucafchala.com#16, url.lucafchala.com#16. O `status` ficou de fora por regra do próprio repositório.

**Releases:** criar daqui foi bloqueado pelo sistema de permissões. Depois dos merges, o dono roda `~/entrenos-handoff/criar-releases.sh` (a v3.1.0 vai no merge do #274).

## Drive (pasta raiz 1NesH_VoPq7zavZxix-fJKqH8GXiAvu33)
- **Raiz:** "Leitor" para quem tem o link; a Mag é editora; editores não mudam o compartilhamento.
- **Em cada um dos 20 lugares** (os 11 eventos e os anos e bandas dentro deles):
  - `chala`, `mag`, `santa oficial` e `comissao`: somente leitura;
  - **`!turma 2026 (adicione suas fotos aqui)`** (era `outros`; renomeada em 06/11, ~22h20): **Editor** para quem tem o link.
- **Créditos (6 linhas, na Fase 4 do Cowork):**
  ```
  chala = Luca F. Chala
  mag = Mag <e-mail da Mag>
  santa oficial = Colégio Santa Cruz
  comissao = Comissão de Festas
  !turma 2026 (adicione suas fotos aqui) = Turma 2026
  * = Turma 2026
  ```
  O prompt do Cowork em `~/entrenos-handoff` já foi corrigido; **falta avisar o Cowork** (ele já tinha o prompt antigo). A mensagem da turma também deve dizer a pasta "!turma 2026 (adicione suas fotos aqui)", que aparece primeiro.
- **O conector do Drive:** cria e renomeia pastas, mas não mexe em compartilhamento (o sistema bloqueia). O Cowork ou o dono fazem essa parte.

## Seletor "Mandar suas fotos": PRONTO no #279
- `chavesDeEnvio`, `pastasDeEnvio` (pula pastas de fotógrafo, teto de 40 chamadas, cache de 6 h que muda com a lista de eventos), rota `GET /api/galeria/envio?slug=`, diálogo no `album.js`, dica nova e `tests/galeria-envio.test.js` (18).
- O passo a passo "Adicionar um evento" está em `docs/ALBUM.md`.
- O #279 também põe no painel o interruptor **Destaque máximo no site**, que faltava (o campo existia só no servidor). A Fase 4 do Cowork manda marcá-lo: só aparece depois do merge do #279.
- Depois do merge e da Fase 4: testar logado no álbum (botão "Mandar suas fotos").

## Cowork (o dono repassa as mensagens)
- **Prompts:** `prompt-cowork-final.txt` (8 fases) e `prompt-cowork-agil.txt` (agilizar, para só nas janelas A–H do dono). Os do Drive estão em `prompt-cowork-drive.txt`, e as respostas, nos arquivos `drive-*.txt` e `resposta-*`.
- **Onde parou:** Fase 3, parado esperando o "retome" do dono. Já tem os créditos de 6 linhas (com a `!turma…`). Ordem de merge agora: #275 → #277 → #278 → #279. Pode usar o "Update branch" sem perguntar, nunca o bypass.
- **Janelas do dono:**
  - login no painel;
  - conta da AWS (cartão);
  - autorização do Search Console;
  - Workers Paid (decisão dele; recomendo para o mês do lançamento);
  - Pix no painel;
  - teste da selfie;
  - "pode lançar".

## Outras pendências
- **Botão ou contagem regressiva de lançamento:** fica para depois (pedido do dono).
- **Workers Paid (US$ 5/mês):** recomendado no mês do lançamento.
- **Fonte oficial Xenois Sans:** só se o dono comprar a licença web; hoje o site usa a Open Sans.
- **Comissão de Festas:** se a própria comissão for subir as fotos, pedir os e-mails e dar Editor só nas pastas `comissao`.
- **Issues abertas:** #276 (teste de CPU instável no CI), #265 a #272 e #119.

## 06/11 ~20h20
- Cowork mergeou #275 e #277. Parou no #278 pelo check intermitente; eu reexecutei. O #279 ganhou o conserto do teste (downloads comparados sem ordem, commit 6465d75).
- Cowork pode reexecutar sozinho um "Roteiros no navegador" que falhar SÓ por esse caso de ordem ou por tempo esgotado.

## 07/11 ~00h (madrugada)
- **fotos em produção: 3.4.0** (#275, #277, #278 e #279 mergeados pelo Cowork, deploys verdes). Falta rodar `criar-releases.sh` (já inclui a v3.4.0, com `notas-3.4.0.md`).
- **Aviso de lançamento em TODOS os sites** (pedido do dono). Quadro completo no `docs/ALBUM.md` do fotos (PR lucafchala/fotos#280, só docs). PRs abertos, todos para mergear com "Create a merge commit", em qualquer ordem (antes do lançamento nada aparece):
  - script do fotos: lucafchala.com#44, dash#37 (geradores), paste#16, url#16 (+ docs adicionadas), portal_radio#19, treino#1, spectral-drift#4, restricted#9;
  - pelo servidor, sem script: status#66 (só a faixa), keys#7, pays#6, proof#10, rg#2.
  - **status#67 (RASCUNHO): monitora entrenos2026.com. Mergear SÓ NO DIA DO LANÇAMENTO** (o álbum é surpresa: a linha apareceria no status e na home). Na Fase 7, depois do "pode lançar": tirar do rascunho e mergear.
  - Repositórios locais: ~/repos/<nome> (status em ~/status.lucafchala.com), branch `aviso-lancamento` (ou `aviso-lancamento-album` nos 4 antigos).
  - Fora: bia.lucafchala.com (decisão do dono: fica fora), painel do dash (token do GitHub), Edificio (não está no ar).
  - Issue nova: portal_radio#20 (rolagem lateral no celular, de antes).
- Domínio novo de álbum → também em `HOSTS_DE_ALBUM` dos 5 sites "pelo servidor".

## 07/11 (manhã)
- Cowork: Fase 3 completa (fotos 3.4.0 no ar; status#65 mergeado). Fase 4 passos 1–5 feitos: projeto `entrenos2026` criado ("Em breve", não visível, Destaque máximo ligado, busca desligada).
- Capas vazias = resumo dos eventos ainda não montado (só monta quando a página do evento é aberta). Prompt novo manda abrir os 11 eventos logado.
- Prompt atual do Cowork: `prompt-cowork-retomada.txt` (passos A–E: aquecer eventos, conferir envio, domínio, mergear os 14 PRs do aviso — NÃO o status#67 —, Fase 5).

## 07/11 (tarde)
- PR lucafchala/fotos#281 (3.5.0): "Lançar agora…" no menu do painel (digitar LANÇAR), "Lançamento marcado" (data/hora; lança sozinho na hora via getEvents), contagem regressiva OPCIONAL (desligada; revela a data), e a página /entrenos2026 virou 404 para o público até o lançamento. Mergear depois do #280 (ou antes; não conflitam no mesmo trecho).
- Fase 7 do prompt-cowork-final.txt já usa o botão. criar-releases.sh inclui a v3.5.0 (notas-3.5.0.md).
- Dono criando conta AWS: recomendei o plano "Paid" (o Free fecha a conta em 6 meses e limita serviços; os US$ 200 de crédito valem nos dois).
- Lançamento previsto: daqui a semanas. SURPRESA: nada público antes.

## 07/11 noite
- Cowork: passos A–D feitos (14 PRs mergeados, domínio no Worker fotos; Worker "entrenos-em-breve" não apagado — bloqueio de segurança; dono apaga). #281 (3.5.0) mergeado.
- DESCOBERTA: pastas do álbum vazias; fotos em "!Escola - eventos" (usada por projetos publicados). Decisão do dono: ATALHOS + Workers Paid.
- PR lucafchala/fotos#282 (3.6.0): site segue atalhos de pasta; WORKERS_PLANO ("gratis" → "pago" num PR de 1 linha DEPOIS de assinar).
- prompt-cowork-atalhos.txt: mapa de atalhos (faltam origens de Festa Junina 2022–2025 e Tribos).
- AWS: uv + AWS CLI instalados em ~/.local; perfil "entrenos" (sa-east-1); `aws login --remote` aberto na aba de terminal "login AWS" esperando o código (o dono deve colar NA ABA). Depois: Agent Toolkit (us-east-1) e Fase 5 pelo Claude via CLI.
- Pedido novo: outras funções do Rekognition (texto, etc.). Proposta: texto (DetectText), coisas/cenas (DetectLabels em PT), moderação (DetectModerationLabels) e melhores fotos (atributos de rosto do IndexFaces).

## 07/11 (dia)
- AWS: login feito (perfil "entrenos", credencial ROOT). Agent Toolkit instalado (25 skills, MCP aws-mcp no ~/.claude.json e opencode com AWS_MCP_PROXY_PROFILES=entrenos, regras em ~/CLAUDE.md). Criar organização foi BLOQUEADO para o Claude → script `~/entrenos-handoff/aws-fase5.sh` (o DONO roda): organização + opt-out IA, usuário fotos-rosto (Rekognition + DetectText/Labels/Moderation), chave → secrets GitHub e Worker (pede token da Cloudflare "Edit Workers"), ROSTO_INDEXADOR_TOKEN, pedido de cota 20/s.
- PR lucafchala/fotos#283 (3.7.0, sobre o #282): busca nas fotos (texto/coisas, D1 busca_foto), moderação (esconde só foto da turma), PRÉVIA COM SENHA (easter egg: 5 toques no título do "em breve") para a Mag, página do projeto → galeria.
- Festa Junina 2022–2025: poucas fotos (decidir depois). Tribos: em edição. "Melhores fotos": depois, talvez só turma.
- prompt-cowork-atalhos.txt atualizado (merge #282 e #283, atalhos, Workers Paid). Releases até v3.7.0 no script.

## 07/11 ~15h (antes da 3ª compactação) — LEIA ISTO PRIMEIRO
- **No ar:** fotos 3.6.0 (#282 mergeado, Deploy #200). Cowork fazendo: merge do #283 (checks rodando após "Update branch"), atalhos no Drive (passo 2), depois passos 1b/3 (precisam do LOGIN do painel pelo dono, aba aberta no Cowork).
- **Workers Paid: ASSINADO** pelo dono. Estou pondo no #283 (branch v3.7-busca, worktree ~/fotos-apres): `WORKERS_PLANO = "pago"` no wrangler.toml + tetos pagos novos (IG 40, envio 300, sitemap 40; galeria já no #282). FEITO e enviado: commit cac79b5 no #283 (2043 testes passando). Checks reiniciam; Cowork mergeia quando verdes.
- **AWS (script ~/entrenos-handoff/aws-fase5.sh, rodado pelo dono na aba de terminal "AWS login + fase 5"):** FEITO organização + opt-out IA + usuário fotos-rosto + política (com Detect*) + chave + secrets do GitHub (ROSTO_AWS_*, ROSTO_INDEXADOR_TOKEN, vars ROSTO_SLUGS/ROSTO_AWS_REGION). FALHOU só o passo 5 (secrets do Worker): "latest version of your Worker isn't currently deployed" (a prévia do #283 é a versão mais nova). PLANO: depois do #283 no ar (e sem prévia nova depois), rodar o script DE NOVO (cria chave nova, regrava GitHub e Worker). Precisa de novo `aws login --remote` (sessão root expira) e do token da Cloudflare ("Edit Cloudflare Workers"; no formulário escolher nome e zona lucafchala.com). Comando: `~/.local/bin/aws login --remote --region sa-east-1 --profile entrenos && bash ~/entrenos-handoff/aws-fase5.sh` (o código do login é colado NA ABA, não no chat).
- **Depois disso:** GitHub > Actions > rosto > Run workflow (indexa rostos + texto/coisas/moderação). Cota 20/s pedida pelo script (passo 6 não chegou a rodar: rodará na 2ª vez).
- **Cowork janelas:** A token (form precisa nome+zona), B Workers Paid (feito), C Worker temporário apagado (feito), D Search Console já verificado (feito), E Pix (painel pede login do dono), F senha da prévia (depois do #283).
- Prompt atual do Cowork: prompt-cowork-atalhos.txt.

## 07/11 tarde
- #283 (3.7.0) no ar, com Workers Paid ligado. Script da AWS rodado de novo pelo dono às 15:27: chave nova + secrets GitHub ok (Worker não conferível daqui; o indexador lendo o álbum fechado indica que o ROSTO_INDEXADOR_TOKEN do Worker está lá).
- Indexador disparado à mão (run 42386550353).
- Cowork: 18 atalhos criados; álbum com 2.364 fotos (Fantasia: pasta de origem vazia; Cinesanta/Tribos sem atalho). Janela E (Pix) aberta esperando o dono; F (senha da prévia) pendente: o easter egg só aparece depois de cadastrar a senha.
- PR lucafchala/fotos#284 (3.7.1): raiz do entrenos2026.com serve o álbum (sem /galeria), marca Entre Nós (ícone/apple/aba/og:site_name, sem manifest), crédito "FOTOS DE" em destaque, atalhos transparentes nas subpastas + dedupe pela maior, prévia com busca pelo rosto, atalhos prontos na busca (jogo, comida...), respiro no topo.
- Pergunta em aberto ao dono: o que exatamente está diferente entre entrenos e o site no computador.

## 07/11 noite — 3.7.2 (#285) e diagnósticos

- #284 (3.7.1): o check "Roteiros no navegador" falhava só porque o roteiro esperava "Fotos:" e a linha agora diz "Fotos de …". Corrigido (commit 75c1eee) e enviado; os checks rodam de novo. Cowork mergeia quando verdes.
- #285 (3.7.2, branch v3.7.2-galeria, base v3.7.1-rosto-previa), com:
  - "Para redes" consertado. Em produção 0 fotos casavam em todos os projetos (conferido nas páginas: ecp125 0/231, zenite 0/18, festajunina2026 0/74). Causa, conferida no Drive: as versões são exportadas como `Zenite_lowres-07`, `FestaJunina-2026-lowres-12`, `PiauiFut+2026_social-274` e `Banda_Clovis-downsided-23`, e a regra só aceitava sufixo no fim. Regra nova: marca no meio, ou UMA palavra a mais; cache do casamento com versão `/r2`.
  - O meta da abertura mostra só os eventos.
  - Saiu o link do Drive para o visitante; "Baixar tudo" baixa pelo site.
  - Filtro por ano.
  - Envio: prefetch e cache no KV; erro mostra "Tentar de novo".
  - Indexador: 35 min, 4 em paralelo, progresso salvo.
  - Checagens: 2046 testes; navegador local 334 ok.
- Mag no Drive: as permissões estão certas (Editor na raiz "!Fotos Santa - Turma 2026 - Colaborativo" e nas pastas !turma; "qualquer um com o link" = Editor nas !turma). Já os DESTINOS dos atalhos (pastas originais dos outros projetos) dão a ela só Comentarista/Leitor: entrando por atalho, ela não adiciona nada. O dono vai refazer os atalhos à mão ("o cowork fez tudo errado").
- Depois do merge do #285: rodar Actions → rosto → Run workflow (vai em mais de uma execução, 35 min cada).
- "Tente novamente": sem esclarecimento ainda; o erro da janela de envio agora tem botão "Tentar de novo".
- 07/11 ~20h: indexador passou para a cada 10 min (#285, commit d3d6986; repo público, minutos grátis). Prompt do Cowork atual: prompt-cowork-3.7.2.txt.
- Mag: Editor nas 18 pastas `mag` do álbum (herdado da raiz). Nos DESTINOS dos atalhos (12 pastas dos outros projetos) está como Comentarista: foi o que o Drive ofereceu ao criar o atalho. Subir para Editor nesses destinos só com o OK do dono, porque deixaria ela apagar fotos dos outros projetos.
- 07/11 ~20h30: projetos sumidos do Entre Nós = limite de 2 níveis dentro de atalho na 3.7.0 (produção); a 3.7.1 (#284) resolve. Teste novo em #285 (falha no main, passa no branch). Prompt do Cowork ganhou o passo B2 (Atualizar agora em cada evento).
- 07/11 ~20h40: #284 MERGEADO (18:23Z), produção em 3.7.1: a correção dos projetos sumidos já está no ar. #285 com base main, teste novo enviado (3c256b8).

## 07/11 noite (depois da queda de luz do servidor) — 3.7.3 (#286)
- Execução #5 do indexador: SUCESSO. 1227 fotos processadas (o que o álbum mostra hoje), 756 rostos novos, 7 falhas de rede (voltam na próxima). Coleção com 5647 rostos de 1007 fotos antes da #5.
- #286 (3.7.3, branch v3.7.3-aquecer):
  - IndexFaces com QualityFilter NONE + reindexação única (marca `<slug>#qualidade`);
  - busca: limiar 80, sementes 85, saída 75;
  - aquecimento: src/aquece.js, cron a cada 3 h no "Em breve" e 30 min antes do agendado; resumo no KV só no plano pago.
  - 2055 testes.
- Depois do merge do #286: rodar Actions → rosto (vai apagar e reindexar os rostos, ~35 min).
- R2 para downloads: o dono recusou por ora (fica para depois, se a fila aparecer muito no lançamento).

## 07/11 noite — 3.7.4 (#287) celular
- #286 (3.7.3) MERGEADO 19:17Z.
- #287 (3.7.4, branch v3.7.4-celular, base main): roteiro verifica:celular (5 telas, álbum 4 estilos + evento com anos) no CI.
  - Ajustes: busca 16 px (zoom do iPhone), sugestões e "Todos os eventos" com 44 px, botões da abertura na largura toda, sem a borda antes de "Todos os anos", "Fotos de" 12 px.
  - 205/205 no celular, 334/334 na galeria, 2055 testes.
- A página "em breve" NÃO é mexida (pedido do dono, sem contagem).

## 07/11 noite — 3.7.5 (#288)
- #287 (3.7.4 celular) MERGEADO.
- #288 (3.7.5, base main):
  - botão "Achar minhas fotos pelo rosto" principal;
  - Turnstile carregado ao abrir a página (widget invisível);
  - resultado das buscas no sessionStorage + #minhas-fotos / #busca= (volta da foto);
  - resumo 1 min/5 min no plano pago (eventos reaparecem em minutos);
  - corrigido o erro da busca que sumia.
  - 216/216 no celular, 2055 testes.
- "Eventos faltando no celular": evento com 0 fotos é escondido do visitante de propósito (o dono vê todos, marcado "vazio"); o resumo velho segurava isso por até 6 h. Cinesanta (sem atalho) e Fantasia (destino vazio) vão continuar escondidos até terem fotos.
- Revisão como usuário, sugestões ainda NÃO feitas:
  - páginas dos eventos com a cara escura do Entre Nós (hoje são claras);
  - tirar o ícone de inseto ("reportar problema") do topo do evento;
  - data do evento = período das fotos, não a data do projeto;
  - "Quem fotografou" sem os números grandes.

## 07/11 noite — 3.7.6 (#289)
- #289 (3.7.6, branch v3.7.6-cara-unica, empilhado no #288):
  - eventos do álbum com a paleta escura do Entre Nós;
  - sem inseto no topo ("Algo deu errado?" no rodapé); sem "Página do projeto" no fim do evento;
  - data = período das fotos; "Quem fotografou" só nomes;
  - fotos da página principal em WebP com srcset.
  - Checagens: 2058 testes, 216 no celular, 334 na galeria.
- Reel do Instagram (gustagoat.ai): dicas de velocidade. Só deu para ler a legenda. O que se aplicava (WebP + tamanho por tela) entrou no #289; o resto já existe (CDN, cache, fila de download, esqueleto de carregamento, carregamento sob demanda).

## 08/11 — 3.8.0 (#290) e pendências
- No ar: 3.7.6 (#288 e #289 mergeados).
- #290 (3.8.0, branch v3.8.0-album):
  - dedupe em atalho só com mesma origem, autor, nome e hora (fotos sumiam);
  - buscas por evento; "Ver minhas fotos" (30 dias); continuar de onde parou; "visto";
  - faixa de eventos; capa por evento (dono, capasEventos);
  - Baixar em destaque; crédito em destaque; remoção discreta;
  - envio com TTL de 30 min; contagem por evento no registro do indexador;
  - legal: art. 33 II a/b, biometria reconhecida no ROPA e no checklist.
  - 2059 testes, 217 no celular.
- Drive (visão pública, 08/11): 23 eventos, 4348 fotos e 78 vídeos (com duplicatas de resolução). Site (indexador 07:59Z): 3496.
- Script para o dono: ~/entrenos-handoff/previa-cookie.sh. Guarda o cookie da prévia em .previa-cookies (600). Com ele, auditar o site real: PiauiFut, tags, links, vídeos lentos, fotos × entrenos.
- PENDENTE:
  - painel reorganizado + manual de uso + docs;
  - login da Mag no entrenos;
  - auditoria do site real (depende do cookie).
- DECISÃO DO DONO, revisão legal (ctresb/leis, LGPD 11 e 14): o índice facial de TODOS os rostos (opt-out) não tem base legal para dado sensível de terceiros, ainda mais menores. Opções: opt-in (só indexa quem autorizou, ou responsável dos menores), ou desligar a busca pelo rosto até ter as autorizações. Também: checagem "tenho 18+", nomear o encarregado, prazo para os rostos de quem saiu.

## 08/11 tarde — 3.8.1 (#291), dono no ENEM
- #290 (3.8.0) e #291 (3.8.1, empilhado) abertos. Nada mergeado hoje.
- 3.8.1:
  - editora do álbum (senha própria, entrenos2026.com/entrar, só álbum, sem painel);
  - bloco "Álbum Entre Nós" no painel; docs/MANUAL.md;
  - rodapé do domínio aponta para o fotos; miniaturas de vídeo com prioridade baixa.
  - 2064 testes.
- Prompt do Cowork atual: prompt-cowork-3.8.txt (A–E).
- Mensagem de autorização da busca pelo rosto (WhatsApp) entregue ao dono; ele vai pedir no grupo. Depois: lista de quem autorizou → indexar só essas pessoas.
- AINDA SEM VERIFICAR (precisa do cookie da prévia ou das contagens por evento):
  - PiauiFut (tags/anos, fotos faltando);
  - "fotos × entrenos muito diferentes" (precisa de detalhe do dono);
  - eventos com foto que não aparecem.

## 08/11 noite
- #290 (3.8.0) no ar. #291 (3.8.1): corrigidos o link do manual e o contorno de foco (.bf-atalhos), checks rodando. #292 (3.8.2, branch v3.8.2-album, base v3.8.1-painel): abertura com texto antes dos botões, busca junto, eventos em grade por ano, barra entre eventos com lista, evento vazio volta em 6 h (capVazio), PiauiFut com ano pelo caminho (nomeDaSecao), selfie com guia + "Escolher uma foto", "Talvez seja você" (ROSTO_LIMIAR_BUSCA 70, SAIR 65).
- Prompt do Cowork: prompt-cowork-3.8.2.txt (merges, alertas AWS via aws-alertas.yaml, cota Rekognition, alertas Cloudflare, linhas do indexador).
- Orçamento: artifact https://claude.ai/artifact/1Ao8YVmqVkq2Uqoj5YRBNd (≈ US$ 30/mês com R2 + Resend Pro).
- Drive (varredura 08/11 20h): 23 eventos, 4537 itens, 2162 do dono. Faltam no álbum: Dia da Tribo (dono) e Despedida (ambos "em breve" no site).
- Próximo (3.8.3, pedido do dono): links limpos no domínio, "minhas fotos" que se atualiza sozinho, notificação de foto nova no celular, site mais fluido/lembrar o usuário, R2 para downloads.

## 08/11 noite (2)
- #291 (3.8.1) e #292 (3.8.2) no ar. #293 (3.8.3, v3.8.3-fluido): lint corrigido, checks rodando. #294 (v3.8.3-r2): liga o R2, bucket fotos-album JÁ criado pelo Cowork. #295 (3.8.4, v3.8.4-avisos, base v3.8.3-fluido): aviso de fotos novas no celular (Web Push, src/aviso.js).
- Prompt atual do Cowork: prompt-cowork-3.8.3.txt + limites da Cloudflare (Workers 8M req; R2 100 GB, Class A 1M, Class B 10M). C/D (AWS) esperam o dono no PC.
- Orçamento (artifact 1Ao8YVmqVkq2Uqoj5YRBNd): sem Resend pago; com R2 ≈ R$ 1.690/ano.
- Envio de fotos: continua pelo Drive no lançamento; "envio pelo site" (R2 → cópia no Drive) só se a turma reclamar.
- Pendências do lançamento: senha da editora (Mag); decisão sobre o consentimento da busca pelo rosto (opt-in) e nome do encarregado; teste do dono na prévia; "pode lançar".

## 09/11 manhã
- O dono autorizou o Claude a mergear #294–#297 (feito, merge commit, checks verdes). No ar: 3.8.6 (R2 ligado, aviso no celular, datas, "Não quero aparecer", galeria em tela cheia). entrenos2026.com segue "em breve" — NÃO lançar.
- Corrigidos no caminho: dica do gráfico do painel cobria o ponto da galeria (dependia da data) e teste do rosto dependia da ordem das sementes.
- Indexador (run 42600655730): 4452 fotos, 0 pendentes, 0 falhas; bate com o Drive (diferenças = vídeos/Live Photos).
- Search Console "noindex": esperado (em breve, painel, downloads).
- AWS Support pediu detalhes do aumento de cota (casos de SearchFaces → 25 TPS; SearchFacesByImage → 10 TPS): respostas em inglês entregues ao dono para colar no Support Center.
- Falta: alertas AWS (C, dono no PC), teste do dono na prévia, "pode lançar".

## 09/11 tarde
- #298 mergeado com autorização ("Pode mandar"); 3.8.7 no ar; entrenos2026.com segue em breve.

## 11/11 (handoff)
- Revisão completa do Fable feita (21 achados). Correções em 4 PRs empilhados do Fable: #299 (3.8.8 bloqueios: logs do indexador, /f/ assinado, busca no pico), #303 (3.8.9 privacidade), #304 (3.8.10 teto ROSTO_MAX_DIA), #305 (3.8.11 miniaturas aquecidas no R2).
- Dono autorizou ("Manda bala") mergear os 4 em ordem, sem code review. Script em andamento: ready → update-branch se BEHIND → checks verdes → merge → healthz da versão → entrenos2026.com segue "em breve". Para no primeiro erro.
- Passos manuais do dono depois dos merges:
  - após #299: apagar caches rosto-estado-* e execuções antigas do workflow rosto; exigir aprovação para workflows de fork;
  - após #303: dar rekognition:DeleteCollection ao usuário AWS do Worker; anotar a região do bucket R2 em docs/legal/transferencia-internacional.md;
  - antes do #304, se faltarem mais de 2.000 fotos: variável ROSTO_MAX_DIA (ex.: 8000), apagar depois;
  - após #305: deixar o indexador rodar até sumir "miniaturas aquecidas" do log (≈ 10 execuções) antes de lançar;
  - quando a AWS aprovar a cota: copiar pedido → vale em ROSTO_AWS_TPS.
- Decisões pendentes do dono: álbum da turma fora do Google (recomendado sim); repo privado até o lançamento (custo de minutos do Actions e CodeQL); concordância formal da escola para a busca pelo rosto (RIPD).
- AWS: os dois chamados de cota foram respondidos em 09/11 (21:22 e 21:24); a resposta da Amazon chegou mas não foi lida (Gmail inacessível daqui).
- Depois: plano das páginas de ajuda em plano-paginas-3.9.md (3.9.0) e modo telão.
- Prompts: prompt-revisao-completa-fable.txt, prompt-fable-correcoes.txt, prompt-fable-livre.txt, prompt-cowork-3.8.7.txt.
- 11/11: #299, #303, #304, #305 e #306 mergeados; 3.8.12 no ar (moderação só avisa, não esconde). entrenos2026.com segue em breve.
- 11/11: 3.8.13 no ar (cota AWS 20/25). PR #309 (3.9.0): link ?foto= com prévia, cartão stories, /ajuda, ano do evento pelo dono, paleta azul Santa Cruz. Aguardando OK para mergear.
- 12/11: 3.9.0 (#309) e 3.9.1 (#310, Turma em números + botão Ajuda) no ar. #311 (3.9.2, fundo preto do fotos.lucafchala.com) autorizado e mergeando. Pendentes sugeridos: tirar álbum do Google, achados 13 e 15-20 do Fable, nomes de eventos no repo público.

## Handoff 12/11
- No ar: 3.9.2 (fundo preto do fotos.lucafchala.com; amarelo/azul Santa Cruz só nos detalhes). entrenos2026.com segue "em breve". NÃO lançar sem "pode lançar".
- Feito 11–12/11: correções do Fable (#299 #303 #304 #305), moderação só avisa (#306), cota AWS 20/25 (#308), 3.9.0 (#309: link ?foto= com prévia, cartão stories, /ajuda, ano do evento pelo dono, paleta única PALETA_ALBUM), 3.9.1 (#310: /numeros, botão Ajuda nos rodapés), 3.9.2 (#311).
- Lição: rodar `npm run typecheck` antes do push (o #309 falhou nisso); CodeQL pega regex de <script> sem /i.
- Pendente proposto ao dono (sem resposta): tirar o álbum do Google; achados 13 e 15–20 do Fable (13 = sonda de download ignora R2); trocar nomes reais de eventos em tests/docs do repo público.
- Passos do dono: apagar execuções antigas do workflow rosto e caches rosto-estado-*; rekognition:DeleteCollection no IAM do Worker; deixar miniaturas aquecerem; testar no celular pela prévia; decidir estilo do álbum; concordância da escola (RIPD).
- Fable: sessão de "envio pelo site" (prompt-fable-envio-pelo-site.txt) em andamento em outra conversa.
- Índice de páginas: ~/fotos-apres/indice-paginas.txt (fora do repo).

## 12/11 noite — 3.9.3 (desempenho), branch v3.9.3-rapido
- Dono: NÃO fazer noindex nem nomes genéricos. Achados 15–20: texto não encontrado (pedir ao dono). Achado 13 = A1 do #313 do Fable (não refazer).
- Fable abriu #307 (3.10.0), #313 (3.11.0), #312 (4.0.0), rascunhos; a revisão deles está com o Fable.
- Prévia: cookie em ~/entrenos-handoff/.previa-cookies (dono passou a senha para testar; senha NÃO anotada).
- Medido no ar: 1ª abertura de evento 3–5 s no servidor (foto durável do D1 "velha" >6 h → relê Drive); minhas fotos/busca pediam /f/…/360 (nunca aquecida → Google ~1,3 s cada); Android pede 600, PC 300/1000 (fora do aquecimento); R2 sem região na América do Sul (400–900 ms na 1ª cópia de cada largura).
- 3.9.3: snapshot "conferido" (GALERIA_SNAPSHOT_CONFERE_S), grades 360→400, AQUECE_LARGURAS + 300/600/1000 com reaquecimento (quentesLarguras), CSP/Permissions-Policy sem erros do Turnstile.
- Depois (pedidos do dono): código de conduta, guia de contribuição, modelo de issue; avaliar as estatísticas do repositório (index.js 6,4 mil linhas etc.).

## 13/11 manhã — 3.9.4 (PR #315 draft, aguardando OK do dono para merge)
- Cookies/LGPD: só cookies essenciais (__Host-session, previa_*) e de contagem anônima 1 h (fv_, gv_), já na política e no aviso informativo "Usamos cookies essenciais e medição anônima". Guia de cookies da ANPD: banner de CONSENTIMENTO não é exigido para isso. Sem mudança.
- 24 eventos abertos no Pixel 7 (Playwright): todos 200, 1-2,8 s, 0 erros. Cinesanta: pasta do Drive sem imagens ("A pasta não tem fotos").
- Lighthouse PiauiFut (celular, antes): perf 65, TBT 2360 ms, 6170 nós. Gargalo: `dimensiona` (srcset de 1258 miniaturas na abertura) + script challenge-platform da Cloudflare (~1,3 s CPU, painel: Bots/JS detections).
- 3.9.4: srcset sob demanda (IntersectionObserver 1500px), content-visibility nas linhas, barra de navegação no toque, toast "Download iniciado" embaixo (galeria e minhas fotos), meta mobile-web-app-capable, AQUECE_FOTOS_POR_EXECUCAO 3000.
- Vídeos estilo reels: prompt em ~/entrenos-handoff/PROMPT-FABLE-REELS.md (não enviado).
- Aquecimento: rodadas manuais de 600 disparadas em 13/11 (09:07Z ok, outra depois).

## 15/11 — 4.2.0 visual "unslop" (PR #323, rascunho, NÃO mergear sem OK do dono)
- Branch unslop-4.1 (worktree ~/fotos-unslop), sobre main 9ec3446 (#322, 4.1.1). Só aparência: fotos.lucafchala.com (polimento, data curta "27 out 2026" via formatDateCurta; formatDatePT intacta por SEO) e Entre Nós (em breve + prévia: só Open Sans, títulos 600, amarelo só no botão principal/traço sob títulos/seleção/foco, rosto como ação principal, busca no início da linha do tempo, /numeros com um número principal). Álbum segue "em breve". Painel e legais intocados.
- Verificado: npm test 2431/2431, typecheck, lint, verifica:celular 328/0, verifica:previa 45/0, verifica:galeria 356/0, verifica:navegador 36/0 (contra o harness local).
- Capturas antes (produção) e depois (local) em ~/unslop-capturas/{antes,depois}; roteiro da prévia em ~/unslop-capturas/teste-previa.mjs; harness local em ~/unslop-capturas/local (LEIA.md; senha só local). No PR, só capturas de páginas públicas (repo público; prévia tem fotos de alunos). Imagens no branch unslop-4.1-capturas (apagar depois do merge).
- Achados fora do escopo: tela cheia a 1440 com ArrowRight não avança (já em produção); /privacidade com contraste 1,72:1 e alvos <44 px; FNUSC "373 fotos" x 383 miniaturas; 503 intermitente em /dia-do-gala.
- Sugestões ao dono (painel): "Ensino Medio ☹" → "Médio" sem emoji; emoji de "Dia do Amarelinho"; categoria de "Viagem à Alemanha"; capas de Carnaval e Shows no recreio; abertura diz "mande pela pasta" mas o envio é pelo site desde 4.0.0.
- Dono: trocar a senha da prévia no painel (foi usada nos testes; trocar fecha prévias abertas).
- 15/11 (depois): dono pediu de volta o amarelo/azul (cores do Colégio = identidade). Commit 9351b6d no #323: amarelo sólido na linha "Turma 2026 · Colégio Santa Cruz", contorno de "Mandar suas fotos", anos/meses, ícones, links e "+" da ajuda, "Fotos de", número principal e posições do /numeros, em breve; azul nas barras, linha do tempo e linha do rodapé. Saíram só maiúsculas espaçadas, peso 800 e degradês. CI verde.

## 15/11 — PiauiFut medido no ar (4.1.1; #315 já mergeado)
- Pixel 7 + 3G lento + CPU 4×, clique a partir do índice: pedido sai 0,2 s após o toque, página nova entra em 0,5-0,7 s, celular livre em 1,8 s (antes da 3.9.4: travado ~9,5 s montando 1.258 miniaturas — era o "não abre").
- Lighthouse celular PiauiFut: 65 → 81-87; TBT 2.360 → 420-540 ms. Maior JS restante: script de bots da Cloudflare (challenge-platform main.js, 0,5-1,1 s) — depende do painel (Security → Bots), prompt Cowork já dado.
- Servidor: TTFB 0,06-0,4 s. Pendente: o dono dizer em que aparelho/endereço ainda não abre, se persistir.

- 15/11: todas as ações manuais pendentes juntas em ~/entrenos-handoff/prompt-cowork-4.1.txt (A–H). Prompts Cowork antigos ficam só como histórico.

## 15/11 — Prévia permanente (PR #324, draft, base unslop-4.1)
Branch `previa-permanente`: Worker `fotos-previa-permanente` com KV, D1 e R2 próprios e sem cron, em preview.fotos.lucafchala.com e preview.entrenos2026.com. Ainda NÃO publicado: o dono precisa ligar o Workers Builds (deploy `npm run previa:permanente`), pôr os PREVIA_* e restaurar um backup. Conector Cloudflare ainda pendente de autorização.
- 15/11: Cowork fez D (aprovação de fork: todos os externos), E (21 execuções antigas do rosto.yml e 8 caches rosto-estado apagados) e G (pasta Cinesanta do álbum colaborativo VAZIA; os originais em "!Escola - trabalhos" são só MP4). A, B, C, F e H bloqueados por login. Prévia permanente: workers_dev=false; precisa de app do Access cobrindo os hosts preview.* INTEIROS antes de restaurar o backup (o álbum não foi lançado).

## 15/11 — player reels (branch v4.2-reels, ~/fotos-apres, commit WIP local, sem push)
- Rota /galeria/<slug>[/<cap>]/video/<id> (Range, 206/416, R2 primeiro, balde próprio, cópia só no play do byte 0, sem a sonda 0-1 do Safari), CSP media-src 'self' só em página com vídeo.
- Player <video> no PhotoSwipe: autoplay mudo, toque pausa, som 44 px lembrado na sessão, barra slider, espaço, cai no iframe do Drive se falhar. Legenda deixou de engolir toques (pointer-events do PhotoSwipe).
- Testes: tests/galeria-video*.test.js (23), mutação ok; verifica:galeria 381 ok.
- Falta: grade virtual, menos nós por miniatura, versão/CHANGELOG, checagens completas, PR draft.
- Prompt do Fable (revisão completa + liberdade): ~/entrenos-handoff/PROMPT-FABLE-REVISAO.md

## 15/11 — relatório do Cowork (A–H)
- Feito: D (forks: aprovação para todos os externos), E1 (21 execuções do rosto.yml até 10/11 apagadas; ficam as de 11/11 em diante), E2 (8 caches rosto-estado-* apagados; fica rosto-estado-42969010230).
- G: pasta Cinesanta do álbum VAZIA (sem atalho). O original parece ser "!Escola - trabalhos" → "Cinesanta filme" (subpastas) e "CineSanta curta": só MP4 de 0,3–1,4 GB, nenhuma foto. Decisão do dono: atalho para os vídeos? (acima de 512 MB não vai para o R2; toca direto do Drive com Range.)
- Pendente (Cloudflare e AWS deslogados no Chrome do Cowork): A, B, C, F, H.

## 15/11 noite — prompt único do Cowork
- ~/entrenos-handoff/PROMPT-COWORK-UNICO.md substitui todos os anteriores (4.1 e o "novo" da prévia), passos 1–10 em ordem: relatos Cloudflare → app do Access (hosts preview.* inteiros) → Workers Builds fotos-previa-permanente → conferir PIN em janela anônima → só então restaurar backup → painel (só mostrar) → IAM → senha da prévia (dono) → PRs em rascunho → PiauiFut no celular.
- Fable rodando a revisão completa (PROMPT-FABLE-REVISAO.md).
- 15/11 noite: Cowork rodou o PROMPT-COWORK-UNICO.md: só o passo 9 (PRs em rascunho: #323 e #324). Passos 1–8 parados porque a Cloudflare e a AWS estão deslogadas no Chrome do Cowork. Nenhum dado tocado, nenhum backup restaurado. Bloqueio: o dono entrar na Cloudflare naquele Chrome.
- 15/11: v4.2-reels ganhou 'Compartilhar manda o link (?foto=), não o arquivo' (commit local; verifica:galeria 384 ok). Falta: vitest completo, versão/CHANGELOG, PR draft; grade virtual; sugestões de UI/UX ao dono.

## 16/11 — 4.3.0 "só o coração" + reels (PR #325, draft, base main)
- Dono decidiu "Junte": a Seleção (✓) virou favoritas. Topo com filtro Favoritas: Baixar + Compartilhar. Migração única galeria:sel → galeria:fav no aparelho.
- Branch v4.2-reels (~/fotos-apres) agora tem o player reels + Compartilhar com link + o coração; versão 4.3.0 (o #323 fica com a 4.2.0).
- Verificado: vitest 2451/2451, lint, typecheck, verifica:galeria 385/0, celular 328/0, previa 45/0, navegador 36/0 (harness: ~/unslop-capturas/local/servidor-repo.mjs com REPO_FOTOS=<worktree>).
- indice-paginas.txt saiu do repo (entrou sem querer no WIP); cópia em ~/entrenos-handoff/indice-paginas.txt.
- Falta: grade virtual (PR à parte); decidir se o coração fica tocável na grade no celular.

## 17/11 ~12h15 UTC: consolidação das sessões (detalhe em PENDENCIAS-2026-11-17.md)
- No ar: 4.1.1 (healthz `versaoSite`), entrenos2026.com em breve. Nada mergeado hoje: não há aprovação explícita do dono para nenhum PR.
- Prontos e verdes, esperando "aprovo 1-7": #332 (testes), #333 (docs), #326 4.1.2, #328 4.1.3, #329 4.1.4, #330 4.1.5, #331 4.1.7 (vira 4.1.6 se o #327 esperar). Entre eles só conflitam as linhas de versão (CHANGELOG, package.json, package-lock, config.js).
- #327 (4.1.6, Política): esperando a revisão jurídica. #323 (4.2.0): esperando as escolhas na página do unslop, que não foi publicada (falta o token da Cloudflare). #324: esperando o Cowork (Access e Workers Builds); a base precisa ir para main à mão depois do #323.
- #325 (4.3.0): 5 arquivos staged e não commitados em ~/fotos-apres (resolução máxima, fila "tela primeiro"), da sessão A/B arquivada; não mexer sem o "retoma A/B" do dono. O check falha por contraste 4,36:1 na folha de download sobre o visualizador (.g-op/.g-ver-t span). Conflita em código com o #323 (ajuda.js, event.js, galeria.js).
- Branches públicos com capturas (`unslop-4.1-capturas` 564ec46, com fotos reais de alunos; `revisao-2026-11-16-capturas` e420e8a): decisão do dono, NADA apagado.
- O prompt único do Cowork agora fica no PENDENCIAS-2026-11-17.md (substitui o PROMPT-COWORK-UNICO.md).
- ~12h40, Cowork: Access da prévia permanente FEITO (hosts preview.* inteiros, política "fotos painel - admin"). Workers Builds esperando o dono digitar os PREVIA_* e dar Deploy; o 1º build no main falha sem publicar, e depois o branch de produção passa para previa-permanente. R2 fotos-album = ENAM (falta anotar em docs/legal/transferencia-internacional.md). entrenos-em-breve não existe mais. Zona Free, Bot Fight Mode desligado; o "JavaScript detections" ainda não foi conferido.

## 17/11 ~23h UTC: fechamento
- #332 mergeado.
- 4.1.2 a 4.1.6 (#326, #328-#331) e #333 estão prontos.
- #325 (4.3.0) completo em 580884f.
- Todos os merges estão travados no check obrigatório "Dependências": picomatch GHSA-fc5q-39xc-vjpf, sem correção publicada. Precisa do OK do dono para uma exceção com validade até 01/12.
- #323, #324 e #327 seguram. Detalhes em PENDENCIAS-2026-11-17.md.
- 17/11 ~20h30: #325 ganhou o modo rede muito ruim (30c1bca) e a documentação da 4.3.0 revisada. O trabalho solto de outras sessões foi guardado em guarda-tmp-2026-11-17/. Os merges continuam travados na picomatch.

## 17/11 ~23h30 UTC
- #325 com os textos legais do vídeo pelo site (40dad8e). #327 virou 4.1.7 sobre o #331, com o R2 em ENAM (8e53152).
- Prompt único do Cowork: PROMPT-COWORK-2026-11-17-NOITE.txt. Roteiro do lançamento: LANCAMENTO.md. status#67 pronto (base main, c3e5157, rascunho).
- Merges seguem bloqueados pela picomatch até o "exceção" do dono.
