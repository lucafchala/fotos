# Registro das operações de tratamento (ROPA)

**Art. 37 da LGPD** — o controlador deve manter registro das operações de
tratamento que realizar.

- **Controlador:** Luca Ferriani Chala — pessoa natural, atividade de fotografia.
- **Canal do encarregado / titular:** privacidade@lucafchala.com
- **Sistema:** `fotos.lucafchala.com` — Cloudflare Worker único (`src/`), armazenamento em Cloudflare KV, Cloudflare D1 e Durable Objects (contadores, limites e a última versão da lista de projetos e da prestação de contas, para uma gravação não apagar outra). Uma cópia automática por dia dos projetos, das categorias e da prestação de contas fica 30 dias no KV (v6.24.0), sem pedidos de remoção nem aceites. Desde a v2.0 há também um **ambiente de prévia** com armazenamento próprio (seção 10).
- **Última revisão:** 2027-01-02 (mosaico da turma e prévia borrada; antes, 2026-12-25: remoção a pedido vale para as cópias da foto em outros projetos, e a identificação da foto fica depois dos 180 dias do pedido; antes, 2026-12-23: fatos conferidos no código: entrada pelo rosto, prazos, índice, GitHub Actions, conta do Drive; antes, 2026-12-17: seção 12: selfie de três quadros; R2: original por 30 dias; antes, 2026-12-12: seção 18: evento só para a turma, pedido de acesso com a confirmação do rosto pela câmera; antes, 2026-11-29: busca pelo rosto: base legal do índice no termo de autorização; o índice não tem prazo; antes, 2026-11-17: R2 no leste da América do Norte; finalidade da busca nas fotos: a moderação só avisa; antes, 2026-11-14: buscadores, IndexNow e treino de IA nos álbuns públicos)
- **Fonte da verdade técnica:** `src/index.js` (roteador e cron), `src/rota-*.js` (rotas), `src/consentimento.js` e `src/rota-pedidos.js` (retenção), `src/config.js` (prazos e limites), `src/projetos.js` (persistência), `src/drive.js` (leitura das pastas do Drive pela galeria própria), `src/snapshot.js` e `src/sumiram.js` (cópia da lista e fotos apagadas, seção 11), `migrations/` (esquema do D1).

---

## 1. Fotografias dos eventos (imagem de pessoa identificável)

| Campo | Conteúdo |
| --- | --- |
| **Dados** | Imagem de pessoas identificáveis (rosto, corpo, contexto). Eventualmente nome do evento/turma associado. |
| **Titulares** | Participantes dos eventos: formandos, convidados, familiares — **incluindo crianças e adolescentes**. |
| **Origem** | Captação fotográfica no evento, pelo próprio controlador. |
| **Finalidade** | (a) entrega do material aos contratantes/participantes; (b) divulgação do trabalho do fotógrafo (portfólio, site, redes); (c) publicação editorial, jornalística, cultural e educacional. |
| **Base legal** | **Art. 7º, IX** (legítimo interesse) para entrega e portfólio — ver [`LIA.md`](./LIA.md). **Art. 7º, I** (consentimento) / **art. 14, §1º** (consentimento do responsável, para menores) quando há aceite dos Termos no gate do Drive. **Art. 4º, I** (fora do escopo da LGPD) para projetos estritamente familiares e não econômicos. |
| **Categoria especial?** | **Sim, na busca pelo rosto** (seção 12): o vetor do rosto é dado biométrico (art. 5º, II; art. 11). Nas demais operações, a imagem não é tratada para identificação. |
| **Armazenamento** | Google Drive (pastas por evento) é a origem das fotos. Desde a v3.8.3 o site guarda **cópias** no R2 da Cloudflare (`FOTOS_R2`): as miniaturas (`w/<id>/<largura>`) e, quando alguém baixa uma foto ou toca um vídeo na galeria pela primeira vez (v4.4.0), o arquivo (`o/<id>`), para a galeria não depender do Google a cada visita (a miniatura fica 7 dias e o original 30, sem renovar; desde a 6.8.0 não há pré-cópia). A cópia de uma foto ou de um vídeo é apagada quando ele é ocultado, removida a pedido ou apagada da pasta (na hora, e de novo por uma faxina diária); a rota das fotos só serve o que está num álbum do site, aberto ao público, com endereço assinado (v3.8.8). Fora isso o site guarda a URL do Drive e as URLs das capas. A **galeria própria** (`/galeria/<slug>`, desde 29/10/2026 aberta a todos nos álbuns públicos, sem o portão de consentimento; família e privado exigem o passe do portão) lê a lista da pasta pela API do Drive e repassa os downloads pelo Worker (o arquivo baixado fica em cópia no R2, como descrito acima); o que fica em cache, por 10 minutos e na Cache API da Cloudflare, é só a lista de arquivos (identificador, nome, dimensões, tamanho, **autor** — o nome da subpasta de créditos —, **data e hora de captura** lida do arquivo e, em vídeos e Live Photos, a duração e o vídeo pareado; **sem GPS e sem dados da câmera**). A pasta pode ser **colaborativa** (várias pessoas enviam fotos) e a galeria mostra fotos de mais de um autor, com terceiros e menores retratados; o canal de remoção da seção 3 e a prioridade para menores são a salvaguarda. A cópia durável da lista está na seção 11. A foto baixada passa pela Cloudflare a caminho do participante. Os vídeos da galeria têm ainda versões leves e capas (`v/<id>/…`), geradas por uma rotina no GitHub Actions, sem prazo: saem quando o vídeo é ocultado, removido a pedido ou apagado do Drive; o que só muda de pasta, ou cujo projeto é excluído, deixa de aparecer no site, mas a versão leve fica guardada até ser apagada a pedido ou à mão. O **mosaico da turma** (6.37.0), quando o controlador publica um, guarda no R2 (`mosaico/…`) uma imagem feita com miniaturas das fotos do álbum, a lista de quais são e a foto da turma que ele escolheu; a foto ocultada deixa de aparecer nele junto com o resto do site, e o pedaço com ela é apagado na faxina do dia. O navegador do visitante pode guardar a foto vista por até 4 h. |
| **Compartilhamento** | Google (operador de hospedagem; a conta do Drive é **pessoal**, sem Data Processing Addendum: pendente de avaliação jurídica). GitHub (Actions): a rotina das versões leves baixa os vídeos originais, e a do índice e das buscas baixa as fotos (seções 12 e 14). Terceiros a quem o link do Drive for repassado pelo próprio titular. Veículos editoriais, nos casos do item (c). **Buscadores e serviços de IA** (desde a v3.11.0, decisão do controlador de 13/11/2026): as páginas e fotos dos álbuns **públicos** podem ser rastreadas por buscadores (Google, Bing e os demais) e lidas por serviços de inteligência artificial, **inclusive para treino de modelos** (`robots.txt` com `ai-train=yes`); Bing, Yandex e os outros participantes do IndexNow são avisados quando uma página pública entra ou sai (só o endereço da página, nenhum dado pessoal além do que a própria página mostra). Não é um compartilhamento ativo de arquivos: é a publicação aberta, lida por quem a visita. Família e privado ficam fora (noindex, fora dos sitemaps e do IndexNow, atrás do portão). Uma foto removida sai do site e, com o tempo, dos buscadores, mas **não sai de um modelo já treinado** — ver RIPD, R12. |
| **Retenção** | Enquanto publicado / útil ao contratante. Removível a pedido, a qualquer tempo. Sem prazo automático. |
| **Transferência internacional** | Sim — EUA. Ver [`transferencia-internacional.md`](./transferencia-internacional.md). |
| **Salvaguardas** | Gate de acesso com Turnstile + aceite de Termos + autodeclaração por categoria; nonce de página assinado; rate limit; canal de remoção em um clique no rodapé de cada evento. |

---

## 2. Registro de autorização de uso de imagem (consent log)

Gravado a cada liberação do link do Drive. Tabela `image_use_consent` (D1),
esquema em `migrations/0001_consent.sql` e `0002_access_type.sql`; escrita em
`handleDriveLink()` (`src/rota-drive.js`) e `registraAceite()` (`src/aceite.js`).

| Campo | Conteúdo |
| --- | --- |
| **Dados** | `created_at`, `event_slug`, `event_title`, `drive_target`, `access_type`, `terms_version`, `terms_hash`, `consent_text`, `declaration_text`, `consenter_name` (informado pelo titular: opcional, exceto em álbum de família ou privado aberto sem a verificação de segurança, em que é obrigatório — #146), `turnstile_ok` (como a pessoa foi verificada: `0` nenhuma — caminho sem Turnstile; `1` Turnstile; `2` código por e-mail, seção 9), `ip`, `country`, `region`, `city`, `timezone`, `asn`, `as_org`, `colo`, `user_agent`, `accept_language`, `referrer`, `page_url`. |
| **Titulares** | Quem acessa as fotos de um evento; quem usa a busca pelo rosto ou sai dela (linhas `rosto` e `rostosair`, seção 12); quem envia fotos (seção 17) e quem pede acesso (seção 18). |
| **Origem** | Formulário do gate (nome) + cabeçalhos e metadados da requisição (o resto). |
| **Finalidade** | Comprovar **quando, por quem e sob qual texto exato** a autorização de uso de imagem foi dada. É a prova de não-repúdio: cada registro guarda a versão dos Termos **e o hash SHA-256 do HTML exibido**, então o texto aceito é reconstituível mesmo depois de os Termos mudarem. |
| **Base legal** | **Art. 7º, II** (cumprimento de obrigação legal — dever de comprovar consentimento, art. 8º, §2º) e **art. 7º, VI** (exercício regular de direito). O IP e o User-Agent especificamente: **art. 7º, IX** + **art. 16, I**. |
| **Retenção** | **1825 dias (~5 anos)** — `CONSENT_RETENTION_DAYS` em `src/consentimento.js`, apagado pelo cron diário (`pruneOldConsent`). O prazo acompanha a prescrição da reparação civil (CC art. 206, §3º, V). |
| **Transferência internacional** | Sim — D1 na infraestrutura Cloudflare. |
| **Cópias (backup)** | Desde o backup v3, o arquivo baixado em *Ajustes → Baixar backup JSON* (`GET /api/backup`) traz a **linha inteira** de cada aceite — IP, localização aproximada, User-Agent, nome quando informado — além dos pedidos de remoção. A cópia completa do banco é o `wrangler d1 export` (`docs/RELEASE.md`), que leva **todas** as tabelas, inclusive a lista de e-mails dos projetos (seção 19), os nomes e pedidos de acesso (seção 18). O D1 tem ainda as cópias automáticas da própria Cloudflare (Time Travel), de retenção não conferida na conta. O arquivo do painel e o export vivem **só no computador do controlador**, guardadas protegidas (disco ou arquivo criptografado, fora de pasta sincronizada sem criptografia) e seguem a **mesma retenção** do registro: cópia com aceite de mais de 1825 dias é apagada ou substituída por uma mais nova ([`politica-de-retencao.md`](./politica-de-retencao.md)). O restore só acrescenta aceites ausentes (nunca altera um existente), recusa os vencidos e **não roda na prévia** (seção 10). |
| **Observação** | O texto gravado é sempre o **canônico do servidor** (`CONSENT_LABEL`, `ACCESS_DECLARATIONS`), nunca o que o cliente enviar. Um cliente adulterado não consegue registrar um consentimento com texto diferente do exibido. |

---

## 3. Solicitações de remoção de foto

Formulário no rodapé de cada evento. Gravado em KV, um registro por pedido
(`removal_request:<id>`, desde a v2.0; antes, uma lista única
`removal_requests`, migrada pelo cron diário e então apagada); handler
`handleRemovalRequest()` (`src/rota-pedidos.js`), armazenamento em `src/pedidos.js`.

| Campo | Conteúdo |
| --- | --- |
| **Dados** | E-mail (obrigatório), telefone (obrigatório), motivo (`eu`, `menor` ou `outro`), identificação da foto (número, URL ou arquivo enviado), mensagem (opcional), evento, data. Com a URL, a foto é reconhecida e ficam os mesmos campos dela. Pedido feito **pela galeria** (`POST /api/galeria/remocao`, `handleGaleriaRemocao()`): e-mail, motivo (`eu`, `menor` ou `outro`), mensagem (opcional), evento e a **foto aberta** (ID do Drive, nome, medida e tamanho do arquivo, que não são dado pessoal por si); **sem telefone** e sem aceite marcado (aviso informativo com o link da política). Marcas gravadas no pedido: `prioridade` (motivo `menor`) e `desfecho` (`removida`, `mantida_na_galeria`; pedidos antigos podem trazer `ocultada`, de quando a foto saía da galeria na hora). |
| **Titulares** | Pessoas retratadas ou seus responsáveis legais. |
| **Origem** | Preenchimento direto pelo titular; ou registro do controlador, quando o pedido chega por WhatsApp, e-mail ou pessoalmente (`src/pedido-de-fora.js`, 6.34.0): o link da foto, o motivo, o dia e, se for preciso, o contato e o que a pessoa disse. |
| **Finalidade** | Localizar a foto, atender ao pedido e comunicar o resultado. E-mail e telefone servem para **confirmar identidade** e responder. |
| **Base legal** | **Art. 7º, II** (cumprimento de obrigação legal: atender ao direito de eliminação/oposição, art. 18) e **art. 7º, I** (consentimento marcado no formulário). |
| **Retenção** | **180 dias após a resolução** — `REMOVAL_RETENTION_DAYS`, apagado pelo cron diário (`pruneResolvedRemovalRequests` → `podaResolvidos`). Desde a v2.0 o cron é o único caminho de poda (a verificação que vinha de carona em cada nova solicitação dependia de regravar a lista inteira, e saiu com ela); se o cron parar, o `/api/healthz` acusa em até 26 h (`cron:last`). Do pedido que removeu uma foto fica só a identificação dela (código, nome, medida e tamanho do arquivo, projeto, datas), sem nada de quem pediu: é o que a impede de voltar ao ar (6.28.0). Pedidos **não resolvidos nunca são apagados** automaticamente. |
| **Compartilhamento** | Resend (entrega do e-mail ao controlador e do aviso ao titular). |
| **Decisão (galeria)** | O pedido pela galeria **não esconde a foto**: ela fica no ar até o controlador decidir no painel (Pedidos): **"Remover da galeria"** (a foto é ocultada, com as cópias do mesmo arquivo em outros projetos, e sai do site em até 2 minutos; o painel acusa a que ainda aparecer) ou **"Manter na galeria"**. Quem pediu recebe a resposta por e-mail; pedidos do motivo `menor` têm prioridade (assunto do aviso). O **autor** da foto, se tem e-mail nos créditos do projeto, é avisado do pedido e da decisão **sem os dados de contato** de quem pediu. Limites por IP em `src/config.js` (contador em Durable Object, janela de 1 dia; o IP não é gravado no pedido). |
| **Nota de minimização** | A foto enviada **não é gravada** no banco — trafega só no e-mail. E os **metadados EXIF são removidos no servidor antes disso** (`stripImageMetadata()`): quem envia uma foto pedindo remoção não está oferecendo as coordenadas de GPS de onde ela foi tirada, e não precisamos delas. Ver `politica-seguranca-informacao.md`. |

---

## 4. Mensagens de suporte

Formulário em `/suporte`; handler `handleSupportRequest()` (`src/rota-pedidos.js`).

| Campo | Conteúdo |
| --- | --- |
| **Dados** | Nome (opcional), e-mail (opcional), mensagem. |
| **Finalidade** | Responder ao contato. |
| **Base legal** | **Art. 7º, I** (consentimento, marcado no formulário) e **art. 7º, V** (procedimentos preliminares a contrato, quando o contato é comercial). |
| **Armazenamento** | **Nenhum.** A mensagem é enviada por e-mail e não é gravada em KV nem em D1. A retenção passa a ser a da caixa de entrada do controlador. |
| **Compartilhamento** | Resend. |
| **Exceção técnica** | Um **hash truncado** da mensagem fica em KV por 1 h, apenas para suprimir envios duplicados. Não é reversível para o texto e expira sozinho. |

---

## 5. Contadores de acesso

| Campo | Conteúdo |
| --- | --- |
| **Dados** | `views:<slug>` e `drive_clicks:<slug>` — inteiros agregados por projeto. Desde a v2.0: a mesma contagem **por dia** (`d:<AAAA-MM-DD>:<chave>`), e quantos acessos ao Drive o portão liberou por **modo de verificação**; desde a v3.1, nos projetos com capítulos, as aberturas e os downloads também **por capítulo** (`galeria:<slug>:<capítulo>…`, o mesmo tipo de número) (`gate:turnstile`, `gate:email`, `gate:noscript`, também por dia). |
| **Dado pessoal?** | **Não.** É contagem agregada, sem identificador, sem sessão, sem perfil. A contagem por dia e por modo continua sendo só número: não leva IP, projeto (no caso do modo), cookie nem horário — o dia é o menor recorte. |
| **Cookie associado** | `fv_<slug>=1`, expira em 1 h, `Secure`, `SameSite=Lax`, escopo do próprio projeto. Serve só para não contar a mesma visita duas vezes na mesma hora. Não identifica, não persiste, não é lido por terceiro. |
| **Base legal** | **Art. 7º, IX** (legítimo interesse — métrica própria). |
| **Retenção** | Totais: indefinida (agregado, sem titular), apagados junto com o projeto. Série por dia: **400 dias**, podada automaticamente no primeiro incremento de cada dia (`Counter`, `src/counters.js`) e apagada junto com o projeto. |

---

## 6. Telemetria de desempenho

`POST /api/perf`, amostrado em 10% das visitas no cliente.

| Campo | Conteúdo |
| --- | --- |
| **Dados** | Tempos de carregamento e de resposta (FCP, LCP, TTFB, INP, tempo das imagens e do filtro), estabilidade da página (CLS), contagem de imagens, largura da viewport, até 3 mensagens de erro de JavaScript por visita (sem URL, e-mail nem token, cortadas em 200 caracteres), `colo` (datacenter Cloudflare) e `country`. |
| **Dado pessoal?** | **Não.** Sem identificador, sem cookie, sem IP, sem sessão. `country` é granularidade de país. |
| **Destino** | Log estruturado do Cloudflare e Workers Analytics Engine (dataset `fotos_perf`), da mesma Cloudflare; e a contagem por dia (quantas amostras deram cada tempo, e cada mensagem de erro) num Durable Object do site, que o painel lê. **Nunca gravado em KV.** |
| **Retenção** | Log: a do Cloudflare Logs. Analytics Engine: três meses, apagado pela própria Cloudflare. Contagem por dia: 90 dias, podada na primeira amostra de cada dia. |
| **Base legal** | **Art. 7º, IX**. |

---

## 7. Sessão administrativa

| Campo | Conteúdo |
| --- | --- |
| **Dados** | Token aleatório de 256 bits; registro em KV com data de criação, último uso e uma impressão (hash FNV do User-Agent). |
| **Titular** | O próprio controlador. À parte do painel, a editora de um álbum entra com senha própria (cookie `editora_<projeto>`, 30 dias) e vê, só naquele álbum, os nomes e as fotos do rosto dos pedidos de acesso, inclusive de menores (seção 18). Termo de confidencialidade: pendente de avaliação jurídica. |
| **Finalidade** | Autenticar o painel. |
| **Base legal** | **Art. 7º, IX** (segurança do próprio sistema). |
| **Retenção** | 24 h absolutas; 2 h de inatividade encerram antes. Apagado no logout e na troca de senha (varredura de todas as outras sessões). |
| **Cookie** | `__Host-session` — `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, sem `Domain`. |

---

## 8. Registros de segurança

| Campo | Conteúdo |
| --- | --- |
| **Dados** | Contadores de rate limit por IP (Durable Object `RateLimiter`, um por rota e IP), contador de falhas de login por IP (o mesmo `RateLimiter`, chave `login-fail`), e a contagem de projetos abertos sem Turnstile por IP, lida do registro de consentimento (seção 2) para o alerta de varredura. |
| **Finalidade** | Conter força bruta e abuso; alertar o controlador. |
| **Base legal** | **Art. 7º, IX** + **art. 16, I** (guarda para exercício regular de direito). |
| **Retenção** | Curta. Janela fixa: de 10 min a 24 h, apagada pelo alarme do objeto. Balde de fichas (portão do Drive, código por e-mail): apagado assim que enche de novo — minutos a poucas horas. Nenhum registro de segurança sobrevive além disso. O limite por endereço do código por e-mail usa o **hash SHA-256** do e-mail como nome do objeto, nunca o e-mail. |
| **Cookies da Cloudflare** | `cf_clearance` (1 ano, `HttpOnly`, `Secure`) e `__cf_ob` (sessão), gravados pela Cloudflare quando ela confere se o visitante é um robô. O primeiro registra que o navegador passou; o segundo ela não documenta. O site não lê nenhum dos dois. Até 24/12/2026 a conferência rodava em toda visita, por um script que ela punha nas páginas; a 6.18.3 o deixou de fora (`Cache-Control: no-transform`), e resta a conferência que ela faz por conta própria diante de um acesso suspeito. |
| **Nota** | O alerta de login e o de varredura pelo caminho sem Turnstile incluem, por e-mail ao controlador, o IP de origem — é o que permite agir (bloqueio no firewall, consulta ao registro). Os alertas de erro (`sendErrorAlert`) **nunca** incluem IP, cabeçalhos ou corpo de requisição — só mensagem, stack truncada e rota. |

---

## 9. Código de acesso por e-mail (último recurso do gate do Drive)

Para quem não passa pela verificação anti-robô (VPN, bloqueador de anúncios
que quebra o desafio) ou esgotou as tentativas num pico de acesso. Handler
`handleDriveCode()` (`src/rota-drive.js`); confirmação em `handleDriveLink()`.

| Campo | Conteúdo |
| --- | --- |
| **Dados** | E-mail informado pelo titular. Hash SHA-256 do e-mail (nome do objeto de limite por endereço). |
| **Titulares** | Quem acessa as fotos e escolhe esse caminho. |
| **Origem** | Digitado pelo titular no modal do gate. |
| **Finalidade** | Enviar um código de 6 dígitos que libera o mesmo gate (com o mesmo aceite dos Termos). O objetivo é ninguém de verdade ficar sem as fotos. |
| **Base legal** | **Art. 7º, V** (procedimentos a pedido do titular) — a pessoa pede o código. |
| **Armazenamento** | **O e-mail não é gravado** em KV, D1 nem no registro de consentimento. O código também não: o servidor devolve um token HMAC sobre (projeto, código, prazo de 15 min) que não contém o código. O registro de consentimento da liberação marca `turnstile_ok = 2`. |
| **Retenção** | Hash do e-mail: até 2 h (janela de 1 h + alarme). Cópia do e-mail enviado: retenção de logs do Resend. |
| **Compartilhamento** | Resend (entrega do e-mail). |
| **Limites** | Por IP, por endereço (3/h) e teto diário da conta (40) — este protege a franquia de e-mail dividida com remoção e suporte. Apelido `+etiqueta` é recusado e os pontos do Gmail contam como um endereço só, para ninguém multiplicar envios para a mesma caixa. Valores em `src/config.js`. |
| **Quando aparece** | Só quando o acesso está bloqueado: verificação anti-robô falhou/travou, ou o gate recusou por verificação, limite, servidor ou rede depois das tentativas automáticas. |

---

## 10. Ambiente de prévia (teste de mudanças antes da publicação)

Desde a v2.0, cada mudança no código ganha uma **prévia**: o mesmo sistema, num
endereço próprio, com armazenamento **separado** do de produção (KV
`fotos-previa`, D1 `fotos-consent-previa`, Durable Objects próprios). Serve
para o controlador testar a mudança antes de publicá-la. Código: `src/previa.js`.

| Campo | Conteúdo |
| --- | --- |
| **Dados** | Os projetos que o controlador copia para lá (restaurando um backup do painel — título, descrição, links das pastas do Drive, capas); o registro de consentimento, as sessões e os contadores gerados **pelos testes do próprio controlador**. |
| **Minimização** | Restaurar backup na prévia **não traz os pedidos de remoção** (e-mail, telefone e mensagem de terceiros) **nem o registro de consentimento** (IP e aparelho de terceiros) — o código os recusa e diz isso na tela. A prévia não envia heartbeat nem medição de acesso. O menu "Testes" da prévia tem **"E-mail → tudo para o dono"**: todo e-mail da prévia vai ao controlador, com o destinatário original só no assunto — para testar com endereço inventado sem escrever a terceiros. As "métricas de exemplo" são números inventados, sem dado pessoal. |
| **Cookies da prévia** | Só existem na prévia: `previa_ts`, `previa_email`, `previa_portao`, `previa_banco`, `previa_drive`, `previa_rede` (a simulação escolhida — um valor de uma lista fixa, 30 dias, `HttpOnly`) e `previa_aviso` (o aviso de uma ação, 60 s). Preferência técnica de quem testa; nenhum identifica ninguém. |
| **Titulares** | O próprio controlador, em teste. **Não é para participantes:** o endereço não é divulgado, toda página tem a faixa "PRÉVIA" e a resposta `noindex` (não aparece em busca). Se um terceiro, mesmo assim, usar a prévia, o aceite dele fica só no D1 da prévia. |
| **Base legal** | Art. 7º, IX (legítimo interesse — testar a segurança e o funcionamento do serviço antes de publicá-lo). Para dados do próprio controlador, não há titular terceiro. |
| **Retenção** | A limpeza automática diária **não roda** em prévia (cron não alcança prévias — regra da plataforma). Os dados de teste são apagados manualmente: a prévia inteira com `npx wrangler preview delete`; o KV e o D1 de prévia, pelo painel da Cloudflare. Registro honesto do limite: nada aqui é podado sozinho. |
| **Compartilhamento** | Os mesmos operadores de produção (Cloudflare; Resend, nos e-mails de teste, que saem com "[PRÉVIA]" no assunto). |

---

## 11. Cópia da lista de fotos e fotos apagadas (galeria, v3.1)

Tabelas `galeria_snapshot`, `galeria_apagadas` e `galeria_sumidas_pendentes` (D1; esta é a fila de fotos sumidas ainda por conferir, com nome do arquivo, autor e captura, esquema em `migrations/0006_galeria_sumidas_pendentes.sql`, apagada junto com o projeto), e `foto_previa` (D1, `migrations/0010_foto_previa.sql`: cerca de 25 bytes por foto com as cores dela, para o borrão que a galeria mostra enquanto a foto carrega; não permite reconhecer ninguém, e sai quando a foto ou a pasta sai); as duas primeiras em
`migrations/0003_galeria_snapshot.sql` e `0004_galeria_apagadas.sql`; código em
`src/snapshot.js` e `src/sumiram.js`.

| Campo | Conteúdo |
| --- | --- |
| **Dados** | `galeria_snapshot`: a última lista lida de cada pasta (um registro por pasta, ou por capítulo) — identificador do arquivo, nome, dimensões, tamanho, **autor** (nome da subpasta de créditos), **data/hora de captura**. `galeria_apagadas`: identificador, nome, autor, capítulo, seção, captura e o instante em que o sumiço foi percebido. **Sem e-mail, sem GPS, sem dados da câmera e sem dado de visitante.** |
| **Titulares** | Pessoas retratadas e autores das fotos, indiretamente (nome do arquivo e do autor; a imagem em si não é copiada). |
| **Finalidade** | (a) manter a galeria de pé e permitir congelar a lista (moderação da pasta colaborativa); (b) perceber fotos que sumiram da pasta e avisar o controlador (e o autor, se tem e-mail nos créditos) e listar "Fotos apagadas recentemente" no painel. |
| **Base legal** | **Art. 7º, IX** (legítimo interesse — operar e proteger o serviço e o trabalho do controlador), com o dado mínimo que a galeria já exibe. |
| **Retenção** | `galeria_snapshot`: uma linha por pasta, **substituída** a cada mudança e apagada junto com o projeto (a de pasta que saiu do álbum fica guardada, sem valer, até lá). `galeria_apagadas`: **30 dias** (`SUMIRAM_RETENCAO_DIAS` em `src/config.js`), podada a cada gravação e a cada consulta do painel, e apagada junto com o projeto. |
| **Compartilhamento** | Cloudflare (D1). O aviso de fotos apagadas sai por Resend, com os nomes dos arquivos, para o controlador e para o autor com e-mail nos créditos. |
| **Armazenamento local no aparelho** | A galeria guarda no `localStorage` do visitante o instante da última visita a cada projeto/capítulo (`gal-visita:<projeto>:<capítulo>`), para destacar "fotos novas". Fica **só no aparelho**: não é cookie, não vai ao servidor. |

---

## 12. Busca pelo rosto (dado biométrico, v3.2)

Código em `src/rosto.js`, `src/aws.js` e `scripts/rosto-indexa.mjs`; guia em [`docs/ROSTO.md`](../ROSTO.md); riscos no RIPD, **R9**.

| Campo | Conteúdo |
| --- | --- |
| **Dados** | **Selfie de quem busca:** a imagem, reduzida no aparelho para 640 px, só durante a comparação; **não é guardada**. **Índice do álbum:** um vetor numérico por rosto das fotos públicas do álbum, ligado ao identificador da foto e ao capítulo; sem nome. **Prova do aceite:** cada busca e cada saída gravam uma linha em `image_use_consent` (`rosto` / `rostosair`, seção 2) com o texto da caixa e os dados técnicos, **inclusive IP, cidade, provedor e navegador**, por 1825 dias (minimizar, como no pedido de acesso, é pendente de avaliação jurídica). **Quem saiu da busca:** o vetor do rosto da pessoa, enviado por ela, guardado como uma marca dentro do próprio índice do álbum (v3.8.9; até a 3.8.8, numa coleção à parte), e, no KV, a data da saída e quantos rostos ela apagou — **não** as fotos em que a pessoa aparecia. |
| **Titulares** | Quem usa a busca; pessoas retratadas nas fotos do álbum, inclusive menores. |
| **Finalidade** | Permitir que cada pessoa ache as próprias fotos no álbum, e que quem não quer ser achado saia da busca. |
| **Base legal** | **Quem busca e quem sai:** consentimento específico e destacado (art. 11, I), com caixa de aceite a cada envio. **O índice dos retratados:** consentimento específico do titular ou, no caso de menores, do responsável legal (art. 11, I; art. 14, §1º), na finalidade "d) busca pelo rosto" do termo de autorização de imagem. A busca só é ligada depois de aviso prévio à turma e aos responsáveis, com saída imediata para quem pedir; ver RIPD, R9. **Pendente de avaliação jurídica:** o indexador indexa todo rosto das fotos públicas, sem conferir termo por pessoa e sem lista de quem não autorizou. |
| **Retenção** | Selfie: nenhuma. Índice e quem saiu: **sem prazo**. Desde a v4.9.2 o site **não apaga** o índice de um álbum (`ROSTO_APAGA_INDICE = false`, decisão do controlador em 29/11/2026: um índice apagado não volta, e reindexar custa dinheiro e dias). Projeto excluído ou busca desligada no painel: o indexador para de indexar e a busca deixa de responder, mas as coleções `fotos-<slug>` e `fotos-<slug>-sair` ficam na AWS. Apagar uma coleção é ação manual do controlador no console da AWS. O direito de cada titular segue: quem sai da busca tem os rostos apagados do índice na hora. Foto oculta sai do índice na execução seguinte do indexador, mesmo com a busca desligada. Quem pede para sair pode fazê-lo pelo site enquanto o índice existir; se a página do álbum não mostrar mais o botão, o pedido vem por e-mail. Foto removida do álbum sai da busca na execução seguinte, e os rostos dela saem do índice depois de 30 dias fora do álbum (v6.0.0, `ROSTO_AUSENTE_DIAS`: uma foto que some por falha do Drive e volta não é indexada de novo). Os rostos de quem saiu que entrarem com fotos novas são apagados na mesma execução que os indexou. |
| **Compartilhamento** | **Amazon Web Services (Amazon Rekognition)**, região sa-east-1 (São Paulo), como operadora, com o opt-out de treino de IA ativado. O indexador roda no **GitHub Actions** (GitHub, EUA) e baixa cada foto do álbum, reduzida a até 2400 px, para mandar à Amazon; não guarda cópia além da execução. O papel do GitHub é pendente de avaliação jurídica. |
| **Armazenamento local no aparelho** | A selfie (desde a 6.8.0, três quadros tirados em sequência pela câmera, sem gravar vídeo) só existe na memória da página. O **resultado** da busca ("minhas fotos": os identificadores das fotos achadas e até 4 identificadores de rostos do índice, para atualizar a lista sem outra selfie) fica no `localStorage` do aparelho por 30 dias; não vai a outro lugar e some com os dados do site no navegador. |

---

## 13. Apoie o projeto (Pix, v3.3)

A seção mostra um "Pix copia e cola" estático, com a chave do controlador. **O site não trata dado de quem doa:** não registra quem clicou, quem copiou o código nem quem pagou. O pagamento acontece no banco de quem doa, fora do site. A chave publicada nunca é CPF (o painel recusa).

Desde a v6.11.0 há uma prestação de contas em `/contas`. O controlador digita os valores a partir do extrato do banco. O sistema guarda, de cada doação, só a data e o valor, sem nome nem outro dado de quem doou, e a página publica apenas o total e a quantidade.

---

## 14. Busca nas fotos e moderação automática (v3.7)

Código em `src/busca.js` e `scripts/rosto-indexa.mjs`; guia em [`docs/ROSTO.md`](../ROSTO.md), "Busca nas fotos"; riscos no RIPD, **R10**.

| Campo | Conteúdo |
| --- | --- |
| **Dados** | Por foto pública do álbum, conforme as leituras ligadas no projeto: as **palavras** que aparecem nela (número de camisa, faixa, crachá, placa), as **"coisas" e cenas** reconhecidas (palco, bolo, bola) e os **rótulos de moderação** (por exemplo, gesto obsceno), mais o capítulo e o nome do autor da foto, como nos créditos. Nenhum rosto, nenhuma imagem guardada. A busca do visitante (as palavras digitadas) não é guardada. |
| **Titulares** | Pessoas retratadas nas fotos do álbum, inclusive menores (um nome num crachá pode aparecer no texto lido). |
| **Situação** | Com a busca nas fotos desligada no projeto, ele não é lido para texto e coisas. A **moderação está desligada em produção desde 18/11/2026** (`ROSTO_LEITURAS`, ver `docs/ROSTO.md`): o que se descreve dela vale quando religada. |
| **Finalidade** | Achar fotos no álbum pelo que aparece nelas; avisar o controlador, por e-mail, de foto que pareça imprópria, para ele decidir se oculta (desde a v3.8.12 o site não esconde nada sozinho; antes escondia até a decisão). |
| **Base legal** | Legítimo interesse (art. 7º, IX), o mesmo da publicação do álbum ([`LIA.md`](./LIA.md)): o texto lido é o que qualquer pessoa já vê na foto pública. A moderação, quando ligada, é medida de proteção dos retratados, especialmente de menores (art. 14). **Pendente de avaliação jurídica:** a [`LIA.md`](./LIA.md) diz que o legítimo interesse não vale para menor, e há menores nas fotos lidas. |
| **Retenção** | Enquanto a foto estiver no álbum. Foto oculta ou removida sai da busca na execução seguinte do indexador (a linha da oculta é apagada então; a da removida da pasta, depois de 30 dias fora); apagar o projeto apaga a busca dele (tabela `busca_foto`, D1). |
| **Compartilhamento** | **Amazon Web Services (Amazon Rekognition)**, região sa-east-1 (São Paulo), como operadora, com o opt-out de treino de IA ativado: DetectText, DetectLabels e DetectModerationLabels, uma vez por foto, a partir de uma cópia reduzida baixada pelo indexador no GitHub Actions. O resultado fica no D1 da Cloudflare. |

## 15. Prévia do álbum com senha (v3.7)

Antes do lançamento, o controlador pode cadastrar uma senha de prévia. Quem a digita na página "em breve" (o "easter egg") recebe um cookie **essencial** de 30 dias (`previa_<slug>`, HttpOnly, assinado) que abre o álbum só para ver. **Não há cadastro nem dado pessoal**: o cookie não identifica a pessoa, e a senha fica guardada só como resumo (hash com sal). As tentativas são limitadas por IP (contador sem IP em claro, como os demais limites do site).

## 16. Aviso de fotos novas no celular (v3.8.4)

Código em `src/aviso.js`. Só para quem toca em "Avisar quando chegar foto nova" e aceita o pedido de permissão do navegador.

| Campo | Conteúdo |
| --- | --- |
| **Dados** | O endereço de entrega que o navegador cria para o aviso (um link do serviço de notificação) e as duas chaves públicas do navegador que cifram o texto. Sem nome, e-mail ou telefone. Fica no KV da Cloudflare (`aviso:sub:<slug>:<hash>`). |
| **Titulares** | Quem liga o aviso no álbum. |
| **Finalidade** | Avisar que chegaram fotos novas no álbum (no máximo um aviso a cada 3 h por álbum). |
| **Base legal** | Consentimento (art. 7º, I): o aviso só existe depois do toque no botão e da permissão do navegador. |
| **Retenção** | Até a pessoa desligar (botão ou configuração do navegador), até o serviço de notificação recusar o endereço (apagado no envio seguinte) apagado junto com o projeto (`apagaInscricoes`) e, em qualquer caso, vencido sozinho depois de 400 dias sem aviso entregue (`AVISO_INSCRICAO_TTL_S`; cada aviso entregue renova, no máximo uma vez a cada 30 dias). Três avisos seguidos recusados pelo serviço (403) também apagam a inscrição. |
| **Compartilhamento** | O serviço de notificação do navegador da pessoa (Google, Apple, Mozilla ou Microsoft) recebe o aviso **cifrado** (RFC 8291) e o entrega; não lê o texto. |

---

## 17. Envio de fotos pelo site (v4.0.0)

Código em `src/envio.js` (o caminho até o Drive) e `src/ui/enviar.js` (a página); guia em `docs/ENVIO.md`. Só nos álbuns públicos por capítulos com pasta de envio, e só com a credencial OAuth do Google configurada no Worker.

| Campo | Conteúdo |
| --- | --- |
| **Dados** | Os **arquivos** escolhidos (foto ou vídeo), **sem alteração**: com os metadados que o aparelho gravou (data, câmera e, se registrada, **localização**). Nome do arquivo, tamanho, data do arquivo no aparelho e uma impressão digital do conteúdo (`appProperties.fp`, para não duplicar). O nome indicado para o crédito (opcional), na descrição do arquivo no Drive. O aceite da declaração de envio vai para a tabela `image_use_consent` (seção 2) com `drive_target = 'envio'`, `declaration_text` = `ENVIO_DECLARACAO` e `consenter_name` = o nome indicado. |
| **Titulares** | Quem envia; e quem aparece nas fotos e nos vídeos enviados (inclusive menores). |
| **Origem** | O aparelho de quem envia. |
| **Finalidade** | Receber no álbum as fotos e os vídeos da turma, na pasta do evento, sem que a pessoa precise abrir o Google Drive. |
| **Base legal** | Os arquivos: o mesmo das fotos do álbum (seção 1), com a declaração de quem envia de que pode publicá-los. O aceite: o da seção 2. |
| **Retenção** | Os arquivos ficam no Drive como as demais fotos do álbum, até a remoção (pedido do titular, seção 3, ou decisão do controlador). O aceite segue a seção 2 (1825 dias). O servidor não guarda o arquivo nem a sessão de envio: o endereço da sessão do Google vai cifrado (AES-GCM) ao aparelho e vence em 6 dias. No aparelho, a página guarda no IndexedDB a lista dos envios em andamento (até 6 dias) e dos já enviados (até 30 dias), sem conteúdo. |
| **Compartilhamento** | Google (Drive), na conta do controlador, como operador de armazenamento. Os arquivos passam pelo Worker da Cloudflare sem ser guardados. |
| **Transferência internacional** | Sim — Google e Cloudflare (ver o resumo abaixo). |
| **Observação** | O arquivo sobe byte a byte, em partes, com os metadados de localização que tiver, e fica assim na pasta do Drive. A galeria não a lê, e a foto **baixada pelo site sai sem ela** (`src/sem-posicao.js`, 6.35.0). A Política de Privacidade diz isso a quem envia. |

## 18. Evento só para a turma: pedido de acesso com a confirmação do rosto (v6.3.0)

Código em `src/acesso.js` (D1, R2, cookies) e `src/ui/acesso.js` (a tela do pedido e a página de quem aprova); tabelas em `migrations/0007_acesso.sql`; guia em `docs/ALBUM.md`, "Evento só para a turma". Só nos projetos com acesso **"Só aprovados"**, presos a um álbum com domínio próprio.

| Campo | Conteúdo |
| --- | --- |
| **Dados** | **Do pedido** (D1 `acesso_pedido`): o nome digitado, o recado opcional ("quem é você"), uma descrição curta do aparelho tirada do *user agent* ("iPhone · Safari"), o status, as datas, os dois desafios na ordem sorteada ("sorrir-virar") e, se houve a comparação (ao enviar ou a pedido de quem aprova), o resultado (em quantas fotos do evento o rosto aparece, ou "saiu da busca"). **As três fotos da confirmação do rosto** (R2 `acesso/<slug>/<id>.jpg`, `<id>-2.jpg`, `<id>-3.jpg`, privadas): tiradas pela câmera na própria página, JPEG reduzido no aparelho a até 480 × 640 px. **De quem foi aprovado** (D1 `acesso_pessoa`, `acesso_aparelho`): o nome (o da lista, quando casa), se está na lista, o recado, a descrição de cada aparelho aprovado e as datas. **A lista da turma** (D1 `acesso_lista`): os nomes colados pelo controlador ou pela editora. **Cancelamentos**: a data de cancelamento nas próprias linhas de `acesso_pessoa` e `acesso_aparelho` (D1), sem cópia em outro lugar. **A prova do aceite** (D1 `image_use_consent`, `drive_target = 'acesso'`): o texto da caixa, a data, a versão dos Termos e o nome digitado, **sem** IP, localização, User-Agent nem origem. **Cookies** `pedido_<slug>` e `acesso_<slug>`: identificadores aleatórios assinados. **Não guarda** o endereço IP com o pedido. |
| **Titulares** | Quem pede acesso (formandos, muitos menores de idade, e convidados); os formandos da lista, mesmo os que não pedem. |
| **Origem** | O aparelho de quem pede; a lista, do controlador (a partir da lista da escola). |
| **Finalidade** | Restringir o evento a quem ele se destina: com a busca pelo rosto ligada, quem aparece nas fotos do evento entra na hora (decisão automática, abaixo); nos demais casos quem aprova confere as fotos e decide. A lista só marca "na lista" / "fora da lista" como dica; não aprova ninguém. |
| **Base legal** | Consentimento de quem pede (art. 7º, I), dado na caixa do pedido (o servidor recusa o pedido sem ela); legítimo interesse do controlador em restringir o evento (art. 7º, IX), para a lista. Menores: art. 14, melhor interesse, finalidade única e retenção mínima. A busca nas fotos do evento é tratamento biométrico (art. 5º, II): consentimento específico e destacado (art. 11, I), na mesma caixa, que diz isso com todas as letras. **Pendente de avaliação jurídica:** menores marcam a caixa eles mesmos; o pedido não tem passo do responsável. |
| **Retenção** | As três fotos: apagadas quando quem aprova decide (aprovar ou recusar), na hora quando quem pediu cancela o pedido na página (que sai junto, 6.31.0), ou em **no máximo 7 dias** sem decisão (o cron diário recusa o pedido passados 6 dias, `ACESSO_CORTE_DIAS`, e apaga). Na liberação automática, ficam até quem aprova tocar em "Está certo", no máximo **7 dias**. Uma varredura diária apaga o que passar do prazo, e apagar o projeto apaga todas. Na Amazon, nada: ela compara e não guarda (nunca `IndexFaces`). O pedido decidido, sem foto nenhuma: **30 dias** depois da decisão. Pessoas, aparelhos, lista e cancelamentos: enquanto o projeto existir; **apagados junto com o projeto** (`apagaAcessoDoProjeto`). Cookies: `pedido_` até 30 dias, `acesso_` até 1 ano (e deixam de valer na hora com "Fechar todos" ou o cancelamento). |
| **Compartilhamento** | Cloudflare (D1, R2, KV, Turnstile), como operador. Amazon Web Services (Rekognition, região de São Paulo), como operador, só a foto de frente: ao enviar o pedido, quando o projeto tem a busca pelo rosto (desde 13/12/2026, 6.6.0), ou quando quem aprova pede. Quem vê as fotos e os nomes: o controlador e a editora do álbum (cookie de editora), em `entrenos2026.com/acesso`. Resend recebe só um resumo diário ao controlador, **sem nomes** (quantos pedidos esperam) e o aviso de pedido esperando (no máximo um a cada 15 min por evento). |
| **Transferência internacional** | Sim — Cloudflare (ver o resumo abaixo). A Amazon Rekognition roda em São Paulo (sa-east-1). |
| **Observação** | Ver "Decisões automatizadas". A comparação por máquina roda ao enviar (ou a pedido de quem aprova), com teto de 1000 conferências por dia no site; quem não é reconhecido é visto por uma pessoa. As fotos são tratadas como dado sensível: privadas e sem cache. O que a aprovação protege e o que não protege está escrito no painel, nos Termos (seção 3) e na Privacidade (seção 3.4). |

---

## 19. Controle de acesso por projeto: senha, código por e-mail e pedido de acesso (#136)

Código em `src/controle.js` (a lista, o cookie, a validade) e `src/rota-entrada.js` (`handleEntradaSenha`, `handleEntradaCodigo`, `handleEntradaConfirmar`, `portaoDoProjeto`); tela em `src/ui/entrada.js`; tabela em `migrations/0009_controle_email.sql`. O pedido com aprovação é o da seção 18, num projeto comum. Só nos projetos em que o dono liga um ou mais métodos; sem nenhum ligado, nada disto roda.

| Campo | Conteúdo |
| --- | --- |
| **Dados** | **Senha:** a que o dono define, guardada só como hash PBKDF2 no registro do projeto (KV); a que o visitante digita não é gravada. **Lista de e-mails e domínios** que o dono cadastra (D1 `controle_email`, uma linha por projeto). **E-mail digitado** pelo visitante para pedir o código: não é gravado; só o hash SHA-256 dele dá nome ao objeto do limite por endereço. **Cookie** `ctrl_<projeto>` (HMAC, sem nome, e-mail nem IP). **Cookie** `entrada_ap` (1 h, um número sorteado e assinado), só para quem errou a senha: conta as tentativas daquele aparelho. |
| **Titulares** | Quem tenta entrar num projeto controlado; as pessoas cujos e-mails o dono cadastrou na lista (convidados dele). |
| **Origem** | O visitante (senha, e-mail digitado); o dono, para a lista e a senha. |
| **Finalidade** | Restringir um projeto a quem o dono quis: conferir a senha; conferir se o e-mail digitado está na lista e, estando, enviar um código de 6 dígitos; manter a entrada no aparelho. |
| **Base legal** | **Art. 7º, IX** (legítimo interesse do dono em restringir o projeto) para a senha e a lista; **art. 7º, V** (a pessoa pede o código) para o envio. O pedido de acesso tem a base da seção 18 (consentimento). |
| **Armazenamento** | O código não é guardado: o servidor devolve um token HMAC sobre (projeto, hash do e-mail, código, prazo de **10 min**) que não contém o código. O servidor responde igual com o e-mail na lista ou fora dela; o envio acontece depois da resposta. Tentativas: 5 por código e 15 por endereço em 1 h (hash); senha errada: 10 por aparelho e 60 por IP em 1 h, e 200 por projeto em 24 h. |
| **Retenção** | E-mail digitado: **não guardado** (hash: até 2 h, como na seção 9). Lista: enquanto o dono a mantiver; **apagada junto com o projeto** (`apagaAcessoDoProjeto`) e substituída a cada edição; não entra no backup do painel. Cookie: **30 dias** por padrão (1 a 365, o dono escolhe); trocar a senha, tirar alguém da lista ou "Encerrar as entradas" o derrubam na hora. Cópia do e-mail enviado: retenção de logs do Resend. |
| **Compartilhamento** | Resend (entrega do código), Cloudflare (KV, D1, Turnstile), como operadores. |
| **Limites** | Por IP (balde), por endereço (3/h) e o mesmo teto diário da conta de códigos (40) da seção 9, que protege a franquia de e-mail. Senha errada: só a errada gasta o limite. |
| **Validade da galeria (#441)** | O dono marca uma data (`disponivelAte`). Passada, o público deixa de abrir a página, a galeria, as fotos, os downloads e as buscas; **nada é apagado**, o dono vê tudo, e mudar a data reabre. Não envolve dado pessoal. |

---

## Resumo das transferências internacionais

| Operador | O que recebe | Onde | Detalhe |
| --- | --- | --- | --- |
| Google (Drive; conta pessoal) | As fotografias | EUA / global | [`transferencia-internacional.md`](./transferencia-internacional.md) |
| Cloudflare | Todo o tráfego, KV, D1, Turnstile, Analytics; cópias das fotos no R2; as fotos do rosto dos pedidos de acesso (até a decisão ou a conferência, no máximo 7 dias) | EUA / global (edge); R2 no leste da América do Norte (ENAM) | idem; seção 18 |
| Resend | E-mails transacionais (e-mail, telefone, mensagem, foto anexa; e-mail do código de acesso) | EUA | idem |
| Google (YouTube) | IP/navegador ao carregar a miniatura de um projeto com vídeo; o player só depois do play | EUA / global | idem |
| Google (player do Drive) | IP/navegador e dados de reprodução, **só se a reprodução pelo site falhar** e depois do toque num vídeo da galeria (desde a v4.4.0 o vídeo toca pelo próprio site, a partir da cópia no R2) | EUA / global | idem |
| Serviço de notificação do navegador (Google, Apple, Mozilla, Microsoft) | O aviso de fotos novas, cifrado, para quem ligou | EUA / global | seção 16 |
| Amazon Web Services (Rekognition) | A selfie da busca e a foto de frente do pedido de acesso (sem guardar), os vetores de rosto dos álbuns e eventos e as fotos reduzidas para ler texto, "coisas" e moderação | **Brasil (sa-east-1)** — empresa dos EUA | seções 12, 14 e 18; RIPD R9, R10 e R13 |
| GitHub (Actions) | Fotos reduzidas e vídeos originais, durante a execução das rotinas | EUA | seções 1, 12 e 14 |

---

## Decisões automatizadas

**Há uma: a entrada pela confirmação do rosto** (seção 18, desde 13/12/2026).
Critério: a foto de frente é reconhecida em ao menos uma foto do evento (limiar
`ROSTO_LIMIAR`). Efeito: o acesso é liberado na hora, sem decisão prévia de uma
pessoa. Revisão humana: quem aprova vê os "liberados sozinhos", confere as três
fotos (até 7 dias) e pode cancelar o acesso; o titular pode pedir revisão por
e-mail. A comparação não recusa: quem não é reconhecido espera uma pessoa. Se a
decisão cai no art. 20 é **pendente de avaliação jurídica**.

No resto não há. O Turnstile classifica requisições
como humano/robô, mas o efeito é operacional (liberar um formulário) e há
caminho alternativo em todos os casos — código de acesso por e-mail (seção 9) e
o caminho humano, WhatsApp e e-mail, divulgados na própria tela de erro.

A busca pelo rosto (seção 12) só **sugere** fotos para a própria pessoa conferir: não identifica ninguém por nome e não toma decisão sobre ninguém.

A moderação automática (seção 14) **só marca** uma foto que a Amazon aponte como imprópria e avisa o controlador por e-mail, que decide se a oculta. Nada é escondido sem revisão humana (desde a v3.8.12), e não há decisão sobre o titular.
