-- 088 — Carga dos 4 contratos de aditivo FIP (GERADO por scripts/aditivos-fip/gerar-carga.py)
-- Idempotente: recria a planilha só de contrato que ainda não tem medição.
-- Depende da 087 (contrato_pai_id, informakon_referencia, valor_nao_aprovado).
DO $$
DECLARE
  v_pai contratos%ROWTYPE;
  v_c uuid; v_g uuid; v_t uuid;
BEGIN
  SELECT * INTO v_pai FROM contratos WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  IF NOT FOUND THEN RAISE EXCEPTION 'Contrato original % não encontrado', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'; END IF;
  -- ── 1214 · Aditivo FIP — Calha em Magnelis (material) · R$ 245000.00
  SELECT id INTO v_c FROM contratos WHERE numero = '1214';
  IF v_c IS NULL THEN
    INSERT INTO contratos (numero, descricao, escopo, objeto, contratante_id, contratado_id, tipo, valor_total, valor_servicos, valor_material_direto,
      data_inicio, data_fim, status, local_obra, fiscal_obra, email_fiscal, percentual_retencao, contrato_pai_id, informakon_referencia, valor_nao_aprovado, observacoes)
    VALUES ('1214', 'Aditivo FIP — Calha em Magnelis (material)', 'Fornecimento de calha em Magnelis; térreo com eletrocalhas em alumínio e demais em Magnelis. Insumo 074843-000.', 'Aditivo FIP — Calha em Magnelis (material)', v_pai.contratante_id, v_pai.contratado_id, 'global', 245000.00, 245000.00, 0,
      '2026-04-10', v_pai.data_fim, 'ativo', v_pai.local_obra, v_pai.fiscal_obra, v_pai.email_fiscal, v_pai.percentual_retencao, v_pai.id, 'Pedido 1214', 0,
      'Aditivo do contrato ' || v_pai.numero || '. Valor integral medido como serviço (FIP fatura pela medição).')
    RETURNING id INTO v_c;
  ELSE
    UPDATE contratos SET descricao = 'Aditivo FIP — Calha em Magnelis (material)', escopo = 'Fornecimento de calha em Magnelis; térreo com eletrocalhas em alumínio e demais em Magnelis. Insumo 074843-000.', valor_total = 245000.00, valor_servicos = 245000.00, valor_material_direto = 0,
      contrato_pai_id = v_pai.id, informakon_referencia = 'Pedido 1214', valor_nao_aprovado = 0, updated_at = now() WHERE id = v_c;
  END IF;
  -- vínculos de usuário do contrato original valem para o aditivo
  INSERT INTO usuarios_contratos (usuario_id, contrato_id)
    SELECT uc.usuario_id, v_c FROM usuarios_contratos uc WHERE uc.contrato_id = v_pai.id
      AND NOT EXISTS (SELECT 1 FROM usuarios_contratos x WHERE x.usuario_id = uc.usuario_id AND x.contrato_id = v_c);
  IF NOT EXISTS (SELECT 1 FROM medicoes WHERE contrato_id = v_c) THEN
    DELETE FROM grupos_macro WHERE contrato_id = v_c;
    INSERT INTO grupos_macro (contrato_id, codigo, nome, tipo_medicao, valor_contratado, valor_material, valor_servico, disciplina, ordem) VALUES (v_c, '1', 'CALHA EM MAGNELIS (MATERIAL)', 'servico', 245000.00, 0, 245000.00, 'ELÉTRICA', 1) RETURNING id INTO v_g;
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '1.1', 'CALHA EM MAGNELIS', 245000.00, 0, 245000.00, 'ELÉTRICA', 1) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '1.1.1', 'Calha em Magnelis — térreo em alumínio, demais em Magnelis', 'VB', 1, 245000.0000, 0, 245000.0000, 'GERAL', 'ELÉTRICA', 1);
  ELSE
    RAISE NOTICE 'Contrato 1214 já tem medição — planilha mantida';
  END IF;
  -- ── 1564 · Aditivo FIP — Retrolavagem da piscina e ralos dos apartamentos · R$ 480285.51
  SELECT id INTO v_c FROM contratos WHERE numero = '1564';
  IF v_c IS NULL THEN
    INSERT INTO contratos (numero, descricao, escopo, objeto, contratante_id, contratado_id, tipo, valor_total, valor_servicos, valor_material_direto,
      data_inicio, data_fim, status, local_obra, fiscal_obra, email_fiscal, percentual_retencao, contrato_pai_id, informakon_referencia, valor_nao_aprovado, observacoes)
    VALUES ('1564', 'Aditivo FIP — Retrolavagem da piscina e ralos dos apartamentos', 'Itens 1564/001 retrolavagem da piscina (075381), 1564/002 ralos de varanda e área de serviço (075377), 1564/003 ralos lineares dos WCs (075376).', 'Aditivo FIP — Retrolavagem da piscina e ralos dos apartamentos', v_pai.contratante_id, v_pai.contratado_id, 'global', 480285.51, 480285.51, 0,
      '2026-10-09', v_pai.data_fim, 'ativo', v_pai.local_obra, v_pai.fiscal_obra, v_pai.email_fiscal, v_pai.percentual_retencao, v_pai.id, 'Pedido 1564', 0,
      'Aditivo do contrato ' || v_pai.numero || '. Valor integral medido como serviço (FIP fatura pela medição).')
    RETURNING id INTO v_c;
  ELSE
    UPDATE contratos SET descricao = 'Aditivo FIP — Retrolavagem da piscina e ralos dos apartamentos', escopo = 'Itens 1564/001 retrolavagem da piscina (075381), 1564/002 ralos de varanda e área de serviço (075377), 1564/003 ralos lineares dos WCs (075376).', valor_total = 480285.51, valor_servicos = 480285.51, valor_material_direto = 0,
      contrato_pai_id = v_pai.id, informakon_referencia = 'Pedido 1564', valor_nao_aprovado = 0, updated_at = now() WHERE id = v_c;
  END IF;
  -- vínculos de usuário do contrato original valem para o aditivo
  INSERT INTO usuarios_contratos (usuario_id, contrato_id)
    SELECT uc.usuario_id, v_c FROM usuarios_contratos uc WHERE uc.contrato_id = v_pai.id
      AND NOT EXISTS (SELECT 1 FROM usuarios_contratos x WHERE x.usuario_id = uc.usuario_id AND x.contrato_id = v_c);
  IF NOT EXISTS (SELECT 1 FROM medicoes WHERE contrato_id = v_c) THEN
    DELETE FROM grupos_macro WHERE contrato_id = v_c;
    INSERT INTO grupos_macro (contrato_id, codigo, nome, tipo_medicao, valor_contratado, valor_material, valor_servico, disciplina, ordem) VALUES (v_c, '1', 'RETROLAVAGEM DA PISCINA', 'servico', 7888.21, 0, 7888.21, 'HIDROSSANITÁRIA', 1) RETURNING id INTO v_g;
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '1.1', 'ENCAMINHAMENTO DA RETROLAVAGEM', 7888.21, 0, 7888.21, 'HIDROSSANITÁRIA', 1) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '1.1.1', 'Tubulação de retrolavagem PVC 60/50 mm — trecho no térreo', 'VB', 1, 7888.2100, 0, 7888.2100, 'TÉRREO', 'HIDROSSANITÁRIA', 1);
    INSERT INTO grupos_macro (contrato_id, codigo, nome, tipo_medicao, valor_contratado, valor_material, valor_servico, disciplina, ordem) VALUES (v_c, '2', 'RALOS DE VARANDA E ÁREA DE SERVIÇO', 'servico', 310424.25, 0, 310424.25, 'HIDROSSANITÁRIA', 2) RETURNING id INTO v_g;
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '2.1', 'ACRÉSCIMO DE RALOS — VARANDA E SERVIÇO', 310424.25, 0, 310424.25, 'HIDROSSANITÁRIA', 1) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '2.1.1', 'Ralos de varanda e área de serviço — apto 1º ao 37º pav.', 'APTO', 37, 8169.0600, 0, 8169.0600, 'TIPO', 'HIDROSSANITÁRIA', 1),
      (v_t, '2.1.2', 'Ralos de varanda — duplex 38º pav.', 'APTO', 1, 8169.0300, 0, 8169.0300, 'COBERTURA', 'HIDROSSANITÁRIA', 2);
    INSERT INTO grupos_macro (contrato_id, codigo, nome, tipo_medicao, valor_contratado, valor_material, valor_servico, disciplina, ordem) VALUES (v_c, '3', 'RALOS LINEARES DOS WCs', 'servico', 161973.05, 0, 161973.05, 'HIDROSSANITÁRIA', 3) RETURNING id INTO v_g;
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '3.1', 'ALTERAÇÃO RALO LINEAR P/ 100 MM', 161973.05, 0, 161973.05, 'HIDROSSANITÁRIA', 1) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '3.1.1', 'Ralo linear dos WCs — apto 1º ao 37º pav.', 'APTO', 37, 4377.6500, 0, 4377.6500, 'TIPO', 'HIDROSSANITÁRIA', 1);
  ELSE
    RAISE NOTICE 'Contrato 1564 já tem medição — planilha mantida';
  END IF;
  -- ── 1575 · Aditivo FIP — Shaft casal e sprinklers das áreas comuns · R$ 49127.34
  SELECT id INTO v_c FROM contratos WHERE numero = '1575';
  IF v_c IS NULL THEN
    INSERT INTO contratos (numero, descricao, escopo, objeto, contratante_id, contratado_id, tipo, valor_total, valor_servicos, valor_material_direto,
      data_inicio, data_fim, status, local_obra, fiscal_obra, email_fiscal, percentual_retencao, contrato_pai_id, informakon_referencia, valor_nao_aprovado, observacoes)
    VALUES ('1575', 'Aditivo FIP — Shaft casal e sprinklers das áreas comuns', 'Itens 1575/001 alteração da posição do shaft casal (075431) e 1575/002 substituição do modelo de sprinkler das áreas comuns (075448).', 'Aditivo FIP — Shaft casal e sprinklers das áreas comuns', v_pai.contratante_id, v_pai.contratado_id, 'global', 49127.34, 49127.34, 0,
      '2026-10-19', v_pai.data_fim, 'ativo', v_pai.local_obra, v_pai.fiscal_obra, v_pai.email_fiscal, v_pai.percentual_retencao, v_pai.id, 'Pedido 1575', 0,
      'Aditivo do contrato ' || v_pai.numero || '. Valor integral medido como serviço (FIP fatura pela medição).')
    RETURNING id INTO v_c;
  ELSE
    UPDATE contratos SET descricao = 'Aditivo FIP — Shaft casal e sprinklers das áreas comuns', escopo = 'Itens 1575/001 alteração da posição do shaft casal (075431) e 1575/002 substituição do modelo de sprinkler das áreas comuns (075448).', valor_total = 49127.34, valor_servicos = 49127.34, valor_material_direto = 0,
      contrato_pai_id = v_pai.id, informakon_referencia = 'Pedido 1575', valor_nao_aprovado = 0, updated_at = now() WHERE id = v_c;
  END IF;
  -- vínculos de usuário do contrato original valem para o aditivo
  INSERT INTO usuarios_contratos (usuario_id, contrato_id)
    SELECT uc.usuario_id, v_c FROM usuarios_contratos uc WHERE uc.contrato_id = v_pai.id
      AND NOT EXISTS (SELECT 1 FROM usuarios_contratos x WHERE x.usuario_id = uc.usuario_id AND x.contrato_id = v_c);
  IF NOT EXISTS (SELECT 1 FROM medicoes WHERE contrato_id = v_c) THEN
    DELETE FROM grupos_macro WHERE contrato_id = v_c;
    INSERT INTO grupos_macro (contrato_id, codigo, nome, tipo_medicao, valor_contratado, valor_material, valor_servico, disciplina, ordem) VALUES (v_c, '1', 'ALTERAÇÃO DA POSIÇÃO DO SHAFT CASAL', 'servico', 40000.00, 0, 40000.00, 'HIDROSSANITÁRIA', 1) RETURNING id INTO v_g;
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '1.1', 'RETRABALHO DO SHAFT CASAL', 40000.00, 0, 40000.00, 'HIDROSSANITÁRIA', 1) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '1.1.1', 'Retrabalho do shaft casal — 1º ao 8º pav. (já executados)', 'PAV', 8, 5000.0000, 0, 5000.0000, 'TIPO', 'HIDROSSANITÁRIA', 1);
    INSERT INTO grupos_macro (contrato_id, codigo, nome, tipo_medicao, valor_contratado, valor_material, valor_servico, disciplina, ordem) VALUES (v_c, '2', 'SPRINKLERS — TROCA POR EMBUTIR (MATERIAL)', 'servico', 9127.34, 0, 9127.34, 'INCÊNDIO', 2) RETURNING id INTO v_g;
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '2.1', 'SPRINKLER EMBUTIR 57°C K-80 (LÍQUIDO DA TROCA)', 9127.34, 0, 9127.34, 'INCÊNDIO', 1) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '2.1.1', 'Sprinklers embutir — rooftop (10 un)', 'VB', 1, 661.4000, 0, 661.4000, 'ROOFTOP', 'INCÊNDIO', 1),
      (v_t, '2.1.2', 'Sprinklers embutir — mezanino rooftop (34 un)', 'VB', 1, 2248.7600, 0, 2248.7600, 'ROOFTOP', 'INCÊNDIO', 2),
      (v_t, '2.1.3', 'Sprinklers embutir — panorâmico (35 un)', 'VB', 1, 2314.9100, 0, 2314.9100, 'PANORÂMICO', 'INCÊNDIO', 3),
      (v_t, '2.1.4', 'Sprinklers embutir — lazer (30 un)', 'VB', 1, 1984.2000, 0, 1984.2000, 'LAZER', 'INCÊNDIO', 4),
      (v_t, '2.1.5', 'Sprinklers embutir — térreo (29 un)', 'VB', 1, 1918.0700, 0, 1918.0700, 'TÉRREO', 'INCÊNDIO', 5);
  ELSE
    RAISE NOTICE 'Contrato 1575 já tem medição — planilha mantida';
  END IF;
  -- ── 1424 · Aditivo FIP — SDAI, extravasor pluvial e revisão de projetos R02→R03 · R$ 1360000.00
  SELECT id INTO v_c FROM contratos WHERE numero = '1424';
  IF v_c IS NULL THEN
    INSERT INTO contratos (numero, descricao, escopo, objeto, contratante_id, contratado_id, tipo, valor_total, valor_servicos, valor_material_direto,
      data_inicio, data_fim, status, local_obra, fiscal_obra, email_fiscal, percentual_retencao, contrato_pai_id, informakon_referencia, valor_nao_aprovado, observacoes)
    VALUES ('1424', 'Aditivo FIP — SDAI, extravasor pluvial e revisão de projetos R02→R03', 'Solicitação 1424: 001 SDAI área comum (075378), 002 SDAI interno aos apartamentos (075380), 003 extravasor de água pluvial (075520), 004 revisão de projetos R02→R03 (075521, AINDA NÃO APROVADO). Item 005 (R$ 20.000, remanejamento de tubulação) fora deste contrato.', 'Aditivo FIP — SDAI, extravasor pluvial e revisão de projetos R02→R03', v_pai.contratante_id, v_pai.contratado_id, 'global', 1360000.00, 1360000.00, 0,
      '2026-11-30', v_pai.data_fim, 'ativo', v_pai.local_obra, v_pai.fiscal_obra, v_pai.email_fiscal, v_pai.percentual_retencao, v_pai.id, 'Solicitação 1424', 260000.00,
      'Aditivo do contrato ' || v_pai.numero || '. Valor integral medido como serviço (FIP fatura pela medição).')
    RETURNING id INTO v_c;
  ELSE
    UPDATE contratos SET descricao = 'Aditivo FIP — SDAI, extravasor pluvial e revisão de projetos R02→R03', escopo = 'Solicitação 1424: 001 SDAI área comum (075378), 002 SDAI interno aos apartamentos (075380), 003 extravasor de água pluvial (075520), 004 revisão de projetos R02→R03 (075521, AINDA NÃO APROVADO). Item 005 (R$ 20.000, remanejamento de tubulação) fora deste contrato.', valor_total = 1360000.00, valor_servicos = 1360000.00, valor_material_direto = 0,
      contrato_pai_id = v_pai.id, informakon_referencia = 'Solicitação 1424', valor_nao_aprovado = 260000.00, updated_at = now() WHERE id = v_c;
  END IF;
  -- vínculos de usuário do contrato original valem para o aditivo
  INSERT INTO usuarios_contratos (usuario_id, contrato_id)
    SELECT uc.usuario_id, v_c FROM usuarios_contratos uc WHERE uc.contrato_id = v_pai.id
      AND NOT EXISTS (SELECT 1 FROM usuarios_contratos x WHERE x.usuario_id = uc.usuario_id AND x.contrato_id = v_c);
  IF NOT EXISTS (SELECT 1 FROM medicoes WHERE contrato_id = v_c) THEN
    DELETE FROM grupos_macro WHERE contrato_id = v_c;
    INSERT INTO grupos_macro (contrato_id, codigo, nome, tipo_medicao, valor_contratado, valor_material, valor_servico, disciplina, ordem) VALUES (v_c, '1', 'SDAI — ÁREA COMUM (COMPLEMENTO 8 LAÇOS)', 'servico', 348408.61, 0, 348408.61, 'SDAI', 1) RETURNING id INTO v_g;
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '1.1', 'CENTRAL DE ALARME ENDEREÇÁVEL 8 LAÇOS (TÉRREO)', 14695.31, 0, 14695.31, 'SDAI', 1) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '1.1.1', 'Central 8 laços + caixa MIO-520 + detector de lógica invertida', 'UN', 1, 14695.3100, 0, 14695.3100, 'TÉRREO', 'SDAI', 1);
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '1.2', 'KIT DE MÓDULOS POR PAVIMENTO (MÓDULO DE ZONA, CAIXA 60x60, SOLENÓIDE 24V)', 55576.18, 0, 55576.18, 'SDAI', 2) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '1.2.1', 'Kit módulos + solenóide — pav. tipo 1º ao 36º', 'PAV', 35, 1462.5300, 0, 1462.5300, 'TIPO', 'SDAI', 1),
      (v_t, '1.2.2', 'Kit módulos + solenóide — pav. tipo 1º ao 36º — ajuste de centavos (última unidade)', 'PAV', 1, 1462.5700, 0, 1462.5700, 'TIPO', 'SDAI', 2),
      (v_t, '1.2.3', 'Kit módulos + solenóide — coberturas 37º e 38º', 'PAV', 2, 1462.5300, 0, 1462.5300, 'COBERTURA', 'SDAI', 3);
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '1.3', 'FONTES 24V 6A + CIRCUITO E TOMADAS DE ALIMENTAÇÃO', 49180.05, 0, 49180.05, 'SDAI', 3) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '1.3.1', 'Fonte 24V + caixa + circuito/tomada — pav. 3º, 8º, 13º, 18º, 23º, 28º, 33º e 37º', 'UN', 7, 6147.5100, 0, 6147.5100, 'PAVIMENTOS', 'SDAI', 1),
      (v_t, '1.3.2', 'Fonte 24V + caixa + circuito/tomada — pav. 3º, 8º, 13º, 18º, 23º, 28º, 33º e 37º — ajuste de centavos (última unidade)', 'UN', 1, 6147.4800, 0, 6147.4800, 'PAVIMENTOS', 'SDAI', 2);
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '1.4', 'COMPLEMENTO POR PAVIMENTO — INFRAESTRUTURA (8 LAÇOS)', 134344.52, 0, 134344.52, 'SDAI', 4) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '1.4.1', 'Complemento infraestrutura (eletrodutos/caixas) — 4º subsolo', 'VB', 1, 10469.8300, 0, 10469.8300, 'SS4', 'SDAI', 1),
      (v_t, '1.4.2', 'Complemento infraestrutura (eletrodutos/caixas) — 3º subsolo', 'VB', 1, 8556.7600, 0, 8556.7600, 'SS3', 'SDAI', 2),
      (v_t, '1.4.3', 'Complemento infraestrutura (eletrodutos/caixas) — 2º subsolo', 'VB', 1, 8759.1300, 0, 8759.1300, 'SS2', 'SDAI', 3),
      (v_t, '1.4.4', 'Complemento infraestrutura (eletrodutos/caixas) — 1º subsolo', 'VB', 1, 8759.1300, 0, 8759.1300, 'SS1', 'SDAI', 4),
      (v_t, '1.4.5', 'Complemento infraestrutura (eletrodutos/caixas) — térreo', 'VB', 1, 14301.7400, 0, 14301.7400, 'TÉRREO', 'SDAI', 5),
      (v_t, '1.4.6', 'Complemento infraestrutura (eletrodutos/caixas) — 1º sobressolo', 'VB', 1, 9400.9500, 0, 9400.9500, 'G1', 'SDAI', 6),
      (v_t, '1.4.7', 'Complemento infraestrutura (eletrodutos/caixas) — 2º sobressolo', 'VB', 1, 4278.3800, 0, 4278.3800, 'G2', 'SDAI', 7),
      (v_t, '1.4.8', 'Complemento infraestrutura (eletrodutos/caixas) — 3º sobressolo', 'VB', 1, 4278.3800, 0, 4278.3800, 'G3', 'SDAI', 8),
      (v_t, '1.4.9', 'Complemento infraestrutura (eletrodutos/caixas) — lazer', 'VB', 1, 4278.3800, 0, 4278.3800, 'LAZER', 'SDAI', 9),
      (v_t, '1.4.10', 'Complemento infraestrutura (eletrodutos/caixas) — panorâmico', 'VB', 1, 4278.3800, 0, 4278.3800, 'PANORÂMICO', 'SDAI', 10),
      (v_t, '1.4.11', 'Complemento infraestrutura (eletrodutos/caixas) — halls pav. tipo (1º ao 36º)', 'PAV', 35, 1177.2300, 0, 1177.2300, 'TIPO', 'SDAI', 11),
      (v_t, '1.4.12', 'Complemento infraestrutura (eletrodutos/caixas) — halls pav. tipo (1º ao 36º) — ajuste de centavos (última unidade)', 'PAV', 1, 1177.1000, 0, 1177.1000, 'TIPO', 'SDAI', 12),
      (v_t, '1.4.13', 'Complemento infraestrutura (eletrodutos/caixas) — halls coberturas (37º e 38º)', 'VB', 1, 2380.3800, 0, 2380.3800, 'COBERTURA', 'SDAI', 13),
      (v_t, '1.4.14', 'Complemento infraestrutura (eletrodutos/caixas) — rooftop + mezanino', 'VB', 1, 4563.4500, 0, 4563.4500, 'ROOFTOP', 'SDAI', 14),
      (v_t, '1.4.15', 'Complemento infraestrutura (eletrodutos/caixas) — casa de máquinas / barrilete', 'VB', 1, 2761.2000, 0, 2761.2000, 'CASA DE MÁQ.', 'SDAI', 15),
      (v_t, '1.4.16', 'Complemento infraestrutura (eletrodutos/caixas) — prumada vertical (48 pav.)', 'PAV', 47, 102.0500, 0, 102.0500, 'PAVIMENTOS', 'SDAI', 16),
      (v_t, '1.4.17', 'Complemento infraestrutura (eletrodutos/caixas) — prumada vertical (48 pav.) — ajuste de centavos (última unidade)', 'PAV', 1, 101.9300, 0, 101.9300, 'PAVIMENTOS', 'SDAI', 17);
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '1.5', 'COMPLEMENTO POR PAVIMENTO — CABEAMENTO E DISPOSITIVOS', 94612.55, 0, 94612.55, 'SDAI', 5) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '1.5.1', 'Complemento cabeamento e dispositivos — 4º subsolo', 'VB', 1, 7373.4100, 0, 7373.4100, 'SS4', 'SDAI', 1),
      (v_t, '1.5.2', 'Complemento cabeamento e dispositivos — 3º subsolo', 'VB', 1, 6026.1300, 0, 6026.1300, 'SS3', 'SDAI', 2),
      (v_t, '1.5.3', 'Complemento cabeamento e dispositivos — 2º subsolo', 'VB', 1, 6168.6500, 0, 6168.6500, 'SS2', 'SDAI', 3),
      (v_t, '1.5.4', 'Complemento cabeamento e dispositivos — 1º subsolo', 'VB', 1, 6168.6500, 0, 6168.6500, 'SS1', 'SDAI', 4),
      (v_t, '1.5.5', 'Complemento cabeamento e dispositivos — térreo', 'VB', 1, 10072.0400, 0, 10072.0400, 'TÉRREO', 'SDAI', 5),
      (v_t, '1.5.6', 'Complemento cabeamento e dispositivos — 1º sobressolo', 'VB', 1, 6620.6500, 0, 6620.6500, 'G1', 'SDAI', 6),
      (v_t, '1.5.7', 'Complemento cabeamento e dispositivos — 2º sobressolo', 'VB', 1, 3013.0600, 0, 3013.0600, 'G2', 'SDAI', 7),
      (v_t, '1.5.8', 'Complemento cabeamento e dispositivos — 3º sobressolo', 'VB', 1, 3013.0600, 0, 3013.0600, 'G3', 'SDAI', 8),
      (v_t, '1.5.9', 'Complemento cabeamento e dispositivos — lazer', 'VB', 1, 3013.0600, 0, 3013.0600, 'LAZER', 'SDAI', 9),
      (v_t, '1.5.10', 'Complemento cabeamento e dispositivos — panorâmico', 'VB', 1, 3013.0600, 0, 3013.0600, 'PANORÂMICO', 'SDAI', 10),
      (v_t, '1.5.11', 'Complemento cabeamento e dispositivos — halls pav. tipo (1º ao 36º)', 'PAV', 35, 829.0700, 0, 829.0700, 'TIPO', 'SDAI', 11),
      (v_t, '1.5.12', 'Complemento cabeamento e dispositivos — halls pav. tipo (1º ao 36º) — ajuste de centavos (última unidade)', 'PAV', 1, 828.9100, 0, 828.9100, 'TIPO', 'SDAI', 12),
      (v_t, '1.5.13', 'Complemento cabeamento e dispositivos — halls coberturas (37º e 38º)', 'VB', 1, 1676.3900, 0, 1676.3900, 'COBERTURA', 'SDAI', 13),
      (v_t, '1.5.14', 'Complemento cabeamento e dispositivos — rooftop + mezanino', 'VB', 1, 3213.8200, 0, 3213.8200, 'ROOFTOP', 'SDAI', 14),
      (v_t, '1.5.15', 'Complemento cabeamento e dispositivos — casa de máquinas / barrilete', 'VB', 1, 1944.5800, 0, 1944.5800, 'CASA DE MÁQ.', 'SDAI', 15),
      (v_t, '1.5.16', 'Complemento cabeamento e dispositivos — prumada vertical (48 pav.)', 'PAV', 47, 71.8700, 0, 71.8700, 'PAVIMENTOS', 'SDAI', 16),
      (v_t, '1.5.17', 'Complemento cabeamento e dispositivos — prumada vertical (48 pav.) — ajuste de centavos (última unidade)', 'PAV', 1, 71.7400, 0, 71.7400, 'PAVIMENTOS', 'SDAI', 17);
    INSERT INTO grupos_macro (contrato_id, codigo, nome, tipo_medicao, valor_contratado, valor_material, valor_servico, disciplina, ordem) VALUES (v_c, '2', 'SDAI — INTERIOR DOS APARTAMENTOS', 'servico', 721591.39, 0, 721591.39, 'SDAI', 2) RETURNING id INTO v_g;
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '2.1', 'SDAI APTOS — INFRAESTRUTURA (ELETRODUTOS, CAIXAS, FIXAÇÕES)', 373390.35, 0, 373390.35, 'SDAI', 1) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '2.1.1', 'Infraestrutura (eletrodutos, caixas, fixações) — apto tipo 1º ao 36º pav.', 'APTO', 36, 9826.0600, 0, 9826.0600, 'TIPO', 'SDAI', 1),
      (v_t, '2.1.2', 'Infraestrutura (eletrodutos, caixas, fixações) — cobertura inferior (37º pav.)', 'APTO', 1, 9826.0600, 0, 9826.0600, 'COBERTURA', 'SDAI', 2),
      (v_t, '2.1.3', 'Infraestrutura (eletrodutos, caixas, fixações) — cobertura superior (38º pav.)', 'APTO', 1, 9826.1300, 0, 9826.1300, 'COBERTURA', 'SDAI', 3);
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '2.2', 'SDAI APTOS — CABEAMENTO DE DETECÇÃO', 203652.28, 0, 203652.28, 'SDAI', 2) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '2.2.1', 'Cabeamento de detecção — apto tipo 1º ao 36º pav.', 'APTO', 36, 5359.2700, 0, 5359.2700, 'TIPO', 'SDAI', 1),
      (v_t, '2.2.2', 'Cabeamento de detecção — cobertura inferior (37º pav.)', 'APTO', 1, 5359.2700, 0, 5359.2700, 'COBERTURA', 'SDAI', 2),
      (v_t, '2.2.3', 'Cabeamento de detecção — cobertura superior (38º pav.)', 'APTO', 1, 5359.2900, 0, 5359.2900, 'COBERTURA', 'SDAI', 3);
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '2.3', 'SDAI APTOS — DISPOSITIVOS (14 DET. FUMAÇA, 1 TÉRMICO, 1 GÁS)', 144548.76, 0, 144548.76, 'SDAI', 3) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '2.3.1', 'Dispositivos (14 det. fumaça, 1 térmico, 1 gás) — apto tipo 1º ao 36º pav.', 'APTO', 36, 3803.9100, 0, 3803.9100, 'TIPO', 'SDAI', 1),
      (v_t, '2.3.2', 'Dispositivos (14 det. fumaça, 1 térmico, 1 gás) — cobertura inferior (37º pav.)', 'APTO', 1, 3803.9100, 0, 3803.9100, 'COBERTURA', 'SDAI', 2),
      (v_t, '2.3.3', 'Dispositivos (14 det. fumaça, 1 térmico, 1 gás) — cobertura superior (38º pav.)', 'APTO', 1, 3804.0900, 0, 3804.0900, 'COBERTURA', 'SDAI', 3);
    INSERT INTO grupos_macro (contrato_id, codigo, nome, tipo_medicao, valor_contratado, valor_material, valor_servico, disciplina, ordem) VALUES (v_c, '3', 'EXTRAVASOR DE ÁGUAS PLUVIAIS', 'servico', 30000.00, 0, 30000.00, 'HIDROSSANITÁRIA', 3) RETURNING id INTO v_g;
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '3.1', 'PERCURSO DO EXTRAVASOR (AV. BEIRA MAR → R. HISTORIADOR RAIMUNDO GIRÃO)', 30000.00, 0, 30000.00, 'HIDROSSANITÁRIA', 1) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '3.1.1', 'Extravasor PVC série R — tubos, conexões, suportação e furos em laje', 'VB', 1, 30000.0000, 0, 30000.0000, 'GERAL', 'HIDROSSANITÁRIA', 1);
    INSERT INTO grupos_macro (contrato_id, codigo, nome, tipo_medicao, valor_contratado, valor_material, valor_servico, disciplina, ordem) VALUES (v_c, '4', 'REVISÃO DE PROJETOS R02→R03 — AINDA NÃO APROVADO', 'servico', 260000.00, 0, 260000.00, 'HIDROSSANITÁRIA', 4) RETURNING id INTO v_g;
    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem) VALUES (v_g, '4.1', 'ACRÉSCIMOS DA REVISÃO R02→R03 (AINDA NÃO APROVADO)', 260000.00, 0, 260000.00, 'HIDROSSANITÁRIA', 1) RETURNING id INTO v_t;
    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES
      (v_t, '4.1.1', 'Elétrica — alimentação/distribuição (QB-DREN, esquema vertical, Panorâmico)', 'VB', 1, 13005.6500, 0, 13005.6500, 'GERAL', 'HIDROSSANITÁRIA', 1),
      (v_t, '4.1.2', 'Elétrica — alimentadores do QGBT (2º sobressolo)', 'VB', 1, 16080.5500, 0, 16080.5500, 'G2', 'HIDROSSANITÁRIA', 2),
      (v_t, '4.1.3', 'Quadros de comando de bombas de drenagem (2 un)', 'VB', 1, 10515.2900, 0, 10515.2900, 'SS4', 'HIDROSSANITÁRIA', 3),
      (v_t, '4.1.4', 'Água pluvial — prumadas AP01SB–AP04SB, grelhas, drenagens e recalque', 'VB', 1, 174505.3300, 0, 174505.3300, 'GERAL', 'HIDROSSANITÁRIA', 4),
      (v_t, '4.1.5', 'Hidráulica (água fria) — caixas 3.000 L, PPR piscina/spa/vestiários/rooftop', 'VB', 1, 40506.9500, 0, 40506.9500, 'GERAL', 'HIDROSSANITÁRIA', 5),
      (v_t, '4.1.6', 'Esgoto — copa e lavabos do rooftop inferior', 'VB', 1, 4052.0800, 0, 4052.0800, 'ROOFTOP', 'HIDROSSANITÁRIA', 6),
      (v_t, '4.1.7', 'Louças e metais (instalação) — lavabo PNE rooftop inferior', 'VB', 1, 1334.1500, 0, 1334.1500, 'ROOFTOP', 'HIDROSSANITÁRIA', 7);
  ELSE
    RAISE NOTICE 'Contrato 1424 já tem medição — planilha mantida';
  END IF;
END $$;
