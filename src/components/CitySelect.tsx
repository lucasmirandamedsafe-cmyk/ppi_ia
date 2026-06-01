'use client'

import { useState, useRef, useEffect } from 'react'
import { ChevronDown, Search, MapPin } from 'lucide-react'

interface Props {
  cidades: string[]
  value: string | null // null = TODAS
  onChange: (cidade: string | null) => void
}

export default function CitySelect({ cidades, value, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const filtered = query
    ? cidades.filter((c) => c.toLowerCase().includes(query.toLowerCase()))
    : cidades

  const handleSelect = (c: string | null) => {
    onChange(c)
    setOpen(false)
    setQuery('')
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 min-w-[180px] px-3 py-1.5 border border-border rounded-lg text-xs font-medium text-slate-700 bg-white hover:border-slate-400 transition-all"
      >
        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span className="flex-1 text-left truncate">{value ?? 'Todas as cidades'}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute z-20 mt-1 w-64 bg-white border border-border rounded-xl shadow-lg overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-border">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar cidade..."
              className="flex-1 text-xs text-slate-700 outline-none bg-transparent"
            />
          </div>
          <div className="max-h-60 overflow-y-auto">
            <button
              onClick={() => handleSelect(null)}
              className={`w-full text-left px-3 py-2 text-xs hover:bg-surface transition-colors ${value === null ? 'font-semibold text-accent bg-accent/5' : 'text-slate-600'}`}
            >
              Todas as cidades
            </button>
            {filtered.map((c) => (
              <button
                key={c}
                onClick={() => handleSelect(c)}
                className={`w-full text-left px-3 py-2 text-xs hover:bg-surface transition-colors ${c === value ? 'font-semibold text-accent bg-accent/5' : 'text-slate-600'}`}
              >
                {c}
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="px-3 py-3 text-xs text-slate-400 text-center">Nenhuma cidade encontrada</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
