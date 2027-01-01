# Publicar, voltar atrás e guardar cópia

**Merge na `main` é deploy em produção.**

## O que roda, e quando

| O quê | Quando | Serve para |
| --- | --- | --- |
| `checks` | em cada push de PR | lint, tipos, testes, cobertura, bundle (`npm run confere`) e, se o PR mexe no que o navegador vê, os roteiros (`npm run verifica`) |
| `security` | em cada push de PR e às segundas | dependências com falha conhecida e invariantes de segurança |
| CodeQL | em cada push de PR e na `main` | configurado nas Settings |
| Workers Builds | em cada push de PR | a prévia, com endereço no próprio PR |
| `Deploy` | merge na `main` que muda o que vai ao ar; ou à mão | publica, confere e volta atrás sozinho |
| `Olha a produção` | depois de cada `Deploy` verde | a conferência visual num Chromium |
| `rosto` | quando o site pede; de hora em hora como reserva | indexa os rostos das fotos novas |
| `video-leve`, `Ensaio de carga`, `Prévia permanente` | só à mão | |

Merge que só toca documento, teste, `.claude/` ou `.github/` não publica. Para
publicar assim mesmo: Actions → Deploy → Run workflow.

## Antes do merge

- [ ] CI verde no último commit do PR, já atualizado com a `main`.
- [ ] `VERSAO`, `version` do `package.json` e a seção do `CHANGELOG.md` batem.
- [ ] Na prévia do PR: o que mudou, mais entrar no painel e abrir um projeto.
- [ ] Migração D1 nova: aplicada na prévia com
      `WRANGLER_VERSION=<a do node_modules> node scripts/d1-migrate.mjs fotos-consent-previa migrations`.
      ⚠️ Sem argumentos o script aplica em **produção**.
- [ ] Tag nova em `[[migrations]]` (Durable Object): depois do merge, rode o Deploy à mão
      com `unversioned: true`. O automático recusa, com a mensagem.
- [ ] Mudou o formato de algo guardado: backup baixado antes (abaixo).
- [ ] Lançamento de álbum: o ensaio de carga ([`ENSAIO-DE-CARGA.md`](./ENSAIO-DE-CARGA.md)).

## Depois do merge

O `deploy.yml` repete lint, tipos e testes, aplica as migrações D1, sobe a versão
sem tráfego, promove, roda o smoke em produção e volta atrás se ele reprovar. A
tag e a Release saem só com a versão nova confirmada no `healthz`.

- [ ] `/api/healthz`: `ok: true` e `versaoSite` igual à versão nova.
- [ ] **Olha a produção** verde.

## Voltar atrás

1. Actions → **Deploy** → *Run workflow*.
2. Em `version_id`, o UUID da versão boa (resumo do deploy dela, ou Cloudflare →
   Workers & Pages → fotos → Deployments). Vazio compila o commit atual.
3. `git revert <sha>` num PR, antes de qualquer outro merge.

O que isso **não** desfaz: migrações do D1 (só avançam, e o código antigo ignora
as colunas novas); o que já foi gravado no KV com o formato novo; e a versão dos
Termos que cada pessoa viu no aceite.

## Cópia do registro de consentimento (D1)

O backup do painel (*Ajustes → Baixar backup JSON*) leva os aceites mais recentes,
até 30 mil (1.500 no plano gratuito), e avisa quando veio só parte. A cópia
completa, de qualquer tamanho, é o export:

```bash
npx wrangler d1 export fotos-consent --remote --output=fotos-consent-AAAA-MM-DD.sql
```

Use antes de uma migração, antes de apagar ou recriar o banco, e de tempos em
tempos. Para devolver a um banco vazio:
`npx wrangler d1 execute fotos-consent --remote --file=…`. Num banco com linhas,
restaure o JSON pelo painel: ele só acrescenta o que falta.

**O arquivo tem IP, User-Agent e nome de terceiros.** Guarde só no seu computador,
criptografado, e apague no prazo do registro
([`politica-de-retencao.md`](./legal/politica-de-retencao.md)).

## Cron

`*/5 * * * *`: batimento do Kuma, medição do R2, avisos de fotos novas, releitura
dos álbuns parados, chamada do indexador, fila de fotos sumidas e IndexNow. Às
03:00 UTC, as tarefas do dia: `cron:last`, a cópia dos projetos, as podas e as
faxinas. Às 12:00 UTC (9h em São Paulo), o lembrete dos pedidos de remoção.

## Cloudflare Access (segundo fator do painel)

1. Zero Trust → Access → Applications → Add → Self-hosted.
2. Destino `fotos.lucafchala.com`, caminho `dashboard*`. Só o painel: o resto
   segue público.
3. Política *Allow* para o e-mail do administrador, com One-time PIN.
4. Em janela anônima, `/dashboard` pede o PIN antes da senha.

Pelo `workers.dev` de produção o painel não abre, nem com a senha certa
(`semSegundoFator()`): se o código do Access não chegar, desligue a aplicação no
Zero Trust. **Não ligue o Access no Worker inteiro nem na rota `workers.dev` de
produção:** é por ela que o smoke confere o deploy, e sem ela todo deploy volta
atrás.

Para as prévias há uma segunda aplicação, em `*.preview.fotos.lucafchala.com`. O
endereço `*-fotos.lucafchala.workers.dev` da prévia continua aberto, e o que o
protege é não haver link real de álbum no KV dela.

## Limpar o KV da prévia

Prévia restaurada de um backup guarda os links reais dos álbuns. O namespace dela é
o `e059470a54d34b93a65402bbcd0fa310` (`[[previews.kv_namespaces]]`); o de produção
é outro e **não** se toca.

```bash
npx wrangler kv key list   --namespace-id e059470a54d34b93a65402bbcd0fa310 --remote
npx wrangler kv key delete <chave> --namespace-id e059470a54d34b93a65402bbcd0fa310 --remote
```

## Tirar uma foto do Google com urgência

No pedido de remoção, o painel mostra estes passos com o endereço pronto. Para uma
foto escondida pelo olho, à mão, e **depois** de esconder:

1. Search Console, na propriedade do domínio da foto → **Remoções** → **Nova solicitação**.
2. **"Remover todos os URLs com este prefixo"**: a foto tem um endereço por tamanho.
3. Cole o endereço, com a barra no fim (`<id>` é o da foto no Drive):
   `https://fotos.lucafchala.com/f/<id>/` ou, no álbum da turma,
   `https://entrenos2026.com/f/<id>/`.

Vale por uns 6 meses, tempo para o Google reler a página e ver o 404. Se a busca
ainda mostrar uma foto com o endereço antigo do `lh3.googleusercontent.com`, use a
ferramenta aberta a qualquer site,
[Remover conteúdo desatualizado](https://search.google.com/search-console/remove-outdated-content).
