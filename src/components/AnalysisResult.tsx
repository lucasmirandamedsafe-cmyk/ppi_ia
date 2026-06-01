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

// Detect the column that causes duplicate x values (e.g., "vacina" when x_key is "municipio")
// Only considers string/categorical columns — never numeric metrics like cobertura_pct
// Date columns must not trigger chart splitting — they belong to the filter panel only
const DATE_SPLIT_EXCLUDE = new Set(['mes', 'ano', 'month', 'year'])

function findGroupColumn(data: Record<string, unknown>[], xKey: string): string | null {
  if (!data.length) return null
  const xVals = data.map((r) => r[xKey])
  if (new Set(xVals).size === xVals.length) return null // no duplicates, no split needed

  const cols = Object.keys(data[0])
  return cols.find((col) => {
    if (col === xKey) return false
    if (DATE_SPLIT_EXCLUDE.has(col)) return false  // never split by date columns
    const vals = data.map((r) => r[col])
    const unique = new Set(vals)
    const isNumeric = [...unique].every(
      (v) => typeof v === 'number' || (typeof v === 'bigint') ||
             (typeof v === 'string' && v !== '' && !isNaN(Number(v))),
    )
    return !isNumeric && unique.size >= 2 && unique.size <= 25
  }) ?? null
}

// Split dataset by a group column, returning one subset per group value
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
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="overflow-x-auto max-h-72">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border bg-surface sticky top-0">
              {cols.map((col) => (
                <th key={col} className="text-left text-slate-600 font-medium px-4 py-2.5 whitespace-nowrap">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-b border-border/50 hover:bg-surface/50 transition-colors">
                {cols.map((col) => (
                  <td key={col} className="px-4 py-2 text-slate-700 whitespace-nowrap max-w-[200px] truncate">
                    {cellValue(row[col])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rowCount > 50 && (
        <p className="text-xs text-slate-500 px-4 py-2 border-t border-border">
          Mostrando 50 de {rowCount} registros
        </p>
      )}
    </div>
  )
}

export default function AnalysisResult({ analysis, question, existingPages, onFollowup, onSaveChart }: Props) {
  const [showSql, setShowSql] = useState(false)
  const [showTable, setShowTable] = useState<number | null>(null)

  const { answer, insights, charts, followup, sql, data, rowCount } = analysis

  const sqlList = Array.isArray(sql) ? sql : [sql]
  const totalRows = Array.isArray(rowCount) ? rowCount.reduce((a, b) => a + b, 0) : rowCount

  return (
    <div className="space-y-4 animate-slide-up">
      {/* Answer */}
      <div className="relative bg-card border border-border rounded-xl p-5 pl-6 shadow-sm shadow-navy/5 overflow-hidden">
        <span className="absolute left-0 top-0 bottom-0 w-1 bg-accent" aria-hidden />
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="w-4 h-4 text-accent" />
          <span className="text-xs font-semibold text-accent uppercase tracking-wider">Resposta</span>
        </div>
        <p className="text-slate-800 leading-relaxed text-[15px]">{answer}</p>
        <p className="text-xs text-slate-500 mt-3">
          {totalRows} {totalRows === 1 ? 'registro retornado' : 'registros retornados'}
          {sqlList.length > 1 && ` · ${sqlList.length} consultas`}
        </p>
      </div>

      {/* Charts — one per dataset; auto-split when a group column (e.g. vacina) is detected */}
      {charts.length > 0 && (
        <div className="grid grid-cols-1 gap-4">
          {charts.flatMap((chart, i) => {
            const dsIndex = chart.dataset ?? 0
            const ds = Array.isArray(data) ? data[dsIndex] ?? [] : data
            if (!ds.length || chart.type === 'none') return []

            const groupCol = findGroupColumn(ds, chart.x_key)
            if (groupCol) {
              const splits = splitByColumn(ds, groupCol)
              return splits.map((split) => (
                <div key={`${i}-${split.label}`} className="bg-card border border-border rounded-xl p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <BarChart3 className="w-4 h-4 text-purple-600" />
                    <span className="text-xs font-semibold text-purple-600 uppercase tracking-wider">
                      {split.label}
                    </span>
                  </div>
                  <ChartWrapper
                    config={{ ...chart, title: split.label }}
                    data={split.data}
                    question={question}
                    insights={insights}
                    existingPages={existingPages}
                    onSave={(title, cfg, d, page) => onSaveChart(title, cfg, d, question, insights, page)}
                  />
                </div>
              ))
            }

            return [(
              <div key={i} className="bg-card border border-border rounded-xl p-5">
                <div className="flex items-center gap-2 mb-4">
                  <BarChart3 className="w-4 h-4 text-purple-600" />
                  <span className="text-xs font-semibold text-purple-600 uppercase tracking-wider">
                    Visualização {charts.length > 1 ? i + 1 : ''}
                  </span>
                </div>
                <ChartWrapper
                  config={chart}
                  data={ds}
                  question={question}
                  insights={insights}
                  existingPages={existingPages}
                    onSave={(title, cfg, d, page) => onSaveChart(title, cfg, d, question, insights, page)}
                />
              </div>
            )]
          })}
        </div>
      )}

      {/* Insights */}
      {insights.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Lightbulb className="w-4 h-4 text-amber-600" />
            <span className="text-xs font-semibold text-amber-600 uppercase tracking-wider">Insights</span>
          </div>
          <ul className="space-y-3">
            {insights.map((insight, i) => (
              <li key={i} className="flex gap-3 text-sm text-slate-700 leading-relaxed">
                <span className="w-5 h-5 rounded-full bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-amber-600 text-xs font-bold shrink-0 mt-0.5">
                  {i + 1}
                </span>
                {insight}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* SQL + Table toggles */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => { setShowSql(v => !v); setShowTable(null) }}
          className="flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-800 transition-colors bg-surface border border-border rounded-lg px-3 py-2"
        >
          <Code2 className="w-3.5 h-3.5" />
          SQL {sqlList.length > 1 ? `(${sqlList.length})` : ''}
          {showSql ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>

        {(Array.isArray(data) ? data : [data]).map((ds, i) => (
          <button
            key={i}
            onClick={() => { setShowTable(showTable === i ? null : i); setShowSql(false) }}
            className="flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-800 transition-colors bg-surface border border-border rounded-lg px-3 py-2"
          >
            <Table2 className="w-3.5 h-3.5" />
            {Array.isArray(data) && data.length > 1 ? `Dados ${i + 1}` : 'Dados brutos'} ({Array.isArray(rowCount) ? rowCount[i] : rowCount})
            {showTable === i ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        ))}
      </div>

      {/* SQL Viewer */}
      {showSql && (
        <div className="bg-[#0d0f1a] border border-border rounded-xl p-4 animate-fade-in space-y-3">
          {sqlList.map((q, i) => (
            <div key={i}>
              {sqlList.length > 1 && (
                <p className="text-[10px] text-slate-500 font-mono mb-1">— Query {i + 1} —</p>
              )}
              <pre className="text-xs font-mono text-emerald-300 overflow-x-auto leading-relaxed whitespace-pre-wrap">{q}</pre>
            </div>
          ))}
        </div>
      )}

      {/* Data Tables */}
      {(Array.isArray(data) ? data : [data]).map((ds, i) =>
        showTable === i ? (
          <div key={i} className="animate-fade-in">
            <DataTable data={ds} rowCount={Array.isArray(rowCount) ? rowCount[i] : rowCount} />
          </div>
        ) : null
      )}

      {/* Follow-up */}
      {followup.length > 0 && (
        <div>
          <p className="text-xs text-slate-500 mb-2 font-medium">Explore também:</p>
          <div className="flex flex-wrap gap-2">
            {followup.map((q, i) => (
              <button
                key={i}
                onClick={() => onFollowup(q)}
                className="flex items-center gap-1.5 text-xs text-slate-700 hover:text-slate-900 bg-surface hover:bg-accent/10 border border-border hover:border-accent/40 rounded-full px-3 py-1.5 transition-all"
              >
                <ArrowRight className="w-3 h-3 text-accent" />
                {q}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
