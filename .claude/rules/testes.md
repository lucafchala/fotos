---
paths:
  - "tests/**"
  - "vitest.config.js"
  - "scripts/{verifica,verifica-*,roteiro,worker-local,confere}.mjs"
---

# Testes e roteiros

- **Duas suítes.** `unit` roda no Node com dublês; `workers`, dentro do workerd com KV, D1 e Durable Objects de verdade. O que a plataforma garante (atomicidade, persistência, Cache API) se testa na segunda: o dublê afirma o que quem o escreveu quis ouvir.
- **Teste de regressão tem de reprovar com o defeito de volta.** Reintroduza o defeito como ele aconteceria (ordem, momento, ambiente), não só apagando a linha do conserto. Veja também se ele falha pelo motivo certo.
- Isolate quente e frio são casos diferentes. Chamar `limpaCacheDrive()` antes de conferir esconde o que só acontece com a lista na memória.
- Espião conta chamada de qualquer lugar: deixe um único caminho possível até ele.
- Parser de formato de arquivo precisa de ao menos uma amostra feita por um codificador de verdade.
- Os limites contam por janela fixa em UTC; `tests/setup-relogio.js` afasta o relógio da virada.
- O que vira texto (o card do painel) se testa depois do esbuild: a suíte roda o fonte cru, produção roda o bundle.
- Cobertura é catraca: os limiares são o que a suíte já cobre.

**Roteiros de navegador** (`npm run verifica`): `SO_CENARIO=<trecho>` roda um cenário, `TUDO=1` mostra o que passou, `VERIFICA_PRINTS=<pasta>` guarda capturas. Mensagem de CSP no console reprova. Como escrever um novo, `docs/VERIFICACAO.md`.

- O Playwright abre o Chromium com proteções desligadas: histórico e botão voltar pedem `ignoreDefaultArgs` (`--disable-ipc-flooding-protection`, `--disable-back-forward-cache`).
- `page.route` não intercepta `<a download>`, e no celular emulado o `innerWidth` cresce com o que vaza: compare com a largura do aparelho.
