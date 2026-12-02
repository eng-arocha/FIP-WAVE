import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { apiError } from '@/lib/api/error-response'
import { calcularInformaconData } from '@/lib/db/informacon-data'
import { ehPedidoDeServicoWave } from '@/lib/db/saldo-detalhamento'

/**
 * Status de uma medição que já foi enviada mas ainda não foi aprovada. São
 * as que entram na simulação do dashboard ("como fica se aprovar").
 */
const STATUS_EM_APROVACAO = ['submetido', 'em_analise', 'autorizado']

export async function GET() {
  try {
    const supabase = await createClient()
    const admin = createAdminClient()

    // Aditivos (contrato_pai_id preenchido, migration 087) são contratos
    // próprios: os cards do dashboard global somam só os contratos
    // principais, e os aditivos vão num bloco separado (`aditivos`). Sem a
    // coluna no banco, nenhum contrato é tratado como aditivo.
    let aditivosCad: any[] = []
    {
      const { data: cads, error: cadErr } = await admin
        .from('contratos')
        .select('id, numero, descricao, valor_total, status, contrato_pai_id, informakon_referencia, valor_nao_aprovado')
        .not('contrato_pai_id', 'is', null)
      if (!cadErr) aditivosCad = cads || []
    }
    const aditivoIds = new Set<string>(aditivosCad.map((c: any) => String(c.id)))
    const ehAditivo = (contratoId: unknown) => contratoId != null && aditivoIds.has(String(contratoId))

    const [
      { data: contratos },
      { data: medicoesPendentes },
      { data: grupos },
      { data: solsAprovadasRaw },
      { data: contratosRaw },
      { data: allNfsRaw },
      medicoesAprovadasComItens,
      { data: medicoesEmAprovacao },
      { data: itensEncerradosRaw },
    ] = await Promise.all([
      supabase.from('vw_resumo_contrato').select('*'),
      supabase.from('medicoes')
        .select(`*, contrato:contratos(id, numero, descricao)`)
        .in('status', ['submetido', 'em_analise', 'aprovado', 'rejeitado'])
        .order('created_at', { ascending: false })
        .limit(8),
      supabase.from('vw_medicao_grupo').select('*'),
      // Pedido excluído (deletado_em) não conta: o soft delete mantém o status
      // 'aprovado', e sem este filtro o pedido apagado seguia somando no card.
      admin.from('solicitacoes_fat_direto')
        .select('id, contrato_id, valor_total, tipo, fornecedor_cnpj, fornecedor_razao_social')
        .eq('status', 'aprovado')
        .is('deletado_em', null),
      admin.from('contratos').select('id, valor_servicos, valor_material_direto').eq('status', 'ativo'),
      admin.from('notas_fiscais_fat_direto')
        .select(`valor, status,
          solicitacao:solicitacoes_fat_direto!solicitacao_id ( contrato_id, tipo, fornecedor_cnpj, fornecedor_razao_social, deletado_em )`)
        .neq('status', 'cancelada'),
      // Medições aprovadas + itens + valor_unit mat/serv pra calcular split
      // 'Medição de Serviço' (= MO) vs 'Fat. Direto Medido' (= material).
      // Source-of-truth pra os 4 cards de medição do dashboard (spec 2026-05-06).
      admin.from('medicoes')
        .select(`id, status, contrato_id, valor_total, valor_material_correspondente,
          medicao_itens (
            quantidade_medida,
            detalhamento:detalhamentos ( valor_material_unit, valor_servico_unit )
          )
        `)
        .eq('status', 'aprovado'),
      admin.from('medicoes')
        .select(`id, numero, status, contrato_id, periodo_referencia, material_fat_direto_id,
          medicao_itens (
            quantidade_medida,
            detalhamento:detalhamentos ( valor_material_unit, valor_servico_unit )
          )
        `)
        .in('status', STATUS_EM_APROVACAO)
        .order('numero'),
      // Pedidos encerrados (migration 050): saem de 'aprovado', mas o que não
      // foi devolvido continua consumido. Entram no Saldo Global.
      admin.from('itens_solicitacao_fat_direto')
        .select('valor_total, valor_devolvido, solicitacoes_fat_direto!inner(contrato_id, status, deletado_em, tipo, fornecedor_cnpj, fornecedor_razao_social)')
        .eq('solicitacoes_fat_direto.status', 'encerrado')
        .is('solicitacoes_fat_direto.deletado_em', null),
    ])

    // Os cards de Faturamento Direto medem MATERIAL contra o valor de material
    // do contrato. O pedido `wave_servico` (NF de serviço da Wave) mora na
    // mesma tabela, mas consome MÃO DE OBRA — e esse consumo já está no card
    // "Medição de Serviço". Somá-lo aqui inflava Sol. Aprovadas / NF Lançadas
    // e descontava o serviço duas vezes do Saldo Global. Mesmo filtro de
    // lib/db/dashboard.ts (Visão Geral) e /acompanhamento.
    const solsAprovadas = (solsAprovadasRaw || []).filter((s: any) => !ehPedidoDeServicoWave(s) && !ehAditivo(s.contrato_id))
    const allNfs = (allNfsRaw || []).filter((nf: any) => {
      const sol = Array.isArray(nf.solicitacao) ? nf.solicitacao[0] : nf.solicitacao
      if (!sol) return true
      return !sol.deletado_em && !ehPedidoDeServicoWave(sol) && !ehAditivo(sol.contrato_id)
    })
    const itensEncerrados = (itensEncerradosRaw || []).filter((it: any) => {
      const sol = Array.isArray(it.solicitacoes_fat_direto) ? it.solicitacoes_fat_direto[0] : it.solicitacoes_fat_direto
      return !ehPedidoDeServicoWave(sol || {}) && !ehAditivo(sol?.contrato_id)
    })
    const contratosPrincipais = (contratos || []).filter((c: any) => !ehAditivo(c.contrato_id))
    const gruposPrincipais = (grupos || []).filter((g: any) => !ehAditivo(g.contrato_id))

    // NFs de solicitações aprovadas (para Medição Fat. Direto legado)
    let totalNfFatDireto = 0
    if (solsAprovadas && solsAprovadas.length > 0) {
      const solIds = solsAprovadas.map((s: any) => s.id)
      const { data: nfsAprov } = await admin
        .from('notas_fiscais_fat_direto')
        .select('valor, status')
        .in('solicitacao_id', solIds)
        .neq('status', 'cancelada')
      totalNfFatDireto = (nfsAprov || []).reduce((acc: number, nf: any) => acc + (nf.valor || 0), 0)
    }

    // Soma de TODAS as NFs lançadas que reservam saldo (a query já exclui
    // 'cancelada' — o estado terminal do workflow desde a migration 065).
    const totalNfsLancadas = (allNfs || []).reduce((acc: number, nf: any) => acc + (nf.valor || 0), 0)

    // Soma de solicitações aprovadas (valor_total)
    const totalSolAprovadas = (solsAprovadas || []).reduce((acc: number, s: any) => acc + (s.valor_total || 0), 0)

    // Consumo efetivo dos pedidos encerrados = valor − devolvido.
    const totalSolEncerradas = Math.round((itensEncerrados || []).reduce(
      (acc: number, it: any) => acc + Number(it.valor_total || 0) - Number(it.valor_devolvido || 0), 0,
    ) * 100) / 100

    // Valor de serviços e material direto dos contratos ativos
    const contratosRawPrincipais = (contratosRaw || []).filter((c: any) => !ehAditivo(c.id))
    const valorServicos       = contratosRawPrincipais.reduce((acc: number, c: any) => acc + (c.valor_servicos || 0), 0)
    const valorMaterialDireto = contratosRawPrincipais.reduce((acc: number, c: any) => acc + (c.valor_material_direto || 0), 0)

    // Retenção contratual acumulada — fonte primária: livro-razão
    // (retencao_movimentos, migration 062). Reporta o TOTAL CREDITADO
    // na história (= 5% × tudo que foi medido até hoje), nao o saldo
    // atual (que pode estar zerado por compensações nas NFs Wave).
    // UX: usuário quer ver 'quanto já retive', não 'quanto resta'.
    // Fallback: coluna legacy valor_retencao_garantia (migration 051) +
    // estimativa via 5% × valor_total das medicoes aprovadas, se
    // livro-razão ainda nao tiver entradas.
    let totalRetencao = 0
    let qtdMedicoesComRetencao = 0
    let temLivroRazao = false

    // Fonte primária: o próprio livro-razão. "Quanto já retive" = créditos
    // − estornos de crédito. `reversao_debito` NÃO é retenção nova: desfaz um
    // débito (NF Wave). A RPC `retencao_dashboard_summary` soma
    // `reversao_debito` em `total_creditos` e não abate `reversao_credito` —
    // com os ajustes do manual-fix 096 isso inflava o card em 2 × 1.595,84.
    // A RPC fica só como fallback (schema cache stale do PostgREST).
    {
      const { data: movimentos, error: movErr } = await admin
        .from('retencao_movimentos')
        .select('tipo, valor, origem_tipo, origem_id, contrato_id')

      if (!movErr && movimentos && movimentos.length > 0) {
        temLivroRazao = true
        const medicoesComCredito = new Set<string>()
        let totalCreditado = 0
        for (const mv of movimentos as any[]) {
          if (ehAditivo(mv.contrato_id)) continue
          const v = Number(mv.valor || 0)
          if (mv.tipo === 'credito') {
            totalCreditado += v
            if (mv.origem_tipo === 'medicao_aprovada' && mv.origem_id) {
              medicoesComCredito.add(mv.origem_id)
            }
          } else if (mv.tipo === 'reversao_credito') {
            totalCreditado -= v
          }
        }
        totalRetencao = Math.round(totalCreditado * 100) / 100
        qtdMedicoesComRetencao = medicoesComCredito.size
      }
    }

    if (!temLivroRazao) {
      try {
        const { data: rpc, error: rpcErr } = await admin
          .rpc('retencao_dashboard_summary')
          .single()
        if (!rpcErr && rpc) {
          const payload = rpc as any
          totalRetencao = Number(payload.total_creditos || 0)
          qtdMedicoesComRetencao = Number(payload.qtd_medicoes_com_credito || 0)
          temLivroRazao = totalRetencao > 0 || qtdMedicoesComRetencao > 0
        }
      } catch {/* segue pra estimativa */}
    }

    // Split medição: serviço (MO) × material.
    //
    // Fonte preferida: o snapshot congelado na aprovação
    // (`medicoes.valor_material_correspondente` + `valor_total`). O recálculo
    // ao vivo a partir de medicao_itens × detalhamentos usa o preço unitário
    // de HOJE — se o orçamento for editado depois da aprovação, o dashboard
    // passa a mostrar números diferentes dos que foram aprovados e pagos.
    // Aconteceu na MED-003: R$ 8.769,42 migraram de serviço pra material meses
    // depois da aprovação, jogando o card "Fat. Direto Medido" pra cima e o
    // "Medição de Serviço" pra baixo, sem que nada tivesse sido medido.
    // Mesma trava aplicada em lib/db/informacon-data.ts.
    //
    // `valor_material_correspondente > 0` exclui as medições aprovadas antes
    // de a coluna existir (MED-001, MED-002), onde ela ficou gravada como 0 —
    // ali não há snapshot pra respeitar e o cálculo ao vivo segue valendo.
    // Também não se usa `valor_total` dessas medições: ele foi gravado por uma
    // fórmula antiga e está incompleto.
    let totalServicoMedido = 0
    let totalMaterialMedido = 0
    /** Por medição aprovada: mat + serv na mesma régua usada nos cards. */
    const totalPorMedicao = new Map<string, number>()
    /** Idem, somado por contrato — alimenta o card de contrato. */
    const totalPorContrato = new Map<string, number>()
    const medsAgg = (medicoesAprovadasComItens?.data || []) as any[]
    for (const m of medsAgg) {
      let mat = 0
      let serv = 0
      const matCongelado = Number(m.valor_material_correspondente ?? NaN)
      const totalCongelado = Number(m.valor_total ?? NaN)
      if (Number.isFinite(matCongelado) && matCongelado > 0 && Number.isFinite(totalCongelado)) {
        mat = matCongelado
        serv = Math.max(0, totalCongelado - matCongelado)
      } else {
        for (const it of (m.medicao_itens || []) as any[]) {
          const qtde = Number(it.quantidade_medida || 0)
          mat  += qtde * Number(it.detalhamento?.valor_material_unit || 0)
          serv += qtde * Number(it.detalhamento?.valor_servico_unit || 0)
        }
      }
      if (m.id) totalPorMedicao.set(String(m.id), Math.round((mat + serv) * 100) / 100)
      if (m.contrato_id) {
        const k = String(m.contrato_id)
        totalPorContrato.set(k, (totalPorContrato.get(k) ?? 0) + mat + serv)
      }
      // Medição de aditivo fica no card do próprio contrato e no bloco de
      // aditivos — não entra nos totais globais do contrato principal.
      if (ehAditivo(m.contrato_id)) continue
      totalMaterialMedido += mat
      totalServicoMedido  += serv
    }
    const totalMedicao = Math.round((totalMaterialMedido + totalServicoMedido) * 100) / 100
    totalMaterialMedido = Math.round(totalMaterialMedido * 100) / 100
    totalServicoMedido  = Math.round(totalServicoMedido  * 100) / 100

    // Sem livro-razão (062 nao aplicada ou RPC ausente): estima retenção
    // como 5% × totalMedicao (FORMULA NOVA spec 2026-05-06 = mat + serv,
    // já calculado acima via split). NÃO usa medicoes.valor_total (formula
    // antiga) que daria número errado pra MED-001 antiga.
    if (!temLivroRazao && totalMedicao > 0) {
      const { data: cPct } = await admin
        .from('contratos')
        .select('percentual_retencao')
        .eq('status', 'ativo')
        .limit(1)
        .single()
      const pct = Number((cPct as any)?.percentual_retencao ?? 5)
      totalRetencao = Math.round(totalMedicao * (pct / 100) * 100) / 100
      qtdMedicoesComRetencao = qtdMedicoesComRetencao || medsAgg.length
    }

    // Retenção prevista total da obra = 5% × valor_total contrato (= mat +
    // serv). NF Wave SPE de retenção emitida no encerramento equivale a 5%
    // de TUDO que foi medido durante a obra.
    const retencaoPrevistaFinal = Math.round((valorServicos + valorMaterialDireto) * 0.05 * 100) / 100

    // "Medições Recentes": `medicoes.valor_total` das medições antigas foi
    // gravado pela fórmula anterior à spec 2026-05-06 (só serviço, sem o item
    // 19 Administração), então a MED-001 aparecia como R$ 262.922,07 ao lado
    // da MED-004 com R$ 805.520,27 — grandezas diferentes na mesma lista.
    // O backfill foi descartado de propósito (§4.2 da spec, Opção 2) e hoje
    // seria pior: `valor_total` entra no `boletim_hash` dos boletins já
    // emitidos, e mexer nele invalidaria a verificação pública em
    // /verificar/[hash]. Por isso a régua é aplicada só na EXIBIÇÃO.
    const medicoesRecentes = (medicoesPendentes || []).map((m: any) => ({
      ...m,
      valor_total_exibicao: totalPorMedicao.get(String(m.id)) ?? m.valor_total,
    }))

    // Card do contrato: `vw_resumo_contrato.valor_medido` é SUM(valor_total)
    // das medições aprovadas, e por isso herda o problema da MED-001/002
    // (fórmula antiga, só serviço). Isso fazia o card mostrar avanço de 9,4%
    // contra os 10,1% do card "Medição Total" logo acima, na mesma tela.
    // Reexpõe medido/saldo/percentual na régua única (mat + serv medido).
    const contratosAlinhados = contratosPrincipais.map((c: any) => {
      const medido = totalPorContrato.get(String(c.contrato_id))
      if (medido === undefined) return c
      const contratado = Number(c.valor_contratado || 0)
      const medidoR = Math.round(medido * 100) / 100
      return {
        ...c,
        valor_medido: medidoR,
        saldo: Math.round((contratado - medidoR) * 100) / 100,
        percentual_medido: contratado > 0 ? (medidoR / contratado) * 100 : 0,
      }
    })

    // Simulação: medições enviadas e ainda não aprovadas. Nada daqui entra
    // nos totais acima — vai num bloco à parte que a tela soma só quando o
    // usuário liga a chave "Simular medição em aprovação".
    //
    // Usa `calcularInformaconData`, a MESMA função que a rota de aprovação
    // chama pra gravar o snapshot e o crédito de retenção. Assim o número
    // simulado é o número que vai ser gravado se a medição for aprovada
    // como está. Se o cálculo falhar (ex.: Informakon pendente), cai no
    // cálculo ao vivo itens × preço unitário, igual ao das aprovadas antigas.
    const pctRetencaoPadrao = 5
    const r2 = (n: number) => Math.round(n * 100) / 100

    // NF FIP da medição: o pedido `fip_material` criado no portão 1 e ligado
    // em `medicoes.material_fat_direto_id`. Antes do portão 1 ainda não há
    // pedido — vale o "FIP precisa emitir" do boletim.
    async function valorPedidoFip(pedidoId: string | null | undefined): Promise<number | null> {
      if (!pedidoId) return null
      const { data } = await admin
        .from('solicitacoes_fat_direto')
        .select('valor_total, deletado_em')
        .eq('id', pedidoId)
        .maybeSingle()
      if (!data || (data as any).deletado_em) return null
      return Number((data as any).valor_total || 0)
    }

    const simMedicoes = await Promise.all(
      ((medicoesEmAprovacao || []) as any[]).filter((m) => !ehAditivo(m.contrato_id)).map(async (m) => {
        let mat = 0
        let serv = 0
        let ret = 0
        let estimado = false
        // O que a FIP fatura nesta medição: NF de serviço (Wave, líquida) +
        // NF de material FIP. Nunca o contratual — ele inclui material de
        // terceiros pago direto ao fornecedor e cria expectativa errada.
        let nfServico = 0
        let nfFip = 0
        try {
          const info = await calcularInformaconData(admin, String(m.contrato_id), String(m.id))
          if (!info) throw new Error('sem dados')
          mat = info.totais.material_medido
          serv = info.totais.servico_medido
          ret = info.totais.retencao
          nfServico = info.totais.servico_liquido
          nfFip = (await valorPedidoFip(m.material_fat_direto_id)) ?? info.totais.fip_faturar
        } catch {
          estimado = true
          for (const it of (m.medicao_itens || []) as any[]) {
            const qtde = Number(it.quantidade_medida || 0)
            mat  += qtde * Number(it.detalhamento?.valor_material_unit || 0)
            serv += qtde * Number(it.detalhamento?.valor_servico_unit || 0)
          }
          ret = (mat + serv) * (pctRetencaoPadrao / 100)
          nfServico = serv - ret
          nfFip = (await valorPedidoFip(m.material_fat_direto_id)) ?? 0
        }
        return {
          id: m.id,
          numero: m.numero,
          status: m.status,
          contrato_id: m.contrato_id,
          periodo_referencia: m.periodo_referencia,
          material: r2(mat),
          servico: r2(serv),
          total: r2(mat + serv),
          retencao: r2(ret),
          nf_servico: r2(nfServico),
          nf_fip: r2(nfFip),
          estimado,
        }
      }),
    )

    // Card "Resumo da Medição": a medição em aberto (a de número maior) ou,
    // sem nenhuma, a última aprovada. Aprovada usa os valores congelados do
    // Informakon (líquido da NF Wave e retenção gravados na aprovação).
    let resumoMedicao: {
      id: string; numero: number; status: string; contrato_id: string
      periodo_referencia: string | null; em_aberto: boolean
      nf_servico: number; nf_fip: number; total_fip: number; retencao: number; estimado: boolean
    } | null = null
    if (simMedicoes.length > 0) {
      const m = [...simMedicoes].sort((a, b) => b.numero - a.numero)[0]
      resumoMedicao = {
        id: m.id, numero: m.numero, status: m.status, contrato_id: m.contrato_id,
        periodo_referencia: m.periodo_referencia, em_aberto: true,
        nf_servico: m.nf_servico, nf_fip: m.nf_fip, total_fip: r2(m.nf_servico + m.nf_fip),
        retencao: m.retencao, estimado: m.estimado,
      }
    } else {
      let qUlt = admin
        .from('medicoes')
        .select('id, numero, status, contrato_id, periodo_referencia, informakon_liquido, valor_retencao_garantia, material_fat_direto_id')
        .eq('status', 'aprovado')
      if (aditivoIds.size > 0) qUlt = qUlt.not('contrato_id', 'in', `(${[...aditivoIds].join(',')})`)
      const { data: ult } = await qUlt
        .order('numero', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (ult) {
        const u = ult as any
        let nfServico = u.informakon_liquido != null ? Number(u.informakon_liquido) : NaN
        let retencao = Number(u.valor_retencao_garantia || 0)
        let estimado = false
        if (!Number.isFinite(nfServico)) {
          // Aprovada antes da migration 086: sem líquido congelado.
          try {
            const info = await calcularInformaconData(admin, String(u.contrato_id), String(u.id))
            nfServico = info?.totais.servico_liquido ?? 0
            retencao = retencao || (info?.totais.retencao ?? 0)
          } catch { nfServico = 0; estimado = true }
        }
        const nfFip = (await valorPedidoFip(u.material_fat_direto_id)) ?? 0
        resumoMedicao = {
          id: u.id, numero: u.numero, status: u.status, contrato_id: u.contrato_id,
          periodo_referencia: u.periodo_referencia, em_aberto: false,
          nf_servico: r2(nfServico), nf_fip: r2(nfFip), total_fip: r2(nfServico + nfFip),
          retencao: r2(retencao), estimado,
        }
      }
    }
    const simPorContrato: Record<string, number> = {}
    for (const m of simMedicoes) {
      const k = String(m.contrato_id)
      simPorContrato[k] = Math.round(((simPorContrato[k] ?? 0) + m.total) * 100) / 100
    }
    const somaSim = (k: 'material' | 'servico' | 'total' | 'retencao') =>
      Math.round(simMedicoes.reduce((a, m) => a + m[k], 0) * 100) / 100

    // Bloco "Aditivos": cada contrato de aditivo com contratado, medido
    // (aprovado, mesma régua mat + serv) e o que está em aprovação.
    const simAditivo: Record<string, number> = {}
    for (const m of (medicoesEmAprovacao || []) as any[]) {
      if (!ehAditivo(m.contrato_id)) continue
      let v = 0
      for (const it of (m.medicao_itens || []) as any[]) {
        const q = Number(it.quantidade_medida || 0)
        v += q * (Number(it.detalhamento?.valor_material_unit || 0) + Number(it.detalhamento?.valor_servico_unit || 0))
      }
      const k = String(m.contrato_id)
      simAditivo[k] = r2((simAditivo[k] ?? 0) + v)
    }
    const aditivosLista = aditivosCad
      .filter((c: any) => c.status !== 'cancelado')
      .sort((a: any, b: any) => String(a.numero).localeCompare(String(b.numero), 'pt-BR', { numeric: true }))
      .map((c: any) => {
        const contratado = Number(c.valor_total || 0)
        const medido = r2(totalPorContrato.get(String(c.id)) ?? 0)
        return {
          id: String(c.id),
          numero: String(c.numero),
          descricao: String(c.descricao || ''),
          informakon_referencia: (c.informakon_referencia ?? null) as string | null,
          valor_contratado: contratado,
          valor_nao_aprovado: Number(c.valor_nao_aprovado || 0),
          valor_medido: medido,
          valor_em_aprovacao: simAditivo[String(c.id)] ?? 0,
          saldo: r2(contratado - medido),
        }
      })
    const somaAd = (k: 'valor_contratado' | 'valor_nao_aprovado' | 'valor_medido' | 'valor_em_aprovacao' | 'saldo') =>
      r2(aditivosLista.reduce((a, c) => a + c[k], 0))

    return NextResponse.json({
      aditivos: {
        contratos: aditivosLista,
        total_contratado: somaAd('valor_contratado'),
        total_nao_aprovado: somaAd('valor_nao_aprovado'),
        total_medido: somaAd('valor_medido'),
        total_em_aprovacao: somaAd('valor_em_aprovacao'),
        total_saldo: somaAd('saldo'),
      },
      resumo_medicao: resumoMedicao,
      simulacao: {
        medicoes: simMedicoes,
        total_material: somaSim('material'),
        total_servico: somaSim('servico'),
        total_medicao: somaSim('total'),
        total_retencao: somaSim('retencao'),
        por_contrato: simPorContrato,
      },
      contratos: contratosAlinhados,
      medicoes_recentes: medicoesRecentes,
      grupos: gruposPrincipais,
      total_nf_fat_direto: totalNfFatDireto,
      total_nfs_lancadas: totalNfsLancadas,
      total_sol_aprovadas: totalSolAprovadas,
      total_sol_encerradas: totalSolEncerradas,
      valor_servicos: valorServicos,
      valor_material_direto: valorMaterialDireto,
      total_retencao_acumulada: totalRetencao,
      qtd_medicoes_com_retencao: qtdMedicoesComRetencao,
      // Novos campos pra cards de medição segregados
      total_servico_medido: totalServicoMedido,
      total_material_medido: totalMaterialMedido,
      total_medicao: totalMedicao,
      retencao_prevista_final: retencaoPrevistaFinal,
    })
  } catch (e: any) {
    return apiError(e)
  }
}
