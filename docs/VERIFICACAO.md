# Verificação: dirigir o site de verdade

`npm run confere` prova que as funções fazem o que as funções fazem. Com a suíte
inteira verde, um nonce na CSP já matou 63 botões de uma vez, e a galeria já saiu
ilegível sem JavaScript. O que o navegador vê se confere no navegador.

## Os comandos

| Comando | O que prova |
| --- | --- |
| `npm run confere` | lint, tipos, as duas suítes, cobertura e bundle (1 min) |
| `npm run verifica` | o site num Chromium, celular e computador (3 min); `-- painel envio` roda só esses |
| `npm run dev` + `npm run smoke:local` | o smoke que decide a reversão em produção |
| `npm run dev` + `npm run verifica:navegador` | toda página do sitemap, contra o `wrangler dev` com projetos semeados |
| `npm run verifica:novidades` | câmera, controle de acesso, validade, lançamento, ZIP; fora da CI |
| `npm run olha:producao` | a produção no Chromium; roda sozinho depois de cada deploy |

As suítes são duas. `unit` roda no Node, com dublês: rápida, para lógica e rotas.
`workers` roda dentro do workerd, com KV, D1 e Durable Objects de verdade: o que a
plataforma garante (atomicidade, persistência) só ela prova. Um teste de contador
atômico passava na primeira e, no workerd, 100 somas simultâneas deram 3.

## O que cada roteiro cobre

O cabeçalho de `scripts/verifica-<nome>.mjs` diz por extenso.

| Roteiro | Mexeu em |
| --- | --- |
| `galeria` | a galeria: grade por aparelho, zoom, visor, downloads, vídeos, favoritas, pedir remoção |
| `celular` | o álbum e o evento em 5 telas: vazamento, alvo de 44 px, letra, zoom do iPhone, navegador de app |
| `evento` | a página do projeto: portão do Drive, 429, código por e-mail, Turnstile barrado, capas |
| `painel` | o painel logado, do login à troca de senha, e o que ele grava no KV |
| `envio` | "Mandar suas fotos": partes, rede caindo, retomada, duplicata |
| `retro` | a retrospectiva: o tocador, a música e o vídeo |
| `mosaico` | o mosaico da turma: montar, publicar, zoom, "Me achar", foto oculta |
| `previa` | a faixa e o menu "Testes" da prévia de PR |

Variáveis: `SO_CENARIO=<trecho>` roda um cenário, `TUDO=1` mostra o que passou e
`VERIFICA_PRINTS=<pasta>` (`CAPTURAS`, no `celular`) guarda capturas. Olhe-as: o
roteiro prova comportamento, não aparência.

## Um roteiro seu

Para uma mudança que nenhum deles cobre, suba o Worker de verdade e dirija:

```js
// node --import ./scripts/node-com-workers.mjs meu-roteiro.mjs
import { abreNavegador, roteiro } from './scripts/roteiro.mjs';
import { sobeWorker, entraNoPainel } from './scripts/worker-local.mjs';

const { registra, cenario, fim } = roteiro(import.meta.url);
const w = await sobeWorker({ kv: { events: JSON.stringify([/* projetos */]) } });
const navegador = await abreNavegador();   // o Chromium da máquina, sem saída para a internet

await cenario('o painel abre', async () => {
  const page = await navegador.newPage();
  await entraNoPainel(page, w.url);
  registra(await page.getByText('Novo projeto').first().isVisible(), 'há o botão de projeto novo');
});
await navegador.close();
await w.fecha();
fim();
```

`sobeWorker()` roda o `src/index.js` sem mudar uma linha, com KV e Durable Objects
em memória, Turnstile e Resend interceptados, e qualquer outro host respondendo
599. Devolve `url`, `kv`, `escritas` (o que foi gravado), `emails` e `fecha()`; `externo`
simula o Google e a AWS. A skill `/verify` tem os detalhes.

- `vigiaCsp(page, mensagens)` de `scripts/vigia-csp.mjs`: qualquer mensagem de CSP no
  console é falha.
- `verificaAxe(page, registra, nome)` de `scripts/axe.mjs`: acessibilidade da página
  como ela está naquele instante. Acha uns 30 a 40% dos problemas; leitor de tela
  continua à mão.

## O que já enganou um roteiro

- **`isVisible()` quer dizer "tem caixa".** O campo escondido que pega robô fica em
  `x=-9999` e é "visível".
- **`textContent` traz o corpo dos `<script>`.** Procurar um atributo na página acusa
  código.
- **`waitForSelector('#x:not(.open)')` nunca resolve** se o fechado é `display:none`:
  use `{ state: 'hidden' }`.
- **No celular emulado o `innerWidth` cresce com o que vaza.** Compare com a largura
  do aparelho.
- **`page.route` não intercepta `<a download>`.** Confira o endereço; o nome do
  arquivo é da suíte.
- **Trocar o user agent não tira as APIs.** Navegador de app não tem `PushManager`
  nem `Notification`: apague-os com `addInitScript`.
- **O Playwright desliga proteções do navegador**, e o defeito que só aparece com
  elas passa. Roteiro que mexa com histórico ou com a volta liga a dele com
  `ignoreDefaultArgs`: `--disable-ipc-flooding-protection` (200 trocas de endereço em
  10 s) e `--disable-back-forward-cache`.
- **Uma checagem de ausência passa com o vigia cego.** Prove antes que ele enxerga,
  como a página-canário da CSP faz.

## Falando direto com as rotas

Toda escrita exige `Sec-Fetch-Site: same-origin`; a checagem vem antes das rotas.

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST http://localhost:8787/api/events \
  -H 'Sec-Fetch-Site: cross-site' -H 'Content-Type: application/json' -d '{}'   # 403

# Login: o token do Turnstile é obrigatório quando há segredo; sem ele, ?error=ts
curl -s -i -X POST http://localhost:8787/dashboard/login \
  -H 'Content-Type: application/x-www-form-urlencoded' -H 'Sec-Fetch-Site: same-origin' \
  -d 'password=<senha>' -d 'cf-turnstile-response=teste' | grep -i set-cookie
```

Os limites contam por IP: o login aceita 10 por janela de 10 minutos, e o smoke
gasta um a cada execução.

## Antes de dar por pronto

- O teste novo **falha com o defeito de volta**, reintroduzido como ele aconteceria
  (ordem, momento, ambiente), e falha pelo motivo certo.
- **Promessa na tela ou opção do painel** ("tira do Google", "só para aprovados"):
  liste todas as rotas que a frase cobre e confira cada uma, ligada e desligada.
- **O que escreve fora do site** (Drive, e-mail, AWS) tem trava de ambiente no
  código, com um teste "credencial completa na prévia = desligado".
- Diga no PR o que não deu para provar daqui: iPhone de verdade, Google de verdade,
  produção.
