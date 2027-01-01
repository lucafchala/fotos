---
paths:
  - "src/{envio,rota-envio}.js"
  - "src/ui/enviar.js"
  - "scripts/verifica-envio.mjs"
---

# Envio de fotos pelo site

Guia em `docs/ENVIO.md`. Está desligado em produção até existir a credencial OAuth (#320).

- A posição que vale é a que o Google responde (308 com `Range`). Página e Google discordando é 409 com a posição dele.
- Sem estado no servidor: o endereço da sessão volta ao aparelho selado (AES-GCM). Guardar em KV ou Durable Object seria uma escrita por parte.
- A pasta de destino tem de estar na lista que o servidor montou (`pastasDeEnvio`); o id que vem do navegador só escolhe dentro dela.
- Recusa do passe vale para todos os arquivos: a página para e mostra o motivo. Um 401 só zera o passe se o pedido saiu com o passe atual (`passeUsado`), porque com vários em paralelo um atrasado jogava fora o novo.
- A credencial é escrita no Drive do dono: nunca em página, log ou prévia.
- O crédito assinado só vale dentro de pasta de envio e nunca com o nome de um crédito do álbum.
