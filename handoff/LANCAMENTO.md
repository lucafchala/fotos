# Roteiro do lançamento do Entre Nós (atualizado em 08/12/2026)

**O álbum lança sozinho em 08/12/2026 às 22h** (Brasília; 09/12 01:00 UTC).
Horário confirmado pelo dono em 07/12, à noite. A data está no painel
("Lançamento marcado", `lancarEm` = `2026-12-09T01:00:00.000Z`). Às 22h00 em
ponto o site inteiro passa a tratar o álbum como lançado (fora do "Em breve",
visível, fixado): a troca é na LEITURA (`comLancamentos`, aplicada em todo
`getEvents`, inclusive nas cópias de emergência), não depende do cron. Ela só
vira gravação no KV na próxima vez que o painel salvar. Ninguém precisa clicar
em "Lançar agora". NÃO mexa em `lancarEm` nem em "Mostrar contagem".

> O roteiro de 03/12 dizia 09/12 às 16h. A data foi trocada no painel depois
> de 05/12 e o dono confirmou as 22h de 08/12. Qualquer "16h" que sobrar em
> prompt antigo está errado.

## Decisões em vigor

- **Busca pelo rosto LIGADA desde o primeiro dia** (decisão do dono em
  29/11). Não desmarque. O aviso da turma já foi mandado em 14/11.
- **Envio pelo Drive no lançamento** (confirmado pelo dono em 07/12). O envio
  pelo site fica desligado (#320); a mensagem da turma abaixo usa o caminho
  do Drive.
- **Nenhum merge na `main` até o lançamento passar.** Merge é deploy, e logo
  depois de um deploy o cache está frio: no ensaio de 05/12, a taxa 2 rodada
  minutos depois do deploy da 6.1.13 deu p95 de 1,88 s nas páginas (meta
  1,5 s). Ficam para depois: os PRs do Dependabot (#407, #408) e este #399.
- **Revelação antes do lançamento (6.1.10):** com "Destaque máximo no site"
  e "Mostrar contagem" ligados, a faixa azul com o relógio já aparece em
  todas as páginas do fotos.lucafchala.com e nos outros sites
  (/destaque.js), levando ao entrenos2026.com (a página "Em breve" com a
  contagem). Às 22h a faixa vira "o álbum está no ar" sozinha, no navegador,
  e o álbum abre no mesmo instante. Quem estiver com o "Em breve" aberto é
  recarregado sozinho quando o relógio zera. O popup só aparece depois do
  lançamento.
- O dono **não tem iPhone**: o iOS foi conferido por simulação; se quiser
  o teste real, alguém da turma.

## Conferido em 08/12, ~02h UTC (sessão Claude, contra produção)

| Item | Situação |
| --- | --- |
| Produção | 6.1.13 (`d320521`, deploy de 05/12, smoke 56 de 56). Healthz `ok`, `selftest.problems` vazio, Drive 35/35 |
| Destaque e contagem | `/api/destaque`: `ativo: true`, `ate` = `2026-12-09T01:00:00.000Z`, "8 de dezembro, às 22h". A home e o entrenos2026.com dizem a mesma hora |
| Ensaio de carga (05/12) | Taxa 17 com o cache aquecido: verde (miniaturas p95 416 ms, páginas p95 84 ms, 0 erro). Taxa 2 com o cache frio, logo depois do deploy: vermelha (páginas p95 1,88 s). Por isso o congelamento acima |
| Indexador de rostos | Em laço desde 02/12 (`rosto.yml`); as execuções por `workflow_dispatch` estão verdes. As agendadas aparecem como "cancelled" e isso é o esperado (#349 resolvido na prática) |
| R2 e pré-cópia | 109,6 GB de 200. Pré-cópia completa: 6.334 originais do álbum no R2 |
| http → https | 301 no entrenos2026.com e no www (#382 resolvido) |
| Faixa nos outros sites | lucafchala.com, paste e url incluem o /destaque.js. O dash pede login: não conferido |
| Dependências | Sem exceção com prazo (`ADIADOS` vazio, cross-spawn 7.1.2 desde #394): o prazo de 08/12 não existe mais |
| status#67 (monitor do entrenos2026.com) | Rascunho, sem conflito, checks verdes. O dono autorizou o merge pela sessão depois da conferência das 22h02 |
| Ensaio do lançamento (08/12, ~02h UTC) | O `src/` da main (6.1.13) rodando no processo, com o relógio de verdade e o lançamento marcado para 90 s depois, pedido pelos domínios certos como visitante. Na hora, SEM cron: entrenos2026.com virou o álbum, `/api/destaque` perdeu o `ate`, a home e /dia-do-gala trocaram a contagem pela faixa, /galeria/entrenos2026 passou de 404 a 200, e um Chromium com o "Em breve" aberto recarregou sozinho para o álbum, sem erro de JS nem de CSP. O cron não grava nada (é o desenho, ver o topo) |
| `confere-lancamento.mjs` contra produção, fase "antes" | 10 de 10 (celular e computador) |

## No dia 08/12, na ordem

O dono está na formatura e não acompanha. **A sessão Claude (na nuvem) faz
as conferências sozinha, por mensagens agendadas para ela mesma.** O Cowork
não é necessário; o prompt abaixo fica como conferência extra opcional.

1. **21h30, sessão Claude:** `node handoff/confere-lancamento.mjs antes` e
   nenhum deploy novo desde 05/12 (o último run do `deploy.yml` é o de
   `d320521`). Algo fora do lugar: avisar o dono na hora.
2. **22h00:** o álbum lança sozinho. Ninguém clica em nada.
3. **22h02, sessão Claude:** `node handoff/confere-lancamento.mjs depois`
   (celular e computador, anônimo, com capturas). Reprovou: repetir às 22h06
   e 22h10. Ainda reprovando: avisar o dono, que no celular abre o painel →
   ⋯ do projeto → **Lançar agora…** (digitar LANÇAR).
4. **Pedido de remoção (era o passo 4 do Cowork):** adiado para depois do
   lançamento. Precisa do e-mail e do painel do dono; o recurso já está no ar
   há semanas.
5. **status#67:** o dono autorizou a sessão a mergear (07/12, ~23h30), só
   depois de a conferência das 22h02 confirmar o álbum aberto. `ready`,
   conferir os checks, merge com merge commit; em cerca de 10 min,
   status.lucafchala.com mostra a linha "Entre Nós". A sonda pede HTTP 200 e
   o texto "Entre Nós"; o comentário do PR sobre um 302 está desatualizado
   (o domínio responde 200 com o álbum direto), e isso não atrapalha.
6. **Dono:** mandar a mensagem da turma quando receber o "no ar" (às 22h em
   ponto o link já abre o álbum).
7. **23h, sessão Claude:** healthz de novo (`problems`, R2, Drive) e a
   conferência "depois" mais uma vez.

## Prompt do Cowork para o dia (OPCIONAL; colar em 08/12, depois das 22h05)

```text
Cowork: LANÇAMENTO do álbum Entre Nós. Ele lançou sozinho às 22h de 08/12/2026 (Brasília).
ANTES DE TUDO: se agora for antes de 08/12/2026 às 22h05 (Brasília), PARE sem fazer nada e me avise.
REGRAS: não digite senhas; não apague nada; não mexa em outro projeto do painel;
NÃO desmarque "Busca pelo rosto"; não clique em "Lançar agora"; NÃO altere
"Lançamento marcado", "Mostrar contagem", "Em breve" nem "Visível".
1. Numa janela anônima, confira e mande prints (celular e computador):
   - https://entrenos2026.com abre direto a galeria do álbum (e não a contagem).
     Se ainda mostrar a contagem às 22h10 de 08/12: PARE e me avise;
   - https://fotos.lucafchala.com mostra a faixa azul no topo ("o álbum está
     no ar", sem relógio), o cartão grande do álbum e o popup "Entre Nós" na
     primeira visita;
   - https://fotos.lucafchala.com/dia-do-gala mostra a faixa no topo.
2. Pedido de remoção: numa janela anônima, abra uma foto da pasta do dono
   (chala) pelo https://entrenos2026.com, toque "Pedir remoção", use o e-mail
   do dono e o motivo "Outro", envie. A tela diz que vai para análise e a foto
   CONTINUA na galeria. No painel, em Pedidos, toque "Manter na galeria" e
   confirme que o e-mail da resposta chegou.
3. Avise o dono: "lançado". Ele avisa a sessão do Claude, que mergeia o
   monitoramento do status e confere os outros sites.
RELATÓRIO: cada passo com "feito" ou "parou: <motivo>".
```

## Mensagem da turma (envio pelo Drive)

```text
📸 *Entre Nós · Turma 2026*

Todas as fotos da turma num lugar só, organizadas por evento 👇
🔗 https://entrenos2026.com

Dá pra ver, favoritar ❤️, compartilhar e baixar em qualidade máxima. No iPhone tem "Salvar no Fotos" 😉

*Quer mandar as suas fotos e vídeos?* 🙌
1. No site, toca em *Mandar suas fotos* e escolhe o evento (abre a pasta no Google Drive; precisa estar logado numa conta Google).
2. Abre a pasta *!turma 2026 (adicione suas fotos aqui)*, que aparece primeiro. Só nela dá pra enviar.
3. Toca no *+* → *Fazer upload* e escolhe as fotos e vídeos. Pode mandar do jeito que estiver: HEIC, vídeo, print, tudo aparece.

As fotos entram no site em até 1 hora, com crédito da turma ✨
⚠️ Nessa pasta, não apaga nem move as fotos dos outros, por favor.

*Não quer uma foto sua no site?* Abre a foto e toca em *"Pedir remoção"*. O pedido vai para análise e você recebe a resposta por e-mail.
```

## Aviso da busca pelo rosto (JÁ mandado em 14/11; só referência)

```text
🔎 *Novidade no entrenos2026.com: achar as suas fotos pelo rosto*

Em breve o site vai ter o botão *"Achar minhas fotos pelo rosto"*: você tira uma selfie e ele mostra as fotos em que provavelmente aparece.
- A selfie não fica guardada.
- Para funcionar, o site guarda um código de cada rosto das fotos do álbum (sem nome de ninguém), num servidor da Amazon em São Paulo.

*Não quer ser encontrado pela busca?* No mesmo botão tem *"Não quero aparecer na busca"*: você manda uma selfie e sai na hora, inclusive das fotos que chegarem depois. Se preferir, escreve para privacidade@lucafchala.com.

Pais e responsáveis de quem é menor: qualquer dúvida, falem comigo.
```
