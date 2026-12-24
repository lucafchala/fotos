# Documentação de conformidade — LGPD

> Redigido com auxílio de IA, sem revisão jurídica — decisão do responsável
> (29/10/2026). Os documentos refletem o que o sistema faz de fato (foram
> escritos lendo o código, não presumindo o que ele deveria fazer).

## O que é cada arquivo

| Arquivo | O que é | Base legal |
| --- | --- | --- |
| [`ROPA.md`](./ROPA.md) | Registro das operações de tratamento — o inventário: cada dado, de onde vem, por quê, por quanto tempo, para onde vai | Art. 37 |
| [`RIPD.md`](./RIPD.md) | Relatório de Impacto à Proteção de Dados Pessoais (DPIA) — riscos e salvaguardas, com ênfase em crianças e adolescentes | Art. 5º XVII, art. 38 |
| [`LIA.md`](./LIA.md) | Teste de Legítimo Interesse — a análise que sustenta a publicação das fotos de quem não deu aceite | Art. 7º IX, art. 10 |
| [`transferencia-internacional.md`](./transferencia-internacional.md) | Os fornecedores são todos sediados fora do Brasil (a Amazon processa em São Paulo); este é o mapeamento de cada transferência | Art. 33 |
| [`politica-de-retencao.md`](./politica-de-retencao.md) | Prazo de cada categoria, o mecanismo que apaga, e como verificar que apagou mesmo | Art. 15, 16 |
| [`direitos-do-titular.md`](./direitos-do-titular.md) | Procedimento de atendimento: canais, prazos, como confirmar identidade, o que responder | Art. 18 |
| [`plano-resposta-incidentes.md`](./plano-resposta-incidentes.md) | O que fazer nas primeiras horas, critério de comunicação à ANPD e aos titulares, modelos prontos | Art. 48; Res. CD/ANPD nº 15/2024 |
| [`politica-seguranca-informacao.md`](./politica-seguranca-informacao.md) | As medidas técnicas e administrativas que o art. 46 exige que existam — e a evidência de cada uma no código | Art. 46, 47, 49 |
| [`termo-autorizacao-uso-imagem.md`](./termo-autorizacao-uso-imagem.md) | Modelos para assinatura: adulto, responsável por menor, e instituição contratante | Art. 7º I, art. 14; CC art. 20 |
| [`avaliacao-eca-digital.md`](./avaliacao-eca-digital.md) | O que o ECA Digital pede, o que vale para este site e como ele está | Lei nº 15.211/2025; Decreto nº 12.880/2026 |
| [`checklist-conformidade.md`](./checklist-conformidade.md) | Estado item a item: o que está pronto, o que falta e o que foi decidido pelo responsável | — |

## Estes arquivos são publicados no site

Os documentos desta pasta (menos este `README.md` e o checklist) e o
`SECURITY.md` da raiz têm **página própria** em `https://fotos.lucafchala.com/legal/<slug>`, listada na
[Central de Transparência](https://fotos.lucafchala.com/legal). O visitante lê
tudo sem sair do site — nenhum link manda ninguém para o repositório.

> ### ⚠️ Depois de editar qualquer arquivo aqui
>
> ```bash
> npm run build:legal   # regenera src/content/legal-docs.js
> ```
>
> E commite o resultado. A CI regenera e compara: **esquecer derruba o build**,
> de propósito — sem isso a página publicada mostraria um texto diferente do
> documento oficial, que é a divergência mais grave possível justamente aqui.
>
> Para **acrescentar** um documento, adicione-o à lista `DOCS` em
> `scripts/build-legal-docs.mjs` (slug, título, resumo, etiqueta). É de lá que
> saem o card da Central, a rota e a entrada no sitemap — uma lista só.

### O que o renderizador faz com os links daqui

O texto é renderizado por `src/ui/markdown.js`, que reescreve os links:

- `./OUTRO.md` e `../../SECURITY.md` → viram a rota do documento no site;
- `https://fotos.lucafchala.com/x` → vira `/x`;
- `https://` externo → mantido, abrindo em nova aba;
- **qualquer link para o `github.com`** → **rebaixado a texto puro**;
- caminho de arquivo do repositório que não é publicado (`./TODO.md`,
  `../../LEGAL.md`, `../../src/...`) → também vira texto puro.

Ou seja: pode citar um arquivo do repo no texto à vontade — ele aparece como
texto, nunca como link morto. Mas **um link entre dois documentos desta pasta
funciona**, e é a forma preferida de referenciar.

Markdown suportado: títulos, parágrafos, listas, tabelas, blocos de código,
citações (inclusive com título/tabela dentro), negrito, itálico, código inline
e links. HTML cru no markdown é **escapado**, não interpretado.

O resumo executivo continua em
[`../../LEGAL.md`](../../LEGAL.md); as decisões do responsável estão
listadas lá e referenciadas aqui.

## Porte do agente de tratamento

O controlador é **pessoa natural** que trata dados em atividade profissional de
pequeno porte. A **Resolução CD/ANPD nº 2/2022** cria um regime simplificado
para "agentes de tratamento de pequeno porte", que — se aplicável — flexibiliza
a forma (não a existência) de várias obrigações: registro simplificado,
indicação de encarregado facultativa desde que haja canal de comunicação
divulgado, e prazos dobrados para atendimento.

Estes documentos foram escritos **no formato completo**, sem invocar a
simplificação. A razão é prática: reconstruir o que não foi feito dá mais
trabalho do que manter o que existe.

**Decisão do responsável (29/10/2026):** mantém-se o enquadramento de agente
de tratamento de pequeno porte (Res. CD/ANPD nº 2/2022), que dispensa o ato
formal de nomeação do encarregado — o canal divulgado cumpre o papel — e os
documentos seguem no formato completo.

## Como manter isto vivo

Documento de conformidade desatualizado é pior que nenhum: ele descreve
controles que não existem mais e cria uma expectativa que a operação não cumpre.

Reveja **quando**:

- entrar ou sair um operador (Google, Cloudflare, Resend, AWS, GitHub…) → `ROPA`, `transferencia-internacional`;
- mudar um prazo de retenção no código (`CONSENT_RETENTION_DAYS` em `src/consentimento.js`, `REMOVAL_RETENTION_DAYS` em `src/rota-pedidos.js`) → `politica-de-retencao`;
- mudar o texto dos Termos (`src/ui/terms.js` + `TERMS_VERSION`) → `LIA`, `termo-autorizacao-uso-imagem`;
- mudar um campo coletado no gate do Drive (`CONSENT_COLS` em `src/consentimento.js`) → `ROPA`, `RIPD`;
- o site ganhar conta de visitante, conversa, comentário, anúncio ou venda → `avaliacao-eca-digital`;
- ocorrer um incidente → `plano-resposta-incidentes` (a lição aprendida volta para o plano).

E de todo modo **uma vez por ano**, mesmo sem mudança — a revisão anual é o que
detecta a divergência que ninguém percebeu no caminho.
