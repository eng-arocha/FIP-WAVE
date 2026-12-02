"""
Gera supabase/migrations/088_carga_aditivos_fip.sql — os 4 contratos de aditivo
FIP (Informakon 1214, 1564, 1575 e 1424) com planilha própria.

Rodar:  python -I scripts/aditivos-fip/gerar-carga.py

Critérios (decididos com o Alex em 02/12/2026):
- Número do contrato = número do Informakon (3 pedidos aprovados + 1 solicitação).
- Fora: solicitação 1424/005 (R$ 20k remanejamento), Gás dos Aquecedores, Ralos de Cozinha.
- Todo o valor é medido como SERVIÇO (valor_servico_unit = preço cheio,
  material 0): a FIP fatura o aditivo inteiro pela medição, sem fat. direto.
- SDAI dividido conforme estudo QC FIP x Detecto R02 (ver docs/superpowers/specs/
  2026-12-02-aditivos-fip-design.md): área comum por pavimento na régua do
  grupo 16 do contrato original; aptos por unidade em 3 etapas.
- Valores fecham exatamente no Informakon; o resíduo de centavos vai na última linha.
"""
import sys
from decimal import Decimal as D, ROUND_HALF_UP
from pathlib import Path

C = D('0.01')
def r2(x): return D(x).quantize(C, ROUND_HALF_UP)

PAI = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'

# ── helpers ──────────────────────────────────────────────────────────────
def linha(desc, local, un, qtd, total):
    """Uma linha de planilha. Se total/qtd não fecha em centavos, quebra em
    (qtd-1) × unit + 1 × resíduo, para o valor contratado bater exato."""
    total = r2(total); qtd = D(qtd)
    unit = r2(total / qtd)
    if unit * qtd == total or qtd == 1:
        return [dict(desc=desc, local=local, un=un, qtd=qtd, unit=total / qtd if qtd == 1 else unit)]
    return [dict(desc=desc, local=local, un=un, qtd=qtd - 1, unit=unit),
            dict(desc=f'{desc} — ajuste de centavos (última unidade)', local=local, un=un, qtd=D(1),
                 unit=total - unit * (qtd - 1))]

def rateio(total, pesos):
    """Divide total pelos pesos; a última fatia absorve o resíduo."""
    total = r2(total); S = sum(D(p) for _, p in pesos); out = []; acc = D(0)
    for i, (k, p) in enumerate(pesos):
        v = r2(total * D(p) / S) if i < len(pesos) - 1 else total - acc
        acc += v; out.append((k, v))
    return out

# ── SDAI área comum (estudo QC R02) ─────────────────────────────────────
AC_TOTAL = D('348408.61')            # Informakon 1424/001
AC_FIP = D('366370.39')              # proposta FIP (líquida)
F = AC_TOTAL / AC_FIP
CENTRAL = r2(D('15452.91') * F)       # 1.12 + 1.29 + 1.30
KIT38 = r2(D('58441.34') * F)         # 1.24 + 1.25 + 1.26 + 1.34
FONTES = r2(D('51715.47') * F)        # 1.31 + 1.33 + composição 2
DIST = AC_TOTAL - CENTRAL - KIT38 - FONTES
FRAC_INFRA = D('141270.49') / D('240760.68')   # infra líquida / distribuído líquido
# peso de cada local = SDAI (grupo 16) do contrato original
PESOS_AC = [('SS4', '31389.28'), ('SS3', '25653.76'), ('SS2', '26260.48'), ('SS1', '26260.48'),
            ('TÉRREO', '42877.60'), ('G1', '28184.70'), ('G2', '12826.88'), ('G3', '12826.88'),
            ('LAZER', '12826.88'), ('PANORÂMICO', '12826.88'), ('TIPO', '127058.64'),
            ('COBERTURA', '7136.55'), ('ROOFTOP', '13681.53'), ('CASA DE MÁQ.', '8278.27'),
            ('PAVIMENTOS', '14685.38')]
NOME_LOCAL = {'SS4': '4º subsolo', 'SS3': '3º subsolo', 'SS2': '2º subsolo', 'SS1': '1º subsolo',
              'TÉRREO': 'térreo', 'G1': '1º sobressolo', 'G2': '2º sobressolo', 'G3': '3º sobressolo',
              'LAZER': 'lazer', 'PANORÂMICO': 'panorâmico', 'TIPO': 'halls pav. tipo (1º ao 36º)',
              'COBERTURA': 'halls coberturas (37º e 38º)', 'ROOFTOP': 'rooftop + mezanino',
              'CASA DE MÁQ.': 'casa de máquinas / barrilete', 'PAVIMENTOS': 'prumada vertical (48 pav.)'}
QTD_LOCAL = {'TIPO': ('PAV', 36), 'PAVIMENTOS': ('PAV', 48)}

def sdai_area_comum():
    tarefas = []
    tarefas.append(('CENTRAL DE ALARME ENDEREÇÁVEL 8 LAÇOS (TÉRREO)',
        linha('Central 8 laços + caixa MIO-520 + detector de lógica invertida', 'TÉRREO', 'UN', 1, CENTRAL)))
    kit = rateio(KIT38, [('TIPO', 36), ('COBERTURA', 2)])
    tarefas.append(('KIT DE MÓDULOS POR PAVIMENTO (MÓDULO DE ZONA, CAIXA 60x60, SOLENÓIDE 24V)',
        linha('Kit módulos + solenóide — pav. tipo 1º ao 36º', 'TIPO', 'PAV', 36, kit[0][1]) +
        linha('Kit módulos + solenóide — coberturas 37º e 38º', 'COBERTURA', 'PAV', 2, kit[1][1])))
    tarefas.append(('FONTES 24V 6A + CIRCUITO E TOMADAS DE ALIMENTAÇÃO',
        linha('Fonte 24V + caixa + circuito/tomada — pav. 3º, 8º, 13º, 18º, 23º, 28º, 33º e 37º',
              'PAVIMENTOS', 'UN', 8, FONTES)))
    por_local = rateio(DIST, PESOS_AC)
    infra, cabo = [], []
    for k, v in por_local:
        vi = r2(v * FRAC_INFRA); vc = v - vi
        un, q = QTD_LOCAL.get(k, ('VB', 1))
        infra += linha(f'Complemento infraestrutura (eletrodutos/caixas) — {NOME_LOCAL[k]}', k, un, q, vi)
        cabo += linha(f'Complemento cabeamento e dispositivos — {NOME_LOCAL[k]}', k, un, q, vc)
    tarefas.append(('COMPLEMENTO POR PAVIMENTO — INFRAESTRUTURA (8 LAÇOS)', infra))
    tarefas.append(('COMPLEMENTO POR PAVIMENTO — CABEAMENTO E DISPOSITIVOS', cabo))
    return tarefas

# ── SDAI apartamentos (38 = 36 tipo + cob. inf. 37º + cob. sup. 38º) ────
APTO_TOTAL = D('721591.39')          # Informakon 1424/002
ETAPAS_APTO = [('INFRAESTRUTURA (ELETRODUTOS, CAIXAS, FIXAÇÕES)', D('10332.63')),
               ('CABEAMENTO DE DETECÇÃO', D('5635.56')),
               ('DISPOSITIVOS (14 DET. FUMAÇA, 1 TÉRMICO, 1 GÁS)', D('4000.02'))]
def sdai_aptos():
    base = sum(v for _, v in ETAPAS_APTO)
    por_etapa = rateio(APTO_TOTAL, [(n, v) for n, v in ETAPAS_APTO])
    tarefas = []
    for n, v in por_etapa:
        u = r2(v / 38)
        tipo = u * 36; cinf = u; csup = v - tipo - cinf
        tarefas.append((f'SDAI APTOS — {n}', [
            dict(desc=f'{n.capitalize()} — apto tipo 1º ao 36º pav.', local='TIPO', un='APTO', qtd=D(36), unit=u),
            dict(desc=f'{n.capitalize()} — cobertura inferior (37º pav.)', local='COBERTURA', un='APTO', qtd=D(1), unit=cinf),
            dict(desc=f'{n.capitalize()} — cobertura superior (38º pav.)', local='COBERTURA', un='APTO', qtd=D(1), unit=csup),
        ]))
    return tarefas

# ── Revisão de projetos R02→R03 (ainda não aprovado) ────────────────────
R23_TOTAL = D('260000.00')
R23 = [('Elétrica — alimentação/distribuição (QB-DREN, esquema vertical, Panorâmico)', 'GERAL', '15655.34'),
       ('Elétrica — alimentadores do QGBT (2º sobressolo)', 'G2', '19356.70'),
       ('Quadros de comando de bombas de drenagem (2 un)', 'SS4', '12657.61'),
       ('Água pluvial — prumadas AP01SB–AP04SB, grelhas, drenagens e recalque', 'GERAL', '210057.98'),
       ('Hidráulica (água fria) — caixas 3.000 L, PPR piscina/spa/vestiários/rooftop', 'GERAL', '48759.59'),
       ('Esgoto — copa e lavabos do rooftop inferior', 'ROOFTOP', '4877.62'),
       ('Louças e metais (instalação) — lavabo PNE rooftop inferior', 'ROOFTOP', '1605.97')]

# ── definição dos 4 contratos ───────────────────────────────────────────
def contratos():
    v = []
    v.append(dict(numero='1214', ref='Pedido 1214', data='2026-04-10', nao_aprovado=D(0),
        descricao='Aditivo FIP — Calha em Magnelis (material)',
        escopo='Fornecimento de calha em Magnelis; térreo com eletrocalhas em alumínio e demais em Magnelis. Insumo 074843-000.',
        grupos=[('CALHA EM MAGNELIS (MATERIAL)', 'ELÉTRICA', [
            ('CALHA EM MAGNELIS', linha('Calha em Magnelis — térreo em alumínio, demais em Magnelis', 'GERAL', 'VB', 1, '245000.00'))])]))
    v.append(dict(numero='1564', ref='Pedido 1564', data='2026-10-09', nao_aprovado=D(0),
        descricao='Aditivo FIP — Retrolavagem da piscina e ralos dos apartamentos',
        escopo='Itens 1564/001 retrolavagem da piscina (075381), 1564/002 ralos de varanda e área de serviço (075377), 1564/003 ralos lineares dos WCs (075376).',
        grupos=[
            ('RETROLAVAGEM DA PISCINA', 'HIDROSSANITÁRIA', [
                ('ENCAMINHAMENTO DA RETROLAVAGEM', linha('Tubulação de retrolavagem PVC 60/50 mm — trecho no térreo', 'TÉRREO', 'VB', 1, '7888.21'))]),
            ('RALOS DE VARANDA E ÁREA DE SERVIÇO', 'HIDROSSANITÁRIA', [
                ('ACRÉSCIMO DE RALOS — VARANDA E SERVIÇO',
                 linha('Ralos de varanda e área de serviço — apto 1º ao 37º pav.', 'TIPO', 'APTO', 37, D('8169.06') * 37) +
                 linha('Ralos de varanda — duplex 38º pav.', 'COBERTURA', 'APTO', 1, D('310424.25') - D('8169.06') * 37))]),
            ('RALOS LINEARES DOS WCs', 'HIDROSSANITÁRIA', [
                ('ALTERAÇÃO RALO LINEAR P/ 100 MM', linha('Ralo linear dos WCs — apto 1º ao 37º pav.', 'TIPO', 'APTO', 37, '161973.05'))]),
        ]))
    sprk = rateio(D('9127.34'), [('ROOFTOP', 10), ('MEZANINO ROOFTOP', 34), ('PANORÂMICO', 35), ('LAZER', 30), ('TÉRREO', 29)])
    qt = {'ROOFTOP': 10, 'MEZANINO ROOFTOP': 34, 'PANORÂMICO': 35, 'LAZER': 30, 'TÉRREO': 29}
    v.append(dict(numero='1575', ref='Pedido 1575', data='2026-10-19', nao_aprovado=D(0),
        descricao='Aditivo FIP — Shaft casal e sprinklers das áreas comuns',
        escopo='Itens 1575/001 alteração da posição do shaft casal (075431) e 1575/002 substituição do modelo de sprinkler das áreas comuns (075448).',
        grupos=[
            ('ALTERAÇÃO DA POSIÇÃO DO SHAFT CASAL', 'HIDROSSANITÁRIA', [
                ('RETRABALHO DO SHAFT CASAL', linha('Retrabalho do shaft casal — 1º ao 8º pav. (já executados)', 'TIPO', 'PAV', 8, '40000.00'))]),
            ('SPRINKLERS — TROCA POR EMBUTIR (MATERIAL)', 'INCÊNDIO', [
                ('SPRINKLER EMBUTIR 57°C K-80 (LÍQUIDO DA TROCA)',
                 [x for k, val in sprk for x in linha(f'Sprinklers embutir — {k.lower()} ({qt[k]} un)',
                                                     'ROOFTOP' if k == 'MEZANINO ROOFTOP' else k, 'VB', 1, val)])]),
        ]))
    r23 = rateio(R23_TOTAL, [(d, val) for d, _, val in R23])
    v.append(dict(numero='1424', ref='Solicitação 1424', data='2026-11-30', nao_aprovado=R23_TOTAL,
        descricao='Aditivo FIP — SDAI, extravasor pluvial e revisão de projetos R02→R03',
        escopo='Solicitação 1424: 001 SDAI área comum (075378), 002 SDAI interno aos apartamentos (075380), 003 extravasor de água pluvial (075520), 004 revisão de projetos R02→R03 (075521, AINDA NÃO APROVADO). Item 005 (R$ 20.000, remanejamento de tubulação) fora deste contrato.',
        grupos=[
            ('SDAI — ÁREA COMUM (COMPLEMENTO 8 LAÇOS)', 'SDAI', sdai_area_comum()),
            ('SDAI — INTERIOR DOS APARTAMENTOS', 'SDAI', sdai_aptos()),
            ('EXTRAVASOR DE ÁGUAS PLUVIAIS', 'HIDROSSANITÁRIA', [
                ('PERCURSO DO EXTRAVASOR (AV. BEIRA MAR → R. HISTORIADOR RAIMUNDO GIRÃO)',
                 linha('Extravasor PVC série R — tubos, conexões, suportação e furos em laje', 'GERAL', 'VB', 1, '30000.00'))]),
            ('REVISÃO DE PROJETOS R02→R03 — AINDA NÃO APROVADO', 'HIDROSSANITÁRIA', [
                ('ACRÉSCIMOS DA REVISÃO R02→R03 (AINDA NÃO APROVADO)',
                 [x for (d, val), (_, loc, _) in zip(r23, R23) for x in linha(d, loc, 'VB', 1, val)])]),
        ]))
    return v

ESPERADO = {'1214': D('245000.00'), '1564': D('480285.51'), '1575': D('49127.34'), '1424': D('1360000.00')}

def q(s): return "'" + str(s).replace("'", "''") + "'"

def main():
    out = ["-- 088 — Carga dos 4 contratos de aditivo FIP (GERADO por scripts/aditivos-fip/gerar-carga.py)",
           "-- Idempotente: recria a planilha só de contrato que ainda não tem medição.",
           "-- Depende da 087 (contrato_pai_id, informakon_referencia, valor_nao_aprovado).",
           "DO $$", "DECLARE", "  v_pai contratos%ROWTYPE;", "  v_c uuid; v_g uuid; v_t uuid;", "BEGIN",
           f"  SELECT * INTO v_pai FROM contratos WHERE id = '{PAI}';",
           "  IF NOT FOUND THEN RAISE EXCEPTION 'Contrato original % não encontrado', '" + PAI + "'; END IF;"]
    resumo = []
    for c in contratos():
        tot = D(0); body = []
        for gi, (gnome, disc, tarefas) in enumerate(c['grupos'], 1):
            gtot = sum(l['qtd'] * l['unit'] for _, ls in tarefas for l in ls)
            gtot = r2(gtot); tot += gtot
            body.append(f"    INSERT INTO grupos_macro (contrato_id, codigo, nome, tipo_medicao, valor_contratado, valor_material, valor_servico, disciplina, ordem)"
                        f" VALUES (v_c, '{gi}', {q(gnome)}, 'servico', {gtot}, 0, {gtot}, {q(disc)}, {gi}) RETURNING id INTO v_g;")
            for ti, (tnome, ls) in enumerate(tarefas, 1):
                ttot = r2(sum(l['qtd'] * l['unit'] for l in ls))
                body.append(f"    INSERT INTO tarefas (grupo_macro_id, codigo, nome, valor_total, valor_material, valor_servico, disciplina, ordem)"
                            f" VALUES (v_g, '{gi}.{ti}', {q(tnome)}, {ttot}, 0, {ttot}, {q(disc)}, {ti}) RETURNING id INTO v_t;")
                vals = []
                for di, l in enumerate(ls, 1):
                    u = D(l['unit']).quantize(D('0.0001'), ROUND_HALF_UP)
                    assert r2(u * l['qtd']) == r2(l['unit'] * l['qtd']), (c['numero'], l)
                    vals.append(f"      (v_t, '{gi}.{ti}.{di}', {q(l['desc'])}, {q(l['un'])}, {l['qtd']}, {u}, 0, {u}, {q(l['local'])}, {q(disc)}, {di})")
                body.append("    INSERT INTO detalhamentos (tarefa_id, codigo, descricao, unidade, quantidade_contratada, valor_unitario, valor_material_unit, valor_servico_unit, local, disciplina, ordem) VALUES\n" + ",\n".join(vals) + ";")
        tot = r2(tot)
        if tot != ESPERADO[c['numero']]:
            sys.exit(f"ERRO: contrato {c['numero']} soma {tot}, esperado {ESPERADO[c['numero']]}")
        resumo.append((c['numero'], tot))
        out += [f"  -- ── {c['numero']} · {c['descricao']} · R$ {tot}",
                f"  SELECT id INTO v_c FROM contratos WHERE numero = '{c['numero']}';",
                "  IF v_c IS NULL THEN",
                "    INSERT INTO contratos (numero, descricao, escopo, objeto, contratante_id, contratado_id, tipo, valor_total, valor_servicos, valor_material_direto,",
                "      data_inicio, data_fim, status, local_obra, fiscal_obra, email_fiscal, percentual_retencao, contrato_pai_id, informakon_referencia, valor_nao_aprovado, observacoes)",
                f"    VALUES ('{c['numero']}', {q(c['descricao'])}, {q(c['escopo'])}, {q(c['descricao'])}, v_pai.contratante_id, v_pai.contratado_id, 'global', {tot}, {tot}, 0,",
                f"      '{c['data']}', v_pai.data_fim, 'ativo', v_pai.local_obra, v_pai.fiscal_obra, v_pai.email_fiscal, v_pai.percentual_retencao, v_pai.id, {q(c['ref'])}, {c['nao_aprovado']},",
                f"      {q('Aditivo do contrato ' )} || v_pai.numero || {q('. Valor integral medido como serviço (FIP fatura pela medição).')})",
                "    RETURNING id INTO v_c;",
                "  ELSE",
                f"    UPDATE contratos SET descricao = {q(c['descricao'])}, escopo = {q(c['escopo'])}, valor_total = {tot}, valor_servicos = {tot}, valor_material_direto = 0,",
                f"      contrato_pai_id = v_pai.id, informakon_referencia = {q(c['ref'])}, valor_nao_aprovado = {c['nao_aprovado']}, updated_at = now() WHERE id = v_c;",
                "  END IF;",
                "  -- vínculos de usuário do contrato original valem para o aditivo",
                "  INSERT INTO usuarios_contratos (usuario_id, contrato_id)",
                "    SELECT uc.usuario_id, v_c FROM usuarios_contratos uc WHERE uc.contrato_id = v_pai.id",
                "      AND NOT EXISTS (SELECT 1 FROM usuarios_contratos x WHERE x.usuario_id = uc.usuario_id AND x.contrato_id = v_c);",
                "  IF NOT EXISTS (SELECT 1 FROM medicoes WHERE contrato_id = v_c) THEN",
                "    DELETE FROM grupos_macro WHERE contrato_id = v_c;"] + body + [
                "  ELSE",
                f"    RAISE NOTICE 'Contrato {c['numero']} já tem medição — planilha mantida';",
                "  END IF;"]
    out += ["END $$;", ""]
    Path('supabase/migrations/088_carga_aditivos_fip.sql').write_text("\n".join(out), encoding='utf-8')
    for n, t in resumo: print(n, t)
    print('TOTAL', sum(t for _, t in resumo))

if __name__ == '__main__':
    main()
