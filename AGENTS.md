# AGENTS.md

Leia [`RETOMADA.md`](./RETOMADA.md) e depois [`llms.md`](./llms.md): o projeto, as armadilhas e as ferramentas estão lá, e este arquivo não os repete.
Regras que nunca mudam: sem framework nem biblioteca nova (a única servida é o PhotoSwipe, em `vendor/`), `npm run build:min` depois de mexer em `src/ui/galeria*.js` ou `dashboard.js`, `nonce` em todo `<script>`, nada de `on*` inline, contraste AA, alvos de 44 px, `prefers-reduced-motion`.
Não faça merge de PR (merge é deploy), não mexa em `.github/workflows/*` sem ok do dono e nunca imprima o valor de um segredo.
