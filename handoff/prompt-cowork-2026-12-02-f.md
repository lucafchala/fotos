Prompt do Cowork: rodada F (02/12/2026)

Regras de sempre: não digite senha, chave ou segredo (escreva "sua vez: <o quê>" e pare até o dono dizer que terminou); não copie para a resposta nenhum ID de cliente, chave secreta ou token; não lance o álbum; não apague nada (nem branch, nem PR, nem arquivo no Drive); não mude DNS; na AWS, não clique em nada que mude plano ou cobrança.

O que já está feito (não repita): #391 entrou, a produção está na 6.1.3 e a galeria do OsMun não tem mais "drive.google.com" no código-fonte (conferido). NÃO rode o workflow "video-leve": eu já rodei, e ele parou no próprio ensaio do ffmpeg (erro do teste, não da conversão). A correção vem num PR novo (bloco 1).

=== 1. PR novo: visor rápido + correção do video-leve ===
1a. Em https://github.com/lucafchala/fotos/pulls, abra o #394 "Visor rápido (6.1.4)" (branch visor-rapido, base main). Espere TODOS os checks ficarem verdes. Se algum ficar vermelho, PARE e copie o texto exato.
1b. "Ready for review", depois "Merge pull request" com merge commit (não squash). Não apague o branch.
1c. Espere o deploy terminar em https://github.com/lucafchala/fotos/actions. Anote número, cor e duração. Depois, https://fotos.lucafchala.com/api/healthz : copie versaoSite (deve ser 6.1.4) e o bloco "r2".
1d. Aba anônima, https://fotos.lucafchala.com/galeria/osmun-2026 : abra uma foto e passe 10 fotos seguidas com a seta, rápido. Elas aparecem nítidas logo, ou ficam borradas/pretas por um tempo? Repita no celular, deslizando, se puder.

=== 2. Vídeos leves (depois do 1) ===
2a. https://github.com/lucafchala/fotos/actions/workflows/video-leve.yml > Run workflow (branch main). UMA vez. Ele pode levar horas; não precisa esperar parado.
2b. Quando terminar, copie a cor, a duração e as últimas 15 linhas do passo "Converte" (só contagens; não deve haver nomes nem ids). Se falhar, copie o erro e NÃO rode de novo.
2c. Com ele verde: aba anônima, https://fotos.lucafchala.com/galeria/osmun-2026 , abra um vídeo. Ele começa a tocar em quanto tempo, mais ou menos? Trava no meio? Se souber abrir as ferramentas do navegador (F12 > Rede), clique no pedido ".../video/..." e copie o cabeçalho "X-Fonte" (deve ser "leve").

=== 3. Ensaio de carga, uma vez, só na prévia ===
3a. Em https://preview.fotos.lucafchala.com/dashboard , no entrenos2026, anote como estão "Visível", "Em breve" e a data/contagem do lançamento.
3b. Marque "Visível" e DESMARQUE "Em breve" (só na prévia). Rode https://github.com/lucafchala/fotos/actions/workflows/ensaio-de-carga.yml > Run workflow, base = https://preview.fotos.lucafchala.com, slug = entrenos2026, taxa 17. UMA vez.
3c. Logo que terminar, volte a prévia para exatamente como estava no 3a (inclusive a data/contagem) e confirme "Oculto · Em breve". Na PRODUÇÃO não mexa em nada disso.
3d. Copie o bloco final do k6 (só os números; nenhuma linha com /f/). Se falhar, não repita.

=== 4. Pendências da rodada D ===
4a. (2e) Logado como dono no painel de produção: ache um projeto de família ou privado e abra a página dele. "Ver e baixar as fotos" funciona? Aparece "Prefere o Google Drive?" (não deveria)?
4b. Em https://fotos.lucafchala.com/galeria/entrenos2026 , capítulo do PiauiFut: quais subpastas/anos aparecem e quantas fotos em cada? Copie também os nomes de 3 arquivos de exemplo de cada ano (só o nome do arquivo). Não mude nenhum "Ano do evento".
4c. No Google Drive, na pasta "Banda do Clovis" do capítulo Shows no recreio: copie o nome de 3 arquivos e, em um deles, a "data de criação"/"data da foto" que o Drive mostra (clique com o direito > Informações do arquivo).

=== 5. AWS: créditos (só leitura) ===
"sua vez: entre na AWS", se pedir.
5a. https://console.aws.amazon.com/billing/home#/credits : copie cada crédito (nome, valor restante, data de validade, status).
5b. https://console.aws.amazon.com/billing/home#/bills : o mês de DEZEMBRO 2026 até agora — total e total de cada serviço.
5c. https://console.aws.amazon.com/costmanagement/home#/budgets : existe algum orçamento/alerta? Copie nome e valor. Não crie nada.

Me devolva, em ordem: 1 (checks, deploy, versaoSite, r2, como as fotos passaram); 2 (resultado do workflow e do vídeo tocando); 3 (o bloco do k6 e a confirmação de que a prévia voltou); 4a a 4c; 5a a 5c. Copie o texto exato de qualquer erro.
