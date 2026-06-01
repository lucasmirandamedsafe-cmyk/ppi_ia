'use client'

import { useState, useCallback, useEffect } from 'react'
import { Plus, Sparkles, Trash2, FileText, Lightbulb, Target, AlertCircle, Loader2, FileDown } from 'lucide-react'
import type { ReportItem, AnalysisResponse } from '@/types'
import ReportItemCard from './ReportItemCard'
import ReportPDFModal from './ReportPDFModal'

interface Synthesis {
  synthesis: string
  keyFindings: string[]
  recommendations: string[]
}

interface Props {
  onItemCountChange?: (count: number) => void
}

function generateId() {
  return Math.random().toString(36).slice(2, 10)
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center px-8">
      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center mb-5 shadow-lg shadow-emerald-500/20">
        <FileText className="w-7 h-7 text-white" />
      </div>
      <h3 className="text-base font-semibold text-slate-900 mb-2">Construtor de Relatórios</h3>
      <p className="text-sm text-slate-500 max-w-sm leading-relaxed">
        Adicione perguntas acima para montar seu relatório. Após adicionar 2 ou mais itens,
        você poderá gerar uma análise cruzada dos dados.
      </p>
    </div>
  )
}

export default function ReportBuilder({ onItemCountChange }: Props) {
  const [items, setItems] = useState<ReportItem[]>([])
  const [input, setInput] = useState('')
  const [inputLoading, setInputLoading] = useState(false)
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [synthesis, setSynthesis] = useState<Synthesis | null>(null)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const [showPDFModal, setShowPDFModal] = useState(false)

  const readyItems = items.filter((i) => i.status === 'ready')

  useEffect(() => {
    onItemCountChange?.(readyItems.length)
  }, [readyItems.length, onItemCountChange])

  const handleAdd = useCallback(async () => {
    const q = input.trim()
    if (!q || inputLoading) return
    setInput('')
    setInputLoading(true)
    setSynthesis(null)
    setAnalysisError(null)

    const id = generateId()
    setItems((prev) => [...prev, { id, question: q, status: 'loading' }])

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q }),
      })
      const json = await res.json()
      if (!res.ok || json.error) {
        setItems((prev) => prev.map((item) =>
          item.id === id ? { ...item, status: 'error', error: json.error ?? 'Erro desconhecido' } : item
        ))
      } else {
        const analysis: AnalysisResponse = json
        setItems((prev) => prev.map((item) =>
          item.id === id ? { ...item, status: 'ready', analysis } : item
        ))
      }
    } catch {
      setItems((prev) => prev.map((item) =>
        item.id === id ? { ...item, status: 'error', error: 'Falha de conexão. Tente novamente.' } : item
      ))
    } finally {
      setInputLoading(false)
    }
  }, [input, inputLoading])

  const handleRemove = useCallback((id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id))
    setSynthesis(null)
    setAnalysisError(null)
  }, [])

  const handleClear = useCallback(() => {
    setItems([])
    setSynthesis(null)
    setAnalysisError(null)
  }, [])

  const handleGenerateAnalysis = useCallback(async () => {
    if (readyItems.length < 2 || analysisLoading) return
    setAnalysisLoading(true)
    setAnalysisError(null)
    setSynthesis(null)

    try {
      const payload = {
        items: readyItems.map((item) => ({
          question: item.question,
          answer: item.analysis!.answer,
          insights: item.analysis!.insights,
          data: item.analysis!.data,
        })),
      }
      const res = await fetch('/api/report-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok || json.error) {
        setAnalysisError(json.error ?? 'Erro ao gerar análise.')
      } else {
        setSynthesis(json as Synthesis)
      }
    } catch {
      setAnalysisError('Falha de conexão. Tente novamente.')
    } finally {
      setAnalysisLoading(false)
    }
  }, [readyItems, analysisLoading])

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="max-w-3xl mx-auto w-full px-6 py-8 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Relatório</h2>
            {items.length > 0 && (
              <p className="text-xs text-slate-500 mt-0.5">
                {readyItems.length} {readyItems.length === 1 ? 'item pronto' : 'itens prontos'}
                {items.some((i) => i.status === 'loading') && ' · carregando...'}
              </p>
            )}
          </div>
          {items.length > 0 && (
            <button
              onClick={handleClear}
              className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-red-600 hover:bg-red-400/10 rounded-lg px-3 py-2 transition-all"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpar
            </button>
          )}
        </div>

        {/* Input row */}
        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleAdd() }}
            placeholder="Descreva o que você quer analisar..."
            disabled={inputLoading}
            className="flex-1 bg-surface border border-border rounded-xl px-4 py-3 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-accent/50 transition-colors disabled:opacity-60"
          />
          <button
            onClick={handleAdd}
            disabled={!input.trim() || inputLoading}
            className="flex items-center gap-2 bg-accent hover:bg-accent/80 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-xl px-4 py-3 transition-all whitespace-nowrap"
          >
            {inputLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            Adicionar
          </button>
        </div>

        {/* Items */}
        {items.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="space-y-4">
            {items.map((item, i) => (
              <ReportItemCard key={item.id} item={item} index={i} onRemove={handleRemove} />
            ))}
          </div>
        )}

        {/* Generate Analysis button */}
        {readyItems.length >= 2 && !synthesis && (
          <div className="flex justify-center pt-2">
            <button
              onClick={handleGenerateAnalysis}
              disabled={analysisLoading}
              className="flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold rounded-xl px-6 py-3 transition-all shadow-lg shadow-emerald-500/20 text-sm"
            >
              {analysisLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {analysisLoading ? 'Analisando...' : 'Gerar Análise'}
            </button>
          </div>
        )}

        {/* Analysis error */}
        {analysisError && (
          <div className="flex gap-3 bg-red-50 border border-red-200 rounded-xl p-4">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <p className="text-sm text-red-600">{analysisError}</p>
          </div>
        )}

        {/* Synthesis */}
        {synthesis && (
          <div className="space-y-4 animate-slide-up">
            {/* Synthesis text */}
            <div className="bg-card border border-emerald-500/30 rounded-xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">Síntese</span>
              </div>
              <p className="text-slate-800 leading-relaxed text-[15px]">{synthesis.synthesis}</p>
            </div>

            {/* Key Findings */}
            {synthesis.keyFindings.length > 0 && (
              <div className="bg-card border border-border rounded-xl p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Lightbulb className="w-4 h-4 text-amber-600" />
                  <span className="text-xs font-semibold text-amber-600 uppercase tracking-wider">Principais Achados</span>
                </div>
                <ul className="space-y-3">
                  {synthesis.keyFindings.map((finding, i) => (
                    <li key={i} className="flex gap-3 text-sm text-slate-700 leading-relaxed">
                      <span className="w-5 h-5 rounded-full bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-amber-600 text-xs font-bold shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      {finding}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Recommendations */}
            {synthesis.recommendations.length > 0 && (
              <div className="bg-card border border-border rounded-xl p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Target className="w-4 h-4 text-blue-600" />
                  <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider">Recomendações</span>
                </div>
                <ul className="space-y-3">
                  {synthesis.recommendations.map((rec, i) => (
                    <li key={i} className="flex gap-3 text-sm text-slate-700 leading-relaxed">
                      <span className="w-5 h-5 rounded-full bg-blue-400/10 border border-blue-400/30 flex items-center justify-center text-blue-600 text-xs font-bold shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      {rec}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-between pt-1">
              <button
                onClick={handleGenerateAnalysis}
                disabled={analysisLoading}
                className="text-xs text-slate-500 hover:text-slate-700 transition-colors"
              >
                Gerar nova análise
              </button>
              <button
                onClick={() => setShowPDFModal(true)}
                className="flex items-center gap-1.5 text-xs bg-surface hover:bg-surface/70 border border-border hover:border-accent/40 text-slate-700 hover:text-slate-900 rounded-lg px-3 py-2 transition-all font-medium"
              >
                <FileDown className="w-3.5 h-3.5" />
                Gerar PDF
              </button>
            </div>
          </div>
        )}
      </div>

      {showPDFModal && synthesis && (
        <ReportPDFModal
          items={items}
          synthesis={synthesis}
          onClose={() => setShowPDFModal(false)}
        />
      )}
    </div>
  )
}
