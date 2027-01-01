// A Política de Privacidade (/privacidade). Mudou o que se promete? Muda o código também.

import { footerLegalLinksHTML, FOOTER_CSS, fontPreloadHTML, fontFaceCSS } from '../html.js';
import { PRIVACY_UPDATED } from '../termos.js';
import { formatDatePT } from '../datas.js';
import { socialMetaHTML } from '../cartao.js';

export function privacyHTML() {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="icon" type="image/svg+xml" href="/icon.svg">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/manifest.json">
  <meta name="theme-color" content="#0a0a0a">
  <title>Política de Privacidade · fotos</title>
  <link rel="canonical" href="https://fotos.lucafchala.com/privacidade">
  ${socialMetaHTML({
    type: 'article',
    title: 'Política de Privacidade · fotos',
    description: 'Quais dados pessoais são tratados em fotos.lucafchala.com, por quanto tempo, com quem são compartilhados e como pedir a remoção de uma foto.',
    url: 'https://fotos.lucafchala.com/privacidade',
  })}
  ${fontPreloadHTML()}
  <style>
    ${fontFaceCSS()}
    *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
    :root{
      --bg-page:#0a0a0a; --text:#f0ebe5; --text-2:#b0a89e; --text-heading:#e0d8d0; --text-strong:#d0c8be;
      --text-muted:#999; --text-dim:#8c8c8c; --text-dim-2:#888888; --border-dim:#1e1e1e; --border-hair:#141414;
      --footer-link:#888; --accent:#c0a060;
      --warn-bg:#0f0d08; --warn-border:#3a3320; --warn-text-strong:#d8c89a;
    }
    @media print, (prefers-color-scheme: light) {
      :root{
        --bg-page:#f0ece8; --text:#1a1715; --text-2:#4a4744; --text-heading:#2a2521; --text-strong:#332d28;
        --text-muted:#6b6460; --text-dim:#66605b; --text-dim-2:#6b6560; --border-dim:#ddd9d4; --border-hair:#e5e1db;
        --footer-link:#6b6460; --accent:#8a6428;
        --warn-bg:#fdf3dc; --warn-border:#e8d1a0; --warn-text-strong:#5c4310;
      }
    }
    body{font-family:'Inter',sans-serif;background:var(--bg-page);color:var(--text);min-height:100vh}
    :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    header{padding:1.25rem 1.5rem}
    .back{display:inline-flex;align-items:center;gap:.35rem;text-decoration:none;color:var(--text-dim-2);font-size:.8rem;letter-spacing:.04em;transition:color .2s;min-height:44px}
    .back:hover{color:var(--text-2)}
    .back svg{width:14px;height:14px}
    main{max-width:680px;margin:0 auto;padding:2rem 1.5rem 6rem}
    h1{font-size:1.5rem;font-weight:600;margin-bottom:.4rem}
    .updated{font-size:.8rem;color:var(--text-dim-2);margin-bottom:2.25rem}
    h2{font-size:1rem;font-weight:600;margin:2.25rem 0 .75rem;color:var(--text-heading)}
    p,li{font-size:.9rem;line-height:1.75;color:var(--text-2)}
    p{margin-bottom:.75rem}
    ul{margin:.25rem 0 .75rem;padding-left:1.25rem}
    li{margin-bottom:.4rem}
    strong{color:var(--text-strong);font-weight:600}
    a{color:var(--accent);text-decoration:none}
    a:hover{text-decoration:underline}
    /* 4.1.5: no meio do texto, link sublinhado (a cor sozinha dava 1,7:1 com o texto ao lado). */
    :is(p,li,td,dd) a:not([class]){text-decoration:underline;text-underline-offset:.15em;text-decoration-thickness:1px}
    :is(p,li,td,dd) a:not([class]):hover{text-decoration-thickness:2px}
    .intro{font-size:.92rem;color:var(--text-muted);line-height:1.7;margin-bottom:.5rem}
    .note{font-size:.82rem;color:var(--text-dim);line-height:1.6;border-left:2px solid var(--border-dim);padding-left:1rem;margin:1rem 0}
    footer{text-align:center;padding:2rem 1rem;border-top:1px solid var(--border-hair);display:flex;gap:1.5rem;justify-content:center;flex-wrap:wrap}
    footer a{color:var(--footer-link);font-size:.8rem;text-decoration:none;letter-spacing:.12em;transition:color .2s;display:inline-flex;align-items:center;min-height:44px}
    footer a:hover{color:var(--text-2)}
    ${FOOTER_CSS}
  </style>
</head>
<body>
  <header>
    <a href="/" class="back">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
      Voltar
    </a>
  </header>
  <main>
    <h1>Política de Privacidade</h1>
    <p class="updated">Atualizada em ${formatDatePT(PRIVACY_UPDATED)}</p>

    <p class="intro">Esta política explica como os dados pessoais são tratados no site <strong>fotos.lucafchala.com</strong>, em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).</p>

    <h2>1. Quem é o responsável</h2>
    <p>O controlador dos dados é <strong>Luca Ferriani Chala</strong> (pessoa física), responsável pela fotografia e pela operação deste site.</p>
    <p>Encarregado pelo tratamento de dados (DPO) e canal para exercer direitos: <a href="mailto:privacidade@lucafchala.com">privacidade@lucafchala.com</a>.</p>

    <h2>2. Quais dados são coletados</h2>
    <p>O site coleta o mínimo necessário, apenas quando você usa um dos formulários:</p>
    <ul>
      <li><strong>Solicitação de remoção de foto:</strong> e-mail, telefone, o motivo escolhido (sou eu na foto, sou responsável por um menor, outro motivo), a mensagem (opcional) e a identificação da foto: o link, o número ou, se você escolher enviar, a própria foto. Se o pedido é feito <strong>pela própria galeria</strong> (“Pedir remoção”, com a foto aberta), os dados são os mesmos, sem o telefone, e a foto é a que você estava vendo. Se você pediu por <strong>WhatsApp, e-mail ou pessoalmente</strong>, eu registro o pedido no mesmo lugar, com o link da foto e, se for preciso para responder, o seu contato.</li>
      <li><strong>Formulário de suporte:</strong> nome (opcional), e-mail (opcional) e a mensagem.</li>
      <li><strong>Código de acesso por e-mail</strong> (só se a verificação anti-robô falhar no seu aparelho e você escolher esse caminho): o e-mail que você digitar, usado <strong>apenas para enviar o código</strong>. O site não guarda o seu e-mail — guarda só, por até 2 horas, um resumo irreversível dele (hash), para impedir que alguém use o site para encher a caixa de entrada de outra pessoa.</li>
      <li><strong>Registro de autorização de uso de imagem:</strong> ao abrir o link do Google Drive de um evento (em qualquer categoria de acesso) ou liberar a galeria própria dos projetos familiares e privados, registramos o seu aceite dos <a href="/termos">Termos de Uso</a> com data e hora, o evento, a versão dos Termos aceita, a <strong>categoria de acesso do projeto</strong> (público, privado ou familiar) e a <strong>autodeclaração</strong> eventualmente aceita (de participação ou de vínculo familiar), além de dados técnicos do acesso (endereço IP, localização aproximada, provedor, navegador/dispositivo, idioma e verificação anti-robô) — e o seu nome, caso você opte por informá-lo. Esses dados servem como <strong>comprovação do consentimento</strong> e não são usados para outra finalidade. Já nas páginas dos <strong>projetos públicos</strong>, a galeria própria abre para qualquer pessoa sem aceite prévio dos Termos — e, por isso, sem registro de aceite; nesses projetos, o registro continua sendo feito quando você abre o link do Drive.</li>
      <li><strong>Envio de fotos pelo site</strong> (nos álbuns com a página <em>“Mandar suas fotos”</em>): os arquivos que você escolhe vão <strong>como estão</strong> para a pasta do evento no Google Drive do responsável — com os dados que o seu aparelho gravou neles, como a data e, se o aparelho registrou, a <strong>localização</strong>; o site só confere o tipo e o tamanho. Quem baixa a foto pelo site a recebe <strong>sem a localização</strong>; o arquivo na pasta do Drive continua com ela. Antes do primeiro envio, registramos o seu aceite da declaração de envio, do mesmo jeito que o registro de autorização acima (data e hora, o evento, a versão dos Termos, a declaração, os dados técnicos do acesso e o nome que você indicar para o crédito, se indicar). O nome do crédito também vai junto de cada arquivo, na descrição dele no Drive. Para retomar um envio interrompido, a página guarda <strong>no seu aparelho</strong> (IndexedDB) uma lista dos arquivos em andamento e dos já enviados nos últimos 30 dias, sem o conteúdo deles; ela some quando você limpa os dados do site.</li>
    </ul>
    <p>Além disso, são usados cookies e medição estritamente funcionais:</p>
    <ul>
      <li><strong>Cookie de sessão</strong> (apenas no painel administrativo, restrito a mim).</li>
      <li><strong>Cookie de contagem de visualização</strong> (<code>fv_…</code>, expira em 1 hora) para não contar a mesma visita várias vezes. A contagem em si é só um número por projeto e por dia — quantas visitas e quantos acessos às fotos —, sem identificar quem visitou; a contagem por dia é apagada depois de 400 dias.</li>
      <li><strong>Cookie de contagem da galeria</strong> (<code>gv_…</code>, expira em 1 hora) para não contar a mesma abertura da galeria várias vezes. A contagem segue a mesma regra: só um número por projeto e por dia — quantas aberturas da galeria e quantos downloads de fotos —, sem identificar ninguém.</li>
      <li><strong>Cookie do álbum restrito</strong> (<code>galeria</code>, expira em 12 horas, assinado e preso ao endereço da galeria daquele projeto): é o que mantém a galeria de projetos familiares e privados liberada depois do aceite dos Termos e da declaração de categoria.</li>
      <li><strong>Cookies do evento só para a turma</strong> (<code>pedido_…</code>, até 30 dias, e <code>acesso_…</code>, até 1 ano, assinados): o primeiro liga o seu pedido de acesso ao aparelho que pediu; o segundo, depois da aprovação, é o que abre o evento naquele aparelho. Ver a seção 3.4.</li>
      <li><strong>Cookies de projeto com acesso controlado</strong> (<code>ctrl_…</code>, para a senha e o código por e-mail, e <code>acesso_…</code>, para o pedido de acesso; 30 dias por padrão, o fotógrafo pode mudar; assinados e presos àquele projeto): mantêm a sua entrada naquele aparelho. Quem erra a senha recebe ainda o <code>entrada_ap</code> (1 hora, um número sorteado), que conta as tentativas daquele aparelho, para não trancar a rede inteira. Nenhum deles leva nome, e-mail ou endereço IP. Ver a seção 3.5.</li>
      <li><strong>Cookies de prévia e de edição do álbum</strong> (<code>previa_…</code>, para quem entrou com a senha de prévia antes do lançamento, e <code>editora_…</code>, para quem entrou com a senha da editora do álbum; até 30 dias, assinados).</li>
      <li><strong>Outras preferências, só no seu aparelho</strong> (<code>localStorage</code> e <code>sessionStorage</code>): as fotos favoritas (<code>galeria:fav:…</code>), o filtro de ano (<code>gal-ano:…</code>), a última foto aberta (<code>gal-ultima:…</code>), o nome de crédito digitado no envio (<code>envio-nome</code>), os avisos e dicas que você já fechou (como <code>fotos:swipe_hint</code>), os álbuns em que você ligou o aviso de fotos novas (<code>fotos:avisos</code>) e a posição e os resultados de busca para quando você volta à página. Não são cookies e somem quando você limpa os dados do site (os de <code>sessionStorage</code>, ao fechar a aba). O Safari e os navegadores do iPhone também os apagam depois de 7 dias sem você abrir o site.</li>
      <li><strong>Cookies da Cloudflare</strong>, a empresa que entrega e protege o site: só aparecem quando ela confere se quem abriu a página é um robô. Nesse caso ela grava o <code>cf_clearance</code> (até 1 ano), que mostra que o navegador passou, e o <code>__cf_ob</code> (até fechar o navegador). O site não lê nenhum dos dois.</li>
      <li><strong>Medição de acesso anônima e sem cookies</strong> (Cloudflare Web Analytics), que não identifica visitantes individualmente.</li>
      <li><strong>Contagem por capítulo</strong>: nos projetos com a galeria dividida em capítulos, as contagens de aberturas e de downloads também são separadas por capítulo. É só um número por projeto, por capítulo e por dia, sem identificar ninguém, e apagado depois de 400 dias, como as demais.</li>
      <li><strong>Última visita, só no seu aparelho</strong> (<code>localStorage</code>, chaves <code>gal-visita:…</code>): a galeria guarda no seu navegador o instante da sua última visita a cada projeto ou capítulo, só para destacar as fotos que chegaram depois. Não é cookie, não é enviado ao servidor e some quando você limpa os dados do site.</li>
      <li><strong>Aviso do navegador de aplicativo, só no seu aparelho</strong> (<code>sessionStorage</code>, chave <code>nav-emb-fechado</code>): se você abre o álbum pelo navegador de dentro de um app (Instagram, Facebook…) e fecha o aviso que explica como abrir no navegador, a página lembra disso até você fechar a aba. O app é reconhecido pelo nome que ele mesmo põe no navegador (o <em>user agent</em>), só no seu aparelho; nada vai ao servidor.</li>
    </ul>
    <p><strong>Dados lidos do Google Drive.</strong> Para montar a galeria, o site lê da pasta do Drive o nome e o tamanho de cada arquivo, o nome da subpasta de créditos (que indica o <strong>autor</strong> da foto) e a <strong>data e hora de captura</strong> gravadas no arquivo. Não lê localização (GPS) nem dados da câmera.</p>
    <p><strong>Cópia da lista de fotos (banco de dados).</strong> Duas tabelas guardam só o que a galeria já mostra: a <em>última lista lida</em> de cada pasta (id, nome do arquivo, medidas, autor, capítulo e data/hora de captura), usada para a galeria continuar funcionando e para perceber fotos que sumiram da pasta, e a lista de <em>fotos apagadas recentemente</em> (as mesmas informações de cada foto, mais o momento em que o sumiço foi percebido), para eu ser avisado. Não há e-mail, localização nem dado de visitante nessas tabelas.</p>

    <h2>3. As fotos dos eventos</h2>
    <p>O tratamento dos dados e imagens obedece à natureza de cada projeto:</p>
    <ul>
      <li><strong>Projetos Familiares:</strong> Conforme o <strong>art. 4º, I, da LGPD</strong>, o tratamento realizado para fins estritamente particulares e não econômicos é isento da aplicação da lei. Protegemos o acesso para garantir a privacidade da família.</li>
      <li><strong>Projetos Privados:</strong> A publicação nas galerias apoia-se no <strong>legítimo interesse</strong> (art. 7º, IX, da LGPD) para entregar o material aos participantes, sustentado pela autodeclaração de participação no acesso.</li>
      <li><strong>Projetos Públicos:</strong> Envolvem fotografias sem expectativa de privacidade de terceiros, preservando os direitos autorais. As páginas e as fotos dessas galerias podem aparecer em buscadores (como o Google), inclusive na busca de imagens; as de projetos familiares e privados ficam fora da indexação, e os downloads não são indexados em nenhum caso. Essas páginas e fotos também podem ser lidas por serviços de inteligência artificial, inclusive para treinar modelos; o site não controla o que esses serviços fazem com elas. Quando alguém pede a remoção de uma foto (ou o responsável decide tirá-la), ela sai da galeria e do mapa do site em até 2 minutos (o tempo de a alteração chegar a todo o site) e o download dela deixa de funcionar (quem já a tinha aberto pode continuar vendo a cópia guardada no próprio navegador por até 4 horas); o resultado no buscador, porém, pode levar um tempo para atualizar, e, quando for urgente, eu solicito a remoção diretamente ao buscador, pela ferramenta de remoção do Google Search Console. A foto original continua guardada no Drive.</li>
    </ul>
    <p><strong>Fotos de terceiros e de menores em álbuns públicos.</strong> Um álbum pode reunir fotos de mais de uma pessoa (a pasta do Drive pode ser colaborativa) e mostrar terceiros e menores de idade. Por isso há sempre um canal de remoção, na própria galeria e no rodapé do evento, e os pedidos de quem é <strong>responsável por um menor</strong> têm prioridade. O autor da foto é avisado do pedido e da decisão, <strong>sem receber os dados de contato</strong> de quem pediu. Remover a foto daqui a tira do site e dos buscadores, mas <strong>não a retira de um modelo de inteligência artificial que já a tenha usado no treino</strong>, nem de cópias que terceiros tenham feito; por isso, quanto antes o pedido chegar, melhor.</p>
    <p>Para uso em portfólio, a exibição segue o legítimo interesse. Qualquer pessoa retratada pode exercer seu direito de oposição solicitando a remoção da imagem pelo canal facilitado no rodapé do evento.</p>

    <h2 id="busca-rosto">3.1. Busca pelo rosto</h2>
    <p>Alguns álbuns públicos têm o botão <em>“Achar minhas fotos pelo rosto”</em>: você envia uma selfie e o site mostra as fotos do álbum em que você provavelmente aparece. O rosto é um <strong>dado biométrico</strong>, um dado pessoal sensível (art. 5º, II, e art. 11 da LGPD), e por isso a busca funciona assim:</p>
    <ul>
      <li><strong>Só com o seu consentimento.</strong> A busca só começa depois que você marca a caixa de autorização, a cada vez, e a caixa diz para que serve: procurar as suas fotos naquele álbum, naquela hora (ou, para sair da busca, guardar o código do seu rosto só para isso). Se você usar a câmera, o site pega <strong>três quadros em sequência</strong> (de frente, virar, sorrir), sem gravar vídeo. A selfie (ou os quadros) é reduzida no seu aparelho, enviada à <strong>Amazon Rekognition</strong> (Amazon Web Services, região de São Paulo) só para a comparação e <strong>não é guardada</strong> nem pelo site nem pela Amazon. Você pode retirar o consentimento quando quiser (art. 8º, §5º, da LGPD), saindo da busca pelo link <em>“Não quero aparecer na busca”</em> ou por <a href="mailto:privacidade@lucafchala.com">privacidade@lucafchala.com</a>.</li>
      <li><strong>Prova do consentimento.</strong> Como cabe ao responsável provar que você consentiu (art. 8º, §2º, da LGPD), cada busca e cada saída grava no registro de consentimento o texto exato da caixa marcada, a data e hora, o álbum e os mesmos dados técnicos do acesso da seção 2 (endereço IP, localização aproximada, provedor, navegador). <strong>Nunca a selfie</strong> nem o resultado da busca. O prazo é o dos outros registros de autorização (seção 5).</li>
      <li><strong>Menores de 18 anos.</strong> A busca é para cada um achar as próprias fotos. Quem tem menos de 18 anos só deve usá-la com o conhecimento e a concordância do responsável, e a caixa de autorização diz isso. Para crianças (até 12 anos incompletos), o consentimento é do responsável (art. 14, §1º, da LGPD): é ele quem deve fazer a busca.</li>
      <li><strong>O índice do álbum.</strong> Para a comparação, cada rosto das fotos do álbum vira um código numérico (um “vetor”), guardado na Amazon Rekognition. O código não traz nome nem identifica ninguém sozinho: só diz em qual foto há um rosto parecido. Ele é montado por uma rotina automática do responsável (que roda no GitHub Actions) a partir das fotos do álbum e acompanha o álbum: foto ocultada (inclusive quando um pedido de remoção é atendido) sai do índice na execução seguinte da rotina, mesmo com a busca desligada; foto apagada ou tirada da pasta do Drive deixa de aparecer na busca, e os rostos dela são apagados do índice depois de 30 dias fora do álbum.</li>
      <li><strong>Quem aparece nas fotos.</strong> O índice inclui o rosto de quem aparece nas fotos públicas do álbum, mesmo de quem nunca usou a busca; o site não confere, rosto por rosto, se há um termo assinado para cada pessoa. Esse tratamento se apoia no consentimento específico do titular ou, no caso de menores, do responsável legal (art. 11, I, e art. 14, §1º, da LGPD), coletado no termo de autorização de imagem (<a href="/legal/autorizacao-de-imagem">modelos</a>), e qualquer pessoa pode sair da busca a qualquer momento pelo link <em>“Não quero aparecer na busca”</em>.</li>
      <li><strong>Você pode sair da busca.</strong> Pelo link <em>“Não quero aparecer na busca”</em>, no mesmo botão, você envia uma selfie e o site tira o seu rosto do índice; ninguém mais acha as suas fotos pela busca, nem as que chegarem depois: a cada leva de fotos novas, os rostos parecidos com o seu são apagados do índice antes de a busca os mostrar. Para isso o seu rosto fica guardado, só para esse fim, junto com o índice do álbum. O site não guarda quais eram as suas fotos. Como o pedido aceita qualquer foto de rosto, o responsável vê a data de cada saída (nunca a foto) e pode desfazer uma que tenha sido feita por outra pessoa no seu lugar. Se a página do álbum não mostrar mais a busca, peça por <a href="mailto:privacidade@lucafchala.com">privacidade@lucafchala.com</a>; o pedido por e-mail vale sempre.</li>
      <li><strong>Resultado aproximado.</strong> A comparação é automática e pode errar para os dois lados; ela não identifica pessoas por nome e não toma decisão nenhuma sobre você.</li>
      <li><strong>Use só com o seu rosto.</strong> Procurar outra pessoa sem a autorização dela não é permitido: a busca existe para cada um achar as próprias fotos.</li>
      <li><strong>“Ver minhas fotos” neste aparelho.</strong> O resultado fica guardado no seu navegador e vale por 30 dias (depois disso o site não o usa e o apaga na próxima vez que você abrir o álbum), com a lista das fotos e até quatro códigos de rostos <strong>do índice do álbum</strong> (nunca a selfie). Quando chegam fotos novas, o site usa esses códigos para procurar as novas, sem pedir outra selfie. “Esquecer neste aparelho” apaga tudo.</li>
    </ul>

    <h2 id="aviso-fotos">3.2. Aviso de fotos novas</h2>
    <p>Nos álbuns que têm o botão <em>“Avisar quando chegar foto nova”</em>, você pode receber uma notificação no celular ou no computador. Só funciona se você tocar no botão e o navegador pedir a sua permissão. O site guarda o endereço de entrega que o seu navegador cria para isso (um link do serviço de notificação do Google, da Apple, da Mozilla ou da Microsoft) e as chaves que cifram o aviso, sem nome, e-mail ou telefone. O texto vai cifrado: o serviço de notificação não o lê. Para parar, toque de novo no botão (“Desligar”) ou bloqueie as notificações do site no navegador; o endereço é apagado na hora ou quando o serviço de notificação o recusar, é apagado junto com o álbum, e vence sozinho se passar 400 dias sem que um aviso seja entregue a ele. Base legal: o seu consentimento (art. 7º, I, da LGPD).</p>

    <h2 id="busca-fotos">3.3. Busca nas fotos e moderação</h2>
    <p>Nos álbuns que têm o campo <em>“Procurar nas fotos”</em>, você pode achar uma foto pelo que aparece nela: um número de camisa, uma palavra de uma faixa, uma coisa ou uma cena (palco, bolo, bola). Para isso:</p>
    <ul>
      <li><strong>Cada foto pública do álbum é lida uma vez pela Amazon Rekognition</strong> (Amazon Web Services, região de São Paulo), a partir de uma cópia reduzida, pela mesma rotina automática da seção 3.1: conforme o que o projeto tem ligado, as palavras e números que aparecem nela e as coisas e cenas reconhecidas. Com a busca nas fotos desligada no projeto, as fotos dele não são lidas para isso. <strong>Não envolve rosto</strong>: nada aqui identifica pessoas.</li>
      <li><strong>O que fica guardado</strong> é só o resultado, em texto (as palavras e os nomes das coisas), no banco de dados do site. A imagem não é guardada pela Amazon. Um nome escrito num crachá ou numa faixa pode aparecer entre as palavras lidas, como já aparece para quem olha a foto.</li>
      <li><strong>O que você digita na busca não é guardado.</strong></li>
      <li><strong>Moderação.</strong> A checagem automática de conteúdo impróprio está <strong>desligada desde 18/11/2026</strong>: hoje quem confere as fotos é o responsável, olhando. Quando ligada, ela faz mais uma leitura de cada foto nova e, se marcar uma foto como possivelmente imprópria, o responsável pelo site recebe um aviso e decide. O site não esconde nem apaga nada sozinho.</li>
      <li><strong>Por quanto tempo:</strong> enquanto a foto estiver no álbum. Foto oculta ou removida sai da busca na atualização seguinte, e apagar o álbum apaga a busca dele.</li>
      <li><strong>Base legal:</strong> o legítimo interesse (art. 7º, IX, da LGPD), o mesmo da publicação do álbum: o que é lido é o que qualquer pessoa já vê na foto pública. A moderação, quando ligada, serve para proteger quem aparece nas fotos, especialmente os menores (art. 14). Se você não quer que uma foto sua seja lida, peça a remoção dela pelo canal da galeria.</li>
    </ul>

    <h2 id="acesso-aprovacao">3.4. Evento só para a turma (pedido de acesso com a confirmação do rosto)</h2>
    <p>Alguns álbuns têm um evento que só abre para quem foi aprovado (por exemplo, a festa de formatura de uma turma). Para entrar, você pede acesso pela própria página do evento:</p>
    <ul>
      <li><strong>O que você envia:</strong> o seu nome, um recado opcional (“quem é você”) e a <strong>confirmação do rosto</strong>: a câmera abre na própria página (não dá para escolher uma foto da galeria) e tira três fotos, uma de frente e duas fazendo o que a página pede (virar o rosto e sorrir, numa ordem sorteada), reduzidas no seu aparelho antes de subir. A câmera desliga assim que a última foto sai. O site anota também uma descrição curta do aparelho (por exemplo, “iPhone · Safari”), para quem aprova reconhecer o aparelho depois. <strong>O endereço IP não é guardado</strong> com o pedido.</li>
      <li><strong>Para que servem as fotos:</strong> para quem aprova (o responsável pelo site ou a editora do álbum) ver que quem pediu é mesmo quem diz ser, e que é uma pessoa de verdade na frente da câmera, não uma foto. Elas ficam guardadas de forma privada na Cloudflare, são vistas só por essas duas pessoas e <strong>são apagadas assim que uma delas decide o pedido</strong> (aprovado ou recusado), ou quando o pedido, sem decisão, é recusado sozinho, em no máximo 7 dias. Quando o acesso é liberado na hora pela comparação do rosto (abaixo), elas ficam para quem aprova conferir e são apagadas quando ele confere, ou em no máximo 7 dias. Apagar o evento também as apaga.</li>
      <li><strong>A prova do seu aceite:</strong> o site guarda no registro de consentimento o texto exato da caixa de autorização que você marcou, a data, a versão dos Termos e o nome que você digitou. <strong>Sem o endereço IP, sem a sua localização e sem os dados do navegador</strong>. Serve para provar que você autorizou (art. 8º, §2º, da LGPD) e fica pelo mesmo prazo dos outros aceites (seção 5).</li>
      <li><strong>Procurar nas fotos da festa (ao enviar o pedido, desde 13/12/2026):</strong> nos eventos com a busca pelo rosto ligada, ao enviar, a foto de frente vai à <strong>Amazon Rekognition</strong>, na região de São Paulo, que compara o rosto com o índice das fotos do próprio evento (o da seção 3.1) e responde em quantas fotos você aparece. <strong>Se você aparece em ao menos uma, o acesso é liberado na hora</strong>, e a festa já abre nas fotos em que você aparece (a mesma lista da busca pelo rosto, guardada só no seu aparelho); se não, o pedido fica para quem aprova, que decide olhando as fotos (e também pode pedir essa comparação). A Amazon compara e não guarda a foto, e ela não entra em índice nenhum. A foto de quem saiu da busca pelo rosto também é enviada e comparada, que é como o site reconhece a saída; nesse caso as fotos em que a pessoa apareceria não são contadas nem mostradas, e o pedido fica para quem aprova.</li>
      <li><strong>A lista da turma:</strong> o responsável pode colar a lista de nomes dos formandos. Ela só serve para marcar o pedido como “na lista” ou “fora da lista”, como uma dica para quem aprova; não aprova ninguém sozinha. Fica no banco de dados do site, vista só pelo responsável e pela editora, e é apagada junto com o evento.</li>
      <li><strong>Mudou de ideia?</strong> Enquanto o pedido espera, você pode cancelá-lo na própria página, no aparelho em que pediu: o pedido e as três fotos são <strong>apagados na hora</strong>. Fica só a prova do aceite, como nos outros casos.</li>
      <li><strong>Depois da aprovação:</strong> o site guarda o nome aprovado, se ele está na lista, o recado, a descrição de cada aparelho aprovado e as datas. O acesso vale só no aparelho que pediu (um cookie, seção 2); cada nome tem um limite de aparelhos. <strong>Entrou num aparelho emprestado?</strong> Toque em <em>“Sair deste aparelho”</em>, no alto da página: ele deixa de ver as fotos, e o que o site guardou nele é apagado. Quem aprova pode tirar o acesso de um aparelho ou de uma pessoa a qualquer momento, e fechar o evento para todo mundo.</li>
      <li><strong>O que isso protege, e o que não protege:</strong> o pedido com a confirmação do rosto impede que alguém entre pelo site digitando o nome de outra pessoa. Ele <strong>não</strong> impede que quem já entrou mostre a tela, faça print ou repasse uma foto baixada.</li>
      <li><strong>Base legal:</strong> o seu consentimento (art. 7º, I, da LGPD), dado na caixa de autorização do pedido, e o legítimo interesse do responsável em restringir o evento a quem ele se destina (art. 7º, IX). Muitos dos que pedem são menores de idade: o tratamento segue o seu melhor interesse (art. 14), com finalidade única e o menor prazo possível. As fotos mostram o seu rosto, um dado biométrico quando comparado por meio técnico (art. 5º, II): a busca nas fotos da festa se apoia no seu consentimento específico e destacado (art. 11, I), dado na mesma caixa de autorização, que diz isso com todas as letras. O site não guarda as três fotos além da decisão de quem aprova (ou, na liberação na hora, além da conferência, no máximo 7 dias), nem o resultado da comparação além do pedido.</li>
      <li><strong>A busca pelo rosto dentro do evento</strong> (quando ligada) funciona como a da seção 3.1, com um índice só do evento; quem saiu da busca do álbum também fica fora da busca do evento, e sair em um sai dos dois.</li>
    </ul>

    <h2 id="acesso-projeto">3.5. Projeto com acesso controlado (senha, código por e-mail ou pedido de acesso)</h2>
    <p>Alguns projetos só abrem para quem passa por uma porta que o fotógrafo escolheu. Pode haver mais de uma ao mesmo tempo, e entrar por qualquer uma basta:</p>
    <ul>
      <li><strong>Senha:</strong> você digita a senha que o fotógrafo te passou. O site guarda a senha só como um resumo irreversível (hash) e compara; a que você digita não é guardada. O seu endereço IP serve apenas para limitar tentativas erradas, numa janela de no máximo 24 horas, e não fica guardado depois.</li>
      <li><strong>Código por e-mail:</strong> você digita o seu e-mail; se ele estiver na lista que o fotógrafo cadastrou (um endereço, ou o domínio de uma escola ou empresa), você recebe um código de 6 números, que vale 10 minutos e aceita poucas tentativas. <strong>O e-mail que você digita é usado apenas para enviar o código e não é guardado</strong>: só o resumo irreversível (hash) dele dá nome ao limite de envios por endereço, por até 2 horas. O site responde da mesma forma esteja o e-mail na lista ou não, para não revelar quem foi cadastrado, e o envio passa pelo Resend (seção 4).</li>
      <li><strong>A lista de e-mails e domínios</strong> é do fotógrafo: ele a cadastrou para quem quis convidar. Fica no banco de dados do site, é vista só por ele e é apagada junto com o projeto ou quando ele a muda ou esvazia. Ela não vai para o arquivo de backup do painel nem para nenhuma página (entra, como o resto do banco de dados, nas cópias completas do banco que o responsável venha a fazer).</li>
      <li><strong>Pedido de acesso:</strong> o mesmo da seção 3.4 (nome, confirmação do rosto pela câmera e aprovação), num projeto comum; a caixa de autorização diz “fotos deste projeto”, e valem as mesmas regras de retenção e apagamento.</li>
      <li><strong>Base legal:</strong> para a senha e o código, o legítimo interesse do fotógrafo em restringir o projeto a quem ele quis (art. 7º, IX) e, no código, o seu próprio pedido (art. 7º, V); para o pedido de acesso, o seu consentimento (art. 7º, I), como na seção 3.4.</li>
      <li><strong>Sair:</strong> quem entrou por qualquer uma das portas sai pelo <em>“Sair deste aparelho”</em>, no alto da página; o que o site guardou nesse navegador é apagado.</li>
      <li><strong>Validade da galeria:</strong> o fotógrafo pode marcar até quando a galeria fica disponível. Passada a data, o público deixa de abrir a página, as fotos e os downloads, e <strong>nada é apagado</strong>: ele pode reabrir a qualquer momento. A data não envolve nenhum dado seu.</li>
    </ul>

    <h2>4. Com quem os dados são compartilhados</h2>
    <p>Para funcionar, o site utiliza serviços de terceiros que podem processar dados:</p>
    <ul>
      <li><strong>Google Drive</strong> — hospeda e disponibiliza as fotos e os vídeos dos eventos, e recebe os que você envia pela página do álbum (guardados na conta do responsável pelo site, que é uma conta pessoal do Google). Os vídeos da galeria tocam no próprio site, a partir de uma cópia guardada na Cloudflare; só se essa reprodução falhar a página usa o player do Google Drive, carregado apenas quando você toca para reproduzir. A partir daí, o Google passa a ser um terceiro que recebe os dados do seu acesso, e vale a <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Política de Privacidade do Google</a>.</li>
      <li><strong>Resend</strong> — envio dos e-mails das solicitações, do suporte e dos códigos de acesso.</li>
      <li><strong>Serviços de notificação do navegador (Google, Apple, Mozilla, Microsoft)</strong> — só para quem liga o aviso de fotos novas: entregam a notificação ao seu aparelho, cifrada. Ver a seção 3.2.</li>
      <li><strong>Amazon Web Services (Amazon Rekognition)</strong> — na região de São Paulo, só nos álbuns que têm as buscas: guarda o índice de rostos dos álbuns; na busca pelo rosto, compara a selfie com esse índice (seção 3.1); no pedido de acesso, compara a foto de frente com o índice do evento assim que o pedido é enviado (seção 3.4); na busca nas fotos, lê uma vez cada foto pública para achar palavras, números, coisas e cenas e, quando a moderação está ligada, conteúdo impróprio (seção 3.3).</li>
      <li><strong>GitHub (GitHub Actions)</strong> — roda as rotinas automáticas que leem as fotos e os vídeos: a que monta o índice e as buscas baixa cada foto (reduzida, até 2400 px) dos álbuns que têm essas buscas e a envia à Amazon; a que prepara as versões leves baixa os vídeos originais. Os arquivos ficam só na máquina temporária de cada execução.</li>
      <li><strong>YouTube (Google)</strong> — só em projetos que têm um vídeo na página. A imagem de capa do vídeo vem do YouTube junto com a página; o player em si só é carregado quando você clica em reproduzir, no modo de privacidade aprimorada (<code>youtube-nocookie.com</code>). A partir daí vale a <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Política de Privacidade do Google</a>.</li>
      <li><strong>Cloudflare</strong> — hospedagem do site, guarda de <strong>cópias das fotos e dos vídeos</strong> dos álbuns (miniaturas e, quando alguém baixa uma foto ou toca um vídeo, o arquivo) para a galeria abrir rápido — a cópia da foto só nasce no primeiro pedido e some sozinha em 30 dias (as miniaturas, em 7); as versões leves e as capas de vídeo, preparadas de antemão, não têm prazo; e todas são apagadas quando a foto ou o vídeo é ocultado, removido a pedido ou apagado do Drive (o vídeo que só muda de pasta, ou cujo projeto é excluído, deixa de aparecer no site, mas a versão leve fica guardada até ser apagada a pedido ou à mão) —, medição anônima de acesso e proteção contra robôs (Turnstile). O Turnstile verifica sinais do navegador para distinguir pessoas de robôs, sem coletar dados para publicidade. Na maior parte dos acessos isso acontece sem nenhuma ação sua; quando a Cloudflare julga necessário, ele pode pedir uma confirmação simples (como marcar uma caixa). Consulte o <a href="https://www.cloudflare.com/turnstile-privacy-policy/" target="_blank" rel="noopener">Adendo de Privacidade do Turnstile da Cloudflare</a>.</li>
    </ul>
    <p>Os dados não são vendidos nem usados para publicidade.</p>

    <h2>4.1. Transferência internacional de dados</h2>
    <p>Os serviços listados acima são operados, em sua maioria, por empresas <strong>sediadas nos Estados Unidos</strong>, com infraestrutura distribuída globalmente. Isso significa que os seus dados — inclusive as fotografias — são tratados fora do Brasil. As cópias das fotos que o site guarda na Cloudflare ficam num armazenamento no leste da América do Norte. A Amazon Rekognition processa na região de <strong>São Paulo</strong>, onde fica o índice de rostos, mas a empresa também é estadunidense.</p>
    <p>Para a Cloudflare e o Resend, a transferência se apoia no <strong>art. 33, inciso II, alíneas “a” e “b”, da LGPD</strong>: eles oferecem cláusulas contratuais de proteção de dados (<em>Data Processing Agreements</em>). A conta do Google Drive usada aqui é <strong>pessoal</strong>, e contas pessoais não têm esse acordo: para o que está no Drive valem os termos e a política de privacidade do Google. Os demais seguem os próprios termos de serviço e de privacidade.</p>

    <h2>4.2. Decisões automatizadas</h2>
    <p><strong>Há uma</strong>: a entrada pela confirmação do rosto, nos eventos e projetos com pedido de acesso e busca pelo rosto ligada (seção 3.4). O critério é um só: se o rosto da foto de frente é reconhecido em ao menos uma foto do próprio evento, o acesso é liberado na hora, sem uma pessoa decidir antes. A comparação pode errar; por isso quem aprova pode conferir depois as fotos de quem entrou assim e tirar o acesso. A comparação nunca recusa ninguém: quem não é reconhecido fica para uma pessoa decidir. Se quiser a revisão do que aconteceu com o seu pedido (art. 20 da LGPD), escreva para <a href="mailto:privacidade@lucafchala.com">privacidade@lucafchala.com</a>.</p>
    <p>No resto não há decisão automática sobre você. A busca pelo rosto (seção 3.1) só sugere fotos para você conferir, e a moderação (seção 3.3), quando ligada, só avisa o responsável, que decide. A verificação anti-robô (Turnstile) apenas distingue pessoas de programas para liberar um formulário — e, se ela falhar, você pode receber um código por e-mail e seguir, ou usar o caminho humano: <a href="https://wa.me/5511989211178" target="_blank" rel="noopener">WhatsApp</a> ou e-mail, indicados na própria tela.</p>

    <h2>5. Por quanto tempo guardamos</h2>
    <ul>
      <li><strong>Solicitações de remoção:</strong> mantidas enquanto necessárias para atender ao pedido e <strong>apagadas automaticamente em até 6 meses após a resolução</strong>. Da foto removida fica só a identificação do arquivo (código, nome e tamanho), sem nenhum dado de quem pediu, para ela não voltar ao ar.</li>
      <li><strong>Cópia da lista de fotos de cada pasta:</strong> uma linha por pasta, substituída a cada atualização e apagada junto com o projeto.</li>
      <li><strong>Fotos apagadas recentemente:</strong> registradas por <strong>30 dias</strong> e apagadas automaticamente depois disso (ou junto com o projeto).</li>
      <li><strong>Pedido de acesso a um evento só para a turma:</strong> as três fotos do rosto são apagadas quando quem aprova decide, ou em no máximo 7 dias sem decisão; se o acesso foi liberado na hora, quando quem aprova confere, ou em no máximo 7 dias; e junto com o evento, se ele for apagado. O pedido decidido (nome, recado, aparelho, datas, o desafio pedido e, se quem aprova procurou, em quantas fotos da festa o rosto aparece; sem foto nenhuma) é apagado 30 dias depois da decisão. O cadastro de quem foi aprovado e a lista da turma ficam enquanto o evento existir e são apagados junto com ele.</li>
      <li><strong>Busca pelo rosto:</strong> a selfie da busca não é guardada. O índice de rostos de um álbum não tem prazo: o site não o apaga, nem quando o álbum é excluído ou a busca é desligada (nesses casos a busca deixa de funcionar). Saem dele, um a um: quem pede para sair (na hora), os rostos de foto ocultada e os de foto que passou 30 dias fora do álbum. Quem não quiser estar nele sai a qualquer momento pelo link <em>“Não quero aparecer na busca”</em> ou, se o álbum não mostrar mais a busca, por <a href="mailto:privacidade@lucafchala.com">privacidade@lucafchala.com</a>. O rosto de quem pediu para sair da busca fica guardado só para isso, junto com o índice.</li>
      <li><strong>Mensagens de suporte:</strong> não ficam armazenadas no sistema do site — são entregues por e-mail para mim.</li>
      <li><strong>E-mail do código de acesso</strong> (o do portão do Drive e o de um projeto com acesso controlado): não fica armazenado no site; o resumo (hash) usado para limitar envios some em até 2 horas. A lista de e-mails que o fotógrafo cadastra num projeto fica enquanto ele a mantiver e é apagada junto com o projeto.</li>
      <li><strong>Registros de autorização de uso de imagem:</strong> mantidos como comprovação do consentimento durante o prazo em que a autorização pode ser questionada e <strong>apagados automaticamente após 5 anos</strong>. Uma cópia deles também entra no arquivo de backup do site: fica guardado pelo responsável, protegido, e segue o mesmo prazo de 5 anos.</li>
    </ul>

    <h2>6. Seus direitos</h2>
    <p>O art. 18 da LGPD garante a você, <strong>gratuitamente e sem precisar criar conta</strong>:</p>
    <ul>
      <li><strong>Confirmação</strong> de que existe (ou não) tratamento de dados seus;</li>
      <li><strong>Acesso</strong> aos dados que tenho sobre você;</li>
      <li><strong>Correção</strong> de dados incompletos, inexatos ou desatualizados;</li>
      <li><strong>Anonimização, bloqueio ou eliminação</strong> de dados desnecessários, excessivos ou tratados fora da lei;</li>
      <li><strong>Portabilidade</strong> a outro fornecedor, mediante requisição expressa;</li>
      <li><strong>Eliminação</strong> dos dados tratados com o seu consentimento;</li>
      <li><strong>Informação</strong> sobre com quem os dados são compartilhados (está na seção 4 acima);</li>
      <li><strong>Informação</strong> sobre o que acontece se você não consentir — no caso do acesso às fotos, sem o aceite dos Termos o link do Drive não é liberado, mas isso <em>não</em> impede você de pedir a remoção de uma foto sua;</li>
      <li><strong>Revogação do consentimento</strong>, a qualquer momento;</li>
      <li><strong>Oposição</strong> a tratamento feito com base no legítimo interesse — este é o direito que se aplica se você aparece numa foto e nunca preencheu nada aqui.</li>
    </ul>
    <p>Para exercer qualquer um deles, escreva para mim em <a href="mailto:privacidade@lucafchala.com">privacidade@lucafchala.com</a> ou me chame no <a href="https://wa.me/5511989211178" target="_blank" rel="noopener">WhatsApp</a>.</p>
    <p><strong>Para pedir a remoção de uma foto sua</strong>, o caminho mais rápido é o botão <em>“Solicitar remoção de foto”</em> no rodapé da página de cada evento ou, na galeria, o link <em>“Pedir remoção”</em> com a foto aberta. O pedido chega a mim e a foto <strong>continua na galeria até eu decidir</strong>; quem se declara <strong>responsável por um menor</strong> na foto tem prioridade. Eu decido, você recebe a resposta por e-mail e o autor da foto é avisado, sem receber os seus dados de contato. Se a foto sai, ela sai de todos os projetos do site em que o mesmo arquivo aparece. Respondo em até <strong>15 dias</strong>.</p>
    <p>Para confirmar que o pedido é mesmo seu, posso pedir alguma informação que ajude a te identificar na foto (o evento, o número da imagem). <strong>Não peço documento de identidade como primeiro passo</strong> — exigir RG ou CPF de quem está justamente pedindo menos exposição seria coletar mais dados do que o necessário.</p>

    <h2>6.1. Se você não concordar com a minha resposta</h2>
    <p>Você pode apresentar reclamação à <strong>Autoridade Nacional de Proteção de Dados (ANPD)</strong>, em <a href="https://www.gov.br/anpd/" target="_blank" rel="noopener">gov.br/anpd</a>, ou aos órgãos de defesa do consumidor. Se eu recusar algum pedido, explico o motivo por escrito, citando o fundamento legal — você não vai receber um “não” sem justificativa.</p>

    <h2>7. Alterações nesta política</h2>
    <p>Esta política pode ser atualizada para refletir mudanças no site ou na legislação. A data de atualização no topo indica a versão vigente.</p>

    <h2>8. Menores de idade</h2>
    <p>Os eventos fotografados (formaturas, eventos escolares e familiares) podem incluir <strong>crianças e adolescentes</strong>. O tratamento da imagem de menores observa o <strong>art. 14 da LGPD</strong> e o seu melhor interesse: o consentimento é dado pelos <strong>pais ou pelo responsável legal</strong> — coletado, quando aplicável, junto à instituição contratante no momento do evento e/ou no aceite dos <a href="/termos">Termos de Uso</a> feito por quem acessa as fotos na condição de responsável.</p>
    <p>Pedidos de remoção de imagens de menores têm <strong>prioridade</strong> e podem ser feitos a qualquer momento por um responsável, pelo botão <em>“Solicitar remoção de foto”</em> no rodapé do evento ou por <a href="mailto:privacidade@lucafchala.com">privacidade@lucafchala.com</a>.</p>
    <p id="responsaveis"><strong>Para pais e responsáveis.</strong> O site não tem conta de visitante, conversa, comentário, anúncio nem venda. O risco para um menor é a exposição: um álbum público abre para qualquer pessoa, pode aparecer em buscadores, e as fotos mandadas pela turma entram sem revisão prévia. A busca pelo rosto é opcional, e dá para sair dela (seção 3.1). Para tirar uma foto, abra-a, toque em <em>“Pedir remoção”</em> e marque que você é o responsável. Foto que mostre violência, humilhação ou abuso eu tiro assim que leio o aviso, antes de analisar o pedido. A avaliação do site diante do ECA Digital está em <a href="/legal/eca-digital">Legal</a>.</p>

    <h2>9. Como os dados são protegidos</h2>
    <p>As medidas não são genéricas — cada uma está implementada e descrita em detalhe na <a href="/legal/seguranca-da-informacao">política de segurança da informação</a>, com o ponteiro para o trecho de código que a executa:</p>
    <ul>
      <li><strong>Conexão sempre cifrada</strong> (HTTPS obrigatório) e política de segurança de conteúdo restritiva em todas as páginas.</li>
      <li><strong>Acesso às fotos protegido no servidor</strong>: o link do Google Drive não fica no código da página — ele só é liberado após a verificação anti-robô e o aceite dos Termos.</li>
      <li><strong>Painel administrativo</strong> com senha derivada por PBKDF2 (100 mil iterações), sessão curta e limite de tentativas com alerta por e-mail.</li>
      <li><strong>Coleta mínima</strong>: a mensagem de suporte não é guardada em banco nenhum, e a foto enviada num pedido de remoção não é armazenada — trafega apenas no e-mail.</li>
      <li><strong>Metadados removidos</strong>: se você envia uma foto para pedir a remoção, os metadados EXIF (que costumam incluir <strong>a localização por GPS</strong> de onde a foto foi tirada, o modelo do aparelho e a hora exata) são <strong>apagados no servidor</strong> antes de qualquer coisa. Você está pedindo menos exposição, não mais.</li>
      <li><strong>Apagamento automático</strong> dos prazos da seção 5, executado por rotina diária — com verificação de que a rotina de fato rodou.</li>
    </ul>

    <h2>10. Incidentes de segurança</h2>
    <p>Caso ocorra um incidente que possa acarretar risco ou dano relevante aos titulares, comunicarei a <strong>ANPD</strong> e as pessoas afetadas em até <strong>3 dias úteis</strong> do meu conhecimento do fato, conforme o art. 48 da LGPD e a Resolução CD/ANPD nº 15/2024. A comunicação dirá o que aconteceu, quais dados foram afetados e o que fazer a respeito.</p>
    <p>Suspeitas de vulnerabilidade podem ser reportadas a <a href="mailto:security@lucafchala.com">security@lucafchala.com</a> — há chave PGP e política de divulgação responsável no <a href="/.well-known/security.txt">security.txt</a>.</p>

    <p class="note">Em caso de dúvida sobre seus dados, fale comigo — a remoção de fotos e o atendimento a pedidos são gratuitos e simples.</p>
  </main>
  <footer>
    <a href="/">fotos · lucafchala</a>
    ${footerLegalLinksHTML()}
  </footer>
</body>
</html>`;
}
