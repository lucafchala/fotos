Prompt do Cowork: merges da noite e conferências (01/12/2026, rodada C)

Regras de sempre: não digite senha, chave ou segredo (escreva "sua vez: <o quê>" e pare); não lance o álbum (entrenos2026 continua oculto e "Em breve"); não apague nada (nem branch, nem PR); não mude DNS nem configuração da Cloudflare; não mude nada na AWS; nenhum e-mail, senha ou segredo na resposta.

=== 1. AWS: o plano da conta e a validade dos créditos (só leitura) ===
1a. "sua vez: entre na AWS". Abra https://console.aws.amazon.com/billing/home#/credits. Para cada crédito, copie: nome, valor inicial, valor restante, data de validade (exatamente como aparece) e o status.
1b. No mesmo console, procure "Account plan" (ou "Plano da conta"; pode estar em Billing > Account, ou no topo de https://console.aws.amazon.com/billing/home). Copie o texto exato: a conta está no "Free plan" ou no "Paid plan"? Se houver aviso de "account will be closed", "upgrade" ou uma data de fim, copie o aviso inteiro.
1c. NÃO clique em "Upgrade" nem em nada que mude o plano. Só leia e relate.

=== 2. Merges (o dono autorizou ao colar este prompt) ===
Em https://github.com/lucafchala/fotos/pulls, nesta ordem, um de cada vez:
  #385 → #386 → #387 → #388 → #389
Para cada um:
2a. Abra o PR. Se a base não for "main", clique em "Edit" (ao lado do título) e troque a base para main. Espere os checks recomeçarem.
2b. Clique em "Ready for review" e depois em "Merge pull request" (merge commit, não squash). Não apague o branch.
2c. Se o GitHub BLOQUEAR o merge (check obrigatório vermelho, conflito), PARE e copie o texto exato do bloqueio. Não use "bypass" nem "merge without waiting".
2d. Espere o deploy desse merge terminar em https://github.com/lucafchala/fotos/actions (o workflow de deploy do main) antes de seguir para o próximo. Anote número, cor e duração de cada deploy.
Observação: o check "Dependências" pode estar vermelho por um alerta do pacote cross-spawn (só Windows, só desenvolvimento). Se ele NÃO for obrigatório, pode seguir; se for, pare e me avise.

=== 3. Depois do último deploy: produção ===
3a. https://fotos.lucafchala.com/api/healthz: copie versaoSite (deve ser 6.1.1) e o bloco "r2" (usoGb, objetos).
3b. Aba anônima, https://fotos.lucafchala.com/ : clique no cartão de um projeto público com fotos (ex.: OsMun). Ele deve abrir DIRETO a galeria (/galeria/...), sem passar pela página do projeto. Relate o endereço que abriu.
3c. Na galeria aberta: existe o bloco "Sobre o projeto" abaixo dos créditos? Abre e fecha? O link de cima diz "Todos os projetos"? Há algum link para o Google Drive na página? (deve não haver)
3d. Abra uma foto e dê clique duplo nela: o coração aparece e a foto vira favorita (o coração da barra fica cheio)? A foto NÃO deve ampliar. Depois um clique simples: amplia? Repita no celular se puder (toque duplo).
3e. Abra uma página de projeto de família ou privado (se existir): o botão "Ver e baixar as fotos" continua funcionando? Não deve haver "Prefere o Google Drive?".

=== 4. Datas do álbum (produção, logado como dono; espere 30 min depois do deploy) ===
O álbum continua oculto: entre no painel de produção ("sua vez: entre no painel", se pedir) e abra https://fotos.lucafchala.com/galeria/entrenos2026 .
4a. O índice agrupa por ano. Copie a lista: ano → capítulos. Quantos ainda estão em "Sem data"? Quais?
4b. Se algum estiver em "Sem data", abra esse capítulo, volte ao índice depois de 5 min e diga se ele ganhou ano.
4c. Confira: "Dia da Tribo 2025", "Carnaval terceiro 2025", "Mostra de PA 2025", "PiauiFest 2025", "Pique Bandeira" e "Teatro Cora em queda" ficam em 2025; "Amarelinhos", "FNUSC", "Dia do Gala 2026" em 2026.
Não mude nenhum "Ano do evento".

=== 5. Prévia: listas velhas ===
5a. Na prévia (https://preview.fotos.lucafchala.com/galeria/entrenos2026; "sua vez: senha da prévia" se pedir), capítulos "Festa Junina" e "Shows no recreio": use "Atualizar agora" (só aparece logado no painel da prévia). Depois relate quantas fotos cada um mostra e se ainda diz "Lista parcial".
5b. Volte o entrenos2026 para oculto no painel da prévia, se algo o tiver mostrado.

=== 6. Ensaio de carga: SÓ UM, depois do deploy da prévia ===
6a. Confirme que a prévia já está na 6.1.1: https://preview.fotos.lucafchala.com/api/healthz (versaoSite). Se não estiver, pule o 6.
6b. https://github.com/lucafchala/fotos/actions/workflows/ensaio-de-carga.yml > Run workflow, base = https://preview.fotos.lucafchala.com, slug = entrenos2026, taxa 17. UMA vez só (não repita se falhar).
6c. Copie o bloco final do k6 (só os números; nenhuma linha com /f/).

Me devolva, em ordem:
- 1: créditos (tabela) e o plano da conta, com o texto exato de qualquer aviso;
- 2: para cada PR, merge feito ou bloqueio (texto exato), e o deploy (número, cor, duração);
- 3: versaoSite, r2 e as respostas de 3b a 3e;
- 4: a lista do índice por ano e os que ficaram "Sem data";
- 5: números de fotos de Festa Junina e Shows no recreio;
- 6: o bloco do k6.
Copie o texto exato de qualquer erro.
