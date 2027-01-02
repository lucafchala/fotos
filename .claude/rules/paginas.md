---
paths:
  - "src/ui/**/*.js"
  - "src/navegador/**"
  - "src/security.js"
---

# Páginas e scripts no navegador

- **Só roda script com o nonce do pedido.** `<script>` sem `nonce="${nonce}"`, `onclick="…"` e `javascript:` não executam; a página responde 200, o botão fica mudo e nenhum teste de unidade acusa. Evento é delegado (`data-onclick`, `data-action`, `data-acao`). Com nonce na política o navegador ignora `'unsafe-inline'` no `script-src`. No `style-src` é o contrário: ali vale `'unsafe-inline'`, e um nonce desligaria todo `style="…"`.
- **O script mora em template string.** Crase num comentário fecha a string e derruba o módulo inteiro. No `SCRIPT` de `galeria-js.js` também não cabem `${}` nem barra invertida.
- **Mexeu no script da galeria (`galeria*.js`, `subida.js`, `apresentacao.js`), do painel (`painel-*.js`) ou em `src/navegador/`: `npm run build:min`.** O texto vai para `publico/`, que a Cloudflare serve sem o Worker (com as fontes e o PhotoSwipe, `scripts/publico.mjs`) e que não vai para o repositório; no Worker entra só o endereço (`src/content/min.js`, `SCRIPTS`). Os fontes (`galeria-js*.js`, `painel-js*.js`) existem para o build e para os testes, e importar um deles numa página o põe no pacote. Esquecido o build, a página pede um arquivo que não existe; `tests/script-min.test.js` reprova os dois. Teste que pede um desses endereços passa antes por `servePublico()`, como em produção. Teste que lê o script usa o texto legível (`GALERIA_JS.texto`, `tests/helpers/painel-inline.js`), nunca o HTML.
- **`src/navegador/` é código de navegador em módulos de verdade** (crase, `import` e barra invertida à vontade), com as bibliotecas do npm que ele usa. O build junta cada entrada num arquivo só (`MODULOS`, em `scripts/build-min.mjs`), que a página busca quando precisa, por `SCRIPTS.<nome>.path`, e que se apresenta em `window.fotos…`. Peça nova e grande nasce aqui, e não em template string. Os tipos são os do DOM (`tsconfig.navegador.json`).
- **Biblioteca nova:** em `dependencies`, com a versão exata, importada só por `src/navegador/`; a licença vai no fim do arquivo servido. Meça o peso e busque só no toque. Trocar peça feita em casa por uma dessas é bem-vindo; mudança que o visitante nota, o dono aprova antes.
- **Ícone é da Lucide**, por `icone('nome')` (`src/ui/icone.js`; em botão do PhotoSwipe, `iconeNoVisor`; em fundo de CSS, `iconeEmCss`), e um novo pede `npm run build:lucide`. À mão, só as marcas.
- **Os scripts passam por lint e tsc como saem da página** (`tests/scripts-embutidos.test.js`). Propriedade nova e legítima entra nas listas de `tests/helpers/scripts-embutidos.d.ts`; um `any` geral deixaria passar `classList.contians`.
- **`display:` numa classe vence o atributo `hidden`.** Componente em `a` ou `button` com `display` leva o próprio `[hidden]{display:none}`.
- **Celular:** um bloco mais largo que a tela afasta a página toda (coluna `1fr` com campo de texto é a receita; `minmax(0,1fr)` e `min-width:0` resolvem). Campo com letra menor que 16 px dá zoom no iPhone. Alvo de toque de 44 px, contraste AA, `prefers-reduced-motion`.
- **No papel a paleta é a clara:** `@media print, (prefers-color-scheme: light)` nas páginas de texto, `PAPEL_DO_ALBUM` nas do álbum (`tests/papel.test.js`).
- **O Safari apaga o que o site guardou no aparelho depois de 7 dias sem visita.** O que a pessoa não pode perder precisa de aviso e de saída (`SOMEM_EM_7`, nas favoritas).
- **Quem comprime o HTML é o Worker** (`htmlSemTransformacao()`, `src/security.js`): a página sai com `no-transform` para a Cloudflare não injetar o script dela, e por isso ela também não comprime. O que o navegador aceita está em `cf.clientAcceptEncoding`, não no `Accept-Encoding`.
- **Página buscada antes do clique** (`regrasDeBuscaHTML`, `src/html.js`): "prefetch" no álbum; no fotos, o preparo ("prerender") no toque, porque a Cloudflare recusa o outro (#483). Link que o script intercepta não pode entrar na regra: a foto da grade (`?foto=`) baixava a galeria inteira a cada toque, e o "Ver as fotos" do projeto abriria a galeria antes do aceite. A visita conta quando a página abre (`src/busca-antecipada.js`). O Playwright desliga o preparo; para vê-lo, ligue o CDP na aba, e não na página.
- **Navegador de dentro de app** (Instagram): a faixa de `navegador-embutido.js` só aparece para botão de download que case com a lista de gatilhos dela. Teste sem `PushManager` e `Notification`; trocar só o user agent esconde o defeito.
- Mudança aqui se confere no navegador: `npm run verifica -- galeria` (ou `painel`, `celular`, `evento`, `envio`).
