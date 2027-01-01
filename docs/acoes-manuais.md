# Ações manuais

O que precisa de uma pessoa (ou do Cowork, com o navegador dela) num painel:
Cloudflare, Google, GitHub Settings, AWS. Nenhum agente de código faz isso.
Cada item traz um prompt pronto para colar no Cowork. Senha e código de
verificação quem digita é você; nunca entram no prompt.

Quando um item for feito, mova para "Feito" com a data.

## Pendentes

- **CodeQL: desmarcar a análise de Python** ([#550](https://github.com/lucafchala/fotos/issues/550),
  com o prompt pronto). Um clique nas Settings; poupa uns 230 minutos de máquina por mês.

## Feito

- **"JavaScript detections" da Cloudflare, 24/12/2026, sem painel.** O script que
  ela punha em toda página travava o celular lento de 0,3 a 1,1 s. A opção não
  aparece no painel do plano Free (tentado em 05/11/2026, #257). Resolvido no
  código na 6.18.3: a página sai com `Cache-Control: no-transform`, e a
  Cloudflare não mexe nela (`htmlSemTransformacao()`, `src/security.js`). Quem
  avisa se ele voltar é o `scripts/olha-producao.mjs`, depois de cada deploy.
