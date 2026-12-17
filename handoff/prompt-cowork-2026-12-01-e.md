Prompt do Cowork: vídeo sem travar (01/12/2026, rodada E).

=== 0. Antes de tudo ===
Só comece depois que o #390 da rodada D estiver com merge feito e o deploy dele verde (healthz em 6.1.2). Se ainda não estiver, termine a rodada D primeiro e volte aqui.
O álbum lança sozinho em 9/12 às 16h (contagem ligada pelo dono): NÃO mexa na data nem no "Lançamento marcado".

Regras de sempre: não digite senha, chave ou segredo (escreva "sua vez: <o quê>" e pare); não lance o álbum; não apague nada (nem branch, nem PR); não mude DNS nem configuração da Cloudflare; nenhum segredo na resposta.

=== 1. Merge do #391 (o dono autorizou ao colar este prompt) ===
1a. https://github.com/lucafchala/fotos/pull/391 . Se a base não for "main", "Edit" > base main. Se aparecer "Update branch", use-o (merge commit). Espere TODOS os checks.
1b. "Ready for review", depois "Merge pull request" (merge commit). Não apague o branch. Se BLOQUEAR, pare e copie o texto exato.
1c. Espere o deploy terminar em https://github.com/lucafchala/fotos/actions . Anote número, cor e duração.
1d. https://fotos.lucafchala.com/api/healthz : versaoSite deve ser 6.1.3. Copie também o bloco "r2".

=== 2. Gerar as versões leves (uma vez) ===
2a. https://github.com/lucafchala/fotos/actions/workflows/video-leve.yml > Run workflow (branch main) > Run workflow. UMA vez.
2b. Pode levar horas. Volte quando terminar (verde ou vermelho). Copie as ÚLTIMAS linhas do passo "Converte" (só números: "vídeos: ...; já prontos: ...; convertidos agora: ...; falhas: ...; enviados: ... MB" e, se houver, "R2 no teto" ou "Tempo esgotado"). Se o passo "Ensaio do ffmpeg" falhar, copie o erro dele.
2c. Se aparecer "Tempo esgotado", rode MAIS UMA vez e relate de novo. Se aparecer "R2 no teto", não rode de novo.
2d. https://fotos.lucafchala.com/api/healthz : copie o bloco "r2" de novo.

=== 3. Conferir tocando (logado como dono, produção) ===
3a. Abra https://fotos.lucafchala.com/galeria/entrenos2026 , entre no capítulo FNUSC e abra um vídeo grande. Ele começa em quanto tempo? Trava em algum momento? Pule para o meio: volta a tocar em quanto tempo?
3b. Repita no celular, no 4G se puder.
3c. No computador, com F12 > Network: clique no pedido do vídeo (".../video/...?q=1080") e copie os cabeçalhos de resposta "X-Fonte" e "Server-Timing". X-Fonte deve ser "leve".

Me devolva: 1 (merge, deploy, versaoSite, r2), 2 (as linhas do log, o r2 antes e depois), 3 (o tempo para começar, se travou, os cabeçalhos).
