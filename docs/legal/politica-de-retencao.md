# Política de retenção e eliminação

**Art. 15, 16 e 6º, III (necessidade) da LGPD.**

## Princípio

Dado pessoal é guardado **enquanto e somente enquanto** for necessário à
finalidade que justificou a coleta. Terminada a finalidade, a eliminação é
obrigatória (art. 15), salvo hipótese do art. 16 — e cada exceção invocada aqui
está nomeada.

Prazo que depende de alguém lembrar de apagar **não é política, é intenção**.
Os prazos abaixo são executados por código, sem intervenção humana — salvo as
exceções nomeadas na própria tabela (cópias de backup, prévia, fotografias).

---

## Tabela de retenção

| Categoria | Prazo | Contado a partir de | Mecanismo | Fundamento |
| --- | --- | --- | --- | --- |
| **Log de consentimento** (D1; inclui o aceite do pedido de acesso a um evento só para a turma, `drive_target = 'acesso'`, gravado sem IP nem dado da conexão; e o de cada busca ou saída da busca pelo rosto, `rosto`/`rostosair`, **com** IP e os demais dados técnicos) | **1825 dias (~5 anos)** | `created_at` | `pruneOldConsent()`, cron diário 03:00 UTC | Art. 16, I — exercício regular de direito. Prazo alinhado à prescrição da reparação civil (CC art. 206, §3º, V) |
| **Arquivo de backup do painel** (`fotos-backup-*.json`, v3) e **export do D1** (`wrangler d1 export`) — contêm o log de consentimento com IP, o resto da linha de cada aceite e os pedidos de remoção | **O mesmo do registro: 1825 dias** para cada aceite dentro dele | `created_at` do aceite mais antigo da cópia | **Manual** (exceção abaixo): o controlador guarda as cópias só no próprio computador, protegidas (disco ou arquivo criptografado), e apaga a que tiver aceite vencido — na prática, guardar só as mais recentes. O restore recusa aceites vencidos, então uma cópia velha não ressuscita o que a poda apagou | Os mesmos do log de consentimento e dos pedidos de remoção |
| **Cópia automática do dia** (KV `copia:<dia>`): projetos, categorias e prestação de contas. Pode trazer o nome e o e-mail de quem assina as fotos de um projeto (`galeriaCreditos`); das doações, só data e valor. **Sem** pedidos de remoção e **sem** aceites | **30 dias** | o dia da cópia | validade do próprio KV (`expirationTtl`), sem depender do cron | Art. 46 — segurança do dado; prazo curto pela necessidade |
| **Pedidos de remoção resolvidos** (KV, um registro por pedido) | **180 dias** | `resolvedAt` | `pruneResolvedRemovalRequests()` → `podaResolvidos()` (`src/pedidos.js`), cron diário; parada do cron é acusada pelo `/api/healthz` em até 26 h | Art. 16, I — comprovar o atendimento ao direito exercido |
| **Foto removida a pedido, passado esse prazo** (no mesmo registro) | Sem prazo | — | A mesma poda apaga tudo o que é de quem pediu (contato, motivo, mensagem) e guarda o código, o nome, a medida e o tamanho do arquivo, o projeto e as datas (`soAFoto()`, desde a 6.28.0) | Não é dado de quem pediu. É o que impede a foto de voltar ao ar: pelo painel, por um backup antigo ou por um novo envio |
| **Pedidos de remoção não resolvidos** | Indefinido | — | Nenhum. **Nunca apagados automaticamente** | A finalidade não terminou: o pedido está pendente |
| **Mensagens de suporte** | **Não armazenadas** | — | Nunca gravadas em KV nem D1 | Minimização (art. 6º, III) |
| **Hash de deduplicação de suporte** | 1 hora | Envio | TTL do KV | Não é dado pessoal (hash truncado irreversível) |
| **Sessão administrativa** | **24 h absolutas / 2 h de inatividade** | Login / último uso | TTL do KV + verificação em `verifySession()` | Segurança |
| **Contadores de rate limit** (janela fixa) | Duas janelas: 20 min a 48 h (janelas de 10 min a 24 h) | Início da janela | Alarme do Durable Object `RateLimiter`, que apaga o registro | Segurança |
| **Baldes de fichas** (portão do Drive, código por e-mail) | Até o balde encher de novo — minutos a poucas horas | Último uso | Alarme do `RateLimiter`, que se reagenda até o balde encher e então apaga | Segurança |
| **E-mail do código de acesso** | **Não armazenado** — só o hash SHA-256, até 2 h, como nome do objeto de limite por endereço | Pedido do código | Alarme do `RateLimiter` | Minimização (art. 6º, III) |
| **Lista de e-mails e domínios de um projeto com acesso controlado** (D1 `controle_email`) | Enquanto o dono a mantiver | Cadastro pelo dono | Substituída a cada edição; apagada junto com o projeto (`apagaAcessoDoProjeto`) | Finalidade em curso (restringir o projeto a quem o dono convidou) |
| **E-mail digitado para o código de entrada de um projeto** | **Não armazenado** — só o hash SHA-256, até 2 h, como nome do objeto de limite por endereço | Pedido do código | Alarme do `RateLimiter` | Minimização (art. 6º, III) |
| **Cookie de entrada de um projeto** (`ctrl_…`, `acesso_…`) | 30 dias por padrão (o dono escolhe de 1 a 365) | Entrada | Expira no aparelho; derrubado ao trocar a senha, tirar da lista ou "Encerrar as entradas" | Segurança; sem dado pessoal no cookie |
| **Contador de falhas de login** | 30 min (duas janelas de 15 min) | Início da janela | Alarme do Durable Object `RateLimiter`, que apaga o registro | Segurança |
| **Contadores de acesso** (`views`, `drive_clicks`) | Indefinido | — | Apagados junto com o projeto | Não é dado pessoal (agregado) |
| **Série por dia dos contadores** (`d:<dia>:…`, v2.0) — inclui a contagem por modo do portão (`gate:*`) | **400 dias** | O dia do balde | Poda no primeiro incremento de cada dia (`Counter`, `src/counters.js`); apagada também junto com o projeto | Não é dado pessoal (agregado por dia). O prazo existe para o armazenamento não crescer para sempre |
| **Cópia da lista de fotos de cada pasta** (D1 `galeria_snapshot`, v3.1) — id, nome, autor, captura; sem e-mail, GPS ou dado de visitante | Uma linha por pasta, **substituída** a cada mudança | Última leitura | Regravada pelo código; apagada com o projeto (`apagaSnapshotsDoProjeto`) | Minimização: só o que a galeria já mostra |
| **Fotos apagadas recentemente** (D1 `galeria_apagadas`, v3.1) — id, nome, autor, capítulo, seção, captura | **30 dias** (`SUMIRAM_RETENCAO_DIAS`) | `sumiu_em` | Poda a cada gravação e a cada consulta do painel; apagada com o projeto | Minimização: só o necessário para o aviso e a lista do painel |
| **Cópias das fotos no R2** (`w/<id>/<largura>`, `o/<id>`, v3.8.3) | A miniatura, **7 dias**; o original (`o/<id>`) e o vídeo, **30 dias** desde a gravação (sem renovar; desde a 6.8.0 só entram no primeiro download ou play), e sempre enquanto a foto estiver num álbum do site | — | Apagadas quando a foto é ocultada, removida a pedido ou apagada da pasta (`apagaCopiasDaFoto`), e de novo pela faxina diária (`faxinaDasOcultasNoR2`, 03:00 UTC). Projeto excluído: as cópias de foto (`w/`, `o/`) não são apagadas na hora, saem pela varredura diária quando vencem (7 e 30 dias) | As mesmas fotografias do Drive; ver "As fotografias" abaixo |
| **Mosaico da turma** (R2 `mosaico/<slug>/…`, 6.37.0) — uma imagem feita com miniaturas das fotos do álbum, a lista de quais são e a foto da turma que o dono escolheu | Enquanto estiver publicado | — | Apagado ao tirar do ar, ao publicar outro e com o projeto (`apagaMosaico`). Foto ocultada ou removida a pedido: o pedaço do mosaico em que ela aparece deixa de ser mostrado junto com ela, e é apagado na faxina diária (`limpaMosaicos`, 03:00 UTC) | As mesmas fotografias do álbum |
| **Versões leves e capas de vídeo** (R2 `v/<id>/…`) | Sem prazo | — | Apagadas quando o vídeo é ocultado, removido a pedido ou apagado do Drive. Vídeo que só muda de pasta, ou de projeto excluído: deixa de aparecer no site, mas a versão leve fica guardada até ser apagada a pedido ou à mão | As mesmas imagens do álbum |
| **Fila de fotos sumidas** (D1 `galeria_sumidas_pendentes`) — id, nome do arquivo, autor, captura | Até a conferência de cada uma | Sumiço | Esvaziada pelo cron; apagada com o projeto | Minimização |
| **Índice de rostos** (Rekognition, coleção `fotos-<slug>`; v3.2) e **quem saiu da busca** (marca no mesmo índice; coleção `fotos-<slug>-sair` até a 3.8.8) | **Sem prazo** (v4.9.2: o site não apaga; `ROSTO_APAGA_INDICE = false`) | — | Manual, pelo controlador, no console da AWS. Projeto excluído ou busca desligada só param o indexador e a busca | Decisão do controlador (29/11/2026); dado sensível (biométrico). Quem sai da busca tem os rostos apagados na hora. Foto oculta: rostos apagados na execução seguinte do indexador, mesmo com a busca desligada. Foto removida do álbum: sai da busca na execução seguinte, rostos apagados depois de 30 dias fora (v6.0.0) |
| **Anotação de cada saída da busca** (KV `rosto-saiu:<slug>:<marca>`, v3.8.9) — data e número de rostos apagados; sem foto, sem nome | Com o índice | — | Apagada com o índice, ou quando o controlador desfaz a saída | Controle de abuso da saída |
| **Estado do indexador** (KV `rosto-estado:<slug>`, v3.8.8) — identificadores das fotos já processadas | Com o projeto | — | Apagado com o projeto | Não identifica pessoa |
| **Resultado da busca pelo rosto** ("minhas fotos", `localStorage` do visitante) | 30 dias | Última busca | Só no aparelho | Não é guardado pelo site |
| **As três fotos do rosto do pedido de acesso** (R2 `acesso/<slug>/<id>.jpg`, `<id>-2.jpg`, `<id>-3.jpg`, v6.3.0) | **Até a decisão; na liberação automática, até a conferência; no máximo 7 dias** (`ACESSO_PEDIDO_VALIDADE_DIAS`) | Pedido | Apagadas quando quem aprova aprova ou recusa, ou na hora se quem pediu cancela na própria página (`desiste`, 6.31.0); as de quem entrou sozinho (6.6.0), no "Está certo" (`confereLiberado`). O cron diário (`podaPedidos`) recusa o pedido parado há 6 dias (`ACESSO_CORTE_DIAS`), e uma varredura diária apaga o que passar do prazo; apagadas com o projeto (`apagaAcessoDoProjeto`). Na Amazon, nada fica: a comparação (ao enviar ou a pedido de quem aprova) nunca usa `IndexFaces` | Minimização (art. 6º, III); menores (art. 14) |
| **Pedido de acesso decidido** (D1 `acesso_pedido`) — nome digitado, recado, aparelho, datas, o desafio sorteado e, se houve a comparação do rosto, em quantas fotos da festa o rosto aparece; sem foto nenhuma | **30 dias** depois da decisão | `decidido_em` | `podaPedidos`, cron diário | Comprovar a decisão por um tempo curto |
| **Quem foi aprovado, aparelhos, lista da turma, cancelamentos** (D1 `acesso_pessoa`, `acesso_aparelho`, `acesso_lista`; o cancelamento é a data na própria linha) | Enquanto o projeto existir, **sem prazo fixo** (decisão do controlador, 12/12/2026) | — | Apagados com o projeto (`apagaAcessoDoProjeto`) | A finalidade (o acesso ao evento) dura o que dura o evento: enquanto as fotos estiverem no ar, quem foi aprovado continua entrando. O controlador apaga o projeto quando o evento não precisar mais ficar no ar, e tudo sai junto. Quem quiser sair antes pede ao controlador: "Cancelar acesso" tira o acesso na hora, e o registro fica marcado como cancelado até o projeto ser apagado |
| **Passe da galeria de família ou privada** (cookie `galeria`) | 12 horas | Aceite dos Termos e da declaração, no portão | `Max-Age` no navegador, e o prazo conferido pelo servidor | Assinado; não identifica |
| **Cookies de prévia e de edição do álbum** (`previa_<slug>`, `editora_<slug>`) | até 30 dias | Entrada com a senha | `Max-Age` no navegador | Assinados; não identificam |
| **Cookie de quem errou a senha de um projeto** (`entrada_ap`) | 1 hora | Senha errada | `Max-Age` no navegador | Número sorteado; separa quem erra de quem está na mesma rede |
| **Cookies do evento só para a turma** (`pedido_<slug>`, `acesso_<slug>`) | 30 dias / 1 ano | Emissão | `Max-Age` no navegador; deixam de valer na hora com "Fechar todos" | Identificadores aleatórios, assinados |
| **Inscrição no aviso de fotos novas** (KV `aviso:sub:<slug>:<hash>`, v3.8.4) — endereço de entrega e chaves do navegador | **400 dias sem aviso entregue**; cada aviso entregue renova | Última renovação | `expirationTtl` do KV (`AVISO_INSCRICAO_TTL_S`); apagada ao desligar, quando o serviço recusa (404/410, ou 403 três vezes seguidas) e com o projeto (`apagaInscricoes`) | Consentimento (art. 7º, I); finalidade encerrada |
| **Última visita à galeria** (`localStorage` do visitante, v3.1) | Até o visitante limpar os dados do site | Visita | Só no aparelho; não vai ao servidor | Não é tratado pelo site |
| **Ambiente de prévia** (KV e D1 de teste, v2.0) | **Sem prazo automático** — limpeza manual | — | `npx wrangler preview delete` (a prévia); KV e D1 de prévia pelo painel da Cloudflare | Dados de teste do próprio controlador; pedidos de remoção nunca entram (ROPA §10). Exceção registrada: o cron não alcança prévias |
| **Cookies de contagem de visualização** (`fv_*`, e `gv_*` na galeria) | 1 hora | Visita | `Max-Age` no browser | Não identifica |
| **Telemetria de desempenho** | Log: retenção do Cloudflare Logs. Analytics Engine: três meses. Contagem por dia: 90 dias | Envio | A Cloudflare apaga sozinha; a contagem é podada na primeira amostra de cada dia | Não é dado pessoal |
| **Fotografias dos eventos** (Drive) | **Sem prazo automático** | — | Remoção do site, a pedido ou por decisão do controlador; o arquivo original continua no Drive | Ver observação abaixo |

---

## As cópias de backup — a outra exceção

Desde o backup v3, o arquivo baixado no painel traz o log de consentimento com
o IP de cada aceite. Ele sai do alcance do cron: fica no computador do
controlador, e só ele pode apagar. Por isso a regra é escrita aqui, e não só
no código:

- **Onde:** só no computador do controlador (e num disco de cópia dele), nunca
  em e-mail, chat ou pasta compartilhada. Arquivo ou disco **criptografado**.
- **Quanto tempo:** cada aceite dentro da cópia vence no mesmo dia em que
  venceria no D1 (1825 dias). Guardar só as cópias recentes resolve: uma cópia
  nova substitui a velha, e a velha é apagada.
- **Restaurar não desfaz a poda:** o restore recusa aceite mais velho que o
  prazo (`consentExpired` na resposta) e nunca altera um aceite que já existe.
- **Eliminação a pedido** de um aceite (tabela abaixo) vale também para as
  cópias: apagar a linha no D1 e não restaurar cópias antigas que a contenham
  — ou apagá-las.

---

## As fotografias — a exceção honesta

As fotos **não têm prazo automático de eliminação**, e isso é uma decisão, não
um esquecimento.

- A finalidade (entrega, portfólio) é **continuada**, não pontual: um portfólio
  existe justamente para permanecer disponível.
- Elas são o produto do trabalho contratado, e o contratante espera acesso
  duradouro.
- Um prazo automático apagaria o acervo de um cliente sem que ele pedisse.

**Em contrapartida**, a remoção individual é imediata, gratuita e sem burocracia:
botão no rodapé de cada evento, sem cadastro e sem login.

A retenção por finalidade continuada, somada ao direito de oposição
facilitado, é o modelo adotado — em vez de um prazo máximo fixo, que apagaria
o acervo de um cliente sem que ele pedisse.

---

## Como verificar que a eliminação realmente acontece

O modo de falha de um cron é o pior possível: ele para de rodar e **não emite
erro nenhum**. Sem batimento, a descoberta viria meses depois, quando alguém
notasse que nada mais está sendo apagado. Por isso:

1. **Batimento cardíaco.** Cada execução grava `cron:last` em KV.
2. **Detecção de morte silenciosa.** `/api/healthz` expõe `cron.stale`, que fica
   `true` se o último batimento passou de 26 h (uma execução diária + 2 h de
   folga de propagação).
3. **Alerta ativo.** Se qualquer uma das duas rotinas de poda lançar exceção, o
   controlador recebe e-mail (`sendErrorAlert`) — antes, a falha só existia nos
   logs do Cloudflare.

### Verificação manual

```bash
# O cron rodou nas últimas 24 h?
curl -s https://fotos.lucafchala.com/api/healthz | grep -o '"cron":{[^}]*}'

# Ainda há registro de consentimento fora do prazo?
npx wrangler d1 execute fotos-consent --remote --command \
  "SELECT COUNT(*) AS fora_do_prazo FROM image_use_consent
   WHERE created_at < datetime('now', '-1825 days');"
# Esperado: 0
```

Vale rodar essa verificação junto com a revisão anual deste documento.

---

## Eliminação a pedido do titular

Independe dos prazos acima. Procedimento em
[`direitos-do-titular.md`](./direitos-do-titular.md).

| Pedido | O que é apagado |
| --- | --- |
| Remoção de foto | A foto sai do site, e o arquivo original continua no Drive. O pedido em si é mantido 180 dias após a resolução, como prova do atendimento (art. 16, I); depois fica só a identificação do arquivo, para a foto não voltar ao ar |
| Eliminação do registro de consentimento | ⚠️ Avaliar caso a caso: é a prova de que a autorização foi dada. Art. 16, I permite a guarda. Se a foto for removida, o registro perde a utilidade e pode ser apagado — no D1 **e nas cópias de backup** (seção acima) |
| Eliminação de dados de contato | Apagados do pedido de remoção após a resolução, no prazo normal |

---

## Onde mexer no código

| Prazo | Constante | Arquivo |
| --- | --- | --- |
| Log de consentimento | `CONSENT_RETENTION_DAYS` | `src/consentimento.js` |
| Pedidos de remoção | `REMOVAL_RETENTION_DAYS` | `src/rota-pedidos.js` |
| Sessão (absoluta) | `SESSION_TTL_SECS` | `src/sessao.js` |
| Sessão (inatividade) | `SESSION_IDLE_SECS` | `src/sessao.js` |
| Nonce de página do Drive | `DRIVE_NONCE_TTL_SECS` | `src/config.js` |
| Token de formulário | `FORM_TOKEN_TTL_SECS` e, no pedido de acesso com câmera, `ACESSO_TOKEN_TTL_SECS` | `src/config.js` |
| Passe da galeria de família ou privada | `GALERIA_PASSE_SECS` | `src/galeria-acesso.js` |

Ao alterar qualquer um deles, **atualize a tabela acima e a política pública**
(`src/ui/privacy.js`, item 5). Um prazo publicado que não corresponde ao código
é uma declaração falsa ao titular — e é o tipo de divergência que passa
despercebida por anos.
