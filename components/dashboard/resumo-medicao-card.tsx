'use client'

import Link from 'next/link'
import { formatCurrency } from '@/lib/utils'

/** Vem de GET /api/dashboard → `resumo_medicao`. */
export interface ResumoMedicao {
  id: string
  numero: number
  status: string
  contrato_id: string
  periodo_referencia: string | null
  /** true = medição enviada e ainda não aprovada; false = última aprovada. */
  em_aberto: boolean
  /** NF de serviço da Wave, líquida (já sem retenção). */
  nf_servico: number
  /** NF de material da FIP (pedido fip_material da medição). */
  nf_fip: number
  total_fip: number
  retencao: number
  estimado: boolean
}

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

/** "2026-11" → "Nov/26". */
function mesLabel(periodo: string): string {
  const [ano, mes] = periodo.split('-')
  const i = parseInt(mes, 10) - 1
  return MESES[i] ? `${MESES[i]}/${ano.slice(2)}` : periodo
}

/**
 * Resumo da medição em aberto (ou da última aprovada). Mostra SÓ o que a FIP
 * fatura: NF de serviço (Wave, líquida) + NF de material FIP. O valor
 * contratual da medição fica de fora de propósito: ele inclui material de
 * outros fornecedores pago direto pelo faturamento direto e já gerou
 * expectativa errada no fornecedor.
 */
export function ResumoMedicaoCard({ r }: { r: ResumoMedicao }) {
  const cor = r.em_aberto ? '#F59E0B' : '#3B82F6'
  const periodo = r.periodo_referencia ? mesLabel(r.periodo_referencia) : ''

  const linha = (rotulo: string, valor: number, forte = false) => (
    <div className="flex items-baseline justify-between gap-3">
      <span
        className={forte ? 'text-xs font-bold uppercase tracking-wider' : 'text-xs'}
        style={{ color: forte ? 'var(--text-1)' : 'var(--text-2)' }}
      >
        {rotulo}
      </span>
      <span
        className={`tabular-nums ${forte ? 'text-lg sm:text-2xl font-bold' : 'text-sm font-semibold'}`}
        style={{ color: forte ? cor : 'var(--text-1)' }}
      >
        {formatCurrency(valor)}
      </span>
    </div>
  )

  return (
    <Link href={`/contratos/${r.contrato_id}/medicoes/${r.id}/informacon`}>
      <section
        className="rounded-xl p-3 sm:p-4 cursor-pointer transition-all"
        style={{ border: `2px solid ${cor}`, background: `${cor}10` }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
          <div className="sm:w-56 flex-shrink-0">
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: cor }}>
              Resumo da Medição
            </p>
            <p className="text-xl font-bold" style={{ color: 'var(--text-1)' }}>
              MED-{String(r.numero).padStart(3, '0')}{' '}
              <span className="text-sm font-medium" style={{ color: 'var(--text-3)' }}>{periodo}</span>
            </p>
            <span
              className="inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded"
              style={{ background: `${cor}26`, color: cor }}
            >
              {r.em_aberto ? 'EM APROVAÇÃO' : 'ÚLTIMA APROVADA'}
            </span>
          </div>
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1">
            <div className="space-y-1">
              {linha('NF de serviço (Wave) · já sem retenção', r.nf_servico)}
              {linha('NF FIP a faturar (material)', r.nf_fip)}
            </div>
            <div className="space-y-1 sm:border-l sm:pl-8" style={{ borderColor: 'var(--border)' }}>
              {linha('Total a faturar pela FIP', r.total_fip, true)}
              <p className="text-[10px]" style={{ color: 'var(--text-3)' }}>
                Retenção desta medição: {formatCurrency(r.retencao)} (descontada na NF de serviço).
                Material de outros fornecedores (fat. direto) não entra neste valor.
                {r.estimado && ' Valor estimado — o boletim ainda não pôde ser calculado.'}
              </p>
            </div>
          </div>
        </div>
      </section>
    </Link>
  )
}
