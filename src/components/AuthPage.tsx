'use client'

import { useState } from 'react'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import Image from 'next/image'
import logo from '@/logo-ppi.svg'
import { supabase } from '@/lib/supabase'

type Mode = 'login' | 'register'

interface Props {
  onAuth: () => void
}

export default function AuthPage({ onAuth }: Props) {
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    setLoading(true)

    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        onAuth()
      } else {
        if (!name.trim()) { setError('Informe seu nome.'); setLoading(false); return }
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { name: name.trim() } },
        })
        if (error) throw error
        setSuccess('Conta criada! Verifique seu e-mail para confirmar o cadastro.')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro desconhecido'
      if (msg.includes('Invalid login credentials')) setError('E-mail ou senha incorretos.')
      else if (msg.includes('already registered')) setError('E-mail já cadastrado. Faça login.')
      else if (msg.includes('Password should be')) setError('A senha deve ter ao menos 6 caracteres.')
      else setError(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-transparent flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8 reveal" style={{ ['--i' as string]: 0 }}>
          <div className="relative mb-4">
            <div className="aura absolute -inset-5 rounded-full bg-accent/20 blur-2xl" aria-hidden />
            <div className="relative bg-white rounded-2xl px-6 py-4 shadow-xl shadow-navy/10 ring-1 ring-border/60">
              <Image src={logo} alt="Piauí Primeira Infância" height={64} priority />
            </div>
          </div>
          <p className="text-sm text-slate-500 mt-1">Análise de Saúde Pública com IA</p>
        </div>

        {/* Card */}
        <div className="reveal bg-card/90 frost border border-border rounded-2xl p-6 shadow-2xl shadow-navy/10" style={{ ['--i' as string]: 1 }}>
          {/* Tab toggle */}
          <div className="flex bg-surface rounded-xl p-1 mb-6">
            {(['login', 'register'] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => { setMode(m); setError(null); setSuccess(null) }}
                className={`flex-1 text-sm py-2 rounded-lg font-medium transition-all ${
                  mode === m
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-800'
                }`}
              >
                {m === 'login' ? 'Entrar' : 'Criar conta'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="text-xs text-slate-600 font-medium block mb-1.5">Nome</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome completo"
                  required
                  className="w-full bg-surface border border-border rounded-xl px-4 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-accent/60 transition-colors"
                />
              </div>
            )}

            <div>
              <label className="text-xs text-slate-600 font-medium block mb-1.5">E-mail</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                required
                className="w-full bg-surface border border-border rounded-xl px-4 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-accent/60 transition-colors"
              />
            </div>

            <div>
              <label className="text-xs text-slate-600 font-medium block mb-1.5">Senha</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  className="w-full bg-surface border border-border rounded-xl px-4 py-2.5 pr-10 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-accent/60 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 transition-colors"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            {success && (
              <p className="text-xs text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
                {success}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-accent hover:bg-accent-hover disabled:opacity-50 text-white font-semibold text-sm py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-accent/25 hover:shadow-accent/40 active:scale-[0.98]"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login' ? 'Entrar' : 'Criar conta'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
