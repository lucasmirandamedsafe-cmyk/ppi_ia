'use client'

import { useEffect, useState, useCallback } from 'react'
import { LayoutDashboard, MessageSquare, Plus, Trash2 } from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent,
  DragOverlay,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  rectSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { loadCharts, deleteChart, updateChart, type DashboardChart } from '@/lib/dashboard'
import DashboardCard from './DashboardCard'

interface Props {
  user: User
  charts: DashboardChart[]
  onChartsChange: (charts: DashboardChart[]) => void
  onGoToChat: () => void
}

const MAX_PER_PAGE = 4
const STRIPE = ['#1B3A6B', '#1B7A4B', '#D97706', '#7C3AED', '#EC4899', '#F97316']

function CardSkeleton() {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden animate-pulse">
      <div className="h-[3px] bg-slate-100" />
      <div className="p-5 space-y-3">
        <div className="h-3.5 bg-slate-100 rounded-lg w-2/3" />
        <div className="h-2.5 bg-slate-100 rounded w-1/2" />
        <div className="h-44 bg-slate-100 rounded-xl mt-3" />
      </div>
    </div>
  )
}

interface SortableCardProps {
  chart: DashboardChart
  index: number
  pages: number[]
  onDelete: (id: string) => void
  onResize: (id: string, size: 'half' | 'full') => void
  onMovePage: (id: string, page: number) => void
}

function SortableCard({ chart, index, pages, onDelete, onResize, onMovePage }: SortableCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: chart.id })

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0 : 1,
      }}
      className={chart.size === 'full' ? 'col-span-2' : 'col-span-1'}
    >
      <DashboardCard
        chart={chart}
        accentColor={STRIPE[index % STRIPE.length]}
        pages={pages}
        onDelete={onDelete}
        onResize={onResize}
        onMovePage={onMovePage}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  )
}

export default function DashboardView({ user, charts, onChartsChange, onGoToChat }: Props) {
  const [loading, setLoading] = useState(charts.length === 0)
  const [activePage, setActivePage] = useState(1)
  const [activeId, setActiveId] = useState<string | null>(null)

  useEffect(() => {
    if (charts.length > 0) { setLoading(false); return }
    loadCharts(user.id)
      .then(onChartsChange)
      .catch(console.error)
      .finally(() => setLoading(false))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id])

  const pages = charts.length === 0
    ? [1]
    : [...new Set(charts.map((c) => c.page))].sort((a, b) => a - b)

  const maxPage = Math.max(...pages, 1)

  useEffect(() => {
    if (!pages.includes(activePage)) setActivePage(pages[0] ?? 1)
  }, [pages, activePage])

  const pageCharts = charts
    .filter((c) => c.page === activePage)
    .sort((a, b) => a.position - b.position)

  const activeChart = activeId ? charts.find((c) => c.id === activeId) ?? null : null

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const handleDragStart = (event: DragStartEvent) => setActiveId(String(event.active.id))

  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    setActiveId(null)
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = pageCharts.findIndex((c) => c.id === active.id)
    const newIndex = pageCharts.findIndex((c) => c.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return
    const updated = arrayMove(pageCharts, oldIndex, newIndex).map((c, i) => ({ ...c, position: i }))
    onChartsChange([...charts.filter((c) => c.page !== activePage), ...updated])
    await Promise.all(updated.map((c) => updateChart(c.id, { position: c.position })))
  }, [charts, pageCharts, activePage, onChartsChange])

  const handleDelete = useCallback(async (id: string) => {
    await deleteChart(id)
    onChartsChange(charts.filter((c) => c.id !== id))
  }, [charts, onChartsChange])

  const handleResize = useCallback(async (id: string, size: 'half' | 'full') => {
    await updateChart(id, { size })
    onChartsChange(charts.map((c) => c.id === id ? { ...c, size } : c))
  }, [charts, onChartsChange])

  const handleMovePage = useCallback(async (id: string, page: number) => {
    const position = charts.filter((c) => c.page === page).length
    await updateChart(id, { page, position })
    onChartsChange(charts.map((c) => c.id === id ? { ...c, page, position } : c))
  }, [charts, onChartsChange])

  const handleDeletePage = useCallback(async (page: number) => {
    if (charts.some((c) => c.page === page)) return
    const remaining = pages.filter((p) => p !== page)
    setActivePage(remaining[remaining.length - 1] ?? 1)
  }, [charts, pages])

  const canDeletePage = (page: number) => !charts.some((c) => c.page === page) && pages.length > 1
  const isPageFull = (page: number) => charts.filter((c) => c.page === page).length >= MAX_PER_PAGE

  return (
    <div className="flex flex-col h-full overflow-y-auto">

      {/* ── PAGE HEADER ──────────────────────────────────────────────── */}
      <header className="shrink-0 bg-white border-b border-slate-200 px-8 py-5 flex items-center gap-4">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: 'rgba(27,58,107,0.07)', border: '1px solid rgba(27,58,107,0.12)' }}
        >
          <LayoutDashboard className="w-5 h-5" style={{ color: '#1B3A6B' }} />
        </div>
        <div className="flex-1 min-w-0">
          <h1
            className="text-lg font-bold leading-tight"
            style={{ color: '#1B3A6B', fontFamily: "'Barlow Condensed', sans-serif", letterSpacing: '-0.01em' }}
          >
            Quadro de Análise
          </h1>
          <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {charts.length} {charts.length === 1 ? 'visualização' : 'visualizações'} · {pages.length} {pages.length === 1 ? 'página' : 'páginas'}
          </p>
        </div>
      </header>

      <div className="flex-1 px-8 py-6 space-y-6">

        {/* ── PAGE TABS ────────────────────────────────────────────── */}
        <div className="flex items-center gap-2 flex-wrap">
          {pages.map((page) => (
            <div key={page} className="relative group/tab">
              <button
                onClick={() => setActivePage(page)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-[12.5px] font-semibold transition-all border"
                style={activePage === page ? {
                  background: '#1B3A6B',
                  color: '#fff',
                  borderColor: '#1B3A6B',
                  boxShadow: '0 2px 8px rgba(27,58,107,0.2)',
                } : {
                  background: '#fff',
                  color: '#64748b',
                  borderColor: '#e2e8f0',
                }}
              >
                Página {page}
                {isPageFull(page) && (
                  <span
                    className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                    style={activePage === page
                      ? { background: 'rgba(255,255,255,0.2)', color: '#fff' }
                      : { background: '#f1f5f9', color: '#94a3b8' }}
                  >
                    4/4
                  </span>
                )}
              </button>
              {canDeletePage(page) && (
                <button
                  onClick={() => handleDeletePage(page)}
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-50 border border-red-200 text-red-400 hover:text-red-600 hidden group-hover/tab:flex items-center justify-center"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          ))}
          <button
            onClick={() => setActivePage(maxPage + 1)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-medium text-slate-400 border border-dashed border-slate-300 hover:border-slate-400 hover:text-slate-600 transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova página
          </button>
        </div>

        {/* ── CONTENT ──────────────────────────────────────────────── */}
        {loading ? (
          <div className="grid grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => <CardSkeleton key={i} />)}
          </div>
        ) : pageCharts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-28 text-center">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center mb-5"
              style={{ background: 'rgba(27,58,107,0.07)', border: '1px solid rgba(27,58,107,0.12)' }}
            >
              <LayoutDashboard className="w-5 h-5" style={{ color: '#1B3A6B' }} />
            </div>
            <p className="text-[13px] font-semibold text-slate-700 mb-1.5">
              {charts.length > 0 ? `Página ${activePage} vazia` : 'Nenhuma visualização ainda'}
            </p>
            <p className="text-[12px] text-slate-400 max-w-xs leading-relaxed mb-6">
              {charts.length > 0
                ? 'Mova gráficos de outras páginas ou salve novos aqui.'
                : 'Faça uma pergunta no Chat e salve os gráficos gerados aqui.'}
            </p>
            <button
              onClick={onGoToChat}
              className="flex items-center gap-2 text-[12.5px] font-semibold rounded-xl px-4 py-2.5 transition-all border"
              style={{ color: '#2DBE7A', background: 'rgba(45,190,122,0.07)', borderColor: 'rgba(45,190,122,0.25)' }}
            >
              <MessageSquare className="w-4 h-4" />
              Ir para o Chat
            </button>
          </div>
        ) : (
          <>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            >
              <SortableContext items={pageCharts.map((c) => c.id)} strategy={rectSortingStrategy}>
                <div className="grid grid-cols-2 gap-4">
                  {pageCharts.map((chart, i) => (
                    <SortableCard
                      key={chart.id}
                      chart={chart}
                      index={i}
                      pages={pages}
                      onDelete={handleDelete}
                      onResize={handleResize}
                      onMovePage={handleMovePage}
                    />
                  ))}
                </div>
              </SortableContext>

              <DragOverlay dropAnimation={{ duration: 150, easing: 'ease' }}>
                {activeChart ? (
                  <div className="rotate-1 opacity-95">
                    <div
                      className="rounded-2xl p-4 border-2 shadow-xl"
                      style={{ background: '#fff', borderColor: 'rgba(27,58,107,0.3)', boxShadow: '0 16px 40px rgba(27,58,107,0.15)' }}
                    >
                      <p className="text-sm font-semibold text-slate-800 line-clamp-1">{activeChart.title}</p>
                      <p className="text-[10px] text-slate-400 mt-1">Arrastando…</p>
                    </div>
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>

            {/* Slot indicator */}
            <div className="flex items-center gap-2 pt-1">
              {Array.from({ length: MAX_PER_PAGE }).map((_, i) => (
                <div
                  key={i}
                  className="h-1 flex-1 rounded-full transition-all"
                  style={{ background: i < pageCharts.length ? STRIPE[i] : '#e2e8f0' }}
                />
              ))}
              <span className="text-[10px] font-medium text-slate-400 ml-1 tabular-nums whitespace-nowrap">
                {pageCharts.length}/{MAX_PER_PAGE}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
