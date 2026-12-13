-- Aprovação automática do evento só para aprovados (6.6.0, pedido do dono):
-- quem aparece nas fotos da festa entra na hora, e os três quadros do pedido
-- ficam guardados para quem aprova conferir (no máximo ACESSO_PEDIDO_VALIDADE_DIAS).
--   0: decidido por quem aprova (os quadros saíram na decisão)
--   1: liberado sozinho, quadros guardados para conferir
--   2: liberado sozinho e já conferido (ou vencido): quadros apagados
ALTER TABLE acesso_pedido ADD COLUMN auto INTEGER NOT NULL DEFAULT 0;
