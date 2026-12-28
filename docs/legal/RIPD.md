# RIPD — Relatório de Impacto à Proteção de Dados Pessoais

**Art. 5º, XVII e art. 38 da LGPD.**

- **Controlador:** Luca Ferriani Chala
- **Sistema avaliado:** `fotos.lucafchala.com`
- **Data:** 2026-08-16 · **atualizado em 2026-11-06** (busca pelo rosto, risco R9) · **2026-11-14** (buscadores, IndexNow e treino de IA, risco R12) · **2026-12-12** (evento só para a turma: pedido de acesso com a confirmação do rosto pela câmera, risco R13) · **2026-12-23** (fatos conferidos no código: galeria pública, índice, moderação, entrada automática, fornecedores) · **2026-12-24** (remoção urgente no buscador, risco R12) · **2026-12-25** (remoção: cópias, arquivo no Drive, prazos e proteção contra a volta, riscos R2 e R3) · **2026-12-28** (o arquivo original da foto removida continua no Drive, risco R2)
- **Revisão:** anual, ou a cada mudança nas categorias de dados / operadores.

## Por que este relatório existe

A ANPD pode exigir um RIPD (art. 38), e a doutrina o recomenda quando o
tratamento envolve dados de crianças e adolescentes ou uso de imagem em escala.
**As duas condições ocorrem aqui**: os eventos são majoritariamente escolares e
de formatura, e a atividade-fim é publicar imagem de pessoa identificável.

Este relatório foi feito por iniciativa própria, antes de qualquer exigência.

---

## 1. Descrição do tratamento

Fotógrafo autônomo registra eventos (formaturas, eventos escolares, casamentos,
ensaios familiares) e entrega as fotos por link do Google Drive, publicado numa
galeria própria. O acesso ao link passa por um portão que exige aceite dos
Termos de Uso e, conforme a categoria do projeto, uma autodeclaração adicional.
Cada aceite é registrado com data, versão e hash do texto.

**Categorias de projeto** (`ACCESS_TYPES` em `src/utils.js`), que definem o rigor
do portão:

| Categoria | O que é | Exigência no portão |
| --- | --- | --- |
| `public` | Evento sem expectativa de privacidade | Aceite dos Termos |
| `private` | Evento fechado | Termos + reconhecimento de que o material é para uso pessoal, sem fim comercial |
| `family` | Ensaio familiar, uso doméstico | Termos + reconhecimento de que as imagens são de uso particular e doméstico |

A declaração registra o uso combinado; **não é barreira de acesso** — o link
do Drive, liberado, abre para quem o tiver (#146, modelo "consentimento, não
sigilo"). Sem a verificação de segurança (Turnstile bloqueado no navegador),
álbum restrito pede também o **nome**, para o registro não sair anônimo, e
cada IP abre no máximo 3 álbuns restritos distintos por dia por esse caminho.

## 2. Necessidade e proporcionalidade

| Pergunta | Resposta |
| --- | --- |
| A finalidade é legítima, específica e explícita? | Sim — entrega do trabalho contratado, divulgação do portfólio e publicação editorial. Declaradas em `/termos` e `/privacidade`. |
| Os dados são os mínimos necessários? | Sim, com uma ressalva examinada no risco **R3**. A fotografia é o produto — não há como minimizá-la sem destruir a finalidade. Os demais dados são justificados: e-mail/telefone para confirmar identidade em pedido de remoção; IP/UA para provar o consentimento. Suporte não é armazenado. Foto de remoção tem EXIF removido. O e-mail do código de acesso (último recurso do portão) não é armazenado — só o hash, por até 2 h, para limitar envios. |
| Há forma menos invasiva de atingir o mesmo fim? | Não para a entrega (a foto é o objeto). Para o portfólio, sim em parte — ver mitigação de **R2**. |
| Os titulares esperam este tratamento? | Sim para a entrega (contrataram ou participaram de evento fotografado, geralmente com aviso). **Parcialmente** para o portfólio e a publicação editorial — ver **R2** e **R4**. |

## 3. Riscos identificados

Escala: **Probabilidade** × **Impacto** (Baixo / Médio / Alto). Risco residual é
o que sobra **depois** das mitigações listadas.

---

### R1 — Redistribuição do link do Drive · Prob. **Alta** · Impacto **Médio**

Passado o portão, o link do Drive é uma URL comum. Quem o recebeu pode repassá-lo
a qualquer pessoa, e nada no site alcança isso.

**Mitigações**
- Portão server-side que falha fechado (`handleDriveLink`): o link **não está no
  HTML da página** — só sai numa resposta de API após Turnstile + consentimento.
- Nonce de página assinado (HMAC), amarrado ao slug e com validade de 2 h:
  impede varrer os projetos do site com um único token válido em mãos.
- Rate limit por IP em balde de fichas, com limite mais apertado no caminho
  sem JavaScript. Dimensionado para caber o público de um evento atrás de um
  único IP (o Wi-Fi do local), sem afrouxar o Turnstile.
- Quem não passa pelo Turnstile pode receber um código por e-mail: o portão
  continua exigindo o aceite dos Termos, e o código vale só para aquele
  projeto, por 15 min.
- Cada liberação vira um registro auditável (quem, quando, de onde).

**Risco residual: MÉDIO.** Inerente ao modelo de entrega por Drive. Reduzi-lo de
verdade exigiria servir as fotos por rota própria com token por sessão — o que
esbarra na cota de requisições do Worker (ver TODO, item R2).
**Declarado abertamente** em `SECURITY.md` e no aviso permanente da página.

---

### R2 — Publicação de imagem sem consentimento individual · Prob. **Média** · Impacto **Alto**

A galeria é pública: desde 29/10/2026, nos álbuns públicos, ela **abre inteira,
sem portão nem aceite**, e pode ser indexada por buscadores e lida por IA (R12).
Quem aparece numa foto e nunca passou pelo portão não manifestou nada — a
publicação se apoia em legítimo interesse.

**Mitigações**
- LIA documentado ([`LIA.md`](./LIA.md)) com o teste em três etapas.
- Direito de oposição **facilitado ao extremo**: botão no rodapé de cada evento e
  em cada foto da galeria, sem cadastro, sem login, resposta prometida em 15 dias.
  O pedido parado gera lembrete por e-mail ao controlador.
- **A remoção vale em todo lugar** do site (6.20.0 a 6.36.2): a foto e as cópias do mesmo
  arquivo saem de todos os projetos de uma vez. O arquivo original continua guardado
  no Drive, e quem tem o link da pasta ainda pode vê-lo; o painel mostra ao controlador
  onde está cada um, inclusive na pasta do Instagram e na de vídeos, e acusa a foto que
  voltar a aparecer no site. A galeria recusa mostrar de novo uma foto que saiu a pedido. O mesmo arquivo enviado
  outra vez é recusado pelo site e, se vier pela pasta do Drive, ocultado na leitura
  seguinte, com aviso ao controlador.
- O portão cobre o link do Drive e as galerias de família e privado; **não** as dos álbuns públicos.
- Projetos `family` ficam sob art. 4º, I (uso doméstico) e não vão para portfólio.
- Projeto pode ser marcado como não listado (fora da galeria, do sitemap e
  agora também com `X-Robots-Tag: noindex`).

**Risco residual: MÉDIO** (avaliação feita quando o acervo ainda ficava atrás do
portão: **pendente de avaliação jurídica** com a galeria aberta).
Estruturalmente inerente à fotografia de evento. O
canal de remoção em um clique é tratado como a salvaguarda que sustenta a
publicação em legítimo interesse — ver o teste completo em
[`LIA.md`](./LIA.md).

---

### R3 — Imagem de crianças e adolescentes · Prob. **Alta** · Impacto **Alto**

Eventos escolares e formaturas envolvem menores. O art. 14 exige consentimento
**específico e destacado** de pelo menos um dos pais ou do responsável legal, e
o tratamento deve atender ao **melhor interesse** da criança.

**Mitigações no site**
- Os Termos declaram que o aceite, quando referente a menor, é dado pelo
  responsável legal.
- A política de privacidade tem seção própria sobre menores (item 8).
- Pedidos de remoção envolvendo menores têm **prioridade** declarada: os dois
  formulários perguntam se quem pede é responsável por um menor, e o prazo próprio é
  de 48 h, com lembrete ao controlador desde o dia seguinte.
- Nenhuma coleta de dado de menor pelo próprio site: o site não pede idade,
  cadastro, nem qualquer dado de criança.

**Consentimento parental**
O aceite marcado no site (gate de acesso ao Drive) é dado por quem acessa as
fotos — não necessariamente o responsável — e funciona como **complemento**:
prova de quando o acesso foi liberado e sob que texto exato. Ele **não
substitui** a autorização do responsável legal exigida pelo art. 14, cuja
formalização acontece fora do site, no momento da contratação/evento, via
instituição contratante ou diretamente, com o modelo em
[`termo-autorizacao-uso-imagem.md`](./termo-autorizacao-uso-imagem.md).

A busca pelo rosto (**R9**) soma um segundo ponto do mesmo tipo: o índice guarda o vetor do rosto de quem aparece nas fotos. Ela fica desligada até o controlador avisar a turma e os responsáveis, e qualquer pessoa sai dela na hora. O art.
14, §5º exige esforço razoável para verificar que o consentimento foi dado
pelo responsável — por isso a autorização assinada, e não apenas a caixa
marcada online, é o padrão adotado para imagem de menor.

**Risco residual: ALTO enquanto a autorização assinada não estiver
formalizada para o evento.** Até lá, imagem de menor identificável em
portfólio e publicação editorial é tratada com cautela redobrada — em
especial quando publicada por veículo de terceiro (ver **R4**).

---

### R4 — Publicação editorial em veículo de terceiro · Prob. **Média** · Impacto **Alto**

Os Termos (versão ≥ 2026-06-18) autorizam publicação editorial, jornalística,
cultural e educacional — inclusive em jornais estudantis, como o jornal do
colégio citado em `LEGAL.md`. Quando um terceiro publica, ele passa a ser
controlador daquele tratamento.

**Mitigações**
- O alcance editorial só vale para quem aceitou a versão dos Termos que já o
  previa. Cada registro fixa `terms_version` **e** `terms_hash`, então dá para
  responder com precisão "esta pessoa autorizou este uso?" — sem isso, a
  pergunta seria irrespondível.
- Fotos de quem não deu aceite, ou aceitou versão anterior, **não estão cobertas**.

**Risco residual: MÉDIO-ALTO quando houver menor na foto.** Nesse caso, o
aceite genérico dos Termos não é considerado suficiente: a publicação em
veículo de terceiro exige autorização **específica**, nomeando a publicação.

---

### R5 — Vazamento do painel administrativo · Prob. **Baixa** · Impacto **Alto**

O painel dá acesso ao log de consentimento (com IPs) e aos pedidos de remoção
(e-mail e telefone de titulares).

**Mitigações**
- PBKDF2-SHA256 100k iterações + comparação em tempo constante.
- Política de senha: mínimo de 12 caracteres, variedade de classes, rejeição de
  padrões previsíveis (era 6 caracteres antes desta revisão).
- Cookie `__Host-session`: nenhum outro host de `lucafchala.com` consegue
  plantar uma sessão.
- Sessão de 24 h absolutas com corte por 2 h de inatividade e vínculo ao cliente.
- Rate limit em duas camadas (10/10 min e 60/dia por IP) e **alerta por e-mail**
  a partir de 5 falhas.
- CSRF barrado no dispatcher, antes do roteamento, para todo método que escreve.
- Troca de senha revoga todas as outras sessões.
- Respostas de API com `no-store`; painel com `noindex` e `no-referrer`.
- `Clear-Site-Data` no logout.
- **Segundo fator:** o Cloudflare Access pede um código enviado ao e-mail do
  responsável antes de mostrar a tela de senha. O painel não abre pelo endereço
  `workers.dev` do site, que não passa por ele (`semSegundoFator()` em
  `src/rota-login.js`).

**Risco residual: BAIXO.**

---

### R6 — Vazamento por operador · Prob. **Baixa** · Impacto **Alto**

Google (a conta do Drive é pessoal), Cloudflare, Resend, Amazon Web Services ou GitHub sofrem incidente.

**Mitigações**
- São fornecedores de grande porte com programa de segurança público e
  certificações (ISO 27001, SOC 2).
- Minimização reduz a exposição: suporte não é armazenado; a foto de remoção não
  vai para banco; alertas de erro não carregam PII.
- Retenção curta limita a janela.
- Plano de resposta pronto: [`plano-resposta-incidentes.md`](./plano-resposta-incidentes.md).

**Risco residual: BAIXO-MÉDIO.** Não controlável pelo controlador; endereçado
por escolha de fornecedor e por minimização.

---

### R7 — XSS / injeção na galeria pública · Prob. **Baixa** · Impacto **Médio**

Todo o HTML é gerado por template string a partir de dados de KV. Um escape
esquecido vira execução de script no browser do visitante.

**Mitigações**
- Escape canônico de 5 caracteres, com gate de CI proibindo a variante fraca.
- URLs passam por allowlist de esquema (`safeUrl`) **no ponto de uso**, não só na
  gravação — cobre dados legados e restaurados de backup.
- CSP estrita aplicada (#126): nonce por requisição em todos os `<script>` e
  nenhum `'unsafe-inline'` em `script-src` — script sem nonce, handler inline e
  URL `javascript:` não executam. Violações vão para o coletor em
  `/api/csp-report`, e os roteiros de navegador reprovam com qualquer mensagem
  de CSP no console.
- `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, sem `unsafe-eval`.
- Backup restaurado é higienizado (era o único caminho que gravava dados sem
  passar pelo normalizador).
- CodeQL (`security-extended`) e invariantes de CI.

**Risco residual: BAIXO.** A condição que este documento previa para baixá-lo a
**MUITO BAIXO** — handlers inline fora e política estrita imposta — foi cumprida
(#126); a reclassificação fica para a próxima revisão do RIPD.

---

### R8 — Exposição de metadados EXIF · Prob. **Média** · Impacto **Médio** → resolvido

Foto enviada num pedido de remoção carrega EXIF: coordenadas de GPS, modelo e
número de série do aparelho, data e hora exatas. Ou seja, quem pede para *sumir*
de uma foto entregava de brinde onde ela foi tirada.

**Mitigação implementada:** `stripImageMetadata()` remove segmentos APP1–APP15 e
comentários (JPEG), chunks `eXIf`/`tEXt`/`iTXt`/`zTXt`/`tIME` (PNG), chunks
`EXIF`/`XMP ` (WebP) e as extensões de comentário/aplicação/texto (GIF)
**antes** de a foto virar anexo. No JPEG, o que vem depois do fim da imagem
(vídeo de Motion Photo, segunda imagem com EXIF próprio) também é cortado. Em HEIC e AVIF — o formato padrão do iPhone —
os bytes do EXIF e do XMP são **zerados no lugar**: o arquivo mantém o mesmo
tamanho, porque removê-los invalidaria os deslocamentos que apontam também para
a imagem, e no lugar do EXIF fica um bloco válido e vazio.

O portão é a própria capacidade de limpar: o que não sai comprovadamente limpo
não vira anexo, e o titular recebe orientação de como reenviar. O resultado da
tentativa fica registrado no pedido.

**Risco residual: BAIXO** (arquivo fora do padrão do contêiner é recusado, não
enviado).

---

### R9 — Busca pelo rosto (dado biométrico) · Prob. **Média** · Impacto **Alto**

**O tratamento.** A busca pelo rosto (v3.2, `src/rosto.js`, [`docs/ROSTO.md`](../ROSTO.md)) existe só nos álbuns públicos em que o controlador a liga. Ela envolve duas pessoas diferentes:

- **Quem busca** envia uma selfie. Ela vai à Amazon Rekognition (região de São Paulo) para a comparação e não é guardada nem pelo site nem pela Amazon.
- **Quem aparece nas fotos** tem o rosto transformado num vetor numérico, guardado na Amazon Rekognition sem prazo (ver abaixo). O vetor não traz nome; só liga um rosto a uma foto. O indexador indexa todo rosto das fotos do álbum, sem filtro por autorização, e roda no GitHub Actions, que baixa as fotos para mandá-las à Amazon.

Rosto é dado sensível (art. 5º, II, e art. 11), e o álbum tem menores (R3).

**Bases legais.**

- **Quem busca:** **consentimento específico e destacado** (art. 11, I): caixa de aceite a cada busca, com o texto do que acontece com a selfie.
- **O índice dos retratados:** este é o **ponto fraco**. Não há consentimento individual de cada pessoa que aparece nas fotos, e o art. 11 não tem legítimo interesse. A Privacidade e o [ROPA](./ROPA.md) apontam o termo de autorização de imagem como base; o site não confere termo por pessoa nem tem lista de quem não autorizou. **Pendente de avaliação jurídica.**

**Mitigações**

| Mitigação | Onde |
| --- | --- |
| Desligada por padrão; só o controlador liga, projeto a projeto | opção "Busca pelo rosto" |
| Ligar só depois de avisar a turma e os responsáveis, com o link de saída; quando possível, colher a concordância pela comissão ou pela escola | `docs/ROSTO.md`, "LGPD: o que fazer antes de ligar" |
| **Sair da busca**: o titular envia uma selfie e os rostos parecidos saem do índice na hora; as fotos que chegarem depois também não o mostram. O rosto de quem saiu fica guardado só para isso | `/api/rosto/sair` |
| A busca não identifica ninguém por nome e não decide nada; o texto diz "pode ser você" | página do álbum |
| Dados na região de **São Paulo**; opt-out de treino de IA da AWS ativado | `docs/ROSTO.md` |
| Foto oculta sai do índice na execução seguinte do indexador, mesmo com a busca desligada. Foto removida do álbum sai da busca na execução seguinte; os rostos dela saem do índice depois de 30 dias fora (v6.0.0) | `scripts/rosto-indexa.mjs`, `ROSTO_AUSENTE_DIAS` |
| O índice **não tem prazo** (v4.9.2): o site não apaga coleções; busca desligada ou projeto excluído param o indexador e a busca; apagar é ação manual do controlador. **Risco residual:** guarda de biometria sem prazo (art. 16 da LGPD) | `ROSTO_APAGA_INDICE`, `docs/ROSTO.md`, "Desligar e apagar" |
| Antes do lançamento do álbum, só o controlador (logado) e quem ele escolheu para testar (a prévia com senha) usam a busca | `buscaRostoAtiva`, `temPrevia` |
| A saída vale para as fotos que chegam depois: o indexador apaga os rostos parecidos com os de quem saiu na mesma execução que os indexou, e a busca não mostra nada a quem saiu, na régua mais baixa dela | `limpaRostosDeQuemSaiu`, `confereSaida` (`src/rosto.js`); `tests/rosto-saida.test.js` |
| A saída aceita qualquer foto de rosto: teto de saídas por dia no site com alerta ao controlador, e lista no painel (data e contagem, sem foto) com desfazer | `ROSTO_SAIR_POR_DIA`, `src/saidas.js` |
| Projeto excluído ou busca desligada deixam a marca `rosto-apagar:<slug>`, que o cron só conta (nunca chama `DeleteCollection`) | `apagaIndiceDoAlbum`, `apagaIndicesVencidos` |
| Limite por IP, Turnstile, token do formulário e teto de custo | `src/rota-busca.js`, `handleRosto` |
| Cada busca e cada saída gravam o aceite no D1, com IP e demais dados técnicos, por 5 anos (ROPA §2 e §12). Minimizar é **pendente de avaliação jurídica** | `registraAceite` |
| A saída pelo site funciona enquanto o índice existir; por e-mail, sempre | `/api/rosto/sair` |

**Risco residual: MÉDIO-ALTO** enquanto não houver concordância formal da turma e dos responsáveis. Cai para **MÉDIO** com o aviso prévio e a saída usada por quem pedir. O encaminhamento é o mesmo de R3: formalizar junto à escola ou à comissão, de preferência antes de ligar a busca para o público.

### R10 — Texto e objetos lidos nas fotos; moderação automática · Prob. **Média** · Impacto **Baixo**

**O tratamento.** Com "Busca nas fotos" ligada (v3.7, `src/busca.js`, [`docs/ROSTO.md`](../ROSTO.md)), a Amazon Rekognition lê de cada foto pública do álbum, conforme as leituras ligadas no projeto, as palavras visíveis e as "coisas" e cenas. A moderação está **desligada em produção desde 18/11/2026** (`docs/ROSTO.md`); o que este risco diz dela vale quando religada. O resultado fica no D1 e permite buscar "10", "bolo" ou "palco".

**O risco.** Um **nome num crachá**, numa faixa ou numa camiseta vira texto buscável. Isso facilita achar a foto de uma pessoa pelo nome, inclusive de menor (R3). O texto já está visível na foto pública, mas a busca torna isso mais fácil.

**Mitigações**

| Mitigação | Onde |
| --- | --- |
| Desligada por padrão; só o controlador liga, projeto a projeto; antes do lançamento, só o controlador (e quem tem a senha de prévia) usa | opção "Busca nas fotos", `buscaTextoAtiva` |
| Só palavras com confiança alta (85%); resultados limitados a 120 | `BUSCA_TEXTO_CONFIANCA_MIN`, `BUSCA_MAX_RESULTADOS` |
| Foto oculta não aparece; foto removida sai da busca na execução seguinte | `buscaNasFotos`, indexador |
| **Moderação automática** marca foto possivelmente imprópria (gestos obscenos, nudez, álcool, drogas, violência) e avisa o controlador por e-mail, que revisa e oculta o que for preciso. Desde a v3.8.12 nada é escondido sem revisão humana | `handleBuscaIndexar`, `BUSCA_MODERACAO_ESCONDE` |
| Dados em São Paulo; opt-out de treino de IA; nada de rosto nem de imagem guardado | `docs/ROSTO.md` |
| Remoção de foto a pedido continua valendo e tira a foto da busca | fluxo de remoção da galeria |

**Risco residual: BAIXO**, na avaliação feita com a moderação ligada: **pendente de avaliação jurídica** com ela desligada. Ligada, ela **reduz** o risco R3 para fotos enviadas pela turma, desde que o controlador leia o aviso e oculte a foto logo; desligada, a conferência é a olho.

### R11 — Envio de fotos pelo site · Prob. **Média** · Impacto **Médio** (v4.0.0)

A página "Mandar suas fotos" (`docs/ENVIO.md`) deixa qualquer pessoa que vê o
álbum mandar fotos e vídeos para a pasta do evento, sem abrir o Drive. Três
riscos: (a) foto de terceiro ou de menor publicada sem cuidado, por quem não é
o autor; (b) o arquivo sobe **sem alteração**, com a **localização** que o
aparelho gravou (numa festa em casa, o endereço de um menor); (c) abuso
(lixo, volume, arquivo que não é foto).

**Mitigação implementada:** declaração de quem envia (é o autor ou tem
autorização de quem fez e de quem aparece), registrada no D1 com a versão dos
Termos e o hash do texto (`drive_target = 'envio'`), mais Turnstile; a foto
entra no mesmo canal de remoção do álbum, com prioridade para menores (a
moderação automática do R10 está desligada em produção); só foto e vídeo (extensão e primeiros
bytes), a pasta de destino sempre da lista do servidor, limites por IP, tetos
do dia por álbum e margem de espaço no Drive. A Política de Privacidade diz a
quem envia que o arquivo vai como está, com a localização se houver. Envio
desligado por padrão (só com a credencial OAuth no Worker).

A foto baixada pelo site sai **sem a localização** (6.35.0, `src/sem-posicao.js`):
vale para as enviadas pela página e para as que chegam pela pasta do Drive.

**Não mitigado:** o arquivo na pasta do Drive continua com a localização, e quem
tem o link da pasta o baixa de lá. O site não escreve nesse arquivo: para tirar, o
controlador precisa trocar o arquivo no Drive.

**Risco residual: MÉDIO.**

### R12 — Fotos públicas lidas para treino de IA · Prob. **Alta** · Impacto **Médio**

**O tratamento.** Desde a v3.11.0 (decisão do controlador, 13/11/2026: "quero a galeria indexada em tudo"), o `robots.txt` declara `ai-train=yes` e não fecha mais o site aos robôs de treino (GPTBot, ClaudeBot, Google-Extended, CCBot e outros). Os álbuns **públicos** podem ser lidos e usados para treinar modelos de IA, e o IndexNow avisa Bing, Yandex e os demais quando uma página pública entra ou sai. (Este risco é o R12 porque o R11 é o do envio de fotos pelo site, que vem num PR separado.)

**O risco.** Fotos de turma, **com menores** (R3), entram em conjuntos de treino de terceiros. A remoção a pedido tira a foto do site e, com o tempo, dos buscadores, mas **não a retira de um modelo já treinado** nem de cópias que esses serviços tenham guardado. O efeito da remoção, que é a principal salvaguarda dos riscos R2 e R3, fica menor para quem pede depois de a foto ter sido lida.

**Mitigações**

| Mitigação | Onde |
| --- | --- |
| Só álbuns públicos: família e privado ficam fora dos sitemaps e do IndexNow, levam noindex e ficam atrás do portão (um teste prende que álbum restrito nunca entra no IndexNow) | `galeriaIndexavel`, `urlsDoIndexNow`, `tests/galeria-capitulos.test.js` |
| O download (o arquivo original) fica fechado para todo robô, inclusive os de IA | `handleRobots`, `tests/healthz.test.js` |
| A Privacidade diz, no parágrafo de menores, que a remoção não alcança modelo já treinado; pedido de responsável por menor tem prioridade | `src/ui/privacy.js` (§3) |
| Página ou capítulo retirado é avisado ao IndexNow, para o buscador reler e tirar do índice | `src/indexnow.js` |
| A foto vai ao Google com o endereço do próprio site: oculta, ela passa a dar 404 ali, e a remoção urgente pode ser pedida no Search Console (até a 6.18.1 o endereço era do Google, e o pedido não era aceito) | `fotoParaBuscador`, `docs/RELEASE.md`, `tests/foto-assinada.test.js` |
| Reversível: voltar `ai-train=no` e o Disallow dos robôs de treino é uma linha, e vale para a leitura seguinte | `handleRobots` |

**Risco residual: MÉDIO.** O `robots.txt` é um pedido, não um controle: mesmo com `ai-train=no` um robô podia ler a página pública. A decisão torna explícito o que antes era só desestimulado. Ela pesa mais sobre R3: o controlador deve rever esta escolha antes de publicar um álbum público com muitos menores identificáveis, ou tornar esse álbum privado.

### R13 — Evento só para a turma: fotos do rosto de menores no pedido de acesso · Prob. **Média** · Impacto **Alto** (v6.3.0)

**O tratamento.** Um evento do álbum (a festa de formatura) fica fechado a quem não foi aprovado. Para pedir acesso, a pessoa digita o nome e faz a confirmação do rosto pela câmera, na própria página (sem foto da galeria): três fotos, uma de frente e duas fazendo o que o servidor pediu (virar o rosto e sorrir, na ordem que ele sorteou). O controlador ou a editora olham as fotos e decidem, salvo quando o acesso sai sozinho (abaixo). Também podem tocar em "Procurar nas fotos da festa", que manda a foto de frente à Amazon Rekognition e diz em quantas fotos do evento o rosto aparece. Muitos dos que pedem são **menores**. A lista dos formandos, colada pelo controlador, só marca "na lista" ou "fora da lista". **Desde 13/12/2026 (6.6.0, decisão do dono), nos eventos com a busca pelo rosto ligada:** ao enviar, o quadro de frente é procurado nas fotos da festa (uma busca na Rekognition, nada indexado) e quem aparece em ao menos uma foto entra na hora; os três quadros dele ficam para quem aprova conferir ("Liberados sozinhos") e saem no "Está certo" ou em no máximo 7 dias. O dono aceitou o risco de alguém mostrar à câmera a foto de um formando. É uma decisão automatizada (ROPA, "Decisões automatizadas"), com revisão humana posterior; o enquadramento no art. 20, e o consentimento dado pelo próprio menor, sem passo do responsável, são **pendentes de avaliação jurídica**.

**O risco.** (a) As fotos do rosto de um menor guardadas mais do que o necessário, vistas por quem não deve, ou comparadas por máquina sem necessidade; (b) a lista de nomes de menores exposta (no repositório, que é público, ou num vazamento); (c) a falsa sensação de sigilo: quem já entrou pode mostrar a tela ou repassar uma foto baixada, e um pai pode usar o celular do filho, que já tem acesso; (d) um pai pedindo acesso com o nome do filho.

**Mitigações**

| Mitigação | Onde |
| --- | --- |
| As três fotos são apagadas na decisão, na hora se quem pediu cancela o pedido na página (6.31.0), ou em 7 dias sem decisão (na entrada automática, na conferência ou em até 7 dias), por varredura diária, e junto com o projeto; saem só para o controlador e a editora, com `no-store` | `src/acesso.js` (`aprova`, `recusa`, `desiste`, `podaPedidos`), `handleAcessoSelfie`, `tests/acesso.test.js` |
| A comparação (ao enviar, ou quando quem aprova toca em "Procurar nas fotos da festa") é uma busca na coleção do evento (e a saída no álbum pai), **nada indexado** (nunca `IndexFaces`); o resultado é só um número, gravado no pedido; a foto de quem saiu da busca é comparada, mas as fotos não são contadas; teto de 1000 conferências por dia e limite por IP (o custo) | `handleAcessoConferir`, `src/acesso-prova.js`, `tests/acesso-rosto.test.js` |
| Prova de vida pela câmera ao vivo: sem campo de arquivo, os desafios sorteados pelo servidor e presos ao token do formulário, a câmera liberada só nessa tela (`camera=(self)`) | `sorteiaDesafio`, `handleAcessoPedir`, `htmlSecurityHeaders` |
| A lista dos formandos **nunca** entra no repositório: é colada na página dos pedidos e fica no D1; os testes usam nomes fictícios | `acesso_lista`, `RETOMADA.md` §5 |
| Quem aprova vê as três fotos (cada uma com o que foi pedido), o nome digitado, "na lista/fora da lista" e quantos aparelhos o nome já tem: o pedido de um pai com o nome do filho aparece como "este nome já tem 1 aparelho" | `painelDoAcesso`, `src/ui/acesso.js` |
| Limite de aparelhos por nome (padrão 2); liberar aparelho, cancelar pessoa e "Fechar todos" valem em até 1 min | `aprova`, `cancela`, `acessoGeracao` |
| Quem entrou num celular emprestado sai sozinho: "Sair deste aparelho" fecha o evento ali, apaga o que ficou no navegador e devolve a vaga (6.33.0) | `handleSair`, `respondeLimpando`, `comFaixaDoProjeto` |
| O que a aprovação **não** protege está escrito no painel, nos Termos (seção 3) e na Privacidade (seção 3.4) | `src/ui/dashboard.js`, `src/ui/terms.js`, `src/ui/privacy.js` |
| Sem IP no pedido; o aparelho é descrito em poucas palavras; o e-mail-resumo diário ao controlador não leva nome | `descreveAparelho`, `sendPedidosDeAcessoAlert` |
| O evento nunca é público: fora da home, dos sitemaps, do IndexNow, dos buscadores e do portfólio; sem link do Drive, e a pasta dele fica **fora** da pasta do álbum (o painel recusa salvar se ela for um evento do álbum) | `albumAbertoAoPublico`, `pastaDentroDoAlbum` |

**Não mitigado:** o print e a foto baixada repassada por quem já entrou; o celular de um aprovado usado por outra pessoa. Nenhuma medida técnica de um site resolve isso: a defesa é a curadoria do controlador e da editora (o que sobe para o evento) e o combinado com a turma.

**Risco residual: MÉDIO.** Pesa sobre R3: a autorização de imagem dos pais foi dada para o álbum, e a moderação automática (R10) está desligada em produção. O controlador deve conferir, antes de subir as fotos, que elas cabem nessa autorização.

---

## 4. Quadro-resumo

| # | Risco | Residual | Salvaguarda principal |
| --- | --- | --- | --- |
| R1 | Redistribuição do link do Drive | Médio | Portão server-side + nonce assinado |
| R2 | Publicação sem consentimento individual | Médio | Teste de legítimo interesse ([`LIA.md`](./LIA.md)) |
| R3 | **Imagem de menores** | **Alto** | Autorização assinada pelo responsável legal |
| R4 | Publicação editorial por terceiro | Médio-Alto | Autorização específica para menores |
| R5 | Vazamento do painel | Baixo | Senha com limite de tentativas e segundo fator (Cloudflare Access) |
| R6 | Vazamento por operador | Baixo-Médio | Escolha de fornecedor + minimização |
| R7 | XSS na galeria | Baixo | CSP estrita aplicada (#126) |
| R8 | Metadados EXIF | Baixo | Remoção automática no servidor |
| R9 | **Busca pelo rosto** (biometria) | **Médio-Alto** | Desligada por padrão, saída imediata, aviso prévio à turma, dados em São Paulo |
| R10 | Texto e objetos lidos nas fotos; moderação | Baixo | Desligada por padrão, confiança alta, ocultas fora; moderação desligada desde 18/11/2026 |
| R11 | Envio de fotos pelo site | Médio | Declaração registrada, Turnstile, só mídia, pasta da lista do servidor, tetos; a foto baixada pelo site sai sem a localização, o arquivo no Drive não |
| R12 | **Fotos públicas lidas para treino de IA** | **Médio** | Só álbuns públicos; download fechado; a Privacidade avisa que a remoção não alcança modelo já treinado |
| R13 | **Evento só para a turma: fotos do rosto de menores no pedido** | **Médio** | Fotos apagadas na decisão ou na conferência (7 dias no máximo); à Amazon ao enviar o pedido ou a pedido de quem aprova, sem indexar; lista fora do repositório; limite de aparelhos; o que não protege, escrito |

## 5. Conclusão

O tratamento é **proporcional à finalidade** e conta com salvaguardas técnicas
acima do usual para um projeto deste porte — em vários pontos, acima do que
serviços comerciais equivalentes oferecem.

O risco que **não é técnico** é o que domina: **R3, imagem de crianças e
adolescentes**. Nenhuma medida no código resolve a ausência de uma autorização
assinada pelo responsável legal, porque essa coleta acontece fora do site. O
encaminhamento deste RIPD é, em uma frase: **formalizar a autorização de imagem
de menores junto às instituições contratantes**, usando o modelo já pronto em
[`termo-autorizacao-uso-imagem.md`](./termo-autorizacao-uso-imagem.md).
