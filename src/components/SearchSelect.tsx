'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Search, X } from 'lucide-react'

export interface SelectOption { value: string; label: string }

function norm(s: string) {
  return (s || '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

interface Props {
  label: string
  value: string
  options: SelectOption[]
  placeholder?: string
  onChange: (value: string) => void
}

/* Dropdown com campo de busca (combobox), tema escuro p/ o header. */
export default function SearchSelect({ label, value, options, placeholder = 'Todos', onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const selectedLabel = options.find(o => o.value === value)?.label ?? placeholder

  const filtered = useMemo(() => {
    const nq = norm(q)
    return nq ? options.filter(o => norm(o.label).includes(nq)) : options
  }, [q, options])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  useEffect(() => {
    if (open) { setQ(''); setTimeout(() => inputRef.current?.focus(), 0) }
  }, [open])

  const pick = (v: string) => { onChange(v); setOpen(false) }

  return (
    <div ref={rootRef} className="flex flex-col gap-0.5 relative" style={{ minWidth: 160 }}>
      <span style={{ fontSize: 8, letterSpacing: '0.14em' }} className="font-bold uppercase text-slate-400">{label}</span>

      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        style={{
          fontSize: 12, fontFamily: 'Barlow, sans-serif', fontWeight: 600,
          padding: '5px 10px', height: 30,
        }}
        className="flex items-center justify-between gap-2 w-full rounded-lg border border-border bg-surface hover:border-accent/40 transition-colors"
      >
        <span className="truncate" style={{ color: value ? '#1B3A6B' : '#94A3B8' }}>{selectedLabel}</span>
        <span className="flex items-center gap-1 shrink-0 text-slate-400">
          {value && (
            <X className="w-3.5 h-3.5 hover:text-red-500"
              onClick={e => { e.stopPropagation(); pick('') }} />
          )}
          <ChevronDown className="w-3.5 h-3.5" />
        </span>
      </button>

      {open && (
        <div
          className="absolute z-50 top-full mt-1 left-0 right-0 rounded-lg shadow-xl overflow-hidden"
          style={{ background: '#fff', border: '1px solid #E2E8F0', minWidth: 200 }}
        >
          <div className="flex items-center gap-1.5 px-2 py-1.5 border-b border-gray-100">
            <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <input
              ref={inputRef}
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Pesquisar…"
              style={{ fontSize: 12, fontFamily: 'Barlow, sans-serif', color: '#0D1F3C' }}
              className="w-full outline-none bg-transparent"
            />
          </div>
          <div className="overflow-auto" style={{ maxHeight: 240 }}>
            <button
              type="button"
              onClick={() => pick('')}
              className="w-full text-left px-3 py-1.5 hover:bg-gray-100"
              style={{ fontSize: 12, fontFamily: 'Barlow, sans-serif', color: !value ? '#1B3A6B' : '#475569', fontWeight: !value ? 700 : 500 }}
            >
              {placeholder}
            </button>
            {filtered.map(o => (
              <button
                key={o.value}
                type="button"
                onClick={() => pick(o.value)}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100"
                style={{ fontSize: 12, fontFamily: 'Barlow, sans-serif', color: o.value === value ? '#1B3A6B' : '#334155', fontWeight: o.value === value ? 700 : 500 }}
              >
                {o.label}
              </button>
            ))}
            {filtered.length === 0 && (
              <div className="px-3 py-3 text-center text-gray-400" style={{ fontSize: 12 }}>Nenhuma cidade encontrada</div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
