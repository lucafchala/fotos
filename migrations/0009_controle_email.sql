-- Controle de acesso por projeto (#136, src/controle.js): a lista de e-mails e
-- dominios que o dono autoriza a receber o codigo de entrada. Uma linha por
-- projeto, com a lista em JSON ([{ "k": "e:ana@escola.com" | "d:escola.com", "t": "como o dono digitou" }]).
-- Mora aqui, e nao na lista de projetos do KV (lida a cada pedido), porque sao
-- e-mails de terceiros. O e-mail que a PESSOA digita para pedir o codigo nao e
-- gravado em lugar nenhum: so e comparado com esta lista e usado para enviar.
-- Apagar o projeto apaga a linha (apagaListaDeEmails).
CREATE TABLE IF NOT EXISTS controle_email (
  slug          TEXT PRIMARY KEY,
  entradas      TEXT NOT NULL DEFAULT '[]',
  atualizado_em TEXT NOT NULL DEFAULT ''
);
