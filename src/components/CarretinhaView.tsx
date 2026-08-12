'use client'

import { useEffect, useRef, useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts'
import { RefreshCw, Truck } from 'lucide-react'

interface ListItem { label: string; total: number; pct: number }

interface Metrics {
  total: number
  comOculos: number
  totalOftalmologia: number
  pctOculos: number
  porCarretinha: ListItem[]
  porCidade: ListItem[]
  porZona: ListItem[]
  porSexo: ListItem[]
  porCor: ListItem[]
  porEspecialidade: ListItem[]
  porIdade: ListItem[]
}

const PALETTE = ['#1B3A6B', '#1B7A4B', '#D97706', '#7C3AED', '#EC4899', '#F97316', '#0891B2', '#10B981']
const COR_ZONA: Record<string, string> = { URBANA: '#1B3A6B', RURAL: '#F97316', 'ZONA URBANA': '#1B3A6B', 'ZONA RURAL': '#F97316' }

function fmtN(n: number) { return n.toLocaleString('pt-BR') }
function fmtPct(n: number) { return n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%' }

function KpiCard({ label, value, sub, bg }: { label: string; value: string; sub?: string; bg: string }) {
  return (
    <div className="rounded-2xl px-5 py-4 flex flex-col" style={{ background: bg }}>
      <span style={{ fontSize: 15, letterSpacing: '0.14em', color: 'rgba(255,255,255,.75)' }} className="font-bold uppercase">{label}</span>
      <span style={{ fontSize: '2.4rem', fontWeight: 900, lineHeight: 1, color: '#fff', marginTop: 6 }}>{value}</span>
      {sub && <span style={{ fontSize: 15, letterSpacing: '0.12em', color: 'rgba(255,255,255,.7)', marginTop: 4 }} className="font-bold uppercase">{sub}</span>}
    </div>
  )
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <p style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.14em', color: '#1B3A6B' }} className="uppercase mb-2">
      {children}
    </p>
  )
}

export default function CarretinhaView({ active, cidade }: { active?: boolean; cidade?: string | null }) {
  const [data, setData] = useState<Metrics | null>(null)
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  /* Guarda contra respostas obsoletas: a consulta estadual é muito mais lenta que a
     municipal; sem isso a resposta do estado chega depois e sobrescreve a da cidade. */
  const dataSeq = useRef(0)

  const fetchData = async () => {
    const seq = ++dataSeq.current
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (cidade) params.set('cidade', cidade)
      const qs = params.size ? `?${params}` : ''
      const res = await fetch(`/api/carretinha-metrics${qs}`)
      const json = res.ok ? await res.json() : null
      if (seq !== dataSeq.current) return          // resposta obsoleta: descarta
      if (json) setData(json)
    } finally {
      if (seq === dataSeq.current) {
        setLoading(false)
        setLoaded(true)
      }
    }
  }

  useEffect(() => {
    if (active) fetchData()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, cidade])

  const zonaData = (data?.porZona ?? []).map((z, i) => ({
    name: z.label,
    value: z.total,
    color: COR_ZONA[z.label.toUpperCase()] ?? PALETTE[i % PALETTE.length],
    pct: fmtPct(z.pct),
  }))

  return (
    <div className="flex-1 flex flex-col min-h-0 px-4 pb-4 pt-3 gap-4 overflow-y-auto">

      {/* Header */}
      <div className="flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Truck className="w-5 h-5" style={{ color: '#1B3A6B' }} />
          <div>
            <h2 className="text-xl font-bold text-slate-800">Carretinha de Saúde</h2>
            <p className="text-base text-slate-400">Atendimentos por unidade móvel</p>
          </div>
        </div>
        <button
          onClick={fetchData}
          disabled={loading}
          className="flex items-center gap-1.5 text-base text-slate-500 hover:text-slate-700 px-3 py-1.5 rounded-lg hover:bg-surface border border-border transition-all disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {loading && !data ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        </div>
      ) : !data ? (
        <div className="flex-1 flex items-center justify-center text-base text-slate-400">
          {loaded ? 'Erro ao carregar dados' : 'Selecione a aba para carregar'}
        </div>
      ) : (
        <>
          {/* KPI row */}
          <div className="grid grid-cols-4 gap-3 shrink-0">
            <KpiCard label="Total de atendimentos" value={fmtN(data.total)} bg="#1B3A6B" />
            <KpiCard label="Prescrição de óculos" value={fmtPct(data.pctOculos)} sub={`${fmtN(data.comOculos)} de ${fmtN(data.totalOftalmologia)} oftalmologia`} bg="#D97706" />
            <KpiCard label="Carretinhas ativas" value={String(data.porCarretinha.length)} bg="#1B7A4B" />
            <KpiCard label="Municípios atendidos" value={String(data.porCidade.length)} bg="#7C3AED" />
          </div>

          {/* Main grid */}
          <div className="grid gap-4 min-h-0" style={{ gridTemplateColumns: '1fr 1fr' }}>

            {/* Atendimentos por carretinha */}
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex flex-col">
              <SectionTitle>Atendimentos por Carretinha</SectionTitle>
              <div style={{ height: Math.max(200, data.porCarretinha.length * 36) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.porCarretinha}
                    layout="vertical"
                    margin={{ top: 2, right: 60, bottom: 2, left: 4 }}
                  >
                    <XAxis type="number" tick={{ fontSize: 15, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <YAxis
                      dataKey="label"
                      type="category"
                      width={180}
                      tick={{ fontSize: 15, fill: '#475569' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip formatter={(v: number) => [fmtN(v), 'Atendimentos']} contentStyle={{ fontSize: 15, borderRadius: 8 }} />
                    <Bar dataKey="total" fill="#1B3A6B" radius={[0, 4, 4, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Top cidades */}
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex flex-col">
              <SectionTitle>Top Municípios Atendidos</SectionTitle>
              <div style={{ height: Math.max(200, Math.min(data.porCidade.length, 15) * 36) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.porCidade.slice(0, 15)}
                    layout="vertical"
                    margin={{ top: 2, right: 60, bottom: 2, left: 4 }}
                  >
                    <XAxis type="number" tick={{ fontSize: 15, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <YAxis
                      dataKey="label"
                      type="category"
                      width={150}
                      tick={{ fontSize: 15, fill: '#475569' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip formatter={(v: number) => [fmtN(v), 'Atendimentos']} contentStyle={{ fontSize: 15, borderRadius: 8 }} />
                    <Bar dataKey="total" fill="#1B7A4B" radius={[0, 4, 4, 0]} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Zona + Sexo */}
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex flex-col gap-4">
              {/* Donut zona */}
              <div>
                <SectionTitle>Zona de Moradia</SectionTitle>
                <div className="flex items-center gap-4">
                  <div style={{ width: 160, height: 160 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={zonaData}
                          cx="50%" cy="50%"
                          innerRadius={44} outerRadius={72}
                          dataKey="value"
                          labelLine={false}
                          paddingAngle={2}
                        >
                          {zonaData.map((d, i) => (
                            <Cell key={i} fill={d.color} strokeWidth={0} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v: number) => [fmtN(v), 'Atendimentos']} contentStyle={{ fontSize: 15, borderRadius: 8 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-col gap-2">
                    {zonaData.map((z, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full shrink-0" style={{ background: z.color }} />
                        <div>
                          <p style={{ fontSize: 14, color: '#475569', fontWeight: 600 }}>{z.name}</p>
                          <p style={{ fontSize: 16, fontWeight: 800, color: '#1e293b' }}>{z.pct} <span style={{ fontSize: 14, fontWeight: 400, color: '#94a3b8' }}>({fmtN(z.value)})</span></p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sexo */}
              <div>
                <SectionTitle>Por Sexo</SectionTitle>
                <div className="flex gap-3">
                  {data.porSexo.map((s, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-xl px-4 py-3 flex flex-col"
                      style={{ background: PALETTE[i % PALETTE.length] }}
                    >
                      <span style={{ fontSize: 15, color: 'rgba(255,255,255,.75)', letterSpacing: '0.12em' }} className="font-bold uppercase">{s.label}</span>
                      <span style={{ fontSize: '1.6rem', fontWeight: 900, color: '#fff', lineHeight: 1, marginTop: 4 }}>{fmtPct(s.pct)}</span>
                      <span style={{ fontSize: 16, color: 'rgba(255,255,255,.7)', marginTop: 2 }}>{fmtN(s.total)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Cor / Raça + Especialidade */}
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex flex-col gap-4">
              {/* Cor */}
              <div>
                <SectionTitle>Cor / Raça</SectionTitle>
                <div style={{ height: 130 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.porCor} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                      <XAxis dataKey="label" tick={{ fontSize: 16, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis hide />
                      <Tooltip formatter={(v: number) => [fmtN(v), 'Atendimentos']} contentStyle={{ fontSize: 15, borderRadius: 8 }} />
                      <Bar dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={40}>
                        {data.porCor.map((_, i) => (
                          <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Especialidade */}
              <div className="flex-1">
                <SectionTitle>Por Especialidade</SectionTitle>
                <div className="flex flex-col gap-1.5 overflow-y-auto" style={{ maxHeight: 200 }}>
                  {data.porEspecialidade.map((e, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <div className="shrink-0 w-2 h-2 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
                      <span style={{ fontSize: 15, color: '#475569', flex: 1 }} className="truncate">{e.label}</span>
                      <span style={{ fontSize: 15, fontWeight: 700, color: '#1e293b', tabularNums: true } as React.CSSProperties}>{fmtN(e.total)}</span>
                      <span style={{ fontSize: 14, color: '#94a3b8', minWidth: 46, textAlign: 'right' }}>{fmtPct(e.pct)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

          {/* Faixa etária */}
          {data.porIdade.length > 0 && (
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm col-span-2">
              <SectionTitle>Faixa Etária</SectionTitle>
              <div style={{ height: Math.max(180, data.porIdade.length * 42) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.porIdade} margin={{ top: 4, right: 70, bottom: 4, left: 4 }}>
                    <XAxis dataKey="label" tick={{ fontSize: 13, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <YAxis hide />
                    <Tooltip formatter={(v: number) => [fmtN(v), 'Atendimentos']} contentStyle={{ fontSize: 13, borderRadius: 8 }} />
                    <Bar dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={52}>
                      {data.porIdade.map((_, i) => (
                        <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          </div>
        </>
      )}
    </div>
  )
}
