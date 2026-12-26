# Checklist de conformidade — estado atual

> Redigido com auxílio de IA, sem revisão jurídica — decisão do responsável (29/10/2026). Ver [`README.md`](./README.md).
>
> **Última revisão:** 2026-12-25

Legenda: ✅ pronto · 🟡 parcial · ❌ pendente · 👤 depende de ação fora do site

---

## Princípios (art. 6º)

| # | Princípio | Estado | Observação |
| --- | --- | --- | --- |
| I | Finalidade | ✅ | Declarada em `/termos`, `/privacidade` e no [ROPA](./ROPA.md) |
| II | Adequação | ✅ | Cada base legal mapeada por finalidade |
| III | Necessidade | ✅ | Suporte não armazenado; foto de remoção fora do banco; EXIF removido; alertas sem PII |
| IV | Livre acesso | ✅ | Canais gratuitos, sem cadastro |
| V | Qualidade | ✅ | Correção pelos canais do art. 18 |
| VI | Transparência | ✅ | Operadores nomeados; transferência internacional declarada |
| VII | Segurança | ✅ | [Política de segurança](./politica-seguranca-informacao.md) |
| VIII | Prevenção | ✅ | RIPD feito por iniciativa própria, antes de exigência |
| IX | Não discriminação | 🟡 | Sem perfilamento. Há uma decisão automatizada: a entrada pelo rosto ([ROPA](./ROPA.md)); art. 20 pendente de avaliação jurídica |
| X | Responsabilização | ✅ | Este pacote é a demonstração |

## Bases legais (art. 7º e 11)

| Tratamento | Base | Estado |
| --- | --- | --- |
| Entrega das fotos | Art. 7º, IX (legítimo interesse) | ✅ [LIA](./LIA.md) |
| Portfólio | Art. 7º, IX | ✅ LIA sustenta |
| Publicação editorial | Art. 7º, I (consentimento) | 🟡 Só quem aceitou Termos ≥ 2026-06-18 |
| **Imagem de menor** | **Art. 14, §1º** | 🟡👤 O controlador informou em 14/11/2026 que a autorização foi coletada (#119; arquivada fora do repositório). Conferir o texto assinado, inclusive a finalidade da busca pelo rosto |
| Log de consentimento | Art. 7º, II + VI | ✅ |
| Pedidos de remoção | Art. 7º, II + I | ✅ O pedido pela galeria não esconde a foto: o controlador decide no painel; menor tem prioridade; o autor é avisado sem os dados de contato. A remoção vale para as cópias do mesmo arquivo em outros projetos, o painel acusa a que ainda aparecer e leva ao arquivo no Drive, a galeria recusa mostrar de novo o que saiu a pedido, e o mesmo arquivo enviado outra vez não aparece (6.20.0 a 6.27.0) |
| Cópia da lista de fotos e fotos apagadas (D1) | Art. 7º, IX | ✅ [ROPA §11](./ROPA.md) — sem e-mail, GPS ou dado de visitante; apagadas por 30 dias |
| Suporte | Art. 7º, I + V | ✅ |
| Código de acesso por e-mail (último recurso do gate) | Art. 7º, V | ✅ [ROPA §9](./ROPA.md) — e-mail não armazenado |
| Métricas | Art. 7º, IX | ✅ |
| Projetos familiares | Art. 4º, I (fora do escopo) | ✅ |
| Dados sensíveis (art. 11) | — | ⚠️ Sim: a busca pelo rosto trata dado biométrico (RIPD R9). Base: consentimento específico de quem busca; o índice dos rostos de quem aparece nas fotos é o ponto em aberto (ver RIPD R9) |

## Direitos do titular (art. 18)

| Item | Estado |
| --- | --- |
| Canal gratuito e sem cadastro | ✅ |
| Prazo declarado publicamente | ✅ O site diz "15 dias"; o pedido parado gera lembrete por e-mail ao controlador nos dias 3, 7, 10, 13 e 15, e a cada 5 depois do prazo (de menor, desde o dia 1; 6.21.0) (formato simplificado do art. 19, I: pendente de avaliação jurídica) |
| Procedimento escrito | ✅ [direitos-do-titular.md](./direitos-do-titular.md) |
| Confirmação de identidade proporcional | ✅ Documento só em caso de dúvida real |
| Registro dos pedidos | 🟡 Formulário registra sozinho; e-mail/WhatsApp exigem registro manual |
| Aviso do direito de reclamar à ANPD | ✅ No procedimento, nos modelos e na `/privacidade` (6.1) |
| Prioridade para pedidos envolvendo menores | ✅ |

## Documentação (art. 37, 38, 50)

| Documento | Estado |
| --- | --- |
| ROPA | ✅ [`ROPA.md`](./ROPA.md) |
| RIPD / DPIA | ✅ [`RIPD.md`](./RIPD.md) |
| LIA | ✅ [`LIA.md`](./LIA.md) |
| Política de retenção | ✅ [`politica-de-retencao.md`](./politica-de-retencao.md) |
| Plano de resposta a incidentes | ✅ [`plano-resposta-incidentes.md`](./plano-resposta-incidentes.md) |
| ECA Digital (Lei nº 15.211/2025) | 🟡 [`avaliacao-eca-digital.md`](./avaliacao-eca-digital.md): medidas feitas; se a lei alcança o site está pendente de avaliação jurídica |
| Política de segurança | ✅ [`politica-seguranca-informacao.md`](./politica-seguranca-informacao.md) |
| Mapeamento de transferência internacional | ✅ [`transferencia-internacional.md`](./transferencia-internacional.md) |
| Modelos de autorização de imagem | ✅ [`termo-autorizacao-uso-imagem.md`](./termo-autorizacao-uso-imagem.md) |
| Política de privacidade pública | ✅ `/privacidade` |
| Termos de uso | ✅ `/termos`, versionados e com hash por aceite |

## Encarregado (art. 41)

| Item | Estado |
| --- | --- |
| Canal divulgado publicamente | ✅ privacidade@lucafchala.com, em `/privacidade` |
| Identidade divulgada | 🟡 Nomeado como o próprio controlador |
| Ato formal de nomeação | ✅ Dispensado pelo enquadramento de agente de tratamento de pequeno porte (Res. CD/ANPD nº 2/2022), por decisão do responsável |

## Segurança (art. 46–49)

| Item | Estado |
| --- | --- |
| Medidas técnicas documentadas | ✅ |
| Controle de acesso ao painel | ✅ |
| Segundo fator | ✅ Cloudflare Access na frente do painel: um código enviado ao e-mail do responsável, antes da senha ([`RELEASE.md`](../RELEASE.md)). Pelo endereço `workers.dev`, que não passa pelo Access, o painel não abre |
| Cifra em trânsito | ✅ TLS + HSTS 2 anos |
| Cifra em repouso | ✅ Pelo provedor |
| Registro de operações de segurança | ✅ TTL curto |
| Plano de resposta | ✅ |
| Canal de divulgação responsável | ✅ RFC 9116 |
| Testes automatizados de segurança | ✅ Suíte dedicada |
| Análise estática | ✅ CodeQL `security-extended` |
| Vigilância de dependências | ✅ Dependabot + `npm audit` + dependency-review |

## Transferência internacional (art. 33–36)

| Item | Estado |
| --- | --- |
| Mapeamento completo | ✅ |
| Fundamento identificado por operador | 🟡 Falta para Drive (conta pessoal), AWS, GitHub e notificação. Nos demais: Art. 33, II, “a” e “b” (era citado como III, que é cooperação entre órgãos públicos; corrigido em 08/11/2026) |
| Transparência ao titular | ✅ `/privacidade` |
| **DPA do Google** | ❌ Conta pessoal, sem DPA (confirmado em 14/11/2026) — pendente de avaliação jurídica |
| Cópias arquivadas dos DPAs | ❌ Recomendado |
| Google Fonts eliminado | ✅ Fontes servidas pela própria origem desde 23/09/2026 |

---

## O que fazer, em ordem

### 🔴 Crítico

1. **Autorização de imagem de menores assinada pelo responsável.**
   Risco R3 do RIPD, o de maior risco residual (o índice de rostos, R9, vem
   logo depois). Coletada segundo o controlador (#119); manter para cada evento.
   Nenhuma medida no código resolve. Modelos prontos em
   [`termo-autorizacao-uso-imagem.md`](./termo-autorizacao-uso-imagem.md);
   caminho de menor atrito é o Modelo 3, anexado ao contrato com a escola.
   👤 Fora do site.

2. **Conta Google pessoal no Drive.**
   Conta pessoal gratuita **não tem DPA**, o que enfraquece o fundamento do
   art. 33, II, “a” e “b”, para a transferência de maior impacto do sistema (as próprias
   fotografias). Migrar para Workspace ou obter avaliação jurídica. 👤

### 🟡 Importante

3. **Alinhar o prazo publicado** em `/privacidade`. *(Feito.)*

4. **Acrescentar o direito de reclamar à ANPD** na página `/privacidade`.
   *(Feito.)*

5. **Arquivar cópias dos DPAs** de Cloudflare, Google e Resend, com data de
   consulta.

6. **Configurar `SIGNING_SECRET`** (`npx wrangler secret put SIGNING_SECRET`).
   Sem ele, o nonce de página do Drive e o token dos formulários ficam
   **desligados em silêncio** — o site funciona como se estivesse protegido.
   `/api/healthz` e o painel de status acusam a falta até que seja resolvido.

### 🟢 Desejável

7. Hospedar as fontes localmente e eliminar a transferência ao Google Fonts.
   *(Feito em 23/09/2026 — o Inter sai de `/fonts/`, e o Google Fonts saiu da CSP.)*
8. Segundo fator no painel. *(Feito: Cloudflare Access no domínio do site.)*
9. Concluir a migração da CSP (remover handlers inline, impor a política estrita).
   *(Feito em 17/10/2026 — #126: nenhum handler inline sobrou, e a estrita é a política aplicada.)*
10. Registrar formalmente o encarregado, conforme o enquadramento de porte.
11. Ensaiar o plano de incidentes uma vez por ano.
