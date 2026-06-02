'use client'

import { useState } from 'react'
import { Trash2, ChevronDown, ChevronUp, Lightbulb, Columns2, RectangleHorizontal, ArrowRight, GripVertical } from 'lucide-react'
import dynamic from 'next/dynamic'
import type { DashboardChart } from '@/lib/dashboard'

const DataChart = dynamic(() => import('./DataChart'), { ssr: false })

interface Props {
  chart: DashboardChart
  accentColor?: string
  pages: number[]
  onDelete: (id: string) => void
  onResize: (id: string, size: 'half' | 'full') => void
  onMovePage: (id: string, page: number) => void
  dragHandleProps?: Record<string, unknown>
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function DashboardCard({ chart, accentColor = '#1B3A6B', pages, onDelete, onResize, onMovePage, dragHandleProps }: Props) {
  const [showInsights, setShowInsights] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showPageMenu, setShowPageMenu] = useState(false)

  const handleDelete = () => {
    if (confirmDelete) { onDelete(chart.id) }
    else { setConfirmDelete(true); setTimeout(() => setConfirmDelete(false), 2500) }
  }

  const otherPages = pages.filter((p) => p !== chart.page)

  return (
    <div
      className="bg-white border border-slate-200 rounded-2xl overflow-visible flex flex-col group h-full shadow-sm hover:shadow-md transition-shadow duration-200"
    >
      {/* Colored top accent */}
      <div className="h-[3px] rounded-t-2xl shrink-0" style={{ background: accentColor }} />

      {/* Header */}
      <div className="flex items-start gap-2 px-4 pt-3.5 pb-2">
        {/* Drag handle */}
        <div
          {...dragHandleProps}
          className="mt-0.5 shrink-0 cursor-grab active:cursor-grabbing p-1 rounded-lg text-slate-300 hover:text-slate-500 hover:bg-slate-100 transition-all opacity-0 group-hover:opacity-100"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="text-[13px] font-semibold text-slate-800 leading-snug line-clamp-2">
            {chart.title}
          </h3>
          {chart.question && (
            <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">{chart.question}</p>
          )}
          <p className="text-[10px] mt-0.5 tabular-nums" style={{ color: accentColor + 'aa' }}>
            {formatDate(chart.created_at)}
          </p>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          <button
            onClick={() => onResize(chart.id, chart.size === 'half' ? 'full' : 'half')}
            title={chart.size === 'half' ? 'Expandir' : 'Reduzir'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all"
          >
            {chart.size === 'half' ? <RectangleHorizontal className="w-3.5 h-3.5" /> : <Columns2 className="w-3.5 h-3.5" />}
          </button>

          {otherPages.length > 0 && (
            <div className="relative">
              <button
                onClick={() => setShowPageMenu((v) => !v)}
                title="Mover para outra página"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              {showPageMenu && (
                <div className="absolute right-0 top-8 z-30 bg-white border border-slate-200 rounded-xl shadow-lg py-1 min-w-[130px]">
                  <p className="text-[9px] font-bold text-slate-400 px-3 py-1.5 uppercase tracking-wider">Mover para</p>
                  {otherPages.map((p) => (
                    <button
                      key={p}
                      onClick={() => { onMovePage(chart.id, p); setShowPageMenu(false) }}
                      className="w-full text-left text-[12px] text-slate-700 hover:bg-slate-50 px-3 py-1.5 transition-colors"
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
      <div className="px-4 pb-4 flex-1">
        <DataChart config={chart.chart_config} data={chart.chart_data} />
      </div>

      {/* Insights */}
      {chart.insights.length > 0 && (
        <div className="border-t border-slate-100 px-4 py-3 mt-auto">
          <button
            onClick={() => setShowInsights((v) => !v)}
            className="flex items-center gap-1.5 text-[11px] w-full transition-colors"
            style={{ color: showInsights ? '#D97706' : '#94a3b8' }}
          >
            <Lightbulb className="w-3 h-3" />
            <span className="font-semibold">Insights</span>
            <span className="text-slate-400 ml-0.5">({chart.insights.length})</span>
            <span className="ml-auto">
              {showInsights ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </span>
          </button>
          {showInsights && (
            <div className="mt-3 space-y-2.5">
              {chart.insights.map((ins, i) => (
                <div key={i} className="flex gap-2.5 text-[11.5px] text-slate-600 leading-relaxed">
                  <span
                    className="shrink-0 text-[9px] font-bold tabular-nums mt-0.5"
                    style={{ color: '#D97706' }}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  {ins}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
