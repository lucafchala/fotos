---
paths:
  - "docs/legal/**"
  - "SECURITY.md"
  - "src/ui/{privacy,terms,legal,doc,markdown}.js"
  - "src/consentimento.js"
---

# Documentos legais

- **O markdown de `docs/legal/` e o `SECURITY.md` são a fonte.** Depois de editar, `npm run build:legal` e commite o `src/content/legal-docs.js`, que é gerado; a CI compara.
- Documento novo entra em `DOCS` (`scripts/build-legal-docs.mjs`): dali saem o endereço, o card, a rota e o sitemap. O endereço é público e não muda.
- Página nenhuma leva ao GitHub, fora o "Código-fonte" do rodapé. A CI confere o texto do fonte.
- **O que o texto promete precisa estar no código.** Interruptor ou frase ("sai do Google", "é apagado em 30 dias"): liste as rotas que ela cobre e teste cada uma.
- Mudou o que a pessoa aceita: suba `TERMS_VERSION` (`src/termos.js`). O registro de aceites no D1 é prova e não se reescreve.
