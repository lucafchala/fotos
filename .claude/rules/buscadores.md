---
paths:
  - "src/{sitemap,indexnow,rota-dominio}.js"
  - "src/ui/{gallery,galeria-indice,about,gear}.js"
---

# Google, sitemaps e robôs de IA

- Tudo que é público é indexável, inclusive para treino de IA (decisão do dono). Família, privado, oculto e "em breve" ficam fora de sitemap e IndexNow: a regra é `galeriaIndexavel()`, a mesma na página e no sitemap.
- Cada grupo do `robots.txt` repete os `Disallow`: robô com grupo próprio ignora o `*`, e sem a linha baixaria originais (`tests/healthz.test.js`). A `/api/` fica aberta de propósito, porque o Google precisa dela para montar a galeria.
- Página pública nova entra em `paginasDoSitemap()`, e com isso no IndexNow. Ele avisa por página: foto oculta não gera aviso, e para tirar uma foto do Google com urgência o caminho é Search Console → Remoções.
- Drive fora no meio da conta: nada é avisado como retirado.
- Álbum com domínio próprio usa o endereço de lá (`enderecoDoAlbum`, `enderecoDoEvento`); o antigo responde 301.
- O nome do dono só assina o que é dele (`projetoDoAutorPadrao()`).
