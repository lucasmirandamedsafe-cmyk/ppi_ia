'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, LabelList,
} from 'recharts'
import { RefreshCw, Baby, TrendingUp, TrendingDown } from 'lucide-react'

interface Metrics {
  anoRecente: number | null
  totalRecente: number
  variacao: number
  porAno: { ano: number; total: number }[]
  porCidade: { cidade: string; total: number }[]
}

const COR_ROXO = '#7C3AED'
const COR_AZUL = '#1B3A6B'

function fmtMil(n: number) {
  return n.toLocaleString('pt-BR')
}

export default function NascidosVivosCEView({ cidade }: { cidade: string | null }) {
  const [data, setData] = useState<Metrics | null>(null)
  const [loading, setLoading] = useState(true)

  /* Guarda contra respostas obsoletas: a consulta estadual é muito mais lenta que a
     municipal; sem isso a resposta do estado chega depois e sobrescreve a da cidade. */
  const dataSeq = useRef(0)

  const fetchData = useCallback(async () => {
    const seq = ++dataSeq.current
    setLoading(true)
    try {
      const url = cidade
        ? `/api/ce-nascidos-vivos-metrics?cidade=${encodeURIComponent(cidade)}`
        : '/api/ce-nascidos-vivos-metrics'
      const res = await fetch(url)
      const json = res.ok ? await res.json() : null
      if (seq !== dataSeq.current) return
      if (json) setData(json)
    } finally {
      if (seq === dataSeq.current) setLoading(false)
    }
  }, [cidade])

  useEffect(() => { fetchData() }, [fetchData])

  const maxTotal = data && data.porCidade.length ? Math.max(...data.porCidade.map((c) => c.total)) : 0
  const variacaoPos = (data?.variacao ?? 0) >= 0

  return (
    <div className="flex-1 flex flex-col min-h-0 px-4 pb-4 pt-3 gap-4 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Nascidos Vivos {cidade ? `— ${cidade}` : '— Ceará'}</h2>
          <p className="text-base text-slate-400">Fonte: Sistema de Informações sobre Nascidos Vivos (SINASC)</p>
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
        <div className="flex-1 flex flex-col gap-4 min-h-0">
          {/* KPI card */}
          <div className="rounded-2xl p-5 shrink-0" style={{ background: COR_ROXO }}>
            <div className="flex items-center justify-between">
              <p className="text-[16px] font-bold text-white/80 uppercase tracking-widest">
                Nascidos Vivos ({data.anoRecente ?? '—'})
              </p>
              <Baby className="w-5 h-5 text-white/40" />
            </div>
            <div className="flex items-end gap-8 mt-3">
              <div>
                <p className="text-4xl font-bold text-white leading-none">{fmtMil(data.totalRecente)}</p>
                <p className="text-[15px] text-white/80 mt-1.5 uppercase tracking-wide">Registros no ano</p>
              </div>
              <div className="flex items-center gap-1.5 pb-1">
                {variacaoPos ? <TrendingUp className="w-5 h-5 text-emerald-200" /> : <TrendingDown className="w-5 h-5 text-rose-200" />}
                <span className="text-2xl font-bold text-white leading-none">
                  {variacaoPos ? '+' : ''}{data.variacao.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
                </span>
                <span className="text-[14px] text-white/70 ml-1">vs. ano anterior</span>
              </div>
            </div>
          </div>

          {/* Gráfico por ano */}
          <div className="flex-1 bg-card border border-border rounded-2xl p-4 flex flex-col min-h-[260px]">
            <div className="flex items-center justify-between mb-3">
              <p className="text-base font-bold text-slate-700 uppercase tracking-wide">Nascidos Vivos | Por Ano</p>
              <p className="text-[16px] text-slate-400">Fonte: SINASC</p>
            </div>
            <div className="flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.porAno} margin={{ top: 24, right: 40, left: 10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gradNascidosCE" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COR_ROXO} stopOpacity={0.7} />
                      <stop offset="95%" stopColor={COR_ROXO} stopOpacity={0.1} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="ano" tick={{ fontSize: 15, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 14, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    width={56}
                    tickFormatter={(v) => fmtMil(Number(v))}
                  />
                  <Tooltip
                    formatter={(v: number) => [fmtMil(v), 'Nascidos vivos']}
                    contentStyle={{ fontSize: 15, borderRadius: 8, border: '1px solid #e2e8f0' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke={COR_ROXO}
                    strokeWidth={2}
                    fill="url(#gradNascidosCE)"
                    dot={{ fill: COR_ROXO, r: 5, strokeWidth: 2, stroke: '#fff' }}
                    label={(props: { x?: number; y?: number; value?: number }) => {
                      const { x = 0, y = 0, value = 0 } = props
                      return (
                        <text x={x} y={y - 12} textAnchor="middle" fill="#1e293b" fontSize={14} fontWeight={600}>
                          {fmtMil(value)}
                        </text>
                      )
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Gráfico por cidade — oculto ao filtrar por cidade específica */}
          {!cidade && (
          <div className="flex-1 bg-card border border-border rounded-2xl p-4 flex flex-col min-h-[300px]">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-bold text-slate-700 uppercase tracking-wide">
                Nascidos Vivos ({data.anoRecente ?? '—'}) | Por Cidade
              </p>
              <p className="text-[13px] text-slate-400">Fonte: SINASC</p>
            </div>
            <div className="flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={data.porCidade}
                  margin={{ top: 0, right: 110, left: 130, bottom: 0 }}
                  barSize={18}
                >
                  <XAxis type="number" hide domain={[0, maxTotal * 1.12]} />
                  <YAxis type="category" dataKey="cidade" tick={{ fontSize: 15, fill: '#475569' }} axisLine={false} tickLine={false} width={125} />
                  <Bar dataKey="total" radius={[0, 3, 3, 0]}>
                    {data.porCidade.map((entry, i) => (
                      <Cell key={i} fill={entry.total === maxTotal ? COR_AZUL : '#7ba7d4'} />
                    ))}
                    <LabelList
                      content={(props) => {
                        const { x = 0, y = 0, width = 0, value = 0 } = props as { x: number; y: number; width: number; value: number }
                        return (
                          <text x={x + width + 8} y={y + 13} fill="#1e293b" fontSize={14} fontWeight={600}>
                            {fmtMil(value)}
                          </text>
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
      )}
    </div>
  )
}
