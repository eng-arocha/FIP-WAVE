'use client'

import { useState, useEffect, useMemo, type ReactNode } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Topbar } from '@/components/layout/topbar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell,
  AreaChart, Area
} from 'recharts'
import {
  TrendingUp, FileText, Clock, CheckCircle2, AlertCircle,
  DollarSign, ArrowRight, Loader2, Receipt, Package, BarChart3, FlaskConical, ShieldCheck, FilePlus2,
  type LucideIcon,
} from 'lucide-react'
import { formatCurrency, formatPercent, getContratoStatusColor, getMedicaoStatusColor } from '@/lib/utils'
import { CONTRATO_STATUS_LABELS, MEDICAO_STATUS_LABELS, type MedicaoStatus } from '@/types'
import { ResumoMedicaoCard, type ResumoMedicao } from '@/components/dashboard/resumo-medicao-card'

// Dados extraídos do Excel: Cronograma Físico Financeiro WAVE - FIP rev 07
// Linha ACUMULADO (%) — mar/26 a out/27
const CURVA_S_DATA = [
  { mes: 'Mar/26', previsto: 0.3008,  acumulado_prev: 0.30,   acumulado_real: null },
  { mes: 'Abr/26', previsto: 0.1284,  acumulado_prev: 0.43,   acumulado_real: null },
  { mes: 'Mai/26', previsto: 3.8435,  acumulado_prev: 4.27,   acumulado_real: null },
  { mes: 'Jun/26', previsto: 5.2701,  acumulado_prev: 9.54,   acumulado_real: null },
  { mes: 'Jul/26', previsto: 7.1240,  acumulado_prev: 16.67,  acumulado_real: null },
  { mes: 'Ago/26', previsto: 19.5946, acumulado_prev: 36.26,  acumulado_real: null },
  { mes: 'Set/26', previsto: 10.6101, acumulado_prev: 46.87,  acumulado_real: null },
  { mes: 'Out/26', previsto: 6.3746,  acumulado_prev: 53.25,  acumulado_real: null },
  { mes: 'Nov/26', previsto: 6.0131,  acumulado_prev: 59.26,  acumulado_real: null },
  { mes: 'Dez/26', previsto: 5.1064,  acumulado_prev: 64.37,  acumulado_real: null },
  { mes: 'Jan/27', previsto: 4.5891,  acumulado_prev: 68.95,  acumulado_real: null },
  { mes: 'Fev/27', previsto: 3.9572,  acumulado_prev: 72.91,  acumulado_real: null },
  { mes: 'Mar/27', previsto: 3.9805,  acumulado_prev: 76.89,  acumulado_real: null },
  { mes: 'Abr/27', previsto: 3.6255,  acumulado_prev: 80.52,  acumulado_real: null },
  { mes: 'Mai/27', previsto: 4.8520,  acumulado_prev: 85.37,  acumulado_real: null },
  { mes: 'Jun/27', previsto: 5.6966,  acumulado_prev: 91.07,  acumulado_real: null },
  { mes: 'Jul/27', previsto: 4.5873,  acumulado_prev: 95.65,  acumulado_real: null },
  { mes: 'Ago/27', previsto: 3.5201,  acumulado_prev: 99.17,  acumulado_real: null },
  { mes: 'Set/27', previsto: 0.8166,  acumulado_prev: 99.99,  acumulado_real: null },
  { mes: 'Out/27', previsto: 0.0077,  acumulado_prev: 100.00, acumulado_real: null },
]

// Converte "2026-03" → "Mar/26" para cruzar com CURVA_S_DATA
function periodoToMesLabel(periodo: string): string {
  const [year, month] = periodo.split('-')
  const meses = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
  return `${meses[parseInt(month, 10) - 1]}/${year.slice(2)}`
}

const chartTooltipStyle = {
  backgroundColor: '#FFFFFF',
  border: '1px solid rgba(0,0,0,0.08)',
  borderRadius: '8px',
  color: '#1D1D1F',
  fontSize: 12,
  boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
}

function useCountUp(target: number, duration = 1200) {
  const [val, setVal] = useState(0)
  useEffect(() => {
    if (target === 0) return
    let start = 0
    const step = target / (duration / 16)
    const timer = setInterval(() => {
      start += step
      if (start >= target) { setVal(target); clearInterval(timer) }
      else setVal(start)
    }, 16)
    return () => clearInterval(timer)
  }, [target, duration])
  return val
}

/** Chave do localStorage que lembra se o usuário quer ver a simulação. */
const SIM_STORAGE_KEY = 'dashboard:simular-medicao-em-aprovacao'

interface SimulacaoMedicao {
  id: string
  numero: number
  status: string
  contrato_id: string
  periodo_referencia: string | null
  material: number
  servico: number
  total: number
  retencao: number
  estimado: boolean
  nf_servico: number
  nf_fip: number
}

interface Simulacao {
  medicoes: SimulacaoMedicao[]
  total_material: number
  total_servico: number
  total_medicao: number
  total_retencao: number
  por_contrato: Record<string, number>
}

/** Uma cor por linha de cards: o olho agrupa pela cor, não pelo card. */
const COR_GLOBAL = '#3B82F6'
const COR_SERVICO = '#10B981'
const COR_MATERIAL = '#F59E0B'
const COR_ADITIVO = '#8B5CF6'

/** Bloco "Aditivos" da API: contratos de aditivo, fora dos totais globais. */
interface AditivoResumo {
  id: string
  numero: string
  descricao: string
  informakon_referencia: string | null
  valor_contratado: number
  valor_nao_aprovado: number
  valor_medido: number
  valor_em_aprovacao: number
  saldo: number
}
interface Aditivos {
  contratos: AditivoResumo[]
  total_contratado: number
  total_nao_aprovado: number
  total_medido: number
  total_em_aprovacao: number
  total_saldo: number
}

/** Fatia da barra de composição no cabeçalho de cada linha. */
interface Fatia { rotulo: string; valor: number; cor: string }

/**
 * Linha de cards (Contrato Global / Serviço / Material). O cabeçalho traz o
 * valor contratado da linha e uma barra empilhada com a composição — as
 * fatias somam o contratado, então dá pra ler o andamento num relance.
 */
function KpiSection({ titulo, valor, cor, fatias, children }: {
  titulo: string
  valor: number
  cor: string
  fatias: Fatia[]
  children: ReactNode
}) {
  const total = valor > 0 ? valor : 1
  return (
    <section className="rounded-xl p-2.5 sm:p-3" style={{ border: '1px solid var(--border)', borderLeft: `3px solid ${cor}`, background: 'var(--surface-1)' }}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4 mb-2">
        <p className="text-[11px] font-bold uppercase tracking-wider whitespace-nowrap" style={{ color: cor }}>
          {titulo} · <span style={{ color: 'var(--text-1)' }}>{formatCurrency(valor)}</span>
        </p>
        <div className="flex-1 min-w-0">
          <div className="h-1.5 rounded-full overflow-hidden flex" style={{ background: 'var(--border)' }}>
            {fatias.map(f => (
              <div key={f.rotulo} title={`${f.rotulo}: ${formatCurrency(f.valor)}`}
                style={{ width: `${Math.max(0, Math.min(100, f.valor / total * 100))}%`, background: f.cor }} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-3 mt-1">
            {fatias.map(f => (
              <span key={f.rotulo} className="text-[10px] flex items-center gap-1" style={{ color: 'var(--text-3)' }}>
                <span className="w-2 h-2 rounded-sm inline-block" style={{ background: f.cor }} />
                {f.rotulo} {formatPercent(f.valor / total * 100)}
              </span>
            ))}
          </div>
        </div>
      </div>
      {children}
    </section>
  )
}

/** Percentual em destaque dentro da linha de apoio do card. */
function Pct({ cor, children }: { cor: string; children: ReactNode }) {
  return <span className="font-semibold" style={{ color: cor }}>{children}</span>
}

/**
 * Card de KPI do topo. `pct` desenha a barra de progresso (0–100, cortada nas
 * pontas); `title` vira o tooltip com a fórmula do número.
 */
function KpiCard({ href, label, valor, valorCor, cor, icon: Icon, sub, extra, pct, title, destaque }: {
  href: string
  label: string
  valor: string
  valorCor?: string
  cor: string
  icon: LucideIcon
  sub: ReactNode
  extra?: ReactNode
  pct?: number
  title?: string
  /** Saldos: fundo tingido pra o olho achar "o que falta" em cada linha. */
  destaque?: boolean
}) {
  const bordaBase = destaque ? `${cor}66` : 'var(--border)'
  return (
    <Link href={href}>
      <div className="rounded-xl p-3 sm:p-4 transition-all duration-200 cursor-pointer h-full flex flex-col"
        style={{ background: destaque ? `${cor}14` : 'var(--surface-2)', border: `1px solid ${bordaBase}`, borderBottom: `2px solid ${cor}80` }}
        onMouseEnter={e => (e.currentTarget.style.borderColor = cor)}
        onMouseLeave={e => (e.currentTarget.style.borderColor = bordaBase)}
        title={title}>
        <div className="flex items-start justify-between flex-1">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--text-3)' }}>{label}</p>
            <p className="text-sm sm:text-xl font-bold truncate" style={{ color: valorCor ?? cor }}>{valor}</p>
            <p className="text-[10px] mt-1" style={{ color: 'var(--text-3)' }}>{sub}</p>
            {extra}
          </div>
          <Icon className="w-4 h-4 flex-shrink-0 mt-0.5 hidden sm:block" style={{ color: cor }} />
        </div>
        {pct !== undefined && (
          <div className="mt-2 h-1 rounded-full overflow-hidden" style={{ background: 'var(--border)' }}>
            <div className="h-full rounded-full transition-all duration-700"
              style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: cor }} />
          </div>
        )}
      </div>
    </Link>
  )
}

/** Linha "+ R$ X em aprovação" que aparece nos cards afetados pela simulação. */
function SimTag({ valor }: { valor: number }) {
  if (!valor) return null
  return (
    <p className="text-[10px] mt-0.5 font-medium" style={{ color: 'var(--amber)' }}>
      {valor > 0 ? 'inclui +' : 'inclui −'} {formatCurrency(Math.abs(valor))} em aprovação
    </p>
  )
}

export default function DashboardPage() {
  const [contratosAprovados, setContratos] = useState<any[]>([])
  const [medicoesRecentes, setMedicoesRecentes] = useState<any[]>([])
  const [grupos, setGrupos] = useState<any[]>([])
  const [hierarquia, setHierarquia] = useState<any[]>([])
  const [totalNfFatDireto, setTotalNfFatDireto] = useState(0)
  const [totalNfsLancadas, setTotalNfsLancadas] = useState(0)
  const [totalSolAprovadas, setTotalSolAprovadas] = useState(0)
  const [totalSolEncerradas, setTotalSolEncerradas] = useState(0)
  const [totalRetencaoAprovada, setTotalRetencao] = useState(0)
  const [qtdMedicoesComRetencao, setQtdMedicoesComRetencao] = useState(0)
  const [valorServicos, setValorServicos] = useState(0)
  const [valorMaterialDireto, setValorMaterialDireto] = useState(0)
  // Split medição (spec 2026-05-06)
  const [totalServicoAprovado, setTotalServicoMedido] = useState(0)
  const [totalMaterialAprovado, setTotalMaterialMedido] = useState(0)
  const [totalMedicaoAprovada, setTotalMedicao] = useState(0)
  const [simulacao, setSimulacao] = useState<Simulacao | null>(null)
  const [resumoMedicao, setResumoMedicao] = useState<ResumoMedicao | null>(null)
  const [aditivos, setAditivos] = useState<Aditivos | null>(null)
  // Simulação ligada por padrão; a escolha do usuário fica salva no navegador.
  const [simAtiva, setSimAtiva] = useState(true)
  const [retencaoPrevistaFinal, setRetencaoPrevistaFinal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [rtConnected, setRtConnected] = useState(false)
  // Nota: a ampliação dos cards usa agora o comportamento global do
  // <MaximizableCard> — duplo-clique. Removemos o state/overlay local
  // que existia aqui pra não conflitar.

  // Filtros cascata do gráfico de acompanhamento
  const [filtroN1, setFiltroN1] = useState<string>('')
  const [filtroN2, setFiltroN2] = useState<string>('')
  const [filtroN3, setFiltroN3] = useState<string>('')

  async function fetchDashboard(initial = false) {
    try {
      const [dashRes, hierRes] = await Promise.all([
        fetch('/api/dashboard'),
        fetch('/api/dashboard/hierarquia'),
      ])
      if (dashRes.ok) {
        const data = await dashRes.json()
        setContratos(data.contratos || [])
        setMedicoesRecentes(data.medicoes_recentes || [])
        setGrupos(data.grupos || [])
        setTotalNfFatDireto(data.total_nf_fat_direto || 0)
        setTotalNfsLancadas(data.total_nfs_lancadas || 0)
        setTotalSolAprovadas(data.total_sol_aprovadas || 0)
        setTotalSolEncerradas(data.total_sol_encerradas || 0)
        setValorServicos(data.valor_servicos || 0)
        setValorMaterialDireto(data.valor_material_direto || 0)
        setTotalRetencao(data.total_retencao_acumulada || 0)
        setQtdMedicoesComRetencao(data.qtd_medicoes_com_retencao || 0)
        setTotalServicoMedido(data.total_servico_medido || 0)
        setTotalMaterialMedido(data.total_material_medido || 0)
        setTotalMedicao(data.total_medicao || 0)
        setRetencaoPrevistaFinal(data.retencao_prevista_final || 0)
        setSimulacao(data.simulacao || null)
        setResumoMedicao(data.resumo_medicao || null)
        setAditivos(data.aditivos || null)
      }
      if (hierRes.ok) {
        const data = await hierRes.json()
        setHierarquia(data.hierarquia || [])
      }
    } finally {
      if (initial) setLoading(false)
    }
  }

  useEffect(() => {
    fetchDashboard(true)
    try {
      if (localStorage.getItem(SIM_STORAGE_KEY) === '0') setSimAtiva(false)
    } catch { /* sem storage: fica o padrão */ }
  }, [])

  function alternarSimulacao() {
    setSimAtiva(v => {
      try { localStorage.setItem(SIM_STORAGE_KEY, v ? '0' : '1') } catch { /* ignora */ }
      return !v
    })
  }

  // Realtime subscription — refresh KPIs when any measurement changes
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('dashboard-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'medicoes' },
        () => { fetchDashboard() }
      )
      .subscribe((status) => setRtConnected(status === 'SUBSCRIBED'))

    return () => { supabase.removeChannel(channel) }
  }, [])

  // ── Simulação da medição em aprovação ──
  // Os valores da API são só de medições APROVADAS. Com a simulação ligada,
  // soma por cima o que as medições enviadas-e-não-aprovadas vão gerar quando
  // forem aprovadas. Nada é gravado: é só exibição, e o aviso no topo deixa
  // claro que o número só vale após a aprovação.
  const medicoesEmAprovacao = useMemo(() => simulacao?.medicoes ?? [], [simulacao])
  const temSimulacao = medicoesEmAprovacao.length > 0
  const sim = temSimulacao && simAtiva
  const simServico  = sim ? simulacao!.total_servico : 0
  const simMaterial = sim ? simulacao!.total_material : 0
  const simTotal    = sim ? simulacao!.total_medicao : 0
  const simRetencao = sim ? simulacao!.total_retencao : 0
  // Valores que a FIP fatura nas medições em aberto (NF serviço + NF FIP),
  // usados no aviso — nunca o contratual, que inclui material de terceiros.
  const simNfServico = medicoesEmAprovacao.reduce((a, m) => a + (m.nf_servico || 0), 0)
  const simNfFip     = medicoesEmAprovacao.reduce((a, m) => a + (m.nf_fip || 0), 0)

  const totalServicoMedido  = totalServicoAprovado + simServico
  const totalMaterialMedido = totalMaterialAprovado + simMaterial
  const totalMedicao        = totalMedicaoAprovada + simTotal
  const totalRetencao       = totalRetencaoAprovada + simRetencao

  const contratos = useMemo(() => {
    if (!sim) return contratosAprovados
    return contratosAprovados.map((c: any) => {
      const extra = simulacao!.por_contrato[String(c.contrato_id)] ?? 0
      if (!extra) return c
      const contratado = Number(c.valor_contratado || 0)
      const medido = Number(c.valor_medido || 0) + extra
      return {
        ...c,
        valor_medido: medido,
        saldo: contratado - medido,
        percentual_medido: contratado > 0 ? (medido / contratado) * 100 : 0,
        valor_medido_em_aprovacao: extra,
      }
    })
  }, [contratosAprovados, sim, simulacao])

  const totalContratado = contratos.reduce((a, c) => a + (c.valor_contratado || 0), 0)
  const totalMedidoServico = contratos.reduce((a, c) => a + (c.valor_medido || 0), 0)
  // Saldo global: o que ainda não foi consumido do contrato. Serviço consome
  // quando é medido; material de fat. direto consome quando a solicitação é
  // aprovada (o dinheiro já está comprometido com o fornecedor). Não usar a
  // Medição Total aqui: o material medido já está dentro das sol. aprovadas e
  // seria descontado duas vezes. Pedido encerrado sai de 'aprovado', mas o
  // que não foi devolvido continua gasto — entra também.
  const totalSaldo = totalContratado - totalServicoMedido - totalSolAprovadas - totalSolEncerradas
  const valorFatDireto = valorMaterialDireto
  // Comprometido sem nota: pedidos aprovados menos as NFs desses pedidos.
  const totalAFaturar = Math.max(0, totalSolAprovadas - totalNfFatDireto)
  const pendentesAprovacao = contratos.reduce((a, c) => a + (c.qtd_medicoes_pendentes || 0), 0)

  const animatedMedidoServico  = useCountUp(totalMedidoServico)
  const animatedNfFatDireto    = useCountUp(totalNfFatDireto)
  const animatedSaldo          = useCountUp(totalSaldo)
  const animatedRetencao       = useCountUp(totalRetencao)
  const animatedTotalContratos = useCountUp(contratos.length)
  const animatedNfsLancadas    = useCountUp(totalNfsLancadas)
  const animatedSolAprovadas   = useCountUp(totalSolAprovadas)

  const pctMedido    = valorServicos > 0       ? (totalMedidoServico  / valorServicos       * 100) : 0
  const pctNfs       = valorMaterialDireto > 0 ? (totalNfsLancadas    / valorMaterialDireto * 100) : 0
  const pctAprovadas = valorMaterialDireto > 0 ? (totalSolAprovadas   / valorMaterialDireto * 100) : 0
  const pctSaldo     = totalContratado > 0     ? (totalSaldo          / totalContratado     * 100) : 0
  const pctServico        = valorServicos > 0         ? (totalServicoMedido  / valorServicos         * 100) : 0
  const pctMaterialMedido = valorMaterialDireto > 0   ? (totalMaterialMedido / valorMaterialDireto   * 100) : 0
  const pctMedicaoTotal   = totalContratado > 0       ? (totalMedicao        / totalContratado       * 100) : 0
  const pctRetencao       = retencaoPrevistaFinal > 0 ? (totalRetencao       / retencaoPrevistaFinal * 100) : 0
  const pctAFaturar       = totalSolAprovadas > 0     ? (totalAFaturar       / totalSolAprovadas     * 100) : 0
  // Material do contrato que ainda não virou pedido. Encerrado conta como
  // pedido pelo que não foi devolvido (mesma régua do Saldo Global).
  const saldoASolicitar    = valorMaterialDireto - totalSolAprovadas - totalSolEncerradas
  const pctSaldoASolicitar = valorMaterialDireto > 0 ? (saldoASolicitar / valorMaterialDireto * 100) : 0
  // Linha global: serviço consome quando é medido; material, quando o pedido
  // é aprovado. Total Solicitado + Saldo Global = Total Contrato.
  const totalSolicitado    = totalServicoMedido + totalSolAprovadas + totalSolEncerradas
  const pctSolicitado      = totalContratado > 0 ? (totalSolicitado / totalContratado * 100) : 0
  const saldoAMedir        = valorServicos - totalServicoMedido
  const pctSaldoAMedir     = valorServicos > 0 ? (saldoAMedir / valorServicos * 100) : 0
  // NF lançada no pedido encerrado também é material faturado; assim as três
  // fatias da linha de material somam o contratado.
  const nfMaterialTotal    = totalNfFatDireto + totalSolEncerradas

  // ID do primeiro contrato ativo (para link direto)
  const primeiroContratoId = contratos[0]?.id ?? ''

  const alertas = useMemo(() => {
    const list: { type: 'warning' | 'danger' | 'info'; msg: string }[] = []
    const pendentes = medicoesRecentes.filter((m: any) => m.status === 'submetido' || m.status === 'em_analise')
    if (pendentes.length > 0)
      list.push({ type: 'warning', msg: `${pendentes.length} medição(ões) aguardando aprovação` })
    const hoje = new Date()
    contratos.forEach((c: any) => {
      if (!c.data_fim) return
      const fim = new Date(c.data_fim)
      const diasRestantes = Math.ceil((fim.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24))
      if (diasRestantes > 0 && diasRestantes <= 30 && c.status === 'ativo')
        list.push({ type: 'danger', msg: `${c.numero}: vence em ${diasRestantes} dia(s)` })
    })
    const baixoAvanco = contratos.filter((c: any) => c.status === 'ativo' && (c.percentual_medido || 0) < 10)
    if (baixoAvanco.length > 0)
      list.push({ type: 'info', msg: `${baixoAvanco.length} contrato(s) com avanço abaixo de 10%` })
    return list
  }, [contratos, medicoesRecentes])

  // Curva S: sobrepõe medições aprovadas ao cronograma base do Excel
  const curvaSData = useMemo(() => {
    // Acumula por período (converte YYYY-MM → Mes/AA para cruzar com CURVA_S_DATA)
    const realByPeriod: Record<string, number> = {}
    medicoesRecentes.forEach((m: any) => {
      if (m.status !== 'aprovado' || !m.periodo_referencia || !m.valor_total) return
      const label = periodoToMesLabel(m.periodo_referencia)
      realByPeriod[label] = (realByPeriod[label] || 0) + (m.valor_total as number)
    })
    if (sim) {
      for (const m of medicoesEmAprovacao) {
        if (!m.periodo_referencia || !m.total) continue
        const label = periodoToMesLabel(m.periodo_referencia)
        realByPeriod[label] = (realByPeriod[label] || 0) + m.total
      }
    }
    const hasRealData = Object.keys(realByPeriod).length > 0
    if (!hasRealData) return CURVA_S_DATA

    // A linha do realizado termina no último mês com medição. Depois dele não
    // há dado — repetir o acumulado desenhava um platô até out/27, como se a
    // obra tivesse parado.
    const ultimoIdxReal = CURVA_S_DATA.reduce(
      (ult, row, i) => (realByPeriod[row.mes] !== undefined ? i : ult), -1,
    )

    let acumuladoReal = 0
    return CURVA_S_DATA.map((row, i) => {
      if (i > ultimoIdxReal) return row
      if (realByPeriod[row.mes] !== undefined) {
        const realPct = totalContratado > 0
          ? (realByPeriod[row.mes] / totalContratado) * 100
          : 0
        acumuladoReal += realPct
        return { ...row, acumulado_real: acumuladoReal }
      }
      return acumuladoReal > 0
        ? { ...row, acumulado_real: acumuladoReal }
        : row
    })
  }, [medicoesRecentes, totalContratado, sim, medicoesEmAprovacao])

  // Opções dos filtros cascata (dependentes entre si)
  const opcoesN1 = hierarquia
  const grupoSelecionado = opcoesN1.find((g: any) => g.id === filtroN1)
  const opcoesN2: any[] = grupoSelecionado?.tarefas ?? []
  const tarefaSelecionada = opcoesN2.find((t: any) => t.id === filtroN2)
  const opcoesN3: any[] = tarefaSelecionada?.detalhamentos ?? []

  // Dados do gráfico conforme filtro ativo
  const GROUP_PALETTE = [
    '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EF4444',
    '#06B6D4', '#EC4899', '#F97316', '#14B8A6', '#6366F1',
    '#84CC16', '#A855F7', '#FB923C', '#34D399', '#FBBF24',
    '#38BDF8', '#E879F9', '#4ADE80', '#FCA5A5', '#93C5FD',
  ]

  const chartAcompData = useMemo(() => {
    if (filtroN2 && tarefaSelecionada) {
      return (tarefaSelecionada.detalhamentos || []).map((d: any, i: number) => ({
        nome: `${d.codigo} ${d.descricao}`.substring(0, 40),
        contratado: d.valor_total,
        medido: d.valor_medido + (sim ? d.valor_medido_pendente || 0 : 0),
        color: GROUP_PALETTE[i % GROUP_PALETTE.length],
      }))
    }
    if (filtroN1 && grupoSelecionado) {
      return (grupoSelecionado.tarefas || []).map((t: any, i: number) => ({
        nome: `${t.codigo} ${t.nome}`.substring(0, 40),
        contratado: t.valor_total,
        medido: t.valor_medido + (sim ? t.valor_medido_pendente || 0 : 0),
        color: GROUP_PALETTE[i % GROUP_PALETTE.length],
      }))
    }
    return hierarquia.map((g: any, i: number) => ({
      nome: g.nome.substring(0, 40),
      contratado: g.valor_contratado,
      medido: g.valor_medido + (sim ? g.valor_medido_pendente || 0 : 0),
      color: GROUP_PALETTE[i % GROUP_PALETTE.length],
    }))
  }, [hierarquia, filtroN1, filtroN2, grupoSelecionado, tarefaSelecionada, sim])

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center" style={{ background: 'var(--background)' }}>
        <Loader2 className="w-8 h-8 animate-spin" style={{ color: '#3B82F6' }} />
      </div>
    )
  }

  return (
    <div className="flex-1" style={{ background: 'var(--background)' }}>
      <Topbar
        title="Dashboard Geral"
        subtitle={
          <span className="flex items-center gap-2">
            Visão consolidada de todos os contratos
            <span className="flex items-center gap-1" style={{ color: rtConnected ? '#10B981' : '#475569' }}>
              <span
                className={`w-1.5 h-1.5 rounded-full inline-block ${rtConnected ? 'animate-pulse' : ''}`}
                style={{ background: rtConnected ? '#10B981' : '#475569' }}
              />
              {rtConnected ? 'Ao Vivo' : 'Conectando...'}
            </span>
          </span>
        }
      />

      {/* ── KPIs em 3 linhas ──
          Contrato Global — Total Contrato, Total Solicitado, Saldo Global, Retenção
          Serviço (Wave)  — Serviço Medido, Saldo a Medir
          Material        — Pedidos Aprovados, NF Lançadas, A Faturar, Saldo a Solicitar
          Não é sticky: três linhas ocupariam metade da tela ao rolar.
       */}
      <div className="px-3 sm:px-6 py-3 border-b space-y-2 sm:space-y-3" style={{ background: 'var(--background)', borderColor: 'var(--border)' }}>
        {/* ── Aviso + chave da simulação de medição em aprovação ── */}
        {temSimulacao && (
          <div className={`flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 px-3 py-2.5 rounded-lg border ${sim ? 'text-sm' : 'text-xs'}`}
            style={{
              background: sim ? 'rgba(245,158,11,0.16)' : 'var(--surface-2)',
              border: sim ? '2px solid var(--amber)' : '1px solid var(--border)',
              color: 'var(--text-1)',
            }}>
            <FlaskConical className="w-5 h-5 flex-shrink-0 hidden sm:block" style={{ color: 'var(--amber)' }} />
            <p className="flex-1 min-w-0">
              {sim ? (
                <>
                  <span className="font-bold" style={{ color: 'var(--amber)' }}>Medição em aberto considerada como aprovada:</span>{' '}
                  os cards incluem{' '}
                  {medicoesEmAprovacao.map((m, i) => (
                    <span key={m.id}>
                      {i > 0 && ', '}
                      <Link href={`/contratos/${m.contrato_id}/medicoes/${m.id}/informacon`} className="font-semibold underline">
                        MED-{String(m.numero).padStart(3, '0')}
                      </Link>
                    </span>
                  ))}{' '}
                  ainda em aprovação: NF serviço {formatCurrency(simNfServico)} + NF FIP {formatCurrency(simNfFip)}.
                  Só valem após a aprovação da medição.
                  {medicoesEmAprovacao.some(m => m.estimado) && ' Valor estimado pelo orçamento — o boletim ainda não pôde ser calculado.'}
                </>
              ) : (
                <>
                  Exibindo só medições aprovadas.{' '}
                  {medicoesEmAprovacao.length} medição(ões) em aprovação (NF serviço {formatCurrency(simNfServico)} + NF FIP {formatCurrency(simNfFip)}) fora dos totais.
                </>
              )}
            </p>
            <label className="flex items-center gap-2 cursor-pointer select-none flex-shrink-0 font-medium" style={{ color: 'var(--text-1)' }}>
              <input type="checkbox" checked={simAtiva} onChange={alternarSimulacao} className="accent-amber-500" />
              Simular medição em aprovação
            </label>
          </div>
        )}

        {resumoMedicao && <ResumoMedicaoCard r={resumoMedicao} />}

        {/* ── Linha 1 · Contrato Global (serviço + material) ── */}
        <KpiSection titulo="Contrato Global" valor={totalContratado} cor={COR_GLOBAL}
          fatias={[
            { rotulo: 'Serviço medido', valor: totalServicoMedido, cor: COR_SERVICO },
            { rotulo: 'Material pedido', valor: totalSolAprovadas + totalSolEncerradas, cor: COR_MATERIAL },
          ]}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
            <KpiCard
              href={primeiroContratoId ? `/contratos/${primeiroContratoId}/estrutura` : '/contratos'}
              label="Total Contrato" icon={FileText} cor={COR_GLOBAL} valorCor="var(--text-1)"
              valor={formatCurrency(totalContratado)}
              sub={<>Serviço {formatCurrency(valorServicos)} + material {formatCurrency(valorFatDireto)}</>}
            />
            <KpiCard
              href={primeiroContratoId ? `/contratos/${primeiroContratoId}/estrutura?tab=financeiro` : '/contratos'}
              label="Total Solicitado" icon={CheckCircle2} cor={COR_GLOBAL}
              valor={formatCurrency(totalSolicitado)}
              pct={pctSolicitado}
              sub={<><Pct cor={COR_GLOBAL}>{formatPercent(pctSolicitado)}</Pct> do contrato · serviço medido {formatCurrency(totalServicoMedido)} + pedidos de material {formatCurrency(totalSolAprovadas + totalSolEncerradas)}</>}
              extra={<SimTag valor={simServico} />}
            />
            <KpiCard
              href={primeiroContratoId ? `/contratos/${primeiroContratoId}/estrutura?tab=financeiro` : '/contratos'}
              label="Saldo Global" icon={DollarSign} cor={COR_GLOBAL} destaque
              valorCor={totalSaldo < 0 ? '#EF4444' : undefined}
              valor={formatCurrency(animatedSaldo)}
              pct={pctSaldo}
              sub={<><Pct cor={COR_GLOBAL}>{formatPercent(pctSaldo)}</Pct> do contrato · a medir {formatCurrency(saldoAMedir)} + a solicitar {formatCurrency(saldoASolicitar)}</>}
              extra={<SimTag valor={-simServico} />}
              title={`Contrato ${formatCurrency(totalContratado)} − serviço medido ${formatCurrency(totalServicoMedido)} − pedidos aprovados ${formatCurrency(totalSolAprovadas)}${totalSolEncerradas > 0 ? ` − pedidos encerrados ${formatCurrency(totalSolEncerradas)}` : ''}`}
            />
            <KpiCard
              href="/documentos/retencoes"
              label="Retenção Acumulada" icon={ShieldCheck} cor={COR_GLOBAL}
              valor={formatCurrency(animatedRetencao)}
              pct={pctRetencao}
              sub={<><Pct cor={COR_GLOBAL}>{formatPercent(pctRetencao)}</Pct> de {formatCurrency(retencaoPrevistaFinal)} previstos · 5% de mat + serv</>}
              extra={<SimTag valor={simRetencao} />}
            />
          </div>
        </KpiSection>

        {/* ── Linha 2 · Serviço (Wave) ── */}
        <KpiSection titulo="Serviço (Wave)" valor={valorServicos} cor={COR_SERVICO}
          fatias={[{ rotulo: 'Medido', valor: totalServicoMedido, cor: COR_SERVICO }]}>
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            <KpiCard
              href="/documentos/medicoes-servico"
              label="Serviço Medido" icon={TrendingUp} cor={COR_SERVICO}
              valor={formatCurrency(totalServicoMedido)}
              pct={pctServico}
              sub={<><Pct cor={COR_SERVICO}>{formatPercent(pctServico)}</Pct> do serviço · bruto, antes da retenção de 5%</>}
              extra={<SimTag valor={simServico} />}
            />
            <KpiCard
              href={primeiroContratoId ? `/contratos/${primeiroContratoId}` : '/contratos'}
              label="Saldo a Medir" icon={DollarSign} cor={COR_SERVICO} destaque
              valorCor={saldoAMedir < 0 ? '#EF4444' : undefined}
              valor={formatCurrency(saldoAMedir)}
              pct={pctSaldoAMedir}
              sub={<><Pct cor={COR_SERVICO}>{formatPercent(pctSaldoAMedir)}</Pct> do serviço · contratado − medido</>}
              extra={<SimTag valor={-simServico} />}
            />
          </div>
        </KpiSection>

        {/* ── Linha 3 · Material (Faturamento Direto): pedido → NF → saldo ── */}
        <KpiSection titulo="Material (Faturamento Direto)" valor={valorFatDireto} cor={COR_MATERIAL}
          fatias={[
            { rotulo: 'NF lançada', valor: nfMaterialTotal, cor: COR_MATERIAL },
            { rotulo: 'A faturar', valor: totalAFaturar, cor: `${COR_MATERIAL}80` },
          ]}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
            <KpiCard
              href="/documentos/faturamento-direto?view=aprovadas"
              label="Pedidos Aprovados" icon={CheckCircle2} cor={COR_MATERIAL}
              valor={formatCurrency(animatedSolAprovadas)}
              pct={pctAprovadas}
              sub={<><Pct cor={COR_MATERIAL}>{formatPercent(pctAprovadas)}</Pct> do material → ver pedidos</>}
            />
            <KpiCard
              href="/documentos/faturamento-direto?view=com-nf"
              label="NF Lançadas" icon={Receipt} cor={COR_MATERIAL}
              valor={formatCurrency(animatedNfsLancadas)}
              pct={pctNfs}
              sub={<><Pct cor={COR_MATERIAL}>{formatPercent(pctNfs)}</Pct> do material → ver NFs</>}
            />
            <KpiCard
              href="/documentos/faturamento-direto?view=aprovadas"
              label="A Faturar" icon={Clock} cor={COR_MATERIAL}
              valor={formatCurrency(totalAFaturar)}
              pct={pctAFaturar}
              sub={<><Pct cor={COR_MATERIAL}>{formatPercent(pctAFaturar)}</Pct> dos pedidos aprovados ainda sem NF</>}
              title={`Pedidos aprovados ${formatCurrency(totalSolAprovadas)} − NFs desses pedidos ${formatCurrency(totalNfFatDireto)}`}
            />
            <KpiCard
              href={primeiroContratoId ? `/contratos/${primeiroContratoId}` : '/contratos'}
              label="Saldo a Solicitar" icon={Package} cor={COR_MATERIAL} destaque
              valorCor={saldoASolicitar < 0 ? '#EF4444' : undefined}
              valor={formatCurrency(saldoASolicitar)}
              pct={pctSaldoASolicitar}
              sub={<><Pct cor={COR_MATERIAL}>{formatPercent(pctSaldoASolicitar)}</Pct> do material · ainda falta pedir</>}
              title={`Material ${formatCurrency(valorFatDireto)} − pedidos aprovados ${formatCurrency(totalSolAprovadas)}${totalSolEncerradas > 0 ? ` − pedidos encerrados ${formatCurrency(totalSolEncerradas)}` : ''}`}
            />
          </div>
        </KpiSection>

        {/* ── Linha 4 · Aditivos: contratos próprios, fora dos totais acima ── */}
        {aditivos && aditivos.contratos.length > 0 && (() => {
          const adMedido = aditivos.total_medido + (sim ? aditivos.total_em_aprovacao : 0)
          const adSaldo = aditivos.total_contratado - adMedido
          const adPct = aditivos.total_contratado > 0 ? adMedido / aditivos.total_contratado * 100 : 0
          const adSaldoPct = aditivos.total_contratado > 0 ? adSaldo / aditivos.total_contratado * 100 : 0
          return (
            <KpiSection titulo="Aditivos (fora do contrato principal)" valor={aditivos.total_contratado} cor={COR_ADITIVO}
              fatias={[{ rotulo: 'Medido', valor: adMedido, cor: COR_ADITIVO }]}>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3">
                <KpiCard
                  href="/contratos"
                  label="Total Aditivos" icon={FilePlus2} cor={COR_ADITIVO} valorCor="var(--text-1)"
                  valor={formatCurrency(aditivos.total_contratado)}
                  sub={<>{aditivos.contratos.length} contrato(s){aditivos.total_nao_aprovado > 0 && <> · <span style={{ color: 'var(--amber)' }}>{formatCurrency(aditivos.total_nao_aprovado)} ainda não aprovado</span></>}</>}
                />
                <KpiCard
                  href="/contratos"
                  label="Aditivos Medidos" icon={TrendingUp} cor={COR_ADITIVO}
                  valor={formatCurrency(adMedido)}
                  pct={adPct}
                  sub={<><Pct cor={COR_ADITIVO}>{formatPercent(adPct)}</Pct> dos aditivos</>}
                  extra={<SimTag valor={sim ? aditivos.total_em_aprovacao : 0} />}
                />
                <KpiCard
                  href="/contratos"
                  label="Saldo dos Aditivos" icon={DollarSign} cor={COR_ADITIVO} destaque
                  valor={formatCurrency(adSaldo)}
                  pct={adSaldoPct}
                  sub={<><Pct cor={COR_ADITIVO}>{formatPercent(adSaldoPct)}</Pct> dos aditivos · contratado − medido</>}
                  extra={<SimTag valor={sim ? -aditivos.total_em_aprovacao : 0} />}
                />
              </div>
              <div className="mt-2 rounded-lg overflow-x-auto" style={{ border: '1px solid var(--border)' }}>
                <table className="w-full text-xs">
                  <thead>
                    <tr style={{ color: 'var(--text-3)', background: 'var(--surface-2)' }}>
                      <th className="text-left font-semibold px-3 py-1.5">Contrato</th>
                      <th className="text-left font-semibold px-3 py-1.5">Escopo</th>
                      <th className="text-right font-semibold px-3 py-1.5">Contratado</th>
                      <th className="text-right font-semibold px-3 py-1.5">Medido</th>
                      <th className="text-right font-semibold px-3 py-1.5">Saldo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {aditivos.contratos.map(a => {
                      const med = a.valor_medido + (sim ? a.valor_em_aprovacao : 0)
                      return (
                        <tr key={a.id} style={{ borderTop: '1px solid var(--border)', color: 'var(--text-1)' }}>
                          <td className="px-3 py-1.5 whitespace-nowrap">
                            <Link href={`/contratos/${a.id}`} className="font-semibold underline" style={{ color: COR_ADITIVO }}>{a.numero}</Link>
                            {a.informakon_referencia && <span className="ml-1" style={{ color: 'var(--text-3)' }}>{a.informakon_referencia}</span>}
                          </td>
                          <td className="px-3 py-1.5">
                            {a.descricao}
                            {a.valor_nao_aprovado > 0 && (
                              <span className="ml-1 font-semibold" style={{ color: 'var(--amber)' }}>
                                ({formatCurrency(a.valor_nao_aprovado)} ainda não aprovado)
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-right whitespace-nowrap">{formatCurrency(a.valor_contratado)}</td>
                          <td className="px-3 py-1.5 text-right whitespace-nowrap">{formatCurrency(med)}</td>
                          <td className="px-3 py-1.5 text-right whitespace-nowrap font-semibold">{formatCurrency(a.valor_contratado - med)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </KpiSection>
          )
        })()}
      </div>

    </div>
  )
}
