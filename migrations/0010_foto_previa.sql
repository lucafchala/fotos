-- Prévia borrada das fotos (src/previa-borrada.js): o ThumbHash de cada uma, uns 25 bytes com as
-- cores dela, que a galeria mostra enquanto a miniatura não chega. Não dá para reconhecer ninguém.
-- Uma linha por pasta, com a mesma chave de galeria_snapshot; sem linha lá, sai daqui no cron do dia.
-- Apply with:  npx wrangler d1 migrations apply fotos-consent --remote
CREATE TABLE IF NOT EXISTS foto_previa (
  chave TEXT PRIMARY KEY,           -- id da pasta no Drive
  lista TEXT NOT NULL DEFAULT '',   -- hash da listagem que já foi toda calculada; '' = ainda falta foto
  dados TEXT NOT NULL DEFAULT '{}'  -- {"<id da foto>": "<ThumbHash em base64>"}
);
