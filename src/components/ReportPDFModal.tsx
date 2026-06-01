'use client'

import { useState, useCallback } from 'react'
import { X, FileDown, Loader2, CheckSquare, Square } from 'lucide-react'
import logoSrc from '@/logo-ppi.svg'
import type { ReportItem } from '@/types'

interface Synthesis {
  synthesis: string
  keyFindings: string[]
  recommendations: string[]
}

interface Props {
  items: ReportItem[]
  synthesis: Synthesis
  onClose: () => void
}

interface ItemSelection {
  include: boolean
  chart: boolean
  insights: boolean
}

export default function ReportPDFModal({ items, synthesis, onClose }: Props) {
  const readyItems = items.filter((i) => i.status === 'ready')

  const [includeSynthesis, setIncludeSynthesis] = useState(true)
  const [includeFindings, setIncludeFindings] = useState(true)
  const [includeRecommendations, setIncludeRecommendations] = useState(true)
  const [itemSel, setItemSel] = useState<Record<string, ItemSelection>>(() =>
    Object.fromEntries(readyItems.map((i) => [i.id, { include: true, chart: true, insights: true }]))
  )
  const [generating, setGenerating] = useState(false)

  const setItem = (id: string, patch: Partial<ItemSelection>) =>
    setItemSel((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))

  const Checkbox = ({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) => (
    <button
      onClick={onChange}
      className="flex items-center gap-2 text-sm text-slate-300 hover:text-white transition-colors text-left"
    >
      {checked
        ? <CheckSquare className="w-4 h-4 text-accent shrink-0" />
        : <Square className="w-4 h-4 text-slate-600 shrink-0" />}
      {label}
    </button>
  )

  const generate = useCallback(async () => {
    setGenerating(true)
    try {
      const { default: jsPDF } = await import('jspdf')
      const { default: html2canvas } = await import('html2canvas')

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      const pageW = 210
      const pageH = 297
      const margin = 15
      const contentW = pageW - margin * 2
      let y = margin

      const checkPage = (needed = 10) => {
        if (y + needed > pageH - margin) {
          doc.addPage()
          y = margin
        }
      }

      const addText = (text: string, opts: {
        size?: number; bold?: boolean; color?: [number, number, number]; maxWidth?: number; lineHeight?: number
      } = {}) => {
        const { size = 10, bold = false, color = [226, 232, 240], maxWidth = contentW, lineHeight = 1.4 } = opts
        doc.setFontSize(size)
        doc.setFont('helvetica', bold ? 'bold' : 'normal')
        doc.setTextColor(...color)
        const lines = doc.splitTextToSize(text, maxWidth)
        const blockH = lines.length * size * 0.352778 * lineHeight
        checkPage(blockH + 4)
        doc.text(lines, margin, y)
        y += blockH + 2
      }

      const addDivider = () => {
        checkPage(6)
        doc.setDrawColor(42, 45, 62)
        doc.line(margin, y, pageW - margin, y)
        y += 4
      }

      const addSectionHeader = (label: string, color: [number, number, number]) => {
        checkPage(12)
        doc.setFillColor(...color, 0.15 as unknown as number)
        doc.setDrawColor(...color)
        doc.roundedRect(margin, y, contentW, 7, 1, 1, 'S')
        doc.setFontSize(8)
        doc.setFont('helvetica', 'bold')
        doc.setTextColor(...color)
        doc.text(label.toUpperCase(), margin + 3, y + 4.5)
        y += 10
      }

      // ── Cover ──────────────────────────────────────────
      doc.setFillColor(17, 19, 31)
      doc.rect(0, 0, pageW, pageH, 'F')

      // Logo on white background
      try {
        const imgEl = new window.Image()
        imgEl.crossOrigin = 'anonymous'
        await new Promise<void>((resolve) => {
          imgEl.onload = () => resolve()
          imgEl.onerror = () => resolve()
          imgEl.src = logoSrc.src
        })
        if (imgEl.complete && imgEl.naturalWidth > 0) {
          const cvs = document.createElement('canvas')
          cvs.width = imgEl.naturalWidth
          cvs.height = imgEl.naturalHeight
          const ctx = cvs.getContext('2d')!
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, cvs.width, cvs.height)
          ctx.drawImage(imgEl, 0, 0)
          const logoData = cvs.toDataURL('image/png')
          const logoW = 80
          const logoH = logoW * (imgEl.naturalHeight / imgEl.naturalWidth)
          doc.addImage(logoData, 'PNG', margin, 28, logoW, logoH)
          y = 28 + logoH + 10
        } else {
          y = 50
        }
      } catch { y = 50 }

      doc.setFontSize(16)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(226, 232, 240)
      doc.text('Relatório de Saúde Pública', margin, y)
      y += 8

      doc.setFontSize(9)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(100, 116, 139)
      doc.text(`Gerado em ${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}`, margin, y)
      y += 5
      doc.text(`${readyItems.filter((i) => itemSel[i.id]?.include).length} itens analisados`, margin, y)

      doc.addPage()
      doc.setFillColor(17, 19, 31)
      doc.rect(0, 0, pageW, pageH, 'F')
      y = margin

      // ── Items ─────────────────────────────────────────
      for (const [idx, item] of readyItems.entries()) {
        const sel = itemSel[item.id]
        if (!sel?.include || !item.analysis) continue

        checkPage(20)
        doc.setFontSize(9)
        doc.setFont('helvetica', 'bold')
        doc.setTextColor(99, 102, 241)
        doc.text(`Item ${idx + 1}`, margin, y)
        y += 5

        addText(item.question, { size: 11, bold: true, color: [226, 232, 240] })
        addText(item.analysis.answer, { size: 9, color: [148, 163, 184] })
        y += 2

        // Chart
        if (sel.chart) {
          const chartEl = document.querySelector(`[data-report-item="${item.id}"] .recharts-wrapper`) as HTMLElement | null
          if (chartEl) {
            try {
              const canvas = await html2canvas(chartEl, {
                backgroundColor: '#11131f',
                scale: 1.5,
                useCORS: true,
                logging: false,
              })
              const imgData = canvas.toDataURL('image/png')
              const ratio = canvas.width / canvas.height
              const imgW = Math.min(contentW, 160)
              const imgH = imgW / ratio
              checkPage(imgH + 6)
              doc.addImage(imgData, 'PNG', margin, y, imgW, imgH)
              y += imgH + 4
            } catch { /* skip chart if capture fails */ }
          }
        }

        // Insights
        if (sel.insights && item.analysis.insights.length > 0) {
          addSectionHeader('Insights', [251, 191, 36])
          item.analysis.insights.forEach((ins, i) => {
            addText(`${i + 1}. ${ins}`, { size: 9, color: [203, 213, 225] })
          })
          y += 2
        }

        addDivider()
      }

      // ── Synthesis ─────────────────────────────────────
      if (includeSynthesis) {
        addSectionHeader('Síntese', [52, 211, 153])
        addText(synthesis.synthesis, { size: 10, color: [226, 232, 240] })
        y += 3
      }

      if (includeFindings && synthesis.keyFindings.length > 0) {
        addSectionHeader('Principais Achados', [251, 191, 36])
        synthesis.keyFindings.forEach((f, i) => {
          addText(`${i + 1}. ${f}`, { size: 9, color: [203, 213, 225] })
        })
        y += 3
      }

      if (includeRecommendations && synthesis.recommendations.length > 0) {
        addSectionHeader('Recomendações', [96, 165, 250])
        synthesis.recommendations.forEach((r, i) => {
          addText(`${i + 1}. ${r}`, { size: 9, color: [203, 213, 225] })
        })
      }

      doc.save(`relatorio-saude-${new Date().toISOString().slice(0, 10)}.pdf`)
    } finally {
      setGenerating(false)
    }
  }, [itemSel, includeSynthesis, includeFindings, includeRecommendations, readyItems, synthesis])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-md max-h-[85vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <FileDown className="w-4 h-4 text-accent" />
            <span className="font-semibold text-white text-sm">Gerar PDF</span>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Synthesis section */}
          <div>
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-3">Análise Geral</p>
            <div className="space-y-2.5">
              <Checkbox checked={includeSynthesis} onChange={() => setIncludeSynthesis(v => !v)} label="Síntese" />
              <Checkbox checked={includeFindings} onChange={() => setIncludeFindings(v => !v)} label="Principais Achados" />
              <Checkbox checked={includeRecommendations} onChange={() => setIncludeRecommendations(v => !v)} label="Recomendações" />
            </div>
          </div>

          <div className="border-t border-border" />

          {/* Per-item */}
          <div>
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-3">Itens do Relatório</p>
            <div className="space-y-4">
              {readyItems.map((item, idx) => {
                const sel = itemSel[item.id]
                return (
                  <div key={item.id} className="space-y-2">
                    <Checkbox
                      checked={sel?.include ?? true}
                      onChange={() => setItem(item.id, { include: !sel?.include })}
                      label={`Item ${idx + 1}: ${item.question.length > 55 ? item.question.slice(0, 55) + '…' : item.question}`}
                    />
                    {sel?.include && (
                      <div className="ml-6 space-y-2">
                        <Checkbox
                          checked={sel.chart}
                          onChange={() => setItem(item.id, { chart: !sel.chart })}
                          label="Gráfico"
                        />
                        <Checkbox
                          checked={sel.insights}
                          onChange={() => setItem(item.id, { insights: !sel.insights })}
                          label="Insights"
                        />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-border">
          <button
            onClick={generate}
            disabled={generating}
            className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent/80 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold rounded-xl py-3 text-sm transition-all"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Gerando PDF...
              </>
            ) : (
              <>
                <FileDown className="w-4 h-4" />
                Baixar PDF
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
