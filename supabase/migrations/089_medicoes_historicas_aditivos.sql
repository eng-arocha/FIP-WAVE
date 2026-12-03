-- 089 — Medição nº 1 dos aditivos FIP: valores já recebidos no Informakon
--
-- Fonte: "aditivos aprovados fip ate 01-12-26.XLS" (coluna Quant Rec e Data
-- de Entrada). Lançamento HISTÓRICO, direto como 'aprovado':
--   1214/001 R$ 245.000,00  entrada 26/05/2026 → 1 VB (100%)
--   1564/002 R$  79.833,38  entrada 27/10/2026 → 9,772652 aptos × 8.169,06
--   1564/003 R$  39.398,85  entrada 27/10/2026 → 9 aptos × 4.377,65
--   1575/001 R$  38.000,00  entrada 27/11/2026 → 7,6 pav. × 5.000
--
-- Não passa pelo fluxo de aprovação do site de propósito: o pedido já foi
-- pago fora dele, então NÃO gera pedido Wave nem movimento de retenção
-- (valor_retencao_garantia = 0). Tudo como serviço (material 0), igual à
-- planilha dos aditivos (088).
--
-- Idempotente: se o contrato já tem medição nº 1, não faz nada.

DO $$
DECLARE
  v_c uuid; v_m uuid; v_email text;
  r record;
BEGIN
  SELECT coalesce(email_fiscal, '') INTO v_email FROM contratos WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

  FOR r IN
    SELECT * FROM (VALUES
      ('1214', '2026-05', timestamptz '2026-05-26 12:00:00-03', 245000.00::numeric, 'Pedido 1214/001 — recebido no Informakon em 26/05/2026'),
      ('1564', '2026-10', timestamptz '2026-10-27 12:00:00-03', 119232.23::numeric, 'Pedido 1564/002 (R$ 79.833,38) e 1564/003 (R$ 39.398,85) — recebidos no Informakon em 27/10/2026'),
      ('1575', '2026-11', timestamptz '2026-11-27 12:00:00-03',  38000.00::numeric, 'Pedido 1575/001 — recebido no Informakon em 27/11/2026')
    ) AS t(numero, periodo, data_rec, total, obs)
  LOOP
    SELECT id INTO v_c FROM contratos WHERE numero = r.numero AND contrato_pai_id IS NOT NULL;
    IF v_c IS NULL THEN RAISE EXCEPTION 'Contrato de aditivo % não encontrado (rodar a 088 antes)', r.numero; END IF;
    IF EXISTS (SELECT 1 FROM medicoes WHERE contrato_id = v_c AND numero = 1) THEN
      RAISE NOTICE 'Contrato % já tem medição nº 1 — nada a fazer', r.numero;
      CONTINUE;
    END IF;

    INSERT INTO medicoes (contrato_id, numero, periodo_referencia, tipo, status, valor_total,
      data_submissao, data_aprovacao, solicitante_nome, solicitante_email, observacoes,
      valor_retencao_garantia, valor_material_correspondente, valor_servico_correspondente,
      informakon_liquido, informakon_valores_origem)
    VALUES (v_c, 1, r.periodo, 'servico', 'aprovado', r.total,
      r.data_rec, r.data_rec, 'Lançamento histórico (Informakon)', v_email,
      'Lançamento histórico: ' || r.obs || '. Pago fora do fluxo do site — sem pedido Wave e sem retenção.',
      0, 0, r.total, r.total, 'digitado')
    RETURNING id INTO v_m;

    INSERT INTO medicao_itens (medicao_id, detalhamento_id, quantidade_medida, valor_unitario,
      valor_material_correspondente, valor_servico_correspondente, observacao)
    SELECT v_m, d.id, q.qtd, d.valor_unitario, 0, round(q.qtd * d.valor_unitario, 2), q.obs
    FROM (VALUES
      ('1214', '1.1.1', 1::numeric,        'Pedido 1214/001'),
      ('1564', '2.1.1', 9.772652::numeric, 'Pedido 1564/002 — R$ 79.833,38 recebidos'),
      ('1564', '3.1.1', 9::numeric,        'Pedido 1564/003 — R$ 39.398,85 recebidos'),
      ('1575', '1.1.1', 7.6::numeric,      'Pedido 1575/001 — R$ 38.000,00 recebidos')
    ) AS q(numero, codigo, qtd, obs)
    JOIN detalhamentos d ON d.codigo = q.codigo
    JOIN tarefas t ON t.id = d.tarefa_id
    JOIN grupos_macro g ON g.id = t.grupo_macro_id AND g.contrato_id = v_c
    WHERE q.numero = r.numero;
  END LOOP;
END $$;
