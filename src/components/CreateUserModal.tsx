'use client'

import { useState } from 'react'
import { Eye, EyeOff, Loader2, UserPlus, X, Check } from 'lucide-react'
import { supabase } from '@/lib/supabase'

interface Props {
  open: boolean
  onClose: () => void
}

const EASE = 'ease-[cubic-bezier(0.32,0.72,0,1)]'

export default function CreateUserModal({ open, onClose }: Props) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const reset = () => {
    setName(''); setEmail(''); setPassword('')
    setError(null); setSuccess(null); setShowPass(false)
  }

  const handleClose = () => {
    reset()
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    setLoading(true)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Sessão expirada. Faça login novamente.')

      const res = await fetch('/api/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ name, email, password }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Erro ao criar usuário')

      setSuccess(`Conta criada para ${email.trim()}.`)
      setName(''); setEmail(''); setPassword('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro desconhecido')
    } finally {
      setLoading(false)
    }
  }

  if (!open) return null

  const inputClass = `w-full rounded-2xl bg-surface/60 px-4 py-3 text-sm text-slate-800 placeholder-slate-400 ring-1 ring-navy/10 transition-all duration-300 ${EASE} focus:outline-none focus:bg-white focus:ring-2 focus:ring-accent/50 focus:shadow-[0_8px_24px_-12px_rgba(45,190,122,0.35)]`

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/30 px-4 backdrop-blur-md"
      style={{ animation: 'fade-in 0.3s ease-out both' }}
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md"
        style={{ animation: 'reveal-up 0.5s cubic-bezier(0.22,1,0.36,1) both' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Card double-bezel */}
        <div className="rounded-[2rem] bg-white/20 p-2 ring-1 ring-white/30 shadow-[0_32px_90px_-30px_rgba(15,38,71,0.6)]">
          <div className="rounded-[calc(2rem-0.5rem)] bg-white px-6 py-7 ring-1 ring-navy/5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.95)] sm:px-8 sm:py-8">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/10 ring-1 ring-accent/20">
                  <UserPlus className="h-4.5 w-4.5 text-accent" strokeWidth={1.5} />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
                    Novo usuário
                  </h2>
                  <p className="text-xs text-slate-500">
                    A conta é criada já confirmada, sem e-mail de verificação.
                  </p>
                </div>
              </div>
              <button
                onClick={handleClose}
                aria-label="Fechar"
                className={`flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-all duration-300 ${EASE} hover:bg-navy/5 hover:text-slate-700`}
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-7 space-y-5">
              <div>
                <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.14em] text-navy/60">
                  Nome
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nome completo"
                  required
                  className={inputClass}
                />
              </div>

              <div>
                <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.14em] text-navy/60">
                  E-mail
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@exemplo.com"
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
                    placeholder="Mínimo de 6 caracteres"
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
              {success && (
                <p className="flex items-center gap-2 rounded-xl bg-emerald-500/[0.08] px-4 py-2.5 text-xs leading-relaxed text-emerald-700 ring-1 ring-emerald-500/20">
                  <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                  {success}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className={`group flex w-full items-center justify-between rounded-full bg-navy py-1.5 pl-7 pr-1.5 text-white transition-all duration-500 ${EASE} hover:bg-navy-light hover:shadow-[0_18px_44px_-14px_rgba(27,58,107,0.55)] active:scale-[0.98] disabled:opacity-60 disabled:active:scale-100`}
              >
                <span className="text-sm font-semibold tracking-wide">Criar conta</span>
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/20 transition-transform duration-500 ${EASE} group-hover:-translate-y-px group-hover:translate-x-0.5 group-hover:scale-105`}
                >
                  {loading
                    ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                    : <UserPlus className="h-4 w-4" strokeWidth={1.75} />}
                </span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
