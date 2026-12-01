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
  DollarSign, ArrowRight, Loader2, Receipt, Package, BarChart3, FlaskConical, ShieldCheck,
  type LucideIcon,
} from 'lucide-react'
import { formatCurrency, formatPercent, getContratoStatusColor, getMedicaoStatusColor } from '@/lib/utils'
import { CONTRATO_STATUS_LABELS, MEDICAO_STATUS_LABELS, type MedicaoStatus } from '@/types'
import { MaximizableCard } from '@/components/ui/maximizable-card'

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
                  ({formatCurrency(simulacao!.total_medicao)}), ainda em aprovação.
                  Só valem após a aprovação da medição.
                  {medicoesEmAprovacao.some(m => m.estimado) && ' Valor estimado pelo orçamento — o boletim ainda não pôde ser calculado.'}
                </>
              ) : (
                <>
                  Exibindo só medições aprovadas.{' '}
                  {medicoesEmAprovacao.length} medição(ões) em aprovação ({formatCurrency(simulacao!.total_medicao)}) fora dos totais.
                </>
              )}
            </p>
            <label className="flex items-center gap-2 cursor-pointer select-none flex-shrink-0 font-medium" style={{ color: 'var(--text-1)' }}>
              <input type="checkbox" checked={simAtiva} onChange={alternarSimulacao} className="accent-amber-500" />
              Simular medição em aprovação
            </label>
          </div>
        )}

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
              sub={<><Pct cor={COR_SERVICO}>{formatPercent(pctServico)}</Pct> do serviço contratado</>}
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
      </div>

      <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
        {/* Smart Alerts */}
        {alertas.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-6">
            {alertas.map((a, i) => (
              <div key={i} className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border" style={{
                background: a.type === 'danger' ? 'rgba(239,68,68,0.12)' : a.type === 'warning' ? 'rgba(245,158,11,0.12)' : 'rgba(59,130,246,0.10)',
                borderColor: a.type === 'danger' ? 'rgba(239,68,68,0.35)' : a.type === 'warning' ? 'rgba(245,158,11,0.35)' : 'rgba(59,130,246,0.25)',
                color: a.type === 'danger' ? 'var(--red)' : a.type === 'warning' ? 'var(--amber)' : 'var(--accent)',
              }}>
                <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{
                  background: a.type === 'danger' ? 'var(--red)' : a.type === 'warning' ? 'var(--amber)' : 'var(--accent)',
                }} />
                {a.msg}
              </div>
            ))}
          </div>
        )}

        {/* Charts row */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Curva S */}
          <MaximizableCard
            title="Curva S — Avanço Físico-Financeiro Acumulado (%)"
            className="rounded-xl overflow-hidden group"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          >
            <div className="px-5 pt-5 pb-3">
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-1)' }}>
                Curva S — Avanço Físico-Financeiro Acumulado (%)
              </h3>
            </div>
            <div className="px-4 pb-5" style={{ background: 'var(--surface-1)', margin: '0 12px 12px', borderRadius: '10px' }}>
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={curvaSData} margin={{ top: 12, right: 10, left: 0, bottom: 5 }}>
                  <defs>
                    <linearGradient id="gradPrev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2d3f5c" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#2d3f5c" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="gradReal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="mes"
                    tick={{ fontSize: 10, fill: 'var(--text-3)' }}
                    interval={2}
                    axisLine={{ stroke: 'var(--border)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: 'var(--text-3)' }}
                    unit="%"
                    axisLine={{ stroke: 'var(--border)' }}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={chartTooltipStyle}
                    formatter={(v) => {
                      if (v === null || v === undefined) return 'N/D'
                      const n = typeof v === 'number' ? v : Number(v)
                      return Number.isFinite(n) ? `${n.toFixed(2).replace('.', ',')}%` : 'N/D'
                    }}
                  />
                  <Legend
                    iconSize={10}
                    wrapperStyle={{ fontSize: 11, color: 'var(--text-2)' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="acumulado_prev"
                    name="Previsto"
                    stroke="#2d3f5c"
                    fill="url(#gradPrev)"
                    strokeDasharray="5 3"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="acumulado_real"
                    name="Realizado"
                    stroke="#3B82F6"
                    fill="url(#gradReal)"
                    strokeWidth={2}
                    connectNulls={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </MaximizableCard>

          {/* Acompanhamento Medição Serviço */}
          <MaximizableCard
            title="Acompanhamento Medição Serviço"
            className="rounded-xl overflow-hidden group"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          >
            {/* Cabeçalho + filtros */}
            <div className="px-5 pt-5 pb-4" style={{ borderBottom: '1px solid var(--border)' }}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold" style={{ color: 'var(--text-1)' }}>
                  Acompanhamento Medição Serviço
                </h3>
                <div className="flex items-center gap-1">
                  {(filtroN1 || filtroN2 || filtroN3) && (
                    <button
                      onClick={() => { setFiltroN1(''); setFiltroN2(''); setFiltroN3('') }}
                      className="text-xs px-2.5 py-1 rounded-lg transition-colors"
                      style={{ color: 'var(--text-2)', border: '1px solid var(--border)' }}
                      onMouseEnter={e => { e.currentTarget.style.color = 'var(--text-1)'; e.currentTarget.style.borderColor = '#3B82F6' }}
                      onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-2)'; e.currentTarget.style.borderColor = 'var(--border)' }}
                    >
                      Limpar filtros
                    </button>
                  )}
                </div>
              </div>
              {/* 3 selects cascata */}
              <div className="grid grid-cols-3 gap-2">
                {/* Filtro 1 — Nível 1 (Grupos) */}
                <select
                  value={filtroN1}
                  onChange={e => { setFiltroN1(e.target.value); setFiltroN2(''); setFiltroN3('') }}
                  className="text-xs rounded-lg px-2.5 py-1.5 w-full"
                  style={{
                    background: 'var(--surface-1)',
                    border: `1px solid ${filtroN1 ? '#3B82F6' : 'var(--border)'}`,
                    color: filtroN1 ? 'var(--text-1)' : 'var(--text-3)',
                    outline: 'none',
                  }}
                >
                  <option value="">Global (todos)</option>
                  {opcoesN1.map((g: any) => (
                    <option key={g.id} value={g.id}>{g.codigo} — {g.nome}</option>
                  ))}
                </select>

                {/* Filtro 2 — Nível 2 (Tarefas) */}
                <select
                  value={filtroN2}
                  onChange={e => { setFiltroN2(e.target.value); setFiltroN3('') }}
                  disabled={!filtroN1}
                  className="text-xs rounded-lg px-2.5 py-1.5 w-full"
                  style={{
                    background: 'var(--surface-1)',
                    border: `1px solid ${filtroN2 ? '#3B82F6' : 'var(--border)'}`,
                    color: !filtroN1 ? 'var(--text-3)' : filtroN2 ? 'var(--text-1)' : 'var(--text-3)',
                    outline: 'none',
                    cursor: !filtroN1 ? 'not-allowed' : 'pointer',
                  }}
                >
                  <option value="">Todos (nível 2)</option>
                  {opcoesN2.map((t: any) => (
                    <option key={t.id} value={t.id}>{t.codigo} — {t.nome}</option>
                  ))}
                </select>

                {/* Filtro 3 — Nível 3 (Detalhamentos) */}
                <select
                  value={filtroN3}
                  onChange={e => setFiltroN3(e.target.value)}
                  disabled={!filtroN2}
                  className="text-xs rounded-lg px-2.5 py-1.5 w-full"
                  style={{
                    background: 'var(--surface-1)',
                    border: `1px solid ${filtroN3 ? '#3B82F6' : 'var(--border)'}`,
                    color: !filtroN2 ? 'var(--text-3)' : filtroN3 ? 'var(--text-1)' : 'var(--text-3)',
                    outline: 'none',
                    cursor: !filtroN2 ? 'not-allowed' : 'pointer',
                  }}
                >
                  <option value="">Todos (nível 3)</option>
                  {opcoesN3.map((d: any) => (
                    <option key={d.id} value={d.id}>{d.codigo} — {d.descricao}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Gráfico */}
            <div className="px-4 pb-5 pt-3" style={{ background: 'var(--surface-1)', margin: '0 12px 12px', borderRadius: '10px' }}>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={chartAcompData} layout="vertical" margin={{ top: 8, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 10, fill: 'var(--text-3)' }}
                    tickFormatter={(v) => `${(v / 1000000).toFixed(1)}M`}
                    axisLine={{ stroke: 'var(--border)' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="nome"
                    tick={{ fontSize: 9, fill: 'var(--text-3)' }}
                    width={110}
                    axisLine={{ stroke: 'var(--border)' }}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={chartTooltipStyle}
                    formatter={(v) => formatCurrency(v as number)}
                  />
                  <Legend
                    iconSize={10}
                    wrapperStyle={{ fontSize: 11, color: 'var(--text-2)' }}
                  />
                  <Bar dataKey="contratado" name="Contratado" radius={[0, 3, 3, 0]}>
                    {chartAcompData.map((entry: any, i: number) => <Cell key={i} fill={`${entry.color}BB`} />)}
                  </Bar>
                  <Bar dataKey="medido" name="Medido" radius={[0, 3, 3, 0]}>
                    {chartAcompData.map((entry: any, i: number) => <Cell key={i} fill={entry.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </MaximizableCard>
        </div>

        {/* Contratos + Medições recentes */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Contratos */}
          <MaximizableCard
            title="Contratos Ativos"
            className="rounded-xl overflow-hidden group"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          >
            <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid var(--border)' }}>
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-1)' }}>Contratos Ativos</h3>
              <div className="flex items-center gap-1">
              <Link href="/contratos">
                <button
                  className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg transition-colors"
                  style={{ color: 'var(--text-2)' }}
                  onMouseEnter={e => { e.currentTarget.style.color = 'var(--text-1)'; e.currentTarget.style.background = 'var(--surface-3)' }}
                  onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-2)'; e.currentTarget.style.background = 'transparent' }}
                >
                  Ver todos <ArrowRight className="w-3 h-3" />
                </button>
              </Link>
              </div>
            </div>
            <div className="p-4 space-y-3">
              {contratos.map((c: any) => (
                <Link key={c.contrato_id} href={`/contratos/${c.contrato_id}`}>
                  <div
                    className="p-3 rounded-xl transition-all duration-150 cursor-pointer"
                    style={{
                      background: 'var(--surface-1)',
                      border: '1px solid var(--border)',
                    }}
                    onMouseEnter={e => {
                      e.currentTarget.style.borderColor = 'rgba(59,130,246,0.50)'
                      e.currentTarget.style.background = 'var(--surface-3)'
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.borderColor = 'var(--border)'
                      e.currentTarget.style.background = 'var(--surface-1)'
                    }}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <p className="font-semibold text-sm" style={{ color: 'var(--text-1)' }}>{c.numero}</p>
                        <p className="text-xs line-clamp-1 mt-0.5" style={{ color: 'var(--text-3)' }}>{c.descricao}</p>
                      </div>
                      <Badge className={getContratoStatusColor(c.status)}>
                        {CONTRATO_STATUS_LABELS[c.status as keyof typeof CONTRATO_STATUS_LABELS]}
                      </Badge>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs" style={{ color: 'var(--text-3)' }}>
                        <span>Avanço financeiro</span>
                        <span className="font-semibold" style={{ color: 'var(--text-2)' }}>
                          {formatPercent(c.percentual_medido || 0)}
                        </span>
                      </div>
                      {/* Custom progress bar */}
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface-3)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(c.percentual_medido || 0, 100)}%`,
                            background: 'linear-gradient(90deg, #2563EB, #06B6D4)',
                          }}
                        />
                      </div>
                      <div className="flex justify-between text-xs mt-1">
                        <span style={{ color: 'var(--text-3)' }}>
                          Medido:{' '}
                          <span className="font-medium" style={{ color: 'var(--text-2)' }}>
                            {formatCurrency(c.valor_medido || 0)}
                          </span>
                        </span>
                        <span style={{ color: 'var(--text-3)' }}>
                          Saldo:{' '}
                          <span className="font-medium" style={{ color: 'var(--text-2)' }}>
                            {formatCurrency(c.saldo || 0)}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </MaximizableCard>

          {/* Medições Recentes */}
          <MaximizableCard
            title="Medições Recentes"
            className="rounded-xl overflow-hidden group"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          >
            <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid var(--border)' }}>
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-1)' }}>Medições Recentes</h3>
              <div className="flex items-center gap-1">
              <Link href="/aprovacoes">
                <button
                  className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg transition-colors"
                  style={{ color: 'var(--text-2)' }}
                  onMouseEnter={e => { e.currentTarget.style.color = 'var(--text-1)'; e.currentTarget.style.background = 'var(--surface-3)' }}
                  onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-2)'; e.currentTarget.style.background = 'transparent' }}
                >
                  Fila de aprovação <ArrowRight className="w-3 h-3" />
                </button>
              </Link>
              </div>
            </div>
            <div className="p-4">
              <div className="space-y-1">
                {medicoesRecentes.map((m: any) => (
                  <Link key={m.id} href={`/contratos/${m.contrato?.id}/medicoes/${m.id}`}>
                    <div
                      className="flex items-center gap-3 p-2.5 rounded-xl transition-all duration-150 cursor-pointer"
                      style={{ border: '1px solid transparent' }}
                      onMouseEnter={e => {
                        e.currentTarget.style.background = 'var(--surface-3)'
                        e.currentTarget.style.borderColor = 'var(--border)'
                      }}
                      onMouseLeave={e => {
                        e.currentTarget.style.background = 'transparent'
                        e.currentTarget.style.borderColor = 'transparent'
                      }}
                    >
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                        style={{ background: 'rgba(59,130,246,0.12)' }}
                      >
                        <span
                          className="text-xs font-bold"
                          style={{
                            background: 'linear-gradient(90deg, #3B82F6, #06B6D4)',
                            WebkitBackgroundClip: 'text',
                            WebkitTextFillColor: 'transparent',
                          }}
                        >
                          #{String(m.numero).padStart(2, '0')}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium" style={{ color: 'var(--text-1)' }}>
                            Medição {m.periodo_referencia}
                          </span>
                          <Badge className={`${getMedicaoStatusColor(m.status as MedicaoStatus)} text-[10px]`}>
                            {MEDICAO_STATUS_LABELS[m.status as MedicaoStatus]}
                          </Badge>
                        </div>
                        <p className="text-xs" style={{ color: 'var(--text-3)' }}>{m.contrato?.numero}</p>
                      </div>
                      {/* `valor_total_exibicao` reconstrói mat + serv na mesma
                          régua dos cards; sem ele a MED-001 (fórmula antiga,
                          só serviço) aparece ao lado da MED-004 (mat + serv)
                          como se fossem comparáveis. Ver /api/dashboard. */}
                      <span className="text-sm font-semibold flex-shrink-0" style={{ color: 'var(--text-1)' }}>
                        {formatCurrency(m.valor_total_exibicao ?? m.valor_total)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </MaximizableCard>
        </div>
      </div>

    </div>
  )
}
