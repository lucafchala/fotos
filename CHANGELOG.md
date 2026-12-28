# Changelog

O que mudou em cada versão do site, do ponto de vista de quem usa e de quem
mantém. O detalhe técnico de cada item está no PR e nos documentos citados.

A **2.0.0** é a primeira versão com número: antes dela o projeto não numerava
versões, e o histórico está nos PRs e no git. O número mora em dois lugares
que andam juntos — `package.json` e `VERSAO` em `src/config.js` — e aparece no
painel (barra lateral e *Ajustes → Sobre*), na faixa da prévia e em
`versaoSite` no `/api/healthz`.

**Como as versões funcionam** (a regra completa está no comentário de `VERSAO`,
em `src/config.js`; revista pelo dono em 01/12/2026). O número só sobe quando
quem usa o site nota a mudança. **Maior** é raro: impacto grande e visível
(um produto novo aberto ao público, um redesenho inteiro, uma função usada que
sai). **Menor** é função nova ou mudança visível. **Correção** é defeito,
texto, acessibilidade, desempenho ou segurança. O que ninguém nota (por
dentro, testes, CI, docs, custo interno) não sobe número e entra na seção
atual, em "Por dentro". Um número por merge na `main`: vários PRs integrados
juntos ganham um número só. Na dúvida, o nível menor. `tests/versao.test.js`
reprova se `package.json`, `VERSAO` e a primeira seção deste arquivo
divergirem, e se o README ficar para trás.

## [6.36.2] — ainda não publicada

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

## [6.19.10] — 25/12/2026

- **Duas mudanças ao mesmo tempo não se apagam mais (#494).** Se alguém salvasse um projeto segundos depois de outra pessoa ocultar uma foto, a foto podia voltar ao ar, e as duas telas diziam "salvo". Agora o site confere antes de gravar e refaz a segunda mudança em cima da primeira. Vale para os projetos, para os pedidos de remoção e para a prestação de contas.
- **Documentos legais:** os links para o documento anterior e o próximo têm nome para o leitor de tela.
- **Por dentro:** um pedido que oculta uma foto termina mesmo se a aba for fechada no meio. Excluir uma categoria tira a categoria dos projetos antes de apagá-la da lista.

## [6.19.9] — 25/12/2026

- **Leitor de tela:** a entrada de quem cuida do álbum e a página de erro do login não diziam onde começa o conteúdo principal. Eram as duas últimas páginas do site sem isso.

## [6.19.8] — 25/12/2026

- **Quando a verificação de segurança não passa, a mensagem manda tentar de novo, e não recarregar.** Na busca pelo rosto, na entrada com senha ou código e no envio de fotos, a página já renova a verificação sozinha; recarregar jogava fora as selfies ou a lista de arquivos.

## [6.19.7] — 25/12/2026

- **Os avisos que aparecem embaixo da tela dão tempo de ler.** Uma frase longa ficava espremida em metade da largura do celular e sumia em 2,6 segundos. Agora usa a largura toda, e o tempo cresce com o texto.

## [6.19.6] — 25/12/2026

- **As páginas do Entre Nós que pedem alguma coisa dizem quem está pedindo.** O pedido de acesso à festa (nome e fotos do rosto) e a entrada de quem cuida do álbum agora dizem quem faz o site, que ele não é do colégio e o que nunca é pedido, com a privacidade e o contato à mão.
- A entrada de quem cuida do álbum avisa que ninguém precisa de senha para ver as fotos, e leva ao álbum.
- O rodapé do álbum diz que ele não é um site do Colégio Santa Cruz.

## [6.19.5] — 25/12/2026

- **Galeria de família ou privada: voltar no dia seguinte não dá mais "página não encontrada".** O acesso vale 12 horas; depois disso, ou ao abrir o link da galeria que alguém mandou, a pessoa cai na página do projeto, de onde entra de novo.
- **Baixar uma foto com o acesso vencido** dizia que ela não estava mais no álbum. Agora diz que o acesso venceu.
- **Política de retenção:** faltavam o passe da galeria e os cookies de prévia, de edição e de contagem da galeria.

## [6.19.4] — 25/12/2026

- **Galeria aberta há horas continua funcionando.** Depois de 2 horas com a página aberta, a busca pelo rosto, o pedido de remoção, o contato e o envio de fotos eram recusados com "recarregue a página", e a pessoa perdia a selfie ou o que tinha escrito. Agora valem por 7 dias.
- **Pedido de acesso com câmera:** quem volta a uma aba antiga ganha a página nova antes de começar, e não uma recusa no fim.
- As mensagens de recusa só mandam recarregar quando recarregar resolve.

## [6.19.3] — 25/12/2026

- **Fechar a foto logo depois de abrir funciona de primeira.** O × e a tecla Esc eram ignorados no quase meio segundo da abertura, e era preciso tocar de novo.

## [6.19.2] — 25/12/2026

- **Impressas ou salvas em PDF, as páginas de texto saem em preto.** Com o tema escuro, a prestação de contas, os números do álbum, a ajuda e os documentos legais saíam em cinza-claro, porque o navegador não imprime o fundo.
- **A prestação de contas impressa traz cada gasto**, mesmo com a lista fechada na tela.
- A faixa do álbum não sai mais no papel, aqui nem nos outros sites.

## [6.19.1] — 25/12/2026

- **Tocar numa seção da galeria leva ao lugar certo.** O título parava escondido atrás da barra, mais alto a cada seção pulada. E, depois de girar o celular, a página ia parar milhares de pixels adiante.

## [6.19.0] — 25/12/2026

**Galeria**

- **Sobra mais tela para as fotos no celular.** O cabeçalho inteiro ficava preso no topo e tomava de um quarto a um terço da tela. Agora, rolando, ficam só os botões e os filtros. Com o celular deitado, nada fica preso.
- **O nome do evento aparece inteiro.** Nos nomes compridos ele terminava em reticências, no título e nos links para o evento anterior e o próximo.
- **A lista de eventos abre no lugar certo.** No celular, a barra que se toca para abrir (e para fechar) sumia embaixo do cabeçalho.
- No iPhone com iOS 15 o cabeçalho não tinha fundo, e as fotos passavam por trás dos botões.

**Páginas de projeto**

- **"As fotos virão em breve" não parece mais um botão de baixar.** Ele tinha a cor do botão principal, e o texto sumia depois do toque ou com o mouse em cima.

**Acessibilidade**

- **Os botões continuam legíveis com o mouse em cima.** No tema claro eles clareavam junto com a letra e ficavam abaixo do contraste mínimo.
- **Quem usa o alto contraste do Windows vê as barras de [/numeros](https://entrenos2026.com/numeros) e de [/contas](https://entrenos2026.com/contas)** e o contorno dos botões. O navegador apagava os fundos, e com eles as barras.
- **Com o texto ampliado no celular** (o "aA" do iPhone, a letra grande do Android), os valores de /contas, os cartões de /numeros e as datas da página inicial não saem mais da tela nem são cortados. A lista de eventos do álbum mostra até quatro linhas do nome.
- Em /numeros, a palavra "fotografaram" saía do cartão no celular, mesmo no tamanho normal.

## [6.18.4] — 24/12/2026

**Documentos legais**

- **O título aparece uma vez só.** Em doze documentos saíam dois, um embaixo do outro: o curto do menu e o completo.
- **A lista dentro de um passo fica dentro dele.** No plano de incidentes ela saía solta, e a numeração voltava para o 1 no meio do passo a passo.
- **Os endereços abrem.** O da ANPD, para onde a pessoa pode reclamar, aparecia como texto entre `<` e `>`.
- **Nada passa da largura da tela no celular.** A autorização de imagem e a avaliação do ECA Digital empurravam a página para o lado, e a linha de assinatura saía cheia de barras.
- **A Central mostra a data certa da Política de Privacidade.** Dizia 23/12; a política é de 24/12. As duas agora leem a mesma data.
- A política dá o nome completo de quem responde pelos dados, Luca Ferriani Chala.

**Páginas de projeto**

- **A capa do vídeo ficou nítida.** O site usava a miniatura de 480 px do YouTube em tela cheia; agora usa a de 1280, quando o vídeo tem.
- **O projeto sem texto se apresenta melhor na busca e no link do WhatsApp.** A descrição era só a data; agora diz também de quem são as fotos, com o nome completo e o @.

**Acessibilidade**

- **Dá para rolar as tabelas e os comandos dos documentos pelo teclado**, e o leitor de tela diz o nome de cada tabela.
- Os links no meio do texto dos documentos são sublinhados, como já eram nas outras páginas legais. A cor sozinha quase não se distinguia do texto.

## [6.18.3] — 24/12/2026

**Velocidade**

- **As páginas respondem mais cedo ao toque em celular lento.** A Cloudflare punha em todas elas um script contra robôs que segurava a tela por até 1 segundo. Agora a página sai marcada para ela não mexer.
- **A faixa azul do álbum nos outros sites aparece junto com a página.** Chegava um instante depois e empurrava tudo para baixo. O script dela agora já vem com o título e o link, sem um segundo pedido.

**Privacidade**

- **Uma visita comum não deixa mais nenhum cookie da Cloudflare.** Os dois que ela gravava, um deles por 1 ano, vinham do mesmo script.

**Por dentro**

- Depois de cada publicação, o roteiro que abre o site de verdade confere se o script continua fora e se a página chega comprimida.

## [6.18.2] — 24/12/2026

**Na busca do Google**

- **As fotos das galerias públicas podem aparecer no Google Imagens com o crédito.** O endereço entregue ao Google era de um servidor dele mesmo, que não vale no mapa de fotos; agora é o do site.
- **Dá para tirar uma foto da busca com urgência**, como os Termos prometem. A ferramenta do Google só aceita endereço de um site seu, e o das fotos não era. A foto ocultada também passa a não abrir mais no endereço que o Google conhece.
- **O título de cada galeria termina com o nome de quem fotografou**, quando a foto é de Luca. O nome completo entra nos dados de todas as fotos, igual ao de lucafchala.com.
- **O mapa do site do álbum** também atende em `entrenos2026.com/sitemap.xml`. Ali saía o do site de fotos, com páginas de outro endereço.

**Ao mandar um link**

- **A foto do cartão da galeria e do álbum sai do próprio site**, como já era na home. O WhatsApp às vezes não conseguia a imagem, e o cartão chegava só com texto.

**Acessibilidade**

- **No celular, o Tab não para mais num botão invisível.** O botão fixo da página do projeto recebia o foco enquanto estava fora da tela.
- **Na home, o leitor de tela diz o nome de cada projeto uma vez**, não duas.

**Por dentro**

- `/llms.txt` virou um resumo do site para IAs, no formato que elas leem. Era uma cópia das regras do `robots.txt`.

## [6.18.1] — 24/12/2026

**No aviso do álbum**

- **No celular, a faixa azul é uma linha só**: o nome do álbum e "Ver o álbum". Tomava três ou quatro e empurrava a página, aqui e nos outros sites. Na contagem para o lançamento, a data e o relógio continuam.
- **Nos sites de coluna estreita** (links curtos, pastes, PU2XIK), a faixa virou um cartão com respiro embaixo. Encostava no que vinha depois.

**Privacidade e segurança**

- **A política cita os cookies da Cloudflare** (`cf_clearance` e `__cf_ob`), que ela grava ao entregar o site. Faltavam na lista.
- **O cookie da contagem de visitas dos projetos** só viaja por conexão segura, como o da galeria já fazia.

## [6.18.0] — 24/12/2026

**Na home**

- **O cartão grande do lançamento tem foto.** O álbum que só tem capa escolhida nos eventos saía sem imagem.
- **O aviso de lançamento não abre mais por cima da home.** Ele repetia a faixa e o cartão grande que já estão na página.
- **O fim da home não treme mais.** A barra de busca abria e fechava sem parar quando a rolagem chegava ao fim da página.

**No álbum**

- **A capa de tela cheia abre mais leve.** Só a primeira foto baixa junto com a página; as outras chegam uma a uma, depois. Com economia de dados ou menos movimento ligados, fica só a primeira.
- **As capas saem do próprio site**, sem passar pelo Google.

**Na busca do Google**

- **O nome completo e o @lucafchala** estão na descrição da home, em `/sobre` e no rodapé de todas as páginas, com link para lucafchala.com. `/sobre` e `/equipamentos` dizem no título de quem são.
- **O nome do site** ("fotos · Luca F. Chala" e "Entre Nós") está declarado para o resultado da busca, que hoje pode mostrar só o endereço.
- **Miniatura grande** liberada no resultado da home, dos projetos e de `/sobre`.

**Privacidade**

- **Para pais e responsáveis:** um resumo do que o site tem, qual é o risco e como tirar uma foto, em `/privacidade` e na ajuda do álbum.
- **ECA Digital:** a avaliação do site diante da lei está em `/legal/eca-digital`.
- **Quem teve uma foto tirada do álbum** recebe o motivo e o caminho para contestar.

**Por dentro**

- **O segundo fator do painel vale em qualquer endereço.** O `workers.dev` do site não passa pelo Cloudflare Access, então ali o painel não abre nem com a senha certa. Os documentos legais, que diziam não haver segundo fator, foram corrigidos.
- Plano de incidentes: o que fazer se alguém enviar conteúdo de exploração ou abuso.
- O estilo do rodapé das páginas legais e de suporte é uma cópia só (`FOOTER_CSS`).

## [6.17.2] — 24/12/2026

**Na galeria e no álbum**

- **Girar o celular** mantém na tela a foto que estava à vista, em vez de cair noutro ponto do álbum.
- **Baixar em um ZIP:** um vídeo grande demais para o ZIP vai à parte, e as outras fotos saem normalmente. Antes ele parava tudo.
- **Pedir remoção:** a resposta de um pedido não aparece mais no formulário aberto para outra foto. O limite de 1000 letras da mensagem aparece ao digitar.
- **Filtros:** a seção que ficou sem nenhuma foto sai da faixa, e tocar numa foto e filtrar logo em seguida não abre outra.
- **Link do Drive:** "Tentar novamente" depois de uma verificação recusada manda uma verificação nova. Antes repetia a mesma, e a recusa voltava.
- **Pedido de acesso:** voltar no meio da câmera não deixa mais a etapa sem botão, e voltar durante a verificação cancela o envio.
- **Mandar suas fotos:** um nome recusado volta para o campo do nome, com o motivo.
- **"Ver minhas fotos":** "Esquecer" vale mesmo com uma busca em andamento, e a lista com mais de 30 dias é apagada do aparelho na próxima visita.
- **"Em breve":** a contagem segue a hora do site, não a do aparelho.

**No painel**

- **Links:** um endereço sem "https://" é completado, e o que não é endereço é recusado com o nome do campo. Antes ele sumia e o painel dizia que tinha salvado.
- **Pedido já resolvido** em outra aba: o painel diz o que ficou decidido, não o botão que foi tocado.
- **Restaurar backup:** quando falta uma segunda leva, a página não recarrega sozinha e o aviso fica na tela.
- **Contas:** o formulário trava enquanto salva, um texto em edição não segura mais o outro, e um lançamento mudado em outra aba tem aviso próprio.
- **Teclado:** depois de salvar, o foco volta ao "Editar" do mesmo projeto.

**Por dentro**

- **Testes que faltavam:** uma revisão estragou o código de propósito, uma linha por vez, e anotou o que nenhum teste percebia. O que passou ganhou teste: login nas listas com dados pessoais, foto anexada fora do banco, quem saiu da busca, validade dos acessos, limites da editora, a entrada por senha e por e-mail, a assinatura das fotos, o pedido de remoção e a retirada de fotos do índice de rostos. O site não mudou.
- O teste do balde de fichas caía à toa quando a máquina do CI estava lenta.

## [6.17.1] — 24/12/2026

- **Busca pelo rosto no celular:** a autorização e o botão "Tirar selfie" aparecem na primeira tela. Antes era preciso rolar por cima das dicas, que agora ficam abaixo do botão. O texto da autorização ficou mais curto e continua dizendo o que a lei pede: dado biométrico, para que serve, que a selfie não é guardada e o que vale para quem tem menos de 18 anos.

**Por dentro**

- O leitor de HTML dos testes não usa mais as expressões regulares que o CodeQL apontava, e dois testes conferem o domínio inteiro em vez de um pedaço do endereço.

## [6.17.0] — 23/12/2026

**No painel**

- **Um nome só:** o que está na lista se chama "projeto" em todo lugar. "Evento" ficou só para os capítulos do álbum e para o acontecimento em si (#459).
- **Ajuda recolhida:** os textos longos do formulário e de Ajustes mostram a primeira frase; o resto abre em "Saiba mais". Avisos de risco, custo e privacidade continuam inteiros (#459).
- **Teclado:** ao passar com Tab, o campo focado do formulário rola até ficar inteiro na tela.
- **Desempenho para os visitantes:** bloco novo em Métricas com o tempo da foto principal, a resposta ao toque, os pulos da página e os erros mais comuns dos últimos 7 dias. O próprio site soma as medições; não precisa configurar nada (#134).

**Segurança**

- **Um visitante não fecha mais o envio de fotos dos outros:** o limite diário do álbum conta o que chega, não o tamanho prometido.
- **O código por e-mail da entrada tem limite próprio:** pedidos de código no portão do Drive não derrubam mais a entrada dos projetos por e-mail. E um IP pede no máximo 15 por dia.
- **O e-mail de confirmação de um pedido** não leva mais texto escolhido por quem pediu (nome de arquivo, endereço de projeto inexistente).

**Por dentro**

- Deploy: reverte também quando o `healthz` não volta, confere a versão promovida e cria a tag num job à parte (#463).
- Indexador de rostos: saiu o modo que guardava o estado num arquivo local quando faltava o token. O estado mora só no site (#427).
- Página do projeto: a data do aviso de novas fotos e o endereço entram no script com o `<` escapado, como o resto da página. São campos que só o dono grava (#469).

## [6.16.0] — 23/12/2026

Revisão do repositório inteiro, arquivo por arquivo: cada defeito abaixo foi
reproduzido antes da correção e ganhou um teste.

**Quem vê as fotos**

- **As favoritas valem para o álbum todo.** Favoritar num evento apagava as dos
  outros, e duas abas abertas se sobrescreviam.
- **Vídeo antigo volta a tocar.** A versão leve deixava de tocar depois de 30 dias.
- **Foto apagada do Drive não para o download em lote.** Ela é pulada, e a tela
  diz quantas faltaram. Fotos de um capítulo removido vão para "Fotos apagadas".
- **Telas que dizem o que houve:** filtros sem resultado têm "Limpar filtros", o
  link de uma foto que saiu avisa, e o pedido de remoção tem "Tentar de novo" e
  um e-mail quando a verificação falha.
- **A busca da home ignora acento.** "aniversario" acha "Aniversário".
- **Avisos de foto nova são por álbum.** Quem já tinha ligado vê o botão
  desligado até tocar de novo; os avisos antigos continuam chegando.
- **Janelas mais fáceis de usar pelo teclado e pelo leitor de tela**, com foco no
  título, e a folha de download rola com o celular deitado.

**Busca pelo rosto**

- **"Não quero aparecer" funciona sempre**, mesmo com a busca desligada, vale na
  mesma medida em toda busca e apaga também o que ficou guardado no aparelho.
- **Menos gasto na Amazon:** com "Procurar nas fotos" desligado, nada é lido; o
  progresso é gravado a cada 100 fotos; uma foto recusada é tentada até 3 vezes.
- O endereço do projeto não muda depois que ele tem índice de rostos: o índice
  ficaria preso ao endereço velho.

**Evento só para aprovados**

- **"Fechar todos" fecha mesmo.** A entrada automática fica pausada até ser
  religada no painel, e quem foi cancelado não volta sozinho.
- **As fotos do rosto somem no prazo.** Cancelar o acesso apaga as três; um pedido
  parado é recusado em 6 dias.
- Senha errada bloqueia o aparelho, não o Wi-Fi inteiro. "Fora do ar" aparece
  quando o limite de e-mails do dia acabou, em vez de "código enviado".

**Painel**

- **Duplicar um projeto cria uma cópia oculta**, sem senha e sem os recursos pagos.
- **Formulário aberto há tempo não sobrescreve o que mudou depois:** o painel
  recusa e pede para recarregar.
- "Marcar como resolvido e avisar por e-mail" pede confirmação. Pasta do Drive não
  reconhecida, chave Pix e data recusadas aparecem como erro.
- **Backup:** diz o que leva, inclui quem saiu da busca pelo rosto e avisa o que
  ficou de fora ao restaurar.
- **Remoção:** "Manter" num pedido não desfaz a remoção concedida em outro, e o
  pedido de um projeto apagado pode ser fechado.
- Anexo de até 2 MB no suporte volta a passar.

**Segurança e privacidade**

- **Lista de projetos ilegível dá erro, não um site vazio**, e nunca é gravada por
  cima.
- `/api/healthz` mostra em público só o tipo do problema; o detalhe, só no painel.
- `/api/recentes`, o sitemap e o aviso de fotos novas pulam galerias controladas ou
  vencidas.
- A Política de Privacidade e os outros textos legais dizem o que o site faz hoje.

**Por dentro**

- **Desempenho para os visitantes medido no Analytics Engine (#134):** tempos de
  carga e erros de 10% das visitas, sem IP nem identificador, por três meses.
- Mais de 60 testes que passavam mesmo com a regra quebrada agora reprovam.
- O script dos vídeos leves separa erro de "sem galeria" e aceita vídeo de lado
  ímpar; a migração do D1 confere a coluna de verdade; a auditoria de dependências
  reprova quando o npm não responde.
- As contas de custo da busca usam o preço de São Paulo (US$ 0,0013 por chamada).

## [6.15.0] — 22/12/2026

Parte da lista de #459.

- **Contas: "Virou gasto".** Quando a fatura chega, o gasto previsto passa a ser
  o gasto, e o custo mensal gera um, já preenchido: falta conferir a data e o
  valor.
- **A foto da página do projeto amplia pelo teclado**, com Enter ou espaço.
- **"Turma em números" diz quantos eventos ficaram fora da conta** (os que são
  só para a turma).
- **Campos do painel com borda visível**, e os e-mails da página `/legal` com
  área de toque maior.

## [6.14.1] — 22/12/2026

- **As capas da home vêm do próprio site.** Aparecem mais rápido e não dependem
  mais do Google responder na hora (#137). Se o site falhar, cada capa volta ao
  Google sozinha.
- **O cartão do link no WhatsApp leva a imagem do site** na home e na página do
  projeto. Antes o WhatsApp às vezes não conseguia a foto no Google, e o cartão
  saía só com texto.

## [6.14.0] — 22/12/2026

- **Contas: lançar várias doações e conferir com o extrato.** No painel, o
  formulário vem primeiro, já em Doação, e guarda o tipo e a data para o
  próximo. A lista vem por dia, com quantidade e soma. Um lançamento igual
  avisa, sem impedir, e "Repetir o último" copia o anterior.
- **O painel não perde o que foi digitado em Contas.** Sem rede ou com outra aba
  aberta, o formulário fica como estava; sair ou editar por cima pergunta antes.
- **Correção no painel:** nas confirmações, Enter com o foco em "Cancelar"
  confirmava a ação. Agora cancela.
- Painel: índice em Ajustes, setas nos seletores, título do projeto na folha de
  edição e erros que dizem o que fazer.
- **Páginas públicas mais claras.** O "Em breve" fica legível sobre a capa, e o
  contador da foto ampliada volta ao tamanho certo. Sem internet, as telas
  avisam em português. Botões que dependem de JavaScript só aparecem quando
  funcionam.
- **Álbum:** a abertura e a linha do tempo contam os mesmos eventos. No celular,
  "Copiar código Pix" vem antes do QR, e o link da prestação de contas parece
  link. Em `/contas`, "Observações" ocupa a linha inteira no computador.

## [6.13.1] — 22/12/2026

- **Foto ocultada sai também das capas.** Ocultar tirava a foto da galeria, mas,
  se ela fosse uma das "Fotos de capa" (ou a capa escolhida de um evento), ela
  continuava à vista na home, na página do projeto, na espera do lançamento, no
  destaque e na imagem do link compartilhado. Agora a próxima capa assume o
  lugar; sem outra, o projeto fica sem capa. Mostrar a foto de novo a devolve.
- O relatório para o cliente também não leva foto oculta.
- **Painel:** a capa oculta continua na lista, com o aviso "oculta: não aparece
  ao público".

## [6.13.0] — 22/12/2026

- **As capas da página do projeto saem do próprio site (#137).** Antes vinham
  direto do Google a cada visita. Agora usam o mesmo endereço das fotos da
  galeria (`/f/`), com cópia no R2 e no cache da Cloudflare. Se o site falhar na
  imagem, a página busca a mesma foto no Google, como antes. Capa apagada do
  Drive some do site em cerca de uma semana; tirá-la do projeto é na hora.
- `CAPAS_NO_SITE = "0"` (`wrangler.toml`) volta todas para o Google. A home, a
  tela de espera, o destaque e a imagem do WhatsApp não mudaram.

- **Prestação de contas mais curta, com uma meta.** `/contas` abre com o mês até
  o qual o site está pago, a meta de mantê-lo no ar até dezembro de 2028, quanto
  custa um mês e um botão para ajudar. O saldo continua na página, junto do que entrou e do
  que saiu. No computador os quadros ficam lado a lado, e a lista de cada gasto
  abre com um toque. Quanto falta para a meta aparece só no painel.

## [6.12.0] — 22/12/2026

- **A prestação de contas diz até quando o site está pago.** A página `/contas`
  mostra os custos que se repetem e, com o saldo livre, por quantos meses eles
  estão cobertos. É uma estimativa e não conta doações futuras.
- **Valor aproximado explicado.** Quando há algum, a página diz que ele está
  arredondado para cima e que o exato entra quando a fatura chega.
- **Painel → Contas:** novo tipo "Custo que se repete"; o botão "Já me devolvi"
  limpa de uma vez o que o dono tinha adiantado; e a importação pode apagar o
  que não estiver no arquivo, com confirmação, tudo no registro e uma cópia do
  que havia baixada antes.
- **Importação mais segura:** arquivo com aspas que não fecham é recusado, coluna que
  falta não apaga o que já estava lançado, e a planilha salva pelo Excel em
  português entra com os acentos certos.

## [6.11.0] — 22/12/2026

- **Prestação de contas das doações.** A página `/contas` mostra quanto o álbum
  recebeu, cada gasto e quanto sobrou, com uma tabela para baixar. As doações
  aparecem somadas, sem nomes. O link sai na seção "Apoie o projeto" e na ajuda
  quando a página é publicada.
- **Painel: nova seção "Contas"**, para lançar, corrigir, importar e publicar.
  Um registro guarda cada mudança, e o backup leva tudo.
- **O painel avisa quando há foto solta na raiz do projeto (#266).** Na galeria
  por capítulos, foto e vídeo fora das subpastas não aparecem no site, e nada
  dizia isso. "Pastas e links…" agora mostra quantos são e onde mover.
- **Acessibilidade:** a faixa do projeto em destaque, no topo das outras
  páginas, passa a ser uma região própria para quem usa leitor de tela.

**Por dentro**

- **O `src/index.js` foi dividido (#255).** Eram 9 mil linhas com todas as
  rotas; ficaram o roteador e o cron, em cerca de 600, e cada assunto virou um
  arquivo (`src/rota-*.js`). O pacote publicado tem as mesmas declarações de
  antes, uma a uma; só mudou o arquivo onde cada uma mora.

## [6.10.0] — 21/12/2026

- **Links antigos de download voltam a funcionar (#266).** Quando um álbum
  passava a ter capítulos, o link de uma foto compartilhado antes disso dava
  "não encontrado". Agora ele leva à foto dentro do capítulo dela.
- **A contagem de fotos de cada evento não inclui as ocultas (#266)**, nem o
  "N novas" do índice. Um evento já lido acerta o número na próxima vez que
  alguém o abrir.
- **Fotos e vídeos que o Drive guardou sem tipo aparecem na galeria (#267).**
  Alguns aparelhos enviam HEIC, RAW e `.mov` como arquivo genérico, e eles
  ficavam de fora. Entram quando o Drive tem uma miniatura deles.
- **Escolher as capas direto da pasta (#217).** No painel, "Escolher do Drive"
  abre as fotos do projeto (ou de um capítulo) numa grade: é tocar nas que vão
  ser capa, na ordem. Colar links continua funcionando.
- **Painel:** as métricas por capítulo mostram o nome do evento como está na
  pasta ("Colação de grau"), e não mais o do endereço ("Colacao de grau").

**Por dentro**

- **Conferência visual depois de cada deploy (#135).** O workflow "Olha a
  produção" abre a home, o suporte e um projeto num navegador, no celular e no
  computador, e avisa se houver erro de script, algo barrado pela CSP, imagem
  quebrada ou página que rola para o lado. Os prints ficam 7 dias no artefato,
  com as fotos borradas.
- **Chromium 161 nos roteiros de navegador** (`playwright-core` 1.66.1). A
  suspeita de foto pedida duas vezes, anotada na 6.9.0, era do roteiro: a rede
  simulada desligava o cache do navegador. Com o cache ligado, o Chromium 161
  pede cada foto uma vez só.
- **Documentação revista de ponta a ponta.** A árvore de arquivos da referência
  volta a estar completa, e um teste reprova quando ela ficar para trás.

## [6.9.1] — 21/12/2026

- **O Pix do Entre Nós volta a funcionar.** O QR code e o "copia e cola" usavam
  a chave de telefone, que os bancos recusavam ("Este QR Code é inválido").
  Agora são o código gerado pelo app do Inter, com a chave aleatória. Vale
  mesmo com o telefone ainda salvo no painel (`CODIGO_DO_BANCO`, em `src/pix.js`).

## [6.9.0] — 21/12/2026

- **O destaque da home preenche o espaço (#384).** No computador, a foto do
  projeto em destaque ficava com faixas vazias dos lados e o painel ao lado só
  tinha a data e um título pequeno. Agora as faixas mostram a própria foto
  ampliada e desfocada (a foto continua inteira, sem corte), e o painel tem
  a data por extenso, o título grande, a descrição do projeto (se houver) e
  "Ver as fotos". No celular, a foto ganha o mesmo fundo, e o cartão, a
  descrição e o "Ver as fotos".

**Por dentro**

- Vitest 5 (#180): o `@cloudflare/vitest-pool-workers` parou de receber
  atualização e virou `@cloudflare/vitest-plugin`, que aceita o 5. O Dependabot
  deixa de segurar o major. Junto: wrangler 4.176, TypeScript 7.1, esbuild
  0.28.2 e o aviso do `semver` fechado. O `playwright-core` fica preso no 1.66.0:
  o 1.66.1 traz o Chromium 161, em que a primeira foto da galeria no celular é
  pedida duas vezes (a investigar antes de subir).

## [6.8.0] — 17/12/2026

Pensada para o celular, que é onde o painel e a galeria mais abrem.

**Para quem visita**

- **Baixar muitas fotos, do melhor jeito de cada aparelho (#248).** Acima de 10
  fotos a folha pergunta antes ("Baixar todas?", com o tamanho estimado e
  Cancelar). No computador, as fotos vão num **ZIP só** (no disco, ou em partes
  de 300 MB); no iPhone, no iPad e no Android com a folha de compartilhar, em
  lotes de 10 ("lote 2 de 5", com barra); sem nada disso, uma a uma pela fila.
  Quando o Google recusa, a fila espera **uma vez** (a espera que ele pedir,
  até 2 min), tenta **uma** vez mais e, se falhar de novo, mostra "Tentar de
  novo". Acaba o laço de 5 minutos.
- **Controle de acesso por projeto (#136).** O dono liga senha, código de 6
  dígitos por e-mail (com lista de e-mails e domínios) e/ou pedido com
  aprovação; a pessoa entra por qualquer um. Uma tela de entrada pensada para o
  celular. O Entre Nós não muda.
- **Validade da galeria (#441).** O campo "Disponível até" põe um aviso nos
  últimos 14 dias e, depois da data, a página "galeria encerrada". Nada é
  apagado; mudar a data reabre.
- **Lançamento marcado para qualquer projeto.** Antes da hora, a página e a
  galeria mostram título, capa, **contagem regressiva**, a data por extenso,
  "Adicionar à agenda" (.ics) e "Copiar link". Em zero, a página recarrega.
- **Faixa de fotos escolhidas na página do projeto (#249).** O dono marca as
  fotos (estrela no visualizador, só para ele; até 24); a página mostra uma
  faixa rolável que abre a galeria na foto.
- **Ordem por horário entre câmeras (#440).** "Ajuste de horário por pasta"
  (`pasta = ±HH:MM`) corrige o relógio de uma câmera só na hora de ordenar. Nenhum
  arquivo nem nome muda.
- **Busca pelo rosto mais barata e mais calma.** "Tirar selfie" abre a câmera e
  pega três quadros (de frente, virar, sorrir); o servidor procura com o
  primeiro e só chama os outros se achar menos de 5 fotos. Quando muita gente
  busca ao mesmo tempo (429), a tela mostra "Tentando de novo em 0:42…", com
  Cancelar que de fato para.
- **Cartão "minhas fotos" só no álbum.** A galeria comum deixa de oferecer o
  cartão para os stories; ele fica no Entre Nós (e nos álbuns com texto de
  abertura).
- **Capa do Entre Nós na home**, e o índice da galeria respeita "reduzir
  movimento".
- **/suporte (#383):** o botão desabilitado tem contraste legível.
- **Visualizador mais rápido.** Miniatura de espera em todo slide e pré-carga
  de 10 fotos à frente com a rede boa (rede ruim segue com 2).

**Para o dono**

- **Painel redesenhado, foco no celular (#220).** Abas **Projetos, Pedidos,
  Métricas, Entre Nós e Ajustes**; menu "⋯" com 5 itens; edição do projeto em
  abas (a de **Recursos com custo** explica o que gasta na AWS e que nada é
  cobrado do cliente); edição em tela cheia no celular; aba ativa sempre à
  vista. Nenhuma função some, só muda de lugar.
- **Relatório do projeto para o cliente (#439) e as 10 mais baixadas (#265).**
  O site conta os downloads de cada foto (total e 90 dias);
  `/dashboard/relatorio/<slug>` abre uma página A4 para imprimir ou salvar em
  PDF. Há um fotógrafo só, então o relatório é por projeto.
- **Busca nas fotos por projeto.** O campo `buscaLeituras` escolhe, em cada
  projeto, entre ler "texto" (palavras) e "coisas" (objetos); sem o campo vale
  `ROSTO_LEITURAS`. Com a busca desligada, o indexador não gasta leituras.
- **R2 só sob demanda.** Acaba a pré-cópia do álbum e o aquecimento de
  miniaturas do cron. O original entra no R2 no primeiro download e fica **30
  dias** (sem renovar); a miniatura, 7. O dono roda uma vez o comando de
  lifecycle (`docs/REFERENCIA.md`, "Pré-cópia para o R2").

**Por dentro**

- Velocidade: o painel lê 2 vezes menos o KV por abertura (4 idas em fila viram
  2); `npm run build:min` (esbuild) minifica a galeria e o painel; o JS do painel
  é um arquivo imutável (`/painel.<hash>.js`); a folha de download, o ZIP e os
  lotes saem para `/galeria-extra.<hash>.js`, buscado depois da grade (o
  script principal caiu de 21,8 para 15,7 KB em brotli). `tests/script-min.test.js`
  reprova se o minificado ficar para trás do fonte.
- Medição e verificação: `scripts/mede-velocidade.mjs` (painel),
  `scripts/mede-visualizador.mjs` (visualizador) e os `verifica:*` com slug
  escolhido (`--slug=` ou `VERIFICA_SLUG`).
- CodeQL: testes e verificadores sem regex polinomial; lista de e-mails do
  controle sem regex nas bordas. Privacidade, ROPA e retenção atualizados
  (código por e-mail, selfie de 3 quadros, R2 por 30 dias).

## [6.7.0] — 14/12/2026

- **Foto em tela cheia mais viva.** Três ajustes de acabamento no visor (o das
  fotos achadas pelo rosto e pela busca): a foto nova entra com um fade e um
  fio de desfoque em vez de piscar; ao deslizar (ou usar a seta do teclado)
  além da primeira ou da última foto, a imagem dá um empurrãozinho elástico e
  volta, para não parecer travada; e o "Baixar" dá um pulso no toque, na hora,
  antes de o download começar. Tudo é CSS por classe (a CSP não admite
  `style=`) e some com "reduzir movimento" ligado. Só o visor de
  `src/ui/indice-comum.js`; o PhotoSwipe da galeria própria não mudou.

- **Painel: quanto falta da leitura dos rostos.** Ao abrir o projeto, com a
  busca pelo rosto ligada, a seção mostra quantas fotos do álbum já foram lidas
  (e a porcentagem), quantas faltam e quando foi contado. O indexador conta no
  fim de cada execução, junto com o estado que já guarda. Com o álbum lido pela
  metade a conta não muda; a descrição das fotos (texto, coisas, moderação) não
  entra na conta, que é só o rosto.

## [6.6.1] — 13/12/2026

- **Quem é liberado na hora já vê as próprias fotos.** Pedido do dono ("se
  tiver a cara da pessoa, já mostre as fotos do buscar por rosto"). Na
  aprovação automática, o site roda também a busca de "Achar minhas fotos
  pelo rosto" e devolve a lista com o acesso. O aparelho a guarda onde a
  galeria guarda "minhas fotos", e a festa abre já nelas, sem outra selfie
  ("Ver minhas fotos"). Se a busca falhar, o acesso vale igual e a festa abre
  normal. Privacidade atualizada.

## [6.6.0] — 13/12/2026

- **Evento só para a turma: quem aparece nas fotos da festa entra na hora.**
  Pedido do dono ("aprove automático todo mundo que tem fotos no evento").
  - **Ao enviar o pedido,** o quadro de frente é procurado nas fotos da festa
    (a mesma busca de "Procurar nas fotos da festa"). Quem aparece em ao menos
    uma foto é aprovado na hora e vê "Encontramos fotos suas! Você aparece em N
    fotos da festa. Seu acesso está liberado!", e o acesso já vem na resposta.
  - **Quem não aparece** (ou saiu da busca, ou a busca não pôde rodar) fica para
    quem aprova, como antes, e **o dono recebe um e-mail** (no máximo um a cada
    15 min, sem o nome de ninguém).
  - **As três fotos de quem entrou sozinho ficam guardadas** para quem aprova
    conferir, numa lista nova da página dos pedidos, "Liberados sozinhos", com
    "Está certo" (apaga as fotos) e "Cancelar acesso". O que ninguém conferir
    sai em 7 dias.
  - **O texto da autorização mudou** para dizer isso; a página aberta antes da
    troca segue sem a busca ao enviar (o aceite dela foi o antigo).
  - O dono aceitou o risco de alguém mostrar à câmera a foto de um formando.
  - Migração `0008_acesso_auto.sql` (coluna `auto` em `acesso_pedido`); teto
    diário de buscas sobe de 300 para 1000. Privacidade, RIPD e ROPA
    atualizados. Testes em `tests/acesso-rosto.test.js`.

## [6.5.2] — 13/12/2026

- **As esperas aparecem e parecem menores.** Pedido do dono: no pedido de
  acesso, quem tocava em "Enviar pedido" antes da verificação de segurança
  terminar recebia só "Espere a verificação de segurança terminar", sem nada na
  tela mostrando a espera. Agora:
  - **pedido de acesso:** a verificação começa a carregar já na etapa do nome
    (não só na última), o lugar dela diz o que está acontecendo, com o
    indicador girando, e vira "✓ Verificação concluída"; o toque antes da hora
    vira "Verificando…" no botão e o pedido **sai sozinho** quando ela passa;
    "Abrir a câmera" e o envio ("Enviando as fotos…") também giram;
  - **página de quem aprova:** blocos no lugar dos pedidos até a lista chegar,
    o botão tocado gira, e o cartão aprovado ou recusado sai de vista na hora
    (volta se der erro);
  - **painel:** as janelas "Pastas e links…" e "QR code" mostram o indicador
    enquanto leem.

  Testes em `tests/espera.test.js`; o roteiro da festa no navegador confere o
  envio automático com a verificação lenta.

## [6.5.1] — 13/12/2026

- **Painel: o bloco "Álbum Entre Nós" deixou de dizer que as buscas são só do
  álbum por capítulos.** Desde a 6.5.0 a busca pelo rosto e a busca nas fotos
  valem também na galeria de página única (a da festa); o texto antigo fazia
  parecer que desligar os capítulos desligava a busca.

## [6.5.0] — 13/12/2026

- **Busca pelo rosto e busca nas fotos na galeria de página única.** Até aqui
  só o índice da galeria por capítulos tinha as duas, e um projeto de um evento
  só ficava sem elas. Pedido do dono: a festa de formatura é um evento só e vai
  numa galeria só. Agora a galeria de página única mostra **Achar minhas fotos
  pelo rosto** e **Procurar nas fotos** no topo, com os resultados logo abaixo
  do cabeçalho, e a festa pode desligar "Galeria por capítulos" sem perder a
  busca. A mesma regra do índice decide (busca ligada no projeto, chaves da
  AWS, álbum lançado ou acesso de quem vê); na página de um capítulo, as buscas
  continuam no índice. O rótulo no painel deixou de dizer "(galeria por
  capítulos)". Testes em `tests/galeria-unica-busca.test.js`.
- **A confirmação do rosto do pedido de acesso não pede mais "abrir a boca".**
  Pedido do dono. Ficam os três quadros: de frente, virar o rosto e sorrir,
  na ordem que o servidor sorteia. A página aberta antes da troca ainda envia
  (o token do formulário vale 2 h), e quem aprova continua vendo "Abrir a
  boca" nos pedidos antigos. Privacidade, RIPD, ROPA e `docs/ALBUM.md`
  atualizados (`npm run build:legal`).
- **"Abriram a galeria" não conta mais o que não é gente.** Os números do
  painel estavam inflados: perto de 10 mil "aberturas" por dia no Entre Nós
  desde o lançamento, contra ~2,6 mil visitas no mês. Duas causas:
  - **o indexador da busca pelo rosto contava como visitante.** Ele relê o
    índice e todos os capítulos do álbum a cada 5 minutos, e o nome dele não
    estava na lista de robôs. Agora ele não conta (pelo token ou pelo nome),
    nem o das versões leves dos vídeos, nem o vigia do status;
  - **no entrenos2026.com, cada página contava de novo.** O cookie de "uma
    abertura por navegador por hora" ficava preso a `/galeria/<slug>`, caminho
    que não existe no domínio do álbum (lá a galeria mora em `/` e `/<evento>`),
    então o navegador nunca o devolvia. Agora o cookie vale no caminho de cada
    endereço.

  Os dias até 13/12 não têm como ser corrigidos: os dois gráficos de aberturas
  avisam que estão inflados. O gráfico de acessos também diz que o último dia é
  hoje, ainda em andamento (a queda no fim da linha era só isso), e a dica do
  dia mostra "hoje, até agora". Testes em `tests/galeria-capitulos.test.js`
  ("contadores por capítulo").

### Por dentro

- **O indexador da busca pelo rosto relê o álbum a cada 10 minutos, e não 5.**
  A lista de fotos da galeria só se renova a cada 10 minutos
  (`GALERIA_LISTA_TTL_S`), então metade das voltas relia a mesma cópia: ~13 mil
  páginas por dia no Entre Nós, à toa (custava pouco, uns 4% das requisições
  incluídas no plano, mas era desperdício). A AWS nunca entrava nisso: ela só
  é chamada para foto nova. `tests/rosto-indexador.test.js` prende que a volta
  não fica mais curta que o período da lista.

## [6.4.0] — 13/12/2026

- **Aba "Atalhos" no painel: todas as funções do site e do álbum num lugar
  só.** Pedido do dono. Um bloco por álbum com domínio próprio (o Entre Nós),
  com os links de cada função para a turma (mandar fotos, achar pelo rosto,
  sair da busca, procurar nas fotos, avisar foto nova, Pix, a turma em números,
  ajuda) e para quem cuida (entrar como editora, a galeria do álbum no fotos),
  mais os botões **Pastas e links…** e **QR code…**; um bloco por evento só
  para aprovados (a festa: a página dela e as duas páginas de aprovar); as
  páginas do site; e a operação (status, healthz, as prévias permanentes). A
  barra de baixo do celular passa a ter cinco seções. Guia:
  [docs/PAINEL.md](./docs/PAINEL.md), §2.
- **Pastas e links do projeto, no painel.** O menu "⋯" de cada projeto ganhou
  **"Pastas e links…"**: uma janela com o link da pasta do Drive, de cada
  capítulo (subpasta de primeiro nível) e, dentro dele, das pastas de quem sobe
  (chala, mag), lidas no Drive na hora em que a janela abre (uma pasta criada
  agora já aparece), mais as pastas "para redes" e de vídeos e o endereço da
  galeria. Pedido do dono: os links de onde subir as fotos da festa à mão, sem
  procurar no Drive. No evento só para aprovados, a janela traz também a página
  da festa, as duas páginas de aprovar (a do dono, no fotos, e a da editora, no
  domínio do álbum) e o aviso de que os links do Drive não vão para a turma
  (quem tem o link vê as fotos sem aprovação). O menu desse evento ganhou ainda
  o atalho **"Pedidos de acesso"**. Só o dono (`GET /api/pastas?slug=`, 401 sem
  sessão); uma chamada à Drive API para a raiz e uma por subpasta aberta, até
  40 (100 no plano pago), só quando o dono abre a janela. Guia:
  [docs/PAINEL.md](./docs/PAINEL.md), §4.3.

## [6.3.0] — 12/12/2026

**O dono precisa:** fazer o `wrangler d1 export` antes do merge (a migração
`0007_acesso.sql` cria as tabelas novas, e o deploy a aplica); depois, criar o
projeto da festa no painel (passo a passo em `docs/ALBUM.md`, "Evento só para a
turma"), pôr o slug dele em `ROSTO_SLUGS` para a busca pelo rosto, colar a
lista dos formandos na página dos pedidos e, com as fotos no lugar, abrir cada
capítulo da festa uma vez (é o que grava as capas). A lista **nunca** vai para
o repositório.

- **Evento só para a turma (a festa de formatura).** Um tipo de acesso novo
  no painel, **"Só aprovados"**: o projeto vira um evento do álbum, com o
  endereço do álbum (`entrenos2026.com/<evento>`) e um cartão com cadeado na
  linha do tempo ("Só para a turma", sem foto). Quem abre sem acesso vê a tela
  do pedido, **uma coisa de cada vez**, com animações: o nome; "Você é da
  turma?"; a **confirmação do rosto pela câmera**, como a do app do banco
  (a câmera abre na página, sem foto da galeria, e pede três quadros: de
  frente e dois desafios sorteados pelo servidor, como virar o rosto, sorrir
  ou abrir a boca); e conferir e enviar, com a foto de frente numa polaroide.
  O dono ou a editora (a Mag) aprovam vendo os três quadros, cada um com o que
  foi pedido, em `entrenos2026.com/acesso`, uma página feita para o celular.
  Se quiserem, tocam em **"Procurar nas fotos da festa"** e o cartão diz em
  quantas fotos da festa o rosto aparece, ou "nenhuma foto": só então a foto
  de frente vai à Amazon (uma busca, sem guardar, com teto diário). Os quadros
  são apagados na hora da decisão (ou em 7 dias sem decisão). A lista dos formandos, colada ali, só marca cada pedido como "na
  lista" ou "fora da lista" (sem acento, sem o nome do meio). O acesso fica
  preso ao aparelho que pediu, com limite de aparelhos por nome (2), e quem
  aprova pode liberar um aparelho, cancelar uma pessoa ou **fechar para todos**.
  O evento nunca é público: fora da home, dos buscadores, do sitemap e do
  portfólio, sem link do Drive, sem envio pela turma, sem aviso de foto nova;
  a pasta do Drive dele fica fora da pasta do álbum (o painel recusa salvar se
  não ficar). Busca pelo rosto e busca nas fotos só lá dentro, com índice
  próprio; quem saiu da busca do álbum também fica fora da do evento, e sair
  num sai dos dois. No máximo um e-mail por dia ao dono com os pedidos que
  esperam, sem nome de ninguém. Termos (seção 3) e Privacidade (seção 3.4)
  dizem o que isso protege e o que não protege (print e foto repassada).
  Pedido do dono e da Mag, 10/12.

### Por dentro

- **CI: o job `checks` tem teto de 15 minutos.** A suíte leva ~2 min; sem teto,
  um pool do vitest-pool-workers que não encerra prendia o job por 6 h (#416).
- `src/acesso.js` (pedidos, aprovação, cookies, cancelados, poda) e
  `src/ui/acesso.js` (a tela do cadeado e a página de quem aprova); tabelas
  em `migrations/0007_acesso.sql`; `src/acesso-prova.js` (o desafio sorteado
  e a busca nas fotos da festa, sob demanda, em `POST /api/acesso/conferir`).
- A câmera fica liberada só na tela do pedido (`Permissions-Policy:
  camera=(self)`); o resto do site continua com `camera=()`.
- O aceite do pedido vai para o registro de consentimento
  (`drive_target = 'acesso'`) sem IP nem dado da conexão: a prova de que a
  pessoa autorizou, inclusive a busca do rosto nas fotos da festa.
- O teste do fuso do lançamento (`tests/fuso-lancamento.test.js`) congela o
  relógio: vencia sozinho depois da data do lançamento.

## [6.2.0] — 09/12/2026

- **Links diretos para cada função do álbum.** Um link para mandar à turma
  que já abre a função certa: `entrenos2026.com/#enviar` abre "Mandar suas
  fotos"; `#enviar/festa-junina` abre direto no evento, e
  `#enviar/estudos-do-meio/xingu`, direto na pasta de dentro (ano, banda,
  viagem). E também `#rosto` (busca pelo rosto), `#sair-da-busca` ("Não quero
  aparecer na busca"), `#busca=<palavra>` (já procura), `#buscar` (o campo),
  `#avisar` (o botão do aviso de foto nova) e `#apoiar` (o Pix). Fechou a
  janela, o `#` sai do endereço. Lista em `docs/ALBUM.md`. Pedido do dono,
  09/12.
- **A abertura em tela cheia chega mais rápido no celular.** As fotos da
  troca (da 2ª em diante) ficam com prioridade baixa e não disputam mais a
  banda com a primeira, que é a que aparece. Antes, o navegador baixava as
  seis com a mesma pressa: perto de 2 MB antes de a primeira terminar.

## [6.1.15] — 09/12/2026

- **"Mandar suas fotos" com todos os eventos, em ordem alfabética.** A janela
  do botão "Mandar suas fotos" do álbum procurava as pastas de envio só nos
  30 primeiros eventos; o Entre Nós tem 34, e os últimos sumiam da lista
  mesmo com a pasta `!turma 2026` no Drive (Pique Bandeira, Teatro Cora em
  queda, Shows no recreio). Agora lê todos — quem limita é o teto de
  chamadas ao Drive, que já existia. E a lista sai em ordem alfabética (sem
  olhar maiúscula e acento, "Dia 2" antes de "Dia 10"), tanto os eventos
  quanto as pastas de dentro de um evento (ano, banda, viagem), com "Fotos
  gerais do evento" primeiro. Antes seguia a ordem da linha do tempo da
  página. Pedido do dono, 09/12.

## [6.1.14] — 08/12/2026

- **Fotos do álbum não saem mais com erro depois de um cancelamento.** Na
  noite do lançamento do Entre Nós (08/12, 22h27), o `/api/healthz` acusou
  "Foto indisponível agora" (503) em fotos do álbum. A conferência de cada
  foto lê, uma vez por minuto em cada servidor, a lista de fotos do álbum, e
  os pedidos que chegam juntos esperam a mesma leitura. Quando o pedido que
  começou essa leitura acabava antes dela (uma miniatura cancelada no meio da
  rolagem, por exemplo), o Workers recusava a leitura a todos os outros, e ela
  ficava guardada: daquele servidor, toda foto do álbum saía com erro até ele
  ser reciclado. Agora quem esperava relê no próprio pedido (o mesmo cuidado
  que a leitura do Drive tem desde o FNUSC, em 19/11), e qualquer falha da
  lista em memória cai na consulta exata de antes, sem erro na foto. O defeito
  entrou na leitura em memória de 01/12.

## [6.1.13] — 05/12/2026

- **A hora do lançamento diz o fuso.** "Chega em 9 de dezembro, às 16h" é a
  hora de Brasília, mas quem abria de outro fuso lia "16h" como a hora local.
  Agora, se o fuso do aparelho der outra hora, o texto ganha "(horário de
  Brasília · 19h no seu fuso)", com a data também quando o dia muda. Vale para
  o cartão da home e para a página "Em breve" do entrenos2026.com. No fuso de
  Brasília nada muda. O relógio já contava até o instante certo em qualquer
  fuso. Pedido do dono, 05/12.

## [6.1.12] — 05/12/2026

- **Home no celular: o aviso de cookies não tapa mais o relógio.** Abaixo de
  560 px o aviso encosta na borda de baixo da tela, de ponta a ponta, com
  texto menor (61 px de altura no iPhone 13, eram 84 px a 5rem do fundo). O
  relógio do cartão do álbum em destaque fica inteiro na primeira tela. No
  tablet e no computador nada muda. Visto pelo Cowork na rodada N.

## [6.1.11] — 03/12/2026

- **/suporte: alvos de toque maiores no celular (#383).** A caixa "Li e
  concordo" passa de 16 para 24 px (o rótulo inteiro continua marcando), e os
  links "política de privacidade" e "termos de uso" dentro da frase ganham
  área de toque de 25 px sem mudar a altura da linha. O botão "recarregue a
  página" do aviso de bloqueador também.
- O 401 do Turnstile no console é o pedido de Private Access Token, que a
  Cloudflare documenta como esperado; e o erro de CSP com `data:` não
  aparece na página (0 violações medidas): o CSP fica como está.

## [6.1.10] — 03/12/2026

- **O álbum da turma revelado antes do lançamento, com o relógio.** Com
  "Destaque máximo no site" e "Mostrar contagem" ligados, o entrenos2026 passa
  a aparecer já agora: a faixa no topo de todas as páginas (home, páginas dos
  projetos e galerias dos outros álbuns) diz "Entre Nós · faltam N dias,
  HHh MMmin SSs" e o botão "Abrir o site" leva ao entrenos2026.com. Na home, o
  cartão grande mostra o relógio (dias, horas, minutos, segundos). O relógio
  anda sozinho, sem recarregar; na hora do lançamento a faixa vira "o álbum
  está no ar" e o botão "Ver o álbum". O script que os outros sites usam
  (/destaque.js) faz o mesmo. O popup da primeira visita espera o lançamento.
  Nada muda no álbum em si: a galeria continua fechada até 09/12 às 16h.

## [6.1.9] — 03/12/2026

- **O autoteste do site para de acusar o IndexNow por excesso de pedidos.**
  Quando o IndexNow (o aviso de páginas novas a Bing e cia.) responde HTTP 429,
  "muitos pedidos", o domínio agora espera algumas horas (o Retry-After, entre
  1 h e 12 h; sem ele, 3 h) em vez de ser reavisado a cada 15 min, o que
  mantinha o limite estourado. O 429 deixa de contar como problema no
  `/api/healthz`; recusa de verdade (403, 422, rede fora) continua contando.

Por dentro:
- `avisaIndexNow` (src/indexnow.js) devolve também `adiadas`; a espera mora
  no KV em `indexnow:espera:<domínio>`, com validade, e só é gravada no 429.

## [6.1.8] — 03/12/2026

- **Ícone de dúvida no topo da galeria.** O botão que leva ao suporte, ao
  lado de "Compartilhar", mostrava um inseto (bug); agora é um ponto de
  interrogação num círculo, com o título "Dúvida ou problema? Fale com a
  gente". O destino (/suporte) não muda. No álbum do Santa o botão continua
  no rodapé, como antes.
- **Chip de seção sem o "!".** No capítulo "PiauiFut 2026", a subpasta
  "!Dia 1" aparecia como "!Dia 1". O "!" (que põe a pasta no topo do Drive)
  já saía quando o caminho tinha o ano; agora sai sempre.
- **Janela do rosto, modo "Sair da busca":** some a frase "Você pode sair da
  busca quando quiser, pelo link abaixo", porque ali o link de baixo é
  "Quero achar minhas fotos".

## [6.1.7] — 02/12/2026

- **Vídeo com capa de verdade.** A miniatura que o Drive dá a um vídeo é o
  primeiro quadro, e muito vídeo começa preto (no OsMun, os aftermovies e mais
  7): na grade eles viravam um bloco cinza com o play. Agora o workflow das
  versões leves escolhe um quadro bom de cada vídeo (mede 7 pontos, de 10% a
  70% da duração, e fica com o de mais contraste que não seja escuro nem
  estourado) e grava essa capa no R2. A grade e o visor usam essa capa; o
  vídeo que ainda não tem uma continua como antes.

Por dentro:
- `/f/<id>/<w>c` (src/foto-rota.js): o sufixo `c` pede a capa do vídeo, em
  `v/<id>/capa/<w>.<webp|jpg>` (`CAPA_LARGURAS`, de 160 a 1600); sem ela, o
  caminho de sempre. A página (galeria.js) põe o `c` só nos vídeos. A capa
  fica em `v/`, fora da varredura do R2, e sai com o vídeo.
- `/api/video-leve?q=capa` (src/video-leve.js): GET diz se a capa existe (a
  maior largura, gravada por último); PUT grava uma largura (até 2 MB, tipo
  conferido pelos bytes). Mesmo token do indexador.
- `scripts/video-leve.mjs`: a capa sai do original quando o vídeo ainda vai ser
  convertido, ou da versão leve de 1080p quando só falta a capa. O ensaio do
  workflow testa a medida, o quadro e os dois formatos antes de baixar
  qualquer vídeo.
- CHANGELOG 6.1.6: o texto do ícone de baixar do alto dizia "continua com as
  opções"; corrigido para o que o site faz.

## [6.1.6] — 02/12/2026

- **Vídeo não passa mais na frente das fotos.** No OsMun, os 17 vídeos
  editados ("01 OsMun 2026 - Aftermovie 4K...") abriam a galeria antes das
  262 fotos, só porque o nome começa com número e "0" vem antes de "L". O
  vídeo não tem hora de gravação no Drive e herdava a hora da primeira foto.
  Agora o vídeo cujo nome vem antes de todas as fotos do mesmo autor vai para
  depois da última foto dele. O vídeo do meio (IMG_1234.MOV depois do
  IMG_1233.JPG) continua onde estava.
- **O cartão da página inicial volta a abrir a página do projeto** (pedido
  do dono; desfaz a "galeria direta" de 01/12). A galeria perde o "Sobre o
  projeto": descrição e créditos ficam na página do projeto, e o topo da
  galeria volta para ela ("‹ Página do projeto").
- **"Sem print" e "Marque @lucafchala" em destaque na janela "Ver e baixar
  as fotos".** Ninguém lia a janela até o fim: os dois recados agora abrem a
  janela, em dourado, com uma entrada curta e um brilho que se espalha duas
  vezes (sem animação para quem pede menos movimento). O passo a passo segue
  embaixo, sem o guia final "Para redes sociais / Salvar no Fotos".
- **Entre Nós mais limpo.** A abertura perde "Ver os eventos" (é só rolar) e
  o "Não quero aparecer na busca", que agora mora só dentro da janela "Achar
  minhas fotos pelo rosto", no fim, em texto cinza. A janela abre com "A
  selfie não fica guardada" em destaque. Textos de ajuda acompanham.
- **No visor, o "Baixar" não cobre mais o título da foto** no celular: o
  texto sobe acima da linha do botão, e o "Pedir remoção" desce para essa
  linha, do lado esquerdo.
- **"Baixar" em um toque, no tamanho máximo.** O botão grande do visor baixa
  o original direto, sem a janela de opções. No iPhone abre a janela do
  sistema com a foto ("Salvar imagem"); se a foto demorar a chegar, o botão
  vira "Salvar no Fotos" e pede mais um toque. O ícone de baixar do alto
  abre as opções quando há o que escolher (versão para redes, Live Photo; no
  iPhone, sempre); sem escolha, no computador, baixa direto.
- **A foto baixada entra no celular no dia do download.** O Fotos do iPhone e
  o Google Fotos ordenam pela data de captura: uma foto de 2023 baixada hoje
  ia parar lá atrás no rolo (e o print, com a data de hoje, ganhava). Agora
  os campos de data da foto JPEG viram a data do download (hora de
  Brasília), e a data original fica guardada num comentário do arquivo
  ("Data original da foto: ..."), que Lightroom e os programas de metadados
  mostram. Câmera, lente, exposição, GPS, autor e copyright ficam. HEIC, RAW
  e vídeo saem como estão.
- **Dica na primeira foto aberta:** um balão aponta o "Baixar" ("salvar no
  Fotos, em qualidade máxima"), uma vez só por aparelho.
- **Fechar o visor deixa a galeria na foto que se via.** Depois de passar
  fotos (ou baixar uma) e fechar, a galeria voltava para onde o visor tinha
  sido aberto, ou para um ponto qualquer: o voltar que fecha o visor fazia o
  navegador restaurar a rolagem antiga. Agora ela para na última foto vista,
  com o foco nela.
- **Filtro "Fotos / Vídeos" na galeria.** Junto dos filtros de ano e de
  fotógrafo, com a contagem de cada um. Só aparece quando a página tem os dois
  tipos; tocar de novo volta a mostrar tudo. Live Photo conta como foto.

### Por dentro

- `ordenaSecao` (src/drive.js): o vídeo da frente ganha a última hora do
  autor e vai para o fim dele no desempate. A data de criação no Drive não
  ajudaria: no OsMun os vídeos subiram antes das fotos. Testes novos em
  `tests/galeria.test.js` (com os nomes reais do OsMun).
- Filtro por tipo: `chipsProntosHTML` (servidor) e `chipsTipo`/`filtroTipo`
  (script), com a mesma marcação. Testes em `tests/galeria-chips.test.js`.
- `src/data-download.js`: troca as datas do EXIF (DateTime, DateTimeOriginal,
  DateTimeDigitized, OffsetTime*) e do XMP no lugar, com o mesmo tamanho,
  lendo só o cabeçalho do fluxo (até 1 MB), e põe um segmento COM com a data
  original depois dos APP (o Content-Length cresce o mesmo); o resto passa
  sem tocar. Numa foto real (Sony + Lightroom, 1,4 MB): 46 bytes de data
  trocados e 146 bytes de comentário. Testes em
  `tests/data-download.test.js` e na rota (`tests/galeria.test.js`).
- Visor: `baixaUmToque` (um toque) e `mostraDicaBaixar` (dica única,
  `localStorage`); roteiros novos em `verifica:galeria` ("Baixar em um
  toque": computador, iPhone claro e escuro, toque vencido, iPhone recusa).
- Visor: `history.scrollRestoration` fica `manual` enquanto há camada no
  histórico (`empilha`) e volta a `auto` na galeria; `returnFocus: false` no
  PhotoSwipe (o foco vai no `destroy`, para a foto atual, sem rolar). Roteiro
  novo em `verifica:galeria` ("Visor no iPhone: Baixar e volta à grade",
  claro e escuro), que falhava antes nos dois pontos.

## [6.1.5] — 02/12/2026

- **A ordem das seções acerta quem não tem a hora da foto.** Uma subpasta cujas
  fotos perderam a hora da câmera (JPG exportado sem EXIF, como a Banda do
  Clovis nos "Shows no recreio") ia para o fim do capítulo. Agora ela entra
  pela data do arquivo no Drive, que é a da exportação, logo depois do evento.

- **O aceite da busca pelo rosto ficou específico e guarda prova.** A caixa
  dizia "Concordo com o uso do meu rosto para isso". Agora diz para que é a
  selfie (procurar as suas fotos neste álbum, agora; ou, para sair da busca,
  guardar o código do rosto só para isso), que é dado biométrico e que quem
  tem menos de 18 anos usa com a concordância do responsável. Cada busca e
  cada saída grava no registro de consentimento o texto aceito, a data e o
  acesso, nunca a selfie (LGPD, art. 8º, §2º e §4º, e art. 11, I). A Política
  de Privacidade (3.1) explica a prova, a retirada do consentimento e os
  menores.

### Por dentro

- `drive.js`: a listagem pede `modifiedTime`; `horaDoArquivo` a converte para a
  hora de Brasília, e `ordenaSecoesPorData` só a usa numa seção sem nenhuma
  hora de captura. Fotos com hora e vídeos não mudam. Teste novo em
  `tests/galeria.test.js`.
- `registraAceiteDeEnvio` vira `registraAceite` (envio, `rosto`, `rostosair`
  em `drive_target`); os textos das caixas moram em `ROSTO_ACEITE_BUSCA` e
  `ROSTO_ACEITE_SAIR` (src/config.js), os mesmos na página e no registro.
- Workflow `rosto` em laço: o GitHub rodava o indexador umas 3 vezes por dia
  (#349), não a cada 10 min. Agora cada execução roda o script a cada 5 min
  por até 290 min e chama a próxima (só da `main` e só se deu certo; a que
  falha espera o agendamento). As fotos que a turma põe no Drive entram na
  busca pelo rosto em minutos. Teste novo em `tests/rosto-indexador.test.js`;
  explicação em `docs/ROSTO.md`.
- R2: o teto de gravação (`R2_LIMITE_GB`, wrangler.toml) sobe de 100 para
  200 GB por decisão do dono (02/12/2026), para caber o visor em 1600/2048 px,
  os vídeos leves e as fotos novas da turma. Custo máximo: US$ 2,85/mês.

## [6.1.4] — 02/12/2026

Correção: **passar as fotos no visualizador é instantâneo.** Cada foto aberta
em tela cheia pedia uma largura que ainda não estava no R2 (no computador com
tela retina, 3200 px) e ia ao Google na primeira vez: 0,7 a 2 s com a foto
borrada até chegar. Agora, sem ampliar, o visualizador fica nas larguras já
guardadas no R2 (até 2048 px; a cheia continua vindo ao ampliar) e carrega as
6 fotos seguintes (e 2 anteriores), não 2.

Por dentro:
- `AQUECE_LARGURAS` ganha 1600 e 2048 (as do visualizador no computador): o
  indexador reaquece o álbum (~0,6 MB a mais por foto no R2).
- Workflow `video-leve`: o ensaio do ffmpeg chamava o `ffprobe` com dois
  arquivos de uma vez, e ele só aceita um (a primeira execução parou ali).
- `verifica:galeria`: cenário "Visualizador rápido (retina)".
- `cross-spawn` 7.0.6 → 7.1.2 (só desenvolvimento; GHSA-ghv9-86vm-4v8m), e o
  adiamento dele sai de `scripts/audita-dependencias.mjs` antes de vencer
  (08/12).

## [6.1.3] — 01/12/2026

Correção: **o vídeo toca sem ficar carregando.** Os vídeos da câmera têm 50 a
70 Mbps (4K): nem uma internet boa segurava, e cada pedaço passava antes por
toda a conferência do álbum (~0,5 s cada). Agora um workflow do GitHub Actions
(`video-leve.yml`, à mão; repositório público, sem custo) gera de cada vídeo
uma versão de 1080p e uma de 720p (H.264, começa a tocar sem baixar o fim, sem
o GPS do original) e guarda no R2 (`v/<id>/<q>.mp4`). O player pede 720p em
tela estreita ou rede lenta e 1080p no resto; sem a versão leve, sai o
original, como antes. O "Baixar" continua entregando o original.

Por dentro:
- `/api/video-leve` (src/video-leve.js) recebe as versões em partes, só com o
  `ROSTO_INDEXADOR_TOKEN` (nenhum segredo novo); recusa se o R2 ficaria a menos
  de 2 GB do teto. A varredura do R2 não toca `v/`; ocultar ou remover o vídeo
  apaga `v/<id>/` junto com o original.
- A rota de vídeo guarda por 60 s, por isolate, que o vídeo está na pasta (a
  sessão, o álbum aberto e as ocultas seguem conferidos a cada pedido), e o
  limite por IP só vale antes de ir ao Google.
- O download do workflow não copia o original para o R2.
- O script do workflow mede o vídeo pelo arquivo já aberto (alerta do CodeQL).
- Os dados para buscadores (JSON-LD) da galeria não têm mais endereço do
  Drive: o vídeo aponta para a própria página (`?foto=<id>`).

## [6.1.2] — 01/12/2026

Correção: **as seções de um capítulo seguem a ordem dos dias.** Num capítulo
com subpastas (como "Shows no recreio"), as seções vinham pela ordem do nome
da pasta, e "Dia 10" passava na frente de "Dia 2". Agora vêm pela foto mais
antiga de cada uma (a hora da captura, do EXIF); subpasta sem nenhuma hora vai
para o fim, e empate fica na ordem do nome. A ordem que o dono escreve no
painel continua valendo por cima.

Correção: **vídeo que começa preto não vira um quadrado preto na grade.** A
miniatura de vídeo que o Drive entrega é o primeiro quadro, e muito vídeo
começa no escuro (no FNUSC, 6 deles). O navegador agora mede o brilho da
miniatura (reduzida a 8×8, sem pedido nenhum a mais) e, se for quase toda
preta, mostra um bloco com o play no meio, com a duração no canto. Foto
escura de verdade não muda: só vale para vídeo.

Por dentro:
- A prévia (de PR e a permanente) passa a rodar como produção, com
  `WORKERS_PLANO = "pago"`: o plano é da conta, e a prévia no modo grátis lia
  menos páginas do Drive ("Lista parcial") e não usava o objeto `resumos` da
  6.1.1, então o ensaio de carga media outra coisa.
- O gate de dependências ganhou adiamento com prazo (`ADIADOS`, em
  `scripts/audita-dependencias.mjs`): o aviso crítico do cross-spawn
  (GHSA-ghv9-86vm-4v8m, só Windows, só ferramenta de desenvolvimento) vira
  aviso até 08/12/2026, porque as versões corrigidas tinham menos de 3 dias.
  Depois disso reprova sozinho. Nunca vale para o que vai ao ar.
- A rota do vídeo diz de onde ele saiu (`X-Fonte: r2` ou `drive`) e quanto
  custou cada etapa (`Server-Timing`), para medir em produção o vídeo que
  trava: em 01/12, cada trecho pedido levava de 0,8 a 7 s para começar.
- Saiu o código morto da troca Drive/galeria na janela do projeto (as ações
  `modoDrive`/`modoGaleria` e o estilo `.modo-troca`), sem botão desde a 6.1.0.

## [6.1.1] — 01/12/2026

Correção: **o índice do álbum mostra o ano de todo evento já aberto.** No
ensaio de 30/11, depois de abrir os 25 capítulos, só 6 ganharam ano no índice;
os outros ficaram em "Sem data" com a data certa no topo do capítulo. O resumo
de todos os capítulos era um mapa só, lido (às vezes velho), mudado e regravado
por quem abria um capítulo: dois abertos juntos, e a última gravação apagava a
outra. Agora cada capítulo tem a sua chave no Durable Object (`resumos`), e o
mapa antigo do KV só preenche o capítulo que ainda não passou por lá. Só no
Workers Paid (produção): no modo grátis da prévia, as duas chamadas a mais
estourariam as 49 subrequisições da página fria.

Correção (desempenho): **miniaturas rápidas com o álbum inteiro lido.** A
conferência "a foto ainda está no álbum?" (5.2.6) fazia uma consulta ao D1 por
miniatura, varrendo a lista de todos os capítulos; com os 25 lidos, o D1 fazia
fila, e a mediana das miniaturas no ensaio de carga foi de ~195 ms para
~706 ms (p95 1,26 s). Agora cada isolate lê os ids do álbum uma vez por minuto;
só a foto que não está neles (a nova, a apagada) vai à consulta exata, como
antes.

`tests/resumo-objeto.test.js`, `tests/foto-no-album.test.js` (rajada de 40
miniaturas = uma ida ao D1), `tests/workers/counters.workers.test.js`.

## [6.1.0] — 01/12/2026

Menor: **a galeria vem primeiro, sem passar pelo Drive.**

- **O cartão abre a galeria.** Na página inicial, o cartão de um projeto
  público com pasta de fotos leva direto a `/galeria/<projeto>`. Família,
  privado e "Em breve" continuam abrindo a página do projeto.
- **"Sobre o projeto" dentro da galeria.** A descrição, a colaboração e o link
  para a página do projeto ficam num bloco que abre e fecha, abaixo dos
  créditos. O link de volta diz "Todos os projetos".
- **Toque duplo favorita.** No visualizador, o toque duplo (ou o clique duplo
  no computador) marca a foto como favorita e um coração salta no ponto, como
  nas redes. Não desmarca: quem desmarca é o coração da barra. O zoom fica no
  clique simples, na lupa e na pinça.
- **Sem caminho para o Drive.** Saíram o "Prefere o Google Drive? Abrir no
  Drive" da página do projeto, a troca "Ver as fotos aqui no site", a nota da
  página de envio e o link do Drive sem JavaScript. O dono continua com
  "Abrir no Drive" na faixa dele.
- O link "Compartilhar a galeria" manda o endereço sem `?foto=` nem filtros.

`tests/galeria-direta.test.js`; `npm run verifica:galeria` (clique duplo no
computador, toque duplo e pinça no iPhone).

## [6.0.11] — 01/12/2026

Correção: **a data de cada evento do álbum respeita o ano escrito no nome da
pasta** ("Dia da Tribo 2025", "Carnaval terceiro 2025"). Antes a data vinha só
do relógio das fotos: câmera com o ano errado, foto de WhatsApp sem data ou
pasta enviada depois punham o evento no ano errado da linha do tempo (ou em
"Sem data"). Quando as fotos dizem outro ano, ou nenhum, vale o do nome, com o
mês das fotos. A data escolhida pelo dono no painel continua passando por cima
de tudo, e o "Automático" do seletor já mostra o ano do nome. Nome com dois
anos ("2024-2025") não decide.

`tests/data-do-evento.test.js` ("o ano no nome da pasta").

## [6.0.10] — 01/12/2026

Correção: **as fotos aparecem na ordem em que foram feitas**, pela hora da
captura, em toda galeria. Antes isso só valia quando a pasta misturava
fotógrafos; com um fotógrafo só, a ordem era a do nome do arquivo.

- O vídeo (o Drive não dá a hora em que foi gravado) e a foto sem data entram
  logo depois do arquivo anterior do mesmo fotógrafo pela ordem do nome: o
  IMG_1234.MOV fica junto do IMG_1233.JPG.
- As listas guardadas no cache, na ordem antiga, deixam de valer (`/o2`), e a
  próxima visita de cada pasta refaz a lista.

`tests/galeria.test.js` ("ordenaSecao: pela hora da captura").

## [6.0.9] — 2026-12-01

Correção, achados da auditoria de caminhos de 01/12/2026:

- **Voltar logo ao abrir uma foto fecha a foto.** Durante a animação de
  abertura, o PhotoSwipe aceitava o pedido de fechar mas não fechava, e o
  visualizador ficava aberto e travado sobre a galeria (o endereço já tinha
  voltado). Agora o fechamento espera a abertura terminar.
  `npm run verifica:galeria` ganhou o caso ("voltar logo ao abrir a foto").
- **O vídeo diz a duração ao leitor de tela.** O nome acessível do vídeo na
  grade ("Vídeo <nome>") não tinha a duração que aparece escrita nele
  (WCAG 2.5.3, o axe marcava em `/festa-junina`). Agora é
  "Vídeo <nome>, 1:23".

**Por dentro** (depois da publicação, sem número novo):

- **O R2 guarda só o que está em uso** (pedido do dono, 01/12/2026):
  - miniaturas e originais somem depois de **7 dias** sem ninguém pedir (as
    miniaturas eram 30 dias; os originais ficavam para sempre). Quem é pedido
    renova a cópia;
  - o álbum Entre Nós continua copiado inteiro até o lançamento. Depois dele,
    segue a mesma regra, contando do dia do lançamento, e a pré-cópia para
    (senão ela copiaria de novo o que a varredura apagou: um gasto em laço);
  - uma faxina única tira do R2 tudo que não é do álbum. Ela falha fechada:
    se a lista do álbum não abrir inteira, nada é apagado.
  - `tests/precopia.test.js` ("R2 só com o que está em uso").

## [6.0.8] — 2026-11-30

Os PRs #359 a #376 foram ao ar juntos nesta publicação (#377), de 5.2.2 a
6.0.8. Pela regra de hoje, seria uma versão só.

Correção: as setas de capítulo (anterior/próximo, no fim da página) seguem a
mesma ordem do contador "N de 25" da faixa de eventos, a ordem por ano. Antes
elas seguiam a ordem das pastas do Drive, e o contador outra: "Festa Junina"
era o 25 de 25 e ainda tinha próximo. Achado do Cowork de 30/11/2026.
`tests/capitulo-vizinhos.test.js`.

**Por dentro** (depois da publicação, sem número novo, pela regra de
01/12/2026):

- README, RETOMADA, TODO, PLANO-PAGO, MANUAL, ALBUM e SECURITY em dia com o
  site de hoje (Workers Paid desde 07/11/2026, R2, busca pelo rosto, álbum).
  `tests/versao.test.js` reprova o README com versão antiga.
- Regra de versão nova: o número só sobe quando quem usa nota, e MAIOR é raro.

## [6.0.7] — 2026-11-30

Correção (custo da AWS): o indexador não paga a mesma coisa duas vezes.

- uma foto cujo IndexFaces respondeu fica marcada como vista mesmo quando uma
  leitura da busca nas fotos (texto, coisas ou moderação) falha. Antes, a foto
  sem rosto era mandada ao IndexFaces de novo na execução seguinte;
- a conta do dia (o teto de fotos por dia) só sobe no mesmo dia. Um estado
  gravado com `noDia: 0`, com um dia passado ou com um dia no futuro não
  devolve mais o teto inteiro ao indexador.

`tests/rosto-nao-cobra-de-novo.test.js` reprova o código anterior.

## [6.0.6] — 2026-11-30

Correção (texto): no pedido de remoção, na página do evento e na galeria, o
botão de enviar fica desligado até a verificação de segurança terminar, e nada
dizia por quê. Agora uma linha abaixo do formulário diz "O envio libera assim
que a verificação de segurança terminar. Leva alguns segundos." e some quando
o botão liga. Se a verificação falhar na página do evento, a linha diz o que
fazer. Revisão de UI/UX de 30/11/2026.

## [6.0.5] — 2026-11-30

Correção (texto do painel):

- Rótulos de campo, títulos dos grupos de Ajustes, selos de status, cabeçalho
  da tabela de métricas e selos dos pedidos saem das MAIÚSCULAS espaçadas e
  ficam em caixa normal, um pouco maiores. O selo de status tinha 9 px e passa
  a 11,5 px.
- Os campos de senha não mostram mais "••••••••", que parecia uma senha já
  preenchida.
- A ajuda da aba Pedidos virou uma lista curta, em vez de um parágrafo de 80
  palavras.
- A dica da galeria automática não fala mais em "D1" nem em "cache".

Revisão de UI/UX de 30/11/2026.

## [6.0.4] — 2026-11-30

Correção (acessibilidade), pelo que o axe acusou nas telas, a 390 e 1280 px,
nos dois temas:

- O visualizador de fotos tem nome ("Fotos em tela cheia"): o leitor de
  tela dizia só "diálogo".
- A tabela de métricas do painel, que rola de lado no celular, recebe foco:
  quem usa teclado não conseguia rolá-la.
- O login do painel ganhou `<main>`. O aviso de cookies e a capa da página
  do evento entraram em regiões (`<aside>` e `<header>`).
- /sobre: o botão do WhatsApp passa de 4,36:1 para 5,17:1 no tema claro, e
  os links no meio do texto são sublinhados (antes, só a cor os separava do
  texto, a 1,7:1).
- Página do evento, tema claro: os verdes de "ok" (faixa de fotos novas e
  confirmação do pedido de remoção) passam de 4,36:1 e 3,8:1 para mais de
  5:1.

## [6.0.3] — 2026-11-30

Correção: em "Mandar suas fotos", quando os créditos marcam uma pasta de
envio (`!`) que não está dentro de nenhum evento, a lista vem vazia. A
janela dizia "Não consegui carregar a lista de eventos agora" e oferecia um
"Tentar de novo" que nunca dava certo. Agora a lista vazia leva à pasta do
álbum, como diz `docs/ALBUM.md` ("sem pasta de envio, o botão abre a pasta
do álbum"). Se a lista chega vazia antes do toque, o botão já abre a pasta
direto. Na falha de verdade (o Drive fora do ar), a janela também oferece
"Abrir a pasta do álbum" ao lado de "Tentar de novo". Revisão de UI/UX de
30/11/2026.

## [6.0.2] — 2026-11-30

Correção (texto): um capítulo do álbum ainda sem fotos, ou uma galeria com a
pasta vazia, aparecia na caixa vermelha de erro com texto de técnico ("O
Drive respondeu, mas não há imagens nesta pasta (nem nas subpastas lidas)").
Agora diz "Ainda não há fotos aqui. As fotos deste evento ainda não
chegaram. Volte mais tarde: quando entrarem, aparecem nesta página.", sem a
cor de erro. Na home, a busca sem resultado dizia "0 projetos encontrados" e,
logo abaixo, "Nenhum evento encontrado". Agora usa um nome só e aponta a
saída: "Nenhum projeto com essa busca. Confira a grafia ou toque em “Limpar
filtros”." O aviso de "sem fotos" também ganhou nome de região, para quem
navega por leitor de tela chegar a ele pelos marcos da página. Revisão de
UI/UX de 30/11/2026.

## [6.0.1] — 2026-11-30

Correção (acessibilidade): o formulário **Solicitar remoção de foto** da
página do evento agora funciona com teclado e leitor de tela. Ao abrir, o
foco entra no diálogo (antes o Tab seguia pela página de trás). Cada campo
tem rótulo ligado (o leitor de tela lia só o exemplo cinza), o erro é
anunciado e marca o campo, e a confirmação recebe o foco e diz o prazo:
"Respondemos em até 15 dias, no e-mail que você informou". Tocar fora do
formulário não o fecha mais quando há algo digitado: no celular, esse toque
quase sempre é sem querer e apagava tudo. O asterisco de obrigatório segue o
tema claro ou escuro. Revisão de UI/UX de 30/11/2026.

## [6.0.0] — 2026-11-30

Maior (algo deixa de valer): o índice de rostos **nunca é apagado sozinho**.
Regra do dono, 30/11/2026: reindexar o álbum de 5.013 fotos custa dinheiro e
cerca de 17 dias de busca quase vazia. Até aqui, quatro caminhos apagavam
rostos de fotos que continuavam no álbum, e a execução seguinte pagava para
indexá-las de novo. Nenhum deles existe mais:

- filtro de qualidade diferente guardado no estado: apagava o índice inteiro;
- **desfazer uma saída** no painel: pedia para refazer o índice inteiro. Agora
  só tira a marca, e a pessoa volta a ser achada **nas fotos novas**. As fotos
  de antes da saída não voltam (é o que deixa de valer);
- pasta de capítulo renomeada: o capítulo inteiro era apagado e reindexado.
  Agora a foto vira "movida", e as duas buscas a mostram no capítulo de hoje;
- foto que sumia da lista (subpasta que perdeu o compartilhamento, falha do
  Drive): os rostos eram apagados na hora. Agora ela sai das buscas na
  execução seguinte, os rostos ficam, e se ela voltar nada é indexado de novo.
  Só depois de 30 dias fora (`ROSTO_AUSENTE_DIAS`) os rostos saem do índice.
  Com 20 fotos ou mais sumindo de uma vez, o painel avisa em "erros do
  indexador".

A foto **oculta** no painel continua saindo do índice na execução seguinte,
até com uma página do álbum sem a lista. RIPD, ROPA e política de retenção
atualizados. `tests/rosto-indice-nunca-apaga.test.js` reprova cada caminho.

## [5.2.8] — 2026-11-30

Correção: o login do painel deixa de recusar o dono com "a verificação
anti-robô não passou" quando a página fica aberta alguns minutos (gerenciador
de senhas, aba em segundo plano). O token do Turnstile, que vale 5 minutos e é
invisível, agora é trocado antes do envio quando tem mais de 4 minutos, quando
vence e quando a aba volta para a frente. O servidor passa a registrar o motivo
da recusa (por exemplo `timeout-or-duplicate`), sem o token. A mensagem da
tela deixa de falar num "quadro de verificação" que o widget invisível não
mostra. Os números 5.2.2 a 5.2.7 estão reservados por PRs abertos; se este
entrar antes, a versão é renumerada.

## [5.2.6] — 2026-11-30

Correção: a rota das fotos (`/f/`) confere se a foto ainda está na listagem
do álbum, e as fotos que sumem do Drive passam a ser conferidas até o fim.

- **`/f/` e foto apagada.** Antes, uma foto apagada do Drive sem ser ocultada
  seguia saindo pelo endereço já compartilhado (a cópia no R2 era renovada a
  cada pedido). Agora a rota confere o id contra a lista durável da galeria
  (D1, uma consulta por `slug`, sem chamar o Drive; o "está na lista" fica 60 s
  na memória do isolate). Fora da lista = o mesmo 404 de rota inexistente.
  Projeto sem lista durável ainda (ou sem D1, ou D1 fora) não bloqueia: sem a
  lista não há como saber, e derrubar a galeria seria pior. Ficam de fora as
  "Fotos de capa" escolhidas pelo dono e o indexador.
- **Sumidas em fila.** Antes, mais de 10 fotos sumidas numa releitura = nenhuma
  conferida, e como a lista durável avançava, nunca mais. Agora toda foto que
  some entra numa fila (D1, migração `0006`, tabela `galeria_sumidas_pendentes`)
  e é conferida em lotes de até 10 por passada: pela releitura que viu o
  sumiço e pelo cron de 5 em 5 minutos. "Indefinida" (o Drive não respondeu)
  é tentada de novo a cada hora, até 8 vezes, e depois registra no healthz.
  Confirmada a saída do álbum (apagada ou movida), as miniaturas `w/` saem do
  R2; foto movida deixa o original `o/` onde está. Nada na Rekognition muda.
- A migração `0006` é aplicada pelo deploy (`scripts/d1-migrate.mjs`).

## [5.2.5] — 2026-11-30

Correção, três itens pequenos de uma revisão: (1) a galeria cujo último retrato
da pasta está vazio sai do `sitemap.xml` e do índice de sitemaps de imagens
(antes, o sitemap dela dava 404 e o Search Console acusava); a página segue
`noindex`, e a galeria volta ao sitemap quando tiver fotos. (2) O campo de busca
da home e os campos do formulário de remoção ganham o anel de foco do resto do
site no teclado. (3) As chamadas de saída que não tinham prazo (aviso por push,
Rekognition, IndexNow, miniatura no Google e cópia de originais para o R2)
passam a ter; a cópia de um original, que pode ter até 512 MB, tem 10 minutos.
Uma falha da faxina diária dos índices de rostos agora aparece no healthz.

## [5.2.4] — 2026-11-30

Correção: a busca nas fotos não quebra mais com uma palavra longa. O D1
recusa um padrão de `LIKE` com mais de 50 bytes, e a busca montava
`% termo %` para cada termo, que aceita até 120 caracteres. Uma palavra de 47
letras ou mais, digitada por qualquer visitante, virava 503 ("A busca não
respondeu agora") e marcava "busca nas fotos falhou" no `/api/healthz`, um
alarme falso que qualquer um podia disparar. A consulta passa a usar
`instr()`, que não tem esse limite. O resultado não muda: os termos e as
colunas já chegam normalizados (só a-z, 0-9 e espaço), então segue a palavra
inteira, com todos os termos. `tests/workers/busca-like.workers.test.js`
roda no D1 de verdade (workerd), que tem o limite; o SQLite da suíte `unit`
não tem. Achado da revisão máxima de 29/11/2026. O número pula a 5.2.2 e a
5.2.3, que são as do #362 e do #363. Se este entrar antes, vira a próxima
livre.

## [5.2.3] — 2026-11-30

Correção (segurança): trocar a senha do painel pede a senha **atual**. Antes,
`PUT /api/settings/password` só conferia a sessão. Com um cookie roubado
(válido por até 24 h), bastava mandar a senha nova, e a troca derruba as
outras sessões: quem ficava fora do painel era o dono. Agora o painel tem o
campo "Senha atual". O servidor responde 400 sem ela e 403 com ela errada (não
401, que o painel lê como sessão vencida). A tentativa errada conta para o
alerta de força bruta do login e para os mesmos limites por IP (10 em 10 min,
60 por dia), agora numa função só, `tentativaDeSenhaPermitida`, usada pelos
dois caminhos. OWASP ASVS 5.0, V6.2.3. Achado da revisão máxima de 29/11/2026.
O número pula a 5.2.2, que é a do PR do teto do corpo (#362). Se este entrar
antes, vira 5.2.2.

## [5.2.2] — 2026-11-30

Correção (segurança): todo corpo de pedido tem teto. Antes, só a parte de
envio conferia o tamanho, e só pelo `Content-Length`. Um POST anônimo de
dezenas de MB em `/api/drive-link`, `/api/aviso/inscrever`, no login ou no
relatório de CSP era lido e interpretado inteiro na memória do Worker, que
os pedidos simultâneos dividem. Agora `lerCorpo` (`src/utils.js`) recusa o
`Content-Length` acima do teto sem ler nada e, sem `Content-Length` (corpo em
partes), para no primeiro byte além dele. O roteador responde 413, sem e-mail
de erro ao dono. Os tetos (`CORPO_*` em `src/config.js`): JSON 1 MiB, que
cabe a selfie da busca pelo rosto; formulário 64 KiB; restaurar backup
32 MiB; indexador 8 MiB; parte de envio 32 MiB, como antes, agora valendo
também sem `Content-Length`. `tests/corpo-limite.test.js` também reprova
qualquer leitura nova de `request.json()`/`text()`/`formData()`/
`arrayBuffer()` fora de `lerCorpo`. Achado da revisão máxima de 29/11/2026.

## [5.2.1] — 2026-11-29

Correção: os botões de fotógrafo do filtro da galeria seguem a ordem das linhas
de "Créditos por pasta" (antes, a ordem em que as pastas apareciam no Drive).
Para ser o primeiro, escreva a sua linha primeiro.

## [5.2.0] — 2026-11-29

Menor: o campo "Ordem das pastas" (5.1.0) só valia com "Galeria por
capítulos" ligado, e ficava dentro do bloco "Álbum Entre Nós", onde ninguém de
outro projeto o procuraria. Agora fica em "Fotos e Drive", ao lado do toggle de
capítulos, e também ordena as seções da galeria de página única (a pasta de
primeiro nível leva as filhas; a raiz continua primeiro).

Mais duas mudanças pequenas, pedidas pelo dono:

- Playlist em "Mais vídeos" virou só o link **Ver playlist no YouTube** (sem player).
- Campo **Tags no topo da página** ("Página do projeto"): escolhe quais tags aparecem
  acima do título e em que ordem; vazio mantém data e "Com vídeos".

## [5.1.0] — 2026-11-29

Menor: duas funções novas no painel, sem nada a fazer para quem já usa.

- **Playlists do YouTube em "Mais vídeos".** Cole o link `youtube.com/playlist?list=…`
  numa linha; a página mostra uma fachada com play e o player só carrega no
  clique. Link `watch?v=…&list=…` continua sendo o vídeo. Detalhe: `docs/PAINEL.md`.
- **Ordem das subpastas do Drive** (campo "Ordem das pastas", no bloco do álbum
  por capítulos): um nome por linha, e as pastas citadas vêm primeiro no índice.
  Só reordena; os endereços dos capítulos não mudam.
- **Miniaturas no R2 expiram.** A cópia de uma miniatura (`w/…`) vale 30 dias:
  quem ainda é pedido é regravado na metade do prazo, quem ninguém pede some na
  varredura diária do cron e, se alguém pedir de novo, volta do Google. Os
  originais (`o/…`, inclusive a pré-cópia do álbum) não expiram.

## [5.0.0] — 2026-11-29

Maior: muda o que o visitante aceita (termo de autorização e Política de
Privacidade) e deixa de valer a promessa de apagar o índice de rostos.
Pedido do dono, 29/11/2026: lançar com a busca pelo rosto ligada.

- **Termo de autorização de imagem:** nova finalidade "d) busca pelo rosto no
  álbum do evento" nos modelos de adulto e de menor, e na declaração da
  instituição. O ROPA passa a dar como base legal do índice dos retratados o
  consentimento específico do titular ou do responsável (art. 11, I; art. 14,
  §1º). A Política ganha o item "Quem aparece nas fotos".
- **O site não apaga mais o índice de rostos** (`ROSTO_APAGA_INDICE = false`
  em `src/config.js`). Projeto excluído ou busca desligada param o indexador
  e a busca, mas as coleções ficam na AWS; o cron só conta as marcas vencidas
  ("retidos", no log), sem `DeleteCollection` e sem alerta. Isso acaba com o
  aviso diário "índice de rostos por apagar — 2 com falha na AWS". O painel
  diz que o índice fica guardado. Quem sai da busca continua tendo os rostos
  apagados na hora. A Política, o ROPA, a política de retenção, o RIPD e o
  `docs/ROSTO.md` dizem isso: o índice não tem prazo.
- **O dono não precisa fazer nada na AWS:** o usuário `fotos-rosto` segue sem
  `rekognition:DeleteCollection`, e não deve ganhar essa permissão.

## [4.9.1] — 2026-11-19

Correção: os crons do `wrangler.toml` passam a chegar à Cloudflare.

- **O cron de 5 em 5 minutos nunca tinha sido aplicado.** O `*/5 * * * *` entrou no `wrangler.toml` em 18/10/2026, mas o deploy publica com `versions upload` + `versions deploy`, e nenhum dos dois aplica `[triggers] crons` (é configuração não-versionada, como o `preview_urls`). O Worker continuou só com o cron das 03:00: o batimento do Kuma, o aquecimento do álbum, os avisos de fotos novas, o IndexNow e a pré-cópia para o R2 rodavam uma vez por dia. Na 4.9.0 isso travou o R2: sem a medição do cron, o teto (que falha fechado) não deixou gravar nada. Achado pelo Cowork em Settings → Trigger Events.
- **O deploy agora confere e aplica os crons** (`scripts/aplica-crons.mjs`, passo "Aplicar os crons do wrangler.toml" no `deploy.yml`, logo depois da promoção; o que vai para a API é a constante `CRONS_DO_WORKER`, conferida contra o `wrangler.toml`). Lê os agendamentos pela API, e se divergirem do `wrangler.toml` troca só eles (não rotas nem `workers_dev`) e relê para conferir. Divergência que não se resolve deixa o deploy vermelho.

## [4.9.0] — 2026-11-19

Menor: o álbum inteiro no R2 antes do lançamento (pedido do dono, 19/11/2026:
a conta do Drive é pessoal e trava com muita gente baixando).

- **Pré-cópia dos originais para o R2.** O cron copia, aos poucos, cada foto,
  vídeo, vídeo de Live Photo e versão "para redes" dos álbuns em
  `R2_PRECOPIA_SLUGS` (hoje `entrenos2026`). No lançamento o download sai do
  R2 e nem chega ao Google, que é quem dava "muitos usuários baixaram este
  arquivo". Foto oculta fica de fora. Custa perto de US$ 1 por mês para um
  álbum de 60 GB (src/precopia.js; docs/REFERENCIA.md, "Pré-cópia para o R2").
- **Teto de custo do R2.** Nenhuma gravação no bucket passa de
  `R2_LIMITE_GB` (hoje 100 GB, no máximo US$ 1,35 por mês de armazenamento),
  medido pelo cron a cada hora. Sem medição, nada grava. Teto cheio: as fotos
  que faltam saem do Google, como antes. Em 90%, o self-test avisa
  (src/r2-limite.js).
- **`/api/healthz`:** campos novos `precopia` (andamento) e `r2` (uso e teto),
  em números.

## [4.8.0] — 2026-11-19

Menor: download sem perguntar quando não há o que escolher (pedido do dono,
19/11/2026).

- **Foto com uma versão só baixa direto.** Sem a versão de redes (o tamanho
  máximo é o original e sempre existe), "Baixar" no visualizador não abre a
  folha: o arquivo sai na hora e o aviso "Download iniciado" aparece embaixo.
  Se o Google estiver segurando (fila), a folha abre com a contagem e o
  Cancelar, como antes.
- Continua com a folha: foto com as duas versões, Live Photo (o vídeo é uma
  segunda opção), várias fotos de uma vez, e o iPhone (é na folha que se
  escolhe entre "Salvar no Fotos" e "Baixar arquivo").

## [4.7.0] — 2026-11-19

Menor: janela da galeria, igual para projetos públicos e de família
(pedido do dono, 19/11/2026).

- **"Ver e baixar as fotos" abre uma janela da galeria**, no molde da do
  Drive: "Como funciona" em três passos (tocar na foto, coração, Favoritas →
  Baixar), a escolha entre Para redes sociais e Tamanho máximo, "Salvar no
  Fotos" no iPhone, e o botão **Abrir a galeria**. Os passos saíram de baixo
  do botão, na página.
- **Família padronizado**: projeto de família com pasta do Drive ganha o
  mesmo botão e a mesma janela. O aceite (termos, declaração, nome quando
  pedido) fica dentro dela e libera o passe da galeria; antes a página só
  mostrava o botão do Drive e a galeria aparecia escondida lá dentro.
- **Drive como alternativa nos dois**: "Prefere o Google Drive? Abrir no
  Drive", na página e na janela, troca a janela para o modo Drive sem perder
  o aceite já dado; "Ver as fotos aqui no site" volta. A barra fixa do
  celular também abre a janela da galeria.
- Projeto sem pasta do Drive (link de arquivo) e "em breve" continuam como
  estavam. `tests/galeria-janela.test.js` prende os quatro casos.

## [4.6.0] — 2026-11-19

Menor: página do evento mais limpa e card em destaque só de outra cor
(pedidos do dono, 19/11/2026).

- **Modo apresentação removido** (#212): o botão "Apresentação" e o
  pausar/continuar do lightbox saíram; ninguém usava. Setas, teclado e swipe
  continuam. `tests/slideshow.test.js` agora prende a remoção.
- **Sem a trilha "Início · ano · projeto"** no topo da página do evento. A
  volta é o "Todos os projetos" sobre a foto. O `BreadcrumbList` do JSON-LD
  (para buscadores) continua.
- **Como baixar em três passos**, no lugar do parágrafo: tocar na foto,
  marcar com o coração, Favoritas → Baixar. Redes sociais ou tamanho máximo e
  "Salvar no Fotos" a folha de download já explica na hora.
- **Card em destaque** na página inicial: sem a borda dourada, só o fundo de
  outra cor (`--bg-destaque`). No tema claro, a mistura antiga dava o bege da
  página e o card sumia; agora é um dourado claro, e o "Em destaque" escurece
  para manter o contraste.

## [4.5.1] — 2026-11-19

Correção: a galeria às vezes dava **erro 500** (FNUSC, 19/11/2026).

- Dois pedidos à mesma galeria, no mesmo isolate, compartilham a leitura do
  Drive (`voos` e `decisoes` em `src/drive.js`). Se o pedido que começou a
  leitura acabava antes, o Workers rejeitava a espera do outro ("This promise
  was created by a request that has since ended") e a página caía no 500.
  Agora quem esperava refaz a leitura no próprio pedido
  (`ehPromessaDeOutroPedido`, `src/utils.js`). O mesmo vale para o token do
  envio pelo site e para a chave do selo (`src/envio.js`).
- `tests/promessa-outro-pedido.test.js` prende o caso: falha no código antigo.

## [4.5.0] — 2026-11-19

Menor: a página inicial carrega mais eventos sozinha ao chegar ao fim.

- **Sem clicar em "Carregar mais".** Quando o fim da lista chega a 600 px da
  tela, os próximos 12 eventos aparecem. O botão continua lá para quem navega
  pelo teclado e para navegador sem `IntersectionObserver`. Com busca ou
  filtro ativos, nada muda: a lista já mostra tudo o que combina.
- `scripts/verifica-celular.mjs` ganhou o cenário "Início": num iPhone de
  390 px, com 40 eventos, rolar até o fim mostra os 40; com tudo à mostra o
  botão some; a busca segue filtrando; sem erro de JS.

## [4.4.0] — 2026-11-19

Menor: função nova (vídeo tocado no site) e uma marca a menos na galeria. Vem
depois do #323 (4.3.0, visual).

- **Só o coração: a "Seleção" (✓) se juntou às favoritas.** Eram duas marcas
  na mesma miniatura para a mesma ideia ("as fotos de que gostei"), e quem
  chegava não sabia qual tocar. Saíram o botão *Selecionar*, a barra de
  seleção, o ✓ de cada miniatura, o *Selecionar todas* por seção, o
  Shift+clique e o botão de seleção do visualizador. Com o filtro
  *Favoritas* ligado, o topo oferece **Baixar** (a mesma folha que a seleção
  usava) e **Compartilhar** (o link `#sel=` de antes). Quem tinha fotos na
  seleção antiga as encontra nas favoritas: a chave `galeria:sel:<slug>` do
  aparelho é juntada a `galeria:fav:<slug>` uma vez e apagada. A ajuda e as
  dicas da página do evento passaram a falar do coração. Cada miniatura tem
  um elemento a menos.
- **Vídeo tocado no próprio site, estilo reels.** No visualizador, o vídeo
  abre num `<video>` (começa mudo, toque pausa, som lembrado na visita,
  barra de progresso, espaço pausa) servido por
  `/galeria/<slug>[/<capítulo>]/video/<id>`, com `Range` (206/416) para pular
  e para o iPhone. Mesmas checagens do download, limite por IP num balde
  próprio (`GALERIA_VIDEO_BUCKET`), não conta como download, e o primeiro
  play copia o vídeo para o R2. Se algo falhar, cai no player do Drive de
  antes. A CSP ganha `media-src 'self'` só nas páginas com vídeo.
- **Compartilhar, no visualizador, manda o link da foto** (`?foto=`), não o
  arquivo: abre direto nela, com a prévia no WhatsApp, e não gasta o limite
  de downloads. O arquivo continua em *Baixar*.
- **Grade virtual: a galeria grande abre e rola sem travar o celular.** As
  linhas viram blocos de altura fixa (~800 px); só os blocos perto da tela
  têm miniaturas dentro, e um vigia só (dezenas de blocos, não milhares de
  fotos) enche e esvazia. A miniatura (o `<a>` com a `<img>`) só é criada
  quando chega perto ou quando o visualizador/download pede. Bloco com o
  foco do teclado ou com a foto do visualizador não esvazia. Celular lento
  (CPU 4×), 1.300 fotos: de ~6.300 para ~390 elementos na página, maior
  trava ao abrir de 0,55–1,05 s para 0,23 s, travas ao rolar de 1,4 s para
  0,05 s. Com 3.000 fotos: 14 mil → ~710 elementos, 0,9–1,9 s → 0,37 s ao
  abrir, 2,3 s → 0,2 s ao rolar.
- **Grade virtual, segunda volta: a abertura ficou mais curta.** A abertura
  agora só cria os blocos das primeiras telas (até duas telas abaixo, mais a
  margem de 1.000 px do vigia). O resto fica num calço com a mesma altura e o
  mesmo `data-n`, trocado pelos blocos de verdade em fatias no tempo ocioso
  (`requestIdleCallback`; no Safari, que não tem, um `setTimeout` com fatia de
  ~12 ms). Se o visualizador, o foco ou um link pedirem uma foto ainda no
  calço, o bloco nasce na hora. Cada foto virou um objeto de um construtor
  (antes `Object.create` + `Object.assign` com um objeto de passagem), e o
  `alt` (`<evento> — foto i de n`) é calculado só quando alguém pede:
  `monta()` caiu de ~41 ms para ~14 ms com 3.000 fotos (CPU 4×). O núcleo do
  PhotoSwipe também é importado no tempo ocioso (antes só o lightbox); do
  toque ao visualizador aberto: ~125 → ~105 ms.
  Números (celular simulado, CPU 4×, maior trava ao abrir, duas rodadas na
  mesma máquina, antes → depois): 300 fotos 78/94 → 87/74 ms (igual, dentro
  do ruído); 1.300 fotos 142/178 → 107/115 ms; 3.000 fotos 205/176 →
  130/128 ms. LCP com 3.000 fotos: ~580 → ~470 ms. Elementos na página e
  travas ao rolar não mudaram.
  Testado e descartado nesta volta: pré-encher na direção da rolagem. Medido
  rolando a 4.000 e 10.000 px/s: a versão anterior e a nova mostram bloco
  vazio em 0 e em 1 a 4 de ~57 quadros, iguais; os quadros perdidos vêm da
  pintura, não do vigia.
  Medido e deixado para depois: o HTML com 3.000 fotos tem 282 KB (111 KB em
  brotli), 232 KB deles são os dados embutidos; o `JSON.parse` custa ~7 ms.
  Compactar o formato mexe no servidor e no cache por pouco ganho no celular.
- **Qualidade máxima que a tela permite, sempre** (pedido do dono). As miniaturas da grade
  passaram a abrir na densidade cheia da tela (o DPR real). Antes havia um
  teto de 2× (`MINIATURA_DPR_TETO`, 14/11/2026) para o LCP no 4G lento. O
  teto virou o "modo leve" e só liga se o aparelho travar: três tarefas
  longas (150 ms ou mais) em 10 s depois da abertura (só no Chrome/Android,
  o Safari não tem "longtask"), ou 4 das últimas 6 miniaturas pedidas para
  a tela levando mais de 2,5 s. Vale para as próximas miniaturas; as já
  baixadas ficam. A página marca `data-leve` no `#g-main` ("cpu" ou "rede").
  A pré-carga do LCP e a primeira fileira do servidor pedem também a
  densidade cheia (sem os degraus de `min-resolution`): continua um pedido
  só para a primeira foto.
  No visualizador nada mudou: já não tinha teto, e o zoom (duplo toque,
  pinça e botão) sobe o degrau até o original. O teste agora confere que,
  ampliada, a foto pede a resolução máxima que a tela ampliada pede.
  Exemplo medido num celular 412 px @2,625: o quadradinho de 387 px pede o
  arquivo de 1.200 px; com a rede travando (3 s por foto), o modo leve liga
  e as próximas pedem 800.
- **Rolagem rápida até o fim: a tela sai do esqueleto primeiro.** Antes, o
  navegador continuava baixando as miniaturas pelas quais o dedo já tinha
  passado, na frente das que estavam na tela. Agora, fora da primeira tela
  da página, só os blocos que estão NA tela pedem as miniaturas (com
  prioridade alta); os da margem do vigia pedem quando a tela inteira saiu
  do esqueleto. No arremesso (acima de 6.000 px/s) nem a tela pede, porque
  ela some no próximo quadro. Bloco que esvazia cancela a miniatura que
  ainda não chegou. Ela vai, com as que o dedo passou sem pedir, para as
  "passadas", baixadas em segundo plano (4 por vez, a mais perto primeiro)
  com o dedo parado e a tela pronta. Só as 150 mais recentes, o mesmo que o
  navegador já baixava sozinho antes, para um arremesso até o fim de 3.000
  fotos não virar centenas de MB.
  Números (3.000 fotos, CPU 4×, rede lenta simulada com 6 respostas ao mesmo
  tempo de 250 ms cada; tempo do dedo parar até todas as fotos da tela
  saírem do esqueleto, antes → depois): rolando a 10.000 px/s até 25.000
  px, 3,96 s → 0,83 s; a 6.000 px/s até 15.000 px, 1,43 s → 0,88 s; a
  3.000 px/s até 8.000 px, 76 → 98 ms (igual). As 154 que passaram são
  baixadas depois, como antes.
  A abertura não mudou (maior trava com 3.000 fotos: mínimo 126 ms nas duas
  versões).
- **Rede muito ruim: a tela primeiro, numa versão baixa, que sobe depois**
  (pedido do dono). A página entra no modo quando o Chrome anuncia 2G
  (`navigator.connection.effectiveType`) ou quando 3 das últimas 6 miniaturas
  da tela levaram mais de 6 s (`#g-main[data-rede]`: "conexao" ou "medida").
  No modo, as próximas miniaturas pedem 1 pixel físico por pixel da tela (no
  iPhone 390@3, 200 a 300 px em vez de 500 a 700). Quando a tela inteira
  está pronta e o dedo para, as da tela sobem para a densidade de antes (a
  cheia, ou a do modo leve), 2 por vez e antes das passadas. Enquanto a maior
  chega, a baixa fica à vista: o navegador só troca quando ela termina. Se
  aparecer um buraco na tela, as subidas em voo são canceladas e voltam para
  a baixa, que está em cache. Subida que demora mais de 8 s ou falha pausa
  as subidas por 30 s. Três subidas seguidas em menos de 1,5 s tiram a página
  do modo, se ele veio da medida. As passadas baixam 2 por vez, e não 4.
  No visualizador, a foto abre com 1 pixel por pixel da tela (480 px no
  celular) e sobe para a resolução cheia depois de 700 ms parada nela, ou na
  hora, se a pessoa ampliar. As vizinhas seguem baixas, e a pré-carga é só da
  seguinte.
- `verifica:galeria`: dois cenários novos, "Rede muito ruim: 2G" e "Rede muito
  ruim: medida" (11 checagens: baixa primeiro, subida, visualizador, vizinhas,
  saída do modo). O roteiro também passou a esperar a folha de download
  terminar de entrar antes do axe: medido no meio da transição, o contraste
  saía misturado com o fundo (4,36 no CI) e o check falhava às vezes.
  `SO_CENARIO=<trecho>` roda só os cenários com o trecho no nome.
- O "zerar" da prévia passou a zerar também o limite do vídeo.

## [4.3.0] — 2026-11-19

Menor: o fotos.lucafchala.com e o álbum Entre Nós com o visual revisado. Só
aparência: rotas, ids, downloads, busca pelo rosto, envio e dados ficam iguais.
Painel e páginas legais não mudam.

- **fotos.lucafchala.com (início, projeto, galeria, sobre, equipamentos e
  rodapé): polimento.** A paleta papel/preto com o marrom-dourado, a Inter e o
  layout ficam. A data dos cards e do projeto vira a forma curta e tabular
  ("27 Out 2026", nova `formatDateCurta` em `src/utils.js`). `formatDatePT`
  não muda, porque alimenta títulos e descrições de SEO. Rótulos passam de
  maiúsculas espaçadas para caixa normal, e "Em destaque" sai de cima da foto
  para a linha da data. Os emojis e o ▯ das dicas viram ícones de traço
  (16 px, cor do texto). A busca fica só "Buscar", e "Copiado! ✓" vira
  "Copiado". No desktop, o aviso de cookies vai para o canto. O rodapé comum
  agora tem CSS único (`FOOTER_CSS`).
- **Álbum Entre Nós (em breve, abertura, eventos, /numeros, /ajuda): passe
  completo dentro da marca.**
  - Tipografia: só Open Sans, com títulos em peso 600. A Caveat continua
    apenas no título da recordação, como o dono escolheu.
  - Cores do Colégio mantidas como identidade: o amarelo sólido no botão
    principal, no contorno do secundário, no traço curto sob os títulos de
    seção (no lugar das etiquetas em maiúsculas, que ficam para leitor de
    tela), na linha "Turma 2026 · Colégio Santa Cruz", nos anos e meses, nos
    ícones, nos links da ajuda e no número principal do /numeros; o azul nas
    barras, na linha do tempo e na linha do rodapé. Saem só as maiúsculas
    espaçadas, o peso 800 e os degradês.
  - Abertura: a foto da turma ganha um escurecimento neutro sob o texto.
    "Achar minhas fotos pelo rosto" fica como botão principal e "Mandar suas
    fotos" como secundário; o resto vira uma fileira de links discretos.
  - "Procurar nas fotos" passa para o início da linha do tempo.
  - /numeros: um número principal (fotos) e três menores.
  - Rodapé no preto, sem itálico. "Em breve" sem foto e sem brilho radial.
  - Os alvos de toque dos links da ajuda chegam a 44 px.
- **Escolhas do dono, item por item (18/11/2026):**
  - a data curta leva o mês com inicial maiúscula ("27 Out 2026");
  - o card em destaque ganha borda e fundo levemente dourados, além do texto
    "Em destaque";
  - o campo "Buscar" do início usa a fonte da página (antes caía na fonte
    padrão do navegador, mais achatada);
  - o botão do WhatsApp continua verde;
  - o título e a contagem do "Em breve" continuam grandes, em peso 800, com o
    kicker e os rótulos em maiúsculas espaçadas.

## [4.2.1] — 2026-11-19

Política de Privacidade: o que a "busca nas fotos" faz. **Texto jurídico para
o dono revisar antes do merge.**

- **Seção nova, 3.3 "Busca nas fotos e moderação".** Desde a 3.7, nos álbuns
  com "Procurar nas fotos", cada foto pública é lida uma vez pela Amazon
  Rekognition (palavras, coisas e cenas, checagem de conteúdo impróprio). O
  ROPA (seção 14) e o RIPD (R10) já diziam isso; a Política, que é o que a
  pessoa lê, dizia só que a Amazon "compara a selfie". Agora conta o que é
  lido, o que fica guardado, que não envolve rosto, que a moderação só avisa
  o responsável, por quanto tempo e a base legal. A lista de operadores
  (seção 4) e "Decisões automatizadas" (4.2) foram ajustadas.
- **Onde ficam as cópias na Cloudflare.** O bucket R2 `fotos-album`, criado
  em 08/11/2026, está no leste da América do Norte (ENAM). A Política passa
  a dizer isso no parágrafo de transferência internacional, e a avaliação de
  transferência (`docs/legal/transferencia-internacional.md`) troca o "o
  controlador deve conferir" pela localização conferida.
- **O botão da busca pelo rosto com o nome da tela**: "Achar minhas fotos
  pelo rosto" (a Política dizia "Procurar meu rosto").
- **ROPA, seção 14:** a finalidade ainda dizia que a moderação escondia a
  foto sozinha; desde a 3.8.12 ela só avisa o controlador.

## [4.2.0] — 2026-11-19

O erro do indexador da busca pelo rosto, por inteiro, no painel (#299).

- **A mensagem inteira, em particular.** O log do Actions é público e por isso
  só diz o *tipo* do erro ("AWS InvalidImageFormatException", "TypeError").
  Foi assim que a falha de 17/11/2026 ficou sem causa. Agora o indexador manda
  ao site, com o token dele (`POST /api/busca/erro`), a primeira mensagem
  inteira de cada tipo, quantas vezes ele aconteceu e, no erro que para a
  execução, a mensagem com a causa (o "fetch failed" do Node esconde o
  `ECONNRESET` dentro de `cause`). O log público continua só com contagens.
- **Onde ver.** No painel, no projeto, "Quem saiu da busca e erros do
  indexador": os erros dos últimos 30 dias (os 30 mais recentes). O
  `/api/healthz`, que é público, não os mostra.
- Sem o token, `/api/busca/erro` responde o 404 de rota inexistente, como
  `/api/busca/estado`. `tests/rosto-indexador.test.js` cobre os dois lados.

## [4.1.6] — 2026-11-18

Acessibilidade na página de suporte (`/suporte`).

- **Alvos de toque com 44 px.** "Voltar" e os links do rodapé tinham 15 px de
  altura; os botões de WhatsApp e e-mail, 39; os campos de nome e e-mail, 43;
  "Enviar mensagem", 42. Agora todos têm 44. A caixa de consentimento continua
  com 16 px: o alvo dela é o rótulo inteiro, que ocupa várias linhas.
- **Contraste.** O botão do WhatsApp no tema claro tinha 4,36:1 (o mínimo é
  4,5) e agora tem 5,54; a mesma cor deixa a mensagem de "enviada" com 5,85.
  A linha "ou envie uma mensagem" tinha 1,4:1 no escuro e 1,5:1 no claro, quase
  invisível; agora tem 5,9 e 5,3. O axe não acusa mais nada na página.
- `tests/suporte-alvos.test.js` prende os 44 px e o contraste dos dois temas.

## [4.1.5] — 2026-11-17

Acessibilidade nas páginas legais (`/privacidade`, `/termos` e `/legal`).

- **Link no meio do texto agora é sublinhado.** Ele se distinguia do texto
  só pela cor, com contraste de 1,7 para 1 entre os dois (na `/legal`, 1,08);
  quem não enxerga bem a cor não via o link. O axe acusava 7 links em
  `/termos`, 15 em `/privacidade` e 2 em `/legal`; agora, nenhum. Os cartões
  e botões continuam como eram.
- **"Voltar" e os links do rodapé com 44 px de altura** (tinham 15), o
  mínimo para acertar com o dedo.
- **A tabela "Seus dados, em resumo" da `/legal` recebe foco.** No celular ela
  rola para o lado, e quem usa teclado não conseguia rolar.

## [4.1.4] — 2026-11-17

Correção de texto no pedido de remoção de uma foto.

- **O formulário não diz mais "Recebemos o pedido" antes do envio.** Ao abrir
  "Pedir remoção", a primeira frase já era "Recebemos o pedido. O fotógrafo
  vai analisar…", antes de a pessoa escolher o motivo ou deixar o e-mail; quem
  lia só isso podia fechar achando que tinha pedido. Agora o formulário
  explica o que vai acontecer ("O fotógrafo analisa cada pedido e responde no
  e-mail que você deixar aqui. A foto continua no álbum enquanto isso.") e o
  "Recebemos o pedido" fica só na confirmação, depois de enviado, como já era.

## [4.1.3] — 2026-11-17

Correção: a página de erro dá para ler.

- **404, 500 e "o Drive não respondeu" legíveis.** A página de erro era um
  bloco quase preto com o número em cinza-escuro (contraste 1,13 para 1; o
  mínimo é 4,5), a frase em 2,9 e os dois links em 3,6, com 19 px de altura.
  Agora ela segue o tema do aparelho (claro ou escuro), tudo passa de 4,5, os
  links são sublinhados e têm 44 px. O texto ficou neutro, porque a mesma
  página sai no domínio do álbum: "Voltar ao início" (era "Voltar para a
  galeria") e "Falar com o suporte"; o título da aba é "Erro 404" em vez de
  "404 · fotos". A página não é indexada. Código em `src/ui/erro.js`, teste
  em `tests/pagina-erro.test.js`.

## [4.1.2] — 2026-11-17

Correção: a galeria de um evento do álbum não pula mais depois de aparecer.

- **A faixa de filtros da galeria já vem na página.** A faixa com as seções e
  os fotógrafos saía vazia e escondida, e só abria quando o script terminava
  de carregar. Numa conexão lenta isso era segundos depois de as fotos já
  estarem na tela: o cabeçalho crescia 55 px e a grade inteira descia, com a
  pessoa já olhando ou tocando. Agora o servidor manda a faixa pronta, com os
  mesmos botões que o script monta, e nada muda de lugar. Medido num evento
  de 1.300 fotos, com CPU 4× mais lenta e 3G lento: o CLS foi de
  0,813 para 0,002 (o limite bom é 0,1). Vale para toda
  página com mais de uma seção ou mais de um fotógrafo; a galeria simples já
  não pulava. Os filtros que dependem do aparelho ("Favoritas" e "Só as
  novas") continuam vindo do script.
- **A grade guarda o lugar dela.** Antes de o script montar a grade, a
  navegação do fim da página e o rodapé apareciam na primeira tela e eram
  empurrados para baixo logo depois. Com 40 fotos ou mais, a área das fotos
  já ocupa uma tela inteira até a grade ficar pronta. Detalhe das duas
  partes em `docs/REFERENCIA.md`, "Faixa de chips no servidor".

## [4.1.1] — 2026-11-15

- **"Mandar suas fotos" não espera mais o Drive para mostrar os eventos.** A
  lista de pastas de envio vencia a cada 30 minutos, e a primeira pessoa
  depois disso esperava o Drive ser percorrido inteiro (uma chamada por evento
  e por ano/banda, uma depois da outra). Agora a lista vencida é servida na
  hora e relida em segundo plano, como a galeria já fazia. A lista de
  capítulos da página de envio também deixou de esperar o Drive quando vence.
  O KV só é regravado quando a lista muda (ou a cada 24 h), não mais a cada
  meia hora. Detalhe em `docs/ALBUM.md`, "Mandar suas fotos".

## [4.1.0] — 2026-11-15

Menor: função nova para o dono, e a galeria e a página do projeto mais rápidas no celular.

- **Dica na faixa do dono: pastas que viraram seção** (#319). Uma pasta de fotógrafo que não está em *Créditos* vira um chip de seção com o nome cru da pasta ("comissao", "santa oficial"). A faixa do dono na página do evento lista essas pastas e diz para pôr em Créditos no painel; o visitante não vê nada (`pastasQueViraramSecao` em `src/ui/galeria.js`).
- **Capa da página do projeto na proporção real** (#254). O painel mede cada capa nova no Drive ao criar ou salvar o evento (campo `capasProporcao`) e a caixa da capa usa essa proporção, não mais um 3:2 fixo — capa em pé deixa de ter faixas escuras largas no celular. Carrossel usa a mediana das capas. Evento antigo fica no 3:2 até ser salvo de novo no painel.
- **Script da galeria como arquivo com cache de um ano** (#252): `/galeria.<hash>.js`, `immutable`; a página fica ~100 KB menor, e a segunda galeria aberta já tem o script.
- **Primeira fileira da galeria já no HTML** (#253): no celular a foto do LCP começa a baixar antes do script; o script troca pela grade completa. No desktop nada muda (e nada baixa a mais).

## [4.0.1] — 2026-11-14

Correção: a galeria fica igual, só mais leve no celular.

- **Miniaturas da grade com teto de densidade 2×** (`MINIATURA_DPR_TETO`, `fatorMiniatura` em `src/config.js`). Um celular de tela 2,6–3× pedia a miniatura de 1200 px para um quadradinho de ~390 px: 237 KB cada uma na primeira tela, e o LCP da galeria em 5,3 s (ecp125 em produção, Pixel 7, 4G lento, CPU 4×). Agora ele pede a de 800–1000 (119–172 KB, de 30 a 50% a menos por foto), e a diferença não se vê num quadradinho desse tamanho. A foto aberta no visualizador não tem teto. A pré-carga do LCP leva o mesmo fator por `min-resolution` no `imagesizes`, com a mesma escada que o script usa, para as duas pedirem o mesmo arquivo; todas as larguras escolhidas continuam entre as que o indexador aquece no R2.

## [4.0.0] — 2026-11-14

Maior porque muda o que o visitante aceita: os Termos de Uso e a Política de Privacidade ganham o envio pelo site (versão dos Termos `2026-11-14`, que também leva o texto de IA da 3.11.0). **Nada muda no ar até o dono configurar a credencial do Google** (passo a passo em `docs/ENVIO.md`); sem ela, "Mandar suas fotos" segue abrindo a pasta do Drive, como hoje.

- **Mandar fotos pelo próprio álbum, sem abrir o Google Drive.** `entrenos2026.com/enviar` (`/galeria/<slug>/enviar` no site): escolher muitas fotos e vídeos de uma vez no celular, conferir o evento de cada dia (sugerido pela data da foto, ou já escolhido quando a pessoa vem de um evento), assinar o crédito (opcional) e acompanhar o progresso. O arquivo sobe no tamanho original, em partes, e termina na mesma pasta de envio do evento no Drive que a galeria já lê — sem banco paralelo. Caiu a internet, a tela apagou ou a página foi fechada: o envio continua de onde parou (escolhendo as mesmas fotos de novo). O que já está no álbum não sobe de novo, nem de outro celular. Com o envio ligado, o botão "Mandar suas fotos" do álbum leva a essa página; a pasta do Drive vira o plano B, no fim dela.
- **Crédito de quem envia.** O nome assinado vai na descrição do arquivo no Drive ("Crédito: Nome") e o álbum mostra a foto com ele, só dentro de pasta de envio, nunca com o nome de um crédito que o álbum já tem, e com um teto de nomes por evento. Com muitos nomes, a linha de autores do evento mostra os 5 primeiros e "mais N pessoas".
- **Proteções:** verificação anti-robô e declaração uma vez por aparelho (o aceite fica no registro de consentimento, como o do Drive), limites por IP largos (a turma divide o Wi-Fi), tetos do dia por álbum, a pasta de destino sempre da lista do servidor, só foto e vídeo (a extensão e os primeiros bytes conferidos) e uma margem de espaço livre no Drive (o Drive cheio pararia também o e-mail da conta).
- **`/api/healthz`** ganha `config.envio` e `envio.{estado,livreGb}` (`desligado`, `ok`, `falha`, `incerto`): o token do Google que vence em silêncio e o Drive que enche aparecem antes de a turma reclamar. Contrato segue em 1 (só acréscimo).
- **Prévia de PR nunca envia ao Drive**, nem com a credencial do Google posta nela por engano (a lista de segredos da prévia já não a passava; agora o código também recusa). E, com vários arquivos ao mesmo tempo, uma recusa atrasada do passe não joga mais fora o passe novo que outro arquivo acabou de pedir (custava uma verificação anti-robô a mais).

- **Aviso de fotos apagadas não afirma o que não sabe** (#269): uma foto movida para uma pasta sem acesso público também dá 404 no Google, como a apagada. O e-mail e a lista "Fotos apagadas recentemente" agora dizem isso. A classificação não muda: a foto saiu do álbum de qualquer jeito, e a cópia dela no R2 sai junto.
- **Fechar a janela de download com a fila esperando avisa que parou** (#271): fechar a folha sempre encerrou a fila automática (o Drive ocupado), mas em silêncio, e a pessoa achava que a foto ainda viria. Agora o aviso de baixo diz "Download cancelado ao fechar a janela. Toque em Baixar de novo para voltar à fila." Novo cenário no `verifica:galeria`.
- **"Atualizar agora" sem mudança não regrava a lista no D1** (#268): com a lista igual (mesmo hash), só a data da conferência anda; antes o JSON inteiro (~600 KB numa pasta de 6000 fotos) era regravado a cada toque. O teto de 1,5 MB por linha e a gravação só na mudança já existiam. Teste em `tests/galeria-atualizacao.test.js`.
- **QR code: o teto de 213 bytes não é alcançável pelo painel** (#272): o pior link (domínio mais longo, slug de projeto e de capítulo nos tetos de 60) tem ~160 bytes. Um teste prende essa conta, para avisar se um dos tetos subir.
- **Testes mais leves sob carga** (#256): a varredura das tags das páginas renderizadas é feita uma vez por página, e não uma vez por verificação. "As variações cobrem o que a CSP olha" caiu de ~4 s para milissegundos, e as duas suítes de páginas ficaram com metade do tempo.
- **Dependência de desenvolvimento:** `playwright-core` 1.65.0 (o Chromium dos roteiros sobe para o 158; PR do Dependabot #302) e `eslint` 10.15.0 só no lockfile, que traz o `minimatch` 11.0.8 e fecha o alerta moderado do Dependabot #31 (DoS no `minimatch`, só em ferramenta de desenvolvimento). Com ele, o `page.evaluate` que desenhava o QR baixado num canvas morria logo depois do download ("Execution context was destroyed"), até numa aba nova; o roteiro do painel agora lê o PNG e o SVG baixados no próprio Node (`scripts/qr-no-node.mjs`) e confere que baixar não tira a aba do painel. Nada muda no que vai ao ar.

## [3.11.0] — 2026-11-14

O que falta antes do lançamento (itens A1 a A3 do plano). Menor por causa da faixa nova no álbum. O número pula o 3.10.0, que ficou com o PR "Fora dos buscadores" (#307), deixado de lado: o dono quer a galeria indexada em tudo.

- **Treino de IA liberado nas páginas públicas.** O `robots.txt` passa a dizer `ai-train=yes` e abre o site aos robôs de busca e de treino de IA (GPTBot, ClaudeBot, Google-Extended, CCBot e outros), sempre sem os downloads. O `llms.txt` diz o mesmo. Termos de Uso e Política de Privacidade avisam que as páginas e fotos públicas podem ser lidas por serviços de IA, inclusive para treinar modelos (versão dos Termos `2026-11-13`). Álbum de família e privado continua fora dos buscadores e dos sitemaps. O painel (`/dashboard`) fica fechado para todo robô. A Política de Privacidade avisa, no trecho sobre menores, que remover uma foto não a tira de um modelo de IA que já a tenha usado; o registro de operações (ROPA) e o relatório de impacto (RIPD, risco R12) foram atualizados.
- **Aviso imediato ao Bing, Yandex e outros (IndexNow).** A cada 15 min o site compara as páginas públicas com as já avisadas e manda só o que entrou ou saiu — álbum novo aparece mais rápido, álbum ou capítulo retirado some mais rápido (o aviso é por página: foto oculta não muda a lista). Sem mudança, nenhum pedido e nenhuma gravação. Um domínio que recusa o aviso não atrasa os outros. Nunca avisa álbum de família, privado, oculto ou "em breve". Só em produção (a prévia é recusada mesmo se herdar a variável). O Google não usa IndexNow; para ele continua o sitemap.
- **Botão de avisos que não fazia nada.** No navegador de um app e no Safari do iPhone fora da Tela de Início, a página mostrava a orientação certa, mas o botão "Avisar quando chegar foto nova" continuava na tela (o estilo do botão vencia o `hidden`) e tocar nele não fazia nada. Agora some. Achado pelo roteiro novo, que abre o álbum sem as APIs de aviso, como o celular de verdade.
- **Sitemap de capítulo no endereço certo.** Num álbum com domínio próprio, os capítulos apareciam no sitemap como `/galeria/<álbum>/<capítulo>`, endereço que redireciona; agora aparecem como `https://entrenos2026.com/<capítulo>`.

- **Aviso para quem abre o álbum pelo navegador de dentro de um app** (Instagram, Facebook, TikTok, Snapchat, LinkedIn, LINE e a WebView genérica do Android). Ali, baixar fotos e ligar os avisos costuma falhar sem dizer nada. Quando a pessoa toca em baixar ou em "Avisar quando chegar foto nova", aparece uma faixa explicando e mostrando o caminho: no iPhone, os três pontinhos → "Abrir no navegador"; no Android, o botão "Abrir no Chrome"; nos dois, "Copiar o link". A faixa não impede a ação (às vezes o download funciona) e, fechada, não volta naquela aba. O WhatsApp não entra: ele abre os links no navegador de verdade. Nas três páginas do álbum (`src/ui/navegador-embutido.js`). "Abrir no Chrome" só aparece nos apps conhecidos (numa WebView qualquer o link poderia dar erro) e, sem o Chrome instalado, volta para a mesma página. No navegador de um app, o lugar do aviso de foto nova passa a dizer para abrir no navegador, em vez de mandar usar "Adicionar à Tela de Início", que o app não tem. A Política de Privacidade passa a citar a marca que a faixa guarda no aparelho (`sessionStorage`).
- **O `/api/healthz` vê o que degradou em qualquer isolate.** O registro de degradações ficava só na memória do isolate que viu o problema, e o healthz (e o painel de status, que o lê a cada 10 min) quase nunca caía nele: um problema de minutos passava invisível. Agora o que degradou vai, no fim do pedido, para um Durable Object (sem gastar escrita de KV; no máximo uma gravação por problema a cada 5 min por isolate), e o healthz junta tudo. Mesmos 30 min de janela. A cópia espera as tarefas de segundo plano terminarem — sem isso, o que falhava no cron (a faxina do R2, os índices de rostos) nunca chegava ao healthz. Com o Durable Object fora, a cópia espera 30 s antes de tentar de novo.
- **A sonda do download não vai mais ao Google quando o original já está no R2.** Antes de baixar, a página pergunta ao servidor se o arquivo está pronto (`?p=1`). Essa pergunta ia sempre ao Google Drive, mesmo quando o download em seguida sairia do R2 — uma chamada à toa por foto, justamente no pico. Agora a sonda confere o R2 primeiro (sem ler o arquivo).
- **Plano do ensaio de carga** (`docs/ENSAIO-DE-CARGA.md`, só documentação): 1.000 pessoas em 60 s, os critérios para lançar e o script k6, que o dono roda contra uma prévia. A leitura do HTML que o script faz é testada contra as páginas de verdade.

## [3.9.4] — 2026-11-13

Galeria mais leve no celular e resposta imediata ao toque.

- **Galeria:** só as miniaturas da primeira tela recebem as URLs na abertura; as outras recebem quando chegam perto. As linhas fora da tela não passam por layout nem pintura (`content-visibility`). No evento com mais fotos, a CPU gasta na abertura caiu (Lighthouse, celular).
- **Abrir um evento:** uma barra amarela no topo e o cartão tocado esmaecido aparecem no toque, antes de a página nova chegar.
- **Download:** "Download iniciado" aparece embaixo, no toque, na galeria e em "minhas fotos" — para ninguém tocar de novo. O aviso flutuante da galeria passou do topo para baixo.
- **Aquecimento:** o indexador aquece até 3000 fotos por execução (era 600); o teto de tempo continua valendo.
- `<meta name="mobile-web-app-capable">` ao lado da versão da Apple (o Chrome avisava no console).

## [3.9.3] — 2026-11-12

Desempenho do álbum (pedido do dono: "extremamente lento" ao entrar nos eventos, ao passar as fotos e no "minhas fotos") e o console limpo. Medido no ar, pela prévia, num iPhone, num Android e no computador.

- **Evento abre sem esperar o Drive.** A primeira abertura de cada evento levava de 3 a 5 s no servidor (as seguintes, 150 ms). A foto durável da lista (D1) só tinha a data trocada quando o conteúdo mudava; num álbum parado ela passava de 6 h e contava como "sem lista", e todo isolate sem a Cache API relia a pasta do Drive com o visitante esperando. Agora a releitura que acha a mesma lista marca a foto como conferida (`GALERIA_SNAPSHOT_CONFERE_S`, no máximo um UPDATE a cada 30 min por pasta), e o isolate novo serve a foto do D1 na hora e relê em segundo plano.
- **"Minhas fotos" e a busca pedem miniaturas que já estão no R2.** As grades pediam a largura 360, que nenhum aquecimento cobria: cada foto encontrada ia ao Google na hora (cerca de 1,3 s cada, e a rajada podia ser recusada). Agora pedem 400.
- **Mais larguras aquecidas no R2**: 300, 600 e 1000, além das do iPhone (o Android pede 600 na grade; o computador, 300 e 1000). O indexador guarda com que lista aqueceu (`quentesLarguras`) e, quando ela muda, reaquece tudo uma vez (as larguras que já estavam no R2 saem de lá, sem Google).
- **Console sem erros do Turnstile nem aviso de `web-share`**: `connect-src` aceita `data:` (o teste que o Turnstile faz no navegador), o widget pode pedir picture-in-picture, e a diretiva `web-share` sai do Permissions-Policy (o Chrome não a reconhece; o padrão dela já é `self`).

## [3.9.2] — 2026-11-17

- **O fundo do álbum fica igual ao do fotos.lucafchala.com** (pedido do dono): o preto neutro de lá (`#0a0a0a`, cartões `#141414`, bordas `#262626`), no lugar do azul-marinho da 3.9.0. As cores do Colégio Santa Cruz ficam nos detalhes: o amarelo sólido nos destaques e o azul nas linhas da linha do tempo, nas barras dos números e no brilho do rodapé. Tudo em `PALETA_ALBUM` (`src/config.js`).

## [3.9.1] — 2026-11-17

- **"A turma em números"**: `entrenos2026.com/numeros` (`/galeria/<slug>/numeros` no site), a retrospectiva do álbum para compartilhar. Total de fotos, de eventos, de anos e de quem fotografou; fotos por ano (em barras); os 5 eventos com mais fotos; quem mais fotografou. Sai do resumo que o álbum já guarda (com o ano escolhido pelo dono por cima), sem dado de visitante. Mesmo portão da galeria (antes do lançamento, só com a prévia). A página do álbum ganha o link *Turma em números* (com 2 eventos ou mais). `numeros` vira nome reservado.

## [3.9.0] — 2026-11-17

O que deixa o álbum mais fácil de usar e de compartilhar.

- **O link de uma foto mostra a própria foto no WhatsApp.** Todo link de foto agora tem um formato só, `entrenos2026.com/<evento>?foto=<código>`: a grade, o Compartilhar, a barra de endereço com a foto aberta, os resultados da busca pelo rosto e o e-mail da moderação. Como o servidor enxerga a foto no endereço, o cartão do link (WhatsApp, Instagram, Telegram) mostra aquela foto, com o título "Uma foto de <evento>". Foto oculta, de outro evento ou código inválido caem no cartão normal do evento; o canônico continua a página do evento. O `#foto=` antigo continua abrindo.
- **Cartão "minhas fotos" para os stories.** Depois da busca pelo rosto, *Criar cartão para os stories* monta no próprio celular uma imagem 1080×1920 com o título do álbum, até 6 fotos (a melhor de cada evento primeiro), quantas fotos a pessoa tem e o endereço do álbum. Compartilhar (onde o aparelho deixa) ou Baixar. Nada vai ao servidor.
- **O ano de cada evento, escolhido pelo dono.** Na página do evento, a faixa do painel (só o dono ou a editora veem) ganha *Ano do evento*: "Automático (o ano das fotos)" ou um ano. Vale na linha do tempo, na grade por ano, na faixa de eventos e no cartão do evento (que mostra só o ano escolhido). Serve para foto com a data errada (câmera com o relógio errado, foto escaneada). Guardado em `datasEventos`; a API aceita também ano e mês (`2024-03`).
- **As cores do álbum saem do azul do Colégio Santa Cruz** (`#243580`): o fundo, os cartões e as bordas são esse azul bem escuro, em vez do quase-preto quente que puxava para o marrom; as linhas da linha do tempo são azuis (o degradê amarelo → azul ficava oliva/marrom no meio). O amarelo só entra sólido, nos destaques. As cores moram num lugar só, `PALETA_ALBUM` em `src/config.js` (antes repetidas em cinco).
- **Páginas de ajuda**: `entrenos2026.com/ajuda` e `/ajuda/<tema>` (rosto, baixar, enviar, remover, navegar, apoiar, contato), com o campo *Qual é a sua dúvida?* que filtra as perguntas. Mesmo portão da galeria: antes do lançamento, só quem tem a prévia vê. A página do álbum ganha o link *Dúvidas?*, e a janela da busca pelo rosto, *Como funciona e dicas*. `ajuda` vira nome reservado (não pode ser nome de projeto).

## [3.8.13] — 2026-11-17

- **A Amazon aprovou a cota maior da busca pelo rosto** em São Paulo: 20 buscas por selfie por segundo (o padrão era 5; pedimos 10) e 25 para a busca pelas sementes. O site passa a usar esses números: no pico, quem cai na fila espera menos (de 2 a 4 s, antes de 2 a 8 s).

## [3.8.12] — 2026-11-17

- **A moderação automática não esconde mais nenhuma foto.** A Amazon continua marcando foto possivelmente imprópria, e o dono continua recebendo o e-mail com o link de cada uma (as da turma destacadas). A foto fica no álbum até o dono decidir e tocar em "Ocultar" no visualizador. Antes, foto da turma marcada saía do álbum sozinha. As que já tinham sido escondidas assim continuam ocultas: o dono mostra de novo no visualizador, se quiser.

## [3.8.11] — 2026-11-17

O primeiro minuto do lançamento: mil celulares abrindo a mesma página.

- **As miniaturas já estão no R2 antes do lançamento.** O indexador, que passa por toda foto do álbum (inclusive com ele ainda fechado), pede ao site as miniaturas nas larguras que o iPhone pede na grade (`AQUECE_LARGURAS`, medidas no navegador), devagar, e a cópia fica no R2. Antes, a primeira visita a cada miniatura ia ao Google, e numa rajada cada pedido que chegava antes de a cópia existir ia também: o Google recusa, e a foto ficava em branco. As fotos que a turma mandar ao longo do ano são aquecidas na execução que as indexa. Para isso a rota das fotos aceita o indexador (com o token dele e o endereço assinado) no álbum fechado.
- **Miniatura que falha tenta de novo** (duas vezes, com espera crescente e sorteada) antes de virar o quadro vazio. Antes, só recarregar a página trazia a foto.

## [3.8.10] — 2026-11-17

- **Teto de fotos por dia no indexador** (`ROSTO_FOTOS_POR_DIA`, 2.000 por álbum). A pasta do álbum recebe fotos por link aberto durante um ano; sem teto, alguém despejando arquivos fazia o indexador pagar por todos (mais de mil dólares num dia, no pior caso). Agora o pior dia custa cerca de US$ 8 por álbum; o que passar fica para o dia seguinte, e o log diz. Para a primeira indexação de um álbum grande, a variável `ROSTO_MAX_DIA` do workflow sobe o teto.

## [3.8.9] — 2026-11-17

Privacidade: o que a revisão de novembro de 2026 achou entre o que o site promete e o que o código faz (achados 5, 6, 7, 8, 11 e 12).

- **"Não quero aparecer na busca" vale para as fotos que chegam depois.** O rosto de quem saiu vira uma marca dentro do índice do álbum. O indexador, depois de indexar fotos novas, apaga os rostos parecidos com cada marca; a busca que encontra a marca responde "você saiu", na régua mais baixa da busca (era a mais alta: uma selfie de lado passava). Antes, a foto nova de quem saiu entrava no índice. Quem saiu antes desta versão continua fora com a própria selfie, mas precisa sair de novo para as fotos novas (só houve testes da prévia).
- **O dono vê quem saiu e desfaz.** A saída aceita qualquer foto de rosto, então dá para tirar outra pessoa da busca. No painel, em editar o projeto → *Quem saiu da busca*: a data e quantos rostos cada saída apagou (sem foto, sem nome), com *Desfazer*. Desfazer manda o indexador refazer o índice do álbum (uma indexação paga por foto). Teto de 60 saídas por dia no site (`ROSTO_SAIR_POR_DIA`), com um alerta por e-mail ao dono.
- **Excluir o projeto apaga o índice de rostos e as inscrições de aviso.** As duas coleções na AWS são apagadas na hora (se a AWS falhar, o cron diário repete). Desligar a busca no painel para o indexador na hora e apaga o índice 72 horas depois; religar antes cancela. Antes, nada disso era apagado pelo código.
- **Inscrição de aviso de fotos novas com validade** (400 dias sem aviso entregue; cada entrega renova). Limite de inscrições por IP na medida de uma escola (era 20 por hora), e pedido malformado não o gasta. A chave do aviso nasce uma vez só (dois primeiros acessos juntos criavam duas, e parte das pessoas nunca recebia aviso). Inscrição recusada pelo serviço de entrega (403) três vezes seguidas é apagada, e o `/api/healthz` acusa as recusas.
- **Teto de e-mails em janela diária fixa** (`EMAIL_TETO_DIA`, 90, vira à meia-noite UTC), para todo envio: o código por e-mail e os alertas ficavam de fora, e o balde antigo deixava sair perto de 180 nas primeiras 24 horas. Dez vagas são só dos alertas ao dono.
- **Documentos legais corrigidos:** a LIA dizia que não há tratamento biométrico; o ROPA, que o site não hospeda fotos, que nada fica no aparelho e que o indexador roda a cada 30 min; o RIPD, que só o dono busca antes do lançamento. A política de retenção ganhou o índice de rostos, as cópias no R2 e as inscrições de aviso; a transferência internacional, o R2. A página de Privacidade diz o que mudou (os Termos não mudaram: `TERMS_VERSION` fica).
- Depois do merge, o dono confere: onde fica o bucket do R2 (anotar em `docs/legal/transferencia-internacional.md`) e se a AWS aprovou o usuário do Worker para `rekognition:DeleteCollection` (ver `docs/ROSTO.md`).

## [3.8.8] — 2026-11-17

Os bloqueios do lançamento, da revisão completa de novembro de 2026.

- **As fotos pelo site só saem para álbum do site.** O endereço `/f/<foto>/<largura>` servia qualquer imagem pública do Google Drive, com o domínio do álbum na frente e uma cópia para sempre no R2, e continuava servindo uma foto oculta ou removida. Agora o endereço leva uma assinatura do site (`k=<álbum>.<assinatura>`), e a rota confere, antes de buscar qualquer coisa: a assinatura, se o público pode ver o álbum e se a foto não está oculta. Fora disso, 404, sem chamar o Google e sem gravar no R2. Os endereços antigos, sem assinatura, param de funcionar (as páginas já saem com os novos).
- **Foto oculta ou removida sai de verdade.** Ocultar (no visualizador, no painel ou pela moderação), "Remover da galeria" num pedido de remoção e apagar a foto no Drive apagam as cópias dela do R2 (miniaturas e original). O navegador e o cache da Cloudflare guardam a foto por 4 horas, e não mais por 7 dias. Uma faxina diária apaga as cópias de qualquer foto oculta que tenha ficado para trás (inclusive as ocultadas antes desta versão).
- **Busca pelo rosto no pico.** Quando há muita gente buscando, a página tenta de novo sozinha; a nova tentativa reenviava a mesma verificação anti-robô, que só vale uma vez, e falhava sempre. Agora cada tentativa pede uma nova. A busca que a Amazon recusa por excesso não gasta mais o teto do dia, e o teto cabe 1.500 pessoas com 3 buscas cada (eram 1.200 buscas). A cota da Amazon (a de hoje e o aumento pedido) fica num lugar só, `ROSTO_AWS_TPS`.
- **"O público pode ver este álbum?" tem uma resposta só.** A raiz do domínio do álbum, a galeria, a home, o `/api/recentes`, os sitemaps, o portão do Drive e as fotos usavam regras diferentes. Um álbum com domínio próprio marcado como oculto, mas com "Em breve" desmarcado, abria inteiro pelo endereço da galeria; visível e "Em breve", tinha o título na home. Agora, antes do lançamento, ele fica fechado nos dois casos. Projeto comum segue igual: "oculto" é não listado e abre por link direto.
- **O indexador da busca não expõe mais o álbum.** O repositório é público, e os logs do GitHub Actions também: o indexador imprimia o nome de cada evento e, nas falhas, o identificador da foto. Agora só imprime contagens. O estado dele (a lista de fotos já processadas) saiu do cache do Actions e mora no site, protegido pelo token do indexador.
- **Uma falha passageira do Google não apaga mais o índice de rostos.** Se uma página do álbum viesse sem a lista de fotos, o indexador entendia que as fotos tinham saído: apagava os rostos e, na execução seguinte, pagava para indexar tudo de novo. Agora uma leitura incompleta não apaga nada.

## [3.8.7] — 2026-11-17

- **Passar as fotos no celular:** em "minhas fotos" em tela cheia, o iPhone cancelava o gesto sobre a imagem e parecia que só havia uma foto. Agora o deslizar vem dos eventos de toque, a imagem não pode ser arrastada e as setas ‹ › aparecem também no celular.
- **Zoom nas fotos em tela cheia** ("minhas fotos" e a busca): pinça com dois dedos, toque duplo (amplia no ponto tocado e volta), arrastar a foto ampliada; no computador, clique duplo e rodinha. Ampliada, a foto carrega em resolução maior.
- **Abertura mais limpa** (vale para os três estilos): um botão principal ("Achar minhas fotos pelo rosto", ou "Ver todas as fotos" sem a busca), o botão **Mandar suas fotos** (com contorno, ícone de envio) logo abaixo dele, o "Não quero aparecer" e uma linha de links discretos: Ver os eventos · Avisar quando chegar foto nova. A busca por palavra fica só com o campo ("Procurar nas fotos"); as sugestões e a dica de envio saíram da abertura.

## [3.8.6] — 2026-11-17

- **Minhas fotos e a busca viram galeria:** tocar numa foto do resultado abre em tela cheia; dá para passar por todas as fotos do resultado, de todos os eventos (deslizar, setas, teclado), com "Ver no evento" e "Baixar" em cada uma. Voltar (botão do celular) fecha a foto e fica no resultado. Botão "Tela cheia" onde o navegador deixa (`SCRIPT_VISOR`, sem biblioteca, sem innerHTML).

## [3.8.5] — 2026-11-17

Eventos separados por data do jeito certo e o "Não quero aparecer" à vista.

- **Data dos eventos:** um evento sem data (fotos sem a hora gravada, como as do WhatsApp) desligava a ordem por data de TODOS, e os anos se embaralhavam na grade. Agora os datados vão em ordem e os sem data ficam no fim, em "Sem data" (`ordemDaLinha`, `mesDoEvento`).
- O ano do evento é o do mês do MEIO das fotos (`pm` no resumo); o período ignora 5% de cada ponta e datas impossíveis (antes de 2000 ou no futuro): câmera com o relógio errado não puxa mais o evento para outro ano.
- **Busca pelo rosto (decisão do dono, 08/11):** a busca inclui todos os rostos do álbum; o "Não quero aparecer na busca pelo rosto" fica na abertura, logo abaixo dos botões, e abre a janela já no modo de sair.
- Teste de CPU (`galeria-pico`): o teto absoluto de 10 ms era do plano grátis; vira 25 ms (a razão continua a régua).

## [3.8.4] — 2026-11-17

Aviso de fotos novas no celular, sem serviço pago.

- Botão **Avisar quando chegar foto nova** na abertura do álbum. No iPhone, o Safari só manda aviso para o site adicionado à Tela de Início: o botão vira uma explicação de como fazer.
- Web Push padrão (`src/aviso.js`): a chave do site (VAPID) nasce sozinha no KV; o texto vai cifrado (RFC 8291); só serviços de entrega conhecidos (`AVISO_HOSTS`).
- Disparo: o indexador manda fotos que ainda não estavam na busca → `aviso:pendente:<slug>` junta por evento; o cron manda no máximo um aviso por álbum a cada 3 h (`AVISO_INTERVALO_MS`), em lotes de 400 (`AVISO_LOTE`), e apaga a inscrição que o serviço recusa (404/410).
- Rotas: `/sw.js` (só mostra o aviso e abre o link; não intercepta nada), `/manifest-album.json`, `GET /api/aviso/chave`, `POST /api/aviso/inscrever` e `/api/aviso/sair`.
- Política de privacidade (seção 3.2) e registro de operações (seção 16): consentimento, sem nome nem e-mail, retenção até desligar.
- Painel, gráfico de acessos: no celular, a dica podia cobrir o ponto da galeria (a conta de onde pô-la só via visitas e Drive, e o "vão" entre o ponto mais alto e o mais baixo podia ter o do meio dentro). Aparecia só em alguns dias, conforme os números.

## [3.8.3] — 2026-11-17

Site mais rápido e fluido, links curtos, "minhas fotos" que se atualiza sozinho, e-mail dentro do plano grátis e o R2 pronto para ligar.

### Velocidade
- As fotos passam pelo próprio site: `/f/<id>/<largura>` (`src/foto-rota.js`). A primeira vez de cada tamanho vem do Google; as seguintes saem do cache da Cloudflare (uma semana). Antes, cada miniatura levava de 0,7 a 2 s no Google, e mil pessoas pediam o mesmo arquivo a ele.
- Larguras numa lista fechada (`FOTO_LARGURAS`): o pedido sobe para a próxima; erro do Google não vira cache nem repassa a página de lá.
- Transição suave entre as páginas do álbum (View Transitions) e o HTML do evento baixado quando a pessoa encosta no link (speculation rules, "prefetch"; a contagem de aberturas já ignora `Sec-Purpose: prefetch`).

### Links
- No domínio do álbum, o evento mora em `entrenos2026.com/<evento>`; o endereço longo leva ao curto (301). Canonical e cartão de link também (`baseDaGaleria`, `enderecoDoEvento`).
- Link de foto curto: `#foto=` com os 10 primeiros caracteres do ID (o ID inteiro só se dois começarem igual). O link antigo continua abrindo.

### Lembrar a pessoa
- O ano escolhido no filtro fica lembrado por evento, neste aparelho.
- "Ver minhas fotos": se chegaram fotos ao álbum depois da última busca, procura de novo só com os rostos do índice que a busca anterior achou (nunca a selfie) e marca as novas (`POST /api/rosto/atualizar`, `atualizaPorFaces`). O indexador marca `rosto-novas:<slug>` ao mandar fotos novas.

### E-mail
- Teto de 90 e-mails por dia no site inteiro (`EMAIL_COTA_DIA`, `cotaDeEmail`), para caber no plano grátis do Resend. Os alertas de login e de varredura ficam de fora. No plano pago do Workers, o pedido de remoção sempre vai ao painel, mesmo quando o e-mail do dia acabou.

### R2 (pronto, desligado até o bucket existir)
- Com o binding `FOTOS_R2`: a miniatura e o original vão para o R2 na primeira vez que alguém os pede, e daí em diante saem de lá, sem chamar o Google. Original acima de 512 MB (vídeo longo) fica no Drive. Sem o binding, nada muda.

## [3.8.2] — 2026-11-17

Abertura do álbum mais clara, eventos fáceis de achar, busca pelo rosto mais generosa e o PiauiFut com os anos certos.

### Álbum
- O texto de abertura vem **antes** dos botões, em todo estilo.
- O campo **Procurar nas fotos** fica logo abaixo dos botões (um só); o resultado aparece no corpo da página.
- Mais de 8 eventos: a linha do tempo vira uma **grade compacta por ano**, com atalho para cada ano (`gradeDeEventos`, `EVENTOS_COMPACTOS`).
- Evento lido vazio fica escondido do visitante só por 6 h (`capVazio`, `RESUMO_VAZIO_MS`). Antes, um "0" antigo escondia o evento para sempre e só o dono o via. Lista cortada pelo teto de chamadas não conta como vazia.

### Páginas dos eventos
- A faixa com todos os eventos lado a lado virou **‹ anterior · Evento (5 de 23) ▾ · próximo ›**; o ▾ abre a lista inteira, por ano, com "Todos os eventos" no topo. Fecha com toque fora ou Esc.
- Pasta de ano com subpastas ("2024 / Dia 1", o PiauiFut): a seção leva o ano do caminho (`nomeDaSecao`), o título vira "2024 · Dia 1" e o filtro tem um chip por ano, juntando os dias.

### Busca pelo rosto
- Guia antes da selfie: oval de enquadramento e dicas (de frente, luz de frente, sem óculos escuros).
- Botão **Escolher uma foto** (galeria ou arquivos), além de "Tirar selfie".
- O link da política saiu de dentro do "Concordo": tocar no meio da frase marca a caixa, não abre a política.
- Busca até 70% de semelhança (`ROSTO_LIMIAR_BUSCA`); de 70 a 80% a foto vai para **Talvez seja você**, no fim. Sementes: até 4, a partir de 95%. Quem sai da busca tem apagado todo rosto a partir de 65% (era 75%), sempre abaixo da régua da busca.

## [3.8.1] — 2026-11-17

A Mag com acesso próprio ao álbum, o painel mais fácil e um manual de uso.

- Correções do CI: os atalhos dos blocos quebram linha no computador (o contorno de foco era cortado) e o manual de uso deixou de ser link para o GitHub.

### Novo

- **Editora do álbum (para a Mag):** campo "Senha da editora do álbum" no
  painel. Ela entra em entrenos2026.com/entrar e, por 30 dias, vê o álbum
  como dona (mesmo antes do lançamento), oculta foto, escolhe a capa de um
  evento e usa "Atualizar agora". Não entra no painel. A senha fica só como
  hash, tem de ser diferente da senha da prévia, e trocar ou tirar a senha tira
  quem estava dentro. /sair encerra.
- **Manual de uso** (`docs/MANUAL.md`): as tarefas do dia a dia passo a passo,
  o que é cada bloco do formulário, perguntas comuns e um glossário.

### Mudou

- **Painel:** as opções do álbum (apresentação, Pix, buscas, lançamento, prévia
  e editora) estão juntas num bloco próprio, "Álbum Entre Nós", com resumo do
  que está ligado e link para o manual. "Fotos e Drive" e "Acesso e LGPD"
  ficaram menores.
- **Links do rodapé no entrenos2026.com** (Sobre, Equipamento, Suporte, Legal,
  "Algo deu errado?") abrem no fotos.lucafchala.com. Antes abriam as páginas do
  fotos dentro do endereço do álbum, com a marca errada.
- **Pastas com vídeo:** as miniaturas dos vídeos (que o Google demora para
  gerar) vêm depois das fotos e não seguram a primeira tela.

## [3.8.0] — 2026-11-17

Fotos que sumiam voltam, a busca pelo rosto por evento, a foto aberta com o
"Baixar" em destaque e o site lembrando de cada pessoa.

### Corrigido

- **Fotos diferentes de nome igual sumiam.** Dentro dos atalhos, o site juntava
  fotos de mesmo nome na mesma seção (para não repetir a mesma foto em duas
  resoluções), mas juntava também fotos diferentes: o `IMG_1234` do Dia 1 e o
  do Dia 2, ou um da Mag e um seu. Agora só junta com o mesmo atalho de
  origem, o mesmo autor, o mesmo nome e a mesma hora de captura; sem hora, não
  junta nunca.
- **Documentos legais:** a transferência internacional cita o art. 33, II, "a"
  e "b" da LGPD (era o III, que trata de cooperação entre órgãos públicos); o
  ROPA e o checklist reconhecem o dado biométrico da busca pelo rosto (diziam
  que não havia).

### Novo

- **Busca pelo rosto e busca nas fotos por evento:** um título por evento, na
  ordem da linha do tempo, com as fotos dele; "N fotos em que pode ser você, em
  M eventos".
- **"Ver minhas fotos":** o resultado da busca pelo rosto fica neste aparelho
  por 30 dias (só os IDs das fotos), com "Esquecer neste aparelho".
- **Continuar de onde parou** na página principal (o último evento e a última
  foto abertos) e **"visto"** nos eventos que a pessoa já abriu. Tudo só no
  aparelho dela.
- **Faixa com todos os eventos** no topo de cada evento, deslizável, com o
  atual marcado e no meio.
- **"Usar como capa do evento"** na foto aberta, para o dono: a foto vira a
  capa do cartão do evento na página principal (`capasEventos`).
- **Indexador:** o registro mostra quantas fotos o site exibe em cada evento
  (para conferir com o Drive).

### Mudou

- **Foto aberta:** botão "Baixar" grande, na cor do destaque, no canto de
  baixo; "Foto de [quem fotografou]" em destaque na legenda; "Pedir remoção"
  mais discreto (sem fundo, letra menor, mesma área de toque).
- **Topo do evento:** "Baixar tudo" é o botão de destaque; "Fotos de …" maior.
- **"Mandar suas fotos":** a lista vale 30 min (era 6 h) e é relida no ciclo
  de aquecimento: pasta de envio nova aparece logo.

## [3.7.6] — 08/11/2026

O álbum com uma cara só, do começo ao fim, e mais leve no celular.

### Mudou

- **Os eventos do Entre Nós com a cara do álbum:** fundo escuro e o amarelo do
  Santa, em qualquer tema do aparelho (antes, num celular em modo claro, o
  evento abria claro e parecia outro site). Vale para álbum com domínio
  próprio; os outros projetos do fotos seguem iguais.
- **Sem o ícone de inseto no topo do evento:** o "reportar um problema" virou
  "Algo deu errado? Fale com a gente", no rodapé. E o fim do evento não manda
  mais para a "Página do projeto" (no álbum, ela é o próprio álbum).
- **A data do evento é o período das fotos dele** ("jun – set 2025", "2024 –
  2026"), não a data do projeto.
- **"Quem fotografou" só com os nomes**, sem a contagem de fotos de cada um.
- **Fotos da página principal em WebP e no tamanho de cada tela** (abertura,
  linha do tempo e resultados das buscas): o celular baixa a menor que serve.
  Antes eram JPEG numa largura só.

## [3.7.5] — 07/11/2026

A busca pelo rosto no centro do álbum, pronta ao toque e sem perder o
resultado.

### Mudou

- **"Achar minhas fotos pelo rosto" é o botão principal** da abertura (o
  primeiro, amarelo, com um ícone de rosto); "Ver todas as fotos" passa a
  secundário. Sem a busca (desligada ou sem JavaScript), "Ver todas as fotos"
  continua o principal.
- **O Turnstile carrega assim que a página abre**, escondido: quando a pessoa
  abre a janela e marca o aceite, "Tirar selfie" já está ativo. Se a
  verificação pedir interação (raro), o widget aparece na janela, como antes.
  Enquanto o token não chega, o botão diz "Só um instante…".
- **O resultado da busca não some ao voltar de uma foto:** fica guardado nesta
  aba (só os IDs das fotos, nunca a selfie) e o endereço ganha `#minhas-fotos`
  (ou `#busca=termo`, na busca nas fotos). Voltar traz a lista, rolada até a
  foto que foi aberta, marcada. Novo botão "Tentar com outra selfie".
- **Eventos que voltam a ter fotos reaparecem em minutos:** no Workers Paid, o
  resumo dos eventos vale 1 min na memória e 5 min no cache de cada data
  center, e o KV (global) é a fonte. Antes, um evento que ficou vazio por um
  tempo (atalhos sendo refeitos) continuava escondido para o visitante por até
  6 h, mesmo já com fotos.

### Corrigido

- **A mensagem de erro da busca pelo rosto sumia na hora** ("Não achei um rosto
  nessa foto"): a janela a apagava ao voltar ao estado inicial.

## [3.7.4] — 2026-11-17

O álbum conferido no celular, num navegador de verdade, em 5 telas (iPhone
SE, Android, iPhone, iPhone Max e deitado).

### Mudou

- **Campo "Procurar nas fotos" com letra de 16 px:** o iPhone não dá mais zoom
  ao tocar nele. O texto de exemplo ficou curto ("Ex.: 10, bolo, palco") e não
  corta mais em tela estreita.
- **Alvos de toque de 44 px:** as sugestões da busca ("jogo", "comida"…) e o
  "← Todos os eventos" da página do evento (eram 36 e 32 px).
- **Botões da abertura na largura toda no celular** ("Ver as fotos", "Procurar
  meu rosto", "Mandar suas fotos").
- **Página do evento:** sem o tracinho antes de "Todos os anos"; "Fotos de"
  maior (era 10,9 px).

### Novo

- **`npm run verifica:celular`** (e no CI, no job do navegador): a página
  principal do álbum, nos quatro estilos, e a de um evento com anos, em 5
  telas. Reprova se algo vaza para os lados, se um botão tem menos de 44 px de
  altura, se um campo faz o iPhone dar zoom ou se um texto fica menor que
  11 px; confere que as janelas "Mandar suas fotos" e "Procurar meu rosto"
  cabem na tela. A página "em breve" fica de fora de propósito.

## [3.7.3] — 2026-11-17

Busca pelo rosto mais generosa ("na dúvida, mostrar") e o álbum aquecido
para o lançamento.

### Mudou

- **A Amazon indexa todo rosto que detecta** (filtro de qualidade `NONE`, era
  `LOW`): o pequeno, de lado, tremido ou no escuro também entra. A primeira
  execução do indexador apaga os rostos e indexa de novo, uma vez, só a parte
  do rosto (texto e coisas já lidos não são lidos outra vez; ~US$ 1,50).
- **A busca pelo rosto mostra mais:** semelhança mínima 80% (era 90%), sem
  filtro de qualidade na selfie, e a segunda etapa (as "sementes") em 85% (era
  92%). Os achados vêm do mais certo para o menos certo; no fim da lista pode
  aparecer um parecido. A saída da busca ("não quero aparecer") passou para
  75%, sempre abaixo da busca.

### Novo

- **Álbum aquecido:** enquanto o álbum está "Em breve", o cron relê a lista de
  eventos e cada evento a cada 3 h, e de novo nos 30 min antes de um
  lançamento agendado. A lista fica no D1 e o resumo de cada evento (capas,
  número de fotos, datas) agora também no KV: o primeiro visitante de
  qualquer lugar vê tudo pronto, sem esperar o Google Drive. O "Lançar agora"
  pega o que o ciclo de 3 h deixou pronto.

## [3.7.2] — 07/11/2026

Pedidos do dono depois de testar a prévia: menos número na abertura, filtro por
ano, baixar tudo sem passar pelo Drive, a lista de "Mandar suas fotos" mais
rápida e o indexador da busca que não perde o que fez.

### Mudou

- **Abertura do álbum só com os eventos:** "5 eventos", sem a contagem de
  fotos e de fotógrafos. O crédito de quem fotografou continua na seção
  "Quem fotografou" e na linha "Fotos de …" de cada evento.
- **"Baixar tudo" baixa pelo site,** com a mesma fila do "Baixar" da seleção
  (uma por vez, espera quando o Google segura, lotes no iPhone). Com um filtro
  ligado (um ano, um fotógrafo), baixa só o que está na tela.
- **Sem link para a pasta do Drive na galeria do visitante:** saíram o
  "Baixar o evento inteiro (Google Drive)", o "Pelo Google Drive" e o "Abrir no
  Drive" de cada foto. Com atalhos e subpastas o Drive não junta tudo, e quem
  não é dono da pasta de destino não entra. A faixa do dono mantém o link.

### Novo

- **Filtro por ano:** quando todas as seções de um evento são anos (PiauiFut:
  2026, 2025…), as etiquetas do topo filtram ("Todos os anos", "2026"…) em vez
  de rolar até a seção.
- **"Mandar suas fotos" mais rápido:** a lista de pastas começa a vir assim que
  a página abre, e o servidor a guarda também no KV (vale para todos os data
  centers, não só para o da primeira visita). Erro mostra "Tentar de novo".

### Corrigido

- **"Para redes" voltou em todos os projetos:** as versões da pasta do
  Instagram são exportadas como `Zenite_lowres-07.jpg` (a marca antes do
  número), `PiauiFut+2026_social-274.jpg` ou `Banda_Clovis-downsided-23.jpg`,
  e o site só reconhecia `-insta`/`_ig`/`-redes` no fim do nome, então quase
  nenhuma foto achava o par. Agora vale também o arquivo com UMA palavra a mais
  que o original, em qualquer posição (número nunca conta como a palavra), com
  `-`, `_`, `+`, ponto e espaço valendo o mesmo. O casamento guardado no cache ganhou versão nova
  (`/r2`), para não servir o resultado vazio antigo.
- **Indexador da busca (GitHub Actions):** para de pegar foto nova aos 35 min
  (`ROSTO_MAX_MINUTOS`), processa até 4 fotos ao mesmo tempo (sem passar de
  4 chamadas por segundo de cada operação), grava o progresso a cada lote e o
  workflow salva o estado mesmo quando o passo falha. Roda a cada 10 min (era
  30): a foto nova entra na busca mais cedo. Antes, o álbum de 2.364
  fotos estourava os 45 min e o progresso se perdia.

## [3.7.1] — 07/11/2026

Ajustes do álbum Entre Nós a pedido do dono e da Mag: endereço limpo, marca
própria, crédito do fotógrafo em destaque, atalhos sem seções a mais, prévia
com busca pelo rosto e atalhos prontos da busca.

### Mudou

- **entrenos2026.com mostra o álbum na raiz,** sem redirecionar: o endereço
  fica só "entrenos2026.com". Vale depois do lançamento e, antes dele, para
  quem entrou pela senha da prévia.
  - O endereço antigo `/galeria/entrenos2026` nesse domínio leva à raiz (301).
  - Endereço oficial, cartão de link, sitemap, QR e o redirecionamento da
    página do projeto passam a usar `https://entrenos2026.com/`
    (`enderecoDoAlbum`).
- **A marca do álbum nas páginas dele,** e não a do fotos ("o principal é o
  entrenos; o fotos é a base de operações", `marcaDoAlbum`):
  - o ícone "EN" e um ícone de tela inicial próprio (`/apple-touch-entrenos.png`);
  - o nome do álbum na aba e no cartão de link;
  - sem o manifest do app do fotos.
- **Crédito do fotógrafo em destaque** no topo de cada evento: "FOTOS DE Luca
  F. Chala e Mag", maior. Aparece também quando o evento tem um fotógrafo só.
- **Atalhos sem seções a mais:** dentro de um atalho, as subpastas do destino
  não viram seções. As etiquetas do topo seguem as pastas do álbum (no
  PiauiFut, só os anos).
- **Sem fotos repetidas:** dentro de um atalho, a mesma foto em duas pastas
  ("Resolução Redes Sociais" e "Resolução Total", "!Dia 1" e "Dia 1") vira
  uma só, a de maior resolução.
- **A prévia com senha também testa a busca pelo rosto,** com "Busca pelo
  rosto" marcada. Para o público, nada muda antes do lançamento.
- **Atalhos prontos na busca:** "jogo", "comida", "palco", "bola", "fantasia"
  e "bolo". "Jogo" e "comida" passam a achar esporte e comida.
- **Respiro no topo** da primeira tela do álbum quando ainda não há fotos de
  capa.

## [3.7.0] — 2026-11-17

Busca nas fotos por texto e por coisas, moderação automática, prévia do álbum
com senha (o easter egg) e a página do projeto levando à galeria.

### Novo

- **Procurar nas fotos:** campo no álbum para buscar pelo número da camisa, por
  uma palavra de faixa ou por uma coisa (palco, bolo, bola).
  - O indexador pede à Amazon Rekognition, uma vez por foto, `DetectText` e
    `DetectLabels` (as coisas também em português).
  - O site guarda o resultado no D1 (`busca_foto`, migração `0005`).
  - A busca é só uma consulta ao D1: nenhuma chamada à Amazon por visita.
  - Opção **Busca nas fotos (texto e coisas)** no projeto, desligada por
    padrão.
- **Moderação automática** (`DetectModerationLabels`):
  - foto **da turma** marcada como imprópria fica escondida até o dono
    decidir, e o dono recebe e-mail;
  - foto de fotógrafo credenciado só é marcada;
  - uma foto só é escondida uma vez.
- **Prévia com senha (easter egg):** com **Senha da prévia** cadastrada, 5
  toques no título da página "em breve" mostram um campo de senha. Quem acerta
  vê o álbum por 30 dias antes do lançamento, só para ver.
  - A senha fica só como hash.
  - Trocar ou tirar a senha fecha as prévias abertas.
  - As tentativas são limitadas.

### Workers Paid ligado

- **`WORKERS_PLANO = "pago"`** no `wrangler.toml`: o dono assinou o Workers
  Paid em 07/11/2026.
  - Valem os tetos da 3.6.0 (galeria: 120 leituras por capítulo, 200 pastas).
    Festa Junina e PiauiFut deixam de sair como "Lista parcial".
  - Sobem também a pasta "para redes" (6 → 40 leituras), a busca das pastas
    de envio (40 → 300) e os álbuns por capítulos no sitemap de imagens (8 →
    40 por pedido).

### Mudou

- **Página do projeto de álbum com apresentação** (texto de abertura): leva à
  galeria. Depois do lançamento, vai para o domínio próprio.
- **Indexador:** lê o autor de cada foto da página e faz as leituras novas
  junto com os rostos; o estado guarda as fotos já descritas.
- **IAM:** `rekognition:DetectText`, `DetectLabels` e `DetectModerationLabels`
  (`docs/ROSTO.md`).
- **LGPD:** ROPA, seções 14 e 15; RIPD, R10.

## [3.6.0] — 2026-11-17

Fotos de outra pasta por atalho do Drive, e pastas grandes inteiras com o
Workers Paid.

### Novo

- **Atalho de pasta do Drive entra na galeria**, como se as fotos estivessem
  onde o atalho está: mesma seção e mesmo autor da pasta do fotógrafo.
  - É o jeito de o álbum usar fotos que já moram em outra pasta, de outros
    projetos publicados, sem copiar nem mover nada.
  - Atalho para pasta sem acesso público é pulado, e só o dono vê o aviso com
    o conserto.
  - Ciclo de atalhos e atalho repetido não leem a mesma pasta duas vezes.
  - Atalho de arquivo (não de pasta) não entra.
- **`WORKERS_PLANO` no `wrangler.toml`:** com `"pago"`, os tetos da galeria
  sobem.
  - Leituras: 18 → 120 por capítulo, 26 → 150 na galeria simples.
  - Pastas: 25 → 200.
  - Assim, Festa Junina (5 anos × 5 fotógrafos) e PiauiFut deixam de sair
    como "Lista parcial".
  - Fica `"gratis"` até a assinatura: no plano grátis, os tetos maiores
    estourariam o limite de 50 subrequisições.

## [3.5.0] — 2026-11-17

Lançar o álbum com um clique, ou com dia e hora marcados. Até lá, nada dele é
público.

### Novo

- **Lançar agora…:** item no menu ⋯ de cada projeto oculto ou "Em breve".
  Pede para digitar LANÇAR e, num passo só, tira do "Em breve", deixa visível
  e fixa. É o que a Fase 7 fazia em três caixinhas.
- **Lançamento marcado:** campo de dia e hora no formulário do projeto, com o
  selo "Lança 20/11, 20:00" na lista.
  - Na hora, o projeto passa a valer como lançado em todo o site ao mesmo
    tempo, sozinho.
  - A troca acontece na leitura dos projetos, sem tarefa agendada que possa
    atrasar.
  - A próxima gravação pelo painel torna a troca permanente.
- **Contagem regressiva** na página "em breve" do domínio do álbum: "Chega em
  20 de novembro, às 20h", com dias, horas, minutos e segundos. **Desligada
  por padrão**, porque revela a data. Na hora, a página recarrega e cai na
  galeria.

### Mudou

- **Álbum com domínio próprio ainda não lançado:** a página do projeto
  (`/entrenos2026`) dá 404 para o público. Antes, quem chutasse o endereço via
  o título "Em breve". Os outros projetos "Em breve" seguem como estavam.

### Segurança

- **Lançar é irreversível para o público**, então nada lança por engano:
  - data no passado é recusada no painel e no servidor;
  - data a mais de 400 dias é descartada;
  - backup restaurado com data vencida não lança;
  - salvar um formulário aberto desde antes da hora não devolve o álbum ao
    "Em breve".
- A data marcada não aparece em nenhuma página nem API pública, a não ser com
  a contagem ligada.

## [3.4.0] — 2026-11-17

"Mandar suas fotos" leva cada pessoa direto à pasta certa do Drive.

### Novo

- **Seletor de envio no álbum:** o botão **Mandar suas fotos** abre uma janela
  com os eventos, na ordem da linha do tempo. Quando o evento tem mais de uma
  pasta (por ano ou por banda), a janela pergunta qual. Cada opção abre a pasta
  de envio daquele lugar no Google Drive, com a instrução de entrar com a
  conta Google e tocar em **+ → Fazer upload**.
- **Pasta de envio:** é a pasta de crédito cujo nome começa com `!`. No álbum
  da turma, é a `!turma 2026 (adicione suas fotos aqui)`, que o `!` põe no
  topo da lista do Drive.
- **Rota `GET /api/galeria/envio?slug=`:** devolve evento, ano ou banda e o
  link de cada pasta de envio. Vale só para álbum público por capítulos;
  antes do lançamento, só para o dono.
- **Evento novo entra sozinho:** a lista fica guardada 6 horas, mas é refeita
  na hora quando muda a lista de eventos. O passo a passo está em
  `docs/ALBUM.md`, "Adicionar um evento".

### Mudou

- **A dica embaixo dos botões:** passa a ser "Toque em Mandar suas fotos e
  escolha o evento". A dica antiga, da pasta `outros`, continua para os álbuns
  que ainda usam esse nome.
- **Custo:** a busca das pastas não abre as pastas de fotógrafo (as outras
  linhas dos créditos) e para em 40 chamadas ao Drive, abaixo do teto de 50 do
  plano grátis da Cloudflare.
- **CI:** o limite do job "Roteiros no navegador" subiu de 20 para 30 minutos.
  Ele passava com quase 18 e foi cancelado por tempo uma vez.
- **CI:** o roteiro da seleção na galeria não exige mais que os downloads
  cheguem em ordem. O Chromium pode avisá-los fora de ordem, e o teste falhou
  assim no #278 sem nenhum erro no site.

### Corrigido

- **Painel:** faltava o interruptor **Destaque máximo no site**. O servidor já
  gravava o campo desde a 3.3.0, mas não havia como ligá-lo pelo painel.

Sem JavaScript, ou se a lista não carregar, o botão continua abrindo a pasta
do álbum.

## [3.3.1] — 2026-11-17

Documentos de LGPD atualizados para a busca pelo rosto e o Pix. Nada muda no
funcionamento do site.

### Mudou

- **RIPD:** risco **R9**, a busca pelo rosto como dado biométrico. Ele registra
  as bases legais, as mitigações e o ponto fraco do índice dos retratados.
  Resíduo médio-alto até haver concordância formal da turma e dos responsáveis.
- **ROPA:** a seção 12 (busca pelo rosto, com a Amazon Rekognition em São Paulo
  como operadora) e a seção 13 (Pix: o site não trata dado de quem doa). A
  Amazon entra no resumo das transferências.

## [3.3.0] — 2026-11-17

Função nova, sem nada para o dono fazer: a **apresentação do álbum**. Um projeto
com "Texto de abertura" ganha uma página especial no índice da galeria por
capítulos; os outros seguem iguais.

### Novo

- **Apresentação do álbum** (`src/ui/album.js`). Quatro estilos de primeira
  tela, escolhidos no painel em **Estilo da abertura**:
  - **Mosaico**, o padrão (o escolhido para o álbum da turma);
  - **Foto em tela cheia**, com as fotos trocando sozinhas;
  - **Álbum de recordação**, com polaroids e título manuscrito;
  - **Linha do tempo**.

  As fotos da abertura são as **Fotos de capa** do projeto, completadas pela
  capa de cada evento. Em todos os estilos:
  - a **linha do tempo** dos eventos, com o período de cada um ("mai – jun
    2026", "2024 – 2026") pelas datas de captura e em ordem de data;
  - **Quem fotografou**, com quantas fotos cada pessoa tem no álbum;
  - o **Recado final**, um campo novo no projeto.

  O visual é escuro, com o amarelo e o azul do Colégio Santa Cruz (#F9DE4B e
  #243580). Títulos e textos usam **Open Sans** e as legendas das polaroids
  usam **Caveat**, servidas pelo próprio site e só nesta página. As fontes
  oficiais do colégio (Xenois Sans Pro e Visby Round CF) são comerciais e com
  licença da escola. A Open Sans é a fonte reserva do próprio site do colégio
  e, medida letra por letra, a livre mais parecida com a Xenois.
- **entrenos2026.com como endereço principal do álbum.** O canonical, o
  cartão de link e o QR code do álbum usam o domínio. O robots.txt do
  entrenos2026.com anuncia o sitemap do álbum, e os sitemaps do
  fotos.lucafchala.com deixam essa galeria de fora (a página do projeto
  continua lá).
- **Dica de envio:** quando os créditos têm a pasta `outros`, a abertura diz
  "Para mandar fotos: abra o evento e a pasta outros". É o caso do álbum da
  turma, com a pasta do Drive em somente leitura e só as `outros` abertas.
- **Pré-lançamento.** Um álbum só aparece para o público quando é
  **lançado**: fica fora do "Em breve" e marcado como visível. Antes disso:
  - o domínio mostra "em breve";
  - o destaque do site não aparece;
  - só o dono, logado, vê a galeria e testa a busca pelo rosto.

  O indexador lê o álbum ainda fechado com um token só dele (secret
  `ROSTO_INDEXADOR_TOKEN`, no Worker e no GitHub).
- **Destaque máximo no site** (opção do projeto): a faixa azul no topo da home
  e das páginas de projeto, o cartão grande no começo da home e o popup da
  primeira visita. Tudo só depois do lançamento.
- **Aviso do lançamento nos outros sites.** `fotos.lucafchala.com/destaque.js`
  (uma linha de script em cada site) desenha a mesma faixa, isolada do CSS do
  site, com os dados de `/api/destaque` (CORS aberto). Antes do lançamento,
  não desenha nada.
- **Apoie o projeto (Pix).** Com chave, nome e cidade no projeto, a página do
  álbum ganha uma seção discreta no fim, com QR code e "Pix copia e cola"
  (BR Code estático, sem valor fixo e sem taxa). O código é conferido contra o
  exemplo do manual do Banco Central. O dinheiro vai direto do banco de quem
  doa para o dono, e o site não fica sabendo quem doou. A chave aparece na
  página, então CPF não é aceito; o painel recomenda a chave aleatória.
- **Favicon e cartão de link do entrenos2026.com**: "EN" no azul da escola e um
  cartão 1200×630, sem foto de ninguém.
- **"Em breve" com o azul e o amarelo da escola**, "Turma 2026 · Colégio
  Santa Cruz" e "Fotos de Luca F. Chala e Mag".
- **Busca pelo rosto mais certeira.**
  - **Busca em duas etapas:** as fotos em que a pessoa aparece com
    semelhança de 98% ou mais procuram os rostos parecidos com elas. Isso
    acha a mesma pessoa de lado, de longe ou com pouca luz.
  - **Fotos de grupo:** o indexador usa a foto com 2400 px e até 100 rostos
    por foto.
  - **Muita gente buscando ao mesmo tempo:** a página espera e tenta de novo
    sozinha, até 3 vezes.
  - **Uma chamada paga a menos por busca:** enquanto ninguém saiu da busca
    no álbum, a coleção de quem saiu não é consultada.

### Corrigido

- Com menos de 3 fotos de capa escolhidas, a abertura ficava sem mosaico.
  Agora as capas dos eventos completam.

## [3.2.0] — 2026-11-17

Função nova, **desligada até o dono ligar**: a busca pelo rosto. Nada muda no
site sem as chaves da AWS no Worker; com elas, só nos projetos marcados. Passo a
passo, custos e LGPD em `docs/ROSTO.md`.

### Novo

- **Busca pelo rosto** (fecha #273). Opção do projeto "Busca pelo rosto": o
  índice da galeria por capítulos ganha o botão **Procurar meu rosto**. O
  visitante marca que concorda, tira uma selfie (reduzida no aparelho para
  640 px) e vê as fotos em que provavelmente aparece, da mais parecida para a
  menos parecida, cada uma abrindo no capítulo dela. A comparação é feita pela
  **Amazon Rekognition em São Paulo**; a selfie não é guardada. Só em álbum
  público, com Turnstile, token do formulário, teto por IP e teto de custo do
  site inteiro.
- **"Não quero aparecer na busca".** Pelo mesmo botão, a pessoa envia uma
  selfie e sai da busca: os rostos parecidos saem do índice, e as fotos novas
  também não a mostram.
- **Indexador** (`scripts/rosto-indexa.mjs`, workflow `rosto` a cada 30 min):
  lê as páginas públicas do álbum e mantém o índice igual ao que o visitante
  vê, sem foto oculta e sem vídeo. Só roda com a variável `ROSTO_SLUGS`.
- **Política de privacidade** (6 de novembro de 2026): seção 3.1 "Busca pelo
  rosto", a Amazon Web Services entre os operadores e os prazos do índice.

## [3.1.0] — 2026-11-06

Função nova para o dono e para o visitante, mais **duas tabelas novas no D1**
(`galeria_snapshot` e `galeria_apagadas`, migrações `0003` e `0004`, aplicadas
pelo deploy) e **Termos e Privacidade 2026-11-06**: a pasta do Drive de um
projeto pode ser colaborativa, e o "Pedir remoção" passou a depender da
decisão do dono.

### Novo

- **Pasta do Drive colaborativa.** Qualquer pessoa com o link envia fotos
  (e também pode apagar): continue com "Qualquer pessoa com o link: Editor".
  As defesas são as abaixo; o porquê está em `RETOMADA.md` §5.20.
- **Créditos por pasta de autor.** Campo "Créditos por pasta" (`pasta = Nome`,
  até 20 linhas, e-mail opcional que nunca sai do servidor): "Fotos: Ana e
  Bruno", filtro por fotógrafo, "Foto: Nome" no visualizador e JSON-LD por
  autor. A linha `* = Nome` define o autor das fotos que não estão em pasta de
  autor.
- **Aviso por e-mail ao autor** quando chega um pedido de remoção de foto
  dele, quando o dono decide e quando oculta ou devolve a foto (nunca o e-mail
  nem a mensagem de quem pediu; um aviso por foto e tipo a cada 24 h, teto de
  20/dia).
- **Galeria por capítulos.** Opção do projeto: `/galeria/<projeto>` vira um
  índice de cartões (um por subpasta de primeiro nível) e cada capítulo abre
  em `/galeria/<projeto>/<capítulo>`. Contadores, sitemap, download, pedido de
  remoção e aviso ao autor são por capítulo; capítulo vazio some do índice.
  Cartão de link (Open Graph) por capítulo e no índice, com capa e contagem; em
  álbum de família ou privado o cartão sai genérico.
- **Todas as mídias da pasta.** Vídeos (com a duração), Live Photos (o vídeo
  curto de mesmo nome vira parte da foto) e fotos HEIC/HEIF do iPhone entram
  na galeria. O vídeo abre como fachada ("Tocar"): nada do Google carrega
  antes do toque, e a CSP libera o player do Drive só em página com vídeo.
  Download do vídeo em fluxo, nos bytes originais.
- **Nomes amigáveis nos downloads** (opcional, desligado): só o nome do
  arquivo baixado muda (`<Título> - <Seção> - <Autor> - <data>`), nunca o
  conteúdo.
- **Atualização automática com período** (10 min, 1 h, 6 h ou 24 h) e a
  **foto durável da lista** no D1. Desligada, a galeria mostra a última lista
  até o dono tocar em "Atualizar agora": é a moderação de uma pasta
  colaborativa.
- **Aviso de fotos apagadas do Drive** (e-mail-resumo ao dono, cópia ao autor)
  e "Fotos apagadas recentemente" no painel (30 dias).
- **Fotos novas desde a última visita** (fecha #250): marca "nova", chip "Só
  as novas" e "N novas" no cartão do capítulo. A última visita fica só no
  `localStorage` do visitante; nada vai ao servidor e não há cookie novo.
- **QR code da galeria no painel** (fecha #251): no menu "⋯" do projeto, com o
  link do índice ou de cada capítulo, **Baixar PNG** e **Baixar SVG** em alta
  resolução, com o título embaixo.
- **Aba Galeria nas métricas**: aberturas por dia, fotos baixadas (redes e
  tamanho máximo), baixadas por abertura, comparação com o período anterior,
  ranking por capítulo e CSV.
- **Domínio próprio do álbum.** `entrenos2026.com` abre direto na galeria do
  álbum da Turma 2026 (projeto `entrenos2026`); `www.` vai para o domínio sem
  `www.`, o painel volta para `fotos.lucafchala.com` e o resto do site responde
  igual. Enquanto o projeto não existe (ou está oculto), a raiz mostra uma
  página "em breve" em vez de um 404. O domínio é ligado ao Worker no painel da
  Cloudflare (Custom Domain) e precisa estar também no widget do Turnstile.
- **Abertura do álbum.** Campo "Texto de abertura do álbum" no projeto: o
  índice da galeria por capítulos ganha mosaico com as capas dos eventos,
  título grande, o texto, os números do álbum (eventos, fotos e autores) e os
  botões **Ver os eventos** e **Mandar suas fotos** (só em álbum público).
  Vazio, o índice continua como antes.

### Mudou

- **"Pedir remoção" é só por aprovação.** O pedido vai ao painel e por e-mail
  ao dono; a foto **continua na galeria até ele decidir**. "Remover da
  galeria" esconde a foto e avisa quem pediu e o autor; "Manter na galeria"
  avisa os dois. "Responsável por um menor" tem prioridade. Saem os tetos de
  ocultação por IP e por álbum; ficam os limites por IP (30 por dia no painel,
  até 200 só por e-mail, depois uma página amigável).
- **Pico de acessos.** Lista vencida servida na hora e relida por um só;
  download com fila no navegador ("Na fila... tentando de novo"), botão
  "Baixar o evento inteiro (Google Drive)" por capítulo e limites por IP em
  degraus.
- **Termos e Privacidade (2026-11-06)**: vários autores, álbum colaborativo,
  nomes amigáveis, pedido de remoção por aprovação, dados lidos do Drive,
  contagem por capítulo, `localStorage`, as novas tabelas, o player do Drive
  como terceiro depois do toque. ROPA, retenção, checklist e transferência
  internacional acompanham.
- **Orçamento de subrequisições**: tetos de páginas da listagem menores
  (26, 6 e 18) para dar folga à detecção de fotos apagadas e ao D1.
- Sai o popup "Nova galeria de fotos" da página do evento.

### Corrigido

- A capa do cartão de capítulo no índice da galeria esticava para 320 px de
  altura em tela estreita; agora segue a proporção 3:2.

- O teste de CPU da página de 6000 itens compara com uma carga de referência
  medida junto (razão), em vez de um teto absoluto que oscilava sob carga.
- README e TODO sem o fluxo antigo de "ocultar na hora" e sem "nome e bytes
  exatos" para o arquivo baixado.
- **README novo**, curto, com o que o site faz para o visitante e para o dono;
  a referência técnica completa passa a `docs/REFERENCIA.md`.
- Dependências de desenvolvimento: eslint 10.14.0, `@cloudflare/workers-types`
  5.20261102.1 e wrangler 4.156.2 (Dependabot #261, #262, #263).

## [3.0.0] — 2026-11-06

**Maior** porque muda o que o visitante aceita (Termos e Privacidade
2026-10-29) e o formato do backup (v3).

### Novo

- **Galerias dos álbuns públicos no Google.** `/galeria/<slug>` de álbum
  público sai com `index, follow`; família, privado, "Em breve", não
  listado, prévia de PR e a visão do dono continuam `noindex`. As galerias
  entram no `/sitemap.xml`, e o `/sitemap-galerias.xml` aponta um sitemap
  de imagens por galeria (até 1000 fotos, com `lastmod`). Título "Fotos de
  <evento> — <data>", canonical, JSON-LD `ImageGallery` ligado ao `Person`,
  `og:image` da capa e alt "<evento> — foto i de n". Downloads fora dos
  buscadores (`Disallow` no `robots.txt`, `X-Robots-Tag: noindex`,
  `rel="nofollow"`); `ai-train=no` mantido. Foto oculta sai do HTML e do
  sitemap em até 2 minutos (o prazo de qualquer mudança do painel); para
  tirar do Google com urgência, Search Console →
  Remoções (docs/RELEASE.md).
- **Download do arquivo exato.** "Tamanho máximo" entrega o original do
  Drive, byte a byte, com o nome exato (sem o prefixo do projeto). "Para
  redes" entrega, também sem alterar, o arquivo correspondente da pasta "Para
  o Instagram" do projeto; foto sem versão lá não oferece "para redes". Nada
  é redimensionado no download.
- **Salvar por aparelho.** Android e computador baixam o arquivo direto, sem
  a folha de compartilhar. No iPhone e no iPad, "Salvar no Fotos" abre a
  folha do sistema com o arquivo exato ("Salvar imagem" põe direto no app
  Fotos), e "Baixar arquivo" salva no app Arquivos.
- **Compartilhar as favoritas** (#213). Com o filtro "Favoritas", o botão
  "Compartilhar as favoritas" gera um link `#sel=…` que abre a galeria só
  com essas fotos ("Seleção recebida", com "Guardar nas minhas favoritas").
  Nada gravado no servidor; até 300 fotos; família e privado continuam
  pedindo o passe.
- **Galeria nas métricas do painel.** Aberturas da galeria (uma por hora por
  navegador; o dono não conta) e fotos baixadas por versão, por dia: linha
  da galeria no gráfico de acessos, bloco "Fotos baixadas na galeria",
  cartões, ranking, tabelas e CSVs. A taxa de abertura passa a ser (Drive ou
  galeria) ÷ visitas.
- **Backup v3 com o registro de consentimento.** A tabela
  `image_use_consent` entra no backup em formato compacto (até as 1500
  linhas mais recentes; acima disso o arquivo diz que é parcial, e o
  `wrangler d1 export` é o caminho completo — docs/RELEASE.md). A
  restauração só acrescenta (`INSERT OR IGNORE`), valida cada linha e é
  pulada na prévia. Backups v1 e v2 restauram como antes. O arquivo de
  backup passa a ter IP: ROPA e política de retenção atualizadas.
- **Declaração de acessibilidade** publicada em
  `/legal/declaracao-de-acessibilidade`.
- **"Pedir remoção desta foto" na galeria.** Cada foto do visualizador
  tem, sob a legenda, o link discreto "Pedir remoção" (só para visitantes).
  Abre um diálogo com a miniatura, e-mail, motivo (sou eu / menor de idade /
  outro) e mensagem opcional, com Turnstile carregado só nesse momento. O
  `POST /api/galeria/remocao` registra o pedido no painel (com e-mails, e
  prioridade para menor) e **oculta a foto na hora** em `fotosOcultas` e em
  `ocultasPendentes`. Tetos: 5 ocultações por IP/dia e 20 por álbum/dia
  (acima disso o pedido é registrado e avisado, mas a foto não é ocultada), e
  10 pedidos por IP/dia. No painel, o pedido mostra a miniatura e o álbum,
  com "Manter oculta" e "Devolver à galeria"; o dono vê o selo "Oculta a
  pedido". Custo: 1 escrita de KV no evento mais 2 do pedido.

### Mudou

- **Termos e Privacidade 2026-10-29.** A galeria dos projetos públicos abre
  sem aceite; as galerias públicas podem aparecer em buscadores; cookies
  `gv_…` e `galeria` listados; cópia do registro de aceite no backup. Os
  textos legais valem sem revisão jurídica, por decisão do responsável
  (#125 fechada).
- **Capas responsivas** (#141). Carrossel, visualizador e pré-carga pedem
  800, 1200 ou 1600 px conforme os pixels físicos da tela, em vez de sempre
  1600.
- **Turnstile só na hora.** Na página do projeto ele carrega na primeira
  interação ou ao abrir o portão. Lighthouse celular (cópia local do
  `/ecp125`): desempenho 82–86 → 95–99, TBT 470–620 → 116–250 ms.
- **Galeria mais leve na primeira tela**: só as fotos da primeira tela
  carregam de imediato, escada da grade de 100 em 100 px até 800, CSS do
  visualizador fora do `<head>`, coração em CSS. Lighthouse celular local:
  SEO 50 → 92, desempenho 72–80 → 84–90.
- **`scripts/smoke.sh`** reprova HSTS abaixo de 1 ano (a borda da Cloudflare
  respondia 180 dias no domínio próprio — #257).

- **Limite por IP no download da galeria.** Cada IP tem um balde de fichas
  (6 mil de rajada, 20 mil por hora: um Wi-Fi de evento com 750 pessoas e
  ~20 fotos cada cabe com folga); esgotado, responde 429 com `Retry-After` e
  a galeria mostra a espera em vez de repetir. O dono não passa pelo balde.
- **Robôs conhecidos fora da contagem.** Visitas do projeto e aberturas da
  galeria ignoram o que o Cloudflare marca como robô verificado e uma lista
  curta de User-Agents (Googlebot, Bingbot, prévias de link...). Os números
  do painel ainda podem incluir robôs desconhecidos.
- **Taxa de abertura limitada a 100%**, em cartões, ranking e tabela:
  "aberturas (Drive ou galeria) ÷ visitas, limitado a 100%" (quem chega à
  galeria pelo Google não passa pela página do projeto).

### Corrigido

- **CLS da página do projeto** (0,334 no PageSpeed): a capa e o carrossel
  reservam uma caixa 3:2 antes de a foto chegar, com a foto inteira dentro.
- **Corrida do portão**: abri-lo antes de o script do Turnstile terminar
  caía no caminho sem JavaScript.
- **Testes instáveis** do portão do Drive e do login, que dependiam do
  relógio real sob carga.
- **Compartilhar e a segunda leitura do iPhone não contam como download**
  (`?c=0`, só leitura; o arquivo servido é o mesmo). "Salvar no Fotos"
  recusado pelo sistema mantém a folha aberta com a mensagem.
- **Lista "para redes" não confunde tetos**: o cache da listagem leva o teto
  de páginas na chave; pasta do Instagram igual à da galeria vale como "sem
  pasta do Instagram". O casamento de nomes (6 mil fotos) fica em cache.
- **Restaurar backup**: o consentimento é restaurado antes dos pedidos de
  remoção, e uma seção que falha não esconde as outras.

## [2.2.1] — 2026-11-06

### Mudou

- **Dependências de desenvolvimento** atualizadas num PR só (juntando os PRs
  do Dependabot #228, #237, #238, #240 e #243): `eslint` 10.13.0, `wrangler`
  4.152.0, `@cloudflare/workers-types` 5.20261026.1, `playwright-core`
  1.64.1 (Chromium 156 nos roteiros) e `@cloudflare/vitest-pool-workers`
  0.23.0. Nada muda no que vai ao ar além do bundle gerado pelo `wrangler`
  novo. O `vitest-pool-workers` avisa que passou a se chamar
  `@cloudflare/vitest-plugin`; a troca fica para o #180.

## [2.2.0] — 2026-11-06

### Novo

- **Ocultar uma foto da galeria.** O dono abre a foto na galeria e toca no
  olho ("Ocultar dos visitantes"): a foto some para o público em até 2 min —
  o visitante recebe a lista já sem ela, e o download dela vira 404. O dono
  continua vendo, apagada e com o selo "Oculta", e toca de novo para mostrar.
  É o caminho de um pedido de remoção (LGPD) enquanto a foto não sai do
  Drive; o texto dos pedidos no painel diz isso. Até 500 por projeto, uma
  escrita de KV por clique.
- **Downloads da galeria contados por versão.** Cada foto baixada por
  visitante soma em "para redes" ou "tamanho máximo" (Durable Object, nunca
  KV por visitante). O painel mostra a coluna "Galeria ↓" nas métricas, e o
  CSV ganhou `baixarRedes` e `baixarMax`.

### Mudou

- **Documentação** deixa de chamar a galeria de "prévia só do dono": diz quem
  vê (álbum público, todos; família e privado, com o passe; "Em breve",
  ninguém).

## [2.1.1] — 29/10/2026

### Mudou

- **Cabeçalho da galeria no celular.** O botão Compartilhar vira só o ícone
  em telas estreitas (o nome continua para leitor de tela), e os quatro
  botões cabem numa linha: as fotos sobem na tela. Acima do título, um link
  "‹ Página do projeto" para o visitante voltar ao álbum — antes só o dono
  tinha esse caminho, na faixa do painel.
- **Selo "Novidade" do popup** com um ícone desenhado no lugar do emoji ✨,
  que aparecia como um quadrado em aparelhos sem fonte de emoji.

### Corrigido

- **Roteiro de navegador da prévia** (`npm run verifica:previa`) voltou a
  passar: o popup da nova galeria cobria a faixa da prévia e o clique
  esperava 30 s. O roteiro entra como quem já viu o popup, e o popup ganhou
  roteiro próprio em `scripts/verifica-evento.mjs` (abre centralizado, não
  fecha durante a contagem, fecha depois e não volta; "Abrir no Drive" fecha
  na hora e abre o portão).

## [2.1.0] — 29/10/2026

### Novo

- **Galeria própria aberta aos álbuns públicos** (#244). `/galeria/<slug>` de
  um álbum público abre para qualquer visitante, sem login e sem o portão do
  Drive; nos álbuns de **família e privados**, só com o **passe "galeria"** —
  um cookie assinado de 12 h, preso ao caminho `/galeria/<slug>`, que o
  portão do Drive emite depois da declaração de acesso. Álbuns "Em breve"
  continuam fechados (o mesmo 404).
- **Popup "Nova galeria de fotos"** na página do álbum público. Aparece uma
  vez por visitante, centralizado, não fecha nos primeiros 4 segundos, lista
  as funções e mantém o link de texto para o Drive.
- **Ícone de bug no cabeçalho da galeria**, que leva ao formulário de suporte
  (`/suporte`).
- **Botão Compartilhar no topo da galeria.** Compartilha a página do projeto
  (com capa e resumo nas redes); no celular abre o menu do aparelho, no
  computador copia o link.

### Mudou

- **Página do álbum público: a galeria é o caminho principal.** O botão
  principal e o botão fixo viram "Ver e baixar as fotos" e levam direto à
  galeria, com instruções; o Google Drive vira opção secundária ("Prefere o
  Google Drive? Abrir no Drive").
- **A galeria deixa de falar em "prévia".** O título não diz mais; a faixa do
  dono (atalhos do painel e "Atualizar lista") só aparece para o dono logado;
  o `?atualizar` só relê o Drive para ele; e o aviso "A pasta também tem N
  vídeos" saiu.
- **Fotos maiores no celular.** A altura-alvo da linha da grade sobe de 118
  para 300 px (foto deitada ocupa a largura toda; em pé, duas por linha), e as
  miniaturas vão até 1600 px de largura para não borrar em tela densa.
- **Popup com ícones**: um ícone por função, animação de entrada e o botão
  "Ver a nova galeria →".

### A rever

- **Galeria dos álbuns públicos sem registro de consentimento nem Turnstile.**
  Decisão do dono, para reavaliar — já anotada no ROPA.

## [2.0.0] — 29/10/2026

> Publicada em 29/10/2026 (PR #236).

### Novo

- **Beacon de performance com INP, CLS e erros de JavaScript.** O beacon
  amostrado de `/api/perf` passa a medir interação (INP) e estabilidade
  visual (CLS) e a relatar até 3 erros de JS por visita (`error` e
  `unhandledrejection`), com mensagem de no máximo 200 caracteres e sem URL,
  e-mail nem token. Segue anônimo (sem cookie) e **sem escrita em KV**: tudo
  vai para o log (`wrangler tail`) e, se existir, para o Analytics Engine, com
  teto de 120 erros por minuto por isolate.
- **"Sair dos outros aparelhos"** em Ajustes → Conta. Encerra a sessão do painel
  em todos os aparelhos menos o atual (`POST /api/sessions/revoke-others`); em
  outro lugar pode levar até 30 s.
- **Lembrete de backup** em Ajustes → Dados: "Último backup: hoje / ontem / há N
  dias", que vira aviso se o backup nunca foi baixado ou tem mais de 30 dias.
  Nova chave KV `backup:ultimo`, gravada pelo `GET /api/backup` (o `HEAD` não
  conta).
- **Galeria própria, em prévia só do dono** (#235). As fotos da pasta do Drive
  de cada projeto dentro do site, em `/galeria/<slug>`: grade justificada na
  proporção real, visualizador na resolução física da tela, zoom que busca
  degraus maiores até o original, downloads "para redes" (2048 px) e "tamanho
  máximo" (o original, pela Drive API, com a chave só no servidor), seleção de
  várias fotos e "Salvar na galeria" no celular. Para qualquer outra pessoa,
  a rota é o mesmo 404 de uma rota inexistente. Precisa do secret
  `GOOGLE_DRIVE_API_KEY` (passo a passo no README, "Galeria própria").
- **Painel em blocos** (#220). Uma navegação só — barra lateral no computador,
  barra de baixo no celular —, card de evento com o estado escrito em selos e
  um menu "⋯", formulário em seis blocos recolhíveis com resumo, Ajustes em
  grupos (Site, Dados, Conta, Sobre) com as ações sensíveis marcadas.
  Referência completa em [`docs/PAINEL.md`](./docs/PAINEL.md).
- **Métricas com gráfico** (#215). Contagem por dia (no mesmo Durable Object,
  na mesma gravação do total — nenhuma chamada a mais por visita), gráfico de
  visitas × aberturas do Drive com a cruz que mostra o dia (mouse, toque e
  teclado), tabela e CSV da série, comparação com o período anterior, média
  por dia da semana, os **modos do portão** (verificação automática, código
  por e-mail, sem JavaScript) e cada projeto com a sua curva. Filtro de 7, 30
  ou 90 dias e por projeto.
- **Prévia de cada PR** (Cloudflare Worker Previews). Um site de teste por PR,
  com o mesmo código e configuração de produção e **dados próprios**, faixa
  "PRÉVIA" e e-mails com "[PRÉVIA]" no assunto. Ligar exige três passos no
  painel da Cloudflare — README, "Prévia de PR". Os segredos das prévias
  moram no build (`PREVIA_*`) e o `npm run previa` os leva a cada prévia a
  cada push: a configuração base da Cloudflare só vale na criação de cada uma.
- **Menu "Testes" na faixa da prévia**, para ver cada salvaguarda funcionar
  sem esperar ela acontecer. *Simulações*, só no navegador de quem liga: o
  Turnstile (passa, caixa, bloqueia, servidor recusa, script bloqueado), o
  e-mail (**tudo para o dono** — testar com endereço inventado sem escrever
  para ninguém —, envio que falha, sem e-mail), o **portão do Drive lotado**
  (a espera "muita gente acessando agora" e o código por e-mail no fim), o
  banco fora (KV que não lê ou não grava, D1 do consentimento), a chave do
  Drive da galeria e a rede lenta. *Ações*, com o painel aberto: gerar 90 dias
  de **métricas de exemplo**, apagá-las, zerar os limites do aparelho. Do
  roteador para dentro, o código é o de produção.
- **Versão do site** à vista no painel, com o resumo do que esta versão trouxe.

### Melhorado e corrigido

- **Um handler que rejeita agora vira 500 e alerta.** Em `worker.fetch`, as rotas
  devolviam `handleX(...)` dentro do `try/catch` sem `await`: a rejeição de um
  handler assíncrono (por exemplo, o KV recusando a leitura em `GET /api/backup`)
  escapava do catch-all, sem página 500 e sem o e-mail de `sendErrorAlert`.
- **Segurança da prévia de PR.** Restaurar um backup numa prévia (pública, com o
  Turnstile de teste) entregaria o link real do Drive dos álbuns `private` e
  `family` a quem chamasse `POST /api/drive-link`. Agora, na prévia, o restore
  troca esses links por um falso.
- **Dica sob "Visível na galeria" (#128).** "Oculto" quer dizer não listado: some
  da página inicial, mas quem tem o link ainda abre.
- **Contraste AA em todo texto do painel.** O cinza apagado era `#555` (2,5:1
  sobre os blocos) e virou `#8a8a8a` (5,3:1): datas, dicas e rótulos ficam
  legíveis no celular, na rua. Abaixo de 4,5:1 também estavam os selos
  "Atrasado" (3,4:1) e "Arquivado" (3:1), o texto dos botões de excluir
  (3,4:1), as dicas "(opcional)" dos rótulos (2,5:1) e — justo a linha que o
  dono precisa ler — a falha de envio de e-mail num pedido de remoção (3,2:1).
  Há teste que calcula o contraste das próprias cores da página, o de cada
  selo sobre o card, e que proíbe cor de texto escrita à mão em linha.
- **Foco visível em tudo que recebe foco.** Campo de texto, seletor e caixa
  de texto ganham o mesmo contorno dourado de 2 px dos botões; antes só a
  borda escurecia (1,7:1 sobre o fundo — quem navega pelo teclado não via onde
  estava). Os três toggles do formulário não mostravam foco nenhum (o
  checkbox é invisível; agora o contorno vai no trilho); o contorno dos chips
  de filtro e dos atalhos do formulário era cortado pela faixa que rola, e o
  do campo da URL, pela caixa do prefixo. O gráfico de acessos em foco também
  (o anel cinza tinha 2,1:1).
- **O selo de Pedidos sumia de verdade com zero pendentes.** Ele era escondido
  com o atributo `hidden`, mas a classe dele tinha `display: inline-flex`, que
  vence o `hidden`: sem pedido nenhum, aparecia um círculo vermelho vazio ao
  lado de "Pedidos" — o estado normal do painel. Agora `hidden` esconde sempre,
  em toda a página.
- **"Sem categoria" tira a categoria de um evento.** O servidor recusava o
  vazio e mantinha a categoria antiga; só a seleção em massa conseguia limpar.
- **"Ocultar/Mostrar" não desfaz mais o que outro aparelho editou.** Mandava o
  evento inteiro como a página o conhecia ao abrir; agora manda só a
  visibilidade, como o "Destacar".
- **O formulário percebe mais alterações.** Num evento novo, digitar só a URL
  e fechar não perguntava antes de descartar (e o rascunho de sessão expirada
  voltava sem a URL); e o resumo do bloco recolhido ("2 capas") não acompanhava
  adicionar, remover ou colar fotos.
- **A aba ativa fica branca no celular.** A aba recém-tocada fica "em hover" no
  toque, e a cor do hover apagava a da ativa: só o ícone dourado dizia onde se
  estava.
- **A folha de "Novo evento" não rouba mais o foco.** Ela põe o cursor na URL
  100 ms depois de abrir — e, se nesse meio-tempo a pessoa já tinha tocado
  noutro campo, o que ela digitava ia parar na URL. Agora só põe se ninguém
  estiver num campo da folha.
- **Celular**: campos de 16 px (o iPhone não dá zoom ao tocar), alvos de toque
  de 44 px — agora também a busca, os filtros e o seletor de projeto das
  Métricas, que tinham 41–43 px, os botões das confirmações e o "Adicionar
  foto", que tinham 35–40, o × de excluir categoria, que tinha 20, e as caixas
  do "Selecionar vários" e os toggles —, os itens do menu "⋯" com 48 px na folha
  de baixo (uma regra de toque posterior os baixava para 44), e um bloco de
  Ajustes 25 px largo demais que fazia o celular afastar a página inteira.
- **Leitor de tela**: os avisos do painel são anunciados (o toast virou região
  viva) e quebram linha em vez de sair pelas bordas; com uma folha ou uma
  confirmação aberta, a página atrás fica inerte (nem o foco nem o leitor
  escapam para lá); e todo campo tem nome — o "Quando o aviso some", a caixa de
  colar links e as linhas de URL das fotos só tinham o texto de exemplo.
- **A lista de projetos conta certo.** "1 evento ativos" virou "1 evento
  ativo"; com uma categoria escolhida, "Todos" contava os eventos do site
  inteiro, não os da lista; e uma categoria sem eventos dizia "Nenhum evento
  ainda. Toque em Novo evento…" — agora diz a combinação de filtros.
- **Sessão expirada no meio de uma edição.** O painel já guardava um rascunho
  e voltava ao login, mas o navegador perguntava "Sair do site? As alterações
  podem não ser salvas" — falso, e quem respondia "Ficar" seguia numa página
  sem sessão, onde cada ação perguntava de novo. Agora vai direto, e entrar de
  novo devolve a edição.
- **"Novas fotos": religar reinicia o contador**, como a dica do campo
  promete. Desligar e ligar de novo na mesma edição mantinha a hora antiga (era
  preciso salvar desligado no meio); agora reinicia — e conta como alteração,
  então fechar sem salvar pergunta antes de descartar.
- **Esvaziar as fotos de capa tira a capa.** A primeira foto antiga continuava
  no card da galeria e no topo da página do projeto — uma foto retirada por um
  pedido de remoção seguia no ar.
- **"Painel temporariamente indisponível" legível no celular.** As duas
  páginas curtas do painel (KV fora, painel não configurado) eram um parágrafo
  solto, sem `viewport`: o celular as desenhava em 980 px e o texto saía
  minúsculo — justo quando o dono abre o painel pelo celular para entender o
  que caiu. O `verifica:previa` pegou.
- **Pedidos de remoção, um por chave** (#198). Eram um array único, regravado
  inteiro por cinco caminhos: dois pedidos no mesmo instante, ou um pedido
  chegando durante um "resolver", e um deles sumia do painel (o e-mail ao dono
  sempre saiu). Agora cada pedido tem a sua chave e nada regrava o que não é
  seu. O array antigo é migrado pelo cron diário, sem perda — até lá o painel
  lê os dois. A lista lê em lotes de 100 (uma operação do KV por lote).
- **O "e-mail enviado" do pedido de remoção** chega ao registro do painel. O
  envio grava o pedido e, depois dos e-mails, grava de novo a mesma chave com
  o resultado — mas o KV recusa a segunda escrita na mesma chave dentro de um
  segundo, e os e-mails costumam voltar antes disso. O carimbo agora espera a
  janela (a resposta do formulário demora até ~1 s a mais).
- **Um defeito que só existia no bundle de produção**: o deploy empacota com
  esbuild + `keepNames`, que embrulha função nomeada em `__name()` — e o card
  do painel, levado ao navegador por `toString()`, quebraria no primeiro
  redesenho. A suíte passava (ela roda o fonte cru); o teste novo aplica a
  mesma transformação do deploy.
- **CodeQL**: o teste da galeria deixou de tirar `<script>` com regex (as duas
  falhas que o CodeQL apontou); o ajudante novo anda como o tokenizador.

- **Salvar um evento diz quando o site mostra a mudança.** O aviso dizia só
  "Evento adicionado!"; agora diz "O site mostra em até 1 min" — 30 s do cache
  do site, mais até 30 s para a Cloudflare espalhar a mudança. O selo da agenda
  diz o mesmo.
- **Baixar o backup com a sessão expirada leva ao login.** O download era um
  link, e o navegador mostrava o JSON do erro; agora é um pedido comum, e o 401
  vai ao login, como no resto do painel.
- **A seleção em massa só tem o que está à vista.** Um filtro que escondia um
  card o deixava na seleção, e a confirmação contava também os escondidos: a
  conta podia dizer 5 com um só card na tela.
- **Celular: a barra do "Selecionar vários" cabe na tela.** Os pares de
  categoria e de acesso empilham; o "Aplicar acesso" saía pela direita, numa
  barra de 398 px num aparelho de 390.
- **Ajustes com texto não salvo pergunta antes de sair** — a senha nova, a
  categoria nova, o selo e o arquivo do restaurar. Antes, só o formulário de
  evento avisava.
- **O "Todos" do "Selecionar vários" acompanha as caixas**: desmarcar um card
  deixava o "Todos" marcado até a lista ser redesenhada.

- **Portão do Drive, quatro acertos.** O texto do código por e-mail não afirma
  mais que ele já foi enviado ("Ao tocar em Enviar código, mandamos…"); o motivo
  do teto de álbuns restritos aparece antes do campo, perto da ação; a janela do
  portão fica acima do aviso de cookies no celular; e o aviso de bloqueador tem
  folga antes do campo de nome.
- **Ícones PNG de verdade.** O `apple-touch-icon` apontava para o SVG, que o iOS
  ignora, e o manifest não tinha PNG. Agora há `/apple-touch-icon.png` (180),
  `/icon-192.png`, `/icon-512.png` e `/icon-512-maskable.png`, gerados por
  `npm run build:icons` (sharp), e toda página liga o manifest. O `/suporte`
  ganhou o canonical que faltava.
- **"Pedir orçamento" (#210).** O botão da página /sobre leva ao /suporte com um
  modelo de mensagem já preenchido (tipo de evento, data, local, pessoas).
- **Contraste AA nas páginas públicas.** Os textos apagados (`text-dim`,
  `text-dim-2`, placeholders) passam de 4,5:1 nos dois temas;
  `tests/contraste-publico.test.js` mede o CSS de cada página.

### Segurança e LGPD

- **A revogação de sessões fecha a janela do cache do KV.** O "Sair dos outros
  aparelhos" — e a troca de senha, que usa a mesma implementação — grava o
  marcador `admin_sessions_corte` (TTL 25 h), que `verifySession` consulta antes
  de renovar o `lastSeen`. Antes, o cache do KV deixava um aparelho revogado
  entrar e a renovação do `lastSeen` ressuscitava a sessão por mais 24 h.
- **CSP estrita aplicada (#126).** Toda página HTML sai com um único cabeçalho
  `Content-Security-Policy`, com `nonce` por resposta e sem `'unsafe-inline'`
  em `script-src` (o `style-src` mantém `'unsafe-inline'`). Violações chegam a
  `/api/csp-report`. Deixou de existir o cabeçalho Report-Only, e os roteiros de
  navegador reprovam qualquer mensagem de CSP no console.
- **Termos 2026-10-18.** O §3 deixa de dizer "acesso restrito a membros da
  família" e "a participantes ou pessoas autorizadas": nos álbuns de família e
  privados o acesso se apoia no consentimento, não em senha. As finalidades não
  mudam (quem aceitou os Termos de 2026-06-18 segue coberto). `TERMS_VERSION`
  sobe, e os novos aceites ficam atrelados ao texto novo.
- **Texto alternativo por foto.** No formulário do projeto, "Descrição das fotos
  (para leitor de tela)": uma linha por foto de capa, na ordem, até 140
  caracteres. A página usa a descrição no carrossel e no visualizador; a foto
  sem descrição segue com o título do projeto.
- **IA e treino.** `robots.txt` e `llms.txt` passam a dizer `ai-train=no` /
  "Training not allowed" em todos os grupos, e os robôs que só treinam (GPTBot,
  ClaudeBot, Google-Extended, CCBot, entre outros) levam `Disallow: /`. Busca e
  resposta de IA continuam permitidas.
- **"Em breve" fora da busca.** A página de um projeto "em breve" manda
  `noindex` e sai do `sitemap.xml` até ser publicada.
- **Cartão de link padrão.** Toda página pública sem foto própria ganha
  `og:image` 1200×630 (`/og-padrao.png`, gerado por `npm run build:icons`).
- **Cron de 5 em 5 minutos só para o Kuma.** O carimbo `cron:last` e as podas
  seguem uma vez por dia, na execução das 03:00 UTC: nenhuma escrita extra no
  KV (288 por dia comeriam quase 30% da cota grátis).
- **Traces a 10%** (`wrangler.toml`), antes do corte do plano grátis de logs em
  1º/12/2026. Os logs seguem em 100%.
- **Álbum de família ou privado: consentimento, não sigilo (#146).** A
  decisão do dono sobre o caminho sem a verificação de segurança (Turnstile
  bloqueado no navegador): ele continua entregando o álbum, mas pede o
  **nome**, para o registro de consentimento não sair anônimo, e cada IP abre
  no máximo **3 álbuns restritos diferentes por dia** por ele — o mesmo
  álbum, quantas vezes precisar, então o público de um evento no Wi-Fi do
  local não esbarra. Passado o teto, a página abre o código por e-mail. As
  declarações foram reescritas para não soarem como senha ("Este é um álbum
  de família: reconheço que as imagens são de uso estritamente particular e
  doméstico."). Com o Turnstile, ou pelo código por e-mail, nada muda.
- **Registro das operações (ROPA)**: §5 cobre a contagem por dia e por modo
  do portão (continua sem dado pessoal); §10, novo, registra o ambiente de
  prévia — com a limitação honesta de que nada lá é podado sozinho.
- **Política de retenção**: série por dia por **400 dias**, podada
  automaticamente; o ambiente de prévia, com limpeza manual.
- **Política de privacidade** atualizada (10/10/2026): a contagem por dia, sem
  identificar ninguém, apagada depois de 400 dias.
- **Pedidos de remoção nunca entram na prévia** ao restaurar um backup: são
  dados de terceiros, e a prévia manda e-mail de verdade.
- **Foto retirada sai também da capa**: esvaziar a lista de fotos de capa de um
  projeto agora apaga a capa gravada (ver "Melhorado e corrigido").
- A contagem do modo de entrada no portão é só um número — sem projeto, IP ou
  identificador.

### Para quem mantém

- `npm run verifica:painel`: o painel logado num Chromium de verdade, contra o
  `src/index.js` de verdade (`scripts/worker-local.mjs`), no iPhone, no
  Android e no computador — 235 checagens em ~45 s, das Métricas com série
  sintética à troca de senha e à sessão que cai no meio de uma edição, com o
  foco (a lista, a folha, as Métricas, Pedidos e Ajustes percorridos pelo
  Tab), os alvos de toque de cada seção, todo `hidden` de fato escondido e o
  que o fluxo grava no KV. Ver `docs/VERIFICACAO.md`.
- O roteiro do painel passou de 211 para 235 checagens, e as escritas no KV por
  aparelho, de 13 para 16 (17 no computador).
- `npm run verifica:previa`: a faixa e o menu "Testes" num Chromium de
  verdade, no celular e no computador — portão lotado de verdade no servidor,
  a saída "Voltar tudo ao normal" com o KV fora, o e-mail desviado para o
  dono, as métricas de exemplo enchendo o gráfico. Os quatro roteiros de
  navegador rodam na CI.
- **Deploy sem o smoke antes da promoção** (#179). O portão que testava a URL
  de preview da versão saiu do `deploy.yml`: a URL nunca veio (`has_preview`
  falso, provável efeito dos Durable Objects) e o passo custava ~60 s e mexia
  na configuração do Worker. Ficam versão sem tráfego, promoção, smoke de
  produção e reversão automática; a verificação anterior ao merge é a prévia
  do PR.
- Testes novos: `tests/metricas.test.js`, `tests/metricas-painel.test.js`,
  `tests/previa.test.js`, `tests/pedidos.test.js`, `tests/painel.test.js`,
  `tests/galeria.test.js`, e a atomicidade da série por dia na suíte
  `workers`.
- Os testes do limite de login rodam com o relógio parado: a janela da rajada
  é fixa e alinhada ao relógio, e uma execução da CI exatamente às 12:30:00
  viu a contagem zerar no meio do teste e falhar sem defeito no código.
- Limpeza: o CSS do desenho antigo que nada mais usava (`.filter-row`,
  `.search-row`, `.info-box` e a segunda regra `.tab-badge`) saiu.
- **Nenhuma migração** de Durable Object nem de D1 nesta versão: o deploy
  segue o caminho normal (versão sem tráfego → promoção → smoke de produção,
  com reversão automática se reprovar).
