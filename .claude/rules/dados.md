---
paths:
  - "src/projetos.js"
  - "src/sessao.js"
  - "src/degradacao.js"
  - "src/contadores.js"
  - "src/gravacao.js"
  - "src/counters.js"
  - "src/backup.js"
  - "src/copia-diaria.js"
  - "src/rota-projetos.js"
  - "src/rota-contas.js"
  - "src/rota-galeria-dono.js"
  - "src/pedidos.js"
  - "src/config.js"
  - "migrations/**"
---

# KV, Durable Objects e D1

## Gravar a lista de projetos

`events` é um texto só no KV. `saveEvents()` lança `MudouNoMeio` quando outra gravação passou na frente, e o roteador refaz o pedido do começo (`insiste`, `src/index.js`). Numa rota que muda projeto:

- altere a lista que `getEvents(env, true)` devolveu e grave essa mesma (ou passe `{ base }`): é por ela que se sabe de que versão a mudança partiu;
- e-mail, linha no D1 e outras chaves vêm **depois** de `saveEvents()`, porque o pedido pode rodar duas vezes. O que tem de vir antes vai em `{ antes }`;
- um `catch` em volta de `saveEvents()` devolve `MudouNoMeio` para cima;
- a rota passa por `insiste` (`tests/gravacao.test.js` reprova a que faltar).

**Campo novo do projeto** entra em `DEFAULT_EVENT` (`src/config.js`); sem isso um PUT parcial o apaga. Precisa também de limpeza no PUT e de limite no restore.

## KV

- **Uma escrita por segundo na mesma chave**; a segunda volta 429. Duas gravações coladas vão em chaves separadas ou esperam (`regravaPedido()`).
- **Leitura tem cache:** 30 s na Cloudflare para o que o público lê (60 s no resto) e mais 30 s por isolate em `getEvents()`. Uma mudança do painel chega em até 1 minuto, e é isso que o aviso de salvar promete. Entre testes do mesmo arquivo o cache vaza; `/api/healthz` força a releitura.
- **Escrita recusada é exceção**, não valor de retorno. O limite de uso deixa passar quando só a contagem falha, de propósito (`SECURITY.md`).
- **Leitura fora do ar:** `getEvents()` serve o cache vencido, depois a cópia na Cache API, e só então lança. Devolver `[]` viraria "o site não tem projeto nenhum" com tudo verde.
- No Workers Paid estourar a franquia não para o site: cobra. Escrita e `list` em caminho público se contam por visitante (`docs/CUSTO.md`).

## Durable Objects

- **I/O externo abre o portão de entrada do objeto.** Só operação de armazenamento serializa; com uma leitura de KV no meio do incremento, 100 chamadas simultâneas viraram 3. Por isso o assentamento roda no construtor, em `blockConcurrencyWhile()`.
- `reset()` grava `0` em vez de apagar: objeto vazio é igual a objeto novo, e o assentamento ressuscitaria a contagem antiga do KV.
- `NaN` é `typeof 'number'`, e um `NaN` gravado envenena o contador para sempre (`toCount`).
- Migração de objeto (tag nova em `[[migrations]]`) não sobe por `versions upload` (erro 10211): deploy manual com `unversioned: true`.

## D1

- Migração nova: `migrations/000N_*.sql`. O deploy a aplica em produção; na prévia é à mão (`node scripts/d1-migrate.mjs fotos-consent-previa migrations`).
- `LIKE` com padrão de mais de 50 bytes é recusado (`instr` não), e uma linha vai até 2 MB.
- O backup do painel tem teto de aceites (`CONSENT_BACKUP_MAX_LINHAS_PAGO`); o registro inteiro sai por `npx wrangler d1 export fotos-consent --remote --output=…`.

## Em todo handler

- Corpo JSON entra por `readJsonBody()`: `null`, `42` e `[]` são JSON válido, e a primeira leitura de campo viraria 500 e e-mail de alerta.
- `NaN < 1` e `NaN > 12` são falsas: confira com `Number.isInteger()` antes da faixa.
- Host se compara com `new URL(x).host`, nunca por `startsWith`.
- `Date.now()` não anda durante execução síncrona: só dá para cronometrar o que passa por I/O.
