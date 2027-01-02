---
paths:
  - "src/ui/galeria*.js"
  - "src/ui/{album,indice-comum,baixar-modo,enviar,subida}.js"
  - "src/{drive,snapshot,sumiram,rele-albuns,nomes,data-download,sem-posicao,r2-limite,video-leve,previa-borrada,borrao}.js"
  - "src/{foto-rota,foto-copias,rota-foto,rota-galeria}.js"
  - "vendor/**"
  - "src/navegador/{zip,visor,subida,selecao,previa,grade,barra}.js"
  - "src/{mosaico,mosaico-regras,rota-mosaico}.js"
  - "src/navegador/mosaico/**"
  - "src/ui/mosaico.js"
---

# Galeria, lista do Drive e fotos

## A lista do Drive

- A pasta é a origem e costuma ser **colaborativa de propósito** ("Qualquer pessoa com o link: Editor"). Não sugira trocar para Leitor: as defesas são o aviso de fotos apagadas, o "ocultar" e a moderação.
- **Atualização automática desligada é moderação:** a lista vem só do D1 (`galeria_snapshot`), e nada novo aparece antes do "Atualizar agora".
- Lista vencida é servida na hora e uma única requisição no mundo relê o Drive, por um lease (`leComRenovacao`). Álbum com busca que ninguém abre é relido pelo cron (`rele-albuns.js`).
- Uma leitura truncada ou que falhou nunca conclui "a foto sumiu".
- Os tetos de leitura têm duas versões: a do plano gratuito (50 subrequisições) e a `*_PAGO`, que é a que vale em produção. Os testes de orçamento prendem a primeira.

## Fotos pelo site (`/f/<id>/<largura>`)

- O endereço leva uma assinatura de álbum e foto. Quem monta um endereço novo recebe o `assina` ou o `k`; sem ele a imagem dá 404, e só `tests/foto-assinada.test.js` acusa. Nunca assine um id que veio do navegador: a assinatura é a prova de que ele saiu de uma listagem nossa.
- A rota confere, antes de cache, R2 ou Google: assinatura, álbum aberto e foto fora de `fotosOcultas`. `assinadorDeCapas()` repete a regra; mudou uma, mude a outra.
- **Capa também é foto:** página que mostra capa ao público passa o projeto por `comCapasVisiveis()`, senão a foto oculta volta por ali (`tests/oculta-na-capa.test.js`).
- R2: a miniatura sai depois de 7 dias sem uso, o original 30 dias depois de gravado, sem renovar. Ocultar apaga as cópias (`apagaCopiasDasOcultadas()`), e o cron repete a faxina.
- O lh3 é a rede de segurança das capas e continua na CSP. Para o Google vai sempre o endereço do site (`fotoParaBuscador()`): o lh3 não dá para remover pelo Search Console.
- As larguras da grade e as que o indexador aquece (`AQUECE_LARGURAS`) andam juntas: largura não aquecida vai ao Google a cada pedido, e ele recusa rajada.

## Downloads

- O arquivo é o do Drive, com o nome do Drive: nada é redimensionado. Duas exceções: as datas do EXIF viram a do download (`data-download.js`) e a posição do GPS sai (`sem-posicao.js`). Rota nova que entregue original passa pelas duas.
- O id da rota é o da foto da galeria; o arquivo "para redes" vem da listagem do servidor. Sem `achaFoto`, a rota seria um proxy aberto para qualquer arquivo público do Drive com a nossa cota.
- A chave da Drive API nunca vai à página.
- "É iOS?" é a única checagem de plataforma, e só para oferecer "Salvar no Fotos". O `navigator.share()` do iPhone exige toque recente: tenta e, com `NotAllowedError`, pede um toque.
- Original muito baixado: o Google recusa (`downloadQuotaExceeded`). A página espera o `Retry-After` uma vez e depois oferece o botão.

## Página e visor

- **Qualidade máxima quando a rede deixa, carregando a menor antes** (regra do dono): economia nunca baixa a qualidade final. A grade pede a densidade cheia; rolando rápido numa rede que não dá conta, a miniatura entra leve e sobe quando o dedo para (`correndo()`). Os visores abrem na maior largura já aquecida no R2 e sobem com a foto parada (`src/ui/subida.js`). Recusada a maior, a que está à vista continua.
- **Prévia borrada** (`src/previa-borrada.js`): o cron calcula o ThumbHash de cada foto, uma pasta por passada, e guarda no D1. As 48 primeiras vão na página; as outras, no `?previas` da própria galeria, que passa pelo mesmo portão e pela mesma lista. Faltou alguma coisa, fica o cinza.
- O voltar fecha a foto, não a galeria: abrir o visor empilha uma entrada no histórico. O endereço muda quando a foto assenta (`acertaEndereco`); o Safari lança erro a partir de 100 trocas em 10 s.
- **Fora da galeria** (página de projeto, "Minhas fotos", busca nas fotos) a foto em tela cheia é `src/navegador/visor.js`: o mesmo PhotoSwipe, buscado no toque. A página entrega a lista (`url(w)`, a miniatura) e acompanha por `aoTrocar`.
- **Escolher várias** (`src/navegador/selecao.js`, buscado com a página parada): conta a ordem da grade e guarda as fotos, não os elementos, porque a grade tira da página o que ficou longe (foi o que impediu a Viselect). É passageira e termina quando o download começa; a marca que fica é o coração.
- **Tamanho das fotos e barra da hora** (`src/navegador/{grade,barra}.js`): mudar o tamanho é diagramar tudo de novo, então quem guarda posição de foto na tela não pode contar com ela depois. A foto sob os dedos é a âncora. A hora vem da página (`horasDaGaleria`), por posição na galeria inteira, e não na lista filtrada.
- **Mosaico da turma** (`src/mosaico.js`, `src/navegador/mosaico/`): quem monta é o navegador do dono; o Worker guarda o pacote no R2 e serve pedaços dele. Grade, recorte e níveis, que os dois lados precisam dizer igual, moram em `mosaico-regras.js`. Caminho novo que leia o mosaico passa por `foraDoAr()`, senão a foto oculta volta por ali. Mudou o formato do pacote, os já publicados têm de continuar abrindo.
- O zoom só ganha resolução porque o `srcset` vai até o original: o PhotoSwipe guarda o maior `sizes` já usado.
- `medeTopo()` mede o que fica preso no alto (`--topo`, `--recua`). Não use `content-visibility` nas seções: o navegador supõe a altura, e tocar num chip para longe do título.
- O CSS do PhotoSwipe entra antes do `<style>` da página, senão as regras `.pswp` daqui perdem. A pré-carga da primeira foto repete a escada da `<img>`; mudou uma, mude a outra, ou baixa dois arquivos.
- Página nova com cartão de evento: o indexador e o status leem `ix-card`, `g-dados` e `al-card al-fechado` no HTML.
