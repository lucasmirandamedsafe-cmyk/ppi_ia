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

function CardSkeleton() {
  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-3 animate-pulse">
      <div className="h-4 shimmer rounded w-2/3" />
      <div className="h-3 shimmer rounded w-1/2" />
      <div className="h-48 shimmer rounded mt-2" />
    </div>
  )
}

interface SortableCardProps {
  chart: DashboardChart
  pages: number[]
  onDelete: (id: string) => void
  onResize: (id: string, size: 'half' | 'full') => void
  onMovePage: (id: string, page: number) => void
}

function SortableCard({ chart, pages, onDelete, onResize, onMovePage }: SortableCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: chart.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0 : 1,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={chart.size === 'full' ? 'col-span-2' : 'col-span-1'}
    >
      <DashboardCard
        chart={chart}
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

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id))
  }

  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    setActiveId(null)
    const { active, over } = event
    if (!over || active.id === over.id) return

    const oldIndex = pageCharts.findIndex((c) => c.id === active.id)
    const newIndex = pageCharts.findIndex((c) => c.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return

    const reordered = arrayMove(pageCharts, oldIndex, newIndex)

    // Assign sequential positions
    const updated = reordered.map((c, i) => ({ ...c, position: i }))

    // Optimistic update
    const otherCharts = charts.filter((c) => c.page !== activePage)
    onChartsChange([...otherCharts, ...updated])

    // Persist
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
    const targetCharts = charts.filter((c) => c.page === page)
    const position = targetCharts.length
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
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <div className="w-9 h-9 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center">
            <LayoutDashboard className="w-4 h-4 text-accent" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Dashboard</h1>
            <p className="text-xs text-slate-500">
              {charts.length} {charts.length === 1 ? 'visualização' : 'visualizações'} · {pages.length} {pages.length === 1 ? 'página' : 'páginas'}
            </p>
          </div>
        </div>

        {/* Page tabs */}
        <div className="flex items-center gap-1.5 mb-6 flex-wrap">
          {pages.map((page) => (
            <div key={page} className="relative group/tab">
              <button
                onClick={() => setActivePage(page)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-all border ${
                  activePage === page
                    ? 'bg-navy text-white border-navy shadow-sm'
                    : 'bg-card text-slate-600 border-border hover:border-navy/30 hover:text-slate-800'
                }`}
              >
                Página {page}
                {isPageFull(page) && (
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                    activePage === page ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}>
                    4/4
                  </span>
                )}
              </button>
              {canDeletePage(page) && (
                <button
                  onClick={() => handleDeletePage(page)}
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-50 border border-red-200 text-red-400 hover:text-red-600 hidden group-hover/tab:flex items-center justify-center transition-all"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          ))}
          <button
            onClick={() => setActivePage(maxPage + 1)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm text-slate-500 border border-dashed border-border hover:border-accent/40 hover:text-accent transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova página
          </button>
        </div>

        {/* Content */}
        {loading ? (
          <div className="grid grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => <CardSkeleton key={i} />)}
          </div>
        ) : pageCharts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="w-14 h-14 rounded-2xl bg-surface border border-border flex items-center justify-center mb-4">
              <LayoutDashboard className="w-6 h-6 text-slate-400" />
            </div>
            <p className="text-slate-600 font-medium mb-1">Página {activePage} vazia</p>
            <p className="text-sm text-slate-500 max-w-xs leading-relaxed mb-6">
              {charts.length > 0
                ? 'Mova gráficos de outras páginas ou salve novos aqui.'
                : 'Faça uma pergunta no Chat e salve o gráfico nesta página.'}
            </p>
            <button
              onClick={onGoToChat}
              className="flex items-center gap-2 text-sm text-accent hover:text-accent/80 bg-accent/10 hover:bg-accent/15 border border-accent/20 rounded-xl px-4 py-2.5 transition-all"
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
              <SortableContext
                items={pageCharts.map((c) => c.id)}
                strategy={rectSortingStrategy}
              >
                <div className="grid grid-cols-2 gap-4">
                  {pageCharts.map((chart) => (
                    <SortableCard
                      key={chart.id}
                      chart={chart}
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
                  <div className={`${activeChart.size === 'full' ? 'col-span-2' : ''} opacity-95 rotate-1 shadow-xl shadow-slate-300/50`}>
                    <div className="bg-card border-2 border-accent/40 rounded-2xl p-4">
                      <p className="text-sm font-semibold text-slate-900 line-clamp-1">{activeChart.title}</p>
                      <p className="text-[10px] text-slate-400 mt-1">Arrastando…</p>
                    </div>
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>

            {/* Slot indicator */}
            <div className="mt-5 flex items-center gap-2">
              {Array.from({ length: MAX_PER_PAGE }).map((_, i) => (
                <div
                  key={i}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    i < pageCharts.length ? 'bg-accent/50' : 'bg-border'
                  }`}
                />
              ))}
              <span className="text-[11px] text-slate-400 ml-1 whitespace-nowrap">
                {pageCharts.length}/{MAX_PER_PAGE} slots
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
