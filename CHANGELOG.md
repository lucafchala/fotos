# Changelog

O que mudou em cada versão, do ponto de vista de quem usa o site. O detalhe técnico
está no PR. Da 2.0.0 à 6.19.10, em
[`docs/arquivo/CHANGELOG-ate-6.19.md`](./docs/arquivo/CHANGELOG-ate-6.19.md).

Quando o número sobe, e em que nível, está no comentário de `VERSAO`
(`src/config.js`). `tests/versao.test.js` reprova se `package.json`, `VERSAO` e a
primeira seção daqui divergirem, ou se o README ficar para trás.

## [6.37.2] — ainda não publicada

- **Ver as fotos gasta menos internet no Chrome.** A cada toque numa foto da galeria, ou só de passar o mouse por cima, o navegador baixava a página inteira do evento de novo, à toa: uns 23 KB, até 119 KB nos eventos grandes.
- **O fotos.lucafchala.com abre a página seguinte mais rápido.** No Chrome, o projeto começa a abrir quando o dedo encosta, e não quando solta. No álbum já era assim.
- **Painel: as aberturas por evento voltam a contar todo mundo.** Quem passava de um evento para outro dentro do álbum, no Chrome, quase nunca entrava na conta. Os números vão subir a partir de agora: é a mesma gente, contada certo.

**Por dentro**

- Os scripts, as fontes e o PhotoSwipe saem do servidor de arquivos da Cloudflare, e não mais de dentro do Worker. Não contam como requisição, e o Worker ficou com quase metade do peso (de 1.273 para 674 KB).

## [6.37.1] — 02/01/2027

- **Painel: a janela não fecha mais na cara de quem já está digitando.** Num computador lento, abrir "Indicar a foto" e começar a escrever podia jogar o foco para o botão "Fechar": a barra de espaço ou o Enter fechavam a janela, sem enviar. Vale para todas as janelas do painel.

## [6.37.0] — 02/01/2027

- **Retrospectiva: o álbum conta a história da turma, e a de cada pessoa.** São histórias em tela cheia, como as do Spotify e do Google Fotos, com música e as fotos trocando na batida. A da turma abre pelo círculo ao lado do título do álbum. A de cada um sai da busca pelo rosto: em quantas fotos a pessoa aparece, onde tudo começou, o evento em que mais apareceu. Não gostou de uma foto? "Trocar fotos" põe outra do mesmo evento. No fim ela vira vídeo ou imagem para os stories. Tudo é feito no próprio aparelho: nada é enviado.
- **Vídeo das favoritas.** Com quatro fotos marcadas com o coração, o filtro *Favoritas* oferece "Fazer um vídeo": vertical, com música, pronto para postar. Vale em todas as galerias.
- **Mosaico da turma.** A foto da turma feita com as fotos do álbum: de longe é ela; com zoom, são milhares de fotos, e um toque diz de que evento é cada uma. "Me achar" leva às fotos em que a pessoa aparece. O dono monta pelo painel, em poucos minutos, vê como fica antes de publicar, e pode baixar em tamanho de pôster. Enquanto não publicar, nada aparece.
- **Mais fotos na tela, com dois dedos.** No celular, a galeria mostrava uma foto por linha. Junte dois dedos na grade e aparecem duas, três ou cinco, como no Google Fotos; abra os dedos e elas crescem de novo, sem sair do lugar. No computador, a pinça do trackpad ou o botão *Tamanho*.
- **Barra da hora.** Num evento longo, ao rolar aparece uma alça na lateral. Arraste e vá direto à hora que quiser.
- **Escolher várias fotos de uma vez.** Na galeria, segure uma foto e arraste até a última, como no Google Fotos; no computador, arraste com o mouse. Um toque põe ou tira outra, e a barra de baixo baixa ou favorita todas.
- **As cores da foto enquanto ela carrega.** No lugar do quadrado cinza, a galeria mostra um borrão da própria foto até ela chegar.
- **Apresentação.** O botão ▶ passa as fotos do evento sozinhas, em tela cheia, com a tela acordada.
- **"Há um ano".** A abertura do álbum mostra os eventos deste mesmo mês nos anos anteriores.
- **A foto em tela cheia é a mesma em todo lugar.** Na página do projeto e em "Minhas fotos" agora dá para ampliar com dois dedos, arrastar e puxar para baixo para fechar, como já era na galeria. O voltar do celular fecha a foto, e não a página.
- **A busca acha mesmo com a palavra escrita errada.** Na página inicial, na ajuda e no painel: "fromatura" encontra a formatura. Na ajuda, dá para escrever a pergunta inteira.
- **"Baixar todas" num arquivo só, no computador.** No Chrome e no Edge o ZIP vai direto para o disco, de qualquer tamanho. Antes, um evento grande saía em pedaços.
- **Entrar num álbum pede um toque a menos.** Quem toca em "Abrir a galeria" antes de a verificação terminar não precisa tocar de novo: ela abre sozinha.
- **Capas e "Minhas fotos" na nitidez da tela.** As capas da página do projeto e as fotos da busca pelo rosto abrem rápido e sobem até o que a tela mostra, como já era na galeria.
- **Ícones novos, todos da mesma família.** São da Lucide. Antes, cada um era desenhado à mão, com um traço diferente. No visor eles têm contorno, e aparecem também sobre foto clara; o coração só se enche quando a foto é favorita.
- **Painel: arraste para mudar a ordem das capas.** A primeira é a capa do projeto. Antes era preciso remover e pôr de novo.
- **Painel: o QR dos cartazes com a sua marca.** Cantos arredondados, a marca no meio e o título embaixo.
- **Páginas mais leves.** A do projeto baixa 29% menos; a inicial, 21%; a do álbum, 19%.

**Por dentro**

- O que é trabalho de especialista vem de biblioteca pronta (`dependencies`, montadas por `src/navegador/`): Mediabunny (vídeo), OpenSeadragon (mosaico), client-zip, Fuse.js, SortableJS, qr-code-styling e web-vitals, além do PhotoSwipe.
- A velocidade medida no painel (Métricas) é a mesma conta do Google Search Console. Os números podem mudar um pouco a partir daqui, sem o site ter mudado.
- O pacote publicado leva só o script minificado, e cada cópia nova do Worker liga mais rápido. Os dois maiores arquivos do código foram divididos por assunto.

## [6.36.3] — 01/01/2027

- **Com a atualização automática desligada, foto nova só aparece quando o dono mandar.** Num projeto com a "Atualização automática da lista de fotos" desligada, a página ainda relia a pasta do Drive depois de um minuto aberta, e a foto que alguém pôs lá aparecia sem ninguém ter conferido. Agora a lista só muda no "Atualizar agora".
- **Em tela grande, a foto aberta chega à nitidez que a tela mostra.** Num MacBook, num monitor 4K ou num iPad Pro ela parava em 2048 pixels até alguém ampliar. Agora abre rápido, como antes, e logo sobe, com a foto parada na tela. Passar de foto em foto continua igual. Com a rede lenta ou com a economia de dados ligada, só ao ampliar.
- **Ampliar não faz mais a foto sumir quando o Google recusa a versão maior.** No lugar dela aparecia "A foto não carregou". Agora continua a que estava na tela.

**Por dentro**

- O indexador da busca pelo rosto roda quando há foto nova, e não mais em laço, 24 horas por dia. A foto nova entra na busca em poucos minutos, como antes, e um projeto que ninguém abre é relido de hora em hora.
- As conferências de cada PR rodam uma vez, não três, e em paralelo. Merge que só muda documento não publica o site de novo.
- Os documentos para quem programa ficaram menores e divididos por área (`AGENTS.md`, `.claude/rules/`). Os antigos estão inteiros em `docs/arquivo/`.

## [6.36.2] — 28/12/2026

- **A foto removida a pedido fica no Drive, e o site não pede mais para apagar.** Decisão do dono: a remoção tira a foto do site, e o arquivo fica guardado. O e-mail de segunda-feira "Foto removida a pedido ainda está no Drive" não sai mais, e a folha "Falta apagar do Drive" sumiu do painel. O pedido resolvido diz em que pasta a foto está ("Guardada no Drive"). O aviso de arquivo que voltou à pasta continua, sem pedir nada. Pedido novo, prazo e foto que ainda aparece no site avisam como antes.
- **Os textos do site dizem que o arquivo original fica no Drive.** O e-mail a quem pediu a remoção prometia limpar a pasta do evento, e os Termos, a política de privacidade e os documentos de *Legal* falavam em apagar de lá. Agora dizem o que acontece: a foto sai do site, o original continua guardado, e quem tem o link da pasta ainda pode vê-lo.
- **Painel: "Remover da galeria" responde mais rápido.** A resposta esperava até 6 segundos pela leitura das outras pastas do Drive, só para montar aquela lista.

## [6.36.1] — 27/12/2026

- **Pedido de remoção não some mais quando o navegador preenche o formulário sozinho.** O formulário tem um campo escondido, para pegar robô. Se o preenchimento automático escrevia nele, a pessoa lia "Pedido enviado", e o pedido não ia nem para o painel nem para o e-mail. Agora ele chega aos dois, com um aviso no e-mail. Vale para a galeria, a página do evento e o suporte.
- **"Pedir remoção" volta a funcionar em álbum de família ou privado.** Todo pedido feito dentro dessas galerias era recusado com "o seu acesso a esta galeria venceu", mesmo logo depois de entrar.

## [6.36.0] — 26/12/2026

- **No iPhone, o site avisa por quanto tempo as favoritas ficam.** O Safari apaga o que um site guardou depois de 7 dias sem visita, e quem voltava duas semanas depois encontrava as favoritas vazias, sem explicação. Agora o aviso aparece ao marcar e na tela das favoritas, junto com a saída: mandar o link delas para si mesmo. A ajuda e a política de privacidade também dizem.

## [6.35.4] — 26/12/2026

- **Segurar a seta no visor não trava mais.** O endereço da página mudava a cada foto, e os navegadores limitam isso: depois de alguns segundos com a seta apertada, o contador ou o link paravam na foto errada, e o Esc não funcionava direito. Agora o endereço muda quando a foto para na tela.

## [6.35.3] — 26/12/2026

- **Sair ficou imediato.** Apagar o cache fazia o navegador percorrer tudo o que tem guardado, de todos os sites, com a pessoa esperando: de 1 a 2 segundos num computador, mais num celular cheio. Agora ela sai na hora, e o cache é apagado em seguida, sozinho. Vale para "Sair deste aparelho" e para o painel.

## [6.35.2] — 26/12/2026

- **"Sair deste aparelho" também limpa o iPhone.** O Safari ignorava a ordem de apagar o que o site guardou (as fotos achadas pelo rosto, as marcadas), porque ela ia junto com um redirecionamento. O acesso já era fechado; agora o que estava guardado também sai, inclusive em iPhones antigos. Vale também para o "Sair" do painel.

## [6.35.1] — 26/12/2026

- **O download das fotos volta a mostrar o progresso.** Desde a troca da data (02/12), a foto saía sem dizer o tamanho: o navegador não mostrava quanto faltava, e uma foto cortada no meio do caminho era salva como se estivesse inteira. Agora o corte aparece como erro, e dá para baixar de novo.

## [6.35.0] — 26/12/2026

- **A foto baixada sai sem a localização.** O celular grava no arquivo a posição de onde a foto foi tirada, e o download do "tamanho máximo" a entregava junto. Agora ela é apagada na entrega (JPEG, HEIC, AVIF e formatos RAW), sem mexer na imagem, na câmera nem no tamanho do arquivo. O arquivo na pasta do Drive continua como está.

## [6.34.0] — 26/12/2026

- **Pedidos: "Registrar pedido" (#535).** Quem pede a remoção de uma foto por WhatsApp, e-mail ou pessoalmente agora tem o mesmo tratamento de quem usa o site: cole o link da foto, diga quem pediu e em que dia, e o pedido ganha prazo, lembrete e "Remover da galeria", que vale em todos os projetos. O contato é opcional, e nenhum e-mail sai ao registrar.
- **Pedidos: "Indicar a foto".** O pedido que veio só com o número ou um arquivo ganha a foto por um link, e com ela a remoção completa. Antes, o dono escondia pelo olho da galeria, e as cópias em outros projetos ficavam no ar.

## [6.33.0] — 26/12/2026

- **"Sair deste aparelho" no evento da turma e nos projetos fechados (#533).** Quem entrava num celular emprestado deixava as fotos abertas ali por até um ano, e só quem aprova podia fechar. Agora a própria pessoa sai, no alto da página: o acesso acaba naquele aparelho, o que o site guardou no navegador é apagado e a vaga volta. Vale para a aprovação, a senha e o código por e-mail.
- **A festa não fica guardada no aparelho nos últimos dias da validade.** A faixa "Disponível até" trocava a ordem de não guardar a página por uma mais fraca.
- **Métricas: a lista de erros mostra só erros de verdade.** O Chrome avisa como erro a animação que não acontece ao sair da galeria para outra página, e isso entrava na conta.

## [6.32.0] — 26/12/2026

- **Painel: o que o site guarda sobre uma pessoa, numa busca só (#531).** Em Ajustes → Dados, "Dados de uma pessoa" procura por nome, e-mail ou telefone nos oito lugares que guardam dado de alguém e prepara a resposta que a LGPD pede: o que há, para que serve, de onde veio e até quando fica. Vem marcado só o que é igual ao que foi escrito; o que só se parece, o dono confere. Se algum lugar não respondeu, a resposta não sai.
- **Painel: nas janelas, o Tab passa por tudo.** Ele pulava as caixas de marcar e os "ver mais", como o "A foto já aparece no Google?" depois de uma remoção.

## [6.31.1] — 26/12/2026

- **Quem aprova lê por que o pedido sumiu.** Com a tela aberta desde antes, aprovar um pedido que a pessoa já cancelou dizia só "Pedido não encontrado". Agora diz que quem pediu cancelou.

## [6.31.0] — 26/12/2026

- **Quem pediu para entrar no evento da turma pode cancelar o pedido (#528).** A tela "Pedido enviado" ganhou "Cancelar o pedido": o pedido e as três fotos do rosto são apagados na hora, e dá para pedir de novo. Antes, quem mudasse de ideia, errasse o nome ou saísse mal na foto tinha de esperar a decisão, por até 7 dias. Vale também para os projetos com o método "Aprovação".

## [6.30.1] — 26/12/2026

- **"Falta apagar do Drive" não repete o mesmo arquivo.** Quando a pasta "Só os vídeos" fica dentro da principal, o link aparecia duas vezes.

## [6.30.0] — 26/12/2026

- **Depois de remover uma foto, o painel ajuda a tirá-la do Google (#525).** A foto sai do site em minutos, mas o Google pode levar semanas para esquecer. A folha que aparece depois de remover traz os passos no Search Console e o endereço certo, com um botão para copiar. No pedido que envolve menor, ela já vem aberta nessa parte.

## [6.29.1] — 26/12/2026

- **O e-mail a quem pediu a remoção diz o que ainda falta.** A foto sai do site na hora, mas pode levar mais alguns dias para sumir da busca do Google e da pasta do evento no Drive. Antes, quem a encontrasse lá podia achar que nada tinha sido feito.

## [6.29.0] — 26/12/2026

- **Depois de remover uma foto a pedido, o painel mostra também o arquivo da pasta "Para o Instagram" e o da pasta de vídeos (#522).** A página do evento oferece essas pastas, e a versão que está nelas continuava à vista sem ninguém avisar. O link aparece logo depois de remover e no cartão resolvido.
- **Lembrete do que ficou no Drive.** Às segundas, o e-mail das 9h lista as fotos removidas a pedido que ainda têm arquivo no Drive, com os links.
- **Live Photo:** o vídeo dele entra na lista do que apagar, e não vira item da galeria quando só a foto é apagada.

## [6.28.0] — 25/12/2026

- **A remoção de uma foto não vence mais com o pedido (#519).** O pedido resolvido era apagado depois de 180 dias, por causa dos dados de quem pediu, e com ele iam as proteções que impedem a foto de voltar. Agora saem os dados da pessoa e fica só a identificação da foto. Se ela reaparecer, mesmo anos depois, o painel acusa. A política de privacidade e a de retenção dizem isso.

## [6.27.0] — 25/12/2026

- **Uma foto removida a pedido não volta se alguém a mandar de novo (#518).** Depois de apagado do Drive, o arquivo não contava mais como repetido: quem reenviava o lote inteiro o punha de volta no ar. O envio pelo site passa a recusar só aquele arquivo e a dizer por quê. O que voltar direto pela pasta do Drive é ocultado na leitura seguinte, e o dono recebe o link para apagar.
- **Pedidos antigos também são reconhecidos.** Os de antes da 6.22.0 não guardavam as medidas da foto. A tarefa da madrugada completa os que ainda têm a foto em alguma pasta.

## [6.26.1] — 25/12/2026

- **Restaurar uma cópia de antes de uma remoção não põe mais a foto de volta no ar (#516).** O projeto voltava sem a foto na lista de ocultas. Agora ela continua oculta, com as cópias conhecidas, e o painel diz quantas foram.

## [6.26.0] — 25/12/2026

- **Foto removida a pedido não volta ao ar com um toque no olho da galeria (#513).** Nada dizia ao dono, nem à editora, que aquela foto estava oculta porque alguém pediu. Agora o site recusa e explica. Se a pessoa voltou atrás, o dono registra no pedido dela, em Pedidos, e o olho volta a funcionar.

## [6.25.2] — 25/12/2026

- **Apagar do Drive uma foto removida a pedido não gera mais o aviso de foto sumida (#511).** O autor recebia "uma foto sua sumiu; se foi engano, pode reenviar", o que convidava a mandar de novo a foto que alguém pediu para tirar. As outras que sumirem continuam avisadas.

## [6.25.1] — 25/12/2026

- **Links do Drive legíveis no pedido já resolvido.** Saíam no azul do navegador, quase invisível no fundo escuro do painel.

## [6.25.0] — 25/12/2026

- **Fotos ocultas num projeto que ainda aparecem em outro, à vista do dono (#507).** Ocultar pelo olho vale só para aquele projeto, e a editora do álbum não tinha como saber que a mesma foto estava no projeto do evento. Agora elas aparecem no fim de Pedidos, com "Ocultar também" e "Deixar assim". O bloco só existe quando há alguma, e não manda e-mail.

## [6.24.0] — 25/12/2026

- **Cópia automática por dia (#505).** À meia-noite, o site guarda sozinho os projetos, as categorias e a prestação de contas, por 30 dias. Em Ajustes → Dados dá para escolher o dia e baixar, ou restaurar o que foi excluído. Antes, a volta de um erro dependia do último arquivo baixado.
- Os pedidos de remoção e os aceites não entram na cópia: são dados de terceiros, com prazo próprio. Continuam no backup que você baixa.

## [6.23.0] — 25/12/2026

- **O pedido de remoção pela página do evento vale o mesmo que o da galeria (#503).** Quem cola o link da foto faz um pedido que chega ao painel com a miniatura e o "Remover da galeria", tira as cópias do ar e leva ao arquivo no Drive. Antes chegava só o texto do link.
- **"Sou responsável por um menor na foto" também nesse formulário,** com a prioridade que a política promete. Antes só dava para dizer isso na galeria.
- **O pedido de menor tem 48 h, e não 15 dias,** no cartão do painel e no lembrete: é o que o guia dos direitos do titular diz.
- **O pedido diz em quanto tempo sai a resposta** (até 15 dias), na galeria e no e-mail de confirmação. Num vídeo, a folha fala em vídeo.
- **No iPhone, tocar num campo não dá mais zoom na página** (portão das fotos, pedido de remoção e suporte): os campos têm 16 px no toque.

## [6.22.0] — 25/12/2026

- **Depois de remover uma foto a pedido, o painel leva até o arquivo no Drive (#501).** O site só lê o Drive, e quem tem o link da pasta continua vendo a foto. Agora aparece o link de cada arquivo, na pasta do projeto e na do Entre Nós, para apagar com um toque. Os links ficam no pedido resolvido até o arquivo sair.
- **A cópia sai do ar mesmo que o original já tenha sido apagado do Drive.** O pedido guarda a medida e o tamanho do arquivo, para reconhecer a cópia sem ele.

## [6.21.0] — 25/12/2026

- **Pedido de remoção parado gera lembrete (#499).** O site promete responder em até 15 dias, e só o e-mail do dia do pedido avisava. Agora sai um lembrete às 9h quando um pedido faz 3, 7, 10, 13 e 15 dias, e a cada 5 dias depois do prazo. De menor de idade, começa no dia seguinte.
- **O mesmo e-mail acusa a foto removida que voltou a aparecer** em algum projeto, todo dia, até alguém resolver.
- **O cartão do pedido diz até quando responder,** em vermelho nos últimos dias.

## [6.20.0] — 25/12/2026

- **Remover uma foto a pedido vale para as cópias dela (#496).** Vários eventos estão publicados duas vezes, no fotos e no Entre Nós, cada um com a sua pasta. "Remover da galeria" tirava a foto de um e a cópia seguia no outro. Agora ela sai de todos, e o painel diz de onde.
- **Pedidos mostra o que ainda está no ar.** Uma foto já removida a pedido que ainda aparece em algum projeto volta para os pendentes, com o selo "Ainda no ar" e um botão para ocultar. Vale também para os pedidos decididos antes desta versão.
- **Ao ocultar uma foto pela galeria,** o aviso diz se a mesma foto está em outro projeto. Ocultar ali continua valendo só para aquele projeto.
- **Privacidade:** a política diz que a foto removida sai de todos os projetos em que o mesmo arquivo aparece.
- **Por dentro:** os testes que enchem um limite por dia ou por hora não falham mais quando rodam bem na virada (à meia-noite UTC, 21h em São Paulo, um deles barrou um deploy).
