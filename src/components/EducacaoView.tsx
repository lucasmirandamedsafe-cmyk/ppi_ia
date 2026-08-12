'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCw, FileText, X, Printer, Pencil, Check, Download } from 'lucide-react'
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

interface BnccIdadeRow {
  idade: number
  social: number; pctSocial: number
  saude: number;  pctSaude: number
  total: number
}
interface BnccEspRow {
  especialidade: string; total: number; pct: number; tipo: 'social' | 'saude'
}
interface AvaliacoesMetrics {
  porIdade: BnccIdadeRow[]
  porEspecialidade: BnccEspRow[]
  totalBncc: number
}

interface PpaicRespostaRow {
  questao_id: number; sigla: string; questao: string
  sim: number; nao: number; total: number
  pctSim: number; pctNao: number
}
interface PpaicMetrics {
  elegiveis: number; avaliados: number; pctAvaliados: number
  respostas: PpaicRespostaRow[]
}

/* ── FREQUÊNCIA ────────────────────────────────────────────────────────────
 *   Consome /api/educacao-frequencia-metrics (Query-Arch)
 *   { geralPct, porSerie:[{unidade,serie,matriculadas,alunosComFreq,registros,freqPct}],
 *     porTrimestre:[{trimestre,ano,freqPct,registros}] } */
interface FreqSerieRow {
  unidade: string; serie: string
  matriculadas: number; alunosComFreq: number; registros: number
  freqPct: number
}
interface FreqTrimestreRow {
  trimestre: string; ano: number; freqPct: number; registros: number
}
interface FrequenciaMetrics {
  geralPct: number
  porSerie: FreqSerieRow[]
  porTrimestre: FreqTrimestreRow[]
}

/* Normalizadores tolerantes a pequenas variações de nome de campo */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normSerieRow(r: any): FreqSerieRow {
  return {
    unidade: String(r.unidade ?? r.escola ?? r.nome ?? ''),
    serie: String(r.serie ?? r.turma ?? r.etapa ?? ''),
    matriculadas: Number(r.matriculadas ?? r.matriculados ?? r.total ?? 0),
    alunosComFreq: Number(r.alunosComFreq ?? r.alunos_com_freq ?? r.presentes ?? 0),
    registros: Number(r.registros ?? r.totalAulas ?? 0),
    freqPct: Number(r.freqPct ?? r.pct ?? r.frequencia ?? 0),
  }
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normTrimestreRow(r: any): FreqTrimestreRow {
  return {
    trimestre: String(r.trimestre ?? r.key ?? r.label ?? ''),
    ano: Number(r.ano ?? 0),
    freqPct: Number(r.freqPct ?? r.pct ?? r.frequencia ?? 0),
    registros: Number(r.registros ?? 0),
  }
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
      <span style={{ fontSize: 14, letterSpacing: '0.1em', color: 'rgba(255,255,255,.7)', lineHeight: 1.4 }}
        className="font-bold uppercase">{topLabel}</span>
      <div className="flex items-end gap-1 mt-1">
        <span style={{ fontSize: '1.95rem', fontWeight: 900, lineHeight: 1, color: '#fff' }}>{value}</span>
        {info && <span style={{ fontSize: 14, fontWeight: 900, color: 'rgba(255,255,255,.6)', lineHeight: 1, marginBottom: 3 }}>ⓘ</span>}
      </div>
      <span style={{ fontSize: 14, letterSpacing: '0.12em', color: 'rgba(255,255,255,.85)', marginTop: 4 }}
        className="font-bold uppercase">{sub}</span>
      {subExtra && <span style={{ fontSize: 15, color: 'rgba(255,255,255,.6)', marginTop: 1 }} className="font-semibold">{subExtra}</span>}
    </div>
  )
}

const PanelTitle = ({ children }: { children: React.ReactNode }) => (
  <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: '0.1em', color: NAVY }} className="uppercase text-center">
    {children}
  </div>
)

function MatLegend() {
  return (
    <div className="flex items-center justify-center gap-4 shrink-0">
      <span style={{ fontSize: 16, fontWeight: 700, letterSpacing: '0.06em', color: '#475569' }} className="uppercase">Tem matrícula?</span>
      <span className="flex items-center gap-1.5">
        <span className="rounded-full" style={{ width: 9, height: 9, background: C_NAO }} />
        <span style={{ fontSize: 14, color: '#475569', fontWeight: 500 }}>Não</span>
      </span>
      <span className="flex items-center gap-1.5">
        <span className="rounded-full" style={{ width: 9, height: 9, background: C_SIM }} />
        <span style={{ fontSize: 14, color: '#475569', fontWeight: 500 }}>Sim</span>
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
const MIN_SIM_H = 10  // % mínimo de largura para o segmento Sim (horizontal)

function HStackedBar({ rows, decimals }: { rows: ChartRow[]; decimals: boolean }) {
  const displayRows = rows.map(r => {
    const simD = r.sim > 0 ? Math.max(r.pctSim, MIN_SIM_H) : 0
    return { ...r, pctSimDisplay: simD, pctNaoDisplay: 100 - simD }
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const label = (field: 'Nao' | 'Sim') => (props: any) => {
    const { x, y, width, height, index } = props
    if (!displayRows[index]) return null
    const realPct = field === 'Nao' ? rows[index].pctNao : rows[index].pctSim
    const realVal = field === 'Nao' ? rows[index].nao    : rows[index].sim
    const w  = Number(width)
    const cy = Number(y) + Number(height) / 2
    if (w < 20) return null
    const t = segText(realVal, realPct, decimals)

    if (field === 'Nao') {
      // Não: alinhado à direita, próximo ao divisor — sempre visível independente da largura
      const xRight = Number(x) + w - 10
      if (w < 100) {
        return (
          <text x={xRight} y={cy} textAnchor="end" dominantBaseline="central"
            fontFamily="'Barlow', sans-serif" fontSize={12} fontWeight={700} fill="#fff">
            {t.pct}
          </text>
        )
      }
      return (
        <text x={xRight} y={cy} textAnchor="end" dominantBaseline="central"
          fontFamily="'Barlow', sans-serif" fill="#fff">
          <tspan fontSize={15} fontWeight={800}>{t.count}</tspan>
          <tspan fontSize={14} fontWeight={500} dx={4} fillOpacity={0.85}>{t.pct}</tspan>
        </text>
      )
    }

    // Sim: centralizado no segmento
    const cx = Number(x) + w / 2
    if (w < 80) {
      return (
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
          fontFamily="'Barlow', sans-serif" fontSize={12} fontWeight={700} fill="#fff">
          {t.pct}
        </text>
      )
    }
    return (
      <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
        fontFamily="'Barlow', sans-serif" fill="#fff">
        <tspan fontSize={15} fontWeight={800}>{t.count}</tspan>
        <tspan fontSize={14} fontWeight={500} dx={4} fillOpacity={0.85}>{t.pct}</tspan>
      </text>
    )
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={displayRows} layout="vertical" margin={{ top: 4, right: 8, left: 4, bottom: 4 }} barCategoryGap="22%">
        <XAxis type="number" domain={[0, 100]} hide />
        <YAxis type="category" dataKey="label" width={104} interval={0}
          tick={{ fontSize: 15, fontFamily: "'Barlow', sans-serif", fill: '#334155', fontWeight: 600 }}
          axisLine={false} tickLine={false} />
        <Bar dataKey="pctNaoDisplay" stackId="a" fill={C_NAO} isAnimationActive={false}>
          <LabelList content={label('Nao')} />
        </Bar>
        <Bar dataKey="pctSimDisplay" stackId="a" fill={C_SIM} isAnimationActive={false} radius={[0, 4, 4, 0]}>
          <LabelList content={label('Sim')} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

/* ─────────────── Barras verticais empilhadas (idade escolar) ────────────── */
const MIN_SIM_V = 18  // % mínimo de altura para o segmento Sim (vertical, domínio 0-100)

function VStackedBar({ rows }: { rows: ChartRow[] }) {
  const displayRows = rows.map(r => {
    const simD = r.sim > 0 ? Math.max(r.pctSim, MIN_SIM_V) : 0
    return { ...r, pctSimDisplay: simD, pctNaoDisplay: 100 - simD }
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const label = (field: 'Nao' | 'Sim') => (props: any) => {
    const { x, y, width, height, index } = props
    const it = displayRows[index]
    if (!it) return null
    const realPct = field === 'Nao' ? rows[index].pctNao : rows[index].pctSim
    const realVal = field === 'Nao' ? rows[index].nao    : rows[index].sim
    const h = Number(height)
    if (h < 18) return null
    const t = segText(realVal, realPct, false)
    const cx = Number(x) + Number(width) / 2
    const cy = Number(y) + h / 2
    if (h < 36) {
      return (
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
          fontFamily="'Barlow', sans-serif" fontSize={13} fontWeight={700} fill="#fff">
          {t.pct}
        </text>
      )
    }
    return (
      <text x={cx} textAnchor="middle" fontFamily="'Barlow', sans-serif" fill="#fff">
        <tspan x={cx} y={cy - 7} fontSize={16} fontWeight={800}>{t.count}</tspan>
        <tspan x={cx} y={cy + 11} fontSize={15} fontWeight={500} fillOpacity={0.9}>{t.pct}</tspan>
      </text>
    )
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={displayRows} margin={{ top: 4, right: 8, left: 4, bottom: 4 }} barCategoryGap="28%">
        <XAxis dataKey="label" interval={0}
          tick={{ fontSize: 15, fontFamily: "'Barlow', sans-serif", fill: '#334155', fontWeight: 600 }}
          axisLine={false} tickLine={false} />
        <YAxis type="number" domain={[0, 100]} hide />
        <Bar dataKey="pctNaoDisplay" stackId="a" fill={C_NAO} isAnimationActive={false}>
          <LabelList content={label('Nao')} />
        </Bar>
        <Bar dataKey="pctSimDisplay" stackId="a" fill={C_SIM} isAnimationActive={false} radius={[4, 4, 0, 0]}>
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
  const [data, setData]             = useState<EducacaoMetrics | null>(null)
  const [avalData, setAvalData]     = useState<AvaliacoesMetrics | null>(null)
  const [ppaicData, setPpaicData]   = useState<PpaicMetrics | null>(null)
  const [freqData, setFreqData]     = useState<FrequenciaMetrics | null>(null)
  const [loading, setLoading]       = useState(true)
  const [avalLoading, setAvalLoading] = useState(false)
  const [ppaicLoading, setPpaicLoading] = useState(false)
  const [freqLoading, setFreqLoading] = useState(false)
  const [tab, setTab]               = useState<SubTab>('matriculas')
  const lastKey = useRef<string | null>(null)

  /* Guarda contra respostas obsoletas: a consulta estadual é muito mais lenta que a
     municipal; sem isso a resposta do estado chega depois e sobrescreve a da cidade. */
  const dataSeq  = useRef(0)
  const avalSeq  = useRef(0)
  const ppaicSeq = useRef(0)
  const freqSeq  = useRef(0)

  /* ── Relatório de Educação (apontamentos editáveis + PDF/PPTX) ─────────── */
  const [relOpen, setRelOpen]       = useState(false)
  const [relLoading, setRelLoading] = useState(false)
  const [relHtml, setRelHtml]       = useState<string | null>(null)
  const [relError, setRelError]     = useState<string | null>(null)

  async function gerarRelatorio() {
    setRelOpen(true); setRelLoading(true); setRelHtml(null); setRelError(null)
    try {
      const res = await fetch(`/api/gerar-relatorio-educacao${locQuery(territorio, cidade)}`)
      const d = await res.json()
      if (res.ok && d.html) setRelHtml(d.html)
      else setRelError(d.error ?? 'Erro ao gerar relatório')
    } catch (e) {
      setRelError(e instanceof Error ? e.message : 'Erro de rede')
    } finally {
      setRelLoading(false)
    }
  }

  async function fetchData() {
    const seq = ++dataSeq.current
    setLoading(true)
    try {
      const res = await fetch(`/api/educacao-metrics${locQuery(territorio, cidade)}`)
      const json = res.ok ? await res.json() : null
      if (seq !== dataSeq.current) return          // resposta obsoleta: descarta
      if (json) setData(json)
    } finally {
      if (seq === dataSeq.current) setLoading(false)
    }
  }

  async function fetchAvaliacoes() {
    const seq = ++avalSeq.current
    setAvalLoading(true)
    try {
      const res = await fetch(`/api/avaliacoes-bncc-metrics${locQuery(territorio, cidade)}`)
      const json = res.ok ? await res.json() : null
      if (seq !== avalSeq.current) return          // resposta obsoleta: descarta
      if (json) setAvalData(json)
    } finally {
      if (seq === avalSeq.current) setAvalLoading(false)
    }
  }

  async function fetchPpaic() {
    const seq = ++ppaicSeq.current
    setPpaicLoading(true)
    try {
      const res = await fetch(`/api/ppaic-leitura-metrics${locQuery(territorio, cidade)}`)
      const json = res.ok ? await res.json() : null
      if (seq !== ppaicSeq.current) return         // resposta obsoleta: descarta
      if (json) setPpaicData(json)
    } finally {
      if (seq === ppaicSeq.current) setPpaicLoading(false)
    }
  }

  async function fetchFrequencia() {
    const seq = ++freqSeq.current
    setFreqLoading(true)
    try {
      const res = await fetch(`/api/educacao-frequencia-metrics${locQuery(territorio, cidade)}`)
      const j = res.ok ? await res.json() : null
      if (seq !== freqSeq.current) return          // resposta obsoleta: descarta
      if (j) {
        setFreqData({
          geralPct: Number(j.geralPct ?? 0),
          porSerie: (j.porSerie ?? []).map(normSerieRow),
          porTrimestre: (j.porTrimestre ?? []).map(normTrimestreRow),
        })
      }
    } finally {
      if (seq === freqSeq.current) setFreqLoading(false)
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

  useEffect(() => {
    if (tab === 'avaliacoes' && !avalData && !avalLoading) fetchAvaliacoes()
    if (tab === 'leitura'    && !ppaicData && !ppaicLoading) fetchPpaic()
    if (tab === 'frequencia' && !freqData && !freqLoading) fetchFrequencia()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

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
                fontSize: 15, fontWeight: 700, letterSpacing: '0.04em',
                background: active ? NAVY : '#EEF2F6',
                color: active ? '#fff' : '#64748B',
              }}>
              {s.label}
            </button>
          )
        })}
        <button
          onClick={gerarRelatorio}
          className="shrink-0 rounded-full px-5 flex items-center gap-2 transition-all hover:brightness-95"
          style={{ fontSize: 14, fontWeight: 800, letterSpacing: '0.04em', background: '#2DBE7A', color: '#fff' }}
        >
          <FileText className="w-4 h-4" /> GERAR RELATÓRIO
        </button>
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
      ) : tab === 'avaliacoes' ? (
        avalLoading
          ? <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">Carregando avaliações BNCC...</div>
          : <AvaliacoesTab data={avalData} onRefresh={fetchAvaliacoes} />
      ) : tab === 'leitura' ? (
        ppaicLoading
          ? <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">Carregando PPAIC...</div>
          : <PpaicTab data={ppaicData} onRefresh={fetchPpaic} />
      ) : tab === 'frequencia' ? (
        freqLoading
          ? <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">Carregando frequência...</div>
          : <FrequenciaTab data={freqData} onRefresh={fetchFrequencia} />
      ) : (
        <Placeholder>Em breve</Placeholder>
      )}

      <RelatorioEducacaoModal
        open={relOpen}
        loading={relLoading}
        html={relHtml}
        error={relError}
        loc={locQuery(territorio, cidade)}
        onClose={() => setRelOpen(false)}
      />
    </div>
  )
}

/* ─────────────────────── AVALIAÇÕES BNCC ────────────────────────────────── */

const C_SOCIAL = '#D97706'  // yellow — assistência social / educação
const C_SAUDE  = '#1B3A6B'  // navy — saúde

function AvaliacoesTab({ data, onRefresh }: { data: AvaliacoesMetrics | null; onRefresh: () => void }) {
  if (!data) return (
    <div className="flex-1 flex items-center justify-center">
      <button onClick={onRefresh} className="text-sm text-blue-600 underline">Carregar dados</button>
    </div>
  )

  /* Barras verticais empilhadas (por idade 1-6) */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bnccLabel = (field: 'social' | 'saude') => (props: any) => {
    const { x, y, width, height, index } = props
    const it = data.porIdade[index]
    if (!it) return null
    const val = field === 'social' ? it.social : it.saude
    const pv  = field === 'social' ? it.pctSocial : it.pctSaude
    if (val === 0) return null
    const cx = Number(x) + Number(width) / 2
    const h  = Number(height)
    const insideOk = h >= 32

    if (insideOk) {
      const cy = Number(y) + h / 2
      return (
        <text x={cx} textAnchor="middle" fontFamily="'Barlow', sans-serif" fill="#fff">
          <tspan x={cx} y={cy - 7} fontSize={14} fontWeight={800}>{pv.toFixed(2).replace('.', ',')}%</tspan>
          <tspan x={cx} y={cy + 9} fontSize={13} fontWeight={500} fillOpacity={0.9}>{val}</tspan>
        </text>
      )
    }
    /* segmento pequeno — rótulo acima, fora da barra */
    const ty = Number(y) - 4
    const color = field === 'social' ? C_SOCIAL : C_SAUDE
    return (
      <text x={cx} textAnchor="middle" fontFamily="'Barlow', sans-serif" fill={color}>
        <tspan x={cx} y={ty - 11} fontSize={12} fontWeight={800}>{pv.toFixed(2).replace('.', ',')}%</tspan>
        <tspan x={cx} y={ty + 2}  fontSize={11} fontWeight={500}>{val}</tspan>
      </text>
    )
  }

  const rawMax = Math.max(...data.porIdade.map(r => r.pctSocial + r.pctSaude), 1)
  const MIN_SOC = rawMax * 0.18  // mínimo proporcional para o segmento Social
  const idadeRows = data.porIdade.map(r => {
    const socD = r.social > 0 ? Math.max(r.pctSocial, MIN_SOC) : 0
    return { ...r, label: String(r.idade), pctSocialDisplay: socD }
  })

  /* Barras horizontais (por especialidade) */
  const maxPct = Math.max(...data.porEspecialidade.map(r => r.pct), 1)
  // short label map
  const shortLabel: Record<string, string> = {
    'Acompanhamento com psicopedagogo(a)': 'Avaliação com psicopedagogo(a)',
    'Acompanhamento com psicólogo(a)':     'Avaliação com psicólogo(a)',
    'Avaliação com Neuropediatra':          'Avaliação com Neuropediatra',
    'Avaliação com Fonoaudiólogo(a)':       'Avaliação com Fonoaudiólogo(a)',
  }

  /* eixo Y: calcular max do stacked para não cortar barras */
  const yMax = Math.max(...idadeRows.map(r => r.pctSocialDisplay + r.pctSaude), 10)
  const yDomain: [number, number] = [0, Math.ceil(yMax * 1.12)]

  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0">
      <div className="flex gap-2 shrink-0 justify-end">
        <button onClick={onRefresh} className="shrink-0 rounded-full border border-gray-300 flex items-center justify-center hover:border-gray-500 transition-all" style={{ width: 32, height: 32 }}>
          <RefreshCw className="w-3.5 h-3.5 text-gray-500" />
        </button>
      </div>
      <div className="flex-1 min-h-0" style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 12, minWidth: 0 }}>
        {/* Esquerda: barras por idade */}
        <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-3 min-h-0" style={{ minWidth: 0 }}>
          <PanelTitle>Taxa de Recomendação de Encaminhamento por Idade</PanelTitle>
          <div className="flex items-center justify-center gap-4 shrink-0">
            <LegendDot color={C_SOCIAL} label="ASSISTÊNCIA SOCIAL/EDUCAÇÃO" />
            <LegendDot color={C_SAUDE}  label="SAÚDE" />
          </div>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={idadeRows} margin={{ top: 36, right: 8, left: 4, bottom: 4 }} barCategoryGap="28%">
                <XAxis dataKey="label" interval={0}
                  tick={{ fontSize: 15, fontFamily: "'Barlow', sans-serif", fill: '#334155', fontWeight: 600 }}
                  axisLine={false} tickLine={false} />
                <YAxis type="number" domain={yDomain} hide />
                {/* social (laranja) na base, saúde (navy) no topo — igual ao BI */}
                <Bar dataKey="pctSocialDisplay" stackId="a" fill={C_SOCIAL} isAnimationActive={false}>
                  <LabelList content={bnccLabel('social')} />
                </Bar>
                <Bar dataKey="pctSaude" stackId="a" fill={C_SAUDE} isAnimationActive={false} radius={[4, 4, 0, 0]}>
                  <LabelList content={bnccLabel('saude')} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        {/* Direita: por especialidade */}
        <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-3" style={{ minWidth: 0 }}>
          <PanelTitle>Taxa de Recomendação por Especialidade</PanelTitle>
          <div className="flex flex-col gap-4 mt-2 flex-1 justify-center">
            {data.porEspecialidade.map(r => (
              <EspBar
                key={r.especialidade}
                label={shortLabel[r.especialidade] ?? r.especialidade}
                total={r.total}
                pct={r.pct}
                maxPct={maxPct}
                color={r.tipo === 'social' ? C_SOCIAL : C_SAUDE}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="rounded-full" style={{ width: 9, height: 9, background: color }} />
      <span style={{ fontSize: 13, color: '#475569', fontWeight: 600 }}>{label}</span>
    </span>
  )
}

function EspBar({ label, total, pct, maxPct, color }: { label: string; total: number; pct: number; maxPct: number; color: string }) {
  const widthPct = maxPct > 0 ? Math.max((pct / maxPct) * 100, 15) : 15
  return (
    <div className="flex flex-col gap-1">
      <span style={{ fontSize: 12, color: '#334155', fontWeight: 600, lineHeight: 1.3 }}>{label}</span>
      <div className="flex items-center gap-2">
        <div className="flex-1 rounded" style={{ height: 30, background: '#EEF2F6', position: 'relative' }}>
          <div style={{ width: `${widthPct}%`, height: '100%', background: color, borderRadius: 4,
            display: 'flex', alignItems: 'center', paddingLeft: 8, gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 800, color: '#fff', whiteSpace: 'nowrap' }}>
              {pct.toFixed(2).replace('.', ',')}%
            </span>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.85)', whiteSpace: 'nowrap' }}>
              {total}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ─────────────────────── AVALIAÇÃO DE LEITURA — PPAIC ─────────────────── */

const C_SIM_PPAIC = '#1B3A6B'   // navy
const C_NAO_PPAIC = '#D97706'   // gold

const SIGLA_LABEL: Record<string, string> = {
  RS:   'RS: RECONHECE\nSÍLABAS',
  RAL:  'RAL: RECONHECE\nALGUMAS LETRAS\nDO ALFABETO',
  RA:   'RA: RECONHECE O\nALFABETO',
  PCD:  'PCD: PESSOA COM\nDEFICIÊNCIA\nAVALIADA',
  NRL:  'NRL: NÃO\nRECONHECE LETRA\nDO ALFABETO',
  LTSF: 'LTSF: LEITOR DE\nTEXTO SEM\nFLUÊNCIA',
  LTCF: 'LTCF: LEITOR DE\nTEXTO COM\nFLUÊNCIA',
  LP:   'LP: LÊ\nPALAVRAS',
}

function PpaicTab({ data, onRefresh }: { data: PpaicMetrics | null; onRefresh: () => void }) {
  if (!data) return (
    <div className="flex-1 flex items-center justify-center">
      <button onClick={onRefresh} className="text-sm text-blue-600 underline">Carregar dados</button>
    </div>
  )

  const MIN_SIM_PPAIC = 18  // % mínimo de altura para segmento Sim no PPAIC
  const rawRows = data.respostas.map(r => ({
    sigla: r.sigla, pctSim: r.pctSim, pctNao: r.pctNao, sim: r.sim, nao: r.nao,
  }))
  const chartRows = rawRows.map(r => {
    const simD = r.sim > 0 ? Math.max(r.pctSim, MIN_SIM_PPAIC) : 0
    return { ...r, pctSimDisplay: simD, pctNaoDisplay: 100 - simD }
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ppaicLabel = (field: 'sim' | 'nao') => (props: any) => {
    const { x, y, width, height, index } = props
    const raw = rawRows[index]
    if (!raw) return null
    const val = field === 'sim' ? raw.sim : raw.nao
    const pv  = field === 'sim' ? raw.pctSim : raw.pctNao
    const h = Number(height)
    if (h < 18) return null
    const cx = Number(x) + Number(width) / 2
    const cy = Number(y) + h / 2
    if (h < 36) {
      return (
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
          fontFamily="'Barlow', sans-serif" fontSize={13} fontWeight={700} fill="#fff">
          {pv.toFixed(2).replace('.', ',')}%
        </text>
      )
    }
    return (
      <text x={cx} textAnchor="middle" fontFamily="'Barlow', sans-serif" fill="#fff">
        <tspan x={cx} y={cy - 7} fontSize={15} fontWeight={800}>{val}</tspan>
        <tspan x={cx} y={cy + 10} fontSize={14} fontWeight={500} fillOpacity={0.9}>{pv.toFixed(2).replace('.', ',')}%</tspan>
      </text>
    )
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const xTick = (props: any) => {
    const { x, y, payload } = props
    const lines = (SIGLA_LABEL[payload.value] ?? payload.value).split('\n')
    return (
      <text x={x} y={y + 8} textAnchor="middle" fontFamily="'Barlow', sans-serif" fill="#334155" fontSize={11} fontWeight={600}>
        {lines.map((l: string, i: number) => (
          <tspan key={i} x={x} dy={i === 0 ? 0 : 13}>{l}</tspan>
        ))}
      </text>
    )
  }

  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0">
      {/* KPI cards */}
      <div className="flex gap-2 shrink-0">
        <KpiCard topLabel="ALUNOS" value={data.elegiveis.toLocaleString('pt-BR')} sub="ELEGÍVEIS" bg={C_SAUDE} />
        <KpiCard topLabel="ALUNOS" value={data.avaliados.toLocaleString('pt-BR')} sub="AVALIADOS" bg={C_SOCIAL} />
        <KpiCard topLabel="ALUNOS" value={data.pctAvaliados.toFixed(2).replace('.', ',') + '%'} sub="AVALIADOS%" bg="#DC2626" />
        <button onClick={onRefresh} className="shrink-0 rounded-full border border-gray-300 flex items-center justify-center hover:border-gray-500 transition-all self-center" style={{ width: 32, height: 32 }}>
          <RefreshCw className="w-3.5 h-3.5 text-gray-500" />
        </button>
      </div>
      {/* Gráfico */}
      <div className="flex-1 bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2 min-h-0">
        <PanelTitle>Avaliação de Leitura | Por Análise e Resposta</PanelTitle>
        <div className="flex items-center justify-center gap-4">
          <LegendDot color={C_SIM_PPAIC} label="Sim" />
          <LegendDot color={C_NAO_PPAIC} label="Não" />
        </div>
        <div className="flex-1 min-h-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartRows} margin={{ top: 4, right: 8, left: 4, bottom: 60 }} barCategoryGap="18%">
              <XAxis dataKey="sigla" interval={0} tick={xTick} axisLine={false} tickLine={false} height={70} />
              <YAxis type="number" domain={[0, 100]} hide />
              <Bar dataKey="pctNaoDisplay" stackId="a" fill={C_NAO_PPAIC} isAnimationActive={false}>
                <LabelList content={ppaicLabel('nao')} />
              </Bar>
              <Bar dataKey="pctSimDisplay" stackId="a" fill={C_SIM_PPAIC} isAnimationActive={false} radius={[4, 4, 0, 0]}>
                <LabelList content={ppaicLabel('sim')} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}

/* ─────────────────────────── FREQUÊNCIA ─────────────────────────────────── */

const C_FREQ = '#7C3AED'  // roxo — cor da frequência no strip de KPIs

function FrequenciaTab({ data, onRefresh }: { data: FrequenciaMetrics | null; onRefresh: () => void }) {
  if (!data) return (
    <div className="flex-1 flex items-center justify-center">
      <button onClick={onRefresh} className="text-sm text-blue-600 underline">Carregar dados</button>
    </div>
  )

  /* Barras verticais por trimestre (freqPct 0-100) */
  const MIN_H = 16
  const triRows = data.porTrimestre.map(r => {
    const p = Math.max(0, Math.min(100, r.freqPct))
    const label = r.ano ? `${r.trimestre} ${r.ano}` : r.trimestre
    return { ...r, label, pctDisplay: p > 0 ? Math.max(p, MIN_H) : 0, restDisplay: 100 - (p > 0 ? Math.max(p, MIN_H) : 0), realPct: p }
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const triLabel = (props: any) => {
    const { x, y, width, height, index } = props
    const it = triRows[index]
    if (!it) return null
    const h = Number(height)
    const cx = Number(x) + Number(width) / 2
    if (h < 22) {
      return (
        <text x={cx} y={Number(y) - 6} textAnchor="middle" fontFamily="'Barlow', sans-serif" fontSize={14} fontWeight={800} fill={C_SIM}>
          {fmtPct(it.realPct)}
        </text>
      )
    }
    const cy = Number(y) + h / 2
    if (h < 40) {
      return (
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontFamily="'Barlow', sans-serif" fontSize={14} fontWeight={800} fill="#fff">
          {fmtPct(it.realPct)}
        </text>
      )
    }
    return (
      <text x={cx} textAnchor="middle" fontFamily="'Barlow', sans-serif" fill="#fff">
        <tspan x={cx} y={cy - 6} fontSize={15} fontWeight={800}>{fmtPct(it.realPct)}</tspan>
        <tspan x={cx} y={cy + 12} fontSize={13} fontWeight={500} fillOpacity={0.9}>{fmtMil(it.registros)} reg.</tspan>
      </text>
    )
  }

  const totalMatriculadas = data.porSerie.reduce((s, r) => s + r.matriculadas, 0)
  const totalComFreq      = data.porSerie.reduce((s, r) => s + r.alunosComFreq, 0)

  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0">
      {/* KPI + refresh */}
      <div className="flex gap-2 shrink-0 items-stretch">
        <div style={{ width: 300 }} className="flex">
          <KpiCard topLabel="CRIANÇAS MATRICULADAS" value={fmtPct(data.geralPct)} sub="FREQUÊNCIA% GERAL" bg={C_FREQ} info />
        </div>
        <div className="flex-1" />
        <button onClick={onRefresh} className="shrink-0 rounded-full border border-gray-300 flex items-center justify-center hover:border-gray-500 transition-all self-center" style={{ width: 32, height: 32 }}>
          <RefreshCw className="w-3.5 h-3.5 text-gray-500" />
        </button>
      </div>

      <div className="grid gap-3 min-h-0" style={{ gridTemplateColumns: '1.35fr 1fr', flex: '1 1 0' }}>
        {/* Frequência % por série / unidade — TABELA */}
        <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2 min-h-0">
          <PanelTitle>Frequência % por Série / Unidade</PanelTitle>
          {data.porSerie.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">Sem registros de frequência</div>
          ) : (
            <div className="flex-1 min-h-0 overflow-auto">
              <table className="w-full border-collapse" style={{ fontFamily: "'Barlow', sans-serif" }}>
                <thead>
                  <tr style={{ position: 'sticky', top: 0, background: '#fff', zIndex: 1 }}>
                    <FreqTh align="left">UNIDADE</FreqTh>
                    <FreqTh align="left">SÉRIE</FreqTh>
                    <FreqTh align="right">MATRÍC.</FreqTh>
                    <FreqTh align="right">C/ FREQ.</FreqTh>
                    <FreqTh align="right">FREQ.%</FreqTh>
                  </tr>
                </thead>
                <tbody>
                  {data.porSerie.map((r, i) => (
                    <tr key={`${r.unidade}-${r.serie}-${i}`} style={{ borderTop: '1px solid #EEF2F6' }}>
                      <FreqTd align="left" title={r.unidade}>{r.unidade || '—'}</FreqTd>
                      <FreqTd align="left">{r.serie || '—'}</FreqTd>
                      <FreqTd align="right">{fmtMil(r.matriculadas)}</FreqTd>
                      <FreqTd align="right">{fmtMil(r.alunosComFreq)}</FreqTd>
                      <FreqTd align="right"><FreqPctCell pct={r.freqPct} /></FreqTd>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ borderTop: '2px solid #E2E8F0' }}>
                    <FreqTd align="left" bold>TOTAL</FreqTd>
                    <FreqTd align="left"> </FreqTd>
                    <FreqTd align="right" bold>{fmtMil(totalMatriculadas)}</FreqTd>
                    <FreqTd align="right" bold>{fmtMil(totalComFreq)}</FreqTd>
                    <FreqTd align="right" bold>{fmtPct(data.geralPct)}</FreqTd>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        {/* Frequência % por trimestre — GRÁFICO */}
        <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2 min-h-0">
          <PanelTitle>Frequência % por Trimestre</PanelTitle>
          {triRows.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">Sem registros por trimestre</div>
          ) : (
            <div className="flex-1 min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={triRows} margin={{ top: 24, right: 8, left: 4, bottom: 4 }} barCategoryGap="28%">
                  <XAxis dataKey="label" interval={0}
                    tick={{ fontSize: 14, fontFamily: "'Barlow', sans-serif", fill: '#334155', fontWeight: 600 }}
                    axisLine={false} tickLine={false} />
                  <YAxis type="number" domain={[0, 100]} hide />
                  <Bar dataKey="pctDisplay" stackId="a" fill={C_SIM} isAnimationActive={false} radius={[4, 4, 0, 0]}>
                    <LabelList content={triLabel} />
                  </Bar>
                  <Bar dataKey="restDisplay" stackId="a" fill="#EEF2F6" isAnimationActive={false} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function FreqTh({ children, align }: { children: React.ReactNode; align: 'left' | 'right' }) {
  return (
    <th style={{ textAlign: align, padding: '6px 8px', fontSize: 12, fontWeight: 800, letterSpacing: '0.04em', color: '#64748B', whiteSpace: 'nowrap' }}>
      {children}
    </th>
  )
}
function FreqTd({ children, align, bold, title }: { children: React.ReactNode; align: 'left' | 'right'; bold?: boolean; title?: string }) {
  return (
    <td title={title} style={{
      textAlign: align, padding: '6px 8px', fontSize: 13, fontWeight: bold ? 800 : 500,
      color: bold ? NAVY : '#334155',
      maxWidth: align === 'left' ? 180 : undefined, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
    }}>
      {children}
    </td>
  )
}
function FreqPctCell({ pct }: { pct: number }) {
  const p = Math.max(0, Math.min(100, pct))
  return (
    <span className="inline-flex items-center gap-2 justify-end" style={{ width: '100%' }}>
      <span className="rounded" style={{ width: 44, height: 6, background: '#EEF2F6', position: 'relative', flexShrink: 0 }}>
        <span style={{ position: 'absolute', left: 0, top: 0, height: '100%', width: `${p}%`, background: C_SIM, borderRadius: 4 }} />
      </span>
      <span style={{ fontWeight: 800, color: NAVY, minWidth: 54, textAlign: 'right' }}>{fmtPct(p)}</span>
    </span>
  )
}

/* ─────────────── RELATÓRIO DE EDUCAÇÃO — modal (apontamentos editáveis) ──── */

interface EduModalProps {
  open: boolean
  loading: boolean
  html: string | null
  error: string | null
  loc: string          // querystring de localização, p/ o export PPTX
  onClose: () => void
}

function RelatorioEducacaoModal({ open, loading, html, error, loc, onClose }: EduModalProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [editing, setEditing]     = useState(false)
  const [exporting, setExporting] = useState(false)
  const [pptLoading, setPptLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => { setEditing(false) }, [html, open])

  if (!open) return null

  const toggleEdit = () => {
    const next = !editing
    setEditing(next)
    iframeRef.current?.contentWindow?.postMessage({ type: 'ppi-edit', on: next }, '*')
  }

  const stopEditing = () => {
    if (editing) { setEditing(false); iframeRef.current?.contentWindow?.postMessage({ type: 'ppi-edit', on: false }, '*') }
  }

  /* HTML atual do iframe (inclui apontamentos editados inline); fallback p/ o original */
  const currentHtml = () => {
    const doc = iframeRef.current?.contentDocument
    const current = doc?.documentElement?.outerHTML
    return current ? `<!DOCTYPE html>${current}` : html
  }

  /* Coleta os apontamentos + carta editados via handler ppi-collect do template.
     Envia { type:'ppi-collect' } e aguarda { type:'ppi-apontamentos', apontamentos, carta } */
  const collectEdits = (): Promise<{ apontamentos: Record<string, string>; carta: unknown } | null> =>
    new Promise((resolve) => {
      const win = iframeRef.current?.contentWindow
      if (!win) { resolve(null); return }
      let done = false
      const onMsg = (ev: MessageEvent) => {
        if (ev.source !== win) return
        if (!ev.data || ev.data.type !== 'ppi-apontamentos') return
        done = true
        window.removeEventListener('message', onMsg)
        resolve({ apontamentos: ev.data.apontamentos ?? {}, carta: ev.data.carta ?? null })
      }
      window.addEventListener('message', onMsg)
      win.postMessage({ type: 'ppi-collect' }, '*')
      setTimeout(() => { if (!done) { window.removeEventListener('message', onMsg); resolve(null) } }, 1500)
    })

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow
    if (!win) return
    stopEditing()
    win.focus(); win.print()
  }

  const handleExportPdf = async () => {
    if (exporting) return
    stopEditing()
    setExporting(true)
    try {
      const res = await fetch('/api/export-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html: currentHtml(), filename: 'relatorio-educacao' }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        alert(d.error || 'Não foi possível gerar o PDF. Use "Imprimir / Salvar PDF".')
        return
      }
      const blob = await res.blob()
      downloadBlob(blob, 'relatorio-educacao.pdf')
    } catch {
      alert('Falha ao gerar o PDF. Use "Imprimir / Salvar PDF".')
    } finally {
      setExporting(false)
    }
  }

  const handleExportPptx = async () => {
    if (pptLoading) return
    stopEditing()
    setPptLoading(true)
    try {
      /* POST com apontamentos + carta ESTRUTURADOS coletados do iframe (ppi-collect) */
      const edits = await collectEdits()
      const res = await fetch(`/api/gerar-pptx-educacao${loc}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apontamentos: edits?.apontamentos ?? {}, carta: edits?.carta ?? undefined }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        alert(d.error || 'Não foi possível gerar o PPTX.')
        return
      }
      const blob = await res.blob()
      const disp = res.headers.get('Content-Disposition') ?? ''
      const fname = /filename="?([^"]+)"?/.exec(disp)?.[1] ?? 'relatorio-educacao.pptx'
      downloadBlob(blob, fname)
    } catch {
      alert('Falha ao gerar o PPTX.')
    } finally {
      setPptLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col" style={{ background: 'rgba(13,31,60,.55)', backdropFilter: 'blur(2px)' }}>
      {/* barra de ações */}
      <div className="shrink-0 flex items-center justify-between px-5 py-3 bg-white border-b border-gray-200">
        <div className="flex items-center gap-2">
          <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', color: NAVY }} className="uppercase">
            Relatório de Educação
          </span>
        </div>
        <div className="flex items-center gap-2">
          {editing && (
            <span className="text-slate-400 hidden sm:inline" style={{ fontSize: 11 }}>
              Clique nos apontamentos para editar
            </span>
          )}
          {html && !loading && (
            <button
              onClick={toggleEdit}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors border"
              style={editing
                ? { background: '#2DBE7A', borderColor: '#2DBE7A', color: '#fff', fontSize: 12, fontWeight: 700 }
                : { background: 'rgba(45,190,122,.10)', borderColor: 'rgba(45,190,122,.4)', color: '#10956d', fontSize: 12, fontWeight: 700 }}
            >
              {editing
                ? <><Check className="w-3.5 h-3.5" /> Concluir edição</>
                : <><Pencil className="w-3.5 h-3.5" /> Editar apontamentos</>}
            </button>
          )}
          {html && !loading && (
            <button
              onClick={handleExportPdf}
              disabled={exporting}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-white transition-colors disabled:opacity-60"
              style={{ background: '#2DBE7A', fontSize: 12, fontWeight: 700 }}
            >
              {exporting
                ? <><span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Gerando PDF…</>
                : <><Download className="w-3.5 h-3.5" /> Baixar PDF</>}
            </button>
          )}
          {html && !loading && (
            <button
              onClick={handleExportPptx}
              disabled={pptLoading}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-white transition-colors disabled:opacity-60"
              style={{ background: '#EA580C', fontSize: 12, fontWeight: 700 }}
            >
              {pptLoading
                ? <><span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Gerando PPTX…</>
                : <><Download className="w-3.5 h-3.5" /> Baixar PPTX</>}
            </button>
          )}
          {html && !loading && (
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-white transition-colors"
              style={{ background: '#1B3A6B', fontSize: 12, fontWeight: 700 }}
            >
              <Printer className="w-3.5 h-3.5" /> Imprimir / Salvar PDF
            </button>
          )}
          <button
            onClick={onClose}
            className="flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-slate-500 hover:text-slate-700 transition-colors"
            style={{ width: 32, height: 32 }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* conteúdo */}
      <div className="flex-1 min-h-0 overflow-auto" style={{ background: '#dde1e8' }}>
        {loading ? (
          <div className="h-full w-full flex flex-col items-center justify-center" style={{ background: '#f5f8ff' }}>
            <div className="bg-white rounded-2xl flex flex-col items-center"
              style={{ padding: '36px 44px', border: '1px solid #d0daf0', boxShadow: '0 12px 40px -16px rgba(27,58,107,0.28)', width: 380, maxWidth: '90vw' }}>
              <span className="border-4 rounded-full animate-spin" style={{ width: 52, height: 52, borderColor: '#eef2fa', borderTopColor: C_FREQ }} />
              <span style={{ marginTop: 22, fontSize: '1.3rem', fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase', color: NAVY, fontFamily: "'Barlow Condensed','Barlow',sans-serif", lineHeight: 1 }}>
                Gerando relatório
              </span>
              <span style={{ marginTop: 8, fontSize: 13, color: '#64748b', fontFamily: "'Barlow','Inter',sans-serif" }}>
                Consolidando indicadores de educação
              </span>
            </div>
          </div>
        ) : error ? (
          <div className="h-full flex items-center justify-center px-6" style={{ background: '#f5f8ff' }}>
            <div className="bg-white rounded-2xl flex flex-col items-center text-center"
              style={{ padding: '36px 44px', border: '1px solid #d0daf0', boxShadow: '0 12px 40px -16px rgba(27,58,107,0.28)', maxWidth: 440 }}>
              <div style={{ display: 'grid', placeItems: 'center', width: 56, height: 56, borderRadius: '50%', background: '#fde2ee', color: '#e8197e', fontSize: 28, fontWeight: 900 }}>!</div>
              <span style={{ marginTop: 16, fontSize: '1.3rem', fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase', color: NAVY, fontFamily: "'Barlow Condensed','Barlow',sans-serif" }}>
                Não foi possível gerar o relatório
              </span>
              <span style={{ marginTop: 8, fontSize: 13, color: '#64748b', fontFamily: "'Barlow','Inter',sans-serif" }}>{error}</span>
            </div>
          </div>
        ) : html ? (
          <iframe
            ref={iframeRef}
            srcDoc={html}
            title="Relatório de Educação"
            className="w-full h-full"
            style={{ border: 'none', background: '#dde1e8' }}
          />
        ) : null}
      </div>
    </div>
  )
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
