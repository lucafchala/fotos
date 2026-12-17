Prompt do Cowork: rodada K (02/12/2026, noite). Capa de verdade nos vídeos (#401, 6.1.7).

Regras de sempre: não digite senha, chave, token, código nem a chave Pix; não lance o álbum; não mude nada no painel, DNS ou Cloudflare. NÃO APAGUE NADA (no merge, NÃO clique em "Delete branch"). Não mexa no Google Drive. NÃO rode o indexador de rostos à mão.

=== K1. Merge do #401 (6.1.7) ===
K1a. https://github.com/lucafchala/fotos/pull/401 : a base é "main"? Se aparecer "This branch is out-of-date", clique em "Update branch" e espere os checks.
K1b. Todos os checks verdes (inclusive "CodeQL")? Se algum ficar vermelho ou houver conflito: PARE e me copie o nome do check e a mensagem.
K1c. Verde: "Ready for review" → "Create a merge commit" → confirmar. NÃO apague o branch.
K1d. Actions → Deploy: espere ficar verde. https://fotos.lucafchala.com/api/healthz : anote "versaoSite" (esperado 6.1.7).

=== K2. Gerar as capas (workflow à mão) ===
K2a. https://github.com/lucafchala/fotos/actions/workflows/video-leve.yml → "Run workflow" → branch "main" → "Run workflow". (Este é o workflow das versões leves dos vídeos, NÃO o de rostos.)
K2b. Espere terminar. Se o passo "Ensaio do ffmpeg" ficar vermelho: PARE e me copie só as linhas do erro desse passo.
K2c. Verde: copie a última linha do passo "Converte" (começa com "vídeos:"; esperado "capas novas:" perto de 96 e "falhas: 0").

=== K3. Conferir (computador, sem login) ===
K3a. https://fotos.lucafchala.com/galeria/osmun-2026 → chip "Vídeos". Os 17 vídeos aparecem com imagem (pessoas, palco), e não mais como bloco cinza com o play? Se algum ainda estiver cinza, recarregue a página uma vez (o navegador guarda a miniatura antiga por até 4 h) e diga quantos continuam.
K3b. Abra um dos aftermovies: antes de tocar, aparece a mesma imagem no lugar do preto? Ele toca normalmente?

Me devolva K1 (versão e checks), K2c e K3a/K3b. Copie o texto exato de qualquer erro.
