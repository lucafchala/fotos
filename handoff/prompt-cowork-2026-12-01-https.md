# Prompt do Cowork: entrenos2026.com sempre em https (01/12/2026)

O dono autorizou em 01/12/2026 esta mudança, e só esta, na Cloudflare.

## Contexto

`http://entrenos2026.com/` (sem o "s") abre a página normalmente, com resposta 200. O certo é redirecionar para `https://` com um 301, como `http://fotos.lucafchala.com` já faz. O site já manda HSTS, então quem já visitou em https não é afetado. O problema é só o primeiro acesso por um link `http://` (digitado, de QR antigo, de WhatsApp).

## O que fazer

1. Entre no painel da Cloudflare (dash.cloudflare.com) e abra a zona **lucafchala.com**. Vá em **SSL/TLS → Edge Certificates** e anote como está **Always Use HTTPS**. Deve estar ligado: é a referência.
2. Volte e abra a zona **entrenos2026.com**.
3. Em **SSL/TLS → Overview**, anote o modo de criptografia (Full, Full (strict), Flexible...). **Não mude.** Se estiver em **Flexible**, pare e me avise antes de seguir.
4. Em **SSL/TLS → Edge Certificates**, ligue **Always Use HTTPS** (On).
5. Não mexa em mais nada: nem DNS, nem HSTS, nem regras, nem Workers, nem Access, nem segurança.

## Como conferir (em aba anônima)

- `http://entrenos2026.com/` deve ir para `https://entrenos2026.com/` e mostrar a página "em breve" de sempre.
- `http://www.entrenos2026.com/` deve ir para a versão https, sem erro.
- `https://entrenos2026.com/` continua abrindo normal, sem loop de redirecionamento ("too many redirects").
- `http://fotos.lucafchala.com/` continua indo para https, como antes.

Se der loop de redirecionamento ou erro, **desligue o Always Use HTTPS de novo** na zona entrenos2026.com. Depois me conte o que apareceu.

## Me responda

- O valor de Always Use HTTPS na zona lucafchala.com (passo 1).
- O modo de criptografia da zona entrenos2026.com (passo 3).
- O que mudou.
- O resultado de cada uma das 4 conferências.
