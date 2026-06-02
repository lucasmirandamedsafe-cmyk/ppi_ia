'use client'

import { useState } from 'react'
import { Lightbulb, Code2, Table2, ChevronDown, ChevronUp, Sparkles, ArrowRight, BarChart3 } from 'lucide-react'
import dynamic from 'next/dynamic'
import type { AnalysisResponse, ChartConfig } from '@/types'

const ChartWrapper = dynamic(() => import('./ChartWrapper'), { ssr: false })

interface Props {
  analysis: AnalysisResponse
  question: string
  existingPages?: number[]
  onFollowup: (q: string) => void
  onSaveChart: (title: string, config: ChartConfig, data: Record<string, unknown>[], question: string, insights: string[], page: number) => Promise<void>
}

function cellValue(v: unknown): string {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

const DATE_SPLIT_EXCLUDE = new Set(['mes', 'ano', 'month', 'year'])

function findGroupColumn(data: Record<string, unknown>[], xKey: string): string | null {
  if (!data.length) return null
  const xVals = data.map((r) => r[xKey])
  if (new Set(xVals).size === xVals.length) return null
  const cols = Object.keys(data[0])
  return cols.find((col) => {
    if (col === xKey) return false
    if (DATE_SPLIT_EXCLUDE.has(col)) return false
    const vals = data.map((r) => r[col])
    const unique = new Set(vals)
    const isNumeric = [...unique].every(
      (v) => typeof v === 'number' || typeof v === 'bigint' ||
             (typeof v === 'string' && v !== '' && !isNaN(Number(v))),
    )
    return !isNumeric && unique.size >= 2 && unique.size <= 25
  }) ?? null
}

function splitByColumn(
  data: Record<string, unknown>[],
  col: string,
): { label: string; data: Record<string, unknown>[] }[] {
  const groups = [...new Set(data.map((r) => String(r[col])))]
  return groups.map((g) => ({ label: g, data: data.filter((r) => String(r[col]) === g) }))
}

function DataTable({ data, rowCount }: { data: Record<string, unknown>[]; rowCount: number }) {
  if (!data.length) return null
  const cols = Object.keys(data[0])
  const rows = data.slice(0, 50)
  return (
    <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
      <div className="overflow-x-auto max-h-72">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              {cols.map((col) => (
                <th key={col} className="text-left text-slate-500 font-semibold px-4 py-2.5 whitespace-nowrap uppercase tracking-wider text-[10px]">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, i) => (
              <tr key={i} className="hover:bg-slate-50/70 transition-colors">
                {cols.map((col) => (
                  <td key={col} className="px-4 py-2.5 text-slate-700 whitespace-nowrap max-w-[200px] truncate font-mono text-[11px]">
                    {cellValue(row[col])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rowCount > 50 && (
        <p className="text-[11px] text-slate-400 px-4 py-2.5 border-t border-slate-100 bg-slate-50">
          Mostrando 50 de {rowCount.toLocaleString('pt-BR')} registros
        </p>
      )}
    </div>
  )
}

const CHART_ACCENTS = [
  { border: '#1B3A6B', bg: 'rgba(27,58,107,0.04)', dot: '#1B3A6B' },
  { border: '#0891B2', bg: 'rgba(8,145,178,0.04)', dot: '#0891B2' },
  { border: '#7C3AED', bg: 'rgba(124,58,237,0.04)', dot: '#7C3AED' },
  { border: '#D97706', bg: 'rgba(217,119,6,0.04)',  dot: '#D97706' },
]

export default function AnalysisResult({ analysis, question, existingPages, onFollowup, onSaveChart }: Props) {
  const [showSql, setShowSql] = useState(false)
  const [showTable, setShowTable] = useState<number | null>(null)

  const { answer, insights, charts, followup, sql, data, rowCount } = analysis
  const sqlList  = Array.isArray(sql) ? sql : [sql]
  const totalRows = Array.isArray(rowCount) ? rowCount.reduce((a, b) => a + b, 0) : rowCount

  return (
    <div className="space-y-3" style={{ animation: 'step-in 0.4s cubic-bezier(0.22,1,0.36,1) both' }}>

      {/* ── ANSWER ────────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        {/* multi-color stripe */}
        <div className="h-[3px] flex">
          <div className="flex-1" style={{ background: '#1B3A6B' }} />
          <div className="flex-1" style={{ background: '#1B7A4B' }} />
          <div className="flex-1" style={{ background: '#D97706' }} />
          <div className="flex-1" style={{ background: '#7C3AED' }} />
          <div className="flex-1" style={{ background: '#EC4899' }} />
          <div className="flex-1" style={{ background: '#F97316' }} />
        </div>
        <div className="px-5 py-4">
          <div className="flex items-center gap-1.5 mb-3">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span className="text-[10px] font-bold tracking-[0.15em] uppercase text-emerald-700">Resposta</span>
            <span className="ml-auto text-[10px] text-slate-400 font-mono tabular-nums">
              {totalRows.toLocaleString('pt-BR')} {totalRows === 1 ? 'registro' : 'registros'}
              {sqlList.length > 1 && ` · ${sqlList.length} consultas`}
            </span>
          </div>
          <p className="text-slate-800 leading-relaxed text-[15px] font-[450]">{answer}</p>
        </div>
      </div>

      {/* ── CHARTS ─────────────────────────────────────────────────── */}
      {charts.length > 0 && (
        <div className="space-y-3">
          {charts.flatMap((chart, i) => {
            const dsIndex = chart.dataset ?? 0
            const ds = Array.isArray(data) ? data[dsIndex] ?? [] : data
            if (!ds.length || chart.type === 'none') return []

            const accent = CHART_ACCENTS[i % CHART_ACCENTS.length]
            const groupCol = findGroupColumn(ds, chart.x_key)

            if (groupCol) {
              const splits = splitByColumn(ds, groupCol)
              return splits.map((split) => (
                <div key={`${i}-${split.label}`}
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                  <div className="px-5 py-3 flex items-center gap-2 border-b border-slate-100"
                    style={{ background: accent.bg }}>
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: accent.dot }} />
                    <BarChart3 className="w-3.5 h-3.5" style={{ color: accent.dot }} />
                    <span className="text-[11px] font-semibold" style={{ color: accent.dot }}>
                      {split.label}
                    </span>
                  </div>
                  <div className="p-5 pt-4">
                    <ChartWrapper
                      config={{ ...chart, title: split.label }}
                      data={split.data}
                      question={question}
                      insights={insights}
                      existingPages={existingPages}
                      onSave={(title, cfg, d, page) => onSaveChart(title, cfg, d, question, insights, page)}
                    />
                  </div>
                </div>
              ))
            }

            return [(
              <div key={i}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="px-5 py-3 flex items-center gap-2 border-b border-slate-100"
                  style={{ background: accent.bg }}>
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: accent.dot }} />
                  <BarChart3 className="w-3.5 h-3.5" style={{ color: accent.dot }} />
                  <span className="text-[11px] font-semibold" style={{ color: accent.dot }}>
                    {chart.title || (charts.length > 1 ? `Visualização ${i + 1}` : 'Visualização')}
                  </span>
                </div>
                <div className="p-5 pt-4">
                  <ChartWrapper
                    config={chart}
                    data={ds}
                    question={question}
                    insights={insights}
                    existingPages={existingPages}
                    onSave={(title, cfg, d, page) => onSaveChart(title, cfg, d, question, insights, page)}
                  />
                </div>
              </div>
            )]
          })}
        </div>
      )}

      {/* ── INSIGHTS ───────────────────────────────────────────────── */}
      {insights.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-5 py-3 flex items-center gap-2 border-b border-slate-100 bg-amber-50/60">
            <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
            <span className="text-[10px] font-bold tracking-[0.15em] uppercase text-amber-700">Insights</span>
          </div>
          <div className="px-5 py-1 divide-y divide-slate-100">
            {insights.map((insight, i) => (
              <div key={i} className="flex gap-3.5 py-3.5">
                <span className="text-[11px] font-bold tabular-nums text-amber-500 shrink-0 mt-0.5 w-4">
                  {i + 1}.
                </span>
                <p className="text-[13.5px] text-slate-700 leading-relaxed">{insight}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TOGGLES ────────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-1.5">
        <button
          onClick={() => { setShowSql(v => !v); setShowTable(null) }}
          className="flex items-center gap-1.5 text-[11px] font-medium rounded-lg px-3 py-1.5 border transition-all"
          style={{
            color: showSql ? '#1B3A6B' : '#64748b',
            background: showSql ? 'rgba(27,58,107,0.07)' : 'transparent',
            borderColor: showSql ? 'rgba(27,58,107,0.2)' : '#e2e8f0',
          }}
        >
          <Code2 className="w-3.5 h-3.5" />
          SQL{sqlList.length > 1 ? ` (${sqlList.length})` : ''}
          {showSql ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>

        {(Array.isArray(data) ? data : [data]).map((_, i) => (
          <button
            key={i}
            onClick={() => { setShowTable(showTable === i ? null : i); setShowSql(false) }}
            className="flex items-center gap-1.5 text-[11px] font-medium rounded-lg px-3 py-1.5 border transition-all"
            style={{
              color: showTable === i ? '#1B3A6B' : '#64748b',
              background: showTable === i ? 'rgba(27,58,107,0.07)' : 'transparent',
              borderColor: showTable === i ? 'rgba(27,58,107,0.2)' : '#e2e8f0',
            }}
          >
            <Table2 className="w-3.5 h-3.5" />
            {Array.isArray(data) && data.length > 1 ? `Dados ${i + 1}` : 'Dados'}
            <span className="text-[10px] text-slate-400 font-mono">
              ({(Array.isArray(rowCount) ? rowCount[i] : rowCount).toLocaleString('pt-BR')})
            </span>
            {showTable === i ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        ))}
      </div>

      {/* ── SQL VIEWER ─────────────────────────────────────────────── */}
      {showSql && (
        <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950"
          style={{ animation: 'step-in 0.2s cubic-bezier(0.22,1,0.36,1) both' }}>
          <div className="px-4 py-2.5 border-b border-white/5 flex items-center gap-2">
            <div className="flex gap-1">
              <div className="w-2 h-2 rounded-full bg-red-500/50" />
              <div className="w-2 h-2 rounded-full bg-yellow-500/50" />
              <div className="w-2 h-2 rounded-full bg-emerald-500/50" />
            </div>
            <span className="text-[10px] font-mono text-slate-500 ml-1 tracking-widest uppercase">sql</span>
          </div>
          <div className="p-4 space-y-3">
            {sqlList.map((q, i) => (
              <div key={i}>
                {sqlList.length > 1 && (
                  <p className="text-[10px] font-mono text-slate-600 mb-1.5 uppercase tracking-widest">— consulta {i + 1} —</p>
                )}
                <pre className="text-[11.5px] font-mono text-emerald-400 overflow-x-auto leading-relaxed whitespace-pre-wrap">{q}</pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── DATA TABLES ────────────────────────────────────────────── */}
      {(Array.isArray(data) ? data : [data]).map((ds, i) =>
        showTable === i ? (
          <div key={i} style={{ animation: 'step-in 0.2s cubic-bezier(0.22,1,0.36,1) both' }}>
            <DataTable data={ds} rowCount={Array.isArray(rowCount) ? rowCount[i] : rowCount} />
          </div>
        ) : null
      )}

      {/* ── FOLLOW-UPS ─────────────────────────────────────────────── */}
      {followup.length > 0 && (
        <div>
          <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-[0.14em] mb-2">
            Explore também
          </p>
          <div className="flex flex-wrap gap-2">
            {followup.map((q, i) => (
              <button
                key={i}
                onClick={() => onFollowup(q)}
                className="group flex items-center gap-1.5 text-[12px] text-slate-600 hover:text-navy rounded-full px-3.5 py-1.5 border border-slate-200 hover:border-navy/25 bg-white hover:bg-navy/5 transition-all"
              >
                <ArrowRight className="w-3 h-3 text-emerald-500 group-hover:translate-x-0.5 transition-transform" />
                {q}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
