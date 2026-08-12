'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCw, AlertTriangle, Users, MapPin, Baby, Heart, ClipboardList, Activity } from 'lucide-react'

interface EstratRow  { label: string; value: number; pct: number; color: string }
interface UnidadeRow { unidade: string; gestantes: number; altoRisco: number; pctAltoRisco: number }

interface SaudeMetrics {
  total: number
  zonaRural: number;    pctZonaRural: number
  adolescentes: number; pctAdolescentes: number
  ima: number;          pctIma: number
  mais6: number;        pctMais6: number
  estratific: number;   pctEstratifc: number
  altoRisco: number;    pctAltoRisco: number
  estratificacao: EstratRow[]
  unidadesRisco: UnidadeRow[]
}

function fmt(n: number) {
  return n.toLocaleString('pt-BR')
}

function fmtPct(n: number) {
  return n.toFixed(2).replace('.', ',') + '%'
}

interface KpiCardProps {
  label: string
  value: string
  sub: string
  bg: string
  icon: React.ReactNode
  warning?: boolean
}

function KpiCard({ label, value, sub, bg, icon, warning }: KpiCardProps) {
  return (
    <div
      className="rounded-2xl px-4 py-3 flex flex-col flex-1 min-w-0 relative overflow-hidden"
      style={{ background: bg }}
    >
      <div className="flex items-start justify-between gap-1 mb-1">
        <span style={{ fontSize: 14, letterSpacing: '0.1em', color: 'rgba(255,255,255,.7)', lineHeight: 1.4 }}
          className="font-bold uppercase">
          GESTANTES
        </span>
        <div className="shrink-0 opacity-30">{icon}</div>
      </div>
      <div className="flex items-end gap-1.5">
        <span style={{ fontSize: '1.8rem', fontWeight: 900, lineHeight: 1, color: '#fff' }}>{value}</span>
        {warning && <AlertTriangle className="w-4 h-4 mb-1" style={{ color: '#FCD34D' }} />}
      </div>
      <span style={{ fontSize: 14, letterSpacing: '0.14em', color: 'rgba(255,255,255,.8)', marginTop: 4 }}
        className="font-bold uppercase">
        {sub}
      </span>
      {label && (
        <span style={{ fontSize: 13, color: 'rgba(255,255,255,.45)', marginTop: 2, letterSpacing: '0.08em' }}
          className="font-semibold uppercase">
          {label}
        </span>
      )}
    </div>
  )
}

const NAVY  = '#0D1F3C'
const NAVY2 = '#1B3A6B'

interface ViewProps { territorio?: string; cidade?: string; active?: boolean }

function locQuery(territorio?: string, cidade?: string) {
  const p = new URLSearchParams()
  if (territorio) p.set('territorio', territorio)
  if (cidade)     p.set('cidade', cidade)
  const s = p.toString()
  return s ? `?${s}` : ''
}

export default function SaudeView({ territorio = '', cidade = '', active = true }: ViewProps) {
  const [data, setData]     = useState<SaudeMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const lastKey = useRef<string | null>(null)
  /* Guarda contra respostas obsoletas: a consulta estadual é muito mais lenta que a
     municipal; sem isso a resposta do estado chega depois e sobrescreve a da cidade. */
  const dataSeq = useRef(0)

  async function fetchData() {
    const seq = ++dataSeq.current
    setLoading(true)
    try {
      const res = await fetch(`/api/saude-metrics${locQuery(territorio, cidade)}`)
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

  const cards: KpiCardProps[] = [
    {
      label:   '',
      value:   loading ? '...' : fmt(d?.total ?? 0),
      sub:     'GESTANTES',
      bg:      '#0F766E',
      icon:    <Users className="w-5 h-5 text-white" />,
    },
    {
      label:   '',
      value:   loading ? '...' : fmtPct(d?.pctZonaRural ?? 0),
      sub:     'ZONA RURAL',
      bg:      NAVY2,
      icon:    <MapPin className="w-5 h-5 text-white" />,
      warning: true,
    },
    {
      label:   '',
      value:   loading ? '...' : fmtPct(d?.pctAdolescentes ?? 0),
      sub:     'ADOLESCENTES',
      bg:      '#B45309',
      icon:    <Baby className="w-5 h-5 text-white" />,
      warning: true,
    },
    {
      label:   '',
      value:   loading ? '...' : fmtPct(d?.pctIma ?? 0),
      sub:     'IMA (35 ANOS OU MAIS)',
      bg:      '#7C3AED',
      icon:    <Heart className="w-5 h-5 text-white" />,
      warning: true,
    },
    {
      label:   '',
      value:   loading ? '...' : fmtPct(d?.pctMais6 ?? 0),
      sub:     'MAIS DE 6 CONSULTAS',
      bg:      '#EA580C',
      icon:    <ClipboardList className="w-5 h-5 text-white" />,
    },
    {
      label:   '',
      value:   loading ? '...' : fmtPct(d?.pctEstratifc ?? 0),
      sub:     'ESTRATIFICADAS',
      bg:      '#DB2777',
      icon:    <Activity className="w-5 h-5 text-white" />,
    },
    {
      label:   '',
      value:   loading ? '...' : fmtPct(d?.pctAltoRisco ?? 0),
      sub:     'EM ALTO RISCO',
      bg:      '#0F766E',
      icon:    <AlertTriangle className="w-5 h-5 text-white" />,
      warning: true,
    },
  ]

  return (
    <div className="flex-1 flex flex-col min-h-0 px-4 pb-4 pt-3 gap-4">

      {/* KPI strip */}
      <div className="flex gap-2 shrink-0">
        {cards.map((c, i) => <KpiCard key={i} {...c} />)}
        <button
          onClick={fetchData}
          className="shrink-0 rounded-full border border-gray-300 flex items-center justify-center hover:border-gray-500 transition-all self-center"
          style={{ width: 32, height: 32 }}
        >
          <RefreshCw className={`w-3.5 h-3.5 text-gray-500 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Detail area */}
      <div className="flex-1 flex flex-col gap-3 min-h-0">

        {/* Top row: estratificação (barras) + perfil demográfico */}
        <div className="grid gap-3 shrink-0" style={{ gridTemplateColumns: '1.35fr 1fr' }}>

          {/* Gestantes por Estratificação de Risco — gráfico de colunas */}
          <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-3">
            <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.14em', color: NAVY2 }} className="uppercase">
              Gestantes por Estratificação de Risco
            </div>

            {loading ? (
              <div style={{ height: 200 }} className="flex items-center justify-center text-gray-400 text-sm">Carregando...</div>
            ) : (
              <RiskBars rows={d?.estratificacao ?? []} />
            )}
          </div>

          {/* Perfil demográfico */}
          <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-3">
            <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.14em', color: NAVY2 }} className="uppercase">
              Perfil Demográfico
            </div>

            {loading ? (
              <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">Carregando...</div>
            ) : (
              <div className="flex flex-col gap-2.5 flex-1 justify-center">
                {[
                  { label: 'Adolescentes (< 18 anos)',  value: d?.adolescentes ?? 0, pct: d?.pctAdolescentes ?? 0, color: '#B45309' },
                  { label: 'IMA (35 anos ou mais)',      value: d?.ima          ?? 0, pct: d?.pctIma          ?? 0, color: '#7C3AED' },
                  { label: 'Zona Rural',                 value: d?.zonaRural    ?? 0, pct: d?.pctZonaRural    ?? 0, color: NAVY2     },
                  { label: 'Mais de 6 Consultas',        value: d?.mais6        ?? 0, pct: d?.pctMais6        ?? 0, color: '#EA580C' },
                ].map(row => (
                  <div key={row.label} className="flex flex-col gap-1">
                    <div className="flex justify-between items-center">
                      <span style={{ fontSize: 14, color: '#475569', fontFamily: 'Barlow, sans-serif', fontWeight: 500 }}>{row.label}</span>
                      <span style={{ fontSize: 14, fontWeight: 700, color: NAVY2 }}>{fmt(row.value)} <span style={{ color: '#94A3B8', fontWeight: 400 }}>({fmtPct(row.pct)})</span></span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                      <div className="h-full rounded-full transition-all" style={{ width: `${row.pct}%`, background: row.color }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Gestantes de Alto Risco por Unidade de Saúde — tabela */}
        <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-3 flex-1 min-h-0">
          <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.14em', color: NAVY2 }} className="uppercase shrink-0">
            Gestantes de Alto Risco por Unidade de Saúde
          </div>

          {loading ? (
            <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">Carregando...</div>
          ) : (
            <UnidadeTable rows={d?.unidadesRisco ?? []} />
          )}
        </div>

      </div>
    </div>
  )
}

/* ── Gráfico de colunas: gestantes por estratificação de risco ───────────── */
function RiskBars({ rows }: { rows: EstratRow[] }) {
  const max = Math.max(1, ...rows.map(r => r.value))
  return (
    <div className="flex-1 flex flex-col">
      <div className="flex items-end gap-4" style={{ height: 200 }}>
        {rows.map(r => (
          <div key={r.label} className="flex-1 flex flex-col items-center justify-end h-full gap-1.5">
            <span style={{ fontSize: 14, fontWeight: 800, color: NAVY2 }} className="whitespace-nowrap">
              {fmtPct(r.pct)} <span style={{ color: '#94A3B8' }}>|</span> {fmt(r.value)}
            </span>
            <div
              className="w-full rounded-t-md transition-all"
              style={{
                height: `${(r.value / max) * 100}%`,
                minHeight: 4,
                background: r.color,
                border: r.color === '#94A3B8' ? 'none' : undefined,
              }}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-4 mt-2 pt-2 border-t border-gray-100">
        {rows.map(r => (
          <div key={r.label} className="flex-1 flex items-start gap-1.5 justify-center text-center">
            <span className="rounded-full shrink-0 mt-0.5" style={{ width: 8, height: 8, background: r.color }} />
            <span style={{ fontSize: 15, color: '#475569', fontFamily: 'Barlow, sans-serif', fontWeight: 500, lineHeight: 1.2 }}>
              {r.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── Tabela: gestantes de alto risco por unidade de saúde ────────────────── */
function UnidadeTable({ rows }: { rows: UnidadeRow[] }) {
  const totGest = rows.reduce((s, r) => s + r.gestantes, 0)
  const totAlto = rows.reduce((s, r) => s + r.altoRisco, 0)
  const totPct  = totGest > 0 ? Math.round((totAlto / totGest) * 10000) / 100 : 0

  // intensidade da célula laranja proporcional ao % de alto risco (até 30%)
  const heat = (pct: number) => {
    if (pct <= 0) return 'transparent'
    const a = Math.min(1, 0.2 + (pct / 30) * 0.8)
    return `rgba(224, 98, 44, ${a.toFixed(2)})`
  }

  return (
    <div className="flex-1 min-h-0 overflow-auto">
      <table className="w-full border-collapse" style={{ fontFamily: 'Barlow, sans-serif' }}>
        <thead className="sticky top-0 bg-white z-10">
          <tr style={{ fontSize: 11, letterSpacing: '0.08em', color: '#64748B' }} className="uppercase font-bold">
            <th className="text-left  py-2 px-2 border-b border-gray-200">Unidade</th>
            <th className="text-right py-2 px-2 border-b border-gray-200 w-24">Gestantes</th>
            <th className="text-right py-2 px-2 border-b border-gray-200 w-24">Alto Risco</th>
            <th className="text-right py-2 px-2 border-b border-gray-200 w-28">Alto Risco %</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.unidade} className="hover:bg-gray-50 transition-colors">
              <td className="text-left py-1.5 px-2 border-b border-gray-100" style={{ fontSize: 12, color: '#334155' }}>
                {r.unidade}
              </td>
              <td className="text-right py-1.5 px-2 border-b border-gray-100" style={{ fontSize: 12, fontWeight: 600, color: NAVY2 }}>
                {fmt(r.gestantes)}
              </td>
              <td className="text-right py-1.5 px-1 border-b border-gray-100">
                <span
                  className="inline-block rounded px-2 py-0.5 min-w-[28px]"
                  style={{
                    fontSize: 12, fontWeight: 700,
                    background: heat(r.pctAltoRisco),
                    color: r.pctAltoRisco >= 12 ? '#fff' : r.altoRisco > 0 ? '#9A3412' : '#CBD5E1',
                  }}
                >
                  {fmt(r.altoRisco)}
                </span>
              </td>
              <td className="text-right py-1.5 px-2 border-b border-gray-100" style={{ fontSize: 12, fontWeight: 600, color: r.pctAltoRisco > 0 ? '#9A3412' : '#94A3B8' }}>
                {fmtPct(r.pctAltoRisco)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="sticky bottom-0 bg-white">
          <tr style={{ fontSize: 12, fontWeight: 800, color: NAVY }}>
            <td className="text-left  py-2 px-2 border-t-2 border-gray-300">Total</td>
            <td className="text-right py-2 px-2 border-t-2 border-gray-300">{fmt(totGest)}</td>
            <td className="text-right py-2 px-2 border-t-2 border-gray-300">{fmt(totAlto)}</td>
            <td className="text-right py-2 px-2 border-t-2 border-gray-300">{fmtPct(totPct)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
