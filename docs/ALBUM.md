# Apresentação de álbum, lançamento e destaque

Este guia cobre o álbum com página especial (o da Turma 2026, em `entrenos2026.com`): como funciona, como lançar e o que ainda falta. Existe desde a 3.3.0 e foi crescendo até a 6.0.x (o que mudou em cada versão está no `CHANGELOG.md`); o código está em `src/ui/album.js`, `src/ui/destaque.js`, `src/ui/em-breve.js` e `src/pix.js`. A busca pelo rosto tem guia próprio, em [`ROSTO.md`](./ROSTO.md).

## O que o álbum tem

Com **Texto de abertura** preenchido, o índice da galeria por capítulos (`/galeria/<slug>`) vira a página especial do álbum. Sem o texto, fica o índice simples de sempre.

| Peça | De onde vem |
|---|---|
| Primeira tela | **Estilo da abertura**: mosaico (padrão), tela cheia, recordação ou linha do tempo |
| Fotos da abertura | **Fotos de capa** do projeto, completadas pela capa de cada evento |
| Selo acima do título | `DOMINIOS_DE_ALBUM[...].linha` ("Turma 2026 · Colégio Santa Cruz") ou o ano |
| Linha do tempo | Os capítulos, com o período das fotos (`ResumoCap.p`, pelas datas de captura) |
| Quem fotografou | A soma de `ResumoCap.a` (fotos por autor); só aparece quando todos os capítulos têm resumo |
| Recado final | Campo **Recado final** |
| Apoie o projeto | Campos **Pix para apoio** (chave, nome, cidade): QR e "copia e cola", BR Code estático |
| Mandar suas fotos | Com pasta de envio nos créditos (nome começando com `!`): a janela que leva à pasta certa (ver abaixo). Sem ela, o botão abre a pasta do álbum |
| Dica de envio | "Toque em Mandar suas fotos e escolha o evento", com pasta de envio; a dica antiga, com a pasta `outros` |

**Visual**
- **Fundo e cores:** fundo escuro, com o amarelo `#F9DE4B` e o azul `#243580` do site do Colégio Santa Cruz.
- **Fontes:** **Open Sans** nos títulos e textos. É a fonte reserva do site da escola e, medida letra por letra, a livre mais parecida com a Xenois Sans, a oficial, que é comercial e com licença do colégio. A **Caveat** fica nas legendas das polaroids.
- **Como chegam:** as fontes são servidas pelo próprio site (`/fonts/`, SIL OFL 1.1).
- **Para usar a fonte oficial:** comprar a licença web da Xenois Sans (Linotype/MyFonts), pôr os WOFF2 em `fonts/` e rodar `npm run build:fonts`.

## Domínio próprio (`entrenos2026.com`)

- **Onde se configura:** em `DOMINIOS_DE_ALBUM` (`src/config.js`). O domínio é um Custom Domain do Worker `fotos`, ligado no painel da Cloudflare, e fica fora do `wrangler.toml`.
- **A raiz:**
  - leva à galeria do álbum quando ele está **lançado**;
  - antes disso, mostra a página **"em breve"** (`emBreveHTML`).
- **`www.`:** redireciona com 301 para o domínio sem `www.`.
- **`/dashboard`:** volta para `fotos.lucafchala.com`.
- **O endereço principal do álbum é o domínio:**
  - o canonical, o cartão de link e o QR usam entrenos2026.com;
  - o `robots.txt` do domínio anuncia o sitemap do álbum;
  - os sitemaps de `fotos.lucafchala.com` deixam essa galeria de fora.
- **Rotas próprias:**
  - `/icon-entrenos.svg`, o favicon "EN";
  - `/og-entrenos.jpg`, o cartão de link de 1200×630, sem foto de ninguém. Ele é gerado por `node scripts/og/gera-og-entrenos.mjs` a partir de `scripts/og/entrenos.html`.
- **Página temporária:** antes do merge, o domínio aponta para o Worker temporário `entrenos-em-breve`, com a mesma página "em breve" colada à mão pelo Cowork. Depois do merge, o Custom Domain passa para o Worker `fotos` (Fase 4 do prompt do Cowork), e o Worker temporário pode ser apagado.

### Links curtos (v3.8.3)
- O evento mora em `entrenos2026.com/<evento>`; `entrenos2026.com/galeria/entrenos2026/<evento>` leva a ele (301), com a query e o `#foto=` junto.
- Uma palavra só no caminho que não seja rota do site (`RESERVED_SLUGS`) vira evento; se não existir, a galeria responde 404 como antes.
- No fotos.lucafchala.com nada muda: `/galeria/entrenos2026/<evento>`.

### Links diretos para cada função (6.2.0)

Pedido do dono (09/12): um link para mandar à turma que já abre a função certa.
É o endereço do álbum com um `#` no fim, e vale tanto chegando pelo link quanto
com a página já aberta:

| Link | O que faz | Onde mora |
| --- | --- | --- |
| `entrenos2026.com/#enviar` | abre "Mandar suas fotos" com a lista de eventos | `SCRIPT_ENVIO` (`src/ui/album.js`) |
| `#enviar/<evento>` | abre direto no evento (o mesmo nome do endereço dele, ex.: `#enviar/festa-junina`; o nome do evento também vale) | idem |
| `#enviar/<evento>/<pasta>` | só a pasta de dentro pedida (ano, banda, viagem: `#enviar/estudos-do-meio/xingu`) | idem |
| `#rosto` | abre "Achar minhas fotos pelo rosto" | `SCRIPT_ROSTO` (`src/ui/indice-comum.js`) |
| `#sair-da-busca` | a mesma janela, já em "Não quero aparecer na busca" | idem |
| `#busca=<palavra>` | já procura a palavra nas fotos (`#busca=bolo`) | `SCRIPT_BUSCA` |
| `#buscar` | leva ao campo "Procurar nas fotos" | idem |
| `#avisar` | leva ao botão "Avisar quando chegar foto nova" (ligar pede o toque da pessoa: o navegador só pergunta assim) | `SCRIPT_AVISO` |
| `#apoiar` | rola até "Apoie o projeto" (Pix) | `id="apoiar"` na seção |
| `#eventos` | a linha do tempo (já existia) | `id="eventos"` |
| `/mosaico#eu` | o mosaico da turma, já na foto da pessoa (com a busca pelo rosto feita no aparelho) | `src/navegador/mosaico/ver.js` |

- Em `#enviar/...`, maiúscula, acento, hífen e espaço não contam (`Estudos%20do%20Meio/XINGU` vale). Evento que não existe, ou sem pasta de envio: a lista inteira. Pasta que não existe no evento: todas as do evento.
- Fechou a janela: o `#` sai do endereço (`history.replaceState`), para recarregar a página não reabrir e o mesmo link, tocado de novo, abrir outra vez. O `#minhas-fotos` que o resultado da busca pelo rosto põe no endereço não é destes e fica.
- `#busca=<palavra>` já servia para a volta de uma foto (o resultado guardado na aba). Agora, sem resultado guardado da mesma palavra (o link que alguém mandou), procura.
- Com o envio pelo site ligado (sem a janela), `#enviar` vai para a página `/enviar` (`SCRIPT_ENVIO_PAGINA`).
- Páginas e eventos já tinham endereço próprio: `entrenos2026.com/<evento>`, `/numeros`, `/ajuda`, `/ajuda/<tema>`.
- Verificação no navegador: `npm run verifica:celular`, bloco "Links diretos".

### Link de uma foto (v3.9.0)

Um formato só para o site inteiro: `entrenos2026.com/<evento>?foto=<código>` (o código são os 10 primeiros caracteres do ID da foto no Drive; o ID inteiro também vale). Quem monta é `enderecoDaFoto()` em `src/albuns.js` (servidor) e `enderecoDaFoto` dentro do script da galeria (navegador). O servidor lê o `?foto=` e o cartão do WhatsApp mostra a própria foto (`fotoDaLista()` em `src/ui/galeria.js`); foto oculta nunca vira cartão. O `#foto=` antigo continua abrindo.

### Ajuda e cartão para os stories (v3.9.0)

- **Ajuda:** `/ajuda` e `/ajuda/<tema>` no domínio do álbum (`/galeria/<slug>/ajuda` no site). O texto mora só em `src/ui/ajuda.js` (`TEMAS_DE_AJUDA`); mudou um botão ou um comportamento, muda lá. O tema *Apoiar* só aparece com Pix cadastrado.
- **Cartão "minhas fotos":** montado no celular (canvas), com as miniaturas assinadas do próprio site. Nada vai ao servidor. **Só no álbum** (projeto com Texto de abertura, 6.8.0): a galeria comum não o oferece nem fala dele na ajuda (`rostoHTML({ cartao: true })` e `rs-dados.cartao`, ligados só em `galeria-indice` no modo álbum).

### Há um ano (6.37.0)

Na abertura do álbum, antes da linha do tempo: os eventos deste mesmo mês nos anos anteriores, com a capa de cada um (`haUmAnoHTML`, em `src/ui/album.js`). Sai sozinho do mês das fotos, sem nada para cadastrar, e some nos meses sem nenhum. Evento em que o dono corrigiu só o ano fica de fora: o mês dele não é certo. Para incluí-lo, escolha também o mês.

### A retrospectiva (6.37.0)

Histórias em tela cheia, no espírito do Spotify Wrapped e do Recap do Google Fotos, que viram vídeo. Código em `src/ui/retro.js` (a porta) e `src/navegador/`: `retro/` (o tocador, as cenas e a música) e `video.js` (o arquivo).

- **A da turma:** o anel ao lado do título do álbum, com `RETRO_MIN_EVENTOS` eventos com capa ou mais. Os eventos, os anos e as capas saem da própria página: a capa que o dono escolheu para o evento é a que aparece. Não há texto nem foto para cadastrar.
- **A de cada pessoa:** no resultado da busca pelo rosto, com 6 fotos certas de 2 eventos ou mais (as de "Talvez seja você" ficam de fora). Conta em quantas fotos ela aparece, onde tudo começou, o evento em que mais apareceu, e entra numa foto até o rosto dela. **Trocar fotos**, no fim, põe outra do mesmo evento.
- **O zoom** usa `b`, a posição do rosto que a Amazon já devolvia na busca e era descartada. Vai só nas 80 mais parecidas, só para quem fez a busca, e não é guardada no site.
- **O vídeo** sai em MP4 vertical (1080 × 1920; 720 × 1280 no aparelho que não dá conta), montado quadro a quadro no aparelho, pelo Mediabunny. Precisa de WebCodecs (iPhone com iOS 16.4 em diante); sem ele, oferece a imagem. Nada vai ao servidor.
- **A música** é composta pelo próprio site, no aparelho (`retro/trilha.js`): não há arquivo para baixar nem direito autoral de ninguém. As fotos trocam na batida. O alto-falante, no alto, tira o som, e o aparelho lembra. No vídeo ela vai junto onde o navegador comprime AAC (iPhone com iOS 26 em diante, Chrome); nos outros, o vídeo sai mudo e a página diz.
- **O vídeo das favoritas** usa as mesmas cenas: com quatro fotos marcadas ou mais, o filtro *Favoritas* da galeria oferece **Fazer um vídeo** (`videoDasFavoritas`, em `galeria-js.js`). Vale em qualquer galeria, com as cores dela.
- O tocador (15 KB) só é baixado no toque, e o montador do vídeo (55 KB), só quando alguém o pede. As fotos entram e saem da memória conforme a cena: dezenas abertas derrubam um celular.

### O mosaico da turma (6.37.0)

A foto da turma feita com as fotos do álbum, em `/mosaico`. De longe se vê a turma; com zoom, cada foto. Tocar numa diz de que evento ela é e leva até lá. **Me achar** passa pelas fotos que a busca pelo rosto encontrou naquele aparelho; quem ainda não buscou é levado à busca, e o resultado traz de volta.

**Montar** (uma vez, no computador, uns minutos): painel → **⋯** do álbum → **Mosaico da turma**.

1. **Escolha a foto da turma.** Deitada, com as pessoas grandes e o fundo simples, ela aparece melhor de longe. O resultado surge em segundos, desenhado com as prévias borradas. Não gostou? Outra foto, ou **Encaixar de outro jeito**.
2. **Publicar no álbum.** O navegador baixa as miniaturas, monta tudo e envia. Deixe a aba aberta. Antes disso ninguém vê nada; depois, a entrada aparece na abertura do álbum.
3. Com um no ar, a mesma página tem **Montar de novo** (quando chegarem muitas fotos), **Baixar para imprimir** (folha A1 a 300 pontos por polegada) e **Tirar do ar**.

O que convém saber:

- **Precisa das cores de cada foto**, que o site calcula sozinho para a [prévia borrada](./REFERENCIA.md#prévia-borrada): na primeira vez, umas 6 horas para 12 mil fotos. A página diz quantas faltam.
- **Com 9.216 fotos ou mais, nenhuma se repete** (96 × 96). Com menos, a grade diminui e cada foto aparece até quatro vezes, longe uma da outra. Só entram as que o visitante vê, sem vídeo.
- **Foto ocultada depois** some do mosaico junto com o resto do site: no lugar fica um borrão. A imagem é apagada do R2 no dia seguinte. Se a foto voltar, só montando de novo.
- **A foto da turma não é ligada ao álbum:** se alguém pedir a remoção justamente dela, tire o mosaico do ar ou monte com outra.
- Ocupa uns 15 MB no R2 e não tem custo por mês.

Código: `src/mosaico.js` (guardar e servir), `src/navegador/mosaico/` (`encaixe.js`, que escolhe a foto de cada célula; `monta.js`, do dono; `ver.js`, de quem visita, com a OpenSeadragon) e `src/mosaico-regras.js`, o que os dois lados precisam dizer igual.

### Fotos pelo próprio site e o R2 (v3.8.3)
- As páginas pedem `/f/<id>/<largura>?k=<álbum>.<assinatura>`; o site busca no Google uma vez e guarda no cache da Cloudflare e no navegador por 4 horas (`FOTO_CACHE_S`; era uma semana até a 3.8.7).
- **Só fotos de álbum do site (v3.8.8).** O `k` é a assinatura do site para aquela foto naquele álbum (`assinadorDeFotos`, em `src/foto-rota.js`); só as páginas a emitem. Antes de buscar qualquer coisa, a rota confere a assinatura, se o público pode ver o álbum (a regra única, abaixo) e se a foto não está oculta. Fora disso responde 404. Endereço antigo, sem `k`, não funciona mais.
- **Capas da página do projeto (6.13.0):** usam a mesma rota e voltam sozinhas para o Google se ela falhar (`capaDoSite`, `src/foto-rota.js`).
- **Foto oculta ou removida:** ocultar, "Remover da galeria" e apagar no Drive apagam as cópias da foto no R2. Quem já tinha a foto aberta deixa de vê-la em até 4 horas.
- **R2:** com o bucket ligado no `wrangler.toml` (binding `FOTOS_R2`), a miniatura e o original vão para o R2 na primeira vez que alguém os pede e daí em diante saem de lá. Chaves: `w/<id>/<largura>.webp|jpg` e `o/<id>`. Para ligar: criar o bucket no painel da Cloudflare e acrescentar o binding (PR pequeno). **Sem pré-cópia (6.8.0):** o original só entra no primeiro download e fica 30 dias, sem renovar; a miniatura fica 7 dias. O lifecycle do bucket (`wrangler r2 bucket lifecycle add fotos-album originais-30d o/ --expire-days 30`, uma vez) faz a faxina de verdade; o detalhe está em [`REFERENCIA.md`](./REFERENCIA.md#pré-cópia-para-o-r2-490).

### Quem abre pelo navegador de dentro de um app (v3.11.0)
- Link aberto no Instagram, no Facebook, no TikTok (e em outros apps com navegador próprio) cai no navegador do app, onde baixar e os avisos falham sem dizer nada.
- Ao tocar em baixar ou em "Avisar quando chegar foto nova", o álbum mostra uma faixa: no iPhone, "toque nos três pontinhos e escolha Abrir no navegador"; no Android, o botão **Abrir no Chrome**; nos dois, **Copiar o link**. Não impede a ação e, fechada, não volta naquela aba.
- "Abrir no Chrome" aparece só nos apps conhecidos (Instagram, Facebook, TikTok, Snapchat, LinkedIn, LINE); num app qualquer, só "Copiar o link". Sem o Chrome instalado, o botão volta para a mesma página.
- No lugar do botão de avisos (que o navegador de um app não suporta), o álbum diz para abrir no navegador do celular.
- O WhatsApp não mostra a faixa: ele abre o link no navegador de verdade. Detalhes em `src/ui/navegador-embutido.js`.

### Aviso de fotos novas no celular (v3.8.4)
- O botão "Avisar quando chegar foto nova" fica na abertura. No Android e no computador funciona direto; no iPhone, só com o álbum adicionado à Tela de Início (o botão explica).
- Quando o indexador manda fotos que ainda não estavam no álbum, o cron avisa quem ligou, no máximo uma vez a cada 3 h por álbum: "12 fotos novas em PiauiFut e Gala. Toque para ver."
- Nada a configurar: a chave do site nasce sozinha. Detalhes em `src/aviso.js`.

## Lançamento: nada é público antes do OK do dono

Um álbum está **lançado** (`albumLancado`, em `src/albuns.js`) quando está **visível** e **fora do "Em breve"**.

Desde a 3.8.8 há **uma regra só** para "o público pode ver este álbum?" (`albumAbertoAoPublico`, em `src/albuns.js`), usada pela galeria, pela raiz do domínio, pela home, pelo `/api/recentes`, pelos sitemaps, pelo portão do Drive e pelas fotos (`/f/`). Para o álbum com domínio próprio, **qualquer um dos dois** interruptores fecha: "Em breve" marcado, ou "Visível" desmarcado.

| | Antes do lançamento | Depois |
|---|---|---|
| entrenos2026.com | Página "em breve" | A galeria |
| `/galeria/entrenos2026` | 404 para o público; o dono, logado, vê tudo | Pública |
| As fotos (`/f/…`) | 404 para o público, mesmo com o endereço completo; o dono, a editora e quem tem a senha da prévia veem | Públicas |
| Busca pelo rosto | Só o dono, logado, e quem tem a senha da prévia testam (`buscaRostoAtiva(env, ev, dono)`) | Para todos, se a opção estiver marcada |
| Destaque no site (faixa, cartão, outros sites) | Nada | Aparece, se **Destaque máximo no site** estiver marcado |
| Indexador da Amazon | Lê o álbum fechado com `ROSTO_INDEXADOR_TOKEN` | Igual |

> **Projeto comum (sem domínio próprio):** "oculto" sozinho (`visible: false`) quer dizer só **não listado**, e quem tem o link da galeria entra; o que fecha as fotos é o **"Em breve"**. Para o álbum com domínio próprio isso mudou na 3.8.8: oculto também fecha (até a 3.8.7, oculto e com "Em breve" desmarcado, ele abria inteiro em `/galeria/<slug>` enquanto a raiz do domínio dizia "em breve").

| Página do projeto (`/entrenos2026`) | 404 para o público (`albumSurpresa`, só álbum com domínio próprio); o dono, logado, vê | Pública |
| Data marcada | Nunca aparece em página ou API pública, a não ser com **Mostrar contagem regressiva** ligado | — |

### Prévia para quem você escolher: a senha e o easter egg (v3.7)

Para a editora, ou quem mais você quiser, ver o álbum pronto antes do lançamento, sem acesso ao painel:
1. No projeto, na aba "Entre Nós", preencha **Senha da prévia** (mínimo de 6 caracteres) e salve.
2. Passe a senha para a pessoa e diga: "abra entrenos2026.com e toque 5 vezes no título".
3. Aparece um campo de senha. Com a senha certa, ela vê o álbum (a galeria, a busca nas fotos e o envio) por **30 dias**, nesse aparelho.

- **A senha não é guardada**, só um resumo dela (PBKDF2 com sal; as antigas, até a 3.8.x, seguem em SHA-256 até serem digitadas de novo). Para trocar, digite outra. **Trocar ou tirar fecha as prévias abertas.**
- **Limites:** 8 tentativas por hora por aparelho e 200 por dia no total. Senha errada só diz "Senha errada".
- **Sem senha cadastrada, o easter egg não existe:** a página "em breve" fica sem script nenhum.
- **A busca pelo rosto** também vale na prévia (v3.7.1), desde que "Busca pelo rosto" esteja marcada no projeto. Para o público, continua fechada até o lançamento.
- **Código:** `aplicaSenhaPrevia`, `temPrevia` e `handlePrevia` (`POST /api/previa`) em `src/rota-previa.js`; `SCRIPT_PREVIA` em `src/ui/em-breve.js`. LGPD: ROPA, seção 15.

### Endereço e marca do álbum (v3.7.1)

- **entrenos2026.com mostra o álbum na própria raiz** depois do lançamento (e, antes, para quem tem a prévia). `/galeria/entrenos2026` nesse domínio leva à raiz; os eventos moram em `entrenos2026.com/<evento>` (o caminho longo leva lá, 301). O endereço oficial é `https://entrenos2026.com/` (`enderecoDoAlbum`, em `src/albuns.js`).
- **As páginas do álbum usam a marca dele** (`marcaDoAlbum`):
  - ícone "EN" e ícone de tela inicial `/apple-touch-entrenos.png` (gerado do SVG, em `src/content/icone-entrenos-png.js`);
  - o nome do álbum na aba e no `og:site_name`;
  - sem o manifest do fotos.

  O fotos é a base de operações; o Entre Nós é o principal.

- **Páginas dos eventos (v3.7.6):** com a paleta da apresentação (fundo `#0f0e0c`, amarelo `#f9de4b`), em qualquer tema do aparelho (`TEMA_ALBUM` em `src/ui/galeria.js`). O topo não tem o ícone de "reportar problema"; no rodapé fica "Algo deu errado? Fale com a gente" (`/suporte`). A linha da data mostra o período das fotos do evento. O fim do evento não leva à "Página do projeto".

### A página do projeto leva à galeria (v3.7)

Um projeto com **Texto de abertura** (a apresentação do álbum) não usa mais a página de projeto antiga: `/<slug>` redireciona para a galeria, que é mais arrumada. Depois do lançamento, vai para o endereço principal (`https://entrenos2026.com/galeria/entrenos2026`); antes, fica em `fotos.lucafchala.com`, onde valem a sua sessão e a prévia. Projetos sem texto de abertura seguem como sempre.

### Editora do álbum (v3.8.1)

- **Para quê:** quem ajuda a cuidar do álbum (a editora) entra sem ter a senha do painel.
- **Como:** painel → projeto → bloco "Álbum Entre Nós" → **Senha da editora do álbum** (8+ caracteres, diferente da senha da prévia). Ela entra em `entrenos2026.com/entrar`; `/sair` encerra.
- **O que ela pode:** ver o álbum como dona antes do lançamento, ocultar foto, escolher a capa de um evento e "Atualizar agora". Nada do painel (`checkAuth` continua só para o dono).
- **Mecânica:** a mesma da prévia, com finalidade própria: hash com sal no evento (`editoraSenha`), cookie assinado `editora_<slug>` por 30 dias, sem sessão guardada; trocar a senha tira quem estava dentro. Tentativas limitadas por IP e por dia. Código: `aplicaSenhaEditora`, `temEditora`, `autorizaNoAlbum`, `handleEditoraEntrar` em `src/rota-previa.js`; testes em `tests/editora.test.js`.

### Como lançar (v3.5)

**O álbum é surpresa até a hora.** Antes do lançamento, nada pode revelá-lo fora do entrenos2026.com, que só mostra o "em breve" com `noindex`.

**Ensaio de carga antes do dia:** o plano (1.000 pessoas em 60 s, critérios e o script k6) está em [`ENSAIO-DE-CARGA.md`](./ENSAIO-DE-CARGA.md). Só o dono roda, contra uma prévia, com o R2 do álbum de teste aquecido.

**Jeito 1: na hora, com um clique.** No painel, no menu ⋯ do projeto, toque em **Lançar agora…**. O item só aparece em projeto oculto ou "Em breve".
- A confirmação pede para digitar **LANÇAR**.
- Num passo só, o projeto sai do "Em breve", fica visível e fixado. Só esses campos mudam (`PUT` parcial).

**Jeito 2: com dia e hora marcados.** No formulário do projeto, na aba "Acesso", preencha **Lançamento marcado**, no horário do aparelho, e salve. O painel mostra o selo "Lança 20/11, 20:00".
- **Na hora, sozinho:** o projeto passa a valer como lançado em todo o site ao mesmo tempo (galeria, domínio, destaque nos outros sites, sitemap). A troca acontece na leitura (`comLancamentos`, dentro de `getEvents`), e não numa tarefa agendada que poderia atrasar ou falhar.
- **Depois da hora:** a próxima gravação pelo painel torna a troca permanente.
- **Data no passado:** o painel e o servidor recusam, para não lançar por engano; para lançar já, use o Jeito 1.
- **Data longe demais:** mais de `LANCAMENTO_MAX_DIAS` (400 dias) é descartada.
- **Backup restaurado nunca lança:** uma data vencida vira "sem lançamento marcado".
- **Painel aberto desde antes da hora:** se alguém salvar esse formulário antigo depois do lançamento, o servidor mantém o álbum lançado, em vez de devolvê-lo ao "Em breve" (`normalizaLancamento`).

**Contagem regressiva (opcional, desligada por padrão).** Com **Mostrar contagem regressiva** ligado e uma data marcada, a página "em breve" do domínio mostra "Chega em 20 de novembro, às 20h" e a contagem.
- **Revela a data a quem abrir o endereço.** Sem o interruptor, a página não diz quando.
- O script tem nonce, a página vai sem cache, e na hora ela recarrega e cai na galeria.

**O lançamento NÃO faz sozinho**, e continua na Fase 7 do Cowork:
- **Busca pelo rosto:** vale o que estiver marcado. Se a turma ainda não foi avisada, desmarque antes da hora.
- **Monitoramento do domínio no status:** mergear o lucafchala/status.lucafchala.com#67, que está em rascunho.
- **Mensagem da turma.**

## Destaque máximo no site

Com **Destaque máximo no site** marcado e o álbum lançado, aparecem (`src/ui/destaque.js`):
- a faixa azul no topo da home e das páginas dos outros projetos;
- o cartão grande no começo da home, com a mesma capa do cartão da grade (`capaDoCartao`, em `src/drive.js`) e o tamanho escolhido pela tela.

Até a 6.17 havia também um popup na primeira visita. Saiu na 6.18.0: abria por cima do cartão, que já diz a mesma coisa.

Se houver mais de um álbum marcado, vale o fixado.

### Aviso nos outros sites

O aviso aparece em **todos os sites do ecossistema**, de dois jeitos.

**1. O script do fotos** (sites sem dado sensível e com CSP que aceita). Cada página inclui:

```html
<script src="https://fotos.lucafchala.com/destaque.js" async fetchpriority="high"></script>
```

- O script já vem com os dados do álbum dentro (6.18.3) e não pede mais nada. Desenha a faixa num shadow root fechado, sem `innerHTML` e sem cookie. Sem álbum em destaque, ele é só um comentário.
- O `fetchpriority="high"` faz a faixa sair junto com o primeiro desenho da página em lucafchala.com, url e nas páginas dos pastes. Sem ele, no celular lento, ela chega logo depois e empurra tudo 44 px para baixo (medido em 24/12/2026 na home de lucafchala.com: antes do primeiro desenho em 5 de 5 aberturas com ele, em 0 de 5 sem). Em radio e restricted o atributo não muda nada (medido em 24/12/2026): a página é desenhada antes, e a faixa entra logo depois do primeiro desenho com ou sem ele. O empurrão ali é de 0,03 a 0,07, abaixo do 0,1 que o Google aceita.
- **O treino pede o script cedo**, com um `<link rel="preload" as="script" fetchpriority="high">` no `<head>`, e o primeiro desenho dele espera o `app.js` da própria página: a faixa sai junto na maioria das aberturas (9 de 12 num celular lento simulado, 24/12/2026). O `<script>` continua no fim do `<body>`: no `<head>` ele desistiria, porque roda antes de existir `<body>`.
- **No spectral-drift o aviso não pode ser um `<script>` no HTML.** A arte dele (p5.js) só começa no `load` da janela, e todo `<script>` segura o `load` até responder: com o fotos demorando 6 s, a arte demorava 6 s. Lá é só o `preload`, e o `app.js` da página põe o script quando ele chega. Use o mesmo em qualquer site em que algo importante espere o `load`.
- O × esconde a faixa por 3 dias (`localStorage`, chave `lfc-destaque-fechado:<slug>`).
- Até 480 px a faixa é **uma linha só**, título e botão (6.18.1): some o selo e o "o álbum está no ar". Na contagem, a data e o relógio ficam. A regra se repete nas três cópias da faixa (`DESTAQUE_CSS` e `DESTAQUE_EMBED_JS` em `src/ui/destaque.js`, o `destaque.css` de keys, pays, proof e rg, e o `app.css` do status): mudou numa, mude em todas.
- Onde a página é uma coluna com margem, a faixa vira um cartão arredondado, com 16 px embaixo.
- Se o site tiver CSP, `https://fotos.lucafchala.com` entra em `script-src` (em `connect-src`, não mais: o script deixou de fazer pedido na 6.18.3). O `style-src` precisa de `'unsafe-inline'`, porque o estilo vai num `<style>` dentro do shadow root.
- No próprio fotos e nos domínios de álbum, o script não faz nada (a página já tem a faixa dela).

**2. Posto pelo servidor, sem script na página** (sites de CSP rígida ou com dado sensível):
- o servidor do site pergunta ao fotos (`/api/destaque`, com cache de 5 min na borda e 1 min depois de uma falha);
- confere a resposta: só passam título, selo e um link `https:` de álbum conhecido (`HOSTS_DE_ALBUM`), tudo escapado;
- põe a faixa no HTML, com um `/destaque.css` da própria origem; a CSP não muda;
- se o fotos estiver fora, a página sai intacta;
- o × é um checkbox com CSS: esconde naquela visita, e a faixa volta na próxima;
- a lógica é uma **cópia idêntica** em cada site (`functions/_lib/destaque-servidor.js`; no rg, colada no `_worker.js`): mudou num, mude em todos.

| Site | Jeito | PR | Observação |
|---|---|---|---|
| fotos.lucafchala.com | Próprio (faixa e cartão) | #277, no ar | `src/ui/destaque.js` |
| lucafchala.com | Script | lucafchala/lucafchala.com#44 | |
| paste.lucafchala.com | Script | lucafchala/paste.lucafchala.com#16 | Páginas **geradas pelo dash** |
| url.lucafchala.com | Script | lucafchala/url.lucafchala.com#16 | Páginas **geradas pelo dash** (índice e `404.html`) |
| dash.lucafchala.com | Geradores do paste e do url | lucafchala/dash.lucafchala.com#37 | O painel em si **não** mostra o aviso: guarda o token do GitHub |
| radio.lucafchala.com | Script, nas 7 páginas | lucafchala/portal_radio#19 | Rolagem lateral no celular, de antes do aviso: lucafchala/portal_radio#20 |
| treino.lucafchala.com | Script | lucafchala/treino.lucafchala.com#1 | A CSP (`_headers`) libera `https://fotos.lucafchala.com` desde 23/12/2026 |
| spectral-drift.lucafchala.com | Script, posto pelo `app.js` da página | lucafchala/spectral-drift#4, #14 | A CSP (`_headers`) libera `https://fotos.lucafchala.com` desde 23/12/2026. Só `preload` no HTML, ver acima |
| restricted.lucafchala.com | Script | lucafchala/restricted#9 | Fora do desafio do CTF (o README avisa). A CSP (`_headers`) libera `https://fotos.lucafchala.com` desde 23/12/2026 |
| status.lucafchala.com | Servidor (`functions/api/destaque.js`) e desenho pelo `app.js` | lucafchala/status.lucafchala.com#66 | CSP `'self'` sem exceção |
| keys.lucafchala.com | Servidor (`functions/_middleware.js`) | lucafchala/keys.lucafchala.com#7 | A página mostra impressões digitais de chaves |
| pays.lucafchala.com | Servidor (`functions/_middleware.js`) | lucafchala/pays.lucafchala.com#6 | Assinaturas no `localStorage` |
| proof.lucafchala.com | Servidor (`functions/_middleware.js`) | lucafchala/proof.lucafchala.com#10 | Continua **sem JavaScript nenhum** |
| rg.lucafchala.com | Servidor (`_worker.js`), só na tela do PIN | lucafchala/rg.lucafchala.com#2 | Impressão e guias ficam de fora |

**Fora, de propósito:**
- `bia.lucafchala.com` é a página da Beatriz: fica de fora (decisão do dono, 07/11/2026).
- `Edificio-maison-blanche` não está no ar em nenhum endereço conhecido.
- Os repositórios sem site (hangman, a-calculadora, Alemanha-2026, OMG.LOL_transfer) ficam de fora.

**Ordem de merge:** qualquer uma. Antes do lançamento, o fotos responde `{"ativo":false}` (e o `/destaque.js` é só um comentário), então nenhum site mostra nada; os dois endereços estão no ar desde o #277.

**Para conferir depois do lançamento:**
- **Sites com o script:** abrir a página; a faixa aparece no topo.
- **Sites pelo servidor:** `curl -s https://<site>/ | grep -c lfc-dq` dá `1` (antes do lançamento, `0`). No status, `curl -s https://status.lucafchala.com/api/destaque`.

**Domínio novo de álbum** (`DOMINIOS_DE_ALBUM`) precisa entrar também:
- em `HOSTS_DE_ALBUM` nos 5 sites da versão pelo servidor (status, keys, pays, proof, rg); senão, a faixa some calada neles;
- o `DESTAQUE_EMBED_JS` já lê a lista de domínios sozinho, então o script não precisa de mudança.

**O álbum é surpresa até o lançamento.** Antes do "pode lançar", nada pode revelar o álbum fora do entrenos2026.com (que mostra só o "em breve", com `noindex`). Por isso o monitoramento do domínio no status ficou num PR à parte, em rascunho, para mergear **no dia do lançamento**: lucafchala/status.lucafchala.com#67. Com ele, aparece uma linha "Entre Nós" no status e uma bolinha na home do lucafchala.com (via `/api/resumo`).

**Contrato com o status (depois do #67):** o serviço "Entre Nós" do status.lucafchala.com sonda `https://entrenos2026.com` e procura o texto **"Entre Nós"**, que tem de existir na página "em breve" e no álbum. Mudar o título do álbum ou do "em breve" sem trocar o marcador lá deixa o status amarelo.

## Apoie o projeto (Pix)

- **Formato:** BR Code estático (EMV MPM), sem valor e sem intermediário, gerado por `src/pix.js`. O CRC16 é conferido contra o exemplo do manual do Banco Central (`1D3D`).
- **A chave aparece na página**, por isso **CPF é recusado**. As aceitas são chave aleatória (recomendada), e-mail, telefone `+55…` e CNPJ.
- **Quando aparece:** só em álbum público e com chave, nome e cidade preenchidos.
- **Privacidade:** o site não registra quem doou.
- **Prestação de contas (6.11.0):** quando o dono publica a página `/contas` (painel → Contas), a seção e a ajuda ganham um link para ela. Mostra o total recebido, cada gasto, o saldo e até quando ele paga o site (6.12.0); nunca uma doação sozinha nem nome.

## Pasta do Drive do álbum

- **Raiz:** "Qualquer pessoa com o link: **Leitor**". O dono e a editora são editores; editores não podem mudar o compartilhamento.
- **Em cada evento** (e em cada ano ou banda dentro dele) há cinco pastas:

  | Pasta | Fotos de | Crédito | Acesso |
  |---|---|---|---|
  | `chala` | Luca | `chala = Luca F. Chala` | Leitor |
  | `mag` | nome da editora | `mag = <nome> <e-mail, só no painel>` | Leitor |
  | `santa oficial` | Fotos oficiais do colégio | `santa oficial = Colégio Santa Cruz` | Leitor |
  | `comissao` | Comissão de Festas | `comissao = Comissão de Festas` | Leitor |
  | `!turma 2026 (adicione suas fotos aqui)` | A turma | `!turma 2026 (adicione suas fotos aqui) = Turma 2026` | **Editor** para quem tem o link (são 20) |

  A foto fora dessas pastas recebe `* = Turma 2026`. A pasta da turma se chamava `outros` até 06/11/2026; o `!` a põe no topo da lista do Drive e a marca como **pasta de envio**.
- O e-mail da editora fica **só no painel**. Nunca vai para código, testes, documentação ou commits.

## Fotos que já moram em outra pasta: atalhos (v3.6)

As fotos dos eventos da escola já estão em `!Escola - eventos`, que **outros projetos publicados usam** (Dia do Gala, FNUSC…). Mover quebraria essas galerias, e copiar duplicaria o espaço. Por isso o álbum usa **atalhos do Drive**.

**Como pôr as fotos de um evento:**
1. Na pasta de origem (por exemplo `!Escola - eventos/Amarelinhos/Amarelinhos - Fotos`), clique com o botão direito → **Organizar → Adicionar atalho**.
2. Escolha a pasta do fotógrafo no álbum: `Entre Nós/Amarelinhos/chala`, ou `Entre Nós/Festa Junina/2025/chala` nos eventos com ano.
3. No painel, toque em **Atualizar agora** no projeto, ou espere a atualização automática.

**O que o site faz com o atalho** (`percorre`, em `src/drive.js`):
- **Transparente:** as fotos da pasta de destino entram como se estivessem dentro de `chala`, com o crédito de Luca. Desde a v3.7.1, as **subpastas do destino também** (não viram seções), e a mesma foto em duas subpastas (redes sociais × resolução total) vira uma só, a de maior resolução.
- **Pasta de destino sem acesso público:** é pulada, e o dono vê "Um atalho desta pasta aponta para uma pasta que o site não consegue abrir". O conserto é compartilhar o destino como "Qualquer pessoa com o link: Leitor". As pastas dos projetos publicados já estão assim.
- **Atalho de arquivo** não entra (a listagem não traz as medidas da foto); só **atalho de pasta**.
- **A mesma pasta nunca é lida duas vezes** (atalho repetido ou em ciclo).
- **Download e "para redes"** funcionam igual: o arquivo é o da pasta de destino.

**Qual versão usar:** o atalho pode apontar para as fotos em tamanho cheio ou para as "reduzidas". A galeria mostra as miniaturas do Drive nos dois casos; a diferença está no download, onde o tamanho cheio é o arquivo original.

## Pastas grandes: Workers Paid (v3.6)

- **No plano grátis**, cada página tem 50 leituras externas. Um evento com muitas pastas, como Festa Junina (5 anos × 5 fotógrafos = 31 pastas), sai como "Lista parcial".
- **Com o Workers Paid (US$ 5/mês)**, o limite sobe muito. Depois de assinar, um PR de uma linha troca `WORKERS_PLANO = "gratis"` para `"pago"` no `wrangler.toml`. Os tetos `GALERIA_*_PAGO` (`src/config.js`) passam a valer: 120 leituras e 200 pastas por capítulo.
- **Nunca troque antes de assinar:** no plano grátis, a galeria quebraria.
- **Estado:** assinado em 07/11/2026; `"pago"` desde a 3.7.0. Com ele também sobem a pasta "para redes" (`GALERIA_MAX_CHAMADAS_IG_PAGO`, 40), as pastas de envio (`ENVIO_MAX_CHAMADAS_PAGO`, 300) e o sitemap de imagens (`SITEMAP_PROJETOS_COM_CAPITULOS_PAGO`, 40). Se um dia o plano voltar ao grátis, troque para `"gratis"` **antes** de cancelar.

## Lançamento marcado e tela de espera (6.8.0)

Nada é pré-copiado. O índice do álbum monta o resumo de cada capítulo quando alguém o abre ou, com a busca ligada, quando o cron relê a pasta que ninguém abriu na última hora (`src/rele-albuns.js`). Só o indexador da busca pede miniaturas ao site sem visitante (`docs/ROSTO.md`).

- **Para qualquer projeto**, não só para o Entre Nós: com data de lançamento marcada, a página do projeto e a galeria, antes da hora, mostram título, capa com véu, **contagem regressiva**, a data por extenso (Brasília), "Adicionar à agenda" (um `.ics` gerado pelo Worker) e "Copiar link". O servidor decide a cada pedido e responde `no-store`; em zero, a página recarrega. Com a contagem desligada, é a mesma tela sem relógio, data nem agenda.
- Dono, editora, prévia e indexador veem a página de verdade. O Entre Nós segue com a tela dele.

## Mandar suas fotos (v3.4)

> **Com o envio pelo site ligado (v4.0.0)**, o botão leva à página
> `entrenos2026.com/enviar`, e a janela abaixo não aparece: a turma escolhe as
> fotos no celular, confere o evento de cada dia e envia, sem abrir o Drive.
> As fotos terminam nas mesmas pastas de envio. Como ligar e como funciona:
> [`docs/ENVIO.md`](./ENVIO.md). O que segue descreve o caminho de sempre, que
> vale enquanto a credencial do Google não está no Worker.

- **Pasta de envio** é a pasta de crédito cujo nome começa com `!` (`chavesDeEnvio`, em `src/drive.js`).
- **A janela:** o botão **Mandar suas fotos** abre uma janela com os eventos, em ordem alfabética (6.1.15; antes, a da linha do tempo). Se o evento tem mais de uma pasta de envio (uma por ano ou por banda), ela pergunta qual. A opção abre a pasta no Drive, e a janela explica: entrar com a conta Google e tocar em **+ → Fazer upload**.
- **Sem JavaScript, ou se a lista falhar:** o botão continua um link para a pasta do álbum, e a janela mostra "Abrir a pasta do álbum".
- **Como a lista é montada** (`pastasDeEnvio`):
  - para cada evento, lê as subpastas (só pastas);
  - a pasta de envio direto no evento vale para o evento inteiro;
  - as outras subpastas que **não** são de fotógrafo (ano, banda) são abertas uma vez, à procura da pasta de envio dentro delas; o número de ordem do nome some ("03 - Banda X" vira "Banda X");
  - as pastas de fotógrafo (as outras linhas dos créditos) nunca são abertas;
  - no máximo 40 chamadas ao Drive por leitura (o teto do plano grátis é 50); evento que falha não derruba os outros.
- **Cache:** fresca por 30 minutos (10 se a leitura saiu incompleta, por teto ou falha), na memória, na Cache API e no KV (v3.7.2: o KV vale para todos os data centers). A chave muda com a lista de eventos e com os créditos; por isso **evento novo aparece na hora** (essa primeira leitura espera o Drive).
- **Vencida não faz esperar (4.1.1):** passada a meia hora, a lista guardada ainda é servida na hora, por até 7 dias, e relida em segundo plano (`leComRenovacao`, a mesma regra da galeria; só um pedido relê, pelo lease). Antes, a primeira pessoa depois de cada meia hora esperava uma chamada ao Drive por evento e por ano/banda, em sequência: vários segundos em "Mandar suas fotos". A página de envio e as rotas também passam o `ctx` para a lista de capítulos, que antes esperava o Drive quando vencia. O KV só é regravado quando a lista muda ou tem mais de 24 h (escrita no KV é o recurso escasso).
- **Carregamento (v3.7.2):** a página pede a lista assim que abre (e ao passar o dedo ou o mouse no botão); quando a pessoa toca, ela já chegou. Falhou: a janela mostra "Tentar de novo".
- **Link direto (6.2.0):** `entrenos2026.com/#enviar` abre esta janela; `#enviar/<evento>` e `#enviar/<evento>/<pasta>`, direto no evento ou na pasta. Ver "Links diretos para cada função", acima.
- **Rota:** `GET /api/galeria/envio?slug=` devolve `{ pastas: [{ evento, cap, rotulo, url }] }`. Vale só para álbum público por capítulos, com o mesmo portão da galeria: antes do lançamento, só o dono, logado. Os links são das pastas que a pasta pública do álbum já mostra a quem tem o link.

## Adicionar um evento

1. **Criar a pasta do evento** dentro da raiz do álbum. O nome vira o nome do evento no site; um número no começo ("12 - Viagem") ordena e some da tela.
2. **Criar dentro dela as cinco pastas**: `chala`, `mag`, `santa oficial`, `comissao` e `!turma 2026 (adicione suas fotos aqui)`. Se o evento tem anos ou bandas, crie uma pasta para cada um e as cinco dentro de cada. O conector do Drive desta sessão cria pastas; o compartilhamento não.
3. **Abrir a pasta `!turma…` do evento como Editor:** Compartilhar → "Qualquer pessoa com o link: **Editor**", com "Editores podem mudar permissões" desmarcado. As outras herdam "Leitor" da raiz. Esta parte é do dono ou do Cowork.
4. **No painel, tocar "Atualizar agora"** no projeto. O evento entra na linha do tempo, e a janela "Mandar suas fotos" já o mostra, sem esperar o cache.
5. **Busca pelo rosto:** as fotos novas entram sozinhas ([`ROSTO.md`](./ROSTO.md), "Quando o indexador roda").

Os créditos não mudam: as mesmas seis linhas valem para todos os eventos.

## Evento só para a turma (6.3.0)

Um evento do álbum que **não é público**: a festa de formatura. Ele aparece na
linha do tempo do álbum com um cadeado ("Só para a turma", sem foto) e só abre
para quem pediu acesso e foi aprovado. Pedido do dono e da editora, 10/12/2026:
"vai que vaza pros pais".

**Por que é um projeto à parte, e não uma pasta do álbum.** A pasta do Drive
do álbum é aberta por link ("Abrir a pasta do álbum"); uma subpasta lá dentro
seria vista pelo Drive sem aprovação nenhuma. E toda função do álbum (busca
pelo rosto, busca nas fotos, números, mosaico, avisos, sitemap, o indexador)
lê todos os eventos dele. Como projeto separado, a festa fica de fora de tudo
isso sem nenhuma exceção no código do álbum, e ainda assim parece um evento
dele: o endereço `entrenos2026.com/<slug>`, o visual, o "Voltar ao álbum".

### O que o dono faz (uma vez)

1. **A pasta da festa FORA da pasta "Entre Nós"**, como "Qualquer pessoa com o
   link: Leitor". Festa de um evento só (a de 2026): `chala` e `mag` direto na
   pasta, e **galeria de página única** (6.5.0: a busca pelo rosto e a busca nas
   fotos aparecem nela também). Festa com vários momentos: um capítulo por
   momento e, em cada um, `chala` e `mag`. Sem pasta `!turma`: só o dono e a
   editora sobem fotos. O painel recusa salvar se a pasta
   for um evento do álbum (subpasta de 1º nível) ou a própria pasta do álbum.
2. **O projeto no painel:** aba Acesso → **Só aprovados**; "Álbum onde
   aparece": Entre Nós; "Aparelhos por pessoa" (2); "Mostrar o cartão no
   álbum" ligado. No bloco do álbum: "Galeria por capítulos" só se a festa
   tiver capítulos; busca pelo rosto e busca nas fotos, se quiser. Em
   **Créditos por pasta**, uma linha para cada pasta de quem sobe (`chala = …`,
   `mag = …`, a mesma do Entre Nós): pasta que não está ali vira uma seção com o
   nome dela. A data do projeto decide
   onde o cartão entra na linha do tempo.
3. **O slug** é o endereço: `entrenos2026.com/<slug>`. Ele **não muda depois**
   (os acessos aprovados estão presos a ele) e **não pode ter o nome de um
   evento do álbum**: o evento só para a turma vem antes do link curto do
   capítulo, e o capítulo com o mesmo nome sumiria. Se as fotos oficiais da
   formatura também entrarem no álbum, use outro nome (`festa`, por exemplo).
4. **Busca pelo rosto:** pôr o slug em `ROSTO_SLUGS` (coleção própria,
   `fotos-<slug>`). Ver `docs/ROSTO.md`, "Evento só para a turma".
5. **A lista dos formandos** é colada em `entrenos2026.com/acesso`, no campo
   "Lista de formandos", **como veio** (títulos `#`, numeração, negrito e a
   nota final ficam de fora sozinhos). Ela fica no banco de dados do site,
   **nunca no repositório**, que é público. Ela só marca "na lista" ou "fora
   da lista"; não aprova ninguém.
6. **Abrir cada capítulo uma vez** (o dono ou a editora), depois de subir as
   fotos: é a página do capítulo que grava a capa e as contagens que o índice
   da festa mostra. Nada faz isso sozinho (o aquecimento de 3 h saiu na 6.8.0); sem a visita, o índice mostra os
   capítulos sem capa.
7. **Avisar a turma:** "entra em entrenos2026.com/<slug>, pede acesso com uma
   confirmação do rosto pela câmera, e a gente aprova".

### Como a turma entra

Quem abre o evento sem acesso vê a tela do pedido, **uma coisa de cada vez**
(etapas com barra de progresso e o voltar do celular funcionando): o nome
completo; "Você é da turma?" ("Sou da turma", um toque, ou "Vim com alguém",
com o "namorada do Fulano"); a **confirmação do rosto**; e, por fim, conferir
(uma polaroide com a foto de frente e o nome escrito à mão) e enviar, com a
caixa de autorização.

**O texto diz quem pede.** Esta página pede nome e rosto num site que a pessoa mal
conhece: ela diz quem faz o álbum, que não é do colégio e o que nunca é pedido
(`autoria` e `aviso`, em `DOMINIOS_DE_ALBUM`), e não se compara com banco. Sem isso
parece golpe, para a pessoa e para a proteção do navegador. Vale para qualquer página
nova que peça dado, câmera ou senha.

Na confirmação do rosto, a câmera da frente abre **na
própria página** (não há campo de arquivo: nada de foto da galeria) e pede
três quadros, um por passo, cada um depois de uns 2 s de contagem: **de
frente** e **os dois desafios**, virar o rosto e sorrir, na ordem que o
servidor sorteia e prende ao token do formulário (`acesso:<slug>:<desafio>`, 2 h;
trocar o desafio é recusado). Uma foto ou um vídeo pronto não sabem a ordem.
("Abrir a boca" saiu em 13/12/2026, a pedido do dono; pedido antigo com ele
ainda aparece a quem aprova.) A câmera desliga sozinha no último quadro ou ao sair da
etapa. Só esta tela libera a câmera (`Permissions-Policy: camera=(self)`); o
resto do site segue com `camera=()`. Os quadros são reduzidos no aparelho
(480 × 640 JPEG). **Com o aceite que inclui a busca (6.6.0), enviar já procura o
rosto** (a foto de frente vai à Rekognition) e, se ela aparece nas fotos, a
pessoa entra na hora.

**As esperas aparecem (6.5.2).** A verificação de segurança (Turnstile) começa
a carregar já na etapa do nome, e o lugar dela diz o que está acontecendo, com
o indicador girando: "Preparando…", "Verificando que você é uma pessoa…",
"Toque na caixa…" quando o Turnstile pede, e "✓ Verificação concluída". Tocar
em "Enviar pedido" antes da hora não dá erro: o botão gira em "Verificando…" e
o pedido sai sozinho quando a verificação passa. "Abrir a câmera" e o envio
também giram. Na página de quem aprova, blocos ocupam o lugar dos pedidos até a
lista chegar, e o cartão aprovado ou recusado sai de vista na hora (volta se
der erro). Testes: `tests/espera.test.js`.

Depois de enviar, a tela diz "Pedido enviado"; aprovado, o próximo acesso daquele aparelho troca o pedido
pelo acesso e a página mostra "Você entrou como Fulano". No alto, "Sair deste
aparelho" serve ao celular emprestado (6.33.0): fecha a festa ali e devolve a vaga. **Só o aparelho que
pediu entra**: em outro celular, a pessoa pede de novo.

### Como o dono e a editora aprovam

Em `entrenos2026.com/acesso` (a editora entra com a senha da editora, em
`/entrar`; o dono, pelo painel → card do projeto → "Pedidos de acesso", ou na
faixa do dono da galeria). Uma página para o celular, que se atualiza sozinha:

- **Pedidos:** os três quadros, cada um com o que foi pedido ("De frente",
  "Pedimos: sorrir"...), que é a prova de vida, de graça; o nome digitado,
  "na lista: <nome>" ou "fora da lista", o recado e os sinais: "este nome já tem 1 aparelho aprovado" (pode
  ser um pai com o celular dele) e, no limite, a aprovação bloqueada até
  alguém liberar um aparelho. **Aprovar** e **Recusar** com um toque. Decidir
  apaga os três quadros; um pedido parado há 6 dias é recusado pelo cron (nenhuma foto passa de 7).
- **Procurar nas fotos da festa** (com a busca pelo rosto ligada no projeto):
  a busca já roda sozinha no envio (6.6.0); para o pedido que ficou esperando,
  quando quem aprova toca, a foto de frente vai à Rekognition, uma busca
  na coleção da festa (mais a saída no álbum pai), e o cartão mostra "Aparece
  em N fotos da festa", "Nenhuma foto da festa com este rosto", "Saiu da
  busca pelo rosto" (sem contar nada) ou "As fotos da festa ainda não
  entraram na busca". ~US$ 0,001 a 0,003 por toque; o resultado fica gravado
  e não se paga de novo (só "nenhuma" e "ainda não entraram" deixam procurar
  de novo, porque chegam fotos); 120 por hora por IP e 1000 por dia no site
  inteiro (`ACESSO_CONFERENCIAS_DIA`). Nada é indexado (nunca `IndexFaces`).
  Usa só a permissão `SearchFacesByImage` que o Worker já tem.
- **Quem já entrou:** cada pessoa com os aparelhos, **Liberar aparelho**
  (celular novo) e **Cancelar acesso**. O cancelamento vale em até 1 minuto.
- **Lista de formandos:** colar, editar, e ver quem da lista ainda não pediu.
- **Fechar todos:** o botão de emergência (escreva FECHAR). Todo acesso
  emitido para de valer, e quem quiser voltar pede de novo.

O dono recebe, no máximo a cada 15 minutos por evento, um aviso de pedido
esperando, mais um resumo diário (sem nome de ninguém). "Em breve" no projeto fecha a festa até para quem já
foi aprovado (a tela diz "Você já tem acesso. As fotos ainda estão chegando").

### O que isso protege, e o que não

Protege: um pai não entra digitando o nome do filho, porque quem aprova vê a
cara de quem pediu. **Não protege:** o pai que pega o celular do filho (que já
está dentro), os prints e as fotos baixadas que alguém repassa. A curadoria do
que sobe é a defesa. A autorização de imagem dos pais foi dada para o álbum, e
a moderação automática está desligada em produção.

### Mecânica

- `accessType: 'aprovacao'` + `albumPai` (o slug do álbum com domínio
  próprio). `albumAbertoAoPublico()` dá **false**: fecham sozinhos a galeria,
  `/f/`, downloads, vídeos, `/api/galeria`, números, buscas, sitemaps,
  IndexNow, home e `/api/recentes`. `podeVerGaleria()` deixa entrar o dono, a
  editora (a do álbum pai vale), o indexador e quem tem o cookie de acesso.
  Sem portão do Drive, sem envio pela turma, sem aviso de foto nova.
- Cookies assinados: `pedido_<slug>` (30 dias) liga o pedido ao aparelho;
  `acesso_<slug>` (1 ano) leva pessoa, aparelho e a geração do evento
  (`acessoGeracao`, que o "Fechar todos" sobe) e o `id` do projeto (recriar
  a festa com o mesmo slug derruba os cookies da anterior). Os cancelados
  vêm do próprio D1, com 30 s de cache no isolate; D1 fora, ninguém entra.
  O aparelho aprovado recebe o cookie de novo se a primeira resposta se
  perder, enquanto o aparelho valer.
- D1: `acesso_pedido`, `acesso_pessoa`, `acesso_aparelho`, `acesso_lista`
  (`migrations/0007_acesso.sql`; o pedido guarda o `desafio` e a
  `conferencia`, só o resultado). A prova do aceite vai para
  `image_use_consent` (`drive_target = 'acesso'`), sem IP nem dado da conexão.
  Os três quadros no R2
  (`acesso/<slug>/<id>.jpg`, `<id>-2.jpg`, `<id>-3.jpg`), privados; à Amazon
  só a foto de frente, no envio (com o aceite da busca) ou quando quem aprova
  pede (`POST /api/acesso/conferir`, `src/acesso-prova.js`). Os de quem entrou
  sozinho ficam até "Está certo" ou 7 dias.
- Quem pediu pode **cancelar o pedido** na tela "Pedido enviado", enquanto ele
  espera (6.31.0, #528): o pedido some da lista de quem aprova, e as três fotos são
  apagadas na hora (`desiste`, `POST /api/acesso/desistir`). Serve também a quem
  errou o nome: cancela e pede de novo.
- O cartão com cadeado **não leva `ix-card` nem `data-cap`**: o indexador da
  busca pelo rosto segue esses links com um token que passa em qualquer
  portão, e as fotos da festa iriam para o índice do álbum oficial.
- Código: `src/acesso.js`, `src/ui/acesso.js`, `respondeCadeado` e
  `handleAcesso*` em `src/rota-acesso.js`; testes em `tests/acesso.test.js` e
  `tests/acesso-rosto.test.js`.

## O que virou geral na 6.8.0

O Entre Nós **já foi lançado**; o que nasceu nele agora vale para qualquer projeto: a **tela de lançamento com contagem** (acima), o **controle de acesso** (senha, código por e-mail, aprovação: o fluxo da festa generalizado), a **validade da galeria** e a **faixa de fotos escolhidas**. O que continua só do álbum: o cartão "minhas fotos", a linha do tempo, a página `/numeros`, o "Pix para apoio" e o evento só para a turma. O Entre Nós **ignora** o controle de acesso por projeto (tem o dele).

## O que falta (estado em 14/11/2026)

Respostas do dono em 14/11/2026:

- **Feito:** autorização de imagem dos menores coletada (#119); Pix preenchido; Search Console autorizado; Bot Fight Mode desligado nas zonas lucafchala.com e entrenos2026.com (o AI Labyrinth fica ligado: não afeta pessoas nem buscadores); turma avisada da busca pelo rosto; Workers Paid assinado (ver acima).
- **Conta do Drive:** pessoal, não Workspace (#124). As cotas de download do Google são as de conta pessoal (#233).
- **Envio pelo site (OAuth):** adiado pelo dono. Até ele seguir [docs/ENVIO.md](ENVIO.md), "Configurar", o botão "Mandar suas fotos" abre o diálogo das pastas do Drive, como antes.
- **Aviso nos outros sites** (lucafchala.com#44, dash#37, paste#16, url#16) e **status#67**: só no dia do lançamento.
- **Ensaio de carga** ([ENSAIO-DE-CARGA.md](ENSAIO-DE-CARGA.md)), **#267** (vídeo/HEIC/RAW/Live Photo no Google de verdade) e **#178** (Worker de prévia, rollback, primeiro alerta): rodam na máquina do dono ou com a conta da Cloudflare; a rede das sessões não alcança a prévia nem o Google.
- **Lançar:** só com o "pode lançar" do dono.

Os prompts do Cowork, as respostas dadas a ele e as imagens de comparação estão em `~/entrenos-handoff/`, fora do repositório, porque têm o e-mail da editora.
