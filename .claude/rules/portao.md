---
paths:
  - "src/rota-{drive,login,entrada}.js"
  - "src/respostas.js"
  - "src/ui/{event,support}.js"
  - "src/config.js"
---

# Limites por IP, Turnstile e o portão do Drive

- **Um evento inteiro é um IP só.** O público abre o link junto, do Wi-Fi do local ou da escola. Limite por IP tem de caber o maior público que divide um; quem barra robô é o Turnstile com o nonce, não o número. Onde a rajada é legítima usa-se balde de fichas (`takeToken`), que diz em quantos segundos tentar; no login e nos formulários, janela fixa.
- **Repetição automática no cliente tem teto** e respeita o `Retry-After`. Sem teto, um laço de erro fez 27 pedidos em 8 s por celular, justamente no pico.
- **Turnstile tem três respostas** (`checkTurnstile()`): `ok`, `recusado`, `indisponivel`. Formulários e portão falham fechado nas duas últimas. O login segue em `indisponivel`, só com senha, limite e alerta, senão uma queda da Cloudflare trancaria o dono para fora. A verificação vem depois do hash da senha, de propósito.
- **Na página do projeto o Turnstile carrega sob demanda.** Quem precisa dele passa por `comTurnstile()`; olhar `typeof turnstile` com o script ainda chegando cai no caminho de quem tem bloqueador.
- **Sem o Turnstile no navegador** (bloqueador, VPN), álbum restrito pede o nome e vale até 3 álbuns por IP em 24 h; depois, código por e-mail. A conta é a mesma do alerta de varredura (`concessoesSemTurnstile()`). A página decide pelos campos `campo` e `usarEmail`, nunca pela frase.
- **O Resend é uma franquia só para tudo** (100 e-mails por dia): suporte, remoção, alertas e o código do portão. `EMAIL_CODE_DAILY_CAP` existe para o código não calar os outros. Envio novo chama `cotaDeEmail()` depois das próprias travas; alerta ao dono usa a classe `'alerta'`.
- **Sem `SIGNING_SECRET` o nonce e os tokens de formulário desligam em silêncio**, de propósito; quem acusa é o `/api/healthz`.
- A caixa da capa tem proporção reservada. Sem ela a página nasce com altura 0 e pula quando a foto chega.
- Antes de um evento grande: `npm run verifica -- evento`.
