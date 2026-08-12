'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell, LabelList } from 'recharts'

interface RendaRow { label: string; n: number; pct: number }
interface BeneficioRow { label: string; n: number; pct: number }
interface InsegRow { pergunta: string; sim: number; nao: number; pctSim: number; pctNao: number }
interface RiscoCidadeRow { cidade: string; familias: number; totalFamilias: number; pct: number }
interface IndicadorRow { id: number; label: string; dir: 'sim_ruim' | 'sim_bom'; sim: number; total: number; pctSim: number; pctVuln: number; n: number }
interface AbastecimentoRow { escolha_id: number; opcao: string; familias: number }
interface EscolaridadeRow { nivel: string; total: number; pct: number }
interface ComunidadeRow { comunidade: string; total: number; pct: number }
interface GestanteBarRow { label: string; total: number; pct: number }
interface GestanteSimNao { sim: number; nao: number; pctSim: number }
interface GestanteCaracterizacao {
  totalGestantes: number
  faixaEtaria: GestanteBarRow[]
  preNatal: GestanteSimNao
  violencia: GestanteSimNao
}
interface CriancaCaracterizacao {
  totalCriancas: number
  rcn: GestanteSimNao
  paisRcn: GestanteSimNao
  laudo: GestanteSimNao
  problemaSaude: GestanteSimNao
  semCreche: GestanteSimNao
  semPreEscola: GestanteSimNao
  trabalhoInfantil: GestanteSimNao
}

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
  areaRiscoPorCidade: RiscoCidadeRow[]
  indicadores: IndicadorRow[]
  abastecimentoAgua: AbastecimentoRow[]
  pctSemSaneamento: number
  familiasSemSaneamento: number
  escolaridadeResponsaveis: EscolaridadeRow[]
  comunidades: ComunidadeRow[]
  gestanteCaracterizacao: GestanteCaracterizacao
  criancaCaracterizacao: CriancaCaracterizacao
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
const RED    = '#B91C1C'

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

/* ── Indicadores de Vulnerabilidade (lista com bolinhas coloridas) ───────────
   Cor do ponto pela gravidade (pctVuln): verde <25, amarelo 25–50, vermelho ≥50. */
const VULN_VERDE     = '#059669'
const VULN_AMARELO   = '#D97706'
const VULN_VERMELHO  = '#DC2626'
function vulnColor(pctVuln: number) {
  if (pctVuln >= 50) return VULN_VERMELHO
  if (pctVuln >= 25) return VULN_AMARELO
  return VULN_VERDE
}

function IndicadoresPanel({ rows }: { rows: IndicadorRow[] }) {
  return (
    <div className="flex flex-col gap-4 pr-1">
      {rows.map(r => (
        <div key={r.id} className="flex flex-col gap-1.5">
          <div className="flex justify-between items-center gap-3">
            <span className="flex items-center gap-2 min-w-0" style={{ fontSize: 15, color: '#475569', fontFamily: 'Barlow, sans-serif', fontWeight: 500, lineHeight: 1.2 }}>
              <span className="rounded-full shrink-0" style={{ width: 11, height: 11, background: vulnColor(r.pctVuln) }} />
              {r.label}
            </span>
            <span className="shrink-0 text-right" style={{ fontSize: 15, fontWeight: 700, color: NAVY }}>
              {fmtPct1(r.pctVuln)}{' '}
              <span style={{ color: '#94A3B8', fontWeight: 500 }}>{r.n.toLocaleString('pt-BR')}</span>
            </span>
          </div>
          <div className="h-3 rounded-full bg-gray-100 overflow-hidden">
            <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(2, Math.min(r.pctVuln, 100))}%`, background: vulnColor(r.pctVuln) }} />
          </div>
        </div>
      ))}
    </div>
  )
}

/* ── Abastecimento de água / saneamento básico (barras horizontais) ──────────
   "Rede/Pública" (escolha 1109) = TEM saneamento → verde; demais → vermelho. */
const REDE_PUBLICA_ID = 1109
function AbastecimentoAguaChart({ rows }: { rows: AbastecimentoRow[] }) {
  const total = rows.reduce((s, r) => s + r.familias, 0)
  return (
    <div className="flex flex-col gap-2.5">
      {rows.map(row => {
        const pctRow = total > 0 ? (row.familias / total) * 100 : 0
        const tem = row.escolha_id === REDE_PUBLICA_ID
        const color = tem ? GREEN : ORANGE
        return (
          <div key={row.escolha_id} className="flex items-center gap-3">
            <span className="text-right shrink-0" style={{ width: 132, fontSize: 15, color: '#475569', fontFamily: 'Barlow, sans-serif', fontWeight: 500, lineHeight: 1.15 }}>{row.opcao}</span>
            <div className="flex-1 h-5 rounded bg-gray-100 overflow-hidden relative">
              <div className="h-full rounded transition-all" style={{ width: `${Math.max(2, Math.min(pctRow, 100))}%`, background: color }} />
            </div>
            <span className="shrink-0" style={{ fontSize: 15, fontWeight: 700, color: NAVY, width: 86 }}>
              {fmtPct1(pctRow)} <span style={{ color: '#94A3B8', fontWeight: 500 }}>{row.familias.toLocaleString('pt-BR')}</span>
            </span>
          </div>
        )
      })}
    </div>
  )
}

/* ── Escolaridade dos responsáveis (barras horizontais) ──────────────────── */
const ESCOLARIDADE_LABELS: Record<string, string> = {
  NAO_ALFABETIZADO:       'Não alfabetizado',
  ENSINO_FUNDAMENTAL:     'Ensino fundamental',
  ENSINO_MEDIO:           'Ensino médio',
  SUPERIOR_INCOMPLETO:    'Superior incompleto',
  SUPERIOR_COMPLETO:      'Superior completo',
  POS_GRADUACAO_INCOMPLETO: 'Pós-graduação incompleta',
  POS_GRADUACAO_COMPLETO: 'Pós-graduação completa',
  MESTRADO_INCOMPLETO:    'Mestrado incompleto',
  MESTRADO_COMPLETO:      'Mestrado completo',
  DOUTORADO_INCOMPLETO:   'Doutorado incompleto',
  DOUTORADO_COMPLETO:     'Doutorado completo',
}
function fmtEscolaridade(nivel: string) {
  if (ESCOLARIDADE_LABELS[nivel]) return ESCOLARIDADE_LABELS[nivel]
  // fallback genérico: ENSINO_MEDIO → Ensino médio
  const s = nivel.replace(/_/g, ' ').toLowerCase().trim()
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '—'
}

function EscolaridadeChart({ rows }: { rows: EscolaridadeRow[] }) {
  return (
    <div className="flex flex-col gap-2.5">
      {rows.map(row => (
        <div key={row.nivel} className="flex items-center gap-3">
          <span className="text-right shrink-0" style={{ width: 160, fontSize: 15, color: '#475569', fontFamily: 'Barlow, sans-serif', fontWeight: 500, lineHeight: 1.15 }}>{fmtEscolaridade(row.nivel)}</span>
          <div className="flex-1 h-5 rounded bg-gray-100 overflow-hidden relative">
            <div className="h-full rounded transition-all" style={{ width: `${Math.max(2, Math.min(row.pct, 100))}%`, background: NAVY }} />
          </div>
          <span className="shrink-0" style={{ fontSize: 15, fontWeight: 700, color: NAVY, width: 86 }}>
            {fmtPct1(row.pct)} <span style={{ color: '#94A3B8', fontWeight: 500 }}>{row.total.toLocaleString('pt-BR')}</span>
          </span>
        </div>
      ))}
    </div>
  )
}

/* ── Etnias / Comunidades (barras horizontais) ───────────────────────────── */
function fmtComunidade(c: string) {
  const s = c.replace(/_/g, ' ').toLowerCase().trim()
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '—'
}

function ComunidadesChart({ rows }: { rows: ComunidadeRow[] }) {
  return (
    <div className="flex flex-col gap-2.5">
      {rows.map(row => (
        <div key={row.comunidade} className="flex items-center gap-3">
          <span className="text-right shrink-0" style={{ width: 160, fontSize: 15, color: '#475569', fontFamily: 'Barlow, sans-serif', fontWeight: 500, lineHeight: 1.15 }}>{fmtComunidade(row.comunidade)}</span>
          <div className="flex-1 h-5 rounded bg-gray-100 overflow-hidden relative">
            <div className="h-full rounded transition-all" style={{ width: `${Math.max(2, Math.min(row.pct, 100))}%`, background: GREEN }} />
          </div>
          <span className="shrink-0" style={{ fontSize: 15, fontWeight: 700, color: NAVY, width: 86 }}>
            {fmtPct1(row.pct)} <span style={{ color: '#94A3B8', fontWeight: 500 }}>{row.total.toLocaleString('pt-BR')}</span>
          </span>
        </div>
      ))}
    </div>
  )
}

/* ── Caracterização da Gestante ──────────────────────────────────────────────
   Barras horizontais (faixa etária) + indicadores Sim/Não (pré-natal,
   violência). Tudo em DISTINCT gestantes (uhuf.id). */
function GestanteBars({ rows, color }: { rows: GestanteBarRow[]; color: string }) {
  return (
    <div className="flex flex-col gap-2.5">
      {rows.map(row => (
        <div key={row.label} className="flex items-center gap-3">
          <span className="text-right shrink-0" style={{ width: 132, fontSize: 15, color: '#475569', fontFamily: 'Barlow, sans-serif', fontWeight: 500, lineHeight: 1.15 }}>{row.label}</span>
          <div className="flex-1 h-5 rounded bg-gray-100 overflow-hidden relative">
            <div className="h-full rounded transition-all" style={{ width: `${Math.max(2, Math.min(row.pct, 100))}%`, background: color }} />
          </div>
          <span className="shrink-0" style={{ fontSize: 15, fontWeight: 700, color: NAVY, width: 86 }}>
            {fmtPct1(row.pct)} <span style={{ color: '#94A3B8', fontWeight: 500 }}>{row.total.toLocaleString('pt-BR')}</span>
          </span>
        </div>
      ))}
    </div>
  )
}

function GestanteSimNaoCard({ label, data, simColor }: { label: string; data: GestanteSimNao; simColor: string }) {
  const total = data.sim + data.nao
  const pctNao = total > 0 ? 100 - data.pctSim : 0
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between items-center gap-3">
        <span style={{ fontSize: 15, color: '#475569', fontWeight: 500, lineHeight: 1.2 }}>{label}</span>
        <span className="shrink-0 text-right" style={{ fontSize: 15, fontWeight: 700, color: simColor }}>
          {fmtPct1(data.pctSim)}{' '}
          <span style={{ color: '#94A3B8', fontWeight: 500 }}>{data.sim.toLocaleString('pt-BR')} sim</span>
        </span>
      </div>
      <div className="flex h-3 rounded-full overflow-hidden bg-gray-100">
        <div className="h-full transition-all" style={{ width: `${Math.min(data.pctSim, 100)}%`, background: simColor }} />
        <div className="h-full transition-all" style={{ width: `${Math.min(pctNao, 100)}%`, background: '#CBD5E1' }} />
      </div>
    </div>
  )
}

function GestantePanel({ g }: { g: GestanteCaracterizacao }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span style={{ fontSize: 13, fontWeight: 600, color: '#64748B' }} className="uppercase tracking-wide">Faixa Etária</span>
        <GestanteBars rows={g.faixaEtaria ?? []} color={PINK} />
      </div>
      <div className="flex flex-col gap-3 pt-1 border-t border-gray-100">
        <GestanteSimNaoCard label="Já realizou pré-natal" data={g.preNatal} simColor={GREEN} />
        <GestanteSimNaoCard label="Vivenciou situação de violência" data={g.violencia} simColor={RED} />
      </div>
    </div>
  )
}

/* ── Caracterização da Criança ───────────────────────────────────────────────
   Indicadores Sim/Não da seção 120 (parecer 59), DISTINCT crianças (uhuf.id). */
function CriancaPanel({ c }: { c: CriancaCaracterizacao }) {
  const items: { label: string; data: GestanteSimNao; simColor: string }[] = [
    { label: 'Possui Registro Civil (RCN)',        data: c.rcn,              simColor: GREEN },
    { label: 'Ambos os pais no registro civil',    data: c.paisRcn,          simColor: GREEN },
    { label: 'Possui laudo médico',                data: c.laudo,            simColor: NAVY },
    { label: 'Problema de saúde diagnosticado',    data: c.problemaSaude,    simColor: YELLOW },
    { label: 'Criança de 0 a 3 anos sem creche',   data: c.semCreche,        simColor: ORANGE },
    { label: 'Criança de 4 a 6 anos sem pré-escola', data: c.semPreEscola,   simColor: ORANGE },
    { label: 'Em situação de trabalho infantil',   data: c.trabalhoInfantil, simColor: RED },
  ]
  return (
    <div className="flex flex-col gap-3">
      {items.map(it => (
        <GestanteSimNaoCard key={it.label} label={it.label} data={it.data} simColor={it.simColor} />
      ))}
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
  /* Guarda contra respostas obsoletas: a consulta estadual é muito mais lenta que a
     municipal; sem isso a resposta do estado chega depois e sobrescreve a da cidade. */
  const dataSeq = useRef(0)

  async function fetchData() {
    const seq = ++dataSeq.current
    setLoading(true)
    try {
      const res = await fetch(`/api/seguranca-metrics${locQuery(territorio, cidade)}`)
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
    {
      topLabel: 'FAMÍLIAS',
      value:    loading ? '...' : fmtPct(d?.pctSemSaneamento ?? 0),
      sub:      'SEM SANEAMENTO BÁSICO',
      subExtra: loading ? '' : `${(d?.familiasSemSaneamento ?? 0).toLocaleString('pt-BR')} FAMÍLIAS`,
      bg:       RED,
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
        <div className="flex-1 min-h-0 overflow-y-auto grid gap-3 items-start" style={{ gridTemplateColumns: '1fr 1fr' }}>

          {/* ESQUERDA: Acesso a Serviços + Principais Benefícios Sociais */}
          <div className="flex flex-col gap-3">
            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-3">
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

            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2.5">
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

            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2">
              <PanelTitle>Indicadores de Vulnerabilidade</PanelTitle>
              <IndicadoresPanel rows={d.indicadores ?? []} />
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-3">
              <div className="flex justify-between items-center gap-3">
                <PanelTitle>Abastecimento de Água</PanelTitle>
                <span className="shrink-0 text-right" style={{ fontSize: 15, fontWeight: 700, color: RED }}>
                  {fmtPct1(d.pctSemSaneamento ?? 0)}{' '}
                  <span style={{ color: '#94A3B8', fontWeight: 500 }}>sem saneamento</span>
                </span>
              </div>
              <AbastecimentoAguaChart rows={d.abastecimentoAgua ?? []} />
            </div>

            {d.gestanteCaracterizacao && (
              <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-4">
                <div className="flex justify-between items-center gap-3">
                  <PanelTitle>Caracterização da Gestante</PanelTitle>
                  <span className="shrink-0 text-right" style={{ fontSize: 15, fontWeight: 700, color: PINK }}>
                    {(d.gestanteCaracterizacao.totalGestantes ?? 0).toLocaleString('pt-BR')}{' '}
                    <span style={{ color: '#94A3B8', fontWeight: 500 }}>gestantes</span>
                  </span>
                </div>
                <GestantePanel g={d.gestanteCaracterizacao} />
              </div>
            )}

            {d.criancaCaracterizacao && (
              <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-4">
                <div className="flex justify-between items-center gap-3">
                  <PanelTitle>Caracterização de Crianças</PanelTitle>
                  <span className="shrink-0 text-right" style={{ fontSize: 15, fontWeight: 700, color: TEAL }}>
                    {(d.criancaCaracterizacao.totalCriancas ?? 0).toLocaleString('pt-BR')}{' '}
                    <span style={{ color: '#94A3B8', fontWeight: 500 }}>crianças</span>
                  </span>
                </div>
                <CriancaPanel c={d.criancaCaracterizacao} />
              </div>
            )}
          </div>

          {/* DIREITA: Famílias por Renda per Capita + Insegurança Alimentar */}
          <div className="flex flex-col gap-3">
            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2">
              <PanelTitle>Famílias por Renda per Capita</PanelTitle>
              <div><RendaChart rows={d.renda ?? []} /></div>
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2.5">
              <PanelTitle>Escolaridade dos Responsáveis</PanelTitle>
              <EscolaridadeChart rows={d.escolaridadeResponsaveis ?? []} />
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2.5">
              <PanelTitle>Etnias / Comunidades</PanelTitle>
              <ComunidadesChart rows={d.comunidades ?? []} />
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-2" style={{ minHeight: 280 }}>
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
