---
paths:
  - "src/ui/{dashboard,login}.js"
  - "src/ui/painel-*.js"
  - "src/rota-{projetos,metricas,pastas,contas,login}.js"
  - "scripts/verifica-painel.mjs"
---

# Painel

Referência em `docs/PAINEL.md` (longa: procure a seção).

- O script do navegador está em pedaços (`src/ui/painel-js-*.js`), concatenados por `dashboard.js` num escopo só: um enxerga as funções do outro, e nenhum tem `import` dentro da crase.
- **O card de projeto vai ao navegador por `toString()`** (`cardProjetoPainel()`, `src/ui/painel-cartao.js`). Duas regras, e as duas passam na suíte comum e quebram em produção:
  - nada de fora dela: o que usa chega pelo parâmetro `h`;
  - nenhuma função com nome dentro dela (nem `const f = () =>`): o esbuild do deploy a embrulha num `__name(…)` que só existe no topo do bundle. `tests/painel.test.js` roda o card depois da mesma transformação.
- Mexeu aqui: `npm run build:min` e `npm run verifica -- painel`. O roteiro confere também quais chaves do KV o fluxo grava e apaga.
- Campo novo do formulário passa pelo passo a passo de `docs/PAINEL.md` §6.4 e por `DEFAULT_EVENT`.
- Reimplementar no painel algo do servidor é aceito (o navegador não tem `import` dentro da template string); a cópia entra em `describe('pares cliente/servidor')`, em `tests/security.test.js`, que executa as duas lado a lado.
- O que só vale com a sessão do dono responde 401 sem ela; a editora do álbum age como dona só no álbum dela.
