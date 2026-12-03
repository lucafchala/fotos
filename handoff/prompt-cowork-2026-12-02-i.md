Prompt do Cowork: rodada I (02/12/2026, noite). É o que sobrou das rodadas G e H, mais o merge do #400.

Regras de sempre: não digite senha, chave, token, código nem a chave Pix (escreva "sua vez: <o quê>" e pare até o dono dizer "pronto"); não lance o álbum; não mude "Em breve", "Visível" nem a data/contagem do lançamento; não mude DNS nem a segurança da Cloudflare. NÃO APAGUE NADA: nenhum branch (no merge, NÃO clique em "Delete branch"), PR, arquivo, pasta, objeto do R2, coleção ou rosto da Amazon Rekognition. NÃO rode o indexador de rostos à mão. Não mexa no Google Drive.

Recados do dono:
- #392: NÃO precisa do comentário "Já entrou pelo #394". Deixe como está.
- #398: continua parado (sem merge). #393: sem merge até depois de 09/12.

=== I1. Merge do #400 (6.1.6) ===
I1a. https://github.com/lucafchala/fotos/pull/400 : a base é "main"? Se aparecer "This branch is out-of-date", clique em "Update branch" e espere os checks.
I1b. Todos os checks verdes (inclusive "CodeQL")? Se algum ficar vermelho ou houver conflito: PARE e me copie o nome do check e a mensagem.
I1c. Verde: "Ready for review" → "Create a merge commit" → confirmar. NÃO apague o branch.
I1d. Actions → Deploy: espere ficar verde. https://fotos.lucafchala.com/api/healthz : anote "versaoSite" (esperado 6.1.6).

=== I2. Sua vez (dono): entrar no painel ===
Escreva: "sua vez: entre no painel de produção (fotos.lucafchala.com/dashboard)". Pare até o dono dizer "pronto". Depois pergunte e anote (é o H5a): o quadro de verificação apareceu? O botão "Entrar" liberou? O login entrou?

=== I3. Conferências no site (logado como dono, no computador) ===
I3a. (G3a) Painel de produção, entrenos2026: "Atualizar agora" (ou o botão que relê o Drive). Espere terminar.
I3b. (G3c) https://fotos.lucafchala.com/galeria/entrenos2026 : aparecem os 4 cartões PiauiFut 2023, 2024, 2025 e 2026, cada um no seu ano? Copie o número de fotos de cada um e a soma (era 1.264 no "PiauiFut" antigo). O cartão "PiauiFut" antigo sumiu?
I3c. (G3d) Abra o "PiauiFut 2026": as fotos aparecem, com os créditos (chala, mag, etc.)?
I3d. (G3e) Na prévia, https://preview.fotos.lucafchala.com/galeria/entrenos2026 : os mesmos 4 cartões? (só olhar)
I3e. (H2b) Capítulo "Shows no recreio": a Banda do Clovis aparece perto do fim de agosto, e não no fim do capítulo?
I3f. (H2c) Toque em "Achar minhas fotos pelo rosto" (NÃO envie selfie, só olhe). No topo, em destaque: "A selfie não fica guardada"? A caixa diz "Autorizo o uso desta selfie, um dado biométrico, só para procurar as minhas fotos neste álbum, agora..."? No FIM da janela, em texto cinza, "Não quero aparecer na busca": toque nele. A caixa troca para "Autorizo guardar o código do meu rosto só para me tirar da busca..."? Feche com Cancelar. A abertura do álbum NÃO tem mais "Não quero aparecer na busca" nem "Ver os eventos"?
I3g. (H2f) Painel → entrenos2026 → "Atualização da galeria" (ou nome parecido): qual período está escolhido? Só anote; NÃO mude.
I3h. (H2g) Faça o H2g da sua cópia, só a parte do computador.
I3i. (H5c) Painel → entrenos2026: o campo da chave Pix está preenchido? Responda só "sim" ou "não" (NÃO copie a chave).

=== I4. Conferir o #400 em produção (computador) ===
I4a. Na home, tocar no cartão do OsMun abre a PÁGINA do projeto (não a galeria). "Ver e baixar as fotos" abre uma janela com dois destaques no topo ("Sem print, por favor" e "Postou? Marque @lucafchala") e sem o guia final "Para redes sociais".
I4b. Na galeria do OsMun: sem "Sobre o projeto"; o topo diz "‹ Página do projeto"; as fotos vêm primeiro (vídeos no fim); chips "Fotos 262" e "Vídeos 17"; tocar em "Vídeos" mostra só os 17. Se a ordem ainda for a velha, "Atualizar agora" no painel e olhe de novo.
I4c. Abra uma FOTO (não vídeo): aparece uma vez um balão "Toque em Baixar para ter a foto em qualidade máxima" perto do botão "Baixar"? O título da foto não fica embaixo do botão "Baixar"?
I4d. Clique em "Baixar" (o botão grande): o download começa direto, sem janela de opções? Anote o nome do arquivo baixado. O ícone de baixar do alto ainda abre a janela com as opções?
I4e. Passe umas 20 fotos e feche (X): a galeria fica na última foto vista?

=== I5. Rostos (só olhar) ===
I5a. (H2e) https://github.com/lucafchala/fotos/actions/workflows/rosto.yml : a próxima execução AGENDADA depois do merge do #396 (não dispare à mão) fica rodando por horas, com "volta 1", "volta 2"... no passo "Indexa"? Anote a hora em que começou. Se ficar VERMELHA, copie só as linhas com números e o nome do passo que falhou (nunca copie IDs).

Me devolva: I1 (versão e checks), I2 (H5a), I3a a I3i, I4a a I4e, I5a. Copie o texto exato de qualquer erro.
