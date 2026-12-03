# Aditivos FIP como contratos próprios — 02/12/2026

## Por quê
A FIP tem aditivos aprovados que precisam ser medidos e controlados no site
sem se misturar com o contrato original WAVE-2025-001 (planilha, saldo,
dashboard).

## Decisões (Alex, 02/12/2026)
- **Um contrato por número do Informakon**: 3 pedidos aprovados (1214, 1564,
  1575) e 1 solicitação ainda sem pedido (1424). Cada linha do Informakon vira
  um grupo dentro do contrato.
- **Fora**: solicitação 1424/005 (R$ 20.000, remanejamento de tubulação),
  "Infraestrutura de Gás dos Aquecedores" e "Ralos de Cozinha" (têm PDF, mas
  não estão no Informakon).
- **Revisão R02→R03**: entra no 1424 pelo valor do Informakon (R$ 260.000,
  83,07% do PDF de R$ 312.970,81), rateado nos 7 grupos do PDF, marcada
  "AINDA NÃO APROVADO" (`contratos.valor_nao_aprovado`).
- **SDAI**: divisão do Informakon (área comum R$ 348.408,61; aptos
  R$ 721.591,39), não a do PDF assinado.
- **Vínculo**: `contratos.contrato_pai_id` → contrato original (migration 087).
- **Dashboard global**: os cards somam só os contratos principais; os
  aditivos aparecem numa linha própria "Aditivos" com total, medido e saldo.
- **Tudo medido como serviço**: `valor_servico_unit` = preço cheio,
  material 0. A FIP fatura o aditivo inteiro pela medição (sem faturamento
  direto), então a medição paga o valor cheio e não pede NF de material.

## Critério de medição
| Contrato | Item | Critério |
|---|---|---|
| 1214 | Calha em Magnelis | 1 VB R$ 245.000 |
| 1564 | Retrolavagem | 1 VB térreo R$ 7.888,21 |
| 1564 | Ralos varanda/serviço | 37 aptos (1º–37º) × 8.169,06 + duplex 38º 8.169,03 |
| 1564 | Ralos lineares WCs | 37 aptos × 4.377,65 |
| 1575 | Shaft casal | 8 pav. (1º–8º) × 5.000 — só o retrabalho executado |
| 1575 | Sprinklers | líquido R$ 9.127,34 rateado nos 5 locais pela qtd (10/34/35/30/29) |
| 1424 | SDAI área comum | ver abaixo |
| 1424 | SDAI aptos | 38 aptos (36 tipo + cob. 37º + cob. 38º) em 3 etapas |
| 1424 | Extravasor | 1 VB R$ 30.000 |
| 1424 | Revisão R02→R03 | 7 VB (grupos do PDF) × fator 0,8307 |

### SDAI — estudo QC FIP x Detecto R02 (pasta ADITIVOS EM APROVAÇÃO\SDAI)
- O desconto que a FIP aplicou (R$ 402.774,19) é exatamente o grupo 16 do
  contrato original, pavimento por pavimento.
- Bruto FIP × original, por etapa: infra +141.270,49; cabeamento
  +113.567,11; dispositivos −14.076,92; central +15.452,91; kit por pavimento
  tipo (módulo de zona, caixa 60×60, solenóide ×38) +58.441,34; fontes 24V +
  circuito +51.715,47 = 366.370,39 (proposta). Escala ×0,95097 para o
  Informakon.
- **Área comum**: central no térreo (1 un); kit nos 38 pavimentos; fontes
  nos 8 pavimentos do projeto (3º, 8º, 13º, 18º, 23º, 28º, 33º, 37º); o
  restante (infra + cabeamento − dispositivos) por pavimento na proporção do
  grupo 16 original, em 2 etapas (infra 58,7% / cabeamento e dispositivos
  41,3%). Rejeitado: concentrar no térreo/prumada (antecipa pagamento sem
  base na composição).
- **Aptos**: valor igual por unidade (a FIP orçou 19.968,21 × 38), em 3
  etapas pela composição unitária: infra 51,75%, cabeamento 28,22%,
  dispositivos 20,03%.

## Implementação
- `supabase/migrations/087_contratos_aditivos.sql` — colunas.
- `supabase/migrations/088_carga_aditivos_fip.sql` — carga, GERADA por
  `scripts/aditivos-fip/gerar-carga.py` (fecha os centavos; idempotente; não
  recria planilha de contrato que já tem medição).
- `app/api/dashboard/route.ts`, `hierarquia/route.ts`, `dashboard/page.tsx`,
  `contratos/page.tsx`.

## Dívidas / pendências
- ~~Valores já recebidos no Informakon~~ — FEITO (03/12/2026, migration 089):
  medição nº 1 histórica, `aprovado`, data = "Data de Entrada" do Informakon.
  1214 = 1 VB (05/2026); 1564 = 9,772652 aptos no 2.1.1 + 9 aptos no 3.1.1
  (10/2026); 1575 = 7,6 pav. no 1.1.1 (11/2026). Sem pedido Wave e sem
  retenção (já pago fora do site). A próxima medição de cada aditivo é a nº 2
  e passa pelo fluxo normal.
- **Aprovação de medição exige retrato do Informakon importado** para o
  contrato (`assertRetratoInformakonImportado`, 409 INFORMAKON_PENDENTE). Cada
  aditivo precisa do seu retrato antes da 1ª aprovação.
- Quando a R02→R03 for autorizada, zerar `valor_nao_aprovado` do 1424.
- Gás dos Aquecedores e Ralos de Cozinha: cadastrar quando entrarem no
  Informakon (rodar o gerador com o novo contrato).
