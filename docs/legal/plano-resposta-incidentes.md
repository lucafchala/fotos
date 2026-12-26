# Plano de resposta a incidentes de segurança

**Art. 48 da LGPD** e **Resolução CD/ANPD nº 15/2024**, que regulamenta a
comunicação de incidente de segurança.

---

## Antes de qualquer coisa: os dois números

| | |
| --- | --- |
| **Prazo para comunicar a ANPD** | **3 dias úteis** contados do conhecimento do incidente que possa acarretar risco ou dano relevante |
| **Prazo para comunicar os titulares** | O mesmo, quando houver risco ou dano relevante |

Comunicação incompleta é aceitável e pode ser complementada. **Comunicação
atrasada não tem conserto.** Na dúvida entre comunicar e não comunicar, comunique.

**Canal da ANPD:** peticionamento eletrônico via gov.br —
<https://www.gov.br/anpd/> → "Comunicar incidente de segurança".

---

## Fase 0 — Detecção

O incidente chega por um destes caminhos:

| Origem | Como aparece |
| --- | --- |
| Alerta automático de erro | E-mail de `sendErrorAlert()` (`ADMIN_EMAIL`), disparado por qualquer exceção não tratada |
| Alerta de login | E-mail após 5 tentativas falhas em 15 min |
| Teto do código por e-mail | `/api/healthz` → `problems` quando os 40 códigos/dia (`EMAIL_CODE_DAILY_CAP`) acabam — pode ser pico real de público com VPN ou abuso; o atendimento segue pelo WhatsApp |
| Alerta de varredura | E-mail quando um mesmo IP (em IPv6, a mesma rede /64 — é o que o provedor entrega a um cliente) libera 5 ou mais projetos distintos sem Turnstile em 24 h — possível coleta automatizada das fotos |
| Relatório de CSP | `csp-violation` nos logs do Worker — possível tentativa de XSS |
| Denúncia externa | `security@lucafchala.com` (RFC 9116, `/.well-known/security.txt`) |
| Titular | `/suporte`, `privacidade@lucafchala.com` ou WhatsApp |
| Monitoramento | `status.lucafchala.com`, `/api/healthz` |
| Fornecedor | Aviso de incidente da Cloudflare, do Google, do Resend, da AWS ou do GitHub |

**Ao detectar, anote imediatamente** (o relógio da ANPD começa aqui):
data e hora do conhecimento, quem detectou, por qual canal, o que foi observado.

---

## Fase 1 — Contenção (primeiras horas)

Prioridade: **parar o sangramento**, sem destruir evidência.

### Se houver suspeita de acesso indevido ao painel

```bash
# 1. Trocar a senha — a troca já revoga todas as outras sessões
#    (varredura em handleChangePassword, src/rota-login.js). Fazer pelo painel.

# 2. Se não for possível entrar, trocar o secret e derrubar as sessões:
npx wrangler secret put ADMIN_PASSWORD
# --remote é obrigatório: sem ele o wrangler mexe só no KV LOCAL e a produção
# continua como estava.
npx wrangler kv key delete --remote --binding=FOTOS "admin_password"      # força reseed pelo secret
npx wrangler kv key list --remote --binding=FOTOS --prefix "admin_session:"
# apagar cada uma:
npx wrangler kv key delete --remote --binding=FOTOS "admin_session:<token>"
```

### Se houver suspeita de vazamento dos links do Drive

1. Trocar as permissões de compartilhamento das pastas afetadas no Google Drive.
2. Gerar novos links e atualizar os projetos pelo painel.
3. Rotacionar o segredo de assinatura (invalida todos os nonces de página em voo):
   ```bash
   npx wrangler secret put SIGNING_SECRET
   ```

### Se houver suspeita de comprometimento do código / da conta

1. Revogar o `CLOUDFLARE_API_TOKEN` no painel da Cloudflare.
2. Revisar os deploys recentes: `git log --oneline -20` e o histórico do Workers.
3. Reverter para o último commit íntegro (procedimento no README).
4. Rotacionar **todos** os secrets, no Worker e no GitHub:
   - Worker: `ADMIN_PASSWORD`, `SIGNING_SECRET`, `TURNSTILE_SECRET_KEY`,
     `RESEND_API_KEY`, `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`,
     `GOOGLE_OAUTH_CLIENT_SECRET`/`GOOGLE_OAUTH_REFRESH_TOKEN` (**escrita no
     Drive**: revogar o acesso na conta Google), `GOOGLE_DRIVE_API_KEY`,
     `ROSTO_INDEXADOR_TOKEN`, `GH_ACTIONS_TOKEN`,
     `CF_ANALYTICS_TOKEN`, `KUMA_PUSH_URL`;
   - GitHub Actions: `ROSTO_AWS_ACCESS_KEY_ID`/`ROSTO_AWS_SECRET_ACCESS_KEY`,
     `ROSTO_INDEXADOR_TOKEN` e o token da Cloudflare.

### Sempre

- **Não apague logs.** São a evidência de escopo e a base do relatório.
- Registre cada ação com data e hora.
- Baixe um backup antes de qualquer alteração destrutiva:
  `GET /api/backup` (autenticado). Os projetos, as categorias e a prestação de
  contas dos últimos 30 dias estão nas cópias automáticas (painel, Ajustes →
  Dados); o D1 volta no tempo com `wrangler d1 time-travel`.

---

## Fase 2 — Avaliação

Preencher **antes** de decidir sobre a comunicação:

| Pergunta | Resposta |
| --- | --- |
| Quando começou? Quando foi descoberto? | |
| Qual foi o vetor? | |
| **Quais categorias de dados** foram afetadas? | |
| Havia dado de **criança ou adolescente**? | |
| Quantos titulares, aproximadamente? | |
| Os dados estavam cifrados/pseudonimizados? | |
| Houve acesso confirmado ou só exposição possível? | |
| Já foi contido? Desde quando? | |

### Qual é o pior caso, por categoria

Referência para dimensionar o risco (detalhe em [`ROPA.md`](./ROPA.md)):

| Categoria | Onde vive | Gravidade se vazar |
| --- | --- | --- |
| **Fotos dos eventos** | Google Drive | **Alta** — imagem de pessoas identificáveis, inclusive menores |
| **Log de consentimento** | D1 | **Alta** — IP, cidade, provedor, UA, nome opcional, por pessoa |
| **Pedidos de remoção** | KV | **Alta** — e-mail e telefone de titulares que pediram remoção |
| **Índice de rostos** (dado biométrico) | Amazon Rekognition | **Alta** — inclusive de menores |
| **Fotos do rosto do pedido de acesso** | R2 (`acesso/`) | **Alta** — rosto de quem pede, muitos menores |
| **Nomes, lista da turma, aparelhos; lista de e-mails de projeto** | D1 | **Alta** — nomes de menores e e-mails |
| **Inscrições de aviso no celular** | KV | Média — endereço de entrega, sem nome |
| **Arquivos de backup e export do D1** | computador do controlador | **Alta** — o log de consentimento e o resto |
| Contadores de acesso | KV | Baixa — agregado, sem titular |
| Telemetria de desempenho | Logs | Baixa — sem identificador |
| Sessão administrativa | KV | Alta — mas afeta só o controlador |

### Critério de comunicação

Comunique ANPD **e** titulares quando houver **risco ou dano relevante**. Neste
sistema, presuma que **há** relevância se:

- houve exposição do **log de consentimento** (IP + localização + nome, por pessoa); **ou**
- houve exposição dos **pedidos de remoção** (e-mail + telefone + evento); **ou**
- houve exposição de **fotos de projetos `private`/`family`**; **ou**
- houve exposição de **rostos (índice ou fotos do pedido de acesso) ou de nomes da turma** (pendente de avaliação jurídica); **ou**
- **há dado de menor envolvido** — neste caso, comunique **sempre**.

Um vazamento apenas de contadores ou de telemetria, sem dado pessoal, é
registrado internamente e **não** comunicado.

⚠️ Na dúvida, comunique. O custo de comunicar sem necessidade é baixo; o de não
comunicar quando devido é sanção administrativa.

---

## Fase 3 — Comunicação

### 3.1 À ANPD (3 dias úteis)

Deve conter, no mínimo:

1. Descrição da natureza e da categoria dos dados afetados.
2. Número aproximado de titulares.
3. Dados de contato do encarregado: `privacidade@lucafchala.com`.
4. Riscos e possíveis consequências.
5. Medidas adotadas ou propostas para reverter/mitigar.
6. Data do incidente e data do conhecimento.
7. Motivo do atraso, se a comunicação passou dos 3 dias úteis.

### 3.2 Aos titulares — modelo

> **Assunto:** Comunicado importante sobre seus dados — fotos.lucafchala.com
>
> Olá,
>
> Escrevo para informar, de forma transparente, sobre um incidente de segurança
> que pode ter afetado dados pessoais tratados no site fotos.lucafchala.com.
>
> **O que aconteceu:** [descrição objetiva, sem jargão]
>
> **Quando:** o incidente ocorreu em [data] e foi identificado em [data].
>
> **Quais dados podem ter sido afetados:** [lista específica]
>
> **O que já foi feito:** [medidas de contenção]
>
> **O que isso pode significar para você:** [riscos concretos e o que fazer —
> por exemplo, desconfiar de contato que cite o evento]
>
> **O que você pode fazer:** solicitar a remoção de qualquer foto sua a qualquer
> momento, gratuitamente, pelo botão no rodapé da página do evento ou
> escrevendo para privacidade@lucafchala.com.
>
> Lamento sinceramente o ocorrido e permaneço à disposição.
>
> Luca F. Chala — privacidade@lucafchala.com

### 3.3 Ao operador afetado

Se a origem for Cloudflare, Google, Resend, AWS ou GitHub, abrir chamado formal e **guardar o
número do protocolo** — ele é parte da evidência de diligência.

---

## Fase 4 — Registro

Todo incidente é registrado, **inclusive os que não exigiram comunicação**. O
registro é o que demonstra diligência numa eventual fiscalização.

Guarde o registro **fora deste repositório** (ele é público), em armazenamento
privado, um arquivo `AAAA-MM-DD-descricao.md` por incidente, com:

```markdown
# Incidente AAAA-MM-DD — <título curto>

- Detectado em: <data/hora> por <canal>
- Contido em: <data/hora>
- Categorias afetadas: <...>
- Titulares afetados: <número aproximado>
- Havia dado de menor: sim/não
- Comunicado à ANPD: sim (protocolo <n>) / não (justificativa)
- Comunicado aos titulares: sim (<data>) / não (justificativa)

## Linha do tempo
## Causa raiz
## Correções aplicadas
## Lição aprendida  ← e o que mudou no código ou no processo por causa dela
```

Uma lição aprendida que não vira mudança de código ou de processo não é lição —
é anotação.

---

## Conteúdo de exploração ou abuso de criança ou adolescente

Não é vazamento de dados, mas também não pode esperar. Vale para foto ou vídeo
enviado por alguém que mostre exploração ou abuso sexual, sequestro ou
aliciamento (Lei nº 15.211/2025, art. 27; Decreto nº 12.880/2026, arts. 36 a 39).

1. **Ocultar na hora**, pelo visualizador da galeria. Não analisar antes.
2. **Não baixar, não reenviar e não apagar.** A lei manda guardar o arquivo e os
   dados de quem enviou até a autoridade confirmar que recebeu. O registro do
   envio (data, IP, nome do crédito) está no D1.
3. **Comunicar à Polícia Federal**, que recebe esses avisos pelo Centro Nacional
   de Triagem de Notificações (arts. 36 e 37 do Decreto). Conferir o canal no
   site da Polícia Federal na hora. O **Disque 100** também recebe a denúncia.
4. **Só depois da confirmação**, apagar o arquivo do Drive e as cópias do site.
5. Anotar data, hora e protocolo, sem descrever a imagem.

---

## Contatos

| Papel | Contato |
| --- | --- |
| Controlador / encarregado | privacidade@lucafchala.com |
| Reporte de vulnerabilidade | security@lucafchala.com (PGP em `/.well-known/security.txt`) |
| Suporte a titulares | suporte@lucafchala.com · WhatsApp +55 11 98921-1178 |
| ANPD | <https://www.gov.br/anpd/> |
| Cloudflare | painel da conta → Support |
| Google | <https://support.google.com/drive> |
| Resend | <https://resend.com/support> |
| Amazon Web Services | console da AWS → Support |
| GitHub | <https://support.github.com> |

## Ensaio

Um plano nunca testado falha exatamente quando é preciso. **Uma vez por ano**,
simule sem executar as ações destrutivas:

1. "O log de consentimento vazou." Encontre em quanto tempo você responde:
   quantos titulares? quais campos? há menor envolvido?
2. Localize onde estão os secrets e confirme que sabe rotacioná-los.
3. Confirme que os alertas chegam: force um erro em ambiente de preview e veja
   se o e-mail cai na caixa de entrada. Um alerta que não chega é pior que
   nenhum alerta, porque cria uma falsa sensação de cobertura.
