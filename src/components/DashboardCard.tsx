'use client'

import { useState } from 'react'
import { Trash2, ChevronDown, ChevronUp, Lightbulb, Columns2, RectangleHorizontal, ArrowRight, GripVertical } from 'lucide-react'
import dynamic from 'next/dynamic'
import type { DashboardChart } from '@/lib/dashboard'

const DataChart = dynamic(() => import('./DataChart'), { ssr: false })

interface Props {
  chart: DashboardChart
  pages: number[]
  onDelete: (id: string) => void
  onResize: (id: string, size: 'half' | 'full') => void
  onMovePage: (id: string, page: number) => void
  dragHandleProps?: Record<string, unknown>
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit', month: 'short', year: 'numeric',
  })
}

export default function DashboardCard({ chart, pages, onDelete, onResize, onMovePage, dragHandleProps }: Props) {
  const [showInsights, setShowInsights] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showPageMenu, setShowPageMenu] = useState(false)

  const handleDelete = () => {
    if (confirmDelete) {
      onDelete(chart.id)
    } else {
      setConfirmDelete(true)
      setTimeout(() => setConfirmDelete(false), 2500)
    }
  }

  const otherPages = pages.filter((p) => p !== chart.page)

  return (
    <div className="bg-card border border-border rounded-2xl overflow-visible flex flex-col group h-full">
      {/* Header */}
      <div className="flex items-start gap-2 px-4 pt-4 pb-2">
        {/* Drag handle */}
        <div
          {...dragHandleProps}
          className="mt-0.5 shrink-0 cursor-grab active:cursor-grabbing p-1 rounded-lg text-slate-300 hover:text-slate-500 hover:bg-surface transition-all opacity-0 group-hover:opacity-100"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2">
            {chart.title}
          </h3>
          {chart.question && (
            <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">{chart.question}</p>
          )}
          <p className="text-[10px] text-slate-400 mt-0.5">{formatDate(chart.created_at)}</p>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          <button
            onClick={() => onResize(chart.id, chart.size === 'half' ? 'full' : 'half')}
            title={chart.size === 'half' ? 'Expandir para largura total' : 'Reduzir para meia largura'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-navy hover:bg-navy/10 transition-all"
          >
            {chart.size === 'half' ? <RectangleHorizontal className="w-3.5 h-3.5" /> : <Columns2 className="w-3.5 h-3.5" />}
          </button>

          {otherPages.length > 0 && (
            <div className="relative">
              <button
                onClick={() => setShowPageMenu((v) => !v)}
                title="Mover para outra página"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-surface transition-all"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              {showPageMenu && (
                <div className="absolute right-0 top-8 z-30 bg-card border border-border rounded-xl shadow-lg shadow-slate-200/60 py-1 min-w-[130px]">
                  <p className="text-[10px] text-slate-400 px-3 py-1.5 font-semibold uppercase tracking-wider">Mover para</p>
                  {otherPages.map((p) => (
                    <button
                      key={p}
                      onClick={() => { onMovePage(chart.id, p); setShowPageMenu(false) }}
                      className="w-full text-left text-xs text-slate-700 hover:bg-surface px-3 py-1.5 transition-colors"
                    >
                      Página {p}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            onClick={handleDelete}
            title={confirmDelete ? 'Clique para confirmar' : 'Excluir'}
            className={`p-1.5 rounded-lg transition-all flex items-center gap-1 ${
              confirmDelete
                ? 'bg-red-50 text-red-500 border border-red-200'
                : 'text-slate-400 hover:text-red-500 hover:bg-red-50'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            {confirmDelete && <span className="text-[10px] font-medium pr-0.5">Confirmar</span>}
          </button>
        </div>
      </div>

      {/* Chart */}
      <div className="px-4 pb-4">
        <DataChart config={chart.chart_config} data={chart.chart_data} />
      </div>

      {/* Insights */}
      {chart.insights.length > 0 && (
        <div className="border-t border-border px-4 py-3 mt-auto">
          <button
            onClick={() => setShowInsights((v) => !v)}
            className="flex items-center gap-1.5 text-xs text-amber-600/80 hover:text-amber-600 transition-colors w-full"
          >
            <Lightbulb className="w-3 h-3" />
            <span className="font-medium">Insights</span>
            <span className="text-slate-500 ml-1">({chart.insights.length})</span>
            <span className="ml-auto">
              {showInsights ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </span>
          </button>
          {showInsights && (
            <ul className="mt-3 space-y-2">
              {chart.insights.map((ins, i) => (
                <li key={i} className="flex gap-2 text-xs text-slate-600 leading-relaxed">
                  <span className="shrink-0 w-4 h-4 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 text-[9px] font-bold mt-0.5">
                    {i + 1}
                  </span>
                  {ins}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
