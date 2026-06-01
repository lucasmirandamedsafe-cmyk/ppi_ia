'use client'

import { useEffect, useRef } from 'react'
import { X, Printer, Loader2 } from 'lucide-react'

interface Props {
  open: boolean
  loading: boolean
  html: string | null
  municipio: string | null
  error: string | null
  onClose: () => void
}

export default function RelatorioIAModal({ open, loading, html, municipio, error, onClose }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow
    if (win) { win.focus(); win.print() }
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col" style={{ background: 'rgba(13,31,60,.55)', backdropFilter: 'blur(2px)' }}>
      {/* barra de ações */}
      <div className="shrink-0 flex items-center justify-between px-5 py-3 bg-card border-b border-border">
        <div className="flex items-center gap-2">
          <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em' }} className="uppercase text-navy">
            Relatório IA
          </span>
          {municipio && !loading && (
            <span className="text-slate-400" style={{ fontSize: 12 }}>· {municipio}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {html && !loading && (
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-white transition-colors"
              style={{ background: '#2DBE7A', fontSize: 12, fontWeight: 700 }}
            >
              <Printer className="w-3.5 h-3.5" /> Imprimir / Salvar PDF
            </button>
          )}
          <button
            onClick={onClose}
            className="flex items-center justify-center rounded-lg border border-border bg-surface text-slate-500 hover:text-slate-700 transition-colors"
            style={{ width: 32, height: 32 }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* conteúdo */}
      <div className="flex-1 min-h-0 overflow-auto" style={{ background: '#dde1e8' }}>
        {loading ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-white">
            <Loader2 className="w-8 h-8 animate-spin" style={{ color: '#2DBE7A' }} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>Analisando os dados e gerando o relatório com IA…</span>
            <span style={{ fontSize: 12, opacity: .7 }}>Consultando demografia, saúde, nutrição, educação, parentalidade, segurança e mortalidade.</span>
          </div>
        ) : error ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-white">
            <span style={{ fontSize: 14, fontWeight: 700 }}>Não foi possível gerar o relatório</span>
            <span style={{ fontSize: 12, opacity: .8 }}>{error}</span>
          </div>
        ) : html ? (
          <iframe
            ref={iframeRef}
            srcDoc={html}
            title="Relatório"
            className="w-full h-full"
            style={{ border: 'none', background: '#dde1e8' }}
          />
        ) : null}
      </div>
    </div>
  )
}
