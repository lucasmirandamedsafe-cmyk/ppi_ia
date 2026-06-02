'use client'

import { useRef, useEffect } from 'react'
import { ArrowUp, Loader2 } from 'lucide-react'

interface Props {
  value: string
  onChange: (v: string) => void
  onSubmit: (question: string) => void
  loading: boolean
}

export default function ChatInput({ value, onChange, onSubmit, loading }: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`
    }
  }, [value])

  function handleSubmit() {
    const q = value.trim()
    if (!q || loading) return
    onSubmit(q)
    onChange('')
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  const hasValue = value.trim().length > 0

  return (
    <div className="relative bg-white border border-border rounded-2xl shadow-[0_2px_16px_rgba(27,58,107,0.08)] focus-within:border-navy/25 focus-within:shadow-[0_4px_24px_rgba(27,58,107,0.12)] transition-all duration-200">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Faça uma pergunta sobre os dados de saúde pública..."
        rows={1}
        disabled={loading}
        className="w-full bg-transparent text-slate-800 placeholder-slate-400 text-[14px] resize-none rounded-2xl px-5 py-4 pr-14 focus:outline-none disabled:opacity-50 leading-relaxed"
      />
      <button
        onClick={handleSubmit}
        disabled={!hasValue || loading}
        className={`absolute right-3 bottom-3 w-9 h-9 flex items-center justify-center rounded-xl transition-all duration-150 ${
          hasValue && !loading
            ? 'bg-navy text-white shadow-sm hover:bg-navy-light active:scale-95'
            : 'bg-surface text-slate-400 cursor-not-allowed'
        }`}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <ArrowUp className="w-4 h-4" />
        )}
      </button>
    </div>
  )
}
