'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell, LabelList } from 'recharts'

interface RendaRow { label: string; n: number; pct: number }
interface BeneficioRow { label: string; n: number; pct: number }
interface InsegRow { pergunta: string; sim: number; nao: number; pctSim: number; pctNao: number }

interface SegurancaMetrics {
  totalAvaliadas: number
  cadunico: number;       pctCadunico: number
  beneficio: number;      pctBeneficio: number
  visitaAcs: number;      pctVisitaAcs: number
  visitaCras: number;     pctVisitaCras: number
  areaRisco: number;      pctAreaRisco: number
  pobrezaExtrema: number; pctPobrezaExtrema: number
  renda: RendaRow[]
  beneficios: BeneficioRow[]
  inseg: InsegRow[]
}

const RENDA_CORES = ['#7C2D12', '#9A3412', '#C2410C', '#EA580C', '#F59E5B', '#FBBF8A', '#FCD9B6']
const INSEG_NAO = '#E0A82E'
const INSEG_SIM = '#1B3A6B'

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

interface KpiProps {
  topLabel: string
  value: string
  sub: string
  subExtra?: string
  bg: string
}

function KpiCard({ topLabel, value, sub, subExtra, bg }: KpiProps) {
  return (
    <div className="rounded-2xl px-4 py-3 flex flex-col flex-1 min-w-0" style={{ background: bg }}>
      <span style={{ fontSize: 14, letterSpacing: '0.1em', color: 'rgba(255,255,255,.7)', lineHeight: 1.4 }}
        className="font-bold uppercase">{topLabel}</span>
      <div className="flex items-end gap-1 mt-1">
        <span style={{ fontSize: '1.95rem', fontWeight: 900, lineHeight: 1, color: '#fff' }}>{value}</span>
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

function fmtPct1(n: number) { return n.toFixed(1).replace('.', ',') + '%' }
const PanelTitle = ({ children }: { children: React.ReactNode }) => (
  <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.12em', color: NAVY }} className="uppercase">{children}</div>
)

/* ── Famílias por renda per capita (barras horizontais) ──────────────────── */
function RendaChart({ rows }: { rows: RendaRow[] }) {
  const h = Math.max(180, rows.length * 38)
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={rows} layout="vertical" barCategoryGap="20%" margin={{ top: 2, right: 70, left: 4, bottom: 2 }}>
        <XAxis type="number" hide />
        <YAxis dataKey="label" type="category" width={160}
          tick={{ fontSize: 12, fontFamily: "'Barlow', sans-serif", fill: '#475569', fontWeight: 500 }}
          axisLine={false} tickLine={false} />
        <Bar dataKey="pct" radius={[0, 4, 4, 0]} isAnimationActive={false} minPointSize={2} maxBarSize={22}>
          {rows.map((_, i) => <Cell key={i} fill={RENDA_CORES[i] ?? '#FCD9B6'} />)}
          <LabelList content={(props: any) => {  // eslint-disable-line @typescript-eslint/no-explicit-any
            const { x, y, width, height, index } = props
            const it = rows[index]
            if (!it) return null
            const rx = Number(x) + Number(width) + 6
            const cy = Number(y) + Number(height) / 2
            return (
              <text fontFamily="'Barlow', sans-serif" dominantBaseline="central">
                <tspan x={rx} y={cy - 6} fontSize={13} fontWeight={800} fill="#1E293B">{fmtPct1(it.pct)}</tspan>
                <tspan x={rx} y={cy + 8} fontSize={12} fontWeight={500} fill="#64748B">{it.n.toLocaleString('pt-BR')}</tspan>
              </text>
            )
          }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

/* ── Insegurança alimentar (2 colunas empilhadas Sim/Não) ────────────────── */
function InsegBars({ rows }: { rows: InsegRow[] }) {
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex items-center justify-center gap-4 shrink-0 mb-2">
        <span className="flex items-center gap-1.5"><span className="rounded-full" style={{ width: 9, height: 9, background: INSEG_NAO }} /><span style={{ fontSize: 14, color: '#475569', fontWeight: 500 }}>Não</span></span>
        <span className="flex items-center gap-1.5"><span className="rounded-full" style={{ width: 9, height: 9, background: INSEG_SIM }} /><span style={{ fontSize: 14, color: '#475569', fontWeight: 500 }}>Sim</span></span>
      </div>
      <div className="flex-1 grid gap-4 min-h-0" style={{ gridTemplateColumns: `repeat(${rows.length}, 1fr)` }}>
        {rows.map((r, i) => (
          <div key={i} className="flex flex-col min-h-0">
            <div className="flex-1 flex flex-col rounded-lg overflow-hidden min-h-0" style={{ minHeight: 120 }}>
              <div className="flex flex-col items-center justify-center text-white" style={{ background: INSEG_SIM, flexGrow: Math.max(4, r.pctSim) }}>
                <span style={{ fontSize: 15, fontWeight: 800 }}>{r.sim.toLocaleString('pt-BR')}</span>
                <span style={{ fontSize: 14, opacity: .9 }}>{Math.round(r.pctSim)}%</span>
              </div>
              <div className="flex flex-col items-center justify-center" style={{ background: INSEG_NAO, color: '#fff', flexGrow: Math.max(4, r.pctNao) }}>
                <span style={{ fontSize: 15, fontWeight: 800 }}>{r.nao.toLocaleString('pt-BR')}</span>
                <span style={{ fontSize: 14, opacity: .95 }}>{Math.round(r.pctNao)}%</span>
              </div>
            </div>
            <p style={{ fontSize: 15, color: '#64748B', fontFamily: 'Barlow, sans-serif', lineHeight: 1.3, marginTop: 6, textAlign: 'center' }}>{r.pergunta}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

interface SegViewProps { territorio?: string; cidade?: string; active?: boolean }

function locQuery(territorio?: string, cidade?: string) {
  const p = new URLSearchParams()
  if (territorio) p.set('territorio', territorio)
  if (cidade)     p.set('cidade', cidade)
  const s = p.toString()
  return s ? `?${s}` : ''
}

export default function SegurancaView({ territorio = '', cidade = '', active = true }: SegViewProps) {
  const [data, setData]       = useState<SegurancaMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const lastKey = useRef<string | null>(null)

  async function fetchData() {
    setLoading(true)
    try {
      const res = await fetch(`/api/seguranca-metrics${locQuery(territorio, cidade)}`)
      if (res.ok) setData(await res.json())
    } finally {
      setLoading(false)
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
      topLabel: 'FAMÍLIAS',
      value:    loading ? '...' : fmtMil(d?.totalAvaliadas ?? 0),
      sub:      'FAMÍLIAS AVALIADAS',
      bg:       GREEN,
    },
    {
      topLabel: 'FAMÍLIAS',
      value:    loading ? '...' : fmtPct(d?.pctCadunico ?? 0),
      sub:      'INSCRITAS NO CADÚNICO',
      subExtra: loading ? '' : `${(d?.cadunico ?? 0).toLocaleString('pt-BR')} FAMÍLIAS`,
      bg:       NAVY,
    },
    {
      topLabel: 'FAMÍLIAS',
      value:    loading ? '...' : fmtPct(d?.pctBeneficio ?? 0),
      sub:      'TEM BENEFÍCIO SOCIAL',
      subExtra: loading ? '' : `${(d?.beneficio ?? 0).toLocaleString('pt-BR')} FAMÍLIAS`,
      bg:       YELLOW,
    },
    {
      topLabel: 'FAMÍLIAS',
      value:    loading ? '...' : fmtPct(d?.pctVisitaAcs ?? 0),
      sub:      'RECEBEM VISITA DE ACS',
      subExtra: loading ? '' : `${(d?.visitaAcs ?? 0).toLocaleString('pt-BR')} FAMÍLIAS`,
      bg:       PURPLE,
    },
    {
      topLabel: 'FAMÍLIAS',
      value:    loading ? '...' : fmtPct(d?.pctVisitaCras ?? 0),
      sub:      'RECEBEM VISITA DO CRAS',
      subExtra: loading ? '' : `${(d?.visitaCras ?? 0).toLocaleString('pt-BR')} FAMÍLIAS`,
      bg:       ORANGE,
    },
    {
      topLabel: 'FAMÍLIAS',
      value:    loading ? '...' : fmtPct(d?.pctAreaRisco ?? 0),
      sub:      'MORAM EM ÁREA DE RISCO',
      subExtra: loading ? '' : `${(d?.areaRisco ?? 0).toLocaleString('pt-BR')} FAMÍLIAS`,
      bg:       PINK,
    },
    {
      topLabel: 'FAMÍLIAS',
      value:    loading ? '...' : fmtPct(d?.pctPobrezaExtrema ?? 0),
      sub:      'EM POBREZA EXTREMA',
      subExtra: loading ? '' : `${(d?.pobrezaExtrema ?? 0).toLocaleString('pt-BR')} FAMÍLIAS`,
      bg:       TEAL,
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
        <div className="flex-1 grid gap-3 min-h-0" style={{ gridTemplateColumns: '1fr 1fr' }}>

          {/* ESQUERDA: Acesso a Serviços + Principais Benefícios Sociais */}
          <div className="flex flex-col gap-3 min-h-0">
            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-3 shrink-0">
              <PanelTitle>Acesso a Serviços</PanelTitle>
              {[
                { label: 'Inscritas no CadÚnico',    value: d.cadunico,    pct: d.pctCadunico,   color: NAVY },
                { label: 'Com Benefício Social',      value: d.beneficio,   pct: d.pctBeneficio,  color: YELLOW },
                { label: 'Recebem Visita de ACS',     value: d.visitaAcs,   pct: d.pctVisitaAcs,  color: PURPLE },
                { label: 'Recebem Visita do CRAS',    value: d.visitaCras,  pct: d.pctVisitaCras, color: ORANGE },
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
                    <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(row.pct, 100)}%`, background: row.color }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2.5 flex-1 min-h-0">
              <PanelTitle>Principais Benefícios Sociais</PanelTitle>
              {(d.renda ? d.beneficios : []).map(row => (
                <div key={row.label} className="flex items-center gap-3">
                  <span className="text-right shrink-0" style={{ width: 132, fontSize: 15, color: '#475569', fontFamily: 'Barlow, sans-serif', fontWeight: 500, lineHeight: 1.15 }}>{row.label}</span>
                  <div className="flex-1 h-5 rounded bg-gray-100 overflow-hidden relative">
                    <div className="h-full rounded transition-all" style={{ width: `${Math.max(2, Math.min(row.pct, 100))}%`, background: INSEG_NAO }} />
                  </div>
                  <span className="shrink-0" style={{ fontSize: 15, fontWeight: 700, color: NAVY, width: 86 }}>
                    {fmtPct1(row.pct)} <span style={{ color: '#94A3B8', fontWeight: 500 }}>{row.n.toLocaleString('pt-BR')}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* DIREITA: Famílias por Renda per Capita + Insegurança Alimentar */}
          <div className="flex flex-col gap-3 min-h-0">
            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2 min-h-0" style={{ flex: '1.1 1 0' }}>
              <PanelTitle>Famílias por Renda per Capita</PanelTitle>
              <div className="flex-1 min-h-0"><RendaChart rows={d.renda ?? []} /></div>
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2 min-h-0" style={{ flex: '1 1 0' }}>
              <PanelTitle>Insegurança Alimentar</PanelTitle>
              <InsegBars rows={d.inseg ?? []} />
            </div>
          </div>

        </div>
      )}

      {loading && (
        <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
          Carregando métricas de segurança...
        </div>
      )}
    </div>
  )
}
