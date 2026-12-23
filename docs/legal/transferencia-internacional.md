# Transferência internacional de dados

**Art. 33 a 36 da LGPD.**

## O ponto central

**Os fornecedores deste site são todos sediados nos Estados Unidos**, e
hospedagem, banco, e-mail e armazenamento das fotos ficam em infraestrutura
estrangeira. A exceção de localização é a Amazon Rekognition, que roda em São
Paulo (§7). Isso não é irregular, mas **exige fundamento** (art. 33) e
**transparência** (art. 9º, §1º).

Este documento é o mapeamento e o fundamento de cada uma dessas transferências.

## Marco regulatório aplicável

- **Art. 33** — hipóteses que autorizam a transferência internacional.
- **Resolução CD/ANPD nº 19/2024** — aprova as **cláusulas-padrão contratuais**
  (CPC) e disciplina cláusulas específicas e contratos de transferência.
- Até a publicação deste documento, **a ANPD não reconheceu nenhum país como
  adequado** (art. 33, I). O fundamento aplicável, portanto, é contratual: as
  cláusulas-padrão contratuais previstas na Resolução CD/ANPD nº 19/2024,
  incorporadas pelos DPAs dos fornecedores que os têm (a conta pessoal do
  Google não tem; ver §2). Se os DPAs adotam as cláusulas da Resolução nº 19 é
  **pendente de avaliação jurídica**.

---

## Mapa das transferências

### 1. Cloudflare — hospedagem, KV, D1, R2, Turnstile, Web Analytics

| | |
| --- | --- |
| **R2 (cópias das fotos)** | Desde a v3.8.3 o bucket `FOTOS_R2` guarda miniaturas, arquivos baixados dos álbuns e, desde a v4.4.0, os vídeos tocados na galeria, para a galeria não depender do Google a cada visita. São as mesmas fotografias que o Google Drive hospeda: o impacto de um vazamento é o das fotos, e a mesma cláusula do DPA cobre. O bucket (`fotos-album`, criado em 08/11/2026) fica no **leste da América do Norte** (região ENAM da Cloudflare), conferido no painel em 17/11/2026. Cópia de foto ocultada, removida ou apagada da pasta é apagada. |
| **Sede** | Estados Unidos (Cloudflare, Inc.) |
| **Papel** | Operador |
| **Dados** | Todo o tráfego do site; log de consentimento (D1); pedidos de remoção, contadores e sessões (KV); sinais anti-robô (Turnstile); métrica agregada |
| **Localização** | Rede global de borda; KV e D1 replicados internacionalmente |
| **Fundamento (art. 33)** | **II, “a” e “b”** — cláusulas contratuais específicas no DPA da Cloudflare, que incorpora as cláusulas-padrão da UE e prevê transferência internacional |
| **Salvaguardas** | ISO 27001, ISO 27701, SOC 2 Type II; DPA público com adendo de LGPD |
| **Referência** | <https://www.cloudflare.com/trust-hub/gdpr/> · Turnstile: <https://www.cloudflare.com/turnstile-privacy-policy/> |

Nota sobre o Turnstile: verifica sinais do navegador. Na maior parte dos
acessos não pede nada; quando a Cloudflare julga necessário, pode exibir um
desafio simples. Não usa cookie de rastreamento publicitário e não alimenta
perfil de anúncios — a Cloudflare declara isso no adendo acima.

### 2. Google — Google Drive (armazenamento das fotografias)

| | |
| --- | --- |
| **Sede** | Estados Unidos (Google LLC) |
| **Papel** | Operador |
| **Dados** | **As fotografias dos eventos** — imagem de pessoas identificáveis, inclusive menores. É a transferência de maior impacto do sistema. |
| **Localização** | Datacenters globais |
| **Conta** | **Pessoal, não Workspace** (resposta do controlador, 14/11/2026): **sem Data Processing Addendum** |
| **Fundamento (art. 33)** | Só os Termos de Serviço e a Política de Privacidade do Google. **Pendente de avaliação jurídica** |
| **Salvaguardas** | As do serviço do Google ao consumidor; acesso à conta do controlador |

### 3. Resend — e-mails transacionais

| | |
| --- | --- |
| **Sede** | Estados Unidos (Resend, Inc.) |
| **Papel** | Operador |
| **Dados** | E-mail, telefone, mensagem e **a foto anexada** nos pedidos de remoção; nome/e-mail/mensagem no suporte; o e-mail de quem pede o código de acesso ao gate do Drive; alertas ao controlador |
| **Fundamento (art. 33)** | **II, “a” e “b”** — DPA do Resend |
| **Salvaguardas** | SOC 2 Type II; DPA disponível |
| **Referência** | <https://resend.com/legal/dpa> |
| **Minimização aplicada** | A mensagem de suporte **não é armazenada** no site. A foto de remoção **não vai para banco** e tem os **metadados EXIF removidos no servidor** antes de virar anexo. Alertas de erro nunca carregam IP, cabeçalhos ou corpo de requisição. |

### 4. Google Fonts — tipografia (eliminada em 23/09/2026)

**Transferência eliminada.** Até setembro de 2026 toda página buscava a fonte
Inter em `fonts.googleapis.com` e `fonts.gstatic.com`, o que transmitia **o IP
do visitante** ao Google LLC (EUA) a cada acesso — o item de menor valor e
maior atrito desta lista (tribunais alemães, caso LG München 2022, já
entenderam que isso viola o GDPR sem consentimento; a LGPD não tem decisão
equivalente).

Hoje os arquivos WOFF2 do Inter (licença SIL OFL 1.1) são servidos **da
própria origem**, em `/fonts/`, e as duas origens do Google saíram da CSP
(`font-src 'self'`, `style-src` sem host externo). Nenhuma página fala mais
com o Google Fonts, e os testes reprovam se uma voltar a falar
(`tests/fonts.test.js`, `tests/rendered-pages.test.js`).

Ganho colateral: uma requisição externa a menos no caminho crítico de
renderização.

### 5. Google — YouTube (vídeo exibido na página de um projeto)

| | |
| --- | --- |
| **Sede** | Estados Unidos (Google LLC) |
| **Papel** | Hospeda o vídeo que o controlador publicou como *não listado* e o reproduz no player embutido |
| **Dados** | A **miniatura** do vídeo (`i.ytimg.com`) é carregada junto com a página, e com ela vão o **IP e o navegador do visitante**. Só **depois do clique em play** o player (`www.youtube-nocookie.com`, modo de privacidade aprimorada) é carregado e passa a tratar os dados de reprodução |
| **Fundamento (art. 33)** | **II, “a” e “b”** — Termos de Serviço e política de privacidade do Google |
| **Minimização aplicada** | Nada do player antes do clique; domínio *nocookie*; a CSP e a Permissions-Policy liberam só esses dois hosts. Projeto sem vídeo não fala com o YouTube |

### 5.1. Google — player do Google Drive (vídeo da galeria própria, só se a reprodução pelo site falhar)

| | |
| --- | --- |
| **Sede** | Estados Unidos (Google LLC) |
| **Papel** | Desde a v4.4.0 o vídeo toca pelo próprio site, a partir da cópia no R2 (seção 1). Só se essa reprodução falhar a página usa o player embutido do Drive, que reproduz o vídeo que está na pasta do projeto |
| **Dados** | Nada do player é carregado com a página: só **se a reprodução pelo site falhar e depois do toque** num vídeo da galeria o player (`drive.google.com`) é carregado e o Google passa a tratar **IP, navegador e dados de reprodução** |
| **Fundamento (art. 33)** | **II, “a” e “b”** — Termos de Serviço e política de privacidade do Google |
| **Minimização aplicada** | O player é só a alternativa de quando o site falha; nada antes do toque; a CSP libera esse host só nas páginas de galeria com vídeo |

### 6. GitHub — código-fonte e rotinas (GitHub Actions)

Além de hospedar o código (o repositório é público e não guarda dado de
titular), o GitHub **roda** duas rotinas que leem as fotos: o indexador da busca
pelo rosto e da busca nas fotos (baixa cada foto, reduzida a até 2400 px, e
manda à Amazon) e o das versões leves de vídeo (baixa os vídeos originais). Os
arquivos ficam só na máquina temporária de cada execução. Sede nos EUA; papel
(operador ou não) e fundamento: **pendente de avaliação jurídica**. Os secrets ficam no Cloudflare e nos GitHub
Actions Secrets, nunca no repositório — verificado por um gate de CI
(`.github/workflows/security.yml`).

### 7. Amazon Web Services — Amazon Rekognition

| | |
| --- | --- |
| **Sede** | Estados Unidos (Amazon Web Services, Inc.) |
| **Papel** | Operador |
| **Dados** | **Biometria**: o índice com o vetor do rosto de quem aparece nas fotos (inclusive menores) e de quem saiu da busca; a selfie da busca e a foto de frente do pedido de acesso, só para comparar; as fotos reduzidas para ler texto e coisas |
| **Localização** | Região **sa-east-1 (São Paulo)**; opt-out de treino de IA ativado |
| **Fundamento (art. 33)** | Empresa estrangeira com processamento no Brasil: se há transferência e sob qual fundamento é **pendente de avaliação jurídica** |

### 8. Serviços de notificação do navegador (Google, Apple, Mozilla, Microsoft)

Só para quem liga o aviso de fotos novas: recebem o aviso **cifrado** e o
endereço de entrega (ROPA §16). Fundamento: **pendente de avaliação jurídica**.

---

## Quadro-resumo

| Operador | Dados | Impacto se vazar | Fundamento | Eliminável? |
| --- | --- | --- | --- | --- |
| Cloudflare | Tráfego, KV, D1, Turnstile e, desde a v3.8.3, **cópias das fotos** no R2 (miniaturas e arquivos baixados) | Alto | Art. 33, II, “a” e “b” | Não — é a plataforma |
| Google Drive | **As fotografias** | **Alto** | Conta pessoal, sem DPA: pendente de avaliação jurídica | Não a curto prazo |
| Amazon Rekognition | **Biometria** e fotos reduzidas | **Alto** | Pendente de avaliação jurídica | Sim — desligar as buscas (o índice já criado fica) |
| GitHub Actions | Fotos reduzidas e vídeos, durante a execução | Alto | Pendente de avaliação jurídica | Sim — desligar as rotinas |
| Notificação do navegador | Endereço de entrega e aviso cifrado | Baixo | Pendente de avaliação jurídica | Sim — é opcional |
| Resend | E-mail, telefone, foto anexa | Alto | Art. 33, II, “a” e “b” | Não — é o canal de e-mail |
| YouTube | IP/navegador de quem abre um projeto com vídeo; dados de reprodução após o play | Baixo | Art. 33, II, “a” e “b” | Sim — basta não colocar vídeo no projeto |
| Google (player do Drive) | IP/navegador e dados de reprodução, só se a reprodução pelo site falhar e depois do toque num vídeo da galeria | Baixo | Art. 33, II, “a” e “b” | Sim — basta a pasta não ter vídeo |
| Google Fonts | Nada (era o IP do visitante) | — | — | **Eliminado em 23/09/2026** — fontes servidas pela própria origem |

## Transparência ao titular

O art. 9º exige informar o titular sobre a transferência internacional. Cumprido
em `/privacidade` (seções 4 e 4.1), que nomeia cada fornecedor, o que ele
recebe e a localização.

## Ações recomendadas

1. 🔴 **Conta Google pessoal, sem DPA** (confirmado em 14/11/2026): decidir com
   um advogado se migra para Workspace.
2. ✅ **Hospedar as fontes localmente** — feito em 23/09/2026 (ver §4): a
   transferência ao Google Fonts deixou de existir.
3. 🟡 **Arquivar cópia dos DPAs** de Cloudflare, Resend e AWS, com a data de
   consulta. Numa fiscalização, "o DPA está no site deles" é resposta mais fraca
   que "eis o documento vigente na data em que contratei".
4. 🟢 Reavaliar anualmente, ou quando a ANPD publicar decisão de adequação ou
   alterar a Resolução 19/2024.
