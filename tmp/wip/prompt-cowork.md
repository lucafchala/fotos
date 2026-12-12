Você vai me ajudar a pôr no ar a **festa de formatura** no álbum "Entre Nós" (entrenos2026.com). O código já está pronto no PR #416 do repositório lucafchala/fotos. Falta a parte que só eu faço com as minhas contas: Google Drive, Cloudflare, GitHub e o painel do site. Faça um passo de cada vez, me mostre o resultado e só siga quando eu confirmar.

## Como funciona (para você entender o que está montando)

- A festa é um **projeto separado** no painel, com acesso "Só aprovados". No álbum ela aparece como um cartão com cadeado ("Só para a turma"), sem foto, no endereço entrenos2026.com/<slug>.
- Quem abre a festa pede acesso: digita o nome e tira uma selfie. Eu ou a Mag (editora do álbum) aprovamos olhando a selfie. A lista dos formandos só marca o pedido como "na lista" ou "fora da lista"; ela não aprova ninguém.
- A pasta da festa no Drive fica **FORA** da pasta "Entre Nós". A pasta do álbum é aberta por link, e uma subpasta dentro dela seria vista sem aprovação.

## Regras (valem do começo ao fim)

1. **Não faça o merge do PR nem nenhum deploy** sem eu escrever aqui "pode fazer o merge". O merge põe o site em produção.
2. **A lista dos formandos** (nomes de menores) só vai para um lugar: o campo "Lista de formandos" do site (passo 7). Ela não vai para o GitHub (issue, PR, comentário, commit), para planilha, para e-mail, para grupo de WhatsApp nem para nenhum arquivo.
3. **O e-mail da Mag** não é escrito em lugar nenhum além do compartilhamento do Drive.
4. **O link da pasta da festa no Drive** vai só no campo do painel. Não mande para ninguém.
5. **O arquivo de backup do banco (passo 1)** tem IPs e nomes. Ele fica numa pasta só minha no computador. Não vai para OneDrive ou Google Drive compartilhado, para o repositório nem para e-mail.
6. Não mexa em nenhum outro projeto do painel nem em nenhuma outra configuração.
7. Se algo der diferente do que está escrito aqui, pare e me conte. Não contorne.

## ANTES do merge

### 1. Backup do banco de consentimento (Cloudflare D1)

É obrigatório antes de um deploy com migração de banco, e este PR tem uma (`migrations/0007_acesso.sql`).

No terminal (PowerShell), numa pasta só minha (por exemplo `Documentos\backups-fotos`):

```
npx wrangler login
npx wrangler d1 export fotos-consent --remote --output=fotos-consent-2026-12-12.sql
```

(Troque a data pela de hoje.) Confira se o arquivo existe e tem mais de alguns KB. Se não houver terminal, ou se o `wrangler` não estiver instalado, pare e me avise; eu rodo os dois comandos.

### 2. A pasta da festa no Google Drive

1. No **Meu Drive**, crie a pasta "Festa de formatura" **fora** da pasta "Entre Nós" (não dentro dela, nem dentro de nenhuma subpasta dela).
2. Crie dentro dela uma subpasta por capítulo. **Pergunte-me os nomes dos capítulos** antes de criar (por exemplo "Pista", "Fotógrafo"). A ordem e o nome aparecem no site.
3. Em **cada** capítulo, crie duas subpastas: `chala` e `mag`. Não crie a pasta `!turma`: só eu e a Mag subimos fotos.
4. Compartilhe a pasta "Festa de formatura":
   - "Acesso geral" → **"Qualquer pessoa com o link" · Leitor**. É assim que o site lê as fotos; o link nunca aparece no site.
   - Adicione a **Mag como Editora**. O e-mail dela está no compartilhamento da pasta "Entre Nós"; copie de lá e não escreva em outro lugar.
5. Copie o link da pasta "Festa de formatura" e guarde só para o passo 5.

### 3. Conferir o PR #416

Abra github.com/lucafchala/fotos/pull/416 e me diga:
- se todas as verificações (checks) estão verdes;
- se há algum comentário ou revisão sem resposta.

Não marque como "Ready for review" e não faça o merge. Espere eu escrever "pode fazer o merge".

## O merge (só com a minha ordem)

### 4. Merge e deploy

Quando eu escrever "pode fazer o merge":
1. No PR #416, clique em "Ready for review" e depois em **"Merge pull request"** (o merge normal, que é o padrão do repositório; não use "Squash").
2. Abra a aba Actions e acompanhe o workflow de deploy até o fim.
3. No log, confira duas coisas:
   - a migração `0007_acesso` foi aplicada;
   - a linha `Resultado: N ok, 0 falha(s)` do smoke tem **0 falha(s)**.
4. Abra fotos.lucafchala.com/api/healthz e me diga o `versaoSite`. Tem de ser 6.3.0.

Se o deploy falhar, pare e me mostre o log. Não tente de novo por conta própria.

## DEPOIS do deploy

### 5. Criar o projeto da festa no painel

Em fotos.lucafchala.com/dashboard (eu entro com a minha senha, não peça para eu digitar aqui):

1. Clique em **"Novo evento"** e preencha:
   - **Nome:** Festa de formatura
   - **Slug:** `festa-de-formatura`. Confirme comigo antes de salvar, porque ele **não muda depois**. Ele não pode ter o nome de um evento que já existe no álbum (confira na linha do tempo de entrenos2026.com).
   - **Data:** pergunte-me a data da festa. É ela que decide onde o cartão entra na linha do tempo.
   - **Link da pasta do Google Drive:** o link do passo 2.
2. Em **Acesso e LGPD**, escolha **"Só aprovados"**. Aparecem os campos:
   - **Álbum onde aparece:** Entre Nós
   - **Aparelhos por pessoa:** 2
   - **Mostrar o cartão no álbum:** ligado
3. No bloco do álbum, ligue:
   - **Galeria por capítulos** (uma página por evento/subpasta);
   - **Busca pelo rosto (galeria por capítulos)**.

   Se quiser, escreva também um texto de abertura curto (pergunte-me).
4. Salve. Se o painel recusar dizendo que a pasta está **dentro da pasta do álbum**, a pasta do passo 2 ficou no lugar errado: pare e me avise.
5. Confira em entrenos2026.com que o cartão "Só para a turma", com o cadeado, aparece na linha do tempo, na posição da data.

### 6. Ligar a busca pelo rosto da festa (GitHub)

1. Em github.com/lucafchala/fotos → Settings → Secrets and variables → Actions → aba **Variables**, edite **`ROSTO_SLUGS`**.
2. O valor de hoje é `entrenos2026`. Passa a ser `entrenos2026,festa-de-formatura` (vírgula, sem espaço; use o slug do passo 5).
3. Não mexa em nenhum secret nem em outra variável.

O indexador da festa só vai ter o que indexar depois do passo 8, quando houver fotos.

### 7. Colar a lista dos formandos

1. No painel, abra o card da festa → **"Pedidos de acesso"** (ou abra fotos.lucafchala.com/acesso/festa-de-formatura).
2. No campo **"Lista de formandos"**, cole a lista que está no fim desta mensagem **exatamente como está**. Títulos, numeração, negrito e a nota final saem sozinhos.
3. Clique em **"Salvar a lista"** e me diga quantos nomes a página contou. Tem de dar perto de 227.

### 8. Fotos e capas

1. Eu e a Mag subimos as fotos nas pastas `chala` e `mag` de cada capítulo. Você não sobe nem apaga nenhuma foto.
2. Quando eu avisar que as fotos estão lá, abra **uma vez cada capítulo** da festa com o painel logado (entrenos2026.com/festa-de-formatura → cada capítulo). A capa e a contagem de cada capítulo só são gravadas nessa primeira visita.

### 9. Teste de ponta a ponta

1. Numa **janela anônima**, abra entrenos2026.com/festa-de-formatura. Tem de aparecer a tela de pedir acesso, **sem nenhuma foto**.
2. Eu faço um pedido de teste pelo meu celular, em aba anônima, com o nome "Teste Luca".
3. Você o aprova na página de pedidos (passo 7).
4. Eu reabro no celular. Tem de aparecer "Você entrou como Teste Luca" e as fotos.
5. Depois, em "Quem já entrou", clique em **"Cancelar acesso"** do "Teste Luca".

### 10. Avisar a turma

Escreva um **rascunho** de mensagem para o grupo da turma, curto e no meu tom:

> entra em entrenos2026.com/festa-de-formatura, pede acesso com uma selfie, e a gente aprova. Só abre no celular que pediu.

Mostre o rascunho para mim. **Você não manda nada**: eu mando.

## Uma decisão que fica comigo

Por quanto tempo os registros de quem foi aprovado ficam guardados (hoje: "enquanto o projeto existir"). Me pergunte no fim e anote a resposta. Eu passo para quem cuida do código.

---

LISTA DOS FORMANDOS (cole abaixo exatamente como recebeu):

[COLE AQUI A LISTA]
