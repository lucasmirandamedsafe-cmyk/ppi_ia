'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { AlertCircle, Check } from 'lucide-react'
import Image from 'next/image'
import logo from '@/logo-ppi.svg'
import Sidebar from '@/components/Sidebar'
import ChatInput from '@/components/ChatInput'
import AnalysisResult from '@/components/AnalysisResult'
import AuthPage from '@/components/AuthPage'
import DashboardView from '@/components/DashboardView'
import ReportBuilder from '@/components/ReportBuilder'
import RelatorioDashboard from '@/components/RelatorioDashboard'
import PainelEducacao from '@/components/PainelEducacao'
import ApresentacaoDashboard from '@/components/ApresentacaoDashboard'
import DashboardGeral from '@/components/DashboardGeral'
import type { Message, AnalysisResponse, ChartConfig } from '@/types'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { canAccessApresentacao } from '@/lib/access'
import { saveChart as apiSaveChart, loadCharts, type DashboardChart } from '@/lib/dashboard'

function generateId() {
  return Math.random().toString(36).slice(2, 10)
}

// ponytail: bypass real login only in dev (NODE_ENV !== 'production'); remove if a shared local backend is needed
const DEV_USER = { id: '00000000-0000-0000-0000-000000000000', email: 'dev@local' } as User

const THINKING_STEPS = [
  {
    label: 'Pensando',
    detail: 'Interpretando sua pergunta',
    accent: '#7C3AED',
    bg: 'rgba(124,58,237,0.08)',
  },
  {
    label: 'Analisando base de dados',
    detail: 'Consultando PostgreSQL · MySQL',
    accent: '#0891B2',
    bg: 'rgba(8,145,178,0.08)',
  },
  {
    label: 'Formatando resposta',
    detail: 'Gerando insights e visualizações',
    accent: '#2DBE7A',
    bg: 'rgba(45,190,122,0.08)',
  },
]

function LoadingThinking() {
  const [phase, setPhase] = useState(0)

  useEffect(() => {
    const t1 = setTimeout(() => setPhase(1), 1700)
    const t2 = setTimeout(() => setPhase(2), 3600)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [])

  return (
    <div className="flex flex-col gap-3.5 py-1">
      {THINKING_STEPS.map((step, i) => {
        const isActive = phase === i
        const isDone   = phase > i
        const isPending = phase < i

        return (
          <div
            key={i}
            className="flex items-center gap-3"
            style={{
              opacity: isPending ? 0 : 1,
              transform: isPending ? 'translateY(8px)' : 'translateY(0)',
              transition: 'opacity 0.45s cubic-bezier(0.22,1,0.36,1), transform 0.45s cubic-bezier(0.22,1,0.36,1)',
              pointerEvents: isPending ? 'none' : 'auto',
            }}
          >
            {/* Orb de status */}
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all duration-500"
              style={{ background: isDone ? '#f1f5f9' : step.bg }}
            >
              {isDone ? (
                <Check className="w-3.5 h-3.5 text-slate-400" strokeWidth={2.5} />
              ) : isActive ? (
                <div
                  className="w-2.5 h-2.5 rounded-full"
                  style={{
                    background: step.accent,
                    animation: 'pulse 1.2s ease-in-out infinite',
                    boxShadow: `0 0 0 0 ${step.accent}`,
                  }}
                />
              ) : (
                <div className="w-2.5 h-2.5 rounded-full bg-slate-200" />
              )}
            </div>

            {/* Texto */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="text-sm font-medium transition-colors duration-400"
                  style={{ color: isDone ? '#94a3b8' : isActive ? '#1e293b' : '#cbd5e1' }}
                >
                  {step.label}
                </span>

                {/* Pontos animados no step ativo */}
                {isActive && (
                  <span className="flex items-center gap-[3px] mt-px">
                    {[0, 1, 2].map((d) => (
                      <span
                        key={d}
                        className="block w-1 h-1 rounded-full"
                        style={{
                          background: step.accent,
                          animation: `thinking-dot 1.1s ease-in-out ${d * 0.18}s infinite`,
                        }}
                      />
                    ))}
                  </span>
                )}
              </div>

              {/* Detalhe só no step ativo */}
              {isActive && (
                <p
                  className="text-[11px] mt-0.5 tracking-wide"
                  style={{
                    color: '#94a3b8',
                    animation: 'step-in 0.35s cubic-bezier(0.22,1,0.36,1) forwards',
                  }}
                >
                  {step.detail}
                </p>
              )}
            </div>

            {/* Linha de tempo conectora (exceto no último) */}
            {i < THINKING_STEPS.length - 1 && (
              <div className="absolute left-4 mt-8 w-px hidden" />
            )}
          </div>
        )
      })}
    </div>
  )
}

const EMPTY_EXAMPLES = [
  {
    label: 'Segurança',
    accent: '#EC4899',
    bg: 'rgba(236,72,153,0.07)',
    q: 'Quantas famílias estão em insegurança alimentar em Teresina?',
  },
  {
    label: 'Saúde',
    accent: '#1B7A4B',
    bg: 'rgba(27,122,75,0.07)',
    q: 'Qual o percentual de gestantes de alto risco no estado?',
  },
  {
    label: 'Nutrição',
    accent: '#D97706',
    bg: 'rgba(217,119,6,0.08)',
    q: 'Quantas crianças estão com baixo peso em Parnaíba?',
  },
  {
    label: 'Educação',
    accent: '#1B3A6B',
    bg: 'rgba(27,58,107,0.07)',
    q: 'Qual a taxa de matrícula escolar das crianças de 0 a 6 anos?',
  },
]

function EmptyState({ onFill }: { onFill: (q: string) => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-full px-8 select-none">

      {/* Logo compacto */}
      <div className="reveal mb-3" style={{ ['--i' as string]: 0 }}>
        <Image src={logo} alt="Piauí Primeira Infância" height={48} priority />
      </div>

      {/* Tagline */}
      <p className="reveal mb-1 text-[13px] font-semibold text-navy/80 tracking-wide" style={{ ['--i' as string]: 1 }}>
        Análise de dados com IA
      </p>

      {/* Data strip */}
      <div className="reveal flex items-center gap-3 mb-8 text-[11px] text-slate-400 font-medium" style={{ ['--i' as string]: 2 }}>
        <span>225 municípios</span>
        <span className="w-1 h-1 rounded-full bg-slate-300" aria-hidden />
        <span>Nascidos vivos · Mortalidade · Vacinal</span>
        <span className="w-1 h-1 rounded-full bg-slate-300" aria-hidden />
        <span>2022 – 2026</span>
      </div>

      {/* Suggestion label */}
      <p className="reveal mb-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400" style={{ ['--i' as string]: 3 }}>
        Perguntas sugeridas
      </p>

      {/* Example cards */}
      <div className="reveal grid grid-cols-2 gap-2 w-full max-w-[520px]" style={{ ['--i' as string]: 4 }}>
        {EMPTY_EXAMPLES.map(({ label, accent, bg, q }) => (
          <button
            key={q}
            onClick={() => onFill(q)}
            className="group text-left bg-white hover:shadow-md border border-slate-200 rounded-2xl p-4 transition-all duration-200 flex flex-col gap-2.5"
            onMouseEnter={e => { e.currentTarget.style.borderColor = accent + '66' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#e2e8f0' }}
          >
            <span
              className="text-[10px] font-bold uppercase tracking-[0.13em] px-2 py-0.5 rounded-full w-fit"
              style={{ color: accent, background: bg }}
            >
              {label}
            </span>
            <span className="text-[12.5px] text-slate-600 group-hover:text-slate-900 leading-snug transition-colors">
              {q}
            </span>
          </button>
        ))}
      </div>

      <p className="reveal mt-6 text-[11px] text-slate-400 text-center" style={{ ['--i' as string]: 5 }}>
        Pressione{' '}
        <kbd className="mx-0.5 px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-slate-500 font-mono text-[10px] shadow-sm">Enter</kbd>
        {' '}para enviar ·{' '}
        <kbd className="mx-0.5 px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-slate-500 font-mono text-[10px] shadow-sm">Shift+Enter</kbd>
        {' '}para nova linha
      </p>
    </div>
  )
}

export default function AppClient() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [view, setView] = useState<'chat' | 'dashboard' | 'report' | 'relatorio-dashboard' | 'dashboard-apresentacao' | 'dashboard-geral' | 'dashboard-educacao'>('chat')
  const [reportCount, setReportCount] = useState(0)
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(false)
  const [inputValue, setInputValue] = useState('')
  const [dashboardCharts, setDashboardCharts] = useState<DashboardChart[]>([])
  const bottomRef = useRef<HTMLDivElement>(null)

  // Auth state + load dashboard
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') {
      setUser(DEV_USER)
      loadCharts(DEV_USER.id).then(setDashboardCharts).catch(console.error)
      return
    }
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
        ) : view === 'dashboard-educacao' ? (
          <PainelEducacao />
        ) : view === 'dashboard-apresentacao' && canAccessApresentacao(user.email) ? (
          <ApresentacaoDashboard />
        ) : view === 'dashboard-apresentacao' ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
            Acesso restrito.
          </div>
        ) : (
        <>
        <div className="flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <EmptyState onFill={setInputValue} />
          ) : (
            <div className="max-w-3xl mx-auto px-6 py-8 space-y-5">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  style={{
                    animation: msg.role === 'user'
                      ? 'msg-user-in 0.38s cubic-bezier(0.22,1,0.36,1) both'
                      : 'msg-ai-in 0.42s cubic-bezier(0.22,1,0.36,1) both',
                  }}
                >
                  {msg.role === 'user' ? (
                    /* ── User bubble ── */
                    <div className="flex justify-end">
                      <div
                        className="max-w-[72%] text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed"
                        style={{
                          background: 'linear-gradient(135deg, #1B3A6B 0%, #1e4080 100%)',
                          boxShadow: '0 2px 16px rgba(27,58,107,0.25), 0 1px 0 rgba(255,255,255,0.06) inset',
                        }}
                      >
                        {msg.content}
                      </div>
                    </div>
                  ) : msg.loading ? (
                    /* ── Thinking state ── */
                    <div
                      className="rounded-2xl px-5 py-4 border"
                      style={{
                        background: 'rgba(255,255,255,0.75)',
                        borderColor: 'rgba(208,218,240,0.6)',
                        backdropFilter: 'blur(8px)',
                        boxShadow: '0 1px 8px rgba(27,58,107,0.05)',
                      }}
                    >
                      <LoadingThinking />
                    </div>
                  ) : msg.error ? (
                    /* ── Error state ── */
                    <div
                      className="rounded-2xl p-4 flex gap-3 border"
                      style={{
                        background: '#fff5f5',
                        borderColor: 'rgba(239,68,68,0.2)',
                        boxShadow: '0 1px 6px rgba(239,68,68,0.06)',
                      }}
                    >
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[13px] font-semibold text-red-600 mb-0.5">Não foi possível processar</p>
                        <p className="text-xs text-red-400 leading-relaxed">{msg.error}</p>
                      </div>
                    </div>
                  ) : msg.analysis ? (
                    /* ── Analysis result ── */
                    <AnalysisResult
                      analysis={msg.analysis}
                      question={messages[messages.indexOf(msg) - 1]?.content ?? ''}
                      existingPages={[...new Set(dashboardCharts.map((c) => c.page))].sort((a, b) => a - b).length > 0 ? [...new Set(dashboardCharts.map((c) => c.page))].sort((a, b) => a - b) : [1]}
                      onFollowup={(q) => { setInputValue(q); submitQuestion(q) }}
                      onSaveChart={handleSaveChart}
                    />
                  ) : null}
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="frost px-6 py-4" style={{ borderTop: '1px solid rgba(208,218,240,0.6)', background: 'rgba(245,248,255,0.8)' }}>
          <div className="max-w-3xl mx-auto">
            <ChatInput value={inputValue} onChange={setInputValue} onSubmit={submitQuestion} loading={loading} />
          </div>
        </div>
        </>
        )}
      </main>
    </div>
  )
}
