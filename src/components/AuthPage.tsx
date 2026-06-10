'use client'

import { useState } from 'react'
import { Eye, EyeOff, Loader2, ArrowRight, Sparkles, BarChart3, MapPin } from 'lucide-react'
import Image from 'next/image'
import logo from '@/logo-ppi.svg'
import { supabase } from '@/lib/supabase'

interface Props {
  onAuth: () => void
}

const EASE = 'ease-[cubic-bezier(0.32,0.72,0,1)]'

const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")"

const FEATURES = [
  { icon: MapPin, label: 'Dados dos 224 municípios do Piauí' },
  { icon: BarChart3, label: 'Indicadores da primeira infância em tempo real' },
  { icon: Sparkles, label: 'Relatórios e análises gerados por IA' },
]

export default function AuthPage({ onAuth }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      onAuth()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro desconhecido'
      if (msg.includes('Invalid login credentials')) setError('E-mail ou senha incorretos.')
      else setError(msg)
    } finally {
      setLoading(false)
    }
  }

  const inputClass = `w-full rounded-2xl bg-surface/60 px-4 py-3 text-sm text-slate-800 placeholder-slate-400 ring-1 ring-navy/10 transition-all duration-300 ${EASE} focus:outline-none focus:bg-white focus:ring-2 focus:ring-accent/50 focus:shadow-[0_8px_24px_-12px_rgba(45,190,122,0.35)]`

  return (
    <div className="min-h-[100dvh] flex">
      {/* ── Painel de marca (esquerda) ─────────────────────────────── */}
      <aside className="relative hidden lg:flex lg:w-[46%] xl:w-1/2 flex-col justify-between overflow-hidden bg-[#0f2647] px-14 py-12 xl:px-20 xl:py-16">
        {/* Mesh gradient */}
        <div aria-hidden className="absolute inset-0">
          <div className="aura absolute -top-40 -left-40 h-[36rem] w-[36rem] rounded-full bg-accent/25 blur-[130px]" />
          <div className="aura absolute -bottom-32 -right-24 h-[30rem] w-[30rem] rounded-full bg-pink/15 blur-[120px]" style={{ animationDelay: '-3s' }} />
          <div className="absolute top-1/3 left-1/2 h-[22rem] w-[22rem] rounded-full bg-navy-light/50 blur-[100px]" />
          {/* Grade de dados sutil */}
          <div
            className="absolute inset-0 opacity-[0.35]"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)',
              backgroundSize: '52px 52px',
              maskImage: 'radial-gradient(ellipse 110% 80% at 30% 20%, black, transparent 75%)',
            }}
          />
          {/* Film grain */}
          <div className="pointer-events-none absolute inset-0 opacity-[0.04]" style={{ backgroundImage: NOISE }} />
        </div>

        {/* Logo chip */}
        <div className="reveal relative" style={{ ['--i' as string]: 0 }}>
          <div className="inline-flex rounded-[1.5rem] bg-white/10 p-1.5 ring-1 ring-white/15 backdrop-blur-sm">
            <div className="rounded-[calc(1.5rem-0.375rem)] bg-white px-5 py-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)]">
              <Image src={logo} alt="Piauí Primeira Infância" height={44} priority />
            </div>
          </div>
        </div>

        {/* Headline */}
        <div className="relative max-w-xl">
          <span
            className="reveal inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[10px] font-medium uppercase tracking-[0.22em] text-accent ring-1 ring-white/15"
            style={{ ['--i' as string]: 1 }}
          >
            <span className="h-1 w-1 rounded-full bg-accent" />
            Plataforma oficial · Governo do Piauí
          </span>
          <h1
            className="reveal mt-7 font-display text-[2.75rem] xl:text-[3.4rem] font-bold leading-[1.05] tracking-tight text-white"
            style={{ ['--i' as string]: 2 }}
          >
            Inteligência de dados para a{' '}
            <span className="text-accent">primeira infância</span>.
          </h1>
          <p className="reveal mt-6 max-w-md text-base leading-relaxed text-white/55" style={{ ['--i' as string]: 3 }}>
            Análise de saúde pública com inteligência artificial — do indicador
            municipal ao relatório executivo, em segundos.
          </p>
        </div>

        {/* Features + rodapé */}
        <div className="relative">
          <ul className="space-y-4">
            {FEATURES.map(({ icon: Icon, label }, i) => (
              <li
                key={label}
                className="reveal flex items-center gap-3.5 text-sm text-white/70"
                style={{ ['--i' as string]: 4 + i }}
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.07] ring-1 ring-white/10">
                  <Icon className="h-4 w-4 text-accent" strokeWidth={1.5} />
                </span>
                {label}
              </li>
            ))}
          </ul>
          <p className="reveal mt-12 text-[11px] uppercase tracking-[0.18em] text-white/30" style={{ ['--i' as string]: 7 }}>
            Piauí Primeira Infância · PPi.ai
          </p>
        </div>
      </aside>

      {/* ── Formulário (direita) ───────────────────────────────────── */}
      <main className="relative flex flex-1 items-center justify-center px-4 py-10 sm:px-8 lg:py-16">
        <div className="w-full max-w-md">
          {/* Logo — apenas mobile/tablet */}
          <div className="reveal mb-10 flex flex-col items-center lg:hidden" style={{ ['--i' as string]: 0 }}>
            <div className="relative">
              <div className="aura absolute -inset-5 rounded-full bg-accent/20 blur-2xl" aria-hidden />
              <div className="relative rounded-[1.5rem] bg-navy/5 p-1.5 ring-1 ring-navy/10">
                <div className="rounded-[calc(1.5rem-0.375rem)] bg-white px-6 py-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)]">
                  <Image src={logo} alt="Piauí Primeira Infância" height={52} priority />
                </div>
              </div>
            </div>
            <p className="mt-4 text-sm text-slate-500">Análise de Saúde Pública com IA</p>
          </div>

          {/* Card double-bezel */}
          <div className="reveal" style={{ ['--i' as string]: 1 }}>
            <div className="rounded-[2rem] bg-navy/[0.04] p-2 ring-1 ring-navy/10 shadow-[0_32px_90px_-36px_rgba(27,58,107,0.4)]">
              <div className="rounded-[calc(2rem-0.5rem)] bg-white/95 frost px-6 py-8 ring-1 ring-navy/5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.95)] sm:px-9 sm:py-10">
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  Bem-vindo de volta
                </h2>
                <p className="mt-1.5 text-sm text-slate-500">
                  Acesse o painel de indicadores do estado.
                </p>

                <form onSubmit={handleSubmit} className="mt-8 space-y-5">
                  <div>
                    <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.14em] text-navy/60">
                      E-mail
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="seu@email.com"
                      required
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.14em] text-navy/60">
                      Senha
                    </label>
                    <div className="relative">
                      <input
                        type={showPass ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        minLength={6}
                        className={`${inputClass} pr-12`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                        className={`absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition-all duration-300 ${EASE} hover:bg-navy/5 hover:text-slate-700`}
                      >
                        {showPass
                          ? <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                          : <Eye className="h-4 w-4" strokeWidth={1.5} />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <p className="rounded-xl bg-red-50 px-4 py-2.5 text-xs leading-relaxed text-red-600 ring-1 ring-red-200/80">
                      {error}
                    </p>
                  )}

                  {/* CTA — pílula com ícone aninhado */}
                  <button
                    type="submit"
                    disabled={loading}
                    className={`group flex w-full items-center justify-between rounded-full bg-navy py-1.5 pl-7 pr-1.5 text-white transition-all duration-500 ${EASE} hover:bg-navy-light hover:shadow-[0_18px_44px_-14px_rgba(27,58,107,0.55)] active:scale-[0.98] disabled:opacity-60 disabled:active:scale-100`}
                  >
                    <span className="text-sm font-semibold tracking-wide">
                      Entrar na plataforma
                    </span>
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/20 transition-transform duration-500 ${EASE} group-hover:-translate-y-px group-hover:translate-x-0.5 group-hover:scale-105`}
                    >
                      {loading
                        ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                        : <ArrowRight className="h-4 w-4" strokeWidth={1.75} />}
                    </span>
                  </button>

                  <p className="pt-1 text-center text-xs leading-relaxed text-slate-400">
                    O acesso é gerenciado internamente. Solicite sua conta ao
                    administrador da plataforma.
                  </p>
                </form>
              </div>
            </div>
          </div>

          <p className="reveal mt-8 text-center text-[11px] uppercase tracking-[0.16em] text-slate-400" style={{ ['--i' as string]: 2 }}>
            Análise de saúde pública · Piauí Primeira Infância
          </p>
        </div>
      </main>
    </div>
  )
}
