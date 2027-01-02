# fotos

Galeria do fotógrafo Luca F. Chala (`fotos.lucafchala.com`) e o álbum da Turma 2026 (`entrenos2026.com`), num Cloudflare Worker só. JavaScript em módulos ES, sem framework e sem TypeScript. As páginas são funções que devolvem HTML (`src/ui/`). O Worker não importa pacote do npm; no navegador, o que é trabalho de especialista vem de biblioteca pronta: o PhotoSwipe, em `vendor/`, e as de `dependencies`, montadas por `src/navegador/`. Os dados moram em KV, D1, Durable Objects e R2; as fotos vêm do Google Drive. Código, textos e commits em português.

## Comandos

| Comando | Para quê |
| --- | --- |
| `npm run mapa -- <termo>` | achar onde está cada coisa: o arquivo e o que ele é |
| `npm run confere` | lint, tipos, testes, cobertura e bundle, em cerca de 1 min. É o check `checks` da CI |
| `npm run verifica -- galeria painel` | dirigir o site de verdade num Chromium: `galeria`, `painel`, `celular`, `evento`, `envio`, `retro`, `mosaico`, `previa`. Sem nome, todos, em uns 3 min; é o outro job da CI |
| `npx vitest run --project unit tests/drive-gate.test.js` | um arquivo de teste |
| `npm run build:min` | depois de mexer no script da galeria (`src/ui/galeria*.js`, `subida.js`, `apresentacao.js`), do painel (`src/ui/painel-*.js`) ou em `src/navegador/` |
| `npm run build:lucide` | depois de usar um ícone novo: `icone('nome')`, de `src/ui/icone.js`, com o nome do [site da Lucide](https://lucide.dev/icons) |
| `npm run build:legal` | depois de mexer em `docs/legal/` ou no `SECURITY.md` |

## O que o código não conta

- **Merge na `main` é deploy em produção, e quem mergeia é o dono.** A sessão entrega o PR verde e diz o que não deu para verificar.
- **A suíte já passou verde com a interface inteira quebrada.** O que o navegador vê se confere no navegador.
- **O repositório e os logs do Actions são públicos.** Segredo, nome de aluno, álbum ainda não lançado e id de foto ficam fora de código, teste, log e PR.
- **Alguns gastos são em dinheiro:** foto indexada e busca pelo rosto (Amazon), e-mail (100 por dia para tudo), escrita por visitante. Ver [`docs/CUSTO.md`](./docs/CUSTO.md).
- **Mudança em `.github/workflows/` precisa do ok do dono.**
- **Uma regra escrita em dois lugares é corrigida num só.** Extraia a função; se a cópia for inevitável (código que vai ao navegador como texto), um teste executa as duas.
- `status.lucafchala.com`, em outro repositório, lê o `/api/healthz` (`docs/healthz-contrato.json`), o `/api/resumo` e o cadeado dos eventos fechados. Mudou um desses, diga no PR.

## Por área

As armadilhas de cada área estão em `.claude/rules/`. O Claude Code carrega a certa sozinho quando abre um arquivo dela; noutro agente, leia antes de mexer.

| Área | Regras | Guia |
| --- | --- | --- |
| Páginas, scripts, CSP, celular | [`paginas`](./.claude/rules/paginas.md) | |
| KV, D1, Durable Objects, projeto | [`dados`](./.claude/rules/dados.md) | [`REFERENCIA`](./docs/REFERENCIA.md) |
| Galeria, Drive, fotos, downloads | [`galeria`](./.claude/rules/galeria.md) | [`ALBUM`](./docs/ALBUM.md) |
| Quem vê o quê | [`acesso`](./.claude/rules/acesso.md) | [`ALBUM`](./docs/ALBUM.md) |
| Portão do Drive, limites, Turnstile, e-mail | [`portao`](./.claude/rules/portao.md) | |
| Remoção, foto oculta, dados pessoais | [`remocao`](./.claude/rules/remocao.md) | |
| Busca pelo rosto, indexador | [`rosto`](./.claude/rules/rosto.md) | [`ROSTO`](./docs/ROSTO.md) |
| Painel | [`painel`](./.claude/rules/painel.md) | [`PAINEL`](./docs/PAINEL.md) |
| Envio pelo site | [`envio`](./.claude/rules/envio.md) | [`ENVIO`](./docs/ENVIO.md) |
| Google, sitemaps, IA | [`buscadores`](./.claude/rules/buscadores.md) | |
| Prévia de PR | [`previa`](./.claude/rules/previa.md) | |
| Deploy e workflows | [`deploy`](./.claude/rules/deploy.md) | [`RELEASE`](./docs/RELEASE.md), [`BRANCHES`](./docs/BRANCHES.md) |
| Testes e roteiros | [`testes`](./.claude/rules/testes.md) | [`VERIFICACAO`](./docs/VERIFICACAO.md) |
| Documentos legais | [`legal`](./.claude/rules/legal.md) | |

`docs/REFERENCIA.md` e `docs/PAINEL.md` são longos: procure a seção (`grep -n '^##'`) em vez de ler inteiro.

## Entregar

- Branch a partir da `main`; commit e PR dizem o porquê.
- Quem usa o site vai notar? `VERSAO` (`src/config.js`) e `version` (`package.json`) sobem juntos, com uma seção no topo do `CHANGELOG.md`; versão maior ou menor muda também o `README.md`. O critério está no comentário de `VERSAO`.
- Um documento muda quando o que ele diz deixou de ser verdade. O relato do que foi feito fica no commit.
- O que ficou para depois vira issue.
