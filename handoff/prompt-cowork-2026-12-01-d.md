Prompt do Cowork: merges retomados, envio pelo site e conferências (01/12/2026, rodada D)

Regras de sempre: não digite senha, chave ou segredo (escreva "sua vez: <o quê>" e pare até o dono dizer que terminou); não copie para a resposta nenhum ID de cliente, chave secreta ou token, nem em parte; não lance o álbum (entrenos2026 continua oculto e "Em breve"); não apague nada (nem branch, nem PR, nem arquivo no Drive); não mude DNS; na Cloudflare, só o que está no bloco 6; na AWS, não clique em nada que mude o plano (só o dono, no 5c).

=== 1. Merges (o dono autorizou ao colar este prompt) ===
O "Dependências" do #385 já está verde: o alerta do cross-spawn virou aviso com prazo até 08/12/2026, no próprio check.
Em https://github.com/lucafchala/fotos/pulls, nesta ordem, um de cada vez:
  #385 → #386 → #387 → #388 → #389 → #390
Para cada um:
1a. Se a base não for "main", clique em "Edit" (ao lado do título) e troque a base para main.
1b. Se aparecer "Update branch", use-o (merge commit). Espere TODOS os checks terminarem.
1c. "Ready for review" (se ainda for rascunho), depois "Merge pull request" com merge commit (não squash). Não apague o branch.
1d. Se o GitHub BLOQUEAR (check obrigatório vermelho, conflito), PARE e copie o texto exato do bloqueio e a parte "Reprovado" do log. Não use bypass.
1e. Espere o deploy desse merge terminar em https://github.com/lucafchala/fotos/actions antes do próximo. Anote número, cor e duração.

=== 2. Produção, depois do último deploy ===
2a. https://fotos.lucafchala.com/api/healthz: copie versaoSite (deve ser 6.1.2) e o bloco "r2" (usoGb, objetos). Compare o usoGb com o que você anotou na rodada anterior (bloco G): caiu, ficou igual ou subiu?
2b. Aba anônima, https://fotos.lucafchala.com/: clique no cartão de um projeto público com fotos (ex.: OsMun). Deve abrir DIRETO a galeria (/galeria/...). Relate o endereço.
2c. Na galeria: há o bloco "Sobre o projeto" abaixo dos créditos, que abre e fecha? O link de cima diz "Todos os projetos"? Há algum link para o Google Drive? (não deve haver)
2d. Abra uma foto e dê clique duplo: o coração aparece e a foto vira favorita, SEM ampliar? Um clique simples amplia?
2e. Página de um projeto de família ou privado (se existir): "Ver e baixar as fotos" funciona? Não deve haver "Prefere o Google Drive?".

=== 3. O álbum em produção (logado como dono; espere 30 min depois do último deploy) ===
"sua vez: entre no painel de produção", se pedir. Abra https://fotos.lucafchala.com/galeria/entrenos2026 .
3a. Índice por ano: copie ano → capítulos. Quantos ainda estão em "Sem data"? Quais?
3b. Confira: "Dia da Tribo 2025", "Carnaval terceiro 2025", "Mostra de PA 2025", "PiauiFest 2025", "Pique Bandeira" e "Teatro Cora em queda" em 2025; "Amarelinhos", "FNUSC", "Dia do Gala 2026" em 2026.
3c. Capítulo "Shows no recreio": copie a ordem das seções (os títulos, de cima para baixo). Devem seguir a ordem dos dias.
3d. Capítulo FNUSC: role a página toda e espere 10 s. As miniaturas pretas de vídeo devem ter virado um bloco cinza com um play no meio. Quantas ainda estão pretas?
Não mude nenhum "Ano do evento".

=== 4. Prévia (depois do deploy do #390) ===
4a. https://preview.fotos.lucafchala.com/api/healthz: versaoSite. Se não for 6.1.2, espere 15 min e olhe de novo; se ainda não for, pule o 4.
4b. Na prévia, "Atualizar agora" em "Festa Junina" e "Shows no recreio" ("sua vez: senha da prévia", se pedir). Relate quantas fotos cada um mostra e se ainda diz "Lista parcial". Deixe o entrenos2026 oculto na prévia.
4c. Ensaio de carga, UMA vez só: https://github.com/lucafchala/fotos/actions/workflows/ensaio-de-carga.yml > Run workflow, base = https://preview.fotos.lucafchala.com, slug = entrenos2026, taxa 17. Copie o bloco final do k6 (só os números; nenhuma linha com /f/). Não repita se falhar.

=== 5. AWS: o plano da conta (só leitura, salvo o 5c) ===
"sua vez: entre na AWS".
5a. Procure o plano em três lugares e copie o texto exato do que achar:
    - https://console.aws.amazon.com/billing/home#/account : a seção "Account plan" ou "Plan" (perto de "Account information");
    - https://console.aws.amazon.com/console/home : um cartão ou faixa com "Free plan", dias restantes ou um botão "Upgrade plan";
    - https://console.aws.amazon.com/billing/home#/freetier : o topo da página.
    Na página Account, copie também a data de abertura da conta, se aparecer.
5b. https://console.aws.amazon.com/billing/home#/bills : abra a fatura de NOVEMBRO 2026 (pode estar "Pending"). Copie o total, a linha "Credits" (se houver) e o total de cada serviço.
5c. SÓ se o 5a mostrar "Free plan": escreva "sua vez: o dono clica em Upgrade plan (passar para o plano pago), para a conta não ser fechada quando os créditos acabarem" e PARE este bloco. Você não clica. Se for "Paid plan", ou se não houver plano nenhum, não faça nada.

=== 6. Envio de fotos pelo site (#320) — o dono autorizou ===
O que liga: três segredos no Worker "fotos". O álbum continua oculto: a página /enviar só abre para o dono enquanto o álbum estiver oculto.
6a. https://console.cloud.google.com/ ("sua vez: entre com a conta dona da pasta do álbum"). Use o projeto da chave da galeria. Em "APIs e serviços > Biblioteca", confirme que "Google Drive API" está ativada (se não estiver, ative).
6b. "APIs e serviços > Tela de consentimento OAuth" (ou "Google Auth Platform"): tipo Externo, nome do app "Álbum Entre Nós", e-mail de suporte = o do dono. Em "Público", clique em "Publicar app" para ficar "Em produção". NÃO deixe em "Teste": em teste o acesso vence em 7 dias. Relate o status final.
6c. "APIs e serviços > Credenciais > Criar credenciais > ID do cliente OAuth", tipo "Aplicativo da Web", nome "fotos envio". Em "URIs de redirecionamento autorizados", acrescente: https://developers.google.com/oauthplayground . Crie. NÃO copie o ID nem a chave secreta para lugar nenhum: o dono usa direto da tela.
6d. Abra https://developers.google.com/oauthplayground/ . Engrenagem (canto superior direito) > marque "Use your own OAuth credentials". "sua vez: cole o ID do cliente e a chave secreta do 6c nos dois campos". Depois, no "Step 1", no campo de baixo, digite o escopo https://www.googleapis.com/auth/drive e clique em "Authorize APIs". "sua vez: entre com a conta dona da pasta do álbum e permita" (se aparecer "app não verificado": Avançado > Acessar). No "Step 2", clique em "Exchange authorization code for tokens". O "Refresh token" aparece na tela: NÃO copie.
6e. dash.cloudflare.com > Workers & Pages > fotos > Settings > Variables and Secrets > Add. Três segredos, tipo "Secret", com estes nomes exatos:
      GOOGLE_OAUTH_CLIENT_ID
      GOOGLE_OAUTH_CLIENT_SECRET
      GOOGLE_OAUTH_REFRESH_TOKEN
    Para cada um: você escreve o nome; "sua vez: cole o valor" (ID do cliente, chave secreta e Refresh token, nessa ordem); depois clique em Deploy/Save. Não mexa em nenhuma outra variável.
6f. Espere 1 min. https://fotos.lucafchala.com/api/healthz : copie "config.envio" (deve ser true) e o bloco "envio" (estado deve ser "ok"; copie livreGb). Se estado for "falha", copie o bloco inteiro e pare.
6g. Logado como dono NO PAINEL DE PRODUÇÃO (a sessão vale em fotos.lucafchala.com), abra https://fotos.lucafchala.com/galeria/entrenos2026/enviar . Se ele mudar sozinho para entrenos2026.com e der "não encontrada", copie o endereço final e pule para o 6i. A página abre? Que capítulos aparecem para escolher? Mande UMA foto de teste qualquer, de preferência com o nome "teste-envio.jpg", num capítulo. Relate a mensagem final da página.
6h. No Google Drive, abra a pasta desse capítulo: o arquivo está lá, com a descrição "Enviado pelo site do álbum."? NÃO apague o arquivo: o dono decide depois.
6i. Aba anônima: https://entrenos2026.com/enviar deve continuar sem abrir para quem não é o dono (o álbum está oculto). Relate o que aparece.

Me devolva, em ordem:
- 1: para cada PR, merge feito ou bloqueio (texto exato), e o deploy (número, cor, duração);
- 2: versaoSite, r2 (e a comparação com o anterior), e 2b a 2e;
- 3: o índice por ano, os "Sem data", a ordem das seções de Shows no recreio e as pretas que sobraram no FNUSC;
- 4: versaoSite da prévia, as fotos de Festa Junina e Shows no recreio, e o bloco do k6;
- 5: o texto do plano (exato), a data de abertura e a fatura de novembro; se houve "sua vez" no 5c;
- 6: o status da tela de consentimento, config.envio, o bloco envio (sem nada secreto), o resultado do teste e o 6i.
Copie o texto exato de qualquer erro.
