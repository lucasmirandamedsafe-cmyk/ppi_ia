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

const STRIPE = ['#1B3A6B', '#1B7A4B', '#D97706', '#7C3AED', '#EC4899', '#F97316']

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center px-8">
      <div
        className="w-12 h-12 rounded-2xl flex items-center justify-center mb-5"
        style={{ background: 'rgba(27,58,107,0.08)', border: '1px solid rgba(27,58,107,0.12)' }}
      >
        <FileText className="w-5 h-5" style={{ color: '#1B3A6B' }} />
      </div>
      <p className="text-[13px] font-semibold text-slate-700 mb-1.5">Nenhuma consulta adicionada</p>
      <p className="text-[12px] text-slate-400 max-w-xs leading-relaxed">
        Adicione perguntas acima para montar seu relatório. Com 2 ou mais itens, você poderá gerar uma síntese cruzada com IA.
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
  const hasLoading = items.some((i) => i.status === 'loading')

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
        setItems((prev) => prev.map((item) =>
          item.id === id ? { ...item, status: 'ready', analysis: json as AnalysisResponse } : item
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
    <div className="flex flex-col h-full overflow-y-auto" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
      {/* ── PAGE HEADER ─────────────────────────────────────────────── */}
      <header className="shrink-0 bg-white border-b border-slate-200">
        {/* Multicolor stripe */}
        <div className="flex h-[3px]">
          {STRIPE.map((c) => <div key={c} className="flex-1" style={{ background: c }} />)}
        </div>

        <div className="max-w-3xl mx-auto px-6 py-5 flex items-end justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-1">
              Piauí Primeira Infância · Inteligência de Dados
            </p>
            <h1
              className="text-xl font-bold tracking-tight"
              style={{ color: '#1B3A6B', fontFamily: "'Barlow Condensed', sans-serif", letterSpacing: '-0.01em' }}
            >
              Relatório de Análise
            </h1>
          </div>

          {items.length > 0 && (
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-slate-400 tabular-nums">
                {readyItems.length} {readyItems.length === 1 ? 'consulta pronta' : 'consultas prontas'}
                {hasLoading && ' · processando…'}
              </span>
              <button
                onClick={handleClear}
                className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-red-500 transition-colors px-2.5 py-1.5 rounded-lg hover:bg-red-50 border border-transparent hover:border-red-100"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpar tudo
              </button>
            </div>
          )}
        </div>
      </header>

      {/* ── MAIN CONTENT ─────────────────────────────────────────────── */}
      <div className="flex-1 max-w-3xl mx-auto w-full px-6 py-8 space-y-6">

        {/* ── INPUT ─────────────────────────────────────────────────── */}
        <div
          className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2">
            <Plus className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">
              Nova consulta
            </span>
          </div>
          <div className="flex gap-0">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleAdd() }}
              placeholder="Descreva o que você quer analisar para o relatório…"
              disabled={inputLoading}
              className="flex-1 bg-transparent px-5 py-4 text-[13.5px] text-slate-700 placeholder-slate-400 focus:outline-none disabled:opacity-50"
            />
            <div className="flex items-center pr-4">
              <button
                onClick={handleAdd}
                disabled={!input.trim() || inputLoading}
                className="flex items-center gap-1.5 text-[12px] font-semibold text-white rounded-xl px-4 py-2.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: input.trim() && !inputLoading ? '#1B3A6B' : '#94a3b8' }}
              >
                {inputLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                Adicionar
              </button>
            </div>
          </div>
        </div>

        {/* ── ITEMS ─────────────────────────────────────────────────── */}
        {items.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="space-y-3">
            {items.map((item, i) => (
              <div
                key={item.id}
                style={{ animation: 'step-in 0.35s cubic-bezier(0.22,1,0.36,1) both' }}
              >
                {/* Item header label */}
                <div className="flex items-center gap-2 mb-1.5 px-1">
                  <span
                    className="text-[10px] font-bold uppercase tracking-[0.15em]"
                    style={{ color: STRIPE[i % STRIPE.length] }}
                  >
                    Consulta {String(i + 1).padStart(2, '0')}
                  </span>
                  <div className="flex-1 h-px" style={{ background: STRIPE[i % STRIPE.length] + '25' }} />
                </div>
                <ReportItemCard item={item} index={i} onRemove={handleRemove} />
              </div>
            ))}
          </div>
        )}

        {/* ── GENERATE ANALYSIS ─────────────────────────────────────── */}
        {readyItems.length >= 2 && !synthesis && (
          <div
            className="rounded-2xl border overflow-hidden"
            style={{
              background: 'linear-gradient(135deg, #0f1f3d 0%, #1B3A6B 100%)',
              borderColor: 'rgba(255,255,255,0.08)',
              boxShadow: '0 4px 24px rgba(27,58,107,0.25)',
              animation: 'step-in 0.4s cubic-bezier(0.22,1,0.36,1) both',
            }}
          >
            <div className="flex h-[3px]">
              {STRIPE.map((c) => <div key={c} className="flex-1" style={{ background: c }} />)}
            </div>
            <div className="px-6 py-5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/50 mb-1">IA · Análise Cruzada</p>
                <p className="text-[14px] font-semibold text-white">
                  {readyItems.length} consultas prontas para síntese
                </p>
                <p className="text-[11px] text-white/50 mt-0.5">
                  Gere uma análise integrada com achados e recomendações
                </p>
              </div>
              <button
                onClick={handleGenerateAnalysis}
                disabled={analysisLoading}
                className="flex items-center gap-2 text-[12.5px] font-bold rounded-xl px-5 py-2.5 transition-all disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
                style={{ background: '#2DBE7A', color: '#fff' }}
              >
                {analysisLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                {analysisLoading ? 'Analisando…' : 'Gerar Síntese'}
              </button>
            </div>
          </div>
        )}

        {/* ── ERROR ─────────────────────────────────────────────────── */}
        {analysisError && (
          <div
            className="flex gap-3 rounded-2xl p-4 border"
            style={{ background: '#fff5f5', borderColor: 'rgba(239,68,68,0.2)' }}
          >
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <p className="text-[13px] text-red-600">{analysisError}</p>
          </div>
        )}

        {/* ── SYNTHESIS ─────────────────────────────────────────────── */}
        {synthesis && (
          <div className="space-y-3" style={{ animation: 'step-in 0.45s cubic-bezier(0.22,1,0.36,1) both' }}>

            {/* Síntese */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="flex h-[3px]">
                {STRIPE.map((c) => <div key={c} className="flex-1" style={{ background: c }} />)}
              </div>
              <div className="px-5 py-4">
                <div className="flex items-center gap-2 mb-3">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-emerald-700">Síntese</span>
                </div>
                <p className="text-[14px] text-slate-800 leading-relaxed">{synthesis.synthesis}</p>
              </div>
            </div>

            {/* Achados */}
            {synthesis.keyFindings.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-amber-100 bg-amber-50/60 flex items-center gap-2">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
                  <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-amber-700">
                    Principais Achados
                  </span>
                </div>
                <div className="px-5 py-1 divide-y divide-slate-100">
                  {synthesis.keyFindings.map((finding, i) => (
                    <div key={i} className="flex gap-4 py-3.5">
                      <span className="text-[11px] font-bold tabular-nums text-amber-500 shrink-0 mt-0.5 w-4">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <p className="text-[13px] text-slate-700 leading-relaxed">{finding}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recomendações */}
            {synthesis.recommendations.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b bg-blue-50/60 flex items-center gap-2"
                  style={{ borderColor: 'rgba(27,58,107,0.08)' }}>
                  <Target className="w-3.5 h-3.5" style={{ color: '#1B3A6B' }} />
                  <span className="text-[10px] font-bold uppercase tracking-[0.15em]" style={{ color: '#1B3A6B' }}>
                    Recomendações
                  </span>
                </div>
                <div className="px-5 py-1 divide-y divide-slate-100">
                  {synthesis.recommendations.map((rec, i) => (
                    <div key={i} className="flex gap-4 py-3.5">
                      <span
                        className="text-[11px] font-bold tabular-nums shrink-0 mt-0.5 w-4"
                        style={{ color: '#1B3A6B' }}
                      >
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <p className="text-[13px] text-slate-700 leading-relaxed">{rec}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-between pt-1">
              <button
                onClick={handleGenerateAnalysis}
                disabled={analysisLoading}
                className="text-[11px] font-medium text-slate-400 hover:text-slate-700 transition-colors"
              >
                Regenerar síntese
              </button>
              <button
                onClick={() => setShowPDFModal(true)}
                className="flex items-center gap-1.5 text-[12px] font-semibold rounded-xl px-4 py-2 transition-all border"
                style={{ color: '#1B3A6B', background: 'rgba(27,58,107,0.06)', borderColor: 'rgba(27,58,107,0.15)' }}
              >
                <FileDown className="w-3.5 h-3.5" />
                Exportar PDF
              </button>
            </div>
          </div>
        )}

        <div className="pb-8" />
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
