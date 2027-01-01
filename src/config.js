// ---------------------------------------------------------------------------
// Constantes de configuração do Worker
// ---------------------------------------------------------------------------
// O módulo de entrada de um Worker só pode exportar função ou classe — um
// `export const` em index.js derruba o workerd na inicialização. Por isso
// essas constantes moram aqui e não lá. Constante nova: sempre neste arquivo.

// Segredo curto é pior que nenhum (o painel jura "protegido" mas é forçável).
// 32 caracteres aleatórios torna a força bruta offline inviável.
export const SIGNING_SECRET_MIN_LENGTH = 32;

// Nonce do portão do Drive: 2h cobre quem lê a página com calma e ainda torna
// o token inútil como ferramenta de varredura no dia seguinte.
export const DRIVE_NONCE_TTL_SECS = 7200;

// Formulários públicos: 7 dias, porque a galeria fica aberta no celular e a pessoa
// volta depois. Com 2 h, a selfie da busca e o pedido de remoção eram recusados e o
// que ela preencheu se perdia. O prazo não segura robô (é só pedir a página de novo);
// quem segura é o Turnstile de cada envio e os limites por IP. Piso de 3 s contra
// automação: nenhum humano preenche e envia mais rápido que isso.
export const FORM_TOKEN_TTL_SECS = 7 * 86400;
export const FORM_TOKEN_MIN_AGE_SECS = 3;
// O pedido de acesso com câmera é a exceção: o token carrega o desafio sorteado, e um
// desafio que valesse dias daria tempo de preparar o vídeo certo.
export const ACESSO_TOKEN_TTL_SECS = 7200;

// Valores de partida de um projeto novo, e de qualquer campo que falte num
// projeto antigo. A criação passa isto como base; a edição passa o projeto
// existente.
export const DEFAULT_EVENT = {
  title: '', longDescription: '',
  driveUrl: '', driveUrlInstagram: '', driveUrlVideos: '', youtubeId: '', youtubeMais: [], date: '', eventCredits: '',
  projectUrl: '', promisedDate: '', visible: true, comingSoon: false, status: 'entregue',
  accessType: 'public', category: '', internalNotes: '', pinned: false, galeriaCreditos: '', galeriaAjusteHorario: '', galeriaOrdem: '', tagsTopo: '', galeriaAbertura: '', galeriaEstilo: 'mosaico', galeriaRecado: '', destaqueMaximo: false, lancarEm: '', lancarContagem: false, pixChave: '', pixNome: '', pixCidade: '', buscaRosto: false, buscaTexto: false, galeriaCapitulos: false, nomesAmigaveis: false, galeriaAtualizacaoAuto: true, galeriaPeriodo: 600, photoAlts: [], fotosOcultas: [], ocultasPendentes: [], faixaFotos: [],
  // Evento só para quem foi aprovado (v6.3.0, src/acesso.js): o álbum onde ele
  // aparece, os aparelhos por pessoa, a geração dos cookies ("Fechar todos"
  // soma 1) e o cartão com cadeado na linha do tempo do álbum.
  albumPai: '', aparelhosPorPessoa: 2, acessoGeracao: 0, cartaoNoAlbum: true,
  // Controle de acesso por projeto (#136, src/controle.js) e validade da galeria
  // (#441). Fora daqui, um PUT sem estes campos os apagaria (withEventDefaults só
  // carrega as chaves deste objeto). A senha (hash) e as gerações não entram: só
  // o servidor mexe nelas, e o `...existing` do PUT as preserva.
  controleEmail: false, controleAprovacao: false, controleDias: 0, disponivelAte: '',
  photosAlert: { active: false, addedAt: null, expiresAfterHours: 24, kind: 'fotos' },
};

// Chave PÚBLICA do widget Turnstile (site key) — vai para o HTML de propósito;
// a secreta é o TURNSTILE_SECRET_KEY, que só existe como secret do Worker.
// Uma constante só para as duas páginas que desenham o widget (projeto e
// /suporte): eram duas cópias da mesma string, e trocar a chave no painel da
// Cloudflare atualizaria uma e esqueceria a outra — o formulário que ficasse
// com a velha recusaria todo envio.
export const TURNSTILE_SITE_KEY = '0x4AAAAAADg-tbuoPRO9s2I5';

// Apresentação do álbum (v3.3, src/ui/album.js): o estilo da primeira tela e o
// recado do rodapé. O estilo é escolhido no painel e muda sem deploy.
// O primeiro é o padrão (o escolhido para o álbum da turma).
export const GALERIA_ESTILOS = Object.freeze(['mosaico', 'tela-cheia', 'recordacao', 'linha']);
export const GALERIA_RECADO_MAX = 600;

// Domínio próprio de um álbum (entrenos2026.com → álbum da Turma 2026). É o
// mesmo Worker, ligado ao domínio como Custom Domain no painel da Cloudflare
// (igual ao fotos.lucafchala.com — nada disso vai no wrangler.toml, que
// derrubaria o deploy enquanto a zona não existir na conta). Nesse endereço:
//   - a raiz leva direto à galeria do álbum (302, para poder mudar depois);
//   - www. vai para o domínio sem www. (301);
//   - o painel volta para o domínio principal, onde mora a sessão;
//   - o resto responde igual (mesma origem para formulários e downloads).
// Enquanto o projeto não existe (ou está oculto), a raiz mostra uma página
// "em breve" com `titulo` e `linha`, em vez de levar a um 404.
// Chave = domínio sem www.; `slug` = o do projeto no painel.
// ⚠️ O Turnstile só vale nos domínios cadastrados no widget: adicione o
// domínio lá também, ou todo formulário desta origem é recusado.
/** @type {Readonly<Record<string, { slug: string, titulo: string, linha: string, assinatura?: string, autoria?: string, aviso?: string }>>} */
export const DOMINIOS_DE_ALBUM = Object.freeze({
  // `autoria` e `aviso`: as páginas que pedem alguma coisa (nome, câmera, senha) dizem
  // quem está pedindo. Sem isso, com o nome do colégio no alto, pareciam golpe.
  'entrenos2026.com': Object.freeze({ slug: 'entrenos2026', titulo: 'Entre Nós', linha: 'Turma 2026 · Colégio Santa Cruz', assinatura: 'Fotos de Luca F. Chala e Mag', autoria: 'Feito por Luca Ferriani Chala e Mag, para a turma.', aviso: 'Não é um site do Colégio Santa Cruz.' }),
});
// Texto de abertura do índice da galeria por capítulos (campo do projeto
// `galeriaAbertura`): parágrafos separados por linha em branco, sem marcação.
export const GALERIA_ABERTURA_MAX = 2000;

// Rate limit por IP do portão do Drive — balde de fichas (RateLimiter.take).
// Dimensionado para o caso real de pico: o público de um evento abrindo o
// link AO MESMO TEMPO, no Wi-Fi do local — e um Wi-Fi de local é UM IPv4
// público (NAT) para todos. Com a janela fixa antiga de 60/h, 750 pessoas no
// mesmo Wi-Fi viravam 60 com fotos e 690 com "Muitas tentativas" até virar a
// hora. Agora: `capacity` é a rajada que cabe de uma vez; `perHour`, o ritmo
// em que as fichas voltam — esvaziou, a espera é de segundos (o 429 diz
// quantos), não de uma hora.
//
// O limite é a SEGUNDA camada: quem barra robô é o Turnstile + o nonce
// assinado por slug. Este número só tem de ficar acima do maior público que
// divide um IP. O noscript é mais apertado porque não tem Turnstile, mas
// precisa caber a fração de um público com bloqueador de anúncios — a
// varredura por esse caminho tem alerta próprio (abaixo), que olha projetos
// distintos, não volume.
export const DRIVE_GATE_BUCKET = { capacity: 1500, perHour: 1500 };
export const DRIVE_GATE_NOSCRIPT_BUCKET = { capacity: 300, perHour: 300 };
// O clique no Drive (/api/track-drive) é só métrica, sem Turnstile: a rajada
// de um evento cabe (1000), mas o ritmo sustentado é baixo, para um flood não
// gastar a franquia de escrita do Durable Object (100 mil linhas/dia).
export const DRIVE_CLICK_BUCKET = { capacity: 1000, perHour: 200 };

// Download da galeria (/galeria/<slug>/baixar/<id>): por IP, balde de fichas
// (RateLimiter.take), SEM portão — a galeria dos álbuns públicos é aberta, e
// cada download gasta uma passada pelo Worker, 1–2 listas do Drive (quando
// frias) e a cota de download do arquivo no Google. Sem limite, um único
// cliente esvaziava a cota do Drive de todo mundo.
//
// Dimensionado, de novo, para o caso real de pico (um Wi-Fi de local = UM IPv4
// público): ~750 pessoas, cada uma baixando ~20 fotos ao longo de uma hora =
// ~15 mil downloads/h pelo mesmo IP, ou 4 por segundo, constantes. `perHour`
// 20 mil (5,6/s) cobre isso com folga de um terço. `capacity` 6 mil é a
// rajada: quando o link sai no grupo, metade do público baixa nos primeiros
// 10 minutos (7,5 mil downloads) — 6 mil de balde + as ~3,3 mil que voltam
// nesses 10 min cobrem — e cabem vários "baixar tudo" ao mesmo tempo (uma
// pessoa baixando um álbum de 244 fotos usa até 488: a sonda também gasta). Esvaziou, a espera é de
// segundos (o 429 diz quantos). O dono, logado, não passa por aqui.
//
// É a SEGUNDA camada, como no portão: o que segura o abuso de verdade é a cota
// de download do Google por arquivo e o teto de CPU do plano; este número só
// precisa ficar acima do maior público que divide um IP e abaixo do que um
// robô de um IP só consegue arrancar por hora. Custo de cota: 1 linha escrita
// de Durable Object por download (a ficha), somada às 2 da contagem de
// baixadas — o dia de um evento de 750 pessoas fica em ~45 mil das 100 mil
// linhas/dia do plano gratuito (TODO.md).
// O mesmo balde serve o vídeo tocado no site (v4.4.0, rota /video/): tocar e
// pular para o meio do vídeo são pedidos com Range, e cada um gasta uma ficha
// do seu próprio contador por IP ('galeria-video'). Os valores são os mesmos.
export const GALERIA_BAIXAR_BUCKET = { capacity: 6000, perHour: 20000 };
// Download sob carga (item 1g): o Google pode recusar o arquivo (403
// downloadQuotaExceeded/rateLimitExceeded ou 429) quando ele é muito baixado.
// O proxy tenta UMA vez mais, depois de DOWNLOAD_RETENTATIVA_MS a 2x isso
// (jitter), e então responde "ocupado": 503 com Retry-After sugerido entre
// MIN e MAX segundos, também com jitter. O script da página espera esse tempo
// UMA vez, tenta de novo UMA vez e, se ainda estiver ocupado, oferece "Tentar
// de novo" à mão (src/ui/galeria.js).
//
// AUDITORIA DOS LIMITES POR IP (item 1g). Regra: ver a página, ver um capítulo,
// abrir uma foto e baixar NÃO podem barrar 300 pessoas atrás de um IP (NAT de
// Wi-Fi de evento) em uma hora de pico. Limite por IP só onde há abuso:
//  - ver a galeria / o capítulo / o índice / abrir foto (as miniaturas passam
//    pela rota /f/): NENHUM limite por
//    IP. A contagem de abertura é por navegador (cookie gv_*), 1x/hora.
//  - baixar (galeria-baixar): balde 6000 + 20000/h, abaixo; o portão do Drive
//    (drive-gate 1500+1500/h, noscript 300+300/h) e o clique (drive-click
//    1000+200/h, só métrica) já foram dimensionados para o mesmo caso.
//  - pedir remoção (galeria-remocao): 30/dia por IP vão ao painel; os 200
//    seguintes vão só por e-mail ao dono (sem KV); depois, 429 em português
//    com o e-mail de privacidade. Ver GALERIA_REMOCAO_*. O pedido não esconde
//    a foto (só o dono decide), então não há mais limite de "esconder".
//  - formulários do site (removal, support: 20/h por IP; login 10/10 min e 60/dia;
//    drive-code por endereço e por conta): não são caminho de visualização,
//    ficam como estão. O 429 do formulário de privacidade passou a dizer onde
//    escrever.
//  - avisos por e-mail (autor-aviso 1/foto/tipo/dia + teto diário da conta,
//    sumiram-aviso-dia): por foto e por conta, nunca por IP.
export const DOWNLOAD_RETENTATIVA_MS = 500;

// Prazos das chamadas de saída que não tinham (o mesmo padrão do Drive, 8 s, e
// do e-mail, 10 s): sem `signal`, um servidor mudo prendia a invocação até o
// Cloudflare cortar. A cópia de um original para o R2 (até 512 MB) é o
// download longo: o prazo vale para o corpo inteiro, não só para o cabeçalho.
export const PRAZO_REDE_CURTO_MS = 10_000;
export const PRAZO_FOTO_GOOGLE_MS = 15_000;
export const PRAZO_COPIA_ORIGINAL_MS = 10 * 60_000;
export const DOWNLOAD_OCUPADO_MIN_S = 20;
export const DOWNLOAD_OCUPADO_MAX_S = 60;

// Robôs conhecidos, fora da contagem de visitas e de aberturas da galeria
// (o Google rastreia a galeria desde a v3: sem este filtro, cada rastreio
// virava "uma pessoa abriu"). Lista curta e CONSERVADORA, sobre o User-Agent:
// só nomes que o robô se dá de propósito — nada de "bot" genérico, que
// engoliria visitante de verdade. Além dela, o próprio Cloudflare marca os
// robôs verificados (`request.cf.botManagement.verifiedBot`, quando o plano
// o inclui). O que não está aqui nem é verificado ainda entra na contagem:
// os números do painel PODEM incluir robôs desconhecidos.
export const ROBO_UA_RE = new RegExp('\\b(?:' + [
  'Googlebot', 'Google-InspectionTool', 'GoogleOther', 'Storebot-Google', 'AdsBot-Google', 'APIs-Google',
  'bingbot', 'BingPreview', 'DuckDuckBot', 'YandexBot', 'Baiduspider', 'Applebot', 'Slurp',
  'AhrefsBot', 'SemrushBot', 'MJ12bot', 'PetalBot', 'Bytespider', 'GPTBot', 'ClaudeBot', 'CCBot',
  'facebookexternalhit', 'Twitterbot', 'LinkedInBot', 'Slackbot', 'UptimeRobot',
  // Os robôs do próprio site (13/12/2026): o indexador da busca pelo rosto
  // relê o índice e todos os capítulos do álbum a cada 5 min, e cada leitura
  // virava uma "abertura da galeria" (~10 mil por dia no Entre Nós). O vigia do
  // status.lucafchala.com também se identifica (lucafchala-status).
  // E a conferência visual depois de cada deploy (scripts/olha-producao.mjs).
  'fotos-rosto-indexador', 'fotos-video-leve', 'fotos-olha-producao', 'lucafchala-status',
].join('|') + ')\\b', 'i');

// Código por e-mail — o último recurso do portão do Drive, para quem não passa
// pelo Turnstile (VPN, bloqueador que quebra o desafio sem bloquear o script)
// ou ficou sem fichas. O código não é guardado em lugar nenhum: o servidor
// devolve um token HMAC sobre (slug, código, prazo), e só quem recebeu o
// e-mail sabe o código que fecha a assinatura. Zero escrita de KV.
export const EMAIL_CODE_TTL_SECS = 15 * 60;
// Envios por IP (balde: o Wi-Fi do evento é um IP só) e por endereço (janela
// fixa — impede usar o site para encher a caixa de alguém).
export const EMAIL_CODE_SEND_BUCKET = { capacity: 60, perHour: 60 };
export const EMAIL_CODE_PER_ADDRESS_PER_HOUR = 3;
// Teto do DIA para a conta inteira, na virada UTC. A franquia do Resend é
// dividida com suporte, remoção e alertas — este teto é o que garante que um
// abuso do código por e-mail não cale os outros e-mails do site.
export const EMAIL_CODE_DAILY_CAP = 40;
// O código da ENTRADA (projeto com controle por e-mail) tem o seu próprio dia:
// só quem está na lista do dono o gasta. Quando os dois dividiam um balde, os
// 40 pedidos do portão do Drive (sem Turnstile, de propósito: é o socorro de
// quem não passa nele) fechavam a entrada de todos os projetos até a virada.
export const ENTRADA_CODE_DAILY_CAP = 40;
// E um IP sozinho não leva o dia inteiro do portão do Drive.
export const EMAIL_CODE_PER_IP_PER_DAY = 15;
// Avisos por e-mail ao AUTOR de uma foto (créditos com e-mail; v3.1). Teto
// próprio do dia, abaixo do dos códigos: dos 100 e-mails/dia do plano gratuito
// do Resend, 40 são de códigos e 20 destes avisos; sobram 40 para suporte,
// remoção e alertas ao dono. O aviso ao autor é sempre o primeiro a ser
// pulado (fica no log do healthz), e nunca atrapalha a ação principal.
export const AUTOR_AVISO_DIA = 20;
// Fotos apagadas da pasta do Drive (v3.1): UM e-mail-resumo ao dono por
// releitura que perceba sumiços, com teto do dia da conta (10) — somam-se aos
// 40 de códigos e 20 de avisos a autores: 70 de 100, sobram 30. Estourou, pula
// o e-mail e registra no healthz; a lista do painel continua completa. As
// cópias aos autores usam o teto AUTOR_AVISO_DIA (acima).
//
// Conta de subrequisições: a detecção roda DENTRO da releitura e só gasta a
// folga que a listagem deixou do próprio teto (GALERIA_MAX_CHAMADAS menos as
// páginas usadas, menos 1 de leitura extra da foto durável): 4 ficam
// reservadas (entrar na fila e ler o lote, gravar o resultado, ficha do teto,
// envio ao dono), depois as conferências (no máximo SUMIRAM_CONFERIR_MAX por
// passada; o que passar disso fica na fila, tabela `galeria_sumidas_pendentes`)
// e, por fim, 2 por cópia a autor. Com folga de 1 a 3 só entra na fila (1);
// sem folga nenhuma o healthz registra. Por construção a soma nunca passa do
// teto da listagem, então a conta de 49/48 acima vale.
export const SUMIRAM_AVISO_DIA = 10;
// Arquivo removido a pedido que alguém pôs de volta na pasta (src/voltaram.js,
// 6.27.0): um e-mail ao dono por leitura. Quem insiste não enche a caixa dele; a
// foto é ocultada do mesmo jeito.
export const VOLTARAM_AVISO_DIA = 5;
// Quantas fotos sumidas uma releitura confere uma a uma no Drive (`files.get`,
// uma subrequisição cada). Mais que isso fica na fila para as passadas
// seguintes (a releitura que vê mudança e o cron de 5 em 5 minutos).
export const SUMIRAM_CONFERIR_MAX = 10;
// Tentativas por foto quando o Drive não responde de forma conclusiva
// ("indefinida": limite, 5xx, tempo), com SUMIRAM_RETENTA_MIN minutos entre
// elas. Esgotadas, a foto sai da fila e o healthz registra: ela já não está
// na foto durável da galeria, então a rota /f/ não a serve de qualquer jeito.
export const SUMIRAM_TENTATIVAS_MAX = 8;
export const SUMIRAM_RETENTA_MIN = 60;
// Teto de fotos que uma passada põe na fila (D1: um comando por foto).
export const SUMIRAM_FILA_MAX = 300;
// A rota /f/ confere se a foto ainda está na listagem durável da galeria (D1).
// O que já foi confirmado fica na memória do isolate por este tempo; foto
// que não está lá é consultada de novo a cada pedido (para uma foto nova entrar
// assim que a lista for relida).
export const FOTO_ALBUM_MEM_S = 60;
// Dias que o painel guarda "Fotos apagadas recentemente" (id, nome, autor,
// capítulo, seção e data de captura; sem e-mail nem dado de visitante).
export const SUMIRAM_RETENCAO_DIAS = 30;

// "Fotos novas desde a sua última visita" (v3.1, #250). O Drive diz quando cada
// arquivo chegou (`createdTime`); a lista leva esse instante, em minutos desde
// EPOCA_CRIADA_MS, só para o que chegou nos últimos NOVAS_JANELA_DIAS dias (quem
// volta depois disso vê tudo como "antigo": a lista não engorda com o acervo).
// O instante da última visita fica só no localStorage do visitante.
export const NOVAS_JANELA_DIAS = 90;
export const EPOCA_CRIADA_MS = Date.UTC(2025, 0, 1);
// Visita nova = mais de NOVAS_SESSAO_MIN minutos desde a anterior; dentro disso é a mesma sessão.
export const NOVAS_SESSAO_MIN = 30;
// Quantos instantes recentes o resumo do índice guarda por capítulo (os mais novos).
export const NOVAS_RESUMO_MAX = 100;
// Cópias a autores por releitura (cada uma é um envio + uma ficha de teto, e
// as duas contam na conta de 50 subrequisições da invocação).
export const SUMIRAM_COPIAS_MAX = 3;
// Tentativas de confirmar o código, por IP. 6 dígitos = 1 milhão de
// combinações; 120/h por IP leva anos. E o prêmio é o mesmo link que o
// caminho noscript entrega sem desafio nenhum.
export const EMAIL_CODE_VERIFY_BUCKET = { capacity: 120, perHour: 120 };
// O formato de e-mail aceito pelo servidor — um só para todo formulário.
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Formulários de suporte e de remoção (LGPD): baixo volume, mas no mesmo IP
// de um evento. 5/h deixava a sexta pessoa do local sem poder pedir remoção.
export const FORM_LIMIT_PER_HOUR = 20;

// Varredura pelo caminho noscript do portão do Drive (#147). O fallback para
// quem tem o Turnstile bloqueado entrega o link sem desafio, e um script que já
// carregou a página consegue percorrer o catálogo por ele. Quem usa bloqueador
// de verdade abre um ou dois projetos; CINCO projetos distintos do mesmo IP em
// 24 h por esse caminho é o formato de coleta, não de visita. Volume num
// projeto só NÃO alerta: é indistinguível de um grupo atrás do mesmo IP (uma
// escola, um evento) com bloqueador — ver SECURITY.md.
export const NOSCRIPT_SWEEP_MIN_SLUGS = 5;
export const NOSCRIPT_SWEEP_WINDOW_SECS = 24 * 3600;
// Álbum restrito (família/privado) pelo caminho noscript (#146). O modelo é
// "consentimento, não sigilo": a declaração registra o uso combinado, não
// barra ninguém. Duas coisas apertam só este caminho, que não tem desafio:
//   - o nome é obrigatório, para o registro de consentimento não sair anônimo;
//   - um IP abre no máximo este número de álbuns restritos DISTINTOS na janela
//     do alerta acima (24 h). Conta álbuns, não pedidos: o mesmo álbum abre
//     quantas vezes for preciso, e o público de um evento atrás do Wi-Fi do
//     local nunca chega perto. Quem tem bloqueador abre um álbum restrito,
//     às vezes dois ou três da mesma família; quem varre o catálogo quer todos.
// Passou do teto, o portão oferece o código por e-mail, que prova uma caixa
// de e-mail e não conta aqui.
export const NOSCRIPT_RESTRITOS_POR_IP = 3;
// Um alerta a cada 6 h no máximo, para o conjunto — não por IP: com rotação de
// IP, um cooldown por IP viraria enxurrada de e-mails e de escritas no KV.
export const NOSCRIPT_SWEEP_ALERT_COOLDOWN_SECS = 6 * 3600;

// Versão do CONTRATO do /api/healthz: os campos que o smoke do deploy e o
// painel de status (status.lucafchala.com) leem. O contrato inteiro — nome e
// tipo de cada campo, e um exemplo — mora em docs/healthz-contrato.json, e
// é aquele arquivo, não esta constante, que os dois lados conferem:
//   • tests/healthz-contrato.test.js prende o healthz de verdade ao arquivo
//     (campo novo sem contrato reprova, campo do contrato que sumiu reprova);
//   • o CI do status baixa o arquivo e reprova se o status ler um campo que
//     o contrato não tem.
// Suba o número só quando um campo MUDAR de sentido ou sair — acrescentar
// campo não quebra quem lê, e o arquivo já registra o acréscimo.
export const HEALTHZ_CONTRATO = 1;

// ---------------------------------------------------------------------------
// Galeria própria (#234/#235) — aberta nos álbuns públicos; família/privado com passe
// ---------------------------------------------------------------------------
// A lista da pasta do Drive fica guardada por 10 min (memória do isolate +
// Cache API, sem escrita de KV). "Atualizar lista" na página força a releitura.
export const GALERIA_LISTA_TTL_S = 600;
// Período da atualização automática (campo "Período" do projeto, em segundos):
// 10 min, 1 h, 6 h ou 24 h. O padrão é o de sempre (GALERIA_LISTA_TTL_S).
export const GALERIA_PERIODOS_S = [600, 3600, 21600, 86400];
// Com a atualização automática DESLIGADA a lista vem da foto durável (D1) e
// este é só o tempo que o isolate guarda essa foto na memória, para não ir ao
// D1 a cada foto da grade — e para o "Atualizar agora" aparecer logo nos
// outros isolates.
export const GALERIA_SNAPSHOT_MEM_S = 60;
// Releitura do Drive que achou a MESMA lista (v3.9.3): a foto durável não é
// regravada, mas a coluna `em` passa a dizer "conferida agora", no máximo uma
// vez a cada GALERIA_SNAPSHOT_CONFERE_S por pasta (um UPDATE pequeno). Sem
// isso, num álbum que não muda, a foto do D1 passava de GALERIA_VELHO_MAX_S e
// era tratada como "sem lista": todo isolate ou colo sem a Cache API relia o
// Drive com o visitante esperando (3 a 5 s por evento).
export const GALERIA_SNAPSHOT_CONFERE_S = 1800;
// Pico de acessos (v3.1, item 1g): centenas de pessoas abrindo a galeria ao
// mesmo tempo, muitas atrás do MESMO IP. Quando a lista vence, NINGUÉM espera
// a releitura e NINGUÉM a dispara em bando: serve-se sempre a última lista
// (memória do isolate -> Cache API -> foto durável do D1), mesmo vencida
// (stale-while-revalidate), e só quem ganha um LEASE no mundo inteiro relê,
// em segundo plano (ctx.waitUntil). O lease é um Durable Object atômico
// (RateLimiter.lease): 1 chamada para quem pergunta, 1 escrita só para quem
// ganha. Sem nenhuma lista guardada (a primeiríssima abertura), só o ganhador
// lista; os outros esperam um pouco e relêem, ou mostram "Carregando as
// fotos…" com refresh automático — nunca N listagens.
//  - GALERIA_LEASE_S: quanto dura o direito de reler. Cobre a leitura mais
//    longa (até ~15 s com 26 páginas) com folga e, se o ganhador morrer no
//    meio (isolate descartado), o próximo tenta depois deste prazo. Quem
//    termina — bem ou mal — devolve o lease (ver GALERIA_LEASE_POS_S); o freio
//    do Drive com problema é a lista velha que continua sendo servida e o
//    re-pergunta só a cada GALERIA_REVERIFICA_S por isolate.
//  - GALERIA_REVERIFICA_S: o isolate que serviu lista vencida só pergunta de
//    novo (cache/lease) depois deste intervalo — não a cada visita.
//  - GALERIA_VELHO_MAX_S: a lista vencida só é servida até aqui (6 h, ou dois
//    períodos de releitura, o que for maior); mais velha que isso conta como
//    "sem lista" (um colo quase parado não mostra foto apagada de ontem).
//  - GALERIA_ESPERA_MS x GALERIA_ESPERAS: quanto quem perdeu o lease sem
//    lista nenhuma espera (3 x 1,5 s) antes de mostrar "Carregando…". Espera
//    não gasta CPU, só relógio.
export const GALERIA_LEASE_S = 45;
//  - GALERIA_LEASE_POS_S: depois de uma leitura que terminou (bem ou mal) o
//    lease encolhe para esta folga. 0 = solta na hora: segurar 45 s depois de
//    pronto mandaria "Carregando…" a quem chega num colo sem cache, e o erro
//    real (chave inválida, pasta privada) ficaria escondido. Não abre
//    duplicidade: a lista nova já está na Cache API quando o lease solta, e
//    quem pergunta de novo olha o cache ANTES do lease.
export const GALERIA_LEASE_POS_S = 0;
export const GALERIA_REVERIFICA_S = 20;
export const GALERIA_VELHO_MAX_S = 6 * 3600;
export const GALERIA_ESPERA_MS = 1500;
export const GALERIA_ESPERAS = 3;
// Álbum com busca que ninguém abre: o cron relê as pastas paradas há mais de
// RELE_ALBUM_S, até RELE_POR_PASSADA por vez (src/rele-albuns.js). A cada 5 min
// são 72 pastas por hora; o maior álbum tem 43.
export const RELE_ALBUM_S = 3600;
export const RELE_POR_PASSADA = 6;
// Tetos que mantêm UMA requisição dentro do plano gratuito: cada página da
// Drive API (até 1000 arquivos) é uma subrequisição, e o plano gratuito dá 50
// por invocação. Passou de algum teto, a lista sai PARCIAL e a página avisa —
// nunca um erro.
export const GALERIA_MAX_FOTOS = 6000;
export const GALERIA_MAX_PASTAS = 25;
// Raiz = 0. Duas camadas de subpasta cobrem "Cerimônia / Festa" e
// "Dia 1 / Manhã"; mais fundo que isso é arquivo de trabalho, não galeria.
export const GALERIA_MAX_PROFUNDIDADE = 2;
export const GALERIA_MAX_CHAMADAS = 26;
// Pasta do Instagram (campo `driveUrlInstagram` do projeto): o download "para
// redes" entrega, byte a byte, o arquivo de lá — nada é redimensionado pelo
// site. Ela é listada junto com a pasta da galeria na MESMA invocação (página e
// download), então o teto próprio entra na conta das 50 subrequisições do plano
// gratuito, no PIOR caso (download "para redes", as duas listas frias e
// enormes, visitante sem sessão): 26 (galeria) + 6 (esta) + 6 do cache (match e
// put de cada lista, mais o do casamento "para redes") + 2 do D1 (a foto
// durável da lista da galeria: ler o hash e gravar; a do Instagram não tem) +
// 5 do resto (KV do projeto, ficha do limite por IP, contador, o arquivo) +
// 2 do lease da lista da galeria (tomar e soltar, item 1g) = 47, e o lease da
// lista do Instagram é o que o teste mede a mais, no pior caso. Os tetos
// caíram em 1g (28 -> 26 e 8 -> 6) justamente para pagar o lease sem passar de
// 50. Está medido em tests/galeria.test.js ("orçamento": 47 no download "para
// redes" e o teto asserido é 49): subir qualquer teto aqui, ou gastar uma
// subrequisição a mais nesse caminho, reprova o teste.
// Vídeo e Live Photo (item 1f) não pesam nesta conta: entram na MESMA leitura
// da pasta (só mais um campo, sem chamada extra), o player do Drive é um iframe
// do navegador do visitante e o download de vídeo é UMA subrequisição (o
// "máx", sem a versão "para redes"), igual à de uma foto.
// Passou do teto, as fotos do fim da lista ficam sem versão "para redes".
export const GALERIA_MAX_CHAMADAS_IG = 6;
// Galeria por capítulos (v3.1): cada subpasta de primeiro nível da pasta do
// projeto é uma página. O ÍNDICE custa uma página da API (só as subpastas) e
// um match do cache; o capítulo é lido como se fosse a raiz, com teto menor
// para a conta fechar: no pior caso (download "para redes", tudo frio) são
// 17 (capítulo) + 1 (D1 do acerto das pastas do projeto) + 6 (Instagram) + 3 (índice: API, match e put) + 2 (D1 da
// lista de capítulos) + 6 (cache das listas e do casamento) + 2 (D1 da lista do
// capítulo) + 5 (KV, ficha do IP, contador, arquivo) = 42, mais os leases (item
// 1g: tomar e soltar, da lista de capítulos e da do capítulo) e o do Instagram.
// Medido em tests/galeria-capitulos.test.js ("orçamento"): 49 no download "para
// redes" e 48 na página do capítulo, com teto asserido de 49 (< 50).
export const GALERIA_MAX_CHAMADAS_CAP = 17;
// Workers Paid (v3.6): com `WORKERS_PLANO = "pago"` no wrangler.toml, o teto
// de subrequisições sobe de 50 para 10.000 por invocação, e as listas param de
// ser cortadas em pasta grande (Festa Junina: 5 anos × 5 fotógrafos = 31
// pastas). Os tetos abaixo ainda deixam folga larga, e o CPU do plano pago
// (30 s) cobre a leitura de milhares de fotos. Só ligar DEPOIS de assinar: no
// plano grátis, estes tetos estourariam o limite de 50 e a galeria quebraria.
export const GALERIA_MAX_CHAMADAS_PAGO = 150;
export const GALERIA_MAX_CHAMADAS_CAP_PAGO = 120;
export const GALERIA_MAX_PASTAS_PAGO = 200;
// Outros tetos que só existiam pelas 50 subrequisições do plano grátis (v3.7):
// a pasta "para redes" (Instagram), a busca das pastas de envio e quantos
// álbuns por capítulos o sitemap de imagens abre por pedido.
export const GALERIA_MAX_CHAMADAS_IG_PAGO = 40;
export const ENVIO_MAX_CHAMADAS_PAGO = 300;
export const SITEMAP_PROJETOS_COM_CAPITULOS_PAGO = 40;
// Quantos capítulos o índice mostra (a primeira página da API traz até 1000
// pastas; o índice corta aqui e avisa o dono).
export const GALERIA_MAX_CAPITULOS = 100;
// "Pastas no Drive…" no painel (v6.4.0): quantas subpastas de primeiro nível o
// painel abre para mostrar as de dentro (chala, mag). Uma chamada à API por
// subpasta aberta, mais a da raiz; só quando o dono abre a janela. O resto
// aparece sem as de dentro, com o aviso de que a lista foi cortada.
export const PAINEL_PASTAS_MAX = 40;
export const PAINEL_PASTAS_MAX_PAGO = 100;
// Casamento "para redes" (casaRedes, drive.js) — o que custa de CPU. O plano
// gratuito dá 10 ms por invocação, e a conta de nomes de 6000 fotos contra
// 6000 do Instagram (normalizar, minusculizar, tirar o sufixo, procurar) custa,
// medido no node (CPU, 6000 × 6000, lista nova a cada rodada): antes ~7 ms no
// melhor caso e 15–37 ms na mediana; agora ~6,5 ms (mediana ~7 ms) calculando,
// e ~1,5 ms remontando do cache — e várias vezes isso num isolate frio (JIT
// frio), o suficiente para estourar. Por isso: (1) o índice de nomes do
// Instagram é montado UMA vez por listagem dele; (2) nome ASCII não passa por
// `normalize()`; (3) o RESULTADO (uma posição por foto, ~7 bytes cada) é
// guardado ao lado das listagens, na memória e na Cache API, com o mesmo
// prazo (GALERIA_LISTA_TTL_S) — um isolate novo só remonta o mapa, sem
// comparar nome. A conta de nomes acontece uma vez por listagem (10 min), não
// por visita. Custo em subrequisições: +1 match e, só quando calcula, +1 put.

// Teto de fotos ocultas por projeto (o dono esconde uma foto da galeria pelo
// visualizador, #235). A lista mora no próprio evento, no KV `events`, que
// toda página lê: 500 IDs são ~20 KB a mais, longe do 1 MB por chave.
export const GALERIA_MAX_OCULTAS = 500;
// Teto da faixa de fotos da página do projeto (#249): escolhidas à mão pelo dono.
export const FAIXA_MAX_FOTOS = 24;

// Créditos por pasta de autor (v3.1): campo do projeto `galeriaCreditos`, uma
// linha `pasta = Nome` por autor. Vazio = só o autor padrão. Teto de linhas e
// de tamanho do nome: o campo mora no evento (KV) e o nome vai para a página,
// para o JSON-LD e para o nome do arquivo baixado.
export const AUTOR_PADRAO = 'Luca F. Chala';
export const CREDITOS_PADRAO = 'chala = Luca F. Chala';
export const GALERIA_CREDITOS_MAX_LINHAS = 20;
export const GALERIA_CREDITOS_NOME_MAX = 80;
export const GALERIA_CREDITOS_EMAIL_MAX = 120;

// "Pedir remoção desta foto" na galeria: o visitante pede e o pedido vai ao
// dono (painel → Pedidos e e-mail na hora); a foto NÃO sai da galeria até o
// dono decidir ("Remover da galeria" ou "Manter na galeria"). Decisão do dono,
// nov/2026: antes (v3.0) o pedido escondia a foto na hora, com tetos de 5 por
// IP e 20 por álbum por dia contra abuso — sem a ocultação automática, esses
// tetos e o balde 'galeria-oculta' não existem mais, e nenhum visitante grava
// o evento no KV. `ocultasPendentes` (evento) não é mais preenchido; o campo
// segue lido e saneado só para pedidos abertos antes de 3.1.0 e para backups
// antigos. Dimensionado para o uso real: um evento rende de 0 a 3 pedidos
// legítimos; um Wi-Fi de local é UM IPv4 para ~750 pessoas, então o teto por IP
// não pode ser 1.
// Pedidos por IP por dia: cada pedido gasta 2 escritas de
// KV (o registro e o carimbo dos e-mails) e a cota do KV é da conta toda
// (1000/dia, TODO.md). Dois degraus por IP/dia (item 1g — um Wi-Fi de evento é
// UM IPv4 para centenas de pessoas, e o pico do pedido de remoção é logo depois
// do evento):
//  - até 30: o pedido vai ao painel (2 escritas de KV cada; 30 por IP é o teto
//    de 60 escritas por endereço, e a cota da conta só se aproxima disso com
//    vários endereços fazendo o mesmo — o que é abuso e não evento);
//  - os 200 seguintes (contados à parte): o pedido segue SÓ por e-mail ao dono (e ao autor, item 1c),
//    sem escrita de KV; a resposta ao visitante é a mesma
//    de sempre ("o fotógrafo vai analisar"). Nada de erro;
//  - depois desses 200: 429 com o e-mail de privacidade — só um robô chega aqui, e o
//    e-mail do dono tem de ser pesado de ler.
// Aviso de fotos novas no celular (v3.8.4, src/aviso.js). No máximo um aviso
// por álbum a cada 3 h (junta o que chegou nesse meio-tempo). Por execução do
// cron, até AVISO_LOTE navegadores (cada um é um pedido; o Worker tem teto de
// pedidos por execução). Só os serviços de entrega conhecidos.
export const AVISO_INTERVALO_MS = 3 * 3600_000;
export const AVISO_LOTE = 400;
export const AVISO_HOSTS = ['fcm.googleapis.com', '.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'];
// Inscrições por IP: balde, na ordem do da busca pelo rosto (uma escola inteira
// sai por um IP só; eram 20 por hora, e o 21º aluno a tocar em "Avisar" no
// Wi-Fi da escola recebia 429). A ficha só é gasta por um pedido bem formado.
export const AVISO_INSCRICAO_IP_BUCKET = { capacity: 600, perHour: 600 };
// Validade de uma inscrição no KV (v3.8.9): sem prazo, o endereço de entrega de
// quem trocou de celular ou nunca mais abriu o álbum ficava guardado para
// sempre. Cada aviso entregue renova a inscrição (no máximo uma escrita a cada
// AVISO_RENOVA_DIAS por pessoa); a de quem não recebe mais nada some sozinha.
// 400 dias: o álbum recebe fotos por um ano, e pode passar meses sem foto nova.
export const AVISO_INSCRICAO_TTL_S = 400 * 86400;
export const AVISO_RENOVA_DIAS = 30;
// Recusas seguidas (403) do serviço de entrega até a inscrição ser apagada. O
// 403 diz que a inscrição não aceita a chave deste site, e não volta a aceitar
// — mas um erro NOSSO na assinatura também daria 403 em todas de uma vez, e
// apagar na primeira jogaria fora a lista inteira. Três avisos seguidos
// recusados: é a inscrição.
export const AVISO_RECUSAS_MAX = 3;

// Teto de e-mails do site por dia (v3.8.3; janela fixa desde a 3.8.9). O
// Resend grátis manda até 100 por dia; o site manda no máximo EMAIL_TETO_DIA,
// e os 10 que sobram são do envio manual do dono.
//
// É UMA janela diária fixa, que vira à meia-noite UTC, para TODO envio do site
// (o código por e-mail e os alertas de segurança ficavam de fora). Era um balde
// de 90 que repunha 90 por dia: cheio de manhã, deixava sair ~180 nas primeiras
// 24 horas, e no dia do lançamento o Resend recusaria a partir do centésimo.
//
// EMAIL_RESERVA_ALERTAS desses envios são só dos alertas ao dono (erro no
// site, login, varredura, saídas da busca em excesso): o resto do site para em
// EMAIL_TETO_DIA - EMAIL_RESERVA_ALERTAS, e um dia cheio de códigos e
// confirmações não cala o aviso de que algo quebrou. Os tetos menores de cada
// tipo (EMAIL_CODE_DAILY_CAP, AUTOR_AVISO_DIA, SUMIRAM_AVISO_DIA) continuam
// valendo por dentro deste: dizem quem cede primeiro.
export const EMAIL_TETO_DIA = 90;
export const EMAIL_RESERVA_ALERTAS = 10;
export const GALERIA_REMOCAO_PEDIDOS_POR_IP_DIA = 30;
export const GALERIA_REMOCAO_EMAIL_POR_IP_DIA = 200;
// Motivos que o formulário da galeria aceita (valor gravado no pedido).
export const GALERIA_REMOCAO_MOTIVOS = /** @type {const} */ (['eu', 'menor', 'outro']);
// Escada de larguras do visualizador, do menor ao maior. O navegador escolhe a
// menor que cobre a foto NA TELA em pixels físicos (srcset + sizes), e o zoom
// sobe o `sizes` — então ampliar busca o próximo degrau, até o original.
// Degraus acima do tamanho real da foto são cortados na hora de montar.
export const GALERIA_LARGURAS = [480, 800, 1200, 1600, 2048, 2560, 3200, 4096, 5120, 6400];
// Miniaturas da grade: a menor que cobre o quadradinho em pixels físicos.
// Degraus de 100 px até 800: no celular a miniatura ocupa a largura da tela
// (~390 px × DPR 1,75–3), e um degrau largo baixava até 30% a mais que o
// necessário em cada foto da primeira tela.
export const GALERIA_LARGURAS_GRADE = [200, 300, 400, 500, 600, 700, 800, 1000, 1200, 1600];
// Densidade máxima das MINIATURAS da grade (otimização de 14/11/2026). Celular
// de tela 2,6–3× escolhia a de 1200 px para um quadradinho de ~390 px: 237 KB
// cada uma na primeira tela, e o LCP da galeria em 5,3 s num 4G lento. Com o
// teto em 2× ele pede a de 800–1000 (119–172 KB, de 30 a 50% a menos), e a
// diferença não aparece num quadradinho desse tamanho. A foto aberta no
// visualizador NÃO tem teto: lá vale a tela inteira, e o zoom sobe o degrau.
// v4.4.0: a grade passou a abrir na densidade CHEIA (pedido do dono:
// qualidade máxima que a tela permite). Este teto virou o "modo leve", que o
// script da grade só liga se o aparelho travar (tarefas longas seguidas ou
// miniaturas da tela demorando); a pré-carga do LCP é sempre a cheia.
//
// Os degraus existem por causa da pré-carga do LCP: o servidor não sabe o DPR,
// então diz o fator por `(min-resolution: Xdppx)` no `imagesizes`, e o script
// da grade usa ESTA mesma escada (o maior degrau ≤ DPR). Fator diferente nos
// dois lados = a foto do LCP baixada duas vezes. Navegador sem
// `min-resolution` (Safari < 16) cai no fator 1 na pré-carga: no pior caso,
// baixa a maior uma vez a mais, só lá.
export const MINIATURA_DPR_TETO = 2;
export const MINIATURA_DPR_DEGRAUS = [4, 3.5, 3, 2.75, 2.625, 2.5, 2.25];
/**
 * O fator que multiplica a largura do quadradinho no `sizes` para o navegador
 * escolher como se o DPR fosse no máximo MINIATURA_DPR_TETO. Arredondado em 4
 * casas: é o MESMO número que vai para o `imagesizes` da pré-carga.
 * @param {number} dpr
 * @returns {number}
 */
export function fatorMiniatura(dpr) {
  const d = MINIATURA_DPR_DEGRAUS.find(g => dpr >= g);
  return d ? Math.round(MINIATURA_DPR_TETO / d * 1e4) / 1e4 : 1;
}

// ---------------------------------------------------------------------------
// Métricas por dia (v2, #215)
// ---------------------------------------------------------------------------
// Cada contador do Durable Object `Counter` (visitas, cliques no Drive, modo
// de entrada no portão) ganha também um balde por DIA de São Paulo, gravado
// na mesma chamada e na mesma gravação do total. Os baldes mais velhos que
// isto são podados uma vez por dia: 400 dias cobrem um ano inteiro e a
// comparação com o mesmo mês do ano anterior, sem a série crescer para sempre.
export const METRICAS_RETENCAO_DIAS = 400;
// O máximo que /api/metrics/diario devolve de uma vez. O painel pede 180 para
// comparar o maior período (90 dias) com os 90 anteriores.
export const METRICAS_DIAS_MAX = 180;
// Os modos de passar pelo portão do Drive, na ordem do `turnstile_ok` do
// registro de consentimento (0, 1, 2). Só a contagem — sem slug, sem IP.
export const GATE_METODOS = /** @type {const} */ (['noscript', 'turnstile', 'email']);

// ---------------------------------------------------------------------------
// Versões: como o site é numerado (leia antes de mexer em VERSAO)
// ---------------------------------------------------------------------------
// "Versão" aqui quer dizer três coisas, e cada uma responde a uma pergunta:
//
// 1. VERSAO, logo abaixo: "o que mudou para quem usa?" É versionamento
//    semântico (MAIOR.MENOR.CORREÇÃO, https://semver.org/lang/pt-BR/),
//    escrito à mão. É o número que o dono e quem testa leem: a barra lateral
//    do painel, Ajustes → Sobre, a faixa da prévia de PR e `versaoSite` no
//    /api/healthz. Mora em dois lugares que andam juntos, aqui e no
//    "version" do package.json, e o CHANGELOG.md abre com a seção dele —
//    tests/versao.test.js reprova se os três divergirem.
// 2. A implantação da Cloudflare: "qual build está no ar?" É o id que o
//    deploy gera (`wrangler versions upload`), lido do binding
//    [version_metadata] e mostrado em `versao` no /api/healthz (`id`, e `tag`
//    = o commit). Muda a cada deploy, com ou sem VERSAO nova, e é por ele que
//    se volta atrás: `wrangler versions deploy <id>`.
// 3. A etiqueta do git `deploy-AAAAMMDD-HHMMSS-<commit>` e o GitHub Release
//    que o .github/workflows/deploy.yml cria quando o smoke de produção
//    passa: "o que foi ao ar, quando, e o que veio desde o anterior".
//
// Quando subir VERSAO. Regra do dono (01/12/2026): o número fala com quem
// usa o site, e só sobe quando quem usa nota. Merge na main é deploy; o
// número sobe uma vez por merge, junto com a seção dele no topo do
// CHANGELOG.md ("— ainda não publicada" até o merge). Um PR de integração
// que junta vários PRs ganha UM número só, no nível do maior item, e uma
// seção só, não um número por PR.
//   - MAIOR (7.0.0): impacto grande e visível para quem usa. O site passa a
//     fazer algo bem diferente, ou deixa de fazer algo que as pessoas usavam:
//     um produto novo aberto ao público (o lançamento de um álbum, a busca
//     pelo rosto para todos), um redesenho inteiro, uma função usada que sai.
//     É raro, poucas vezes por ano. Mudança por dentro nunca é MAIOR, por
//     maior que seja o diff: formato de dado, regra do indexador, custo da AWS.
//   - MENOR (6.1.0): função nova ou mudança que o visitante, o dono ou a
//     editora notam: botão, tela, opção, fluxo novo, Termos com texto novo
//     para aceitar.
//   - CORREÇÃO (6.0.9): defeito que alguém via, texto, acessibilidade,
//     desempenho que se sente, segurança. Os documentos de docs/legal/
//     contam: o site os serve (src/content/legal-docs.js).
//   - Nada: quem usa não nota. Refatoração, testes, CI, README e docs fora
//     de docs/legal, custo interno, regra interna do indexador, dependência
//     sem efeito visível. Não sobe número; entra na seção da versão atual do
//     CHANGELOG, numa lista "Por dentro".
// Ação do dono (secret novo, migração, permissão na AWS) não sobe o nível
// por si: vai no começo da seção, numa linha "**O dono precisa:** ...".
// Na dúvida entre dois níveis, o MENOR. Não reserve número para PR aberto:
// o número é decidido no merge.
// A 6.0.0 (índice de rostos que nunca se apaga) foi a última MAIOR pela
// regra antiga; pela de hoje teria sido "Nada".
export const VERSAO = '6.36.2';

// ---------------------------------------------------------------------------
// Busca pelo rosto (v3.2, Amazon Rekognition — ver docs/ROSTO.md)
// ---------------------------------------------------------------------------
// São Paulo: a selfie e o índice ficam no Brasil. A API de coleções existe lá
// (cota padrão de 5 buscas por segundo por conta — ver ROSTO_BUSCA_GLOBAL).
export const ROSTO_REGIAO_PADRAO = 'sa-east-1';
// Semelhança mínima (0–100) para uma foto entrar no resultado. v3.7.3, pedido
// do dono: na dúvida, mostrar ("evitar perder alguma foto própria"). 75 acha a
// pessoa de lado, de longe e com pouca luz; o preço é aparecer, no fim da
// lista, um parecido de vez em quando. Os achados vêm do mais certo para o
// menos certo. Era 90, depois 80.
export const ROSTO_LIMIAR = 75;
// A busca no álbum vai mais longe (v3.8.2, pedido do dono: "que apareçam todas
// as fotos em que a pessoa possa estar"). De ROSTO_LIMIAR_BUSCA até
// ROSTO_LIMIAR a foto entra num grupo à parte, "Talvez seja você", no fim.
// 17/12 (dono: "melhor sobrar do que faltar", "é pra ser permissivo"): 70 → 50.
export const ROSTO_LIMIAR_BUSCA = 50;
// "Não quero aparecer": apaga do índice todo rosto acima deste limiar — SEMPRE
// abaixo de ROSTO_LIMIAR_BUSCA (a régua mais baixa da busca, a do "Talvez"),
// porque aqui errar para mais é o lado seguro: o que a busca acharia, a saída
// apaga. Era 75 até a 3.8.1 (a busca ia só até 80).
export const ROSTO_LIMIAR_SAIR = 45;
// No máximo quantas fotos voltam numa busca (a pessoa mais fotografada da
// turma não passa disso num álbum de alguns milhares).
// 17/12: sem teto prático ("se a pessoa está em 12 mil fotos, aparecem as 12 mil",
// do mais provável para o menos). Era 400. A AWS devolve até 4096 por busca; as
// sementes (SearchFaces) completam o resto.
export const ROSTO_MAX_RESULTADOS = 20000;
// A selfie chega já reduzida pelo navegador (640 px, JPEG): ~60 KB. O teto em
// base64 deixa folga e mantém o JSON.parse dentro dos 10 ms de CPU do plano
// grátis.
export const ROSTO_IMAGEM_MAX_B64 = 400_000;
// Quantas selfies (quadros da sequência guiada) uma busca manda. Cada uma conta
// nos baldes de busca e é uma SearchFacesByImage; as achadas se unem.
export const ROSTO_SELFIES_MAX = 3;
// Busca em etapas (servidor): a 1ª selfie procura sozinha (uma ficha do IP e
// uma do teto global). Só se ela achar menos que ROSTO_ETAPAS_MINIMO fotos, ou
// se não tiver rosto, a próxima entra, com as fichas dela, até ROSTO_SELFIES_MAX.
// Sem ficha para a etapa extra, a busca devolve o que já achou (sem 429).
export const ROSTO_ETAPAS_MINIMO = 50;
// Busca em duas etapas (v3.3): as fotos em que a pessoa aparece com
// semelhança ≥ ROSTO_SEMENTE_MIN viram "sementes" e cada uma procura os
// rostos parecidos com ELA — acha a mesma pessoa de lado, de longe ou com
// pouca luz, que a selfie de frente sozinha perde. Até ROSTO_SEMENTES
// chamadas a mais por busca.
export const ROSTO_SEMENTES = 4;
export const ROSTO_SEMENTE_MIN = 95;
export const ROSTO_LIMIAR_SEMENTE = 85;
// Por IP: a turma inteira no Wi-Fi da escola é UM IP (o mesmo raciocínio do
// DRIVE_GATE_BUCKET).
export const ROSTO_BUSCA_IP_BUCKET = { capacity: 300, perHour: 300 };
// Global: o teto de CUSTO do site inteiro. Dimensionado para o dia do
// lançamento (v3.8.8): ROSTO_PUBLICO_DO_DIA pessoas com ROSTO_BUSCAS_POR_PESSOA
// buscas cada (a primeira, uma segunda com outra selfie e a atualização de
// "minhas fotos" quando chegam fotos novas). O lançamento é uma rajada — a
// turma abre o álbum junta —, então o dia inteiro cabe no balde de uma vez
// (`capacity`); `perHour` é o ritmo dos dias seguintes. Era 1.200 + 100/h,
// menos que o público esperado, e cada tentativa que a AWS recusava por
// excesso gastava uma ficha: o teto acabava em recusas. Agora a ficha de uma
// busca recusada com "devagar" é devolvida (handleRosto), e o balde conta
// buscas que a AWS aceitou.
// Custo: uma busca são de 1 a 8 chamadas de US$ 0,0013 (o preço em sa-east-1,
// conferido na conta em 18/11/2026: quem saiu, o álbum e até ROSTO_SEMENTES
// sementes; em geral 2 ou 3; no evento só para aprovados, mais até 2 no álbum
// pai). O dia do lançamento, cheio: 4.500 buscas, de US$ 12 a US$ 35. O pior
// dia possível (balde cheio mais 24 h de reposição, todas com 8 chamadas):
// 6.900 buscas, US$ 72.
export const ROSTO_PUBLICO_DO_DIA = 1500;
export const ROSTO_BUSCAS_POR_PESSOA = 3;
export const ROSTO_BUSCA_GLOBAL_BUCKET = { capacity: ROSTO_PUBLICO_DO_DIA * ROSTO_BUSCAS_POR_PESSOA, perHour: 100 };
// Quantas vezes a página tenta de novo, sozinha, depois de um 429 da busca
// (cada vez com um token novo do Turnstile). Toda repetição automática tem
// teto (RETOMADA §5.12).
export const ROSTO_TENTATIVAS_NO_PICO = 4;

// A cota da Amazon Rekognition em sa-east-1, em transações por segundo por
// conta. UM lugar só: `vale` é o que a conta tem hoje (o padrão da AWS é 5 por
// operação); `pedido` é o que foi pedido à AWS. Aprovado em 11/2026 (casos de
// suporte de SearchFacesByImage e SearchFaces): 20 e 25. A AWS deu 20 onde
// pedimos 10. O tempo de espera que o 429 da busca manda
// (esperaDaBuscaNoPico) sai destes números, e nada mais no código repete a
// cota. O indexador (scripts/rosto-indexa.mjs) usa OUTRAS operações
// (IndexFaces e as de leitura), com o ritmo dele.
export const ROSTO_AWS_TPS = Object.freeze({
  SearchFacesByImage: Object.freeze({ vale: 20, pedido: 10 }),
  SearchFaces: Object.freeze({ vale: 25, pedido: 25 }),
});
/**
 * Quantos segundos o 429 de "a AWS pediu calma" manda a página esperar.
 * Sorteado, para a turma não voltar toda no mesmo segundo, numa janela que
 * encolhe quando a cota sobe: com 5 por segundo, de 2 a 8 s; com 10, de 2 a 5.
 * @param {number} [sorteio] 0 a 1 (para os testes)
 * @param {number} [tps] a cota de SearchFacesByImage (para os testes)
 */
export function esperaDaBuscaNoPico(sorteio = Math.random(), tps = ROSTO_AWS_TPS.SearchFacesByImage.vale) {
  const janela = Math.ceil(30 / Math.max(1, tps));
  return 2 + Math.floor(Math.min(0.999999, Math.max(0, sorteio)) * (janela + 1));
}
export const ROSTO_SAIR_POR_IP_DIA = 20;
// Saídas da busca por dia, no site inteiro (v3.8.9). A saída aceita qualquer
// foto de rosto, então alguém com rostos recortados do álbum tiraria a turma
// inteira da busca. Numa turma de 1.500, o esperado num dia cheio são algumas
// dezenas; passou disso, o pedido é recusado (com o e-mail de privacidade), o
// dono recebe um alerta e confere a lista no painel, onde cada saída pode ser
// desfeita.
export const ROSTO_SAIR_POR_DIA = 60;
// Aquecimento das miniaturas (v3.8.11). No lançamento, mil celulares abrem a
// mesma página no mesmo minuto; miniatura que ainda não está no R2 é buscada
// no Google por CADA pedido que chega antes de a primeira cópia ser gravada, e
// o Google recusa a rajada. O indexador (que já passa por toda foto do álbum,
// inclusive antes do lançamento) pede ao site estas larguras de cada foto, em
// ritmo lento, e a cópia fica no R2: no dia, a página não depende do Google.
// As larguras são as que um iPhone (390 px, densidade 3) pede na grade em
// mosaico, medidas no navegador; `verifica:galeria` reprova se a grade passar
// a pedir outra. As demais (outros aparelhos, o visor em tela cheia) ainda vão
// ao Google na primeira vez, e a grade tenta de novo se ele recusar.
// v3.9.3: + 300 e 1000 (grade no computador), 600 (grade no Android, medida
// num Pixel 7) e 400 também é a das grades de "minhas fotos" e da busca. Mudar
// esta lista faz o indexador reaquecer tudo (`quentesLarguras`).
// 02/12/2026: + 1600 e 2048, as do visor em tela cheia (computador com e sem
// tela retina; no celular é a 1200). O visor não pede acima da maior daqui
// sem ampliar (galeria.js, dadosSlide): passar as fotos não espera o Google.
export const AQUECE_LARGURAS = [300, 400, 500, 600, 700, 800, 1000, 1200, 1600, 2048];
// Fotos aquecidas por execução do indexador (cada uma são AQUECE_LARGURAS.length
// pedidos ao site). v3.9.4: 600 → 3000. Com o agendamento real do GitHub
// (a cada 4 a 8 h, não 10 min) 600 deixava o álbum frio por dias depois de
// mudar AQUECE_LARGURAS; o teto de tempo (ROSTO_MAX_MINUTOS) corta antes se
// precisar, e a foto não aquecida fica para a próxima execução.
export const AQUECE_FOTOS_POR_EXECUCAO = 3000;
// Miniatura que falha na grade tenta de novo esta quantidade de vezes, com
// espera crescente e sorteada, antes de virar o quadro vazio.
export const GALERIA_MINIATURA_TENTATIVAS = 2;
// Quantas fotos o indexador processa por DIA (UTC) em cada álbum (v3.8.10). A
// pasta do álbum recebe fotos da turma por um ano, por link aberto: sem teto,
// alguém despejando arquivos fazia o indexador pagar por todos (até 4 chamadas
// de US$ 0,0013 por foto, 3.000 fotos por execução, uma execução a cada 10 min:
// mais de dois mil dólares num dia). Com o teto, o pior dia custa
// ROSTO_FOTOS_POR_DIA × US$ 0,0052 por álbum (US$ 15,60), ou menos com
// ROSTO_LEITURAS (só "coisas": 2 chamadas por foto) e a variável ROSTO_MAX_DIA. O que passar fica para o dia
// seguinte, e o log do indexador diz. Para a primeira indexação de um álbum
// grande, a variável ROSTO_MAX_DIA do workflow sobe o teto naquele dia. 3.000
// (era 2.000): o dono sobe as fotos dos projetos e quer todas indexadas já.
export const ROSTO_FOTOS_POR_DIA = 3000;
// Busca pelo rosto desligada no painel: o índice (os rostos de todo mundo) é
// apagado depois deste prazo, não na hora. Religar antes cancela. Um clique
// errado no painel não pode custar o índice inteiro e a lista de quem saiu; e
// projeto EXCLUÍDO não espera: a marca vence na hora. Desde a 5.0.0 a marca só
// é contada: ver ROSTO_APAGA_INDICE, logo abaixo.
export const ROSTO_APAGA_APOS_DESLIGAR_H = 72;
// O site NÃO apaga o índice de rostos de um álbum (as coleções na
// Rekognition): regra do dono, 29/11/2026. Reindexar o álbum inteiro custa
// dinheiro e dias, e um índice apagado não volta. Com `false`, projeto
// excluído e busca desligada só deixam a marca `rosto-apagar:<slug>` (o
// painel diz que o índice fica guardado), nada chama DeleteCollection e o
// usuário da AWS do Worker não precisa da permissão. Apagar um índice, se um
// dia for preciso, é ação manual do dono no console da AWS. Os rostos de quem
// SAI da busca continuam saindo (DeleteFaces): é o direito do titular.
export const ROSTO_APAGA_INDICE = false;
// Foto que SUMIU do álbum sem ser ocultada (apagada ou movida para fora da
// pasta, pasta que perdeu o compartilhamento, falha do Drive que veio como
// lista "inteira", pasta de capítulo renomeada) NÃO tem os rostos apagados na
// hora (v6.0.0, regra do dono de 30/11/2026: o índice nunca é refeito porque
// algo se apagou sozinho). Ela sai dos resultados das duas buscas já na
// execução seguinte do indexador, e os rostos e a descrição ficam guardados:
// se voltar, nada é pago de novo. Fora do álbum por este prazo, os rostos são
// apagados (o índice acompanha o álbum). Foto OCULTA no painel sai na hora.
export const ROSTO_AUSENTE_DIAS = 30;
// Quantas fotos sumindo de uma vez viram aviso no painel (o erro do
// indexador): sinal de pasta sem acesso ou de capítulo renomeado.
export const ROSTO_AUSENTES_AVISO = 20;

// Lançamento marcado de um álbum (v3.5): até quantos dias à frente o painel
// aceita marcar. Mais que isso é engano de digitação (ano errado).
export const LANCAMENTO_MAX_DIAS = 400;

// Busca nas fotos (v3.7): texto e "coisas" (Rekognition DetectText e
// DetectLabels) e moderação automática (DetectModerationLabels), feitos uma
// vez por foto pelo indexador. Ver src/busca.js e docs/ROSTO.md.
export const BUSCA_MAX_RESULTADOS = 120;
// Confiança mínima (0–100) para guardar uma palavra lida e uma "coisa". Texto
// alto: número de camisa errado manda a pessoa para a foto errada.
export const BUSCA_TEXTO_CONFIANCA_MIN = 85;
export const BUSCA_COISA_CONFIANCA_MIN = 75;
// Moderação: só as categorias de cima abaixo contam, e só com confiança alta.
// Ficam de fora "Swimwear or Underwear" (piscina, praia) e "Gambling". Com
// marca, a foto só vai para o e-mail do dono, que decide se oculta: o site não
// esconde nada sozinho (v3.8.12).
export const BUSCA_MODERACAO_CONFIANCA_MIN = 80;
export const BUSCA_MODERACAO_ESCONDE = Object.freeze([
  'Explicit', 'Explicit Nudity', 'Non-Explicit Nudity of Intimate parts and Kissing', 'Non-Explicit Nudity',
  'Violence', 'Visually Disturbing', 'Hate Symbols', 'Drugs & Tobacco', 'Drugs', 'Tobacco', 'Alcohol', 'Rude Gestures',
]);
// Buscas por IP (D1, sem custo na Amazon): rajada de 60 e 600 por hora.
export const BUSCA_IP_BUCKET = { capacity: 60, perHour: 600 };
// Itens por envio do indexador para /api/busca/indexar (o D1 aceita 100
// parâmetros por consulta: o slug mais 90 fotos cabem).
export const BUSCA_LOTE_MAX = 90;
// Leituras que cada projeto pode escolher (campo `buscaLeituras`). A moderação
// fica de fora de propósito: segue só a variável global ROSTO_LEITURAS.
export const BUSCA_LEITURAS_PROJETO = Object.freeze(['texto', 'coisas']);

// Prévia do álbum com senha (v3.7): o "easter egg" da página "em breve" (5
// toques no título → campo de senha). Quem acerta ganha um cookie de
// PREVIA_COOKIE_DIAS dias que abre o álbum antes do lançamento (só ver, sem
// painel). Trocar ou tirar a senha no painel derruba as prévias abertas.
export const PREVIA_SENHA_MIN = 6;
export const PREVIA_COOKIE_DIAS = 30;
export const PREVIA_TENTATIVAS_POR_IP_HORA = 8;
export const PREVIA_TENTATIVAS_POR_DIA = 200;

// ---------------------------------------------------------------------------
// Evento só para aprovados (v6.3.0, src/acesso.js — guia em docs/ALBUM.md)
// ---------------------------------------------------------------------------
// A pessoa pede acesso com o nome e uma selfie; o dono ou a editora olham e
// aprovam. O cookie de acesso vale ACESSO_COOKIE_DIAS dias, só no aparelho que
// pediu. O pedido que ninguém decide em ACESSO_CORTE_DIAS dias é
// recusado pelo cron, e a selfie vai junto.
export const ACESSO_COOKIE_DIAS = 365;
export const ACESSO_PEDIDO_COOKIE_DIAS = 30;
export const ACESSO_PEDIDO_VALIDADE_DIAS = 7;
// A poda e a varredura rodam uma vez por dia: cortando um dia antes, nenhuma
// foto de rosto passa de ACESSO_PEDIDO_VALIDADE_DIAS dias.
export const ACESSO_CORTE_DIAS = ACESSO_PEDIDO_VALIDADE_DIAS - 1;
// Pedidos parados por projeto: acima disto, o formulário pede para esperar.
export const ACESSO_PENDENTES_MAX = 500;
// Por IP e por hora, de propósito generoso: a turma pode pedir toda junta do
// Wi-Fi da escola, atrás de um IP só (RETOMADA §5.12). Quem barra robô é o
// Turnstile.
export const ACESSO_PEDIDOS_IP_HORA = 300;
// Cada quadro da confirmação do rosto chega reduzido no aparelho (640 px,
// JPEG): 400 KB é folga. São ACESSO_QUADROS quadros, tirados da câmera ao vivo
// (sem foto da galeria): de frente e os dois desafios sorteados.
export const ACESSO_SELFIE_MAX_BYTES = 400_000;
export const ACESSO_QUADROS = 3;
// O corpo do pedido: os quadros em base64 (4/3 do tamanho) e o resto.
export const ACESSO_CORPO_MAX = Math.ceil(ACESSO_SELFIE_MAX_BYTES / 3) * 4 * ACESSO_QUADROS + 8_000;
// "Procurar nas fotos da festa" (src/acesso-prova.js): uma ou duas buscas na
// Rekognition (~US$ 0,001 a 0,002). Teto por dia no site inteiro, contra toque
// repetido ou script: 1000 desde a 6.6.0, porque o pedido procura sozinho ao
// chegar e a turma inteira pede no mesmo dia. No pior caso, US$ 1 a 2 por dia,
// fora a busca de "minhas fotos" de cada liberado, que não passa pelo balde
// global da busca.
export const ACESSO_CONFERENCIAS_DIA = 1000;
export const ACESSO_NOME_MAX = 80;
export const ACESSO_RECADO_MAX = 200;
// A lista de formandos colada pelo dono ou pela editora.
export const ACESSO_LISTA_MAX_NOMES = 800;
// O teto do campo "Aparelhos por pessoa" no painel.
export const ACESSO_APARELHOS_MAX = 5;

// ---------------------------------------------------------------------------
// Controle de acesso por projeto (#136, src/controle.js) e validade (#441)
// ---------------------------------------------------------------------------
// O dono liga QUALQUER combinação de: senha simples, código por e-mail (para
// quem está na lista dele) e pedido com aprovação. Entrou por um, entrou. O
// cookie é por projeto e dura CONTROLE_DIAS_PADRAO dias (configurável).
export const CONTROLE_DIAS_PADRAO = 30;
export const CONTROLE_DIAS_MAX = 365;
export const CONTROLE_SENHA_MIN = 6;
// A lista de e-mails e domínios autorizados: mora no D1 (uma linha por projeto),
// não na lista de projetos do KV, que é lida a cada pedido.
export const CONTROLE_LISTA_MAX = 500;
// Senha: só a ERRADA gasta (o público de um evento é um IP só, RETOMADA §5.12).
// Por aparelho (um cookie nosso) e por hora: quem erra trava a si mesmo, não o
// Wi-Fi. Cookie se joga fora, então o que segura a força bruta é o por IP: 60/h,
// cada tentativa com um Turnstile novo, são 1.440/dia contra senhas de 6+
// caracteres. Por projeto e por dia, contra quem chuta de muitos IPs.
export const CONTROLE_SENHA_ERROS_APARELHO_HORA = 10;
export const CONTROLE_SENHA_ERROS_IP_HORA = 60;
export const CONTROLE_SENHA_ERROS_DIA = 200;
// Código por e-mail: 5 tentativas por código (e por endereço, em 1 h, 15 ao
// todo); o pedido segue EMAIL_CODE_* (balde por IP, 3/h por endereço, teto do dia).
export const CONTROLE_CODIGO_TENTATIVAS = 5;
// O código vale pouco: 10 minutos (o do portão do Drive vale 15).
export const CONTROLE_CODIGO_TTL_SECS = 10 * 60;
export const CONTROLE_CODIGO_TENTATIVAS_ENDERECO_HORA = 15;
// "Disponível até": o aviso discreto aparece nos últimos N dias.
export const VALIDADE_AVISO_DIAS = 14;

// ---------------------------------------------------------------------------
// Envio de fotos pelo site (v4.0.0, src/envio.js — guia em docs/ENVIO.md)
// ---------------------------------------------------------------------------
// O arquivo sai do celular em PARTES, passa pelo Worker e vai para a pasta de
// envio do evento no Google Drive (envio retomável da Drive API). O Drive
// exige que toda parte, menos a última, seja múltipla de 256 KiB.
export const ENVIO_PARTE_MULTIPLO = 256 * 1024;
// A parte que a página começa usando; ela mesma encolhe quando a rede falha e
// cresce quando vai bem (entre o mínimo e o máximo abaixo).
export const ENVIO_PARTE_BYTES = 4 * 1024 * 1024;
export const ENVIO_PARTE_MIN_BYTES = 1024 * 1024;
export const ENVIO_PARTE_TETO_BYTES = 16 * 1024 * 1024;
// Teto do corpo de cada pedido (v5.2.2, revisão de 29/11/2026). O corpo é lido
// inteiro na memória do isolate (128 MB, dividida com os pedidos que ele
// atende ao mesmo tempo), e antes desta versão só a parte de envio tinha teto:
// um POST anônimo de 90 MB em /api/drive-link era lido e interpretado inteiro.
// `lerCorpo` (src/utils.js) para de ler ao passar do teto, com ou sem
// Content-Length, e o roteador responde 413.
// - JSON: de visitante, as selfies da busca pelo rosto (~60 KB cada na
//   prática; três no teto de ROSTO_IMAGEM_MAX_B64 passariam daqui e levariam
//   413); do painel, um projeto. O pedido de acesso tem teto próprio
//   (ACESSO_CORPO_MAX).
export const CORPO_JSON_MAX = 1024 * 1024;
// - Pedido de remoção com foto anexada: 2 MB viram ~2,8 milhões de caracteres
//   em base64, mais os campos.
export const CORPO_REMOCAO_MAX = 3 * 1024 * 1024;
// - Formulário (login, editora, suporte): campos curtos, sem arquivo.
export const CORPO_FORMULARIO_MAX = 64 * 1024;
// - Restaurar backup (só o dono): projetos e consentimentos de anos.
export const CORPO_BACKUP_MAX = 32 * 1024 * 1024;
// - O indexador (token próprio): o estado de um álbum e os textos de um lote.
export const CORPO_INDEXADOR_MAX = 8 * 1024 * 1024;

// O que o servidor aceita num pedido só: o corpo é lido inteiro na memória do
// Worker (128 MB) antes de seguir para o Google, e a Cloudflare corta pedidos
// acima de 100 MB. 32 MiB deixa folga nos dois.
export const ENVIO_PARTE_MAX_BYTES = 32 * 1024 * 1024;
// Um arquivo: até 5 GB (um vídeo longo em 4K). O teto existe para um pedido
// absurdo não reservar o dia inteiro de uma vez.
export const ENVIO_MAX_BYTES = 5 * 1024 * 1024 * 1024;
// Arquivos começados por IP. Balde largo de propósito (RETOMADA §5.12): numa
// festa a turma inteira manda do mesmo Wi-Fi, e 300 pessoas com 100 fotos
// cada são 30 mil arquivos de um IP só. Quem segura abuso de verdade são o
// Turnstile do passe, os tetos do dia e o espaço livre no Drive, abaixo.
export const ENVIO_IP_BUCKET = { capacity: 30000, perHour: 30000 };
// Partes (e perguntas "onde parou?") por IP: só um freio para um laço
// descontrolado — cada parte já exige o selo de uma sessão aberta com passe.
export const ENVIO_PARTE_IP_BUCKET = { capacity: 200000, perHour: 200000 };
// Passes pedidos por IP (cada um gasta uma conferência no Turnstile).
export const ENVIO_PASSE_IP_BUCKET = { capacity: 600, perHour: 600 };
// Tetos do DIA, por álbum (contador atômico, src/counters.js). São o freio de
// um script com passe válido despejando lixo: o Drive é do dono.
export const ENVIO_TETO_ARQUIVOS_DIA = 40000;
export const ENVIO_TETO_MB_DIA = 200 * 1024; // conta o que CHEGA, não o que se promete
// Abaixo disto de espaço livre no Drive o site para de aceitar envio (e o
// healthz avisa antes: ENVIO_AVISO_DRIVE_BYTES). O Drive cheio também para o
// Gmail e o Fotos da conta: melhor recusar foto do que travar a conta do dono.
export const ENVIO_MARGEM_DRIVE_BYTES = 2 * 1024 * 1024 * 1024;
export const ENVIO_AVISO_DRIVE_BYTES = 10 * 1024 * 1024 * 1024;
// O passe (depois do Turnstile e da declaração): a noite do evento inteira.
export const ENVIO_PASSE_TTL_SECS = 12 * 3600;
// A sessão de um arquivo. O Google guarda a dele por uma semana; a nossa
// vence um dia antes, para a página nunca insistir numa sessão morta.
export const ENVIO_SESSAO_TTL_SECS = 6 * 86400;
// A assinatura de quem manda (vira o crédito das fotos dela).
export const ENVIO_ASSINATURA_MIN = 2;
export const ENVIO_ASSINATURA_MAX = 40;
// Quantas assinaturas diferentes uma página de evento credita; daí em diante
// a foto fica com o crédito da pasta ("Turma 2026"). Sem teto, um script
// encheria a página de nomes.
export const ENVIO_ASSINATURAS_POR_LISTA = 80;
// A declaração que a pessoa marca antes de enviar. O texto EXATO vai para o
// registro de consentimento (D1): mudou aqui, mude os Termos (item 6-A) e a
// TERMS_VERSION.
export const ENVIO_DECLARACAO = 'As fotos e os vídeos são meus ou tenho autorização de quem fez e de quem aparece para publicá-los neste álbum, e li os Termos de Uso.';
// O texto das caixas de aceite da busca pelo rosto (02/12/2026). O rosto é
// dado sensível (LGPD, art. 5º, II): o consentimento tem de ser específico e
// destacado, para uma finalidade dita (art. 11, I), e autorização genérica é
// nula (art. 8º, §4º). A caixa mostra este texto e o registro de
// consentimento grava este mesmo texto (registraAceite): mudou aqui, muda nos
// dois. Quem tem menos de 18 anos: ver /privacidade#busca-rosto.
// Encurtar (24/12/2026, com o ok do dono) só mexe na redação: dizer que é dado
// biométrico, para quê, onde, que não fica guardada, que a foto é de quem envia
// e o responsável de quem tem menos de 18 são o que torna o consentimento específico. Não tire nenhum.
export const ROSTO_ACEITE_BUSCA = 'Autorizo usar esta selfie (dado biométrico) só para achar minhas fotos neste álbum, agora, sem guardá-la. Sou eu na foto. Menor de 18 anos: meu responsável sabe e concorda.';
export const ROSTO_ACEITE_SAIR = 'Autorizo guardar o código do meu rosto só para me tirar da busca deste álbum, até o fim do álbum. A foto é minha, e se eu tiver menos de 18 anos meu responsável sabe e concorda.';
// Quantos dias cada evento guarda no resumo (`ResumoCap.dd`, src/drive.js): os
// de mais fotos. É por eles que a página de envio sugere o evento pelo dia da
// foto. Um festival de três dias cabe; um evento com cinco anos guarda os
// dias cheios de cada ano.
export const RESUMO_DIAS_MAX = 12;
// O que o site aceita, pela extensão (o tipo que o navegador declara não é
// confiável; os primeiros bytes são conferidos na primeira parte). Só foto e
// vídeo: nada que o Drive abriria como documento ou programa.
export const ENVIO_TIPOS = Object.freeze({
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
  heic: 'image/heic', heif: 'image/heif', avif: 'image/avif', dng: 'image/x-adobe-dng',
  mp4: 'video/mp4', m4v: 'video/x-m4v', mov: 'video/quicktime', '3gp': 'video/3gpp', webm: 'video/webm',
});

// As cores do álbum com domínio próprio (Entre Nós), num lugar só (v3.9.0):
// a página do álbum, a do evento, a da editora, a ajuda e o app instalado.
// O fundo, os cartões e as bordas são os do fotos.lucafchala.com (v3.9.2,
// pedido do dono: o preto neutro de lá; nem o quase-preto quente de antes,
// que puxava para o marrom, nem o azul-marinho da 3.9.0). As cores do Colégio
// Santa Cruz ficam nos detalhes: o amarelo (#F9DE4B) SÓLIDO nos destaques
// (misturado ou transparente sobre o escuro, vira oliva/marrom) e o azul
// (#243580) nas linhas, nas barras e no brilho do rodapé.
export const PALETA_ALBUM = Object.freeze({
  bg: '#0a0a0a', card: '#141414', card2: '#1c1c1c', borda: '#262626', esqueleto: '#1d1d1d',
  txt: '#f0ebe5', txt2: '#bbbbbb', mudo: '#999999', dim: '#8c8c8c',
  sol: '#f9de4b', azul: '#243580',
  /** O fundo com transparência (botão de vidro, sombra da capa): "r,g,b". */
  bgRgb: '10,10,10',
});

/** Por quantos dias fica a cópia automática dos projetos, categorias e contas (src/copia-diaria.js, 6.24.0). */
export const COPIA_DIAS = 30;

// Pedidos de remoção (LGPD) e o prazo (6.21.0, #499).
/** Em quantos dias o site promete responder (/privacidade e o formulário da página do evento dizem o mesmo número). */
export const PEDIDO_PRAZO_DIAS = 15;
/** E o de responsável por um menor: 48 h (docs/legal/direitos-do-titular.md, público em /legal). */
export const PEDIDO_PRAZO_MENOR_DIAS = 2;
/** Com quantos dias de espera o dono recebe um lembrete. Passado o prazo, a cada PEDIDO_LEMBRETE_ATRASO_DIAS. */
export const PEDIDO_LEMBRETE_DIAS = Object.freeze([3, 7, 10, 13, 15]);
/** De responsável por um menor: tem prioridade, e o lembrete começa no dia seguinte. */
export const PEDIDO_LEMBRETE_MENOR_DIAS = Object.freeze([1, 2, 3, 5, 7, 10, 13, 15]);
export const PEDIDO_LEMBRETE_ATRASO_DIAS = 5;

// Gravar sem apagar o que o outro gravou (src/gravacao.js, #494).
/** Quanto tempo a vez de gravar fica com quem a pediu. Gravar leva menos de 1 s (até ~3 s com a espera do KV); quem some no meio prende os outros por isto. */
export const VEZ_DE_GRAVAR_MS = 8_000;
/** Depois de uma vez que ninguém confirmou, por quanto tempo só grava quem leu a versão dela: é o prazo em que a cópia do KV noutro local ainda pode ser a velha. */
export const VEZ_SUMIDA_MS = 120_000;
/** Por quanto tempo o Worker refaz sozinho um pedido que perdeu a vez. Passa de VEZ_DE_GRAVAR_MS de propósito: cobre quem sumiu. */
export const INSISTE_MS = 9_000;
/** O KV aceita uma gravação por segundo em cada chave. */
export const KV_MESMA_CHAVE_MS = 1_100;
/** Texto maior que isto não é copiado no Durable Object (o teto dele é 2 MB por valor, e o texto pode ocupar 2 bytes por letra): sobra só o número da versão. */
export const COPIA_VERSAO_MAX = 900_000;
