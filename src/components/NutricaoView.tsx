'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCw, AlertTriangle } from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell, LabelList,
} from 'recharts'

interface DistRow { bucket: string; value: number; pct: number }
interface SplitRow {
  sexo?: 'masculino' | 'feminino'; idade?: number
  low: number; high: number; total: number; pctLow: number; pctHigh: number
}
interface MetricBlock {
  dist: DistRow[]
  sexo: SplitRow[]
  idade: SplitRow[]
  foraNormal: number
  pctForaNormal: number
}

interface NutricaoMetrics {
  avaliadas: number
  metrics: Record<MetricKey, MetricBlock>
  peso: number;     pctPeso: number
  estatura: number; pctEstatura: number
  imc: number;      pctImc: number
  cefalico: number; pctCefalico: number
  braquial: number; pctBraquial: number
}

type MetricKey = 'peso' | 'estatura' | 'imc' | 'cefalico' | 'braquial'

const NAVY  = '#0D1F3C'
const NAVY2 = '#1B3A6B'
const LOW_COLOR  = '#E8B23A'   // faixas baixas (desnutrição) — amarelo
const HIGH_COLOR = '#1B3A6B'   // faixas altas (excesso) — navy

/* Metadados de exibição por métrica */
interface MetricMeta {
  key: MetricKey
  tab: string
  noun: string                 // usado nos títulos
  lowLabel: string
  highLabel: string            // '' quando a métrica não tem faixa alta
  bucketColors: Record<string, string>
}

const METRICS: MetricMeta[] = [
  {
    key: 'peso', tab: 'PESO', noun: 'PESO',
    lowLabel: 'Crianças desnutridas', highLabel: 'Crianças com peso elevado',
    bucketColors: {
      'Sem dados': '#94A3B8', 'Muito Baixo Peso': '#C2410C', 'Baixo Peso': '#EA580C',
      'Normal': '#2E9B5F', 'Peso Elevado': '#E0A82E',
    },
  },
  {
    key: 'estatura', tab: 'ESTATURA', noun: 'ESTATURA',
    lowLabel: 'Estatura baixa', highLabel: 'Estatura elevada',
    bucketColors: {
      'Sem dados': '#94A3B8', 'Estatura Muito Baixa': '#C2410C', 'Estatura Baixa': '#EA580C',
      'Normal': '#2E9B5F', 'Estatura Z-Score 3': '#E0A82E',
    },
  },
  {
    key: 'imc', tab: 'IMC', noun: 'IMC',
    lowLabel: 'Baixo IMC (magreza)', highLabel: 'Excesso de peso',
    bucketColors: {
      'Sem dados': '#94A3B8', 'Magreza Acentuada': '#C2410C', 'Magreza': '#EA580C',
      'Normal': '#2E9B5F', 'Sobrepeso': '#E0A82E', 'Obesidade': '#B45309',
    },
  },
  {
    key: 'cefalico', tab: 'PER. CEFÁLICO', noun: 'PERÍMETRO CEFÁLICO',
    lowLabel: 'Microcefalia', highLabel: 'Macrocefalia',
    bucketColors: {
      'Sem dados': '#94A3B8', 'Microcefalia': '#EA580C', 'Normal': '#2E9B5F', 'Macrocefalia': '#E0A82E',
    },
  },
  {
    key: 'braquial', tab: 'PER. BRAQUIAL', noun: 'PERÍMETRO BRAQUIAL',
    lowLabel: 'Perímetro baixo', highLabel: '',
    bucketColors: {
      'Sem dados': '#94A3B8', 'Perímetro Baixo': '#EA580C', 'Normal': '#2E9B5F',
    },
  },
]

function fmtMil(n: number) { return n.toLocaleString('pt-BR') }
function fmtPct(n: number) { return n.toFixed(2).replace('.', ',') + '%' }
function fmtPct1(n: number) { return n.toFixed(1).replace('.', ',') + '%' }

/* ───────────────────────── KPI cards (inalterado) ──────────────────────── */
interface KpiProps {
  topLabel: string; value: string; sub: string; subExtra?: string
  bg: string; warning?: boolean; exclamation?: boolean
}
function KpiCard({ topLabel, value, sub, subExtra, bg, warning, exclamation }: KpiProps) {
  return (
    <div className="rounded-2xl px-4 py-3 flex flex-col flex-1 min-w-0" style={{ background: bg }}>
      <span style={{ fontSize: 14, letterSpacing: '0.1em', color: 'rgba(255,255,255,.7)', lineHeight: 1.4 }}
        className="font-bold uppercase">{topLabel}</span>
      <div className="flex items-end gap-1 mt-1">
        <span style={{ fontSize: '1.95rem', fontWeight: 900, lineHeight: 1, color: '#fff' }}>{value}</span>
        {warning    && <AlertTriangle className="w-4 h-4 mb-0.5" style={{ color: '#FCD34D' }} />}
        {exclamation && <span style={{ fontSize: 18, fontWeight: 900, color: '#FCD34D', lineHeight: 1, marginBottom: 2 }}>!</span>}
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

/* ───────────────── Distribuição por classificação (colunas) ────────────── */
function DistChart({ rows, colors }: { rows: DistRow[]; colors: Record<string, string> }) {
  const maxPct = Math.max(1, ...rows.map(r => r.pct))
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} barCategoryGap="22%" margin={{ top: 26, right: 8, left: 4, bottom: 4 }}>
        <XAxis dataKey="bucket" interval={0}
          tick={{ fontSize: 15, fontFamily: "'Barlow', sans-serif", fill: '#475569', fontWeight: 600 }}
          axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
        <YAxis hide domain={[0, maxPct * 1.18]} />
        <Bar dataKey="pct" radius={[4, 4, 0, 0]} isAnimationActive={false} minPointSize={2}>
          {rows.map((r, i) => <Cell key={i} fill={colors[r.bucket] ?? '#94A3B8'} />)}
          <LabelList content={(props: any) => {  // eslint-disable-line @typescript-eslint/no-explicit-any
            const { x, y, width, index } = props
            const it = rows[index]
            if (!it) return null
            const cx = Number(x) + Number(width) / 2
            return (
              <text x={cx} y={Number(y) - 7} textAnchor="middle" fontFamily="'Barlow', sans-serif" fontSize={15}>
                <tspan fontWeight={800} fill="#1E293B">{fmtPct(it.pct)}</tspan>
                <tspan dx={4} fontWeight={500} fill="#64748B">{fmtMil(it.value)}</tspan>
              </text>
            )
          }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

/* ─────────── Taxa fora do normal por sexo / idade (barras empilhadas) ───── */
interface SplitChartRow { nome: string; pctLow: number; low: number; pctHigh: number; high: number; totalPct: number; pctLowDisplay?: number }

// Mínimo como fração do maxTotal para garantir pixels suficientes para o label
const MIN_LOW_FRAC = 0.22  // 22% do maior total → ~30px num chart de ~140px

function SplitChart({ rows, hasHigh }: { rows: SplitChartRow[]; hasHigh: boolean }) {
  const rawMax = Math.max(1, ...rows.map(r => r.pctLow + r.pctHigh))
  const minLow  = rawMax * MIN_LOW_FRAC
  // Recalcula display dentro do componente para ter acesso ao rawMax
  const displayRows = rows.map(r => ({
    ...r,
    pctLowDisplay: r.low > 0 ? Math.max(r.pctLow, minLow) : 0,
  }))
  const maxTotal = Math.max(1, ...displayRows.map(r => r.pctLowDisplay + r.pctHigh))

  const segLabel = (field: 'Low' | 'High') => (props: any) => {  // eslint-disable-line @typescript-eslint/no-explicit-any
    const { x, y, width, height, index } = props
    const it = displayRows[index]
    if (!it) return null
    const pct = field === 'Low' ? it.pctLow : it.pctHigh
    const val = field === 'Low' ? it.low : it.high
    if (!val) return null
    const cx = Number(x) + Number(width) / 2
    const h = Number(height)
    if (h < 14) return null

    const cy = Number(y) + h / 2
    // Duas linhas quando há espaço; uma linha (só %) quando apertado
    if (h < 28) {
      return (
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
          fontFamily="'Barlow', sans-serif" fontSize={11} fontWeight={700} fill="#fff">
          {fmtPct(pct)}
        </text>
      )
    }
    return (
      <g>
        <text x={cx} y={cy - 8} textAnchor="middle" dominantBaseline="central"
          fontFamily="'Barlow', sans-serif" fontSize={13} fontWeight={700} fill="#fff">
          {fmtPct(pct)}
        </text>
        <text x={cx} y={cy + 8} textAnchor="middle" dominantBaseline="central"
          fontFamily="'Barlow', sans-serif" fontSize={11} fontWeight={500} fill="#fff">
          {fmtMil(val)}
        </text>
      </g>
    )
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={displayRows} barCategoryGap="32%" margin={{ top: 24, right: 8, left: 4, bottom: 4 }}>
        <XAxis dataKey="nome" interval={0}
          tick={{ fontSize: 16, fontFamily: "'Barlow', sans-serif", fill: '#475569', fontWeight: 600 }}
          axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
        <YAxis hide domain={[0, maxTotal * 1.22]} />
        <Bar dataKey="pctLowDisplay" stackId="a" fill={LOW_COLOR} isAnimationActive={false} radius={hasHigh ? 0 : [4, 4, 0, 0]}>
          <LabelList content={segLabel('Low')} />
        </Bar>
        {hasHigh && (
          <Bar dataKey="pctHigh" stackId="a" fill={HIGH_COLOR} isAnimationActive={false} radius={[4, 4, 0, 0]}>
            <LabelList content={segLabel('High')} />
            <LabelList content={(props: any) => {  // eslint-disable-line @typescript-eslint/no-explicit-any
              const { x, y, width, index } = props
              const it = rows[index]
              if (!it) return null
              return (
                <text x={Number(x) + Number(width) / 2} y={Number(y) - 7} textAnchor="middle"
                  fontFamily="'Barlow', sans-serif" fontSize={15} fontWeight={800} fill="#1E293B">
                  {fmtPct1(it.totalPct)}
                </text>
              )
            }} />
          </Bar>
        )}
      </BarChart>
    </ResponsiveContainer>
  )
}

function Legend({ meta }: { meta: MetricMeta }) {
  return (
    <div className="flex items-center gap-4 shrink-0">
      <span className="flex items-center gap-1.5">
        <span className="rounded-full" style={{ width: 9, height: 9, background: LOW_COLOR }} />
        <span style={{ fontSize: 13, color: '#475569', fontFamily: 'Barlow, sans-serif', fontWeight: 500 }}>{meta.lowLabel}</span>
      </span>
      {meta.highLabel && (
        <span className="flex items-center gap-1.5">
          <span className="rounded-full" style={{ width: 9, height: 9, background: HIGH_COLOR }} />
          <span style={{ fontSize: 16, color: '#475569', fontFamily: 'Barlow, sans-serif', fontWeight: 500 }}>{meta.highLabel}</span>
        </span>
      )}
    </div>
  )
}

const PanelTitle = ({ children }: { children: React.ReactNode }) => (
  <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.12em', color: NAVY2 }} className="uppercase">
    {children}
  </div>
)

/* ───────────────────────────── View principal ─────────────────────────── */
interface NutViewProps { totalCriancas: number; territorio?: string; cidade?: string; active?: boolean }

function locQuery(territorio?: string, cidade?: string) {
  const p = new URLSearchParams()
  if (territorio) p.set('territorio', territorio)
  if (cidade)     p.set('cidade', cidade)
  const s = p.toString()
  return s ? `?${s}` : ''
}

export default function NutricaoView({ totalCriancas, territorio = '', cidade = '', active = true }: NutViewProps) {
  const [data, setData]       = useState<NutricaoMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab]         = useState<MetricKey>('peso')
  const lastKey = useRef<string | null>(null)
  /* Guarda contra respostas obsoletas: a consulta estadual é muito mais lenta que a
     municipal; sem isso a resposta do estado chega depois e sobrescreve a da cidade. */
  const dataSeq = useRef(0)

  async function fetchData() {
    const seq = ++dataSeq.current
    setLoading(true)
    try {
      const res = await fetch(`/api/nutricao-metrics${locQuery(territorio, cidade)}`)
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
  const pctAvaliadas = totalCriancas > 0 && d
    ? Math.round((d.avaliadas / totalCriancas) * 10000) / 100
    : 0

  const kpis: KpiProps[] = [
    { topLabel: 'CRIANÇAS DE 0 A 6 ANOS', value: fmtMil(totalCriancas), sub: 'CADASTRADAS', bg: '#0F766E' },
    { topLabel: 'CRIANÇAS DE 0 A 6 ANOS', value: loading ? '...' : fmtPct(pctAvaliadas), sub: 'AVALIADAS',
      subExtra: loading ? '' : `${(d?.avaliadas ?? 0).toLocaleString('pt-BR')} AVALIADAS`, bg: NAVY2 },
    { topLabel: 'CRIANÇAS AVALIADAS', value: loading ? '...' : fmtPct(d?.pctPeso ?? 0), sub: 'PESO ALTERADO', bg: '#B45309', exclamation: true },
    { topLabel: 'CRIANÇAS AVALIADAS', value: loading ? '...' : fmtPct(d?.pctEstatura ?? 0), sub: 'ESTATURA ALTERADA', bg: '#7C3AED', warning: true },
    { topLabel: 'CRIANÇAS AVALIADAS', value: loading ? '...' : fmtPct(d?.pctImc ?? 0), sub: 'IMC ALTERADO', bg: '#EA580C', warning: true },
    { topLabel: 'CRIANÇAS AVALIADAS', value: loading ? '...' : fmtPct(d?.pctCefalico ?? 0), sub: 'P. CEFÁLICO ALTERADO', bg: '#DB2777', warning: true },
    { topLabel: 'CRIANÇAS AVALIADAS', value: loading ? '...' : fmtPct(d?.pctBraquial ?? 0), sub: 'P. BRAQUIAL ALTERADO', bg: '#0F766E', warning: true },
  ]

  const meta  = METRICS.find(m => m.key === tab)!
  const block = d?.metrics?.[tab]

  const sexoRows: SplitChartRow[] = (block?.sexo ?? []).map(s => ({
    nome:          s.sexo === 'masculino' ? 'Masculino' : 'Feminino',
    pctLow:        s.pctLow, low: s.low, pctHigh: s.pctHigh, high: s.high,
    totalPct:      Math.round((s.pctLow + s.pctHigh) * 10) / 10,
    pctLowDisplay: s.pctLow,
  }))

  const idadeRows: SplitChartRow[] = (block?.idade ?? []).map(s => ({
    nome:          `${s.idade} ${s.idade === 1 ? 'ano' : 'anos'}`,
    pctLow:        s.pctLow, low: s.low, pctHigh: s.pctHigh, high: s.high,
    totalPct:      Math.round((s.pctLow + s.pctHigh) * 10) / 10,
    pctLowDisplay: s.pctLow,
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

      {/* Sub-abas por métrica */}
      <div className="flex gap-2 shrink-0">
        {METRICS.map(m => {
          const active = m.key === tab
          return (
            <button
              key={m.key}
              onClick={() => setTab(m.key)}
              className="flex-1 rounded-full py-2 transition-all"
              style={{
                fontSize: 15, fontWeight: 700, letterSpacing: '0.06em',
                background: active ? NAVY2 : '#EEF2F6',
                color: active ? '#fff' : '#64748B',
              }}
            >
              {m.tab}
            </button>
          )
        })}
      </div>

      {/* Conteúdo da métrica selecionada */}
      <div className="flex-1 flex flex-col gap-3 min-h-0 overflow-hidden">

        {/* Linha 1: distribuição + por sexo */}
        <div className="grid gap-3 min-h-0" style={{ gridTemplateColumns: '1.5fr 1fr', flex: '1 1 0', minHeight: 0 }}>

          <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2 min-h-0">
            <PanelTitle>Distribuição de Crianças por Classificação de {meta.noun}</PanelTitle>
            {loading || !block ? (
              <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">Carregando...</div>
            ) : (
              <div className="flex-1 min-h-0"><DistChart rows={block.dist} colors={meta.bucketColors} /></div>
            )}
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2 min-h-0">
            <PanelTitle>Taxa Crianças com {meta.noun} Fora do Normal por Sexo</PanelTitle>
            <Legend meta={meta} />
            {loading || !block ? (
              <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">Carregando...</div>
            ) : (
              <div className="flex-1 min-h-0"><SplitChart rows={sexoRows} hasHigh={!!meta.highLabel} /></div>
            )}
          </div>
        </div>

        {/* Linha 2: por idade */}
        <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2 min-h-0" style={{ flex: '1 1 0' }}>
          <div className="flex items-center justify-between">
            <PanelTitle>Taxa Crianças com {meta.noun} Fora do Normal por Idade</PanelTitle>
            <Legend meta={meta} />
          </div>
          {loading || !block ? (
            <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">Carregando...</div>
          ) : (
            <div className="flex-1 min-h-0"><SplitChart rows={idadeRows} hasHigh={!!meta.highLabel} /></div>
          )}
        </div>

      </div>
    </div>
  )
}
