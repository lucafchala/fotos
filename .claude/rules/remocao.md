---
paths:
  - "src/{pedidos,rota-pedidos,rota-ocultas,mesma-foto,ao-lado,voltaram,pedido-de-fora,titular,foto-copias,avisoautor}.js"
  - "src/ui/motivos-remocao.js"
  - "src/rota-galeria-dono.js"
---

# Foto removida e foto oculta

**Uma remoção a pedido vale em todo lugar, para sempre.** O mesmo arquivo pode estar em dois projetos, com ids diferentes no Drive.

- Quem decide passa por `aplicaDesfechoDaFoto()` (`src/rota-pedidos.js`): oculta a foto e as cópias numa gravação só. Ocultar projeto por projeto deixava a cópia no ar.
- Cópia é nome, medida e bytes iguais (`mesma-foto.js`), nunca só um deles. O pedido guarda as medidas para achar a cópia mesmo depois de a foto sair da pasta.
- As pastas ao lado (Instagram, vídeos) têm a versão com outro nome e tamanho (`ao-lado.js`). Campo novo de pasta no projeto entra em `PASTAS`.
- O que saiu a pedido não volta pelo olho da galeria nem por um backup antigo (`saiuAPedido`, `reaplicaRemocoes`). Caminho novo que mostre foto oculta, ou que troque a lista de projetos, passa por uma das duas.
- Arquivo removido que alguém manda de novo não aparece (`voltaram.js`): o envio recusa, e a releitura oculta o que entrou na pasta.
- **A foto removida fica no Drive** (decisão do dono, 28/12/2026). Nenhum texto promete ou pede para apagar.
- Foto oculta que some do Drive não é "sumiço": o aviso convidaria o autor a mandá-la de novo.
- O pedido não esconde a foto: ela fica no ar até o dono decidir. Os Termos e a Privacidade dizem isso.
- Só o pedido com `fotoId` protege as cópias e impede a volta. O que chega por WhatsApp entra por "Registrar pedido".
- Ocultar leva até 2 minutos para valer em todo o site. É o que os textos prometem, nunca "na hora" (`tests/prazo-remocao.test.js`).
- Ocultar pelo olho vale só para aquele projeto, porque pode ser só escolha; o que ficar no ar em outro aparece ao dono.
- `noAr` e `noDrive` são calculados na hora, nunca gravados.

**O registro** é uma chave por pedido no KV (`removal_request:<id>`): quem cria não lê a lista, quem resolve grava só o seu. O pedido é gravado antes dos e-mails e carimbado depois, na mesma chave, por isso `regravaPedido()` espera o resto do segundo. Passados 180 dias saem os dados de quem pediu e fica a foto (`soAFoto`); dado novo no pedido não entra no que fica sem motivo.

**Promessas públicas:** 15 dias, 48 h com menor. Mudou o número, muda a política, os formulários e o guia dos direitos; um teste confere.

**Dado pessoal novo** (nome, e-mail, telefone) entra em `LUGARES` (`titular.js`), que responde a "quais dados meus vocês têm?". Tabela nova do D1 deixa o teste vermelho até alguém decidir; chave nova do KV, não.
