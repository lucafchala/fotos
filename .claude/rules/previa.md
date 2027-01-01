---
paths:
  - "src/previa*.js"
  - "scripts/previa-*.mjs"
  - "scripts/verifica-previa.mjs"
  - "wrangler.previa-permanente.toml"
---

# Prévia de PR

- A camada fica por fora do roteador e só existe com `AMBIENTE = "previa"`. As simulações do menu "Testes" trocam o `env` daquele pedido, nunca o código: um `if` dentro do roteador deixaria de testar o que produção faz. A exceção é o e-mail "tudo para o dono", em `corpoResend()`.
- As ferramentas ("Voltar tudo ao normal", "Zerar os limites") leem o `env` verdadeiro, senão a simulação trancaria quem a ligou.
- A faixa entra antes do conteúdo, com formulários próprios: script que pega "o primeiro `<form>`" pega o dela. As classes dela são `previa-*` e `data-acao`.
- **Segredo de prévia vem do build** (variáveis `PREVIA_*`, `SEGREDOS_DA_PREVIA`). A "configuração base" do painel da Cloudflare só vale quando a prévia nasce. `config.signing: false` no healthz da prévia quer dizer que o Preview command não é `npm run previa`.
- A credencial de envio ao Drive fica de fora: gravaria na pasta de verdade.
- Limite novo por IP entra em `LIMITES_DO_APARELHO`.
- Prévia e produção têm dados separados, mas a cota é da conta.
