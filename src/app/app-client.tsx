'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { AlertCircle } from 'lucide-react'
import Image from 'next/image'
import logo from '@/logo-ppi.svg'
import Sidebar from '@/components/Sidebar'
import ChatInput from '@/components/ChatInput'
import AnalysisResult from '@/components/AnalysisResult'
import AuthPage from '@/components/AuthPage'
import DashboardView from '@/components/DashboardView'
import ReportBuilder from '@/components/ReportBuilder'
import RelatorioDashboard from '@/components/RelatorioDashboard'
import DashboardGeral from '@/components/DashboardGeral'
import type { Message, AnalysisResponse, ChartConfig } from '@/types'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { saveChart as apiSaveChart, loadCharts, type DashboardChart } from '@/lib/dashboard'

function generateId() {
  return Math.random().toString(36).slice(2, 10)
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="h-3 shimmer rounded w-24" />
        <div className="h-4 shimmer rounded w-full" />
        <div className="h-4 shimmer rounded w-4/5" />
        <div className="h-4 shimmer rounded w-3/5" />
      </div>
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="h-3 shimmer rounded w-20" />
        <div className="h-48 shimmer rounded" />
      </div>
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="h-3 shimmer rounded w-16" />
        <div className="h-4 shimmer rounded w-full" />
        <div className="h-4 shimmer rounded w-5/6" />
        <div className="h-4 shimmer rounded w-4/5" />
      </div>
    </div>
  )
}

const EMPTY_EXAMPLES = [
  { icon: '📅', q: 'Quais meses tiveram mais nascimentos em 2024?' },
  { icon: '💉', q: 'Cobertura vacinal de BCG por município em 2024' },
  { icon: '👶', q: 'Top 10 municípios com maior mortalidade neonatal em 2023' },
  { icon: '📈', q: 'Tendência de nascimentos por ano entre 2022 e 2025' },
]

function EmptyState({ onExample }: { onExample: (q: string) => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-full px-8">
      {/* Logo */}
      <div className="reveal mb-6" style={{ ['--i' as string]: 0 }}>
        <div className="bg-white rounded-2xl px-8 py-4 shadow-md shadow-slate-200/80 ring-1 ring-border/50">
          <Image src={logo} alt="Piauí Primeira Infância" height={64} priority />
        </div>
      </div>

      {/* Data strip */}
      <div className="reveal flex items-center gap-4 mb-7 text-[11px] text-slate-400 font-medium tabular-nums" style={{ ['--i' as string]: 1 }}>
        <span>225 municípios</span>
        <span className="w-1 h-1 rounded-full bg-border" aria-hidden />
        <span>Nascidos vivos · Mortalidade · Vacinal</span>
        <span className="w-1 h-1 rounded-full bg-border" aria-hidden />
        <span>2022 – 2026</span>
      </div>

      {/* Example cards */}
      <div className="reveal grid grid-cols-2 gap-2.5 w-full max-w-[480px]" style={{ ['--i' as string]: 2 }}>
        {EMPTY_EXAMPLES.map(({ q }) => (
          <button
            key={q}
            onClick={() => onExample(q)}
            className="group text-left bg-card hover:bg-surface border border-border hover:border-navy/20 rounded-xl px-4 py-3.5 transition-all"
          >
            <span className="text-[12.5px] text-slate-600 group-hover:text-slate-800 leading-snug block">
              {q}
            </span>
          </button>
        ))}
      </div>

      <p className="reveal mt-6 text-[11px] text-slate-400 text-center" style={{ ['--i' as string]: 3 }}>
        Pressione <kbd className="mx-0.5 px-1.5 py-0.5 rounded bg-surface border border-border text-slate-500 font-mono text-[10px]">Enter</kbd> para enviar · <kbd className="mx-0.5 px-1.5 py-0.5 rounded bg-surface border border-border text-slate-500 font-mono text-[10px]">Shift+Enter</kbd> para nova linha
      </p>
    </div>
  )
}

export default function AppClient() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [view, setView] = useState<'chat' | 'dashboard' | 'report' | 'relatorio-dashboard' | 'dashboard-geral'>('chat')
  const [reportCount, setReportCount] = useState(0)
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(false)
  const [dashboardCharts, setDashboardCharts] = useState<DashboardChart[]>([])
  const bottomRef = useRef<HTMLDivElement>(null)

  // Auth state + load dashboard
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user ?? null
      setUser(u)
      if (u) loadCharts(u.id).then(setDashboardCharts).catch(console.error)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_ev, session) => {
      const u = session?.user ?? null
      setUser(u)
      if (u) loadCharts(u.id).then(setDashboardCharts).catch(console.error)
    })
    return () => subscription.unsubscribe()
  }, [])

  const handleSaveChart = useCallback(async (
    title: string,
    config: ChartConfig,
    data: Record<string, unknown>[],
    question: string,
    insights: string[],
    page: number,
  ) => {
    if (!user) return
    const pageCharts = dashboardCharts.filter((c) => c.page === page)
    const position = pageCharts.length
    const saved = await apiSaveChart({ user_id: user.id, title, question, chart_config: config, chart_data: data, insights, page, position })
    setDashboardCharts((prev) => [...prev, saved])
  }, [user, dashboardCharts])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const submitQuestion = useCallback(
    async (question: string) => {
      if (loading) return

      const userMsg: Message = { id: generateId(), role: 'user', content: question }
      const loadingMsg: Message = { id: generateId(), role: 'assistant', content: '', loading: true }

      setMessages((prev) => [...prev, userMsg, loadingMsg])
      setLoading(true)

      try {
        const res = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question }),
        })

        const json = await res.json()

        if (!res.ok || json.error) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === loadingMsg.id
                ? { ...m, loading: false, error: json.error ?? 'Erro desconhecido' }
                : m,
            ),
          )
          return
        }

        const analysis: AnalysisResponse = json
        setMessages((prev) =>
          prev.map((m) =>
            m.id === loadingMsg.id
              ? { ...m, loading: false, content: analysis.answer, analysis }
              : m,
          ),
        )
      } catch {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === loadingMsg.id
              ? { ...m, loading: false, error: 'Falha de conexão. Tente novamente.' }
              : m,
          ),
        )
      } finally {
        setLoading(false)
      }
    },
    [loading],
  )

  // Auth loading
  if (user === undefined) {
    return (
      <div className="min-h-screen bg-transparent flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (user === null) {
    return <AuthPage onAuth={() => {}} />
  }

  return (
    <div className="flex h-screen bg-transparent">
      <Sidebar
        messages={messages}
        onClear={() => setMessages([])}
        user={user}
        view={view}
        onViewChange={setView}
        dashboardCount={dashboardCharts.length}
        reportCount={reportCount}
      />

      <main className="flex flex-col flex-1 min-w-0">
        {view === 'dashboard-geral' ? (
          <DashboardGeral />
        ) : view === 'dashboard' ? (
          <DashboardView
            user={user}
            charts={dashboardCharts}
            onChartsChange={setDashboardCharts}
            onGoToChat={() => setView('chat')}
          />
        ) : view === 'report' ? (
          <ReportBuilder onItemCountChange={setReportCount} />
        ) : view === 'relatorio-dashboard' ? (
          <RelatorioDashboard />
        ) : (
        <>
        <div className="flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <EmptyState onExample={submitQuestion} />
          ) : (
            <div className="max-w-3xl mx-auto px-6 py-8 space-y-6">
              {messages.map((msg) => (
                <div key={msg.id}>
                  {msg.role === 'user' ? (
                    <div className="flex justify-end">
                      <div className="max-w-[80%] bg-navy text-white rounded-2xl rounded-tr-sm px-4 py-3 shadow-sm shadow-navy/20">
                        <p className="text-sm leading-relaxed">{msg.content}</p>
                      </div>
                    </div>
                  ) : msg.loading ? (
                    <LoadingSkeleton />
                  ) : msg.error ? (
                    <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex gap-3">
                      <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium text-red-600 mb-1">
                          Não foi possível processar
                        </p>
                        <p className="text-xs text-red-500">{msg.error}</p>
                      </div>
                    </div>
                  ) : msg.analysis ? (
                    <AnalysisResult
                      analysis={msg.analysis}
                      question={messages[messages.indexOf(msg) - 1]?.content ?? ''}
                      existingPages={[...new Set(dashboardCharts.map((c) => c.page))].sort((a, b) => a - b).length > 0 ? [...new Set(dashboardCharts.map((c) => c.page))].sort((a, b) => a - b) : [1]}
                      onFollowup={submitQuestion}
                      onSaveChart={handleSaveChart}
                    />
                  ) : null}
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="border-t border-border/70 bg-base/70 frost px-6 py-4">
          <div className="max-w-3xl mx-auto">
            <ChatInput onSubmit={submitQuestion} loading={loading} />
          </div>
        </div>
        </>
        )}
      </main>
    </div>
  )
}
