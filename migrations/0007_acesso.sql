-- Evento so para aprovados (v6.3.0, src/acesso.js). A pessoa pede acesso com o
-- nome e uma selfie; o dono ou a editora olham e aprovam. Aqui ficam os
-- pedidos, as pessoas aprovadas, os aparelhos de cada uma e a lista de nomes
-- que o dono cola (os formandos). Nada disso vai para o KV (1000 escritas por
-- dia no plano gratis) nem para o repositorio (a lista e de menores).
-- A selfie NAO fica aqui: os tres quadros da confirmacao do rosto vao para o R2
-- (acesso/<slug>/<id>.jpg, <id>-2.jpg, <id>-3.jpg) e sao apagados assim que o
-- pedido e decidido, ou pelo cron depois de 7 dias sem decisao. Aqui fica so o
-- resultado da conferencia (src/acesso-prova.js), sem rosto nenhum.
-- Nenhum IP e guardado. Apagar o projeto apaga as linhas dele.
-- Apply with:  npx wrangler d1 migrations apply fotos-consent --remote
CREATE TABLE IF NOT EXISTS acesso_pedido (
  id          TEXT PRIMARY KEY,
  slug        TEXT NOT NULL,
  nome        TEXT NOT NULL,              -- como a pessoa digitou
  recado      TEXT NOT NULL DEFAULT '',   -- "Quem e voce?" (opcional)
  aparelho    TEXT NOT NULL DEFAULT '',   -- descricao curta: "iPhone - Safari"
  status      TEXT NOT NULL DEFAULT 'pendente', -- pendente | aprovado | recusado
  criado_em   TEXT NOT NULL,              -- ISO 8601
  decidido_em TEXT NOT NULL DEFAULT '',
  pessoa      TEXT NOT NULL DEFAULT '',   -- acesso_pessoa.id, depois de aprovado
  aparelho_id TEXT NOT NULL DEFAULT '',   -- acesso_aparelho.id, depois de aprovado
  entregue    INTEGER NOT NULL DEFAULT 0, -- 1 = o aparelho ja trocou o pedido pelo acesso
  desafio     TEXT NOT NULL DEFAULT '',   -- os dois desafios sorteados: "boca-virar"
  conferencia TEXT NOT NULL DEFAULT ''    -- JSON: prova de vida e fotos da festa com o rosto
);
CREATE INDEX IF NOT EXISTS idx_acesso_pedido_slug ON acesso_pedido (slug, status);

CREATE TABLE IF NOT EXISTS acesso_pessoa (
  id           TEXT PRIMARY KEY,
  slug         TEXT NOT NULL,
  nome         TEXT NOT NULL,             -- o da lista, quando casou; senao o digitado
  chave        TEXT NOT NULL,             -- o nome sem acento, maiuscula nem espaco extra
  na_lista     INTEGER NOT NULL DEFAULT 0,
  recado       TEXT NOT NULL DEFAULT '',
  criada_em    TEXT NOT NULL,
  cancelada_em TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_acesso_pessoa_slug ON acesso_pessoa (slug, chave);

CREATE TABLE IF NOT EXISTS acesso_aparelho (
  id           TEXT PRIMARY KEY,
  slug         TEXT NOT NULL,
  pessoa       TEXT NOT NULL,
  descricao    TEXT NOT NULL DEFAULT '',
  criado_em    TEXT NOT NULL,
  cancelado_em TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_acesso_aparelho_pessoa ON acesso_aparelho (slug, pessoa);

CREATE TABLE IF NOT EXISTS acesso_lista (
  slug          TEXT PRIMARY KEY,
  nomes         TEXT NOT NULL DEFAULT '', -- um nome por linha
  atualizada_em TEXT NOT NULL
);
