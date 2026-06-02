'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  LabelList,
} from 'recharts'
import { RefreshCw } from 'lucide-react'
import PiauiMap from './PiauiMap'

interface Metrics {
  anoRecente: number
  obitos: number
  taxa: number
  porAno: { ano: number; taxa: number; obitos: number }[]
  porCidade: { cidade: string; taxa: number; obitos: number }[]
}

function CustomDot(props: { cx?: number; cy?: number; index?: number; data?: { ano: number; taxa: number; obitos: number }[] }) {
  const { cx, cy, index, data } = props
  if (!data || index === undefined || cx === undefined || cy === undefined) return null
  const isFirst = index === 0
  const isLast = index === data.length - 1
  const isMin = data[index].taxa === Math.min(...data.map((d) => d.taxa))
  if (!isFirst && !isLast && !isMin) return null
  return <circle cx={cx} cy={cy} r={5} fill={isMin ? '#f59e0b' : '#e8a87c'} stroke="#fff" strokeWidth={2} />
}

function CustomBarLabel(props: { x?: number; y?: number; width?: number; value?: number; obitos?: number }) {
  const { x = 0, y = 0, width = 0, value, obitos } = props
  return (
    <text x={x + width + 8} y={y + 12} fill="#1e293b" fontSize={15} fontWeight={500}>
      {value?.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}
      <tspan fill="#64748b" fontWeight={400}>/100mil</tspan>
      {'  '}
      <tspan fill="#475569">{obitos} óbitos</tspan>
    </text>
  )
}

export default function MortalidadeMaternaView({ cidade, onSelectCity }: { cidade: string | null; onSelectCity?: (nome: string) => void }) {
  const [data, setData] = useState<Metrics | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = cidade
        ? `/api/mortalidade-materna-metrics?cidade=${encodeURIComponent(cidade)}`
        : '/api/mortalidade-materna-metrics'
      const res = await fetch(url)
      if (res.ok) setData(await res.json())
    } finally {
      setLoading(false)
    }
  }, [cidade])

  useEffect(() => { fetchData() }, [fetchData])

  const maxTaxa = data && data.porCidade.length ? Math.max(...data.porCidade.map((c) => c.taxa)) : 0

  return (
    <div className="flex-1 flex flex-col min-h-0 px-4 pb-4 pt-3 gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Mortalidade Materna</h2>
          <p className="text-base text-slate-400">Fonte: Sistema de Informações sobre Mortalidade (SIM)</p>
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
        <div className="flex-1 flex items-center justify-center text-base text-slate-400">Erro ao carregar dados</div>
      ) : (
        <div className="flex-1 grid grid-cols-[300px_1fr] gap-4 min-h-0">
          {/* Coluna esquerda */}
          <div className="flex flex-col gap-4">
            {/* KPI card */}
            <div className="rounded-2xl p-5" style={{ background: '#1B5E42' }}>
              <p className="text-[16px] font-bold text-emerald-200 uppercase tracking-widest mb-4">
                Dados de Mortalidade Materna ({data.anoRecente})
              </p>
              <div className="flex gap-6">
                <div>
                  <p className="text-4xl font-bold text-white leading-none">{data.obitos}</p>
                  <p className="text-[15px] text-emerald-200 mt-1.5 uppercase tracking-wide">Óbitos Maternos</p>
                </div>
                <div>
                  <p className="text-4xl font-bold text-white leading-none">{data.taxa.toFixed(0)}</p>
                  <p className="text-[15px] text-emerald-200 mt-1.5 uppercase tracking-wide">Taxa (por 100 mil)</p>
                </div>
              </div>
            </div>

            {/* Mapa do Piauí */}
            <div className="flex-1 rounded-2xl bg-white border border-border overflow-hidden">
              <PiauiMap selectedCity={cidade ?? undefined} onSelectCity={onSelectCity} />
            </div>
          </div>

          {/* Coluna direita */}
          <div className="flex flex-col gap-4 min-h-0">
            {/* Gráfico por ano */}
            <div className="flex-1 bg-card border border-border rounded-2xl p-4 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <p className="text-base font-bold text-slate-700 uppercase tracking-wide">Taxa de Mortalidade Materna | Por Ano</p>
                <p className="text-[16px] text-slate-400">Fonte: Sistema de Informações sobre Mortalidade (SIM)</p>
              </div>
              <div className="flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.porAno} margin={{ top: 16, right: 80, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gradMaterna" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#e8a87c" stopOpacity={0.8} />
                        <stop offset="95%" stopColor="#e8a87c" stopOpacity={0.2} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="ano" tick={{ fontSize: 15, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis domain={['auto', 'auto']} tick={{ fontSize: 15, fill: '#64748b' }} axisLine={false} tickLine={false} width={32} />
                    <Tooltip
                      formatter={(v: number) => [`${v}/100mil`, 'Taxa']}
                      contentStyle={{ fontSize: 15, borderRadius: 8, border: '1px solid #e2e8f0' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="taxa"
                      stroke="#e8a87c"
                      strokeWidth={2}
                      fill="url(#gradMaterna)"
                      dot={(props) => <CustomDot {...props} data={data.porAno} />}
                      label={(props: { x?: number; y?: number; value?: number; index?: number }) => {
                        const { x = 0, y = 0, value = 0, index = 0 } = props
                        const d = data.porAno[index]
                        const isFirst = index === 0
                        const isLast = index === data.porAno.length - 1
                        const isMin = d.taxa === Math.min(...data.porAno.map((r) => r.taxa))
                        if (!isFirst && !isLast && !isMin) return <g />
                        return (
                          <g>
                            <text x={x} y={y - 12} textAnchor="middle" fill="#1e293b" fontSize={15} fontWeight={600}>
                              {value}/100mil
                            </text>
                            <text x={x} y={y - 0} textAnchor="middle" fill="#64748b" fontSize={14}>
                              {d.obitos} óbitos
                            </text>
                          </g>
                        )
                      }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Gráfico por cidade — oculto ao filtrar por cidade específica */}
            {!cidade && (
            <div className="flex-1 bg-card border border-border rounded-2xl p-4 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-bold text-slate-700 uppercase tracking-wide">
                  Taxa de Mortalidade Materna ({data.anoRecente}) | Por Cidade
                </p>
                <p className="text-[13px] text-slate-400">Fonte: Sistema de Informações sobre Mortalidade (SIM)</p>
              </div>
              <div className="flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={data.porCidade}
                    margin={{ top: 0, right: 220, left: 130, bottom: 0 }}
                    barSize={18}
                  >
                    <XAxis type="number" hide domain={[0, maxTaxa * 1.05]} />
                    <YAxis type="category" dataKey="cidade" tick={{ fontSize: 15, fill: '#475569' }} axisLine={false} tickLine={false} width={125} />
                    <Bar dataKey="taxa" radius={[0, 3, 3, 0]}>
                      {data.porCidade.map((entry, i) => (
                        <Cell key={i} fill={entry.taxa === maxTaxa ? '#1B3A6B' : '#7ba7d4'} />
                      ))}
                      <LabelList
                        content={(props) => {
                          const { x, y, width, value, index } = props as { x: number; y: number; width: number; value: number; index: number }
                          return (
                            <CustomBarLabel
                              x={x}
                              y={y}
                              width={width}
                              value={value}
                              obitos={data.porCidade[index]?.obitos}
                            />
                          )
                        }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
