---
paths:
  - "src/{rosto,busca,busca-regras,rota-busca,disparo,rele-albuns,saidas,aviso,rota-aviso,aws}.js"
  - "src/ui/indice-comum.js"
  - "scripts/rosto-indexa.mjs"
  - ".github/workflows/rosto.yml"
---

# Busca pelo rosto e indexador

Guia completo em `docs/ROSTO.md`.

- **Cada foto indexada é paga, e o índice nunca é apagado sozinho** (regra do dono). Nenhum caminho automático apaga rostos de foto que continua no álbum, nem por filtro novo, pasta renomeada ou foto que some por um tempo. `tests/rosto-indice-nunca-apaga.test.js` prova cada um.
- **Leitura incompleta do álbum não conclui nada:** nenhuma foto é dada como fora, nada é apagado, e a volta não é anotada.
- **O indexador roda quando o site pede** (`pendenciaDoAlbum`, `disparo.js`), não em laço. O que precisar mudar o trabalho dele entra em `assinaturaDoAlbum`; pedido que não adianta espaça sozinho.
- **O log do Actions é público:** o script só imprime contagens e o tipo do erro. A mensagem inteira vai ao site (`/api/busca/erro`), para o painel.
- **Quem saiu da busca é uma marca dentro do índice** (`MARCA_SAIU`), nunca apagada; depois de indexar, os parecidos com ela saem. Não guarde em quais fotos a pessoa aparecia: seria manter o que ela pediu para apagar.
- A régua da saída (`ROSTO_LIMIAR_SAIR`) fica abaixo da mais baixa da busca: o que a busca acharia, a saída apaga.
- Nunca `IndexFaces` com a selfie nem com os quadros do pedido de acesso.
- A chave VAPID nasce uma vez (`guardaUmaVez`). Apagar `aviso:vapid` cala quem já se inscreveu.
- A 1ª selfie procura sozinha; as outras só entram se ela achar pouco (`precisaOutraEtapa`). Mexer nas fichas por etapa muda o custo.
- Mexeu no script? `tests/rosto-sob-demanda.test.js` roda o ciclo inteiro: cron, script e rotas, com o Drive e a Amazon de mentira.
