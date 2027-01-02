# Custo

O que é franquia, o que vira fatura e quanto cada visitante gasta. Preços da
documentação da Cloudflare conferidos em 01/01/2027.

## Cloudflare

Workers Paid desde 07/11/2026: US$ 5 por mês pela conta inteira (este Worker, as
prévias de PR e o `status.lucafchala.com`). No gratuito, estourar parava o site;
no pago, cobra. `WORKERS_PLANO` no `wrangler.toml` diz ao código qual vale: para
voltar ao gratuito, troque para `"gratis"` antes de cancelar.

| | Incluso por mês | Depois |
| --- | --- | --- |
| Requisições ao Worker | 10 milhões | US$ 0,30 por milhão |
| CPU | 30 milhões de ms | US$ 0,02 por milhão de ms |
| KV: escrita, exclusão, `list` | 1 milhão de cada | US$ 5 por milhão |
| KV: leitura | 10 milhões | US$ 0,50 por milhão |
| Durable Objects: chamadas | 1 milhão | US$ 0,15 por milhão |
| Durable Objects e D1: linhas escritas | 50 milhões cada | US$ 1 por milhão |
| R2: guardar | 10 GB | US$ 0,015 por GB |
| R2: escrita e listagem / leitura | 1 milhão / 10 milhões | US$ 4,50 / US$ 0,36 por milhão |

Arquivo servido como *static asset* não conta como requisição, e tráfego de saída
não é cobrado. O que dinheiro nenhum muda: uma escrita por segundo na mesma chave
do KV.

O R2 tem teto do próprio site, `R2_LIMITE_GB` (200 GB, até US$ 2,85 por mês): com
ele cheio nada mais grava, e a foto que falta sai do Google. Em 02/01/2027 eram
36 GB, uns US$ 0,40 por mês. O mosaico da turma ocupa uns 15 MB.

## Quanto custa um visitante

Medido por `tests/galeria-pico.test.js`, que também reprova se crescer.

| O que a pessoa faz | Requisições ao Worker |
| --- | --- |
| Abre a galeria ou um capítulo | 2: a página e as cores das fotos. Scripts, fontes e PhotoSwipe não contam: a Cloudflare os serve sem o Worker (`publico/`) |
| Percorre as fotos | 1 por miniatura que entra na tela e 1 por foto aberta (nada na volta, por 4 h) |
| Baixa uma foto | 2 (a sonda e o arquivo) |
| Compartilha ou salva no Fotos | 1 |

| Caminho, página já quente | KV (escrita) | Durable Object | Drive (lista) |
| --- | --- | --- | --- |
| Página, com o cookie da visita | 0 | 0 | 0 |
| Página, primeira visita na hora | 0 | 1, depois da resposta | 0 |
| Download | 0 | 2 (limite e contagem) | 0 |
| Lista vencida | 0 | 1 (o lease, só quem relê) | 1 no mundo todo |

Mil pessoas que rolam 200 fotos e baixam 5 dão umas 212 mil requisições, 2% da
franquia do mês. A página de um capítulo com 6.000 fotos custa perto de 4 ms de CPU.

O que muda essa conta: escrita de KV ou `list` em caminho público, repetição
automática sem teto no navegador (um laço de erro já fez 27 pedidos em 8 s por
celular) e trabalho por foto no cron, que roda 288 vezes por dia. A prévia de PR
gasta da mesma conta.

## Amazon (busca pelo rosto)

US$ 0,0013 por operação em São Paulo. Detalhes em [`ROSTO.md`](./ROSTO.md).

- **Foto nova:** 2 operações (rosto e coisas), uma vez só. Teto de
  `ROSTO_FOTOS_POR_DIA` (3.000) por álbum e por dia.
- **Busca de um visitante:** 1 a 8 operações por selfie, em geral 2 ou 3.
  `ROSTO_BUSCA_GLOBAL_BUCKET` limita o pior dia a uns US$ 72.
- **O índice nunca é apagado sozinho**, para não pagar duas vezes.

## E-mail (Resend)

100 por dia para tudo: suporte, remoção, alertas e o código do portão. O site
para em `EMAIL_TETO_DIA` (90), com uma parte reservada aos alertas, e o código
tem teto próprio (`EMAIL_CODE_DAILY_CAP`, 40). Subir o do código cala os outros.

## GitHub Actions

Repositório público não paga minuto, mas a fila é uma só. O que cada coisa
dispara está em [`RELEASE.md`](./RELEASE.md). Workflow com `schedule` e laço é o
que mais pesa: o indexador em laço chegou a 42 mil minutos por mês, 98% dormindo.

## Google Drive

Não cobra; recusa. Original muito baixado volta `downloadQuotaExceeded` por
algumas horas, e rajada de miniaturas pelo lh3 é barrada. Por isso a cópia no R2.

## O que não se economiza

A qualidade da foto. Com a rede boa, a galeria mostra o máximo que a tela permite;
pode carregar uma versão menor antes e subir, para continuar fluida.

## O que fica, mesmo com dinheiro

Nada disto existe só para caber no plano gratuito:

- **servir o cache quando o KV cai** (`getEvents()`): o plano compra cota, não
  disponibilidade;
- **o limite de uso que deixa passar** quando só a contagem falha: contabilidade
  quebrada não pode segurar as fotos (`SECURITY.md`);
- **validar antes de gravar** (`/api/track-drive`): lixo não gasta escrita;
- **contador em Durable Object**, não em KV: é o que soma certo numa rajada.

## Onde olhar

Antes de um evento grande e depois dele: Workers & Pages → `fotos` → Metrics
(requisições, CPU, erros), Storage & Databases → Durable Objects e D1, e
Manage Account → Billing, onde mora o alerta de gasto. O bloco de cotas do
`status.lucafchala.com` junta os números. No painel do site, "Recursos com custo".
