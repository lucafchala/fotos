-- Fotos sumidas da pasta do Drive que ainda faltam conferir (v5.2.6). Antes, a
-- releitura que via mais que SUMIRAM_CONFERIR_MAX sumidas nao conferia nenhuma e
-- a foto duravel avancava: as fotos nunca mais eram conferidas. Agora cada id
-- que sumiu entra aqui e sai quando o Drive confirma (apagada ou movida) ou
-- quando as tentativas acabam; cada passada confere um lote.
-- Guarda o que o aviso e o painel ja mostram: id, nome do arquivo, autor, secao
-- e captura; sem e-mail, sem GPS, sem dado de visitante. Apagar o projeto apaga
-- as linhas dele.
-- Apply with:  npx wrangler d1 migrations apply fotos-consent --remote
CREATE TABLE IF NOT EXISTS galeria_sumidas_pendentes (
  slug       TEXT NOT NULL,
  foto_id    TEXT NOT NULL,
  nome       TEXT NOT NULL DEFAULT '',
  autor      TEXT NOT NULL DEFAULT '',
  capitulo   TEXT NOT NULL DEFAULT '',
  secao      TEXT NOT NULL DEFAULT '',
  captura    TEXT NOT NULL DEFAULT '',
  rk         TEXT NOT NULL DEFAULT '',   -- resourceKey do arquivo, se havia
  de         TEXT NOT NULL DEFAULT '',   -- leitura anterior (texto do aviso)
  ate        TEXT NOT NULL DEFAULT '',   -- leitura em que sumiu (texto do aviso)
  desde      TEXT NOT NULL,              -- ISO 8601: quando entrou na fila
  tentativas INTEGER NOT NULL DEFAULT 0, -- respostas "indefinida" do Drive ate agora
  proxima    TEXT NOT NULL DEFAULT '',   -- ISO 8601: nao tentar antes (vazio = ja)
  PRIMARY KEY (slug, foto_id)
);
