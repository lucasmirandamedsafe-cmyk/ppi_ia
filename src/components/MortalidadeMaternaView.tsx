'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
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
  LineChart,
  Line,
  CartesianGrid,
  Legend,
} from 'recharts'
import { RefreshCw, FileText, BookOpen, Presentation } from 'lucide-react'
import PiauiMap from './PiauiMap'
import RelatorioIAModal from './RelatorioIAModal'

interface MatPorCausa {
  total: number; diretas: number; aborto: number; hemorragia: number;
  hipertensao: number; infeccao: number; indiretas: number;
  aids: number; circulatorio: number; naoEspecificadas: number;
}

interface Metrics {
  anoRecente: number
  obitos: number
  taxa: number
  porAno: { ano: number; taxa: number; obitos: number }[]
  porCidade: { cidade: string; taxa: number; obitos: number }[]
  porCausa: MatPorCausa | null
  porCausaPorAno: { ano: number; diretas: number; indiretas: number; total: number }[]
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

/* ── Óbitos Maternos 2026 — casos em acompanhamento ─────────────────────── */
interface ObitoRow {
  ordem: number
  idade: string
  municipio: string
  causa: string
  status: string
}

function ObitosMaternos2026() {
  const [rows, setRows] = useState<ObitoRow[] | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    fetch('/api/obitos-maternos-2026')
      .then(r => r.ok ? r.json() : null)
      .then(d => setRows(d?.rows?.map((r: Record<string, unknown>) => ({
        ordem: Number(r.ORDEM),
        idade: String(r.IDADE ?? ''),
        municipio: String(r['MUNICIPIO-R'] ?? ''),
        causa: String(r['SCB_DO_SIM/ORIGINAL'] ?? ''),
        status: String(r['STATUS_DA_INVEST.'] ?? '—'),
      })) ?? null))
      .catch(() => setRows(null))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="rounded-2xl bg-card border border-border p-4 flex items-center justify-center"><div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" /></div>
  if (!rows?.length) return null

  return (
    <div className="rounded-2xl bg-card border border-border p-4 flex flex-col">
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-bold text-slate-700 uppercase tracking-wide">
          Óbitos Maternos em Acompanhamento (2026)
        </p>
      </div>
      <p className="text-[13px] text-slate-400 mb-3">
        Casos de óbito materno registrados no SIM em 2026 — {rows.length} no total
      </p>
      <div className="overflow-auto max-h-[360px]">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="text-xs font-bold text-white uppercase tracking-wider" style={{ background: '#1B5E42' }}>
              <th className="p-2.5 w-10">#</th>
              <th className="p-2.5">Idade</th>
              <th className="p-2.5">Município</th>
              <th className="p-2.5">Causa (CID)</th>
              <th className="p-2.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.ordem} className="border-b border-border/50 hover:bg-slate-50">
                <td className="p-2.5 font-medium text-slate-500">{row.ordem}</td>
                <td className="p-2.5 font-medium">{row.idade}</td>
                <td className="p-2.5">{row.municipio}</td>
                <td className="p-2.5 max-w-[300px] truncate" title={row.causa}>{row.causa}</td>
                <td className="p-2.5">
                  <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${
                    row.status === 'Não Invest.' ? 'bg-red-50 text-red-600'
                    : row.status.startsWith('Invest.') ? 'bg-yellow-50 text-yellow-700'
                    : row.status === 'MIF' ? 'bg-orange-50 text-orange-700'
                    : row.status === '—' ? 'bg-slate-100 text-slate-500'
                    : 'bg-green-50 text-green-700'
                  }`}>
                    {row.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-slate-400 mt-2">Fonte: SIM/DATASUS — Casos notificados até a data de geração</p>
    </div>
  )
}

export default function MortalidadeMaternaView({ cidade, onSelectCity }: { cidade: string | null; onSelectCity?: (nome: string) => void }) {
  const [data, setData] = useState<Metrics | null>(null)
  const [loading, setLoading] = useState(true)

  /* Guarda contra respostas obsoletas: a consulta estadual é muito mais lenta que a
     municipal; sem isso a resposta do estado chega depois e sobrescreve a da cidade. */
  const dataSeq = useRef(0)

  /* ── Relatório PDF (só mortalidade materna) ── */
  const [relOpen, setRelOpen] = useState(false)
  const [relLoading, setRelLoading] = useState(false)
  const [relHtml, setRelHtml] = useState<string | null>(null)
  const [relError, setRelError] = useState<string | null>(null)

  const [relTitulo, setRelTitulo] = useState('Piauí (Estado)')

  const gerarRelatorio = useCallback(async () => {
    setRelOpen(true); setRelLoading(true); setRelHtml(null); setRelError(null)
    setRelTitulo(cidade ?? 'Piauí (Estado)')
    try {
      const url = cidade
        ? `/api/gerar-relatorio-materna?cidade=${encodeURIComponent(cidade)}`
        : '/api/gerar-relatorio-materna'
      const res = await fetch(url)
      const d = await res.json()
      if (res.ok && d.html) setRelHtml(d.html)
      else setRelError(d.error ?? 'Não foi possível gerar o relatório')
    } catch {
      setRelError('Falha de conexão ao gerar o relatório')
    } finally {
      setRelLoading(false)
    }
  }, [cidade])

  const gerarRevista = useCallback(async () => {
    setRelOpen(true); setRelLoading(true); setRelHtml(null); setRelError(null)
    setRelTitulo('Revista · Alerta 2026')
    try {
      const res = await fetch('/api/gerar-revista-materna')
      const d = await res.json()
      if (res.ok && d.html) setRelHtml(d.html)
      else setRelError(d.error ?? 'Não foi possível gerar a revista')
    } catch {
      setRelError('Falha de conexão ao gerar a revista')
    } finally {
      setRelLoading(false)
    }
  }, [])

  /* ── Apresentação .pptx (Revista Alerta 2026) ── */
  const [pptLoading, setPptLoading] = useState(false)

  const gerarApresentacao = useCallback(async () => {
    setPptLoading(true)
    try {
      const res = await fetch('/api/gerar-revista-materna-pptx')
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error ?? 'Erro ao gerar apresentação')
      }
      const blob = await res.blob()
      const disp = res.headers.get('Content-Disposition') ?? ''
      const fname = /filename="?([^"]+)"?/.exec(disp)?.[1] ?? 'apresentacao-alerta-2026.pptx'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = fname
      document.body.appendChild(a); a.click(); a.remove()
      URL.revokeObjectURL(url)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Erro ao gerar apresentação')
    } finally {
      setPptLoading(false)
    }
  }, [])

  const fetchData = useCallback(async () => {
    const seq = ++dataSeq.current
    setLoading(true)
    try {
      const url = cidade
        ? `/api/mortalidade-materna-metrics?cidade=${encodeURIComponent(cidade)}`
        : '/api/mortalidade-materna-metrics'
      const res = await fetch(url)
      const json = res.ok ? await res.json() : null
      if (seq !== dataSeq.current) return
      if (json) setData(json)
    } finally {
      if (seq === dataSeq.current) setLoading(false)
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
        <div className="flex items-center gap-2">
          <button
            onClick={gerarRevista}
            disabled={loading || relLoading}
            className="flex items-center gap-1.5 text-base text-white px-3 py-1.5 rounded-lg transition-all disabled:opacity-50"
            style={{ background: '#0E9DB8' }}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Revista Alerta 2026
          </button>
          <button
            onClick={gerarApresentacao}
            disabled={loading || relLoading || pptLoading}
            className="flex items-center gap-1.5 text-base text-white px-3 py-1.5 rounded-lg transition-all disabled:opacity-50"
            style={{ background: '#9d4cb3' }}
            title="Gerar apresentação (.pptx) do Alerta 2026 — design da apresentação, dados da revista"
          >
            <Presentation className={`w-3.5 h-3.5 ${pptLoading ? 'animate-pulse' : ''}`} />
            {pptLoading ? 'Gerando…' : 'Apresentação Alerta 2026'}
          </button>
          <button
            onClick={gerarRelatorio}
            disabled={loading || relLoading}
            className="flex items-center gap-1.5 text-base text-white px-3 py-1.5 rounded-lg transition-all disabled:opacity-50"
            style={{ background: '#1B3A6B' }}
          >
            <FileText className="w-3.5 h-3.5" />
            Relatório PDF
          </button>
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-1.5 text-base text-slate-500 hover:text-slate-700 px-3 py-1.5 rounded-lg hover:bg-surface border border-border transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      <RelatorioIAModal
        open={relOpen}
        loading={relLoading}
        html={relHtml}
        municipio={relTitulo}
        error={relError}
        onClose={() => setRelOpen(false)}
      />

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

            {/* Causas de Óbito Materno */}
            {data.porCausa && (
            <div className="flex-1 bg-card border border-border rounded-2xl p-4 flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-bold text-slate-700 uppercase tracking-wide">
                  Causas de Óbito Materno
                </p>
                <p className="text-[13px] text-slate-400">Maternos declarados ({data.anoRecente}): {data.porCausa.total}</p>
              </div>

              {/* a) Evolução — Causas Diretas vs Indiretas */}
              {data.porCausaPorAno?.length > 0 && (
                <div className="mb-4">
                  <p className="text-[13px] font-semibold text-slate-500 uppercase tracking-wide mb-2">
                    Evolução — Causas Diretas vs Indiretas
                  </p>
                  <div style={{ width: '100%', height: 160 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.porCausaPorAno} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="gradDiretas" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#e8853c" stopOpacity={0.7} />
                            <stop offset="95%" stopColor="#e8853c" stopOpacity={0.1} />
                          </linearGradient>
                          <linearGradient id="gradIndiretas" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#1B5E42" stopOpacity={0.6} />
                            <stop offset="95%" stopColor="#1B5E42" stopOpacity={0.1} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis dataKey="ano" tick={{ fontSize: 13, fill: '#64748b' }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 13, fill: '#64748b' }} axisLine={false} tickLine={false} width={28} />
                        <Tooltip contentStyle={{ fontSize: 13, borderRadius: 8, border: '1px solid #e2e8f0' }} />
                        <Legend wrapperStyle={{ fontSize: 13 }} />
                        <Area type="monotone" dataKey="diretas" name="Diretas" stroke="#e8853c" strokeWidth={2} fill="url(#gradDiretas)" />
                        <Area type="monotone" dataKey="indiretas" name="Indiretas" stroke="#1B5E42" strokeWidth={2} fill="url(#gradIndiretas)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* b) Detalhamento do ano mais recente */}
              <p className="text-[13px] font-semibold text-slate-500 uppercase tracking-wide mb-2">
                Detalhamento ({data.anoRecente})
              </p>
              <div className="flex-1 overflow-auto">
                {(() => {
                  const c = data.porCausa
                  const max = Math.max(c.diretas, c.indiretas, c.naoEspecificadas, 1)
                  const Row = ({ label, value, color, sub = false }: { label: string; value: number; color: string; sub?: boolean }) => (
                    <div className={`flex flex-col gap-0.5 ${sub ? 'pl-5' : ''}`}>
                      <div className="flex items-center justify-between">
                        <span style={{ fontSize: sub ? 14 : 15, color: sub ? '#64748b' : '#334155', fontWeight: sub ? 400 : 600 }}>
                          {label}
                        </span>
                        <span style={{ fontSize: sub ? 14 : 15, fontWeight: 700, color: '#1e293b' }}>{value}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${(value / max) * 100}%`, background: color }} />
                      </div>
                    </div>
                  )
                  return (
                    <div className="flex flex-col gap-2.5">
                      <Row label="Causas diretas" value={c.diretas} color="#1B5E42" />
                      <Row label="Aborto" value={c.aborto} color="#3b8a66" sub />
                      <Row label="Hemorragia" value={c.hemorragia} color="#3b8a66" sub />
                      <Row label="Hipertensão" value={c.hipertensao} color="#3b8a66" sub />
                      <Row label="Infecção" value={c.infeccao} color="#3b8a66" sub />
                      <Row label="Causas indiretas" value={c.indiretas} color="#7ba7d4" />
                      <Row label="Aparelho circulatório" value={c.circulatorio} color="#a7c6e3" sub />
                      <Row label="Não especificadas" value={c.naoEspecificadas} color="#e8a87c" />
                    </div>
                  )
                })()}
              </div>
            </div>
            )}

            {/* Óbitos Maternos 2026 — casos em acompanhamento */}
            <ObitosMaternos2026 />
          </div>
        </div>
      )}
    </div>
  )
}
