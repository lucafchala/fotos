---
paths:
  - "src/{acesso,acesso-prova,controle,galeria-acesso,senha-previa,limpa-navegador}.js"
  - "src/rota-{acesso,entrada,previa,dominio,paginas,galeria,foto,drive}.js"
  - "src/ui/{acesso,entrada,aguarde,em-breve}.js"
---

# Quem pode ver o quê

Três perguntas, uma função para cada. Rota nova chama a função; um `if` próprio foi como cinco rotas passaram a discordar.

| Pergunta | Função |
| --- | --- |
| O público já pode ver este álbum? | `albumAbertoAoPublico()` (`src/albuns.js`); `albumLancado`, `albumSurpresa` e `albumListado` saem dela |
| Este visitante entra nesta galeria? | `podeVerGaleria()` (`src/galeria-acesso.js`) |
| O projeto tem senha, código, aprovação ou validade vencida? | `portaoDoProjeto()` (`src/rota-entrada.js`): `ok`, `vencida` ou `entrada` |

- **Antes do lançamento nada vaza.** O repositório e os logs do Actions são públicos; álbum surpresa não aparece em sitemap, `/api/recentes`, home nem log (`tests/album-publico.test.js`).
- **Família e privado é consentimento, não sigilo:** a declaração registra o uso, e o link liberado abre para quem o tiver. Quem não tem acesso volta à página do projeto; pedido de arquivo recebe 403, porque um redirecionamento salvaria a página no lugar da foto.
- **Evento só para a turma (`accessType: 'aprovacao'`) é barreira de verdade.**
  - O cartão com cadeado não leva `ix-card` nem `data-cap`: o indexador segue esses links com um token que passa em qualquer portão, e as fotos da festa iriam para o índice do álbum.
  - Os cancelados vêm do D1, com 30 s de memória. D1 fora e sem cópia recente: ninguém entra.
  - O cookie leva o id do projeto, para um projeto novo com o mesmo slug não herdar quem foi cancelado. O slug não muda.
  - A prévia por senha nunca vale aqui. A pasta da festa fica fora da pasta do álbum, que é aberta por link.
  - A lista dos formandos é de menores: nunca no repositório, só no D1. Nos testes, nomes fictícios.
  - `al-card al-fechado` e `id="ac-form"` são lidos pelo status.lucafchala.com; renomear deixa a sonda cega.
- **Câmera:** o site manda `camera=()`; a página que a usa pede `{ camera: true }` aos cabeçalhos, senão o `getUserMedia` falha mesmo com a permissão dada.
- **Controle por projeto** (senha, código, aprovação; entrar por um basta): `controleSenha`, `controleGeracao` e `controleGeracaoEmail` ficam fora de `DEFAULT_EVENT` de propósito, só o servidor mexe. Subir a geração derruba quem entrou.
- **O código por e-mail não revela a lista:** a resposta é igual para quem está e quem não está nela. Consulta e envio rodam em `waitUntil`.
- **Quem sai recebe uma página, não um redirecionamento** (`respondeLimpando`): o Safari ignora `Clear-Site-Data` num 302. Cookie novo de acesso entra na lista dos que ela apaga, e banco novo no navegador entra no script dela (`tests/limpa-navegador.test.js`).
- **Cookie é por domínio:** o acesso do álbum mora em `entrenos2026.com`; quem chega pelo `fotos.lucafchala.com` é levado para lá.
- **Vencida:** 410 na página, 404 em fotos e downloads, fora do sitemap. Nada é apagado.
