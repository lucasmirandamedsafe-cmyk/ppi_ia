'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine,
} from 'recharts'
import { RefreshCw, ChevronDown } from 'lucide-react'
import PiauiMap from './PiauiMap'

interface Metrics {
  anoRecente: number
  vacinas: Record<string, number>
  trend: { ano: number; cobertura: number }[]
}

const COR_VERDE = '#1B7A4B'
const COR_LARANJA = '#E86F3A'
const THRESHOLD = 80

const GRUPOS_VACINA: { titulo: string; chaves: string[] }[] = [
  {
    titulo: 'Ao Nascer',
    chaves: ['BCG', 'Hepatite B (< 30 Dias)', 'Hepatite B (<30 Dias)', 'Hepatite B (30 Dias)'],
  },
  {
    titulo: 'Menores de 1 Ano de Idade',
    chaves: [
      'Pneumo 10', 'Polio Injetável (VIP)', 'Polio Oral Bivalente', 'Febre Amarela',
      'Rotavírus', 'Rotavirus', 'Penta (DTP/HepB/Hib)', 'Pentavalente', 'Meningo C',
      'DTP', 'Poliomielite',
    ],
  },
  {
    titulo: '1 Ano de Idade',
    chaves: [
      'Varicela', 'Hepatite A Infantil', 'Tríplice Viral', 'Triplice Viral',
      'Pneumo 10 (1° Reforço)', 'Pneumo 10 (1o Reforço)',
      'DTP (1° Reforço)', 'Meningo C (Reforço)',
    ],
  },
]

function classificarVacinas(vacinas: Record<string, number>) {
  const grupos: { titulo: string; items: [string, number][] }[] = GRUPOS_VACINA.map((g) => ({ titulo: g.titulo, items: [] }))
  const usadas = new Set<string>()

  for (const grupo of grupos) {
    const def = GRUPOS_VACINA.find((g) => g.titulo === grupo.titulo)!
    for (const [nome, pct] of Object.entries(vacinas)) {
      if (usadas.has(nome)) continue
      const match = def.chaves.some((chave) => nome.toLowerCase().includes(chave.toLowerCase()))
      if (match) {
        grupo.items.push([nome, pct])
        usadas.add(nome)
      }
    }
    grupo.items.sort(([a], [b]) => a.localeCompare(b))
  }

  const restantes = Object.entries(vacinas).filter(([nome]) => !usadas.has(nome)).sort(([a], [b]) => a.localeCompare(b))
  if (restantes.length) grupos.push({ titulo: 'Outras Vacinas', items: restantes })

  return grupos.filter((g) => g.items.length > 0)
}

function corCard(pct: number) {
  return pct >= THRESHOLD ? COR_VERDE : COR_LARANJA
}

function fmtPct(n: number) {
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
}

function VacinaCard({ label, pct }: { label: string; pct: number | undefined }) {
  const cor = corCard(pct ?? 0)
  return (
    <div
      className="rounded-xl p-4 flex flex-col justify-between min-h-[90px] cursor-default"
      style={{ background: cor }}
    >
      <p className="text-[15px] text-white/80 font-medium leading-snug">{label}</p>
      <p className="text-2xl font-bold text-white mt-2">{pct !== undefined ? fmtPct(pct) : '—'}</p>
    </div>
  )
}

export default function CoberturaVacinalView({ cidade, onSelectCity }: { cidade: string | null; onSelectCity?: (nome: string) => void }) {
  const [data, setData] = useState<Metrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [vacina, setVacina] = useState('')
  const [dropOpen, setDropOpen] = useState(false)

  /* Guarda contra respostas obsoletas: a consulta estadual é muito mais lenta que a
     municipal; sem isso a resposta do estado chega depois e sobrescreve a da cidade. */
  const dataSeq = useRef(0)

  const fetchData = useCallback(async (v: string) => {
    const seq = ++dataSeq.current
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (v) params.set('vacina', v)
      if (cidade) params.set('cidade', cidade)
      const res = await fetch(`/api/cobertura-vacinal-metrics?${params}`)
      const json = res.ok ? await res.json() : null
      if (seq !== dataSeq.current) return
      if (json) {
        setData(json)
        // Inicializa a vacina selecionada com a primeira do banco se ainda não definida
        if (!v) {
          const primeira = Object.keys(json.vacinas ?? {}).sort()[0]
          if (primeira) setVacina(primeira)
        }
      }
    } finally {
      if (seq === dataSeq.current) setLoading(false)
    }
  }, [cidade])

  useEffect(() => { fetchData(vacina) }, [vacina, fetchData])

  const handleVacina = (v: string) => {
    setVacina(v)
    setDropOpen(false)
  }

  const yMin = data ? Math.floor(Math.min(...data.trend.map((d) => d.cobertura)) / 5) * 5 - 5 : 75
  const yMax = data ? Math.ceil(Math.max(...data.trend.map((d) => d.cobertura)) / 5) * 5 + 5 : 110

  return (
    <div className="flex-1 flex flex-col min-h-0 px-4 pb-4 pt-3 gap-4 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Cobertura Vacinal</h2>
          <p className="text-base text-slate-400">Fonte: Rede Nacional de Dados em Saúde (RNDS)</p>
        </div>
        <button
          onClick={() => fetchData(vacina)}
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
          {/* Mapa do Piauí */}
          <div className="rounded-2xl bg-white border border-border overflow-hidden">
            <PiauiMap selectedCity={cidade ?? undefined} onSelectCity={onSelectCity} />
          </div>

          {/* Conteúdo principal */}
          <div className="overflow-y-auto flex flex-col gap-5">
          {/* Quadro de Cobertura Vacinal por grupo */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <p className="text-[15px] font-bold text-slate-700 uppercase tracking-wider">
                Quadro de Cobertura Vacinal | {data.anoRecente}
              </p>
              <p className="text-[16px] text-slate-400">Fonte: Rede Nacional de Dados em Saúde (RNDS)</p>
            </div>
            {classificarVacinas(data.vacinas).map((grupo) => (
              <div key={grupo.titulo}>
                <p className="text-[13px] font-bold text-slate-500 uppercase tracking-widest mb-2 border-b border-border pb-1">
                  {grupo.titulo}
                </p>
                <div className={`grid gap-2 ${grupo.items.length <= 2 ? 'grid-cols-2' : 'grid-cols-4'}`}>
                  {grupo.items.map(([v, pct]) => (
                    <VacinaCard key={v} label={v} pct={pct} />
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Selector de vacina para o gráfico de trend */}
          <div>
            <p className="text-[15px] font-bold text-slate-600 uppercase tracking-wider mb-2">Selecionar Vacina para Evolução Anual</p>
            <div className="relative w-72">
              <button
                onClick={() => setDropOpen((v) => !v)}
                className="w-full flex items-center justify-between px-4 py-2 border border-border rounded-xl text-base text-slate-700 bg-white hover:bg-surface transition-all"
              >
                <span className="truncate">{vacina}</span>
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ml-2 ${dropOpen ? 'rotate-180' : ''}`} />
              </button>
              {dropOpen && (
                <div className="absolute z-10 mt-1 w-full bg-white border border-border rounded-xl shadow-lg max-h-56 overflow-y-auto">
                  {Object.keys(data.vacinas).sort().map((v) => (
                    <button
                      key={v}
                      onClick={() => handleVacina(v)}
                      className={`w-full text-left px-4 py-2 text-base hover:bg-surface transition-colors ${v === vacina ? 'font-semibold text-accent' : 'text-slate-600'}`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Gráfico trend */}
          <div className="bg-card border border-border rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-base font-bold text-slate-700 uppercase tracking-wide">Cobertura Vacinal Anual | Por Vacina</p>
              <p className="text-[16px] text-slate-400">Fonte: Rede Nacional de Dados em Saúde (RNDS)</p>
            </div>
            <div style={{ height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.trend} margin={{ top: 24, right: 80, left: 10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gradVacina" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COR_LARANJA} stopOpacity={0.7} />
                      <stop offset="95%" stopColor={COR_LARANJA} stopOpacity={0.1} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="ano" tick={{ fontSize: 15, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis
                    domain={[yMin, yMax]}
                    tick={{ fontSize: 15, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                    width={42}
                  />
                  <ReferenceLine y={95} stroke="#94a3b8" strokeDasharray="4 2" label={{ value: '95%', position: 'insideTopLeft', fontSize: 16, fill: '#94a3b8' }} />
                  <Tooltip formatter={(v: number) => [fmtPct(v), vacina]} contentStyle={{ fontSize: 15, borderRadius: 8, border: '1px solid #e2e8f0' }} />
                  <Area
                    type="monotone"
                    dataKey="cobertura"
                    stroke={COR_LARANJA}
                    strokeWidth={2}
                    strokeDasharray="5 3"
                    fill="url(#gradVacina)"
                    dot={{ fill: COR_LARANJA, r: 5, strokeWidth: 2, stroke: '#fff' }}
                    label={(props: { x?: number; y?: number; value?: number; index?: number }) => {
                      const { x = 0, y = 0, value = 0, index = 0 } = props
                      const isFirst = index === 0
                      const isLast = index === data.trend.length - 1
                      const isMax = value === Math.max(...data.trend.map((d) => d.cobertura))
                      if (!isFirst && !isLast && !isMax) return <g />
                      return (
                        <g>
                          <text x={x} y={y - 12} textAnchor="middle" fill="#1e293b" fontSize={15} fontWeight={600}>{fmtPct(value)}</text>
                          <text x={x} y={y - 0} textAnchor="middle" fill="#64748b" fontSize={16}>{vacina}</text>
                        </g>
                      )
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
        </div>
      )}
    </div>
  )
}
