# Retomada

Para quem volta ao projeto depois de um tempo. Agente começa pelo
[`AGENTS.md`](./AGENTS.md); as armadilhas de cada área estão em
[`.claude/rules/`](./.claude/rules/).

## 1. Está tudo no ar?

| Onde | O que tem de estar lá |
| --- | --- |
| `fotos.lucafchala.com/api/healthz` | `"ok": true` e **`"problems": []`** |
| `status.lucafchala.com` | tudo verde |
| Actions → Deploy, última execução | verde |

`problems` vazio é o sinal mais importante. Cada linha ali é algo que quebrou sem
derrubar o site, e o texto diz o que fazer. Resolva antes de programar.

## 2. O que é

A galeria de fotos e o álbum da Turma 2026 (`entrenos2026.com`), num único
Cloudflare Worker, sem framework e sem servidor. Os dados moram no Workers KV, no
D1 e em Durable Objects. As fotos vêm do Google Drive, que é a origem, e o site
guarda cópias no R2 para aguentar o pico. A busca pelo rosto usa a Amazon
Rekognition; quem monta o índice é um script no GitHub Actions, chamado pelo site
quando há foto nova.

## 3. Voltar a mexer

```bash
git pull && npm ci
npm run confere      # lint, tipos, testes e bundle
npm run dev          # o site em http://localhost:8787
npm run verifica     # o site de verdade num Chromium, celular e computador
npm run mapa -- rosto   # onde está cada coisa
```

Merge na `main` publica em produção. O caminho de uma mudança está em
[`docs/BRANCHES.md`](./docs/BRANCHES.md), e o de uma versão, em
[`docs/RELEASE.md`](./docs/RELEASE.md).

## 4. Quando algo está quebrado

**Voltar atrás é rápido:** Actions → Deploy → Run workflow, com `version_id` = o
UUID da versão boa anterior (o resumo de cada deploy imprime o dele). Promove em
segundos. Depois, `git revert <sha>` num PR: sem isso, o próximo merge publica de
novo o que foi revertido.

**O site**

| Sintoma | Primeiro lugar para olhar |
| --- | --- |
| Fora do ar | Actions → último Deploy; depois o painel da Cloudflare |
| Link do Drive não abre | `healthz` → `drive: { bad: N }` |
| Formulários recusam tudo | `TURNSTILE_SECRET_KEY`: sem ele, recusam por segurança |
| E-mail não chega | `RESEND_API_KEY` e `ADMIN_EMAIL` no `healthz` |
| "Muita gente acessando agora — liberando em N s" | O limite do portão para aquele Wi-Fi esvaziou; a página tenta sozinha até 5 vezes. Se for frequente, suba `DRIVE_GATE_BUCKET` (`src/config.js`) |
| Código por e-mail não chega | `healthz` → `problems`: "esgotado hoje" é o teto do dia, "não saiu" é o Resend. Peça para olhar o spam; o WhatsApp é a saída |
| Contagem de visitas estranha | Robô batendo na página |

**A galeria**

| Sintoma | Primeiro lugar para olhar |
| --- | --- |
| "Falta conectar o site ao Google Drive" | Falta o segredo `GOOGLE_DRIVE_API_KEY`; a própria página mostra o passo a passo |
| "Pasta inacessível" ou lista vazia | A pasta não está como "Qualquer pessoa com o link", ou o link cadastrado não é de pasta |
| "O Google limitou downloads desta foto" | Cota do Google para aquele arquivo. Passa em horas; quem já tem cópia no R2 não sente |
| Busca pelo rosto sem as fotos novas | Painel → "Recursos com custo": o cartão diz quantas faltam e o erro, se houve. Ali mesmo há "Indexar agora" |

**O painel**

| Sintoma | Primeiro lugar para olhar |
| --- | --- |
| Não entra | A própria tela diz se foi a senha, o banco ou a verificação anti-robô. Depois, `healthz` → `problems` |
| A lista some, ou o console diz `X is not defined` | O cartão do evento ganhou algo de fora dele: `npx vitest run tests/painel.test.js` aponta o quê |
| No celular, página pequena com a barra fora do lugar | Algum bloco mais largo que a tela: `npm run verifica -- painel` diz em qual seção |
| `healthz`: "status de e-mail do pedido de remoção não gravado" | O pedido está salvo; só o carimbo dos e-mails não |

**O deploy**

| Sintoma | O que é |
| --- | --- |
| Vermelho, site no ar | O smoke reprovou depois de publicar e a reversão já agiu (linha "Reversão" do resumo). Nada entra na `main` até o `git revert` |
| "Olha a produção" vermelho, site no ar | A conferência visual achou erro de script, imagem quebrada ou página que rola para o lado. Não reverte nada; os prints estão no artefato |
| Job `deploy` pulado, "este commit já foi publicado" | O GitHub entregou o push duas vezes. Nada a fazer |
| Merge sem deploy nenhum | O merge só tocou documento, teste ou CI: não havia o que publicar |
| Sem Release nova | A linha "Release" do resumo explica. Não afeta o site |

## 5. O que vence sozinho

Mudou o número no código, mude aqui.

| O quê | Prazo | Onde |
| --- | --- | --- |
| Sessão do painel | 24 h | `SESSION_TTL_SECS` (`src/sessao.js`) |
| Código por e-mail do portão | 15 min | `EMAIL_CODE_TTL_SECS` |
| Código de entrada de projeto | 10 min | `CONTROLE_CODIGO_TTL_SECS` |
| Nonce do Drive | 2 h (a página recarrega sozinha) | `DRIVE_NONCE_TTL_SECS` |
| Token de formulário | 7 dias; 2 h no pedido de acesso com câmera | `FORM_TOKEN_TTL_SECS`, `ACESSO_TOKEN_TTL_SECS` |
| Lista da galeria, antes de reler o Drive | 10 min | `GALERIA_LISTA_TTL_S` |
| Foto em `/f/`, no navegador e na Cloudflare | 4 h | `FOTO_CACHE_S` (`src/foto-rota.js`) |
| Miniatura no R2 | 7 dias sem uso | `R2_PREVIA_VALIDADE_MS` (`src/foto-rota.js`) |
| Original no R2 | 30 dias da gravação | `R2_ORIGINAL_VALIDADE_MS` e o lifecycle do bucket |
| Rostos de foto que sumiu do álbum | 30 dias fora | `ROSTO_AUSENTE_DIAS` |
| Pedido de acesso sem decisão, e os quadros da câmera | 7 dias | `ACESSO_PEDIDO_VALIDADE_DIAS` |
| Cookie de acesso aprovado | 365 dias | `ACESSO_COOKIE_DIAS` |
| Inscrição de aviso no celular | 400 dias | `AVISO_INSCRICAO_TTL_S` |
| Métricas por dia | 400 dias | `METRICAS_RETENCAO_DIAS` |
| Dados de quem pediu remoção, depois de resolvido | 180 dias; da foto fica a identificação, sem prazo | `REMOVAL_RETENTION_DAYS` (`src/rota-pedidos.js`) |
| Resposta a um pedido de remoção | 15 dias; com menor, 48 h. Lembrete às 9h | `PEDIDO_PRAZO_DIAS`, `PEDIDO_PRAZO_MENOR_DIAS` |
| Registro de consentimento (D1) | 1825 dias | `CONSENT_RETENTION_DAYS` (`src/consentimento.js`) |
| Faixa de "novas fotos" | 24 h | `photosAlert.expiresAfterHours` |
| Cópia automática do dia | 30 dias | `COPIA_DIAS` |
| Backup baixado (JSON e export do D1) | 1825 dias por aceite, **apagado à mão** | `docs/legal/politica-de-retencao.md` |
| Revisão dos documentos legais | 12 meses | `docs/legal/README.md` |

Sem arquivo ao lado, a constante está em `src/config.js`.

## 6. Documentos

O que falta fazer vive nas [Issues](https://github.com/lucafchala/fotos/issues).

| Arquivo | Para quê |
| --- | --- |
| [README.md](./README.md) | O que o site faz e como começar |
| [docs/MANUAL.md](./docs/MANUAL.md) | Usar o painel, para o dono e a editora |
| [docs/acoes-manuais.md](./docs/acoes-manuais.md) | O que só uma pessoa faz num painel, com o prompt pronto |
| [docs/CUSTO.md](./docs/CUSTO.md) | O que é franquia, o que vira fatura, quanto custa um visitante |
| [docs/RELEASE.md](./docs/RELEASE.md) · [docs/BRANCHES.md](./docs/BRANCHES.md) | Publicar, voltar atrás, backup · o caminho de um PR |
| [docs/REFERENCIA.md](./docs/REFERENCIA.md) | Rotas, dados e decisões, por extenso |
| [docs/PAINEL.md](./docs/PAINEL.md) | O painel por dentro |
| [docs/ALBUM.md](./docs/ALBUM.md) · [docs/ROSTO.md](./docs/ROSTO.md) · [docs/ENVIO.md](./docs/ENVIO.md) | O álbum com página especial · a busca pelo rosto · o envio pelo site |
| [docs/VERIFICACAO.md](./docs/VERIFICACAO.md) · [docs/ENSAIO-DE-CARGA.md](./docs/ENSAIO-DE-CARGA.md) | Dirigir o site num navegador · medir o pico |
| [SECURITY.md](./SECURITY.md) · [LEGAL.md](./LEGAL.md) | Modelo de ameaça · conformidade |
| [TODO.md](./TODO.md) | Ideias e o que foi decidido não fazer |
| [CHANGELOG.md](./CHANGELOG.md) | O que mudou em cada versão |
| [docs/arquivo/](./docs/arquivo/) | Textos antigos, guardados inteiros |
