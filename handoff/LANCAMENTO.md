# Roteiro do lançamento do Entre Nós (preparado em 17/11/2026)

O gatilho é o dono dizer **"pode lançar"**. Antes disso, nada aqui é executado.

## Já preparado (17/11)

- **status#67** (lucafchala/status.lucafchala.com): monitora entrenos2026.com.
  - Continua em **rascunho**.
  - A base era `aviso-lancamento`, que já tinha entrado na main pelo #66. Passou para `main`.
  - A main foi mesclada no branch (commit c3e5157, sem force push). O único conflito era o teste de custo: agora são 42 subrequests na primeira varredura e 25 nas seguintes.
  - CI verde, MERGEABLE/CLEAN, 197 testes passando.
- **O lançamento em si já está no código** (3.5.0): no painel, menu ⋯ do projeto, "Lançar agora…", digitar LANÇAR. Num passo só, o projeto sai do "Em breve", fica visível e fixado.
- **Mensagem da turma atualizada**, logo abaixo. A de 06/11 tinha o caminho antigo do Drive.
- Os avisos nos outros sites (lucafchala.com#44, dash#37, paste#16, url#16) já entraram. Eles só aparecem quando o álbum é lançado. Do lançamento, falta só o status#67.

## Precisa estar resolvido ANTES do "pode lançar"

| Item | Situação em 17/11 | Quem |
| --- | --- | --- |
| Merges desbloqueados e no ar | Bloqueados pela picomatch (GHSA-fc5q-39xc-vjpf). Falta o "exceção" do dono | dono diz; sessão faz |
| Ensaio de carga passou | Não rodou. Está no Cowork, BLOCO C | Cowork |
| Busca pelo rosto | A turma já foi avisada (14/11, docs/ALBUM.md). Faltam a concordância formal da escola (RIPD) e a decisão da base legal do índice de rostos (achado S2). Sem as duas, a busca fica DESLIGADA no lançamento | dono |
| Envio pelo site | **Desligado em produção** (`config.envio: false` no healthz, sem os `GOOGLE_OAUTH_*`). A mensagem abaixo usa o caminho do Drive | dono decide |
| Alertas da AWS | Cowork, BLOCO B2 | Cowork |
| Teste do dono na prévia | Pendente | dono |
| Workers Paid | O dono já paga | ok |

## No dia, na ordem

1. **Sessão Claude, antes de lançar:**
   - healthz de produção pelo workers.dev: `ok`, versão esperada, `selftest.problems` vazio;
   - último deploy da main verde.
2. **Cowork, no painel de PRODUÇÃO:**
   - se o dono ainda não liberou a busca pelo rosto (escola e base legal): editar entrenos2026, desmarcar "Busca pelo rosto" e salvar;
   - menu ⋯ → "Lançar agora…" → LANÇAR.
3. **Cowork, numa janela anônima:**
   - entrenos2026.com abre a galeria;
   - fotos.lucafchala.com mostra a faixa azul, o cartão grande e o popup "Entre Nós";
   - fotos.lucafchala.com/dia-do-gala mostra a faixa.
4. **Cowork:** teste do pedido de remoção numa foto do próprio dono, com o e-mail do dono e o motivo "Outro". A foto continua na galeria. No painel, em Pedidos, "Manter na galeria". Chega o e-mail da resposta.
5. **Sessão Claude, status#67** (autorizado pelo "pode lançar"):
   - `gh pr ready 67 -R lucafchala/status.lucafchala.com`;
   - conferir os checks;
   - merge com merge commit;
   - em cerca de 10 min, status.lucafchala.com mostra a linha "Entre Nós".
6. **Sessão Claude:** conferir a faixa nos outros sites e o smoke da produção.
7. **Dono:** mandar a mensagem da turma.

## Prompt do Cowork para o dia (colar só depois do "pode lançar")

```text
Cowork: LANÇAMENTO do álbum Entre Nós. O dono disse "pode lançar".
REGRAS: não digite senhas; não apague nada; não mexa em outro projeto do painel.
1. Pergunte ao dono se a busca pelo rosto está liberada (concordância da escola
   e base legal decididas). Se NÃO:
   no painel de produção (fotos.lucafchala.com/dashboard), edite o projeto
   entrenos2026, desmarque "Busca pelo rosto" e salve.
2. Na lista do painel, menu ⋯ do projeto entrenos2026 → "Lançar agora…",
   digite LANÇAR e confirme. (Se o dono marcou "Lançamento marcado", não
   precisa: na hora ele lança sozinho; só confira.)
3. Numa janela anônima, confira e mande prints (celular e computador):
   - https://entrenos2026.com abre direto a galeria do álbum;
   - https://fotos.lucafchala.com mostra a faixa azul no topo, o cartão grande
     do álbum e o popup "Entre Nós" na primeira visita;
   - https://fotos.lucafchala.com/dia-do-gala mostra a faixa no topo.
4. Pedido de remoção: numa janela anônima, abra uma foto da pasta do dono
   (chala) pelo https://entrenos2026.com, toque "Pedir remoção", use o e-mail
   do dono e o motivo "Outro", envie. A tela diz que vai para análise e a foto
   CONTINUA na galeria. No painel, em Pedidos, toque "Manter na galeria" e
   confirme que o e-mail da resposta chegou.
5. Avise o dono: "lançado". Ele avisa a sessão do Claude, que mergeia o
   monitoramento do status e confere os outros sites.
RELATÓRIO: cada passo com "feito" ou "parou: <motivo>".
```

## Mensagem da turma (envio pelo Drive, como está hoje)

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

**Se o envio pelo site for ligado antes do lançamento**, troque o bloco "Quer mandar" por:

```text
*Quer mandar as suas fotos e vídeos?* 🙌
No site, toca em *Mandar suas fotos*, escolhe as fotos do celular, confere o evento de cada uma e envia. Não precisa de conta Google. Pode mandar HEIC, vídeo e print.
```

## Aviso da busca pelo rosto (JÁ mandado em 14/11; texto guardado só como referência, com o nome atual do botão)

```text
🔎 *Novidade no entrenos2026.com: achar as suas fotos pelo rosto*

Em breve o site vai ter o botão *"Achar minhas fotos pelo rosto"*: você tira uma selfie e ele mostra as fotos em que provavelmente aparece.
- A selfie não fica guardada.
- Para funcionar, o site guarda um código de cada rosto das fotos do álbum (sem nome de ninguém), num servidor da Amazon em São Paulo.

*Não quer ser encontrado pela busca?* No mesmo botão tem *"Não quero aparecer na busca"*: você manda uma selfie e sai na hora, inclusive das fotos que chegarem depois. Se preferir, escreve para privacidade@lucafchala.com.

Pais e responsáveis de quem é menor: qualquer dúvida, falem comigo.
```
