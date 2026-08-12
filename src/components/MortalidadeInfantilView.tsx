'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  LabelList,
  Cell,
} from 'recharts'
import { RefreshCw } from 'lucide-react'
import PiauiMap from './PiauiMap'

type Grupo = 'Infantil' | 'Neonatal' | 'Pós-neonatal'

interface Metrics {
  grupo: Grupo
  anoRecente: number
  taxaTotais: number
  taxaEvitaveis: number
  porAno: { ano: number; taxaTotais: number; taxaEvitaveis: number; obitosTotais: number; obitosEvitaveis: number }[]
  porCidade: { cidade: string; taxaTotais: number; taxaEvitaveis: number; obitosTotais: number; obitosEvitaveis: number }[]
}

const GRUPOS: Grupo[] = ['Infantil', 'Neonatal', 'Pós-neonatal']
const COR_TOTAIS = '#E86F3A'
const COR_EVITAVEIS = '#1B3A6B'

function fmt(n: number) {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
}

function AnoLabel(props: { x?: number; y?: number; width?: number; value?: number; obitos?: number; color?: string; offsetY?: number }) {
  const { x = 0, y = 0, width = 0, value = 0, obitos = 0, color = '#000', offsetY = 0 } = props
  return (
    <text x={x + width / 2} y={y - 8 + offsetY} textAnchor="middle" fontSize={13} fontWeight={600} fill={color}>
      {fmt(value)}/1mil
      <tspan x={x + width / 2} dy={13} fontWeight={400} fill="#64748b" fontSize={13}>
        {obitos} óbitos
      </tspan>
    </text>
  )
}

export default function MortalidadeInfantilView({ cidade, onSelectCity }: { cidade: string | null; onSelectCity?: (nome: string) => void }) {
  const [grupo, setGrupo] = useState<Grupo>('Infantil')
  const [data, setData] = useState<Metrics | null>(null)
  const [loading, setLoading] = useState(true)

  /* Guarda contra respostas obsoletas: a consulta estadual é muito mais lenta que a
     municipal; sem isso a resposta do estado chega depois e sobrescreve a da cidade. */
  const dataSeq = useRef(0)

  const fetchData = useCallback(async (g: Grupo) => {
    const seq = ++dataSeq.current
    setLoading(true)
    try {
      const params = new URLSearchParams({ grupo: g })
      if (cidade) params.set('cidade', cidade)
      const res = await fetch(`/api/mortalidade-infantil-metrics?${params}`)
      const json = res.ok ? await res.json() : null
      if (seq !== dataSeq.current) return
      if (json) setData(json)
    } finally {
      if (seq === dataSeq.current) setLoading(false)
    }
  }, [cidade])

  useEffect(() => { fetchData(grupo) }, [grupo, fetchData])

  const handleGrupo = (g: Grupo) => {
    setGrupo(g)
  }

  const maxTaxa = data && data.porCidade.length ? Math.max(...data.porCidade.map((c) => c.taxaTotais)) : 100

  return (
    <div className="flex-1 flex flex-col min-h-0 px-4 pb-4 pt-3 gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-800">Mortalidade Infantil</h2>
          <p className="text-sm text-slate-400">Fonte: Sistema de Informações sobre Mortalidade (SIM)</p>
        </div>
        <button
          onClick={() => fetchData(grupo)}
          disabled={loading}
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 px-3 py-1.5 rounded-lg hover:bg-surface border border-border transition-all disabled:opacity-50"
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
        <div className="flex-1 flex items-center justify-center text-sm text-slate-400">Erro ao carregar dados</div>
      ) : (
        <div className="flex-1 grid grid-cols-[300px_1fr] gap-4 min-h-0">
          {/* Coluna esquerda */}
          <div className="flex flex-col gap-4">
            {/* KPI card */}
            <div className="rounded-2xl p-5" style={{ background: '#1B5E42' }}>
              <p className="text-[13px] font-bold text-emerald-200 uppercase tracking-widest mb-4">
                Dados de Mortalidade Infantil ({data.anoRecente})
              </p>
              <div className="flex gap-6">
                <div>
                  <p className="text-4xl font-bold text-white leading-none">{fmt(data.taxaTotais)}</p>
                  <p className="text-[14px] text-emerald-200 mt-1.5 uppercase tracking-wide">Óbitos Totais</p>
                </div>
                <div>
                  <p className="text-4xl font-bold text-white leading-none">{fmt(data.taxaEvitaveis)}</p>
                  <p className="text-[14px] text-emerald-200 mt-1.5 uppercase tracking-wide">Causas Evitáveis</p>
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
            {/* Grupo etário selector */}
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-bold text-slate-400 uppercase tracking-widest mr-2">Grupo Etário</span>
              {GRUPOS.map((g) => (
                <button
                  key={g}
                  onClick={() => handleGrupo(g)}
                  className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all border ${
                    grupo === g
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-white text-slate-500 border-border hover:border-slate-400'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            {/* Gráfico por ano */}
            <div className="flex-1 bg-card border border-border rounded-2xl p-4 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-bold text-slate-700 uppercase tracking-wide">Taxa de Mortalidade Infantil | Por Ano</p>
                <p className="text-[13px] text-slate-400">Fonte: Sistema de Informações sobre Mortalidade (SIM)</p>
              </div>
              <div className="flex items-center gap-4 mb-2">
                <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: COR_TOTAIS }} /><span className="text-[14px] text-slate-500">Óbitos totais</span></div>
                <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: COR_EVITAVEIS }} /><span className="text-[14px] text-slate-500">Causas evitáveis</span></div>
              </div>
              <div className="flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.porAno} margin={{ top: 56, right: 16, left: -10, bottom: 0 }} barGap={4} barCategoryGap="30%">
                    <XAxis dataKey="ano" tick={{ fontSize: 14, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 14, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(v: number, name: string) => [`${fmt(v)}/1mil`, name === 'taxaTotais' ? 'Óbitos totais' : 'Causas evitáveis']}
                      contentStyle={{ fontSize: 15, borderRadius: 8, border: '1px solid #e2e8f0' }}
                    />
                    <Bar dataKey="taxaTotais" fill={COR_TOTAIS} radius={[3, 3, 0, 0]}>
                      <LabelList
                        content={(props) => {
                          const { x = 0, y = 0, width = 0, index = 0 } = props as { x: number; y: number; width: number; index: number }
                          const d = data.porAno[index]
                          if (!d) return null
                          const cx = x + width / 2
                          return (
                            <g>
                              <text x={cx} y={y - 30} textAnchor="middle" fontSize={13} fontWeight={600} fill={COR_TOTAIS}>
                                {fmt(d.taxaTotais)}/1mil
                                <tspan x={cx} dy={13} fontWeight={400} fill="#94a3b8" fontSize={13}>{d.obitosTotais} óbitos</tspan>
                              </text>
                              <text x={cx} y={y - 4} textAnchor="middle" fontSize={13} fontWeight={600} fill={COR_EVITAVEIS}>
                                {fmt(d.taxaEvitaveis)}/1mil
                                <tspan x={cx} dy={13} fontWeight={400} fill="#94a3b8" fontSize={13}>{d.obitosEvitaveis} óbitos</tspan>
                              </text>
                            </g>
                          )
                        }}
                      />
                    </Bar>
                    <Bar dataKey="taxaEvitaveis" fill={COR_EVITAVEIS} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Gráfico por cidade — oculto ao filtrar por cidade específica */}
            {!cidade && (
            <div className="flex-1 bg-card border border-border rounded-2xl p-4 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-bold text-slate-700 uppercase tracking-wide">
                  Taxa de Mortalidade Infantil ({data.anoRecente}) | Por Cidade
                </p>
                <p className="text-[13px] text-slate-400">Fonte: Sistema de Informações sobre Mortalidade (SIM)</p>
              </div>
              <div className="flex items-center gap-4 mb-2">
                <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: COR_TOTAIS }} /><span className="text-[14px] text-slate-500">Óbitos totais</span></div>
                <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: COR_EVITAVEIS }} /><span className="text-[14px] text-slate-500">Causas evitáveis</span></div>
              </div>
              <div className="flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={data.porCidade}
                    margin={{ top: 0, right: 160, left: 90, bottom: 0 }}
                    barSize={12}
                    barGap={2}
                  >
                    <XAxis type="number" hide domain={[0, maxTaxa * 1.1]} />
                    <YAxis type="category" dataKey="cidade" tick={{ fontSize: 14, fill: '#475569' }} axisLine={false} tickLine={false} width={85} />
                    <Bar dataKey="taxaTotais" fill={COR_TOTAIS} radius={[0, 3, 3, 0]}>
                      <LabelList
                        content={(props) => {
                          const { x = 0, y = 0, width = 0, value = 0, index = 0 } = props as { x: number; y: number; width: number; value: number; index: number }
                          const d = data.porCidade[index]
                          return (
                            <text x={x + width + 6} y={y + 9} fill={COR_TOTAIS} fontSize={14} fontWeight={600}>
                              {fmt(value)}/1mil
                              <tspan fill="#64748b" fontWeight={400}> {d?.obitosTotais} óbitos</tspan>
                            </text>
                          )
                        }}
                      />
                    </Bar>
                    <Bar dataKey="taxaEvitaveis" fill={COR_EVITAVEIS} radius={[0, 3, 3, 0]}>
                      <LabelList
                        content={(props) => {
                          const { x = 0, y = 0, width = 0, value = 0, index = 0 } = props as { x: number; y: number; width: number; value: number; index: number }
                          const d = data.porCidade[index]
                          return (
                            <text x={x + width + 6} y={y + 9} fill={COR_EVITAVEIS} fontSize={14} fontWeight={600}>
                              {fmt(value)}/1mil
                              <tspan fill="#64748b" fontWeight={400}> {d?.obitosEvitaveis} óbitos</tspan>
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
        </div>
      )}
    </div>
  )
}
