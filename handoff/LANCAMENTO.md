# Roteiro do lançamento do Entre Nós (atualizado em 03/12/2026)

**O álbum lança sozinho em 09/12/2026 às 16h** (Brasília). A data está no
painel ("Lançamento marcado", `lancarEm`) e o cron de 5 em 5 min tira o álbum
do "Em breve", deixa visível e fixa. Ninguém precisa clicar em "Lançar agora".
NÃO mexa em `lancarEm` nem em "Mostrar contagem". Tudo pronto até 08/12.

## Decisões em vigor

- **Busca pelo rosto LIGADA desde o primeiro dia** (decisão do dono em
  29/11). Não desmarque. O aviso da turma já foi mandado em 14/11.
- **Envio pelo site continua desligado** (#320, adiado pelo dono). A
  mensagem da turma abaixo usa o caminho do Drive.
- **Revelação antes do lançamento (6.1.10):** com "Destaque máximo no site"
  e "Mostrar contagem" ligados, a faixa azul com o relógio já aparece em
  todas as páginas do fotos.lucafchala.com e nos outros sites
  (/destaque.js), levando ao entrenos2026.com (a página "Em breve" com a
  contagem). Na hora, a faixa vira "o álbum está no ar" sozinha. O popup só
  aparece depois do lançamento.
- **IndexNow (6.1.9):** o 429 do Bing deixou de ser problema no healthz.
  Depois desse deploy, `selftest.problems` deve ficar vazio.
- O dono **não tem iPhone**: o iOS foi conferido por simulação; se quiser
  o teste real, alguém da turma.

## Antes de 08/12

| Item | Situação em 03/12 | Quem |
| --- | --- | --- |
| #403 (6.1.9, IndexNow), #404 (6.1.10, revelação) e #405 (6.1.11, suporte) no ar | Rascunhos empilhados, nessa ordem (rodada N) | Cowork faz o merge |
| "Destaque máximo no site" ligado no entrenos2026 | Conferir em /api/destaque: `ativo: true` com `ate` | Cowork |
| Ensaio de carga com o cache aquecido | Na 1ª rodada, a taxa 2 com o cache frio ficou vermelha; a 17 ficou no limite das miniaturas (#378) | Cowork |
| Indexador de rostos rodando no agendamento | Sem execução agendada desde 02/12 16:16 UTC; acompanhar o rosto.yml | sessão |
| status#67 (monitor do entrenos2026.com) | Rascunho, MERGEABLE; entra depois do lançamento | sessão |
| Workers Paid, R2 (87 GB de 200), pré-cópia dos originais | Ok | ok |

## No dia 09/12, na ordem

1. **Sessão Claude, até 15h30:**
   - healthz de produção: `ok`, versão esperada, `selftest.problems` vazio;
   - último deploy da main verde;
   - /api/destaque com `ativo: true` e `ate` = 09/12 19:00 UTC.
2. **16h:** o álbum lança sozinho. Ninguém clica em nada. Até 16h05 o cron
   passa; a faixa já terá virado "o álbum está no ar" no navegador de
   quem estiver com a página aberta.
3. **Cowork, numa janela anônima, depois das 16h05:**
   - entrenos2026.com abre a galeria;
   - fotos.lucafchala.com mostra a faixa azul, o cartão grande e o popup
     "Entre Nós" (sem relógio);
   - fotos.lucafchala.com/dia-do-gala mostra a faixa.
4. **Cowork:** teste do pedido de remoção numa foto do próprio dono, com o
   e-mail do dono e o motivo "Outro". A foto continua na galeria. No painel,
   em Pedidos, "Manter na galeria". Chega o e-mail da resposta.
5. **Sessão Claude, status#67** (autorizado pelo lançamento):
   - `gh pr ready 67 -R lucafchala/status.lucafchala.com`;
   - conferir os checks;
   - merge com merge commit;
   - em cerca de 10 min, status.lucafchala.com mostra a linha "Entre Nós".
6. **Sessão Claude:** conferir a faixa nos outros sites e o smoke da produção.
7. **Dono:** mandar a mensagem da turma.

## Prompt do Cowork para o dia (colar em 09/12, depois das 16h05)

```text
Cowork: LANÇAMENTO do álbum Entre Nós. Ele lançou sozinho às 16h.
REGRAS: não digite senhas; não apague nada; não mexa em outro projeto do painel;
NÃO desmarque "Busca pelo rosto"; não clique em "Lançar agora".
1. Numa janela anônima, confira e mande prints (celular e computador):
   - https://entrenos2026.com abre direto a galeria do álbum (e não a contagem).
     Se ainda mostrar a contagem às 16h10: PARE e me avise;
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

## Aviso da busca pelo rosto (JÁ mandado em 14/11; só referência)

```text
🔎 *Novidade no entrenos2026.com: achar as suas fotos pelo rosto*

Em breve o site vai ter o botão *"Achar minhas fotos pelo rosto"*: você tira uma selfie e ele mostra as fotos em que provavelmente aparece.
- A selfie não fica guardada.
- Para funcionar, o site guarda um código de cada rosto das fotos do álbum (sem nome de ninguém), num servidor da Amazon em São Paulo.

*Não quer ser encontrado pela busca?* No mesmo botão tem *"Não quero aparecer na busca"*: você manda uma selfie e sai na hora, inclusive das fotos que chegarem depois. Se preferir, escreve para privacidade@lucafchala.com.

Pais e responsáveis de quem é menor: qualquer dúvida, falem comigo.
```
