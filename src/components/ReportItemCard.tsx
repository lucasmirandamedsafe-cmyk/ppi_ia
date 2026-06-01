'use client'

import { useState } from 'react'
import { X, AlertCircle, BarChart3, Lightbulb, ChevronDown, ChevronUp } from 'lucide-react'
import dynamic from 'next/dynamic'
import type { ReportItem, ChartConfig } from '@/types'

const ChartWrapper = dynamic(() => import('./ChartWrapper'), { ssr: false })

interface Props {
  item: ReportItem
  index: number
  onRemove: (id: string) => void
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

function LoadingSkeleton() {
  return (
    <div className="space-y-3 animate-pulse">
      <div className="h-4 shimmer rounded w-3/4" />
      <div className="h-4 shimmer rounded w-1/2" />
      <div className="h-40 shimmer rounded" />
    </div>
  )
}

function ChartSection({ charts, data }: { charts: ChartConfig[]; data: Record<string, unknown>[][] }) {
  return (
    <div className="space-y-3">
      {charts.flatMap((chart, i) => {
        const dsIndex = chart.dataset ?? 0
        const ds = data[dsIndex] ?? []
        if (!ds.length || chart.type === 'none') return []

        const groupCol = findGroupColumn(ds, chart.x_key)
        if (groupCol) {
          const splits = splitByColumn(ds, groupCol)
          return splits.map((split) => (
            <div key={`${i}-${split.label}`} className="bg-surface rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <BarChart3 className="w-3.5 h-3.5 text-purple-400" />
                <span className="text-[10px] font-semibold text-purple-400 uppercase tracking-wider">{split.label}</span>
              </div>
              <ChartWrapper config={{ ...chart, title: split.label }} data={split.data} />
            </div>
          ))
        }

        return [(
          <div key={i} className="bg-surface rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <BarChart3 className="w-3.5 h-3.5 text-purple-400" />
              <span className="text-[10px] font-semibold text-purple-400 uppercase tracking-wider">
                Visualização {charts.length > 1 ? i + 1 : ''}
              </span>
            </div>
            <ChartWrapper config={chart} data={ds} />
          </div>
        )]
      })}
    </div>
  )
}

export default function ReportItemCard({ item, index, onRemove }: Props) {
  const [showInsights, setShowInsights] = useState(false)

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden" data-report-item={item.id}>
      {/* Header */}
      <div className="flex items-start gap-3 px-5 pt-4 pb-3 border-b border-border/50">
        <span className="w-6 h-6 rounded-full bg-accent/15 border border-accent/30 flex items-center justify-center text-[10px] font-bold text-accent shrink-0 mt-0.5">
          {index + 1}
        </span>
        <p className="flex-1 text-sm text-slate-200 leading-relaxed">{item.question}</p>
        <button
          onClick={() => onRemove(item.id)}
          className="text-slate-600 hover:text-red-400 transition-colors p-1 shrink-0"
          title="Remover"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Body */}
      <div className="px-5 py-4 space-y-4">
        {item.status === 'loading' && <LoadingSkeleton />}

        {item.status === 'error' && (
          <div className="flex gap-2 text-sm text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{item.error ?? 'Erro ao processar'}</span>
          </div>
        )}

        {item.status === 'ready' && item.analysis && (
          <>
            <p className="text-sm text-slate-300 leading-relaxed">{item.analysis.answer}</p>

            {item.analysis.charts.length > 0 && (
              <ChartSection charts={item.analysis.charts} data={item.analysis.data} />
            )}

            {item.analysis.insights.length > 0 && (
              <div>
                <button
                  onClick={() => setShowInsights((v) => !v)}
                  className="flex items-center gap-1.5 text-xs text-amber-400/70 hover:text-amber-400 transition-colors mb-2"
                >
                  <Lightbulb className="w-3 h-3" />
                  {showInsights ? 'Ocultar' : 'Ver'} insights
                  {showInsights ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
                {showInsights && (
                  <ul className="space-y-2">
                    {item.analysis.insights.map((ins, i) => (
                      <li key={i} className="flex gap-2 text-xs text-slate-400 leading-relaxed">
                        <span className="w-4 h-4 rounded-full bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400 text-[9px] font-bold shrink-0 mt-0.5">
                          {i + 1}
                        </span>
                        {ins}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
