# Branches: como uma mudança chega à produção

Cada merge na `main` publica. Por isso o que entra nela entra por PR, com a CI
verde, um assunto por vez: PR pequeno é deploy pequeno, fácil de reverter sozinho.

Não há `develop` nem `staging`. Cada PR já ganha uma prévia com dados próprios, e
o deploy passa por versão sem tráfego, smoke e reversão automática.

## O ciclo

1. **Nasce da `main` atual:** `git fetch origin main && git switch -c fix/123-assunto origin/main`.
   O nome é `feat/`, `fix/`, `docs/`, `chore/` ou `hotfix/`, com o número da issue
   quando há uma. Sessão do Claude Code usa o nome que a plataforma der.
2. **Um assunto só.** Achou outra coisa? Issue nova ou branch novo.
3. **PR em rascunho** desde o primeiro push. Sai do rascunho com a CI verde e a
   área tocada conferida.
4. **PR pronto é PR congelado:** depois disso, commit só para responder à revisão.
5. **Merge commit**, um PR por vez. O branch é apagado sozinho.

## Um merge por vez

1. Traga a `main` para o PR (*Update branch*) e espere a CI verde no commit novo.
   É ele que vai para produção, e a `main` não repete os testes.
2. Mergeie **um**.
3. Espere o `Deploy` terminar verde antes do próximo.

O passo 3 não é zelo. Se o smoke reprovar, a produção volta à versão anterior, mas
a `main` continua com o commit ruim, e o próximo merge o publica de novo. Depois
de uma reversão, nada entra até o `git revert <sha>` num PR próprio.

## PR em cima de PR

Pode, com duas regras: o de cima fica em rascunho até o de baixo entrar, e antes
de mergear o de cima **troque a base dele para a `main`**. Mergeado num branch que
já foi para a `main`, ele aparece como *merged* e nada chega à produção (foi assim
que o Turnstile do login se perdeu, no #20).

Trocar a base não roda a CI de novo, e o CodeQL só analisa PR cuja base é a
`main`. Traga a `main` para o branch depois da troca: é o push que dispara os dois.

## Dependabot

- Não faça commit no branch dele: ele para de manter o PR. Para testar junto com a
  `main`, faça o merge na sua máquina.
- Conflito no `package-lock.json` ele resolve sozinho em um ou dois minutos. Só
  atrasado em relação à `main`, não: use *Update branch* e mergeie em seguida.
- `@dependabot rebase` e `@dependabot recreate` só funcionam escritos pelo dono; no
  comentário de um agente a menção sai neutralizada.
- Atualização que não instala se fecha com o motivo e vira issue.

## Proteção da `main`

Está em [`.github/rulesets/main-protegida.json`](../.github/rulesets/main-protegida.json).
Para reaplicar: Settings → Rules → Rulesets → New ruleset → Import a ruleset.

- Sem apagar, sem force-push, só por PR, só merge commit (`merge_method: "merge"`).
- Exige, no commit mais novo e atualizado com a `main`: `checks`,
  `Invariantes de segurança`, `Dependências` e `Revisão de dependências (PR)`.
  `tests/repositorio.test.js` reprova se um job mudar de nome sem o JSON mudar junto.
- Quem administra pode passar por cima só dentro de um PR, nunca com push direto.
- CodeQL e Workers Builds ficam de fora de propósito: são configurados fora do
  repositório, e um check obrigatório que nunca chega trava tudo.

## Faxina

Um branch pode ser apagado quando o PR dele foi mergeado e nada foi commitado
depois, ou quando o PR foi fechado (os commits ficam em `refs/pull/<N>/head`).
Commit que não está em PR nenhum alguém lê antes de apagar.
