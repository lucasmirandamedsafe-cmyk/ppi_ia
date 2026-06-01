'use client'

import { useState, useMemo } from 'react'
import { SlidersHorizontal, X, ChevronDown, ChevronUp, RotateCcw, Calendar, Bookmark, Check, Plus } from 'lucide-react'
import dynamic from 'next/dynamic'
import type { ChartConfig } from '@/types'
import { MONTH_ORDER } from '@/lib/db-schema'

const DataChart = dynamic(() => import('./DataChart'), { ssr: false })

interface Props {
  config: ChartConfig
  data: Record<string, unknown>[]
  question?: string
  insights?: string[]
  existingPages?: number[]
  onSave?: (title: string, config: ChartConfig, data: Record<string, unknown>[], page: number) => Promise<void>
}

const DATE_COLS = new Set(['mes', 'ano'])

const FRIENDLY: Record<string, string> = {
  mes: 'Mês',
  ano: 'Ano',
  municipio: 'Município',
  vacina: 'Vacina',
  categoria: 'Categoria',
  'grupoetario (nome)': 'Grupo etário',
  'localidade (nome)': 'Município',
}

function colLabel(col: string, xKey: string) {
  if (col === xKey && !DATE_COLS.has(col)) return FRIENDLY[col] ?? 'Itens'
  return FRIENDLY[col] ?? col
}

function isNumericCol(vals: unknown[]): boolean {
  return vals.every(
    (v) =>
      typeof v === 'number' ||
      typeof v === 'bigint' ||
      (typeof v === 'string' && v !== '' && !isNaN(Number(v))),
  )
}

const MAX_FILTER_ITEMS = 40

function FilterSection({
  label,
  icon,
  options,
  excluded,
  onToggle,
}: {
  label: string
  icon?: React.ReactNode
  options: string[]
  excluded: Set<string>
  onToggle: (val: string) => void
}) {
  return (
    <div>
      <div className="flex items-center gap-1.5 mb-2">
        {icon}
        <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">{label}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((val) => {
          const isOff = excluded.has(val)
          return (
            <button
              key={val}
              onClick={() => onToggle(val)}
              className={`flex items-center gap-1 text-xs rounded-full px-2.5 py-1 border transition-all ${
                isOff
                  ? 'bg-red-50 border-red-200 text-red-500 opacity-70 line-through'
                  : 'bg-surface border-border text-slate-600 hover:border-accent/50 hover:text-slate-800'
              }`}
            >
              {isOff && <X className="w-2.5 h-2.5" />}
              {val}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function ChartWrapper({ config, data, existingPages = [1], onSave }: Props) {
  const [open, setOpen] = useState(false)
  const [excluded, setExcluded] = useState<Record<string, Set<string>>>({})
  const [topN, setTopN] = useState<number | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveTitle, setSaveTitle] = useState('')
  const [showSavePanel, setShowSavePanel] = useState(false)
  const [selectedPage, setSelectedPage] = useState<number>(existingPages[0] ?? 1)

  const pages = existingPages.length > 0 ? existingPages : [1]

  const yKeys = useMemo(
    () => new Set([config.y_key, ...(config.y_keys ?? [])]),
    [config],
  )

  const filterCols = useMemo(() => {
    if (!data.length) return []
    const cols = Object.keys(data[0])
    return cols.filter((col) => {
      const vals = data.map((r) => r[col])
      const unique = new Set(vals.map(String))
      if (unique.size < 2 || unique.size > MAX_FILTER_ITEMS) return false
      if (DATE_COLS.has(col)) return true
      if (col === config.x_key) return true
      if (yKeys.has(col)) return false
      if (isNumericCol(vals)) return false
      return true
    })
  }, [data, config, yKeys])

  const options = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const col of filterCols) {
      const vals = [...new Set(data.map((r) => String(r[col])))]
      if (col === 'mes') {
        map[col] = vals.sort((a, b) => (MONTH_ORDER[a] ?? 99) - (MONTH_ORDER[b] ?? 99))
      } else if (col === 'ano') {
        map[col] = vals.sort((a, b) => Number(a) - Number(b))
      } else {
        map[col] = vals.sort()
      }
    }
    return map
  }, [filterCols, data])

  const toggle = (col: string, val: string) => {
    setExcluded((prev) => {
      const next = { ...prev, [col]: new Set(prev[col] ?? []) }
      next[col].has(val) ? next[col].delete(val) : next[col].add(val)
      return next
    })
  }

  const totalExcluded = useMemo(
    () => Object.values(excluded).reduce((s, set) => s + set.size, 0),
    [excluded],
  )

  const filteredData = useMemo(() => {
    if (totalExcluded === 0) return data
    return data.filter((row) => {
      for (const [col, ex] of Object.entries(excluded)) {
        if (ex.size > 0 && ex.has(String(row[col]))) return false
      }
      return true
    })
  }, [data, excluded, totalExcluded])

  const dateCols = filterCols.filter((c) => DATE_COLS.has(c))
  const otherCols = filterCols.filter((c) => !DATE_COLS.has(c))
  const hasFilters = filterCols.length > 0

  const handleSaveClick = () => {
    setSaveTitle(config.title)
    setSelectedPage(pages[0])
    setShowSavePanel(true)
  }

  const handleSaveConfirm = async () => {
    if (!onSave || !saveTitle.trim()) return
    setSaving(true)
    try {
      await onSave(saveTitle.trim(), config, filteredData.length > 0 && totalExcluded > 0 ? filteredData : data, selectedPage)
      setSaved(true)
      setShowSavePanel(false)
      setTimeout(() => setSaved(false), 2500)
    } finally {
      setSaving(false)
    }
  }

  const maxPage = Math.max(...pages)

  const saveButton = onSave && (
    saved ? (
      <span className="flex items-center gap-1 text-xs text-emerald-600 font-medium">
        <Check className="w-3 h-3" /> Salvo!
      </span>
    ) : showSavePanel ? (
      <div className="flex flex-col gap-2 w-full bg-surface border border-border rounded-xl p-3 mt-1">
        <input
          autoFocus
          value={saveTitle}
          onChange={(e) => setSaveTitle(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleSaveConfirm(); if (e.key === 'Escape') setShowSavePanel(false) }}
          className="text-xs bg-card border border-border rounded-lg px-3 py-2 text-slate-800 w-full focus:outline-none focus:border-accent/60 transition-colors"
          placeholder="Título do gráfico"
        />
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-500 shrink-0">Página:</span>
          <div className="flex items-center gap-1 flex-wrap">
            {pages.map((p) => (
              <button
                key={p}
                onClick={() => setSelectedPage(p)}
                className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition-all ${
                  selectedPage === p
                    ? 'bg-accent text-white border-accent'
                    : 'bg-card text-slate-600 border-border hover:border-accent/40'
                }`}
              >
                {p}
              </button>
            ))}
            <button
              onClick={() => { const np = maxPage + 1; setSelectedPage(np) }}
              className={`text-xs px-2 py-1 rounded-lg border font-medium transition-all flex items-center gap-0.5 ${
                selectedPage === maxPage + 1
                  ? 'bg-accent text-white border-accent'
                  : 'bg-card text-slate-500 border-border hover:border-accent/40'
              }`}
            >
              <Plus className="w-3 h-3" />Nova
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleSaveConfirm}
            disabled={saving || !saveTitle.trim()}
            className="text-xs bg-accent hover:bg-accent/80 disabled:opacity-50 text-white rounded-lg px-3 py-1.5 font-medium transition-all"
          >
            {saving ? '…' : 'Salvar'}
          </button>
          <button onClick={() => setShowSavePanel(false)} className="text-xs text-slate-500 hover:text-slate-700 transition-colors">
            Cancelar
          </button>
        </div>
      </div>
    ) : (
      <button
        onClick={handleSaveClick}
        className="flex items-center gap-1 text-xs text-slate-500 hover:text-accent transition-colors ml-auto"
        title="Salvar no Dashboard"
      >
        <Bookmark className="w-3.5 h-3.5" />
        Salvar
      </button>
    )
  )

  const isTemporalChart = ['line', 'multiline', 'area'].includes(config.type)

  const limitSelector = data.length > 10 && !isTemporalChart && (
    <div className="flex items-center gap-1.5">
      <span className="text-[10px] text-slate-500">top</span>
      <input
        type="number"
        min={1}
        max={data.length}
        value={topN ?? ''}
        placeholder={String(data.length)}
        onChange={(e) => {
          const v = parseInt(e.target.value, 10)
          setTopN(!e.target.value ? undefined : v > 0 ? v : 1)
        }}
        className="w-14 text-xs bg-surface border border-border rounded-lg px-2 py-1.5 text-slate-700 focus:outline-none focus:border-accent/50 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <span className="text-[10px] text-slate-500">de {data.length}</span>
    </div>
  )

  if (!hasFilters) {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          {data.length > 10 ? limitSelector : <div />}
          {onSave && <div className="flex items-center">{saveButton}</div>}
        </div>
        {showSavePanel && <div>{saveButton}</div>}
        <DataChart config={config} data={filteredData} limit={topN} />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-800 transition-colors bg-surface border border-border rounded-lg px-2.5 py-1.5"
        >
          <SlidersHorizontal className="w-3 h-3" />
          Filtros
          {totalExcluded > 0 && (
            <span className="bg-accent/15 text-accent rounded-full px-1.5 text-[10px] font-semibold leading-4">
              {totalExcluded}
            </span>
          )}
          {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>

        {totalExcluded > 0 && (
          <button
            onClick={() => setExcluded({})}
            className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            Limpar
          </button>
        )}

        {filteredData.length < data.length && (
          <span className="text-[10px] text-slate-500">
            {filteredData.length} / {data.length} registros
          </span>
        )}

        {data.length > 10 && limitSelector}

        <div className="ml-auto flex items-center">{!showSavePanel && saveButton}</div>
      </div>

      {showSavePanel && saveButton}

      {/* Filter panel */}
      {open && (
        <div className="bg-surface border border-border rounded-xl p-4 space-y-4 animate-fade-in">
          {dateCols.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 pb-1 border-b border-border">
                <Calendar className="w-3 h-3 text-blue-500" />
                <p className="text-[10px] text-blue-600 font-semibold uppercase tracking-wider">Período</p>
              </div>
              {dateCols.map((col) => (
                <FilterSection
                  key={col}
                  label={colLabel(col, config.x_key)}
                  options={options[col] ?? []}
                  excluded={excluded[col] ?? new Set()}
                  onToggle={(val) => toggle(col, val)}
                />
              ))}
            </div>
          )}

          {otherCols.length > 0 && (
            <div className="space-y-3">
              {dateCols.length > 0 && (
                <div className="flex items-center gap-1.5 pb-1 border-b border-border">
                  <SlidersHorizontal className="w-3 h-3 text-slate-400" />
                  <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Filtros</p>
                </div>
              )}
              {otherCols.map((col) => (
                <FilterSection
                  key={col}
                  label={colLabel(col, config.x_key)}
                  options={options[col] ?? []}
                  excluded={excluded[col] ?? new Set()}
                  onToggle={(val) => toggle(col, val)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Chart */}
      <DataChart config={config} data={filteredData} limit={topN} />
    </div>
  )
}
