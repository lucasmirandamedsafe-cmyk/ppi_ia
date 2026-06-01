'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, LabelList } from 'recharts'

interface BreakdownRow {
  key: string
  sim: number; nao: number; total: number
  pctSim: number; pctNao: number
}

interface EducacaoMetrics {
  total: number
  matriculados: number;    pctMatriculados: number
  semMatricula: number;    pctSemMatricula: number
  frequencia: number
  creche: number;          pctCreche: number
  preEscola: number;       pctPreEscola: number
  encamIntersetorial: number; pctEncamIntersetorial: number
  matriculaZona:  BreakdownRow[]
  matriculaCor:   BreakdownRow[]
  matriculaEtapa: BreakdownRow[]
}

const GREEN  = '#059669'
const NAVY   = '#1B3A6B'
const YELLOW = '#D97706'
const ORANGE = '#EA580C'
const PINK   = '#DB2777'
const TEAL   = '#0F766E'

const C_NAO = '#DD8E5E'   // sem matrícula (laranja do BI)
const C_SIM = '#1B3A6B'   // com matrícula (navy do BI)

function fmtMil(n: number) { return n.toLocaleString('pt-BR') }
function fmtPct(n: number) { return n.toFixed(2).replace('.', ',') + '%' }
function fmtPctInt(n: number) { return Math.round(n) + '%' }

type SubTab = 'matriculas' | 'frequencia' | 'avaliacoes' | 'leitura'
const SUBTABS: { key: SubTab; label: string }[] = [
  { key: 'matriculas',  label: 'MATRÍCULAS' },
  { key: 'frequencia',  label: 'FREQUÊNCIA' },
  { key: 'avaliacoes',  label: 'AVALIAÇÕES' },
  { key: 'leitura',     label: 'AVALIAÇÃO DE LEITURA - PPAIC' },
]

/* ───────────────────────────── KPI cards ──────────────────────────────── */
interface KpiProps { topLabel: string; value: string; sub: string; subExtra?: string; bg: string; info?: boolean }
function KpiCard({ topLabel, value, sub, subExtra, bg, info }: KpiProps) {
  return (
    <div className="rounded-2xl px-4 py-3 flex flex-col flex-1 min-w-0" style={{ background: bg }}>
      <span style={{ fontSize: 8, letterSpacing: '0.1em', color: 'rgba(255,255,255,.7)', lineHeight: 1.4 }}
        className="font-bold uppercase">{topLabel}</span>
      <div className="flex items-end gap-1 mt-1">
        <span style={{ fontSize: '1.75rem', fontWeight: 900, lineHeight: 1, color: '#fff' }}>{value}</span>
        {info && <span style={{ fontSize: 14, fontWeight: 900, color: 'rgba(255,255,255,.6)', lineHeight: 1, marginBottom: 3 }}>ⓘ</span>}
      </div>
      <span style={{ fontSize: 8, letterSpacing: '0.12em', color: 'rgba(255,255,255,.85)', marginTop: 4 }}
        className="font-bold uppercase">{sub}</span>
      {subExtra && <span style={{ fontSize: 9, color: 'rgba(255,255,255,.6)', marginTop: 1 }} className="font-semibold">{subExtra}</span>}
    </div>
  )
}

const PanelTitle = ({ children }: { children: React.ReactNode }) => (
  <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', color: NAVY }} className="uppercase text-center">
    {children}
  </div>
)

function MatLegend() {
  return (
    <div className="flex items-center justify-center gap-4 shrink-0">
      <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.06em', color: '#475569' }} className="uppercase">Tem matrícula?</span>
      <span className="flex items-center gap-1.5">
        <span className="rounded-full" style={{ width: 9, height: 9, background: C_NAO }} />
        <span style={{ fontSize: 11, color: '#475569', fontWeight: 500 }}>Não</span>
      </span>
      <span className="flex items-center gap-1.5">
        <span className="rounded-full" style={{ width: 9, height: 9, background: C_SIM }} />
        <span style={{ fontSize: 11, color: '#475569', fontWeight: 500 }}>Sim</span>
      </span>
    </div>
  )
}

interface ChartRow { label: string; pctNao: number; pctSim: number; nao: number; sim: number }

/* Rótulo de segmento: "count pct%" (count em negrito) */
function segText(count: number, pct: number, decimals: boolean) {
  return { count: fmtMil(count), pct: decimals ? fmtPct(pct) : fmtPctInt(pct) }
}

/* ─────────────── Barras horizontais empilhadas (zona, cor) ──────────────── */
function HStackedBar({ rows, decimals }: { rows: ChartRow[]; decimals: boolean }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const label = (field: 'Nao' | 'Sim') => (props: any) => {
    const { x, y, width, height, index } = props
    const it = rows[index]
    if (!it || Number(width) < 38) return null
    const t = segText(field === 'Nao' ? it.nao : it.sim, field === 'Nao' ? it.pctNao : it.pctSim, decimals)
    return (
      <text x={Number(x) + Number(width) / 2} y={Number(y) + Number(height) / 2}
        textAnchor="middle" dominantBaseline="central" fontFamily="'Barlow', sans-serif" fill="#fff">
        <tspan fontSize={12} fontWeight={800}>{t.count}</tspan>
        <tspan fontSize={11} fontWeight={500} dx={4} fillOpacity={0.85}>{t.pct}</tspan>
      </text>
    )
  }
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 8, left: 4, bottom: 4 }} barCategoryGap="22%">
        <XAxis type="number" domain={[0, 100]} hide />
        <YAxis type="category" dataKey="label" width={104} interval={0}
          tick={{ fontSize: 11, fontFamily: "'Barlow', sans-serif", fill: '#334155', fontWeight: 600 }}
          axisLine={false} tickLine={false} />
        <Bar dataKey="pctNao" stackId="a" fill={C_NAO} isAnimationActive={false}>
          <LabelList content={label('Nao')} />
        </Bar>
        <Bar dataKey="pctSim" stackId="a" fill={C_SIM} isAnimationActive={false} radius={[0, 4, 4, 0]}>
          <LabelList content={label('Sim')} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

/* ─────────────── Barras verticais empilhadas (idade escolar) ────────────── */
function VStackedBar({ rows }: { rows: ChartRow[] }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const label = (field: 'Nao' | 'Sim') => (props: any) => {
    const { x, y, width, height, index } = props
    const it = rows[index]
    if (!it || Number(height) < 20) return null
    const t = segText(field === 'Nao' ? it.nao : it.sim, field === 'Nao' ? it.pctNao : it.pctSim, false)
    const cx = Number(x) + Number(width) / 2
    const cy = Number(y) + Number(height) / 2
    return (
      <text x={cx} textAnchor="middle" fontFamily="'Barlow', sans-serif" fill="#fff">
        <tspan x={cx} y={cy - 7} fontSize={14} fontWeight={800}>{t.count}</tspan>
        <tspan x={cx} y={cy + 11} fontSize={12} fontWeight={500} fillOpacity={0.9}>{t.pct}</tspan>
      </text>
    )
  }
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} margin={{ top: 4, right: 8, left: 4, bottom: 4 }} barCategoryGap="28%">
        <XAxis dataKey="label" interval={0}
          tick={{ fontSize: 12, fontFamily: "'Barlow', sans-serif", fill: '#334155', fontWeight: 600 }}
          axisLine={false} tickLine={false} />
        <YAxis type="number" domain={[0, 100]} hide />
        <Bar dataKey="pctNao" stackId="a" fill={C_NAO} isAnimationActive={false}>
          <LabelList content={label('Nao')} />
        </Bar>
        <Bar dataKey="pctSim" stackId="a" fill={C_SIM} isAnimationActive={false} radius={[4, 4, 0, 0]}>
          <LabelList content={label('Sim')} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

const Placeholder = ({ children }: { children: React.ReactNode }) => (
  <div className="flex-1 flex items-center justify-center text-gray-400 text-sm bg-white rounded-2xl shadow-sm">
    {children}
  </div>
)

/* ───────────────────────────── View principal ─────────────────────────── */
interface EduViewProps { totalCriancas: number; territorio?: string; cidade?: string; active?: boolean }

function locQuery(territorio?: string, cidade?: string) {
  const p = new URLSearchParams()
  if (territorio) p.set('territorio', territorio)
  if (cidade)     p.set('cidade', cidade)
  const s = p.toString()
  return s ? `?${s}` : ''
}

export default function EducacaoView({ totalCriancas, territorio = '', cidade = '', active = true }: EduViewProps) {
  const [data, setData]       = useState<EducacaoMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab]         = useState<SubTab>('matriculas')
  const lastKey = useRef<string | null>(null)

  async function fetchData() {
    setLoading(true)
    try {
      const res = await fetch(`/api/educacao-metrics${locQuery(territorio, cidade)}`)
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
    { topLabel: 'CRIANÇAS DE 0 A 6 ANOS', value: fmtMil(totalCriancas), sub: 'CADASTRADAS', bg: GREEN },
    { topLabel: 'CRIANÇAS DE 0 A 6 ANOS', value: loading ? '...' : fmtPct(d?.pctMatriculados ?? 0), sub: 'MATRICULADOS',
      subExtra: loading ? '' : `${(d?.matriculados ?? 0).toLocaleString('pt-BR')} MATRICULADOS`, bg: NAVY },
    { topLabel: 'CRIANÇAS DE 0 A 6 ANOS', value: loading ? '...' : fmtPct(d?.pctSemMatricula ?? 0), sub: 'SEM MATRÍCULA',
      subExtra: loading ? '' : `${(d?.semMatricula ?? 0).toLocaleString('pt-BR')} SEM MATRÍCULA`, bg: YELLOW, info: true },
    { topLabel: 'CRIANÇAS DE 0 A 6 ANOS', value: loading ? '...' : fmtPct(d?.frequencia ?? 0), sub: 'FREQUENCIA%', bg: '#7C3AED', info: true },
    { topLabel: 'MATRICULADAS', value: loading ? '...' : fmtPct(d?.pctCreche ?? 0), sub: 'CRECHE (0 A 3 ANOS)', bg: ORANGE },
    { topLabel: 'MATRICULADAS', value: loading ? '...' : fmtPct(d?.pctPreEscola ?? 0), sub: 'PRÉ-ESCOLA (4 A 5 ANOS)', bg: PINK },
    { topLabel: 'AVALIAÇÕES DIAGNÓSTICAS', value: loading ? '...' : fmtPct(d?.pctEncamIntersetorial ?? 0), sub: 'ENCAM. INTERSETORIAL', bg: TEAL, info: true },
  ]

  const zonaRows: ChartRow[] = (d?.matriculaZona ?? []).map(r => ({
    label: r.key === 'rural' ? 'ZONA RURAL' : 'ZONA URBANA',
    pctNao: r.pctNao, pctSim: r.pctSim, nao: r.nao, sim: r.sim,
  }))
  const corRows: ChartRow[] = (d?.matriculaCor ?? []).map(r => ({
    label: r.key, pctNao: r.pctNao, pctSim: r.pctSim, nao: r.nao, sim: r.sim,
  }))
  const etapaRows: ChartRow[] = (d?.matriculaEtapa ?? []).map(r => ({
    label: r.key, pctNao: r.pctNao, pctSim: r.pctSim, nao: r.nao, sim: r.sim,
  }))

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

      {/* Sub-abas */}
      <div className="flex gap-2 shrink-0">
        {SUBTABS.map(s => {
          const active = s.key === tab
          return (
            <button key={s.key} onClick={() => setTab(s.key)}
              className="flex-1 rounded-full py-2 transition-all"
              style={{
                fontSize: 12, fontWeight: 700, letterSpacing: '0.04em',
                background: active ? NAVY : '#EEF2F6',
                color: active ? '#fff' : '#64748B',
              }}>
              {s.label}
            </button>
          )
        })}
      </div>

      {/* Conteúdo */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">Carregando métricas de educação...</div>
      ) : tab === 'matriculas' ? (
        <div className="flex-1 flex flex-col gap-3 min-h-0">
          {/* Linha 1: por zona + por cor */}
          <div className="grid gap-3 min-h-0" style={{ gridTemplateColumns: '1fr 1fr', flex: '1 1 0' }}>
            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2 min-h-0">
              <PanelTitle>Crianças Matriculadas por Zona</PanelTitle>
              <MatLegend />
              <div className="flex-1 min-h-0"><HStackedBar rows={zonaRows} decimals /></div>
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2 min-h-0">
              <PanelTitle>Crianças Matriculadas por Cor</PanelTitle>
              <MatLegend />
              <div className="flex-1 min-h-0"><HStackedBar rows={corRows} decimals /></div>
            </div>
          </div>
          {/* Linha 2: por idade escolar */}
          <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2 min-h-0" style={{ flex: '1 1 0' }}>
            <PanelTitle>Crianças Matriculadas por Idade Escolar</PanelTitle>
            <MatLegend />
            <div className="flex-1 min-h-0"><VStackedBar rows={etapaRows} /></div>
          </div>
        </div>
      ) : (
        <Placeholder>Em breve</Placeholder>
      )}
    </div>
  )
}
