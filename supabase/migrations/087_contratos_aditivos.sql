-- 087 — Aditivos como contratos próprios, ligados ao contrato original
--
-- Cada aditivo FIP vira um contrato com planilha, medições e saldo próprios,
-- numerado como no Informakon (pedido 1214, 1564, 1575; solicitação 1424).
-- `contrato_pai_id` liga o aditivo ao contrato original: com valor = aditivo,
-- NULL = contrato principal. O dashboard global soma só os principais e mostra
-- os aditivos numa linha separada.
--
-- Idempotente: pode rodar mais de uma vez.

ALTER TABLE contratos
  ADD COLUMN IF NOT EXISTS contrato_pai_id uuid REFERENCES contratos(id) ON DELETE RESTRICT;

-- Referência no Informakon (ex.: 'Pedido 1564', 'Solicitação 1424').
ALTER TABLE contratos
  ADD COLUMN IF NOT EXISTS informakon_referencia text;

-- Parte do valor do contrato que ainda não foi aprovada (ex.: Revisão R02→R03
-- dentro da solicitação 1424). Só exibição: entra no contratado, mas o
-- dashboard destaca que ainda depende de aprovação.
ALTER TABLE contratos
  ADD COLUMN IF NOT EXISTS valor_nao_aprovado numeric(15,2) NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_contratos_contrato_pai_id ON contratos(contrato_pai_id);

COMMENT ON COLUMN contratos.contrato_pai_id IS
  'Contrato original do qual este é aditivo. NULL = contrato principal.';
COMMENT ON COLUMN contratos.informakon_referencia IS
  'Pedido ou solicitação do Informakon que originou o aditivo.';
COMMENT ON COLUMN contratos.valor_nao_aprovado IS
  'Parcela do valor ainda não aprovada (exibição no dashboard).';

NOTIFY pgrst, 'reload schema';
