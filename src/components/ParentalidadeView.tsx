'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell, LabelList } from 'recharts'

interface MonoRow { label: string; value: number; pct: number }

interface ParentalidadeMetrics {
  total: number
  insegAlimentar: number;    pctInsegAlimentar: number
  familiasCrianca: number;   pctFamiliasCrianca: number
  monoparental: number;      pctMonoparental: number
  creche: number;            pctCreche: number
  preEscola: number;         pctPreEscola: number
  taxaMatricula: number;     pctTaxaMatricula: number
  monoparentalDist: MonoRow[]
}

const GREEN  = '#059669'
const NAVY   = '#1B3A6B'
const YELLOW = '#D97706'
const PURPLE = '#7C3AED'
const ORANGE = '#EA580C'
const PINK   = '#DB2777'
const TEAL   = '#0F766E'

function fmtMil(n: number) {
  return n.toLocaleString('pt-BR')
}
function fmtPct(n: number) {
  return n.toFixed(2).replace('.', ',') + '%'
}
function fmtPct1(n: number) {
  return n.toFixed(1).replace('.', ',') + '%'
}

const MONO_HI = '#E0A82E'   // Não monoparental (destaque)
const MONO_LO = '#F2DC9C'   // Mãe / Pai

/* ── Famílias Monoparentais — colunas em escala logarítmica (como no BI) ──── */
function MonoChart({ rows }: { rows: MonoRow[] }) {
  const maxVal = Math.max(1, ...rows.map(r => r.value))
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} barCategoryGap="28%" margin={{ top: 28, right: 12, left: 8, bottom: 4 }}>
        <XAxis dataKey="label" interval={0}
          tick={{ fontSize: 15, fontFamily: "'Barlow', sans-serif", fill: '#475569', fontWeight: 500 }}
          axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
        <YAxis scale="log" domain={[1, maxVal * 1.6]} ticks={[1, 100, 10000]} allowDataOverflow
          tick={{ fontSize: 15, fontFamily: "'Barlow', sans-serif", fill: '#94A3B8' }}
          axisLine={false} tickLine={false} width={48}
          tickFormatter={(v: number) => fmtMil(v)} />
        <Bar dataKey="value" radius={[3, 3, 0, 0]} isAnimationActive={false}>
          {rows.map((r, i) => <Cell key={i} fill={i === 0 ? MONO_HI : MONO_LO} />)}
          <LabelList content={(props: any) => {  // eslint-disable-line @typescript-eslint/no-explicit-any
            const { x, y, width, index } = props
            const it = rows[index]
            if (!it) return null
            return (
              <text x={Number(x) + Number(width) / 2} y={Number(y) - 9} textAnchor="middle"
                fontFamily="'Barlow', sans-serif" fontSize={16} fontWeight={800} fill="#334155">
                {fmtPct1(it.pct)} <tspan fontWeight={500} fill="#64748B">| {fmtMil(it.value)}</tspan>
              </text>
            )
          }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

interface KpiProps {
  topLabel: string
  value: string
  sub: string
  subExtra?: string
  bg: string
  info?: boolean
}

function KpiCard({ topLabel, value, sub, subExtra, bg, info }: KpiProps) {
  return (
    <div className="rounded-2xl px-4 py-3 flex flex-col flex-1 min-w-0" style={{ background: bg }}>
      <span style={{ fontSize: 14, letterSpacing: '0.1em', color: 'rgba(255,255,255,.7)', lineHeight: 1.4 }}
        className="font-bold uppercase">{topLabel}</span>
      <div className="flex items-end gap-1 mt-1">
        <span style={{ fontSize: '1.95rem', fontWeight: 900, lineHeight: 1, color: '#fff' }}>{value}</span>
        {info && (
          <span style={{ fontSize: 14, fontWeight: 900, color: 'rgba(255,255,255,.6)', lineHeight: 1, marginBottom: 3 }}>ⓘ</span>
        )}
      </div>
      <span style={{ fontSize: 14, letterSpacing: '0.12em', color: 'rgba(255,255,255,.85)', marginTop: 4 }}
        className="font-bold uppercase">{sub}</span>
      {subExtra && (
        <span style={{ fontSize: 15, color: 'rgba(255,255,255,.6)', marginTop: 1 }}
          className="font-semibold">{subExtra}</span>
      )}
    </div>
  )
}

interface ParViewProps { totalCriancas: number; territorio?: string; cidade?: string; active?: boolean }

function locQuery(territorio?: string, cidade?: string) {
  const p = new URLSearchParams()
  if (territorio) p.set('territorio', territorio)
  if (cidade)     p.set('cidade', cidade)
  const s = p.toString()
  return s ? `?${s}` : ''
}

export default function ParentalidadeView({ totalCriancas, territorio = '', cidade = '', active = true }: ParViewProps) {
  const [data, setData]       = useState<ParentalidadeMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const lastKey = useRef<string | null>(null)
  /* Guarda contra respostas obsoletas: a consulta estadual é muito mais lenta que a
     municipal; sem isso a resposta do estado chega depois e sobrescreve a da cidade. */
  const dataSeq = useRef(0)

  async function fetchData() {
    const seq = ++dataSeq.current
    setLoading(true)
    try {
      const res = await fetch(`/api/parentalidade-metrics${locQuery(territorio, cidade)}`)
      const json = res.ok ? await res.json() : null
      if (seq !== dataSeq.current) return          // resposta obsoleta: descarta
      if (json) setData(json)
    } finally {
      if (seq === dataSeq.current) setLoading(false)
    }
  }

  useEffect(() => {
    if (!active) return
    const key = `${territorio}|${cidade}`
    if (lastKey.current === key) return
    lastKey.current = key
    fetchData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, territorio, cidade])

  const d = data

  const kpis: KpiProps[] = [
    {
      topLabel: 'CRIANÇAS DE 0 A 6 ANOS',
      value:    fmtMil(totalCriancas),
      sub:      'CADASTRADAS',
      bg:       GREEN,
    },
    {
      topLabel: 'CRIANÇAS DE 0 A 6 ANOS',
      value:    loading ? '...' : fmtPct(d?.pctInsegAlimentar ?? 0),
      sub:      'INSEG. ALIMENTAR',
      subExtra: loading ? '' : `${(d?.insegAlimentar ?? 0).toLocaleString('pt-BR')} FAMÍLIAS`,
      bg:       NAVY,
    },
    {
      topLabel: 'CRIANÇAS DE 0 A 6 ANOS',
      value:    loading ? '...' : fmtPct(d?.pctFamiliasCrianca ?? 0),
      sub:      'FAMÍLIAS COM CRIANÇA 0-6',
      subExtra: loading ? '' : `${(d?.familiasCrianca ?? 0).toLocaleString('pt-BR')} FAMÍLIAS`,
      bg:       YELLOW,
      info:     true,
    },
    {
      topLabel: 'CRIANÇAS DE 0 A 6 ANOS',
      value:    loading ? '...' : fmtPct(d?.pctMonoparental ?? 0),
      sub:      'EM FAMÍLIAS MONOPARENTAIS',
      subExtra: loading ? '' : `${(d?.monoparental ?? 0).toLocaleString('pt-BR')} CRIANÇAS`,
      bg:       PURPLE,
      info:     true,
    },
    {
      topLabel: 'MATRICULADAS',
      value:    loading ? '...' : fmtPct(d?.pctCreche ?? 0),
      sub:      'CRECHE (0 A 3 ANOS)',
      bg:       ORANGE,
    },
    {
      topLabel: 'MATRICULADAS',
      value:    loading ? '...' : fmtPct(d?.pctPreEscola ?? 0),
      sub:      'PRÉ-ESCOLA (4 A 5 ANOS)',
      bg:       PINK,
    },
    {
      topLabel: 'AVALIAÇÕES DIAGNÓSTICAS',
      value:    loading ? '...' : fmtPct(d?.pctTaxaMatricula ?? 0),
      sub:      'TAXA DE MATRÍCULA',
      subExtra: loading ? '' : `${(d?.taxaMatricula ?? 0).toLocaleString('pt-BR')} MATRICULADOS`,
      bg:       TEAL,
      info:     true,
    },
  ]

  return (
    <div className="flex-1 flex flex-col min-h-0 px-4 pb-4 pt-3 gap-4">

      {/* KPI strip */}
      <div className="flex gap-2 shrink-0">
        {kpis.map((k, i) => <KpiCard key={i} {...k} />)}
        <button
          onClick={fetchData}
          className="shrink-0 rounded-full border border-gray-300 flex items-center justify-center hover:border-gray-500 transition-all self-center"
          style={{ width: 32, height: 32 }}
        >
          <RefreshCw className={`w-3.5 h-3.5 text-gray-500 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Detail panels */}
      {!loading && d && (
        <div className="flex-1 flex flex-col gap-3 min-h-0">

        {/* Famílias Monoparentais — gráfico de colunas (escala log) */}
        <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2 min-h-0" style={{ flex: '1.2 1 0' }}>
          <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: '0.1em', color: NAVY }}
            className="uppercase text-center">Famílias Monoparentais</div>
          <div className="flex-1 min-h-0"><MonoChart rows={d.monoparentalDist ?? []} /></div>
        </div>

        <div className="grid gap-3 min-h-0" style={{ gridTemplateColumns: '1fr 1fr', flex: '1 1 0' }}>

          {/* Famílias */}
          <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-3">
            <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.14em', color: NAVY }}
              className="uppercase">Perfil das Famílias</div>
            {[
              { label: 'Famílias com Criança 0-6', value: d.familiasCrianca, pct: d.pctFamiliasCrianca, color: YELLOW },
              { label: 'Insegurança Alimentar',     value: d.insegAlimentar,  pct: d.pctInsegAlimentar,  color: NAVY },
            ].map(row => (
              <div key={row.label} className="flex flex-col gap-1">
                <div className="flex justify-between items-center">
                  <span style={{ fontSize: 15, color: '#475569', fontWeight: 500 }}>{row.label}</span>
                  <span style={{ fontSize: 15, fontWeight: 700, color: NAVY }}>
                    {row.value.toLocaleString('pt-BR')}{' '}
                    <span style={{ color: '#94A3B8', fontWeight: 400 }}>({fmtPct(row.pct)})</span>
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden">
                  <div className="h-full rounded-full transition-all"
                    style={{ width: `${Math.min(row.pct * 2.5, 100)}%`, background: row.color }} />
                </div>
              </div>
            ))}
          </div>

          {/* Crianças */}
          <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-3">
            <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.14em', color: NAVY }}
              className="uppercase">Perfil das Crianças</div>
            {[
              { label: 'Famílias Monoparentais', value: d.monoparental,    pct: d.pctMonoparental,    color: PURPLE },
              { label: 'Com Matrícula (Creche)',  value: d.creche,          pct: d.pctCreche,          color: ORANGE },
              { label: 'Com Matrícula (Pré-esc)', value: d.preEscola,       pct: d.pctPreEscola,       color: PINK },
              { label: 'Taxa de Matrícula',       value: d.taxaMatricula,   pct: d.pctTaxaMatricula,   color: TEAL },
            ].map(row => (
              <div key={row.label} className="flex flex-col gap-1">
                <div className="flex justify-between items-center">
                  <span style={{ fontSize: 15, color: '#475569', fontWeight: 500 }}>{row.label}</span>
                  <span style={{ fontSize: 15, fontWeight: 700, color: NAVY }}>
                    {row.value.toLocaleString('pt-BR')}{' '}
                    <span style={{ color: '#94A3B8', fontWeight: 400 }}>({fmtPct(row.pct)})</span>
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden">
                  <div className="h-full rounded-full transition-all"
                    style={{ width: `${Math.min(row.pct * 2.5, 100)}%`, background: row.color }} />
                </div>
              </div>
            ))}
          </div>

        </div>
        </div>
      )}

      {loading && (
        <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
          Carregando métricas de parentalidade...
        </div>
      )}
    </div>
  )
}
