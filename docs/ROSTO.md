# Busca pelo rosto

O visitante tira uma selfie e vê as fotos do álbum em que provavelmente aparece.
A função chegou na 3.2.0. Fica **desligada** até existirem as chaves da AWS no
Worker e a opção estar marcada no projeto.

## Por que a Amazon Rekognition

| Opção | Por que sim ou não |
|---|---|
| **Amazon Rekognition** (escolhida) | Tem região em **São Paulo** (`sa-east-1`) com as APIs de coleção. Cobra por uso (US$ 0,0013 por foto indexada ou busca). API simples, chamada do Worker com uma assinatura SigV4 de 100 linhas, sem SDK. |
| Azure Face | A identificação de rostos exige pedido de acesso limitado à Microsoft, sem garantia de aprovação para este uso. |
| Google Cloud | Não oferece reconhecimento facial (só detecção). |
| Face++ e similares | Dados fora do Brasil, em país sem garantia equivalente à LGPD. |
| SaaS de fotos de evento (9Pic e similares) | De US$ 0,02 a US$ 0,03 por foto, cerca de 20 a 30 vezes mais, e as fotos ficam hospedadas lá. |
| Tudo no navegador (plano da #273) | Grátis e sem índice no servidor, mas a primeira busca leva 1 a 2 minutos por capítulo, e o celular fraco sofre. Fica como alternativa. |

## Custos (álbum de cerca de 3.000 fotos)

| Item | Preço | Estimativa |
|---|---|---|
| Indexar (uma vez por foto) | US$ 0,0013/foto | ~US$ 4 |
| Guardar o índice | US$ 0,00001/rosto/mês | ~10 mil rostos: US$ 0,10/mês |
| Uma busca (a 2ª e a 3ª selfie só entram se a 1ª achar menos de 50 fotos; cada selfie são de 1 a 8 chamadas de US$ 0,0013, em geral 2 ou 3) | US$ 0,0013 a 0,010 por selfie | 1.000 selfies: US$ 1 a 10 (em geral 3 a 4) |

- **Conta nova:** o nível grátis cobre 1.000 imagens por mês em cada grupo de APIs durante 12 meses, e a AWS dá até US$ 200 em créditos.
- **De onde vêm as chamadas de uma busca:**
  - quem saiu da busca (só depois que alguém sai);
  - o álbum;
  - até 4 "sementes": as fotos com 95% ou mais procuram os rostos parecidos com elas, para achar a pessoa de lado ou de longe.
- **Teto de custo:** `ROSTO_BUSCA_GLOBAL_BUCKET` limita o pior dia a cerca de 6.900 buscas (balde cheio mais 24 h de reposição), US$ 72 se todas fizerem 8 chamadas (`src/config.js`).
- **Alerta de cobrança:** configure um alerta no painel da AWS (Billing → Budgets) de US$ 10/mês.

## Como ligar

1. **Conta da AWS:** crie em aws.amazon.com e ative a região **São Paulo**.

   **Use o plano pago, nunca o Free.** No Free, a conta fecha sozinha quando o crédito acaba ou depois de 6 meses, a busca para e, 90 dias depois, o índice é apagado com a conta ([documentação da AWS](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html)). O crédito que sobra continua valendo depois do upgrade. Não ative o limite de gasto que para os recursos: use os alertas do Budgets. O índice não pode ser exportado; refazê-lo custa uma chamada `IndexFaces` por foto (US$ 0,0013 em São Paulo).

2. **Usuário só para isso:** em IAM → Users → Create user, crie `fotos-rosto`, sem acesso ao console. Anexe esta política, trocando `<CONTA>` pelo número da conta:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [{
       "Effect": "Allow",
       "Action": [
         "rekognition:SearchFacesByImage", "rekognition:SearchFaces", "rekognition:IndexFaces", "rekognition:DeleteFaces",
         "rekognition:ListFaces", "rekognition:CreateCollection"
       ],
       "Resource": "arn:aws:rekognition:sa-east-1:<CONTA>:collection/fotos-*"
     }]
   }
   ```

   Depois, em Security credentials → Create access key ("Application running outside AWS"), guarde a chave e o segredo.

3. **Não deixar a Amazon treinar com os rostos.** Sem isso, a AWS pode usar o conteúdo processado pela Rekognition para melhorar o serviço.
   1. AWS Organizations → Create organization (é grátis, e passa a conta Free para o plano pago).
   2. Policies → AI services opt-out policies → Enable.
   3. Crie uma política com `{"services":{"default":{"opt_out_policy":{"@@assign":"optOut"}}}}` e anexe à raiz da organização.

4. **Chaves no Worker:**

   ```bash
   npx wrangler secret put AWS_ACCESS_KEY_ID
   ```

   ```bash
   npx wrangler secret put AWS_SECRET_ACCESS_KEY
   ```

   A região padrão é `sa-east-1`. Para outra, use o secret `AWS_REGION`.

5. **Token do indexador:** gere um valor aleatório de 64 caracteres hexadecimais e grave o mesmo como secret `ROSTO_INDEXADOR_TOKEN` no Worker e no GitHub. Com ele, o indexador lê o álbum ainda em "Em breve" (antes do lançamento), pelo header `X-Rosto-Indexador`. Sem ele, só lê álbum já lançado.

5b. **Chaves no GitHub, para o indexador:** em Settings → Secrets and variables → Actions:
   - Secrets `ROSTO_AWS_ACCESS_KEY_ID` e `ROSTO_AWS_SECRET_ACCESS_KEY` (as mesmas do passo 2);
   - Variable `ROSTO_SLUGS` = `entrenos2026` (vários álbuns separados por vírgula).

6. **Pedir mais vazão:** em Service Quotas → Amazon Rekognition (São Paulo), peça 20 por segundo para "SearchFacesByImage" e "SearchFaces". É grátis e leva alguns dias. A cota padrão é 5 por segundo; enquanto isso, a página espera e tenta de novo sozinha quando lota. **Feito em nov/2026:** a AWS aprovou 20 (SearchFacesByImage) e 25 (SearchFaces), já em `ROSTO_AWS_TPS`.

7. **Montar o índice:** Actions → rosto → Run workflow. Com a busca nas fotos ligada, cada foto leva até quatro chamadas (rosto, texto, coisas, moderação; em produção, só rosto e coisas, ver `ROSTO_LEITURAS` abaixo) e o álbum de 2.364 fotos pede mais de uma execução: cada uma para de pegar foto nova aos 35 minutos (`ROSTO_MAX_MINUTOS`), grava o que fez e a próxima (a cada 10 minutos, ou Run workflow de novo) continua de onde parou. Depois, o workflow roda sozinho e pega as fotos novas. **Desde 02/12/2026 ele roda em laço:** o GitHub não cumpria o agendamento de 10 minutos (na prática, umas 3 execuções por dia, #349), então cada execução roda o script a cada 10 minutos (`ROSTO_INTERVALO_MIN`, o período da lista da galeria: ler mais vezes relê a mesma cópia; era 5 até 13/12/2026) por até 290 (`ROSTO_LACO_MIN`) e, no fim, chama a próxima (workflow_dispatch com o `GITHUB_TOKEN`, só a partir da `main` e só se deu certo). A foto nova da turma entra na busca em até ~10 min mais o período de atualização da galeria (10 min). Uma execução que falha não se chama de novo; o agendamento retoma o laço na próxima vez que o GitHub o cumprir. Execuções *cancelled* na fila são normais (a fila do `concurrency` guarda uma só). Para parar o laço: apague a variável `ROSTO_SLUGS` (a próxima volta nem começa) ou desative o workflow em Actions.

8. **Ligar no projeto:** no painel, edite o projeto e marque **Busca pelo rosto**. O botão **Achar minhas fotos pelo rosto** aparece no índice da galeria por capítulos ou, na galeria de página única (6.5.0, a festa de um evento só), no topo dela, com a busca nas fotos; os resultados ficam logo abaixo do cabeçalho. Na página de um capítulo, as buscas continuam no índice.

## Como funciona

- **Busca** (`POST /api/rosto/buscar`):
  - a selfie (até 3 quadros, ver "Selfie em vídeo e busca em etapas") é reduzida no navegador (640 px, JPEG);
  - antes da AWS, o site confere o aceite, o token do formulário, o teto por IP e o Turnstile;
  - **no pico (v3.8.8):** quando a Amazon recusa por excesso (a cota de buscas por segundo, `ROSTO_AWS_TPS` em `src/config.js`: o que a conta tem hoje e o aumento pedido, num lugar só), a resposta é 429 com uma espera sorteada, e as fichas do teto por IP e do teto global **voltam** (nada foi cobrado). A página tenta de novo sozinha, até `ROSTO_TENTATIVAS_NO_PICO` vezes, **cada vez com uma verificação nova do Turnstile** (o token vale uma vez). O teto global (`ROSTO_BUSCA_GLOBAL_BUCKET`) cabe o dia do lançamento: 1.500 pessoas com 3 buscas cada;
  - a saída é a marca no próprio índice; a coleção antiga `fotos-<slug>-sair` só é consultada se alguém saiu por ela (até a 3.8.8, chave `rosto-sair:<slug>` no KV);
  - a segunda procura em `fotos-<slug>`, com semelhança mínima de 70% (`ROSTO_LIMIAR_BUSCA`, v3.8.2; era 80% e, até a 3.7.3, 90%: o dono prefere, na dúvida, mostrar a foto) e sem filtro de qualidade na selfie. De 70% a 80% a foto aparece à parte, em "Talvez seja você";
  - até 4 sementes (achados com 95% ou mais, de fotos diferentes) procuram os rostos parecidos com elas (`SearchFaces`, 85%). O que acham entra com a semelhança multiplicada pela da semente, abaixo dos achados diretos;
  - o resultado sai sem as fotos ocultas.
- **Atualizar "minhas fotos"** (`POST /api/rosto/atualizar`, v3.8.3):
  - o aparelho guarda, junto com a lista, até 4 rostos **do índice do álbum** que a busca achou (as sementes, nunca a selfie);
  - quando o índice recebeu fotos depois da busca (`rosto-novas:<slug>` no KV, gravado pelo `/api/busca/indexar`), "Ver minhas fotos" manda esses rostos; cada um faz uma `SearchFaces` (80%) e as fotos novas voltam marcadas;
  - mesmo portão da busca (token do formulário, aceite, limite por IP, Turnstile); quem saiu teve esses rostos apagados do índice, então nada volta.
- **Sair** (`POST /api/rosto/sair`):
  - o rosto vai como **marca** para o índice do álbum (desde a 3.8.9, ver "Quem saiu da busca"), guardado com o consentimento da pessoa e só para isso;
  - todo rosto com 65% de semelhança ou mais é apagado do índice do álbum (sempre abaixo da régua mais baixa da busca, 70%: o que a busca acharia, a saída apaga).
- **Indexador** (`scripts/rosto-indexa.mjs`):
  - lê as páginas públicas do álbum, ou seja, a mesma lista que o visitante vê;
  - indexa a foto de 2400 px das fotos novas (1600 px se passar de 5 MB), até 100 rostos por foto, SEM filtro de qualidade (`NONE`, desde a 3.7.3; era `LOW`): entra todo rosto que a Amazon detecta, até o pequeno, de lado ou no escuro. Trocar o filtro (`QUALIDADE` no script) vale só para as fotos que entrarem depois: desde a 6.0.0 nada apaga o índice para indexar de novo;
  - **o índice nunca é apagado sozinho (v6.0.0, regra do dono de 30/11/2026).** Nenhum caminho automático apaga rostos de uma foto que continua no álbum, nem o índice inteiro: nem filtro novo, nem saída desfeita no painel, nem pasta de capítulo renomeada (a foto vira "movida" e as buscas a mostram no capítulo de hoje), nem foto que some da lista por um tempo (subpasta que perdeu o compartilhamento, falha do Drive). `tests/rosto-indice-nunca-apaga.test.js` reprova cada um desses caminhos;
  - foto **oculta** no painel: os rostos e a busca nas fotos saem na execução seguinte, mesmo que uma página do álbum venha sem a lista;
  - foto que **sumiu** do álbum (lido inteiro): sai das duas buscas na execução seguinte (o site filtra pelo ajuste `rosto-album:<slug>` no KV), mas os rostos ficam guardados. Se voltar, nada é indexado de novo. Só depois de `ROSTO_AUSENTE_DIAS` (30) dias fora, os rostos e a linha da busca nas fotos são apagados. Se 20 fotos ou mais (`ROSTO_AUSENTES_AVISO`) somem de uma vez, o painel mostra um aviso em "erros do indexador" para o dono conferir o Drive;
  - guarda o estado **no site** (v3.8.8): `GET` e `POST /api/busca/estado`, com o `ROSTO_INDEXADOR_TOKEN`, no KV (`rosto-estado:<slug>`), gravado a cada lote de 90 fotos e só quando muda. Até a 3.8.7 era um arquivo no cache do Actions, que o workflow de um PR vindo de um fork consegue restaurar (o repositório é público). Sem estado guardado, o site monta a resposta do que o D1 já tem (`busca_foto`), e nada é reprocessado. **No Actions, o token passou a ser obrigatório.**
  - manda ao site, também com o token, a mensagem **inteira** dos erros (v4.2.0): `POST /api/busca/erro`, no KV (`rosto-erros`, 30 dias, os 30 mais recentes). O log do Actions é público e só leva o tipo; a mensagem só aparece no painel, em "Quem saiu da busca e erros do indexador".
  - **o log é público:** só imprime contagens ("álbum 1 de 1: N fotos em M eventos", "N falhas", e as falhas por tipo). Nunca o nome de um evento, o ID de uma foto, o nome da coleção ou a mensagem crua de um erro. **O slug aparece**, no bloco `env:` que o próprio GitHub imprime no começo do passo (`ROSTO_SLUGS`, `VIDEO_SLUGS` e o slug do "Indexar agora"): não ponha ali um álbum cujo endereço ainda é segredo. Para conferir evento por evento, use o painel e a página do álbum, logado.
  - **leitura incompleta não conta ausência (v3.8.8):** se uma página do álbum vier sem a lista de fotos (o Drive falhou naquele instante) ou o álbum vier vazio, nenhuma foto é dada como fora do álbum nessa execução; só as ocultas saem. Perder o estado também não apaga o índice. **Limite conhecido:** com o estado perdido e sem nada no D1, as fotos sem rosto nenhum seriam lidas de novo (as com rosto o indexador acha na própria coleção, pelo `ListFaces`).
  - processa até 4 fotos ao mesmo tempo, começando uma a cada 250 ms: cada operação fica em no máximo 4 chamadas por segundo (a cota padrão é 5).
- **Só nos álbuns certos:** o botão só aparece em álbum público (ou no evento só para aprovados), no índice da galeria por capítulos ou no topo da galeria de página única. Antes do lançamento ([`ALBUM.md`](./ALBUM.md)), só o dono, logado, vê e testa.
- **Sem as chaves no Worker:** as rotas respondem 404.

## Na página (v3.7.5)

- **Botão principal:** "Achar minhas fotos pelo rosto" é o primeiro e o de destaque na abertura do álbum.
- **Turnstile cedo:** o script carrega o Turnstile assim que a página abre (`requestIdleCallback`) e renderiza um widget invisível (`appearance: 'interaction-only'`) fora da janela. O token chega antes do toque. Se o Turnstile pedir interação ou der erro, a janela mostra o widget visível, como antes. O token vale uma busca; depois de cada uma, o widget é reiniciado.
- **Resultado que volta:** os IDs das fotos achadas ficam no `sessionStorage` da aba (`rs-res:<slug>`, por 3 h; a busca nas fotos usa `bf-res:<slug>`) e o endereço ganha `#minhas-fotos` (ou `#busca=termo`). Ao voltar de uma foto, a lista é redesenhada e rolada até a foto aberta. A selfie nunca é guardada; os IDs são de fotos públicas do álbum e não saem do aparelho.

## Selfie em vídeo e busca em etapas (6.8.0)

- **Selfie guiada.** "Tirar selfie" abre a câmera e pega **três quadros** em sequência (de frente, virar, sorrir), na tela, sem gravar vídeo. Sem câmera, ou com erro, volta ao campo de arquivo (uma foto só, como antes). Cada quadro é reduzido no aparelho (640 px, JPEG). A página de busca libera a câmera (`camera=(self)`) só onde a busca vale. **Nenhum quadro é guardado**, nem pelo site nem pela Amazon.
- **Em etapas, no servidor** (`handleRosto`, `precisaOutraEtapa` em `src/rosto.js`). A 1ª selfie procura **sozinha**, com uma ficha de cada balde (IP e teto global). Só se a união achar **menos de `ROSTO_ETAPAS_MINIMO` (50)** fotos, ou se a 1ª não tiver rosto, a próxima entra, com as fichas dela, até `ROSTO_SELFIES_MAX` (3). Sem ficha para a etapa extra, a busca devolve o que já achou (sem 429). As buscas se unem sem duplicata, pela maior semelhança; quem saiu em qualquer uma vale como saiu.
- **Custo.** Uma busca que acha de primeira custa o mesmo de antes (1 a 2 `SearchFacesByImage`, mais as sementes); só quem não achou paga a 2ª e a 3ª etapa. O teto de custo do dia (`ROSTO_BUSCA_GLOBAL_BUCKET`) não mudou.
- **Espera calma no 429.** Quando o balde global esgota, a página espera e tenta de novo sozinha (mesmo número de tentativas, `ROSTO_TENTATIVAS_NO_PICO`), mostrando "Muita gente buscando agora. Tentando de novo em 0:42…" com a contagem descendo. Só o começo de cada espera é anunciado (`aria-live` polite; a contagem é `aria-hidden`). "Cancelar" (ou Esc) para as tentativas e descarta o resultado que ainda chegar.
- **Leituras da busca nas fotos por projeto.** O campo `buscaLeituras` escolhe, em cada projeto, `texto` e/ou `coisas`; sem o campo vale a variável `ROSTO_LEITURAS`; `moderacao` segue só a variável. Trocar a escolha não reindexa nada: só as fotos novas seguem a regra nova. Com a busca nas fotos **desligada** no projeto, o estado do indexador traz `buscaTexto: false` e ele não faz leitura de texto nem de coisas (só a moderação global, se ligada).

## LGPD: o que fazer antes de ligar

O rosto é dado **sensível** (art. 11). A busca de quem tira a selfie se apoia no
consentimento dessa pessoa: a caixa de aceite, a cada busca.

**O ponto fraco é o índice.** Ele guarda o vetor do rosto de todo mundo que
aparece nas fotos, inclusive de quem nunca usou a busca. Também inclui menores:
a ANPD já suspendeu reconhecimento facial de estudantes no Paraná. O que foi
feito para reduzir o risco:

- o índice só existe nos álbuns marcados e fica na região de São Paulo;
- qualquer pessoa sai da busca sozinha, na hora, e as fotos novas também deixam de mostrá-la;
- a busca nunca dá nome a ninguém, e os textos dizem "pode ser você";
- foto oculta sai do índice na próxima execução do indexador; foto removida do álbum sai das buscas na próxima execução, e os rostos dela saem do índice depois de 30 dias fora (v6.0.0);
- o índice não tem prazo: o site nunca apaga uma coleção (`ROSTO_APAGA_INDICE`, v4.9.2).

**Antes de ligar:**

1. Avise a turma (e os responsáveis, no caso dos menores) **antes**, com o link do "Não quero aparecer na busca".
2. Se possível, colete a concordância da turma pela escola ou pela comissão.
3. Em caso de dúvida, peça uma revisão jurídica.
4. Atualize o RIPD (`docs/legal/RIPD.md`) com este tratamento.

## Aquecimento das miniaturas (v3.8.11)

Depois de indexar, o indexador pede ao site as miniaturas de cada foto ainda não aquecida (`AQUECE_LARGURAS`, até `AQUECE_FOTOS_POR_EXECUCAO` fotos por execução) e anota no estado (`quentes`, com a lista de larguras usada em `quentesLarguras`: se `AQUECE_LARGURAS` mudar, a execução seguinte recomeça o aquecimento, uma vez). A cópia fica no R2; no lançamento a página não depende do Google. Não custa AWS. Um álbum de 6.000 fotos aquece em cerca de dez execuções (menos de duas horas). O log diz "miniaturas aquecidas: N fotos". **Antes de lançar, confira no log que não sobrou foto por aquecer** (a linha deixa de aparecer). Desligar: variável `ROSTO_AQUECE=0` no workflow.

## Teto de custo do indexador (v3.8.10)

O indexador processa no máximo `ROSTO_FOTOS_POR_DIA` fotos por dia (UTC) em cada álbum: 3.000 (era 2.000), cerca de US$ 16 no pior dia (até 4 chamadas de US$ 0,0013 por foto). O que passar fica para o dia seguinte, e o log diz "teto do dia". Para indexar um álbum grande de uma vez, crie a variável do repositório `ROSTO_MAX_DIA` (Settings → Secrets and variables → Actions → Variables; por exemplo `8000`) e apague depois.

## Quem saiu da busca (v3.8.9)

- O rosto de quem saiu fica como uma **marca** dentro do índice do álbum (`ExternalImageId` = `saiu`). Não é foto nenhuma e nunca aparece num resultado.
- **Na busca:** se a marca está entre os parecidos com a selfie (na régua mais baixa, `ROSTO_LIMIAR_BUSCA`), a resposta é "você saiu" e nada aparece.
- **No indexador:** depois de indexar fotos novas, ele procura os parecidos com cada marca (`ROSTO_LIMIAR_SAIR`, abaixo da régua da busca) e os apaga. Custa uma chamada (US$ 0,0013) por pessoa que saiu, em cada execução que indexou rosto. Se a execução cair antes, a dívida fica anotada no estado (`limpar`) e a seguinte limpa.
- Por que a marca fica no mesmo índice: a Rekognition só compara um rosto já indexado com outros da mesma coleção, e a busca por imagem numa foto de grupo só olha o maior rosto. Com a marca numa coleção à parte (até a 3.8.8), a foto nova de quem saiu entrava no índice.
- **No painel** (editar o projeto → *Quem saiu da busca*): a data e quantos rostos cada saída apagou. Sem foto e sem nome; o site não guarda em quais fotos a pessoa aparecia. **Desfazer** tira a marca: a pessoa volta a ser achada nas fotos que entrarem daqui em diante. As fotos de antes da saída **não** voltam (v6.0.0): o índice não é refeito sozinho. Até a 5.x, desfazer mandava o indexador apagar e indexar de novo o álbum inteiro. Trazer as fotos antigas de volta exige refazer o índice, e isso agora só por decisão explícita do dono, fora do site. É para quando alguém tirou outra pessoa da busca.
- **Teto:** `ROSTO_SAIR_POR_DIA` saídas por dia no site. Passou, o pedido é recusado com o e-mail de privacidade e o dono recebe um alerta por dia.
- Quem saiu antes da 3.8.9 está na coleção antiga (`fotos-<slug>-sair`), que a busca ainda consulta enquanto existir a chave `rosto-sair:<slug>` no KV. Para valer nas fotos novas, a pessoa sai de novo.

## Evento só para a turma (6.3.0)

O evento só para aprovados (a festa de formatura, `docs/ALBUM.md`) tem a
**coleção própria** (`fotos-<slug>`): a busca do álbum oficial nunca mostra
foto da festa, e a da festa nunca mostra foto do álbum.

- **Ligar:** a busca marcada no projeto da festa e o slug dela em
  `ROSTO_SLUGS` (a variável do workflow do indexador). O indexador lê a
  festa com o token dele, como lê o álbum antes do lançamento.
- **Quem busca:** só quem tem o cookie de acesso da festa, o dono e a
  editora (`liberadoNasBuscas`). Sem isso, 404, e a AWS nem é chamada.
- **Quem saiu da busca do álbum fica fora da festa:** antes de buscar na
  festa, a selfie é conferida na coleção do álbum (`saiuDaBusca`); com a
  marca lá, a resposta é "você saiu". Uma chamada a mais por busca
  (US$ 0,0013).
- **Sair em um sai dos dois:** a saída grava a marca na coleção de cada
  projeto da família com a busca ligada (`familiaDaBusca`): o álbum e os
  eventos só para a turma dele. A resposta ("tiramos o seu rosto de N
  fotos") conta só as do projeto em que a pessoa saiu: somar as da festa
  diria, a quem nem entra nela, em quantas fotos da festa um rosto aparece.
  A contagem da festa vai para a lista de saídas do painel.
- O **pedido de acesso** com o aceite que inclui a busca chama a AWS ao ser
  enviado (6.6.0) e, se a pessoa aparece nas fotos, ela entra na hora. No pedido
  que ficou esperando, quem aprova pode tocar em "Procurar nas fotos da festa".
  Os três quadros da câmera saem na decisão (os de quem entrou sozinho, no "Está
  certo" ou em 7 dias). Nos dois casos, a foto de frente vai à Rekognition: uma
  `SearchFacesByImage` na coleção da festa (e a saída no álbum pai), nunca
  `IndexFaces`. O resultado é só um número no pedido. Teto: 120 por hora por
  IP e 1000 por dia no site inteiro. Nenhuma permissão nova no IAM.

## Desligar e apagar

- **Desligar no site:** desmarque a opção no projeto. Ou, para todos os projetos de uma vez, apague os secrets da AWS no Worker.
- **O que o site faz sozinho:** com a opção desmarcada, o indexador para de indexar rostos na execução seguinte (o site diz a ele) e a busca deixa de responder. **O índice fica** (v4.9.2, `ROSTO_APAGA_INDICE = false`, regra do dono de 29/11/2026): desligar a busca ou excluir o projeto só grava a marca `rosto-apagar:<slug>`, e o cron diário só conta as vencidas ("retidos", no log), sem chamar a AWS. O usuário da AWS do Worker **não** tem nem deve ter `rekognition:DeleteCollection`. Religar e salvar tira a marca.
- **Parar o indexador:** apague a variável `ROSTO_SLUGS`.
- **Apagar o índice e quem saiu à mão** — só por decisão do dono, que é quem roda (AWS CloudShell, na região de São Paulo):

  ```bash
  aws rekognition delete-collection --collection-id fotos-entrenos2026 --region sa-east-1
  ```

  ```bash
  aws rekognition delete-collection --collection-id fotos-entrenos2026-sair --region sa-east-1
  ```

## Busca nas fotos e moderação (v3.7)

Além dos rostos, o indexador pede à Rekognition, **uma vez por foto**, três leituras da mesma miniatura:

| Operação | O que vira | Uso |
|---|---|---|
| `DetectText` | As palavras visíveis (só as com confiança ≥ 85%), normalizadas | Buscar "10" (camisa), "terceirão" (faixa), "PiauíFut" |
| `DetectLabels` | As "coisas" e cenas (≥ 75%), em inglês e em português (`ROTULOS_PT`); as genéricas ("person", "face") ficam de fora | Buscar "palco", "bolo", "bola", "fantasia" |
| `DetectModerationLabels` | Os rótulos de moderação (≥ 80%) das categorias de `BUSCA_MODERACAO_ESCONDE` (nudez, gestos obscenos, álcool, drogas, violência...). "Roupa de banho" e "jogos de azar" ficam de fora | Avisar o dono de foto imprópria (ele decide se oculta) |

**Como chega ao site.** O indexador manda o resultado em lotes de 90 para `POST /api/busca/indexar`, com o mesmo `ROSTO_INDEXADOR_TOKEN`, e o site grava na tabela `busca_foto` do D1 (migração `0005`). A foto que sai do álbum sai da busca na mesma execução (desde a 6.0.0, pelo ajuste `rosto-album:<slug>`; a linha no D1 só é apagada depois de 30 dias fora, e a oculta, na hora). Sem o token, o indexador só faz os rostos. `ROSTO_DESCREVER=0` desliga as três leituras. A variável do repositório `ROSTO_LEITURAS` escolhe quais rodam em cada foto nova: `texto`, `coisas` e `moderacao`, separadas por vírgula (vazia, as três). Cada projeto pode escolher as suas entre `texto` e `coisas` (campo `buscaLeituras`); sem o campo, vale a variável. `moderacao` segue só a variável. Cada leitura custa US$ 0,0013 por foto em São Paulo; o que já foi lido continua na busca.

**Em produção, desde 18/11/2026: `ROSTO_LEITURAS=coisas`** (decisão do dono, para baixar o custo da AWS). Cada foto nova leva só duas chamadas: rosto (`IndexFaces`) e coisas (`DetectLabels`). Texto e moderação **não rodam**: a busca não acha mais palavras de fotos novas, e foto imprópria nova não gera aviso; a revisão é no olho, no painel. Junto, `ROSTO_MAX_DIA=300` limitava as chamadas por dia; desde o pedido de 17/12/2026 (todas as fotos indexadas para mandar o projeto) o padrão é 3.000: **apague a variável `ROSTO_MAX_DIA`** do repositório (ou ponha `3000`). Para voltar a moderação: incluir `moderacao` na variável.

**A busca.** Com **Busca nas fotos (texto e coisas)** marcada no projeto, o álbum ganha o campo "Procurar nas fotos" (`GET /api/busca`).
- Acha fotos com **todos** os termos, por **palavra inteira**: "10" não acha "100".
- Deixa as ocultas de fora.
- Mostra até 120 fotos.
- É **só uma consulta ao D1**: nenhuma chamada à Amazon por visita.
- Tem o mesmo portão da busca pelo rosto: álbum público, e antes do lançamento só o dono (ou quem tem a senha de prévia).

**A moderação.** Roda sempre que o indexador passa, mesmo com a busca desligada, **se `moderacao` estiver em `ROSTO_LEITURAS`** (em produção, desde 18/11/2026, não está; ver acima).
- **Nada é escondido sozinho** (desde a 3.8.12). Foto com marca **nova** continua no álbum, e o dono recebe um e-mail com o link de cada uma; ele decide e toca em "Ocultar" no visualizador.
- O e-mail destaca as fotos **da turma** (autor da linha `*` dos créditos ou de uma pasta com `!`), que são as que pedem atenção primeiro. As de fotógrafo credenciado vêm marcadas como "fotógrafo".
- **Uma foto só é avisada uma vez.** O indexador não manda de novo uma foto que já foi marcada.

**Permissão nova no IAM** (já está no `~/entrenos-handoff/aws-fase5.sh`). As três operações não aceitam restrição por coleção, por isso vão num `Statement` à parte, com `"Resource": "*"`:

```json
{"Sid":"TextoCoisasModeracao","Effect":"Allow","Action":["rekognition:DetectText","rekognition:DetectLabels","rekognition:DetectModerationLabels"],"Resource":"*"}
```

**Custo.** US$ 0,0013 por operação por foto: com as três leituras, cerca de **US$ 12 a mais para 3.000 fotos**, uma vez só. As buscas dos visitantes não custam nada na Amazon.

**Melhores fotos (sorriso, olhos abertos, nitidez):** ficou para depois, a pedido do dono. Vocês já fazem a seleção; talvez valha só para as fotos da turma.

**LGPD:** ROPA, seção 14; RIPD, R10.


## Disparo pelo Worker e "Indexar agora" (#349)

O cron do GitHub não cumpre os 10 min. O Worker (cron de 5 min do `wrangler.toml`) chama o workflow `rosto.yml` por `workflow_dispatch` (`src/disparo.js`) quando algum projeto com busca pelo rosto ou nas fotos tem foto pendente (ou nunca foi contado) e o teto do dia não esgotou; no máximo um disparo a cada 10 min, e nenhum se já há execução rodando ou na fila. Com o laço quase sempre rodando, o botão "Indexar agora" costuma responder isso: um álbum fora de `ROSTO_SLUGS` não entra, e a mensagem diz para conferir a variável. O workflow aceita o input opcional `slug` (uma volta só, só daquele projeto; a execução seguinte volta ao laço de todos).

**Configurar (uma vez):** token fino do GitHub (Settings → Developer settings → Fine-grained tokens), só o repositório `lucafchala/fotos`, permissão **Actions: Read and write**, validade de 1 ano; guardar como segredo `GH_ACTIONS_TOKEN` do Worker (`npx wrangler secret put GH_ACTIONS_TOKEN`). Sem ele nada quebra: o cron só não dispara e o painel mostra "token do indexador não configurado" (não vai para o /api/healthz, para não reprovar o smoke do deploy). O token nunca vai para log nem resposta.

No painel (aba "Recursos com custo"): botão **Indexar agora** (`POST /api/rosto/indexar`, só dono, 1 pedido por projeto a cada 2 min). O cartão do projeto e o topo da edição mostram "Rostos: 820 de 1.200 (68%)" ou "Rostos: tudo indexado" (`GET /api/rosto/progresso`), renovados a cada 20 s enquanto houver pendência e a aba estiver visível.
