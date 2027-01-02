---
paths:
  - ".github/workflows/**"
  - "wrangler*.toml"
  - "scripts/smoke.sh"
  - "scripts/deploy-duplicado.mjs"
  - "scripts/d1-migrate.mjs"
  - "scripts/aplica-crons.mjs"
---

# Deploy, CI e workflows

- **Merge na `main` publica:** versão sem tráfego, promoção, smoke em produção e reversão sozinha se ele reprovar. Depois de uma reversão a `main` ainda tem o commit ruim, e o próximo merge o republica: `git revert` antes de qualquer outro merge.
- **Não há smoke antes da promoção** porque a Cloudflare não dá URL de versão a Worker com Durable Object (#179). Quem confere antes do merge é a CI e a prévia do PR.
- **O `wrangler.toml` manda.** O que for ligado só no painel da Cloudflare some no deploy seguinte. O contrário também morde: configuração não versionada (crons, `preview_urls`) não sobe por `versions upload`; os crons, quem aplica é `scripts/aplica-crons.mjs`.
- **`[assets]`** (`publico/`: scripts, fontes, PhotoSwipe) vem antes do Worker, e a pasta só existe depois do `[build]`. Publicar sem ela deixa o site abrindo sem nenhum script: o smoke confere um script e a fonte. Config nova de wrangler (outra prévia) leva os dois blocos.
- **O smoke** roda igual no `wrangler dev` (`npm run smoke:local`) e em produção, e `tests/smoke.test.js` confere cada valor que ele exige. Mudou o destino do login, o preload da fonte ou a CSP? O smoke muda no mesmo PR, senão ele reverte a produção.
- **Os jobs `checks`, `Invariantes de segurança`, `Dependências` e `Revisão de dependências (PR)` são exigidos pelo nome** (`.github/rulesets/main-protegida.json`). Renomear um trava todo merge, sem erro em lugar nenhum.
- **`run:` é executado com `bash -e`:** um `grep` sem resultado mata o passo antes da mensagem que o explicaria, então captura cuja ausência é prevista termina em `|| true`. `${{ inputs.* }}` nunca vai no texto do script (entra por `env:`), e valor inteiro se confere com `[[ =~ ]]`, porque `grep` confere linha a linha. `scripts/verifica-shell-dos-workflows.py` reprova os dois.
- **Passo que tolera erro precisa dizer três coisas:** funcionou, não deu para saber, está quebrado. Um `continue-on-error` mudo escondeu vinte migrações falhando.
- Actions fixadas por commit. Os logs são públicos.
- CodeQL mora nas Settings do repositório; um job aqui seria recusado pelo GitHub. Para ler um alerta que só aparece lá, `docs/CODEQL.md`.
