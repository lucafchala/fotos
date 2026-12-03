Prompt do Cowork: rodada H (02/12/2026). Fazer DEPOIS de terminar as rodadas F e G.

Regras de sempre: não digite senha, chave, token, código nem a chave Pix (escreva "sua vez: <o quê>" e pare até o dono dizer "pronto"); não lance o álbum; não mude "Em breve", "Visível" nem a data/contagem do lançamento; não mude DNS nem configuração de segurança da Cloudflare (WAF, Bot Fight Mode), salvo onde um passo disser que o dono autorizou. NÃO APAGUE NADA: nenhum branch (no merge, NÃO clique em "Delete branch"), PR, arquivo, pasta, objeto do R2, coleção ou rosto da Amazon Rekognition. NÃO rode o indexador de rostos à mão. Não mexa no Google Drive nesta rodada.

=== H1. Merges, nesta ordem (#395, #396, #397, #400; o #398 NÃO) ===
São PRs empilhados. Merge, um por vez, com "Create a merge commit". Depois de cada um, espere o deploy (Actions → Deploy) ficar verde antes do próximo.
H1a. #395 (Seção sem hora de captura + R2 a 200 GB). Tire do rascunho ("Ready for review") e faça o merge. Deploy verde? https://fotos.lucafchala.com/api/healthz : anote "versaoSite" (esperado 6.1.5).
H1b. #396 (Indexador de rostos em laço). ANTES do merge, confira que a base dele virou "main" (o GitHub troca sozinho quando o #395 entra). Se ainda estiver "secao-sem-exif", clique em Edit ao lado do título e troque a base para main. Checks verdes? Merge. Deploy verde?
H1c. #397 (Aceite da busca pelo rosto). Mesma coisa: base = main, checks verdes, merge, deploy verde.
H1d. #398 (Home): NÃO faça merge. O dono não pediu isso; fica parado.
H1g. #400 (Galeria: vídeo depois das fotos, filtro Fotos/Vídeos, cartão abre a página do projeto, destaques nas janelas, Entre Nós mais limpo, visor que não perde o lugar, Baixar em um toque e foto no dia do download, 6.1.6). Depois do #397: base = main, checks verdes, "Ready for review", merge, deploy verde.
healthz "versaoSite" no fim (esperado 6.1.6).
Conferir depois do #400 (no computador; o iPhone é do dono): na home, tocar no cartão do OsMun abre a PÁGINA do projeto (não a galeria). Lá, "Ver e baixar as fotos" abre a galeria: não tem "Sobre o projeto", o topo diz "‹ Página do projeto", as fotos vêm primeiro (vídeos no fim) e aparecem os chips "Fotos 262" e "Vídeos 17". Tocar em "Vídeos" mostra só os 17. Abrir uma foto, passar umas 20 e fechar: a galeria fica na última foto vista. Se a ordem ainda for a velha, use "Atualizar agora" no painel e olhe de novo.
Se um check ficar vermelho, ou um PR mostrar conflito: PARE e me copie o nome do check e a mensagem.
H1e. Feche o PR #392 (Dependabot cross-spawn) SEM merge, com o comentário: "Já entrou pelo #394 (cross-spawn 7.1.2)." NÃO apague o branch dele.
H1f. #393 (Dependabot, ferramentas: wrangler, eslint, workers-types): NÃO faça merge (troca a ferramenta de deploy a 7 dias do lançamento; fica para depois de 09/12). Só anote se os checks estão verdes.

=== H2. Conferir em produção, depois de H1 ===
H2a. (removido: o #398 não entra)
H2b. Logado como dono, https://fotos.lucafchala.com/galeria/entrenos2026 : capítulo "Shows no recreio": a Banda do Clovis aparece perto do fim de agosto, e não mais no fim do capítulo? (A listagem pode levar até 10 min para se refazer; se não mudou, "Atualizar agora" no painel e olhe de novo.)
H2c. Na mesma galeria, toque em "Achar minhas fotos pelo rosto" (NÃO envie selfie, só olhe): a caixa diz "Autorizo o uso desta selfie, um dado biométrico, só para procurar as minhas fotos neste álbum, agora..."? Toque em "Não quero aparecer na busca": a caixa troca para "Autorizo guardar o código do meu rosto só para me tirar da busca..."? Feche com Cancelar.
H2d. https://fotos.lucafchala.com/privacidade#busca-rosto : aparecem os itens "Prova do consentimento" e "Menores de 18 anos"? Data no topo: "Atualizada em 2 de dezembro de 2026"?
H2e. https://github.com/lucafchala/fotos/actions/workflows/rosto.yml : a PRÓXIMA execução depois do merge do #396 (agendada; não dispare à mão) fica rodando por horas, com grupos "volta 1", "volta 2"... no passo "Indexa"? Anote a hora em que começou. Execuções "cancelled" na fila são normais. Se uma ficar VERMELHA, copie só as linhas com números/contagens e o nome do passo que falhou (o log é público; nunca copie IDs).
H2f. Painel de produção → entrenos2026 → "Atualização da galeria" (ou nome parecido): qual período está escolhido (10 min, 1 h, 6 h, 24 h)? Só anote; NÃO mude.

=== H3. Teto de fotos por dia do indexador (decisão do dono) ===
Hoje a variável do repositório ROSTO_MAX_DIA = 300: se a turma puser mais de 300 fotos num dia, o resto só entra na busca no dia seguinte. Cada foto custa ~US$ 0,002 na AWS (os créditos acabaram).
Valor que o dono escolheu: ______ (se estiver em branco, NÃO mude nada e pule para H4).
Se tiver valor: https://github.com/lucafchala/fotos/settings/variables/actions → ROSTO_MAX_DIA → editar → o valor acima → salvar. Anote o valor antigo e o novo.

=== H4. HTTPS do entrenos2026.com (#382) ===
Se o prompt ~/entrenos-handoff/prompt-cowork-2026-12-01-https.md ainda NÃO foi feito, faça-o agora (o dono já autorizou "Always Use HTTPS" na zona entrenos2026.com). Se já foi, só confira: http://entrenos2026.com/ responde 301 para https? Anote.

=== H5. Conferências rápidas ===
H5a. (#178) Saia do painel de produção e entre de novo, num navegador SEM bloqueador de anúncios: o quadro de verificação aparece, o botão "Entrar" libera e o login entra? (A senha quem digita é o dono: "sua vez".)
H5b. (#378) https://fotos.lucafchala.com/galeria/fnusc : ainda há miniaturas pretas que não são vídeo, ou fotos repetidas? Na galeria do OsMun, os créditos ainda mostram uma linha "Videos = Vídeos" (ou parecida, repetida)? Copie o texto exato.
H5c. Pix: painel de produção → entrenos2026 → o campo da chave Pix está preenchido? Responda só "sim" ou "não" (NÃO copie a chave).
H5d. Search Console (https://search.google.com/search-console), propriedade entrenos2026.com: quantas páginas indexadas, quantas "noindex" e quantas com 404? Tem sitemap enviado? Só anote, não envie nada.
H5e. Os outros sites do dono (dash, paste e url; o dono diz os endereços se você não souber): algum mostra aviso do lançamento do álbum? Só anote o que aparece.
H5f. (#132, WAF/Bot Fight Mode) NÃO mexa: fica para o dono decidir.

Me devolva: H1a a H1f (versões, checks, erros), H2a a H2f , H3 (feito ou pulado), H4, H5a a H5e. Copie o texto exato de qualquer erro.
