'use client'

import { useState } from 'react'
import { MessageSquare, Trash2, LogOut, LayoutDashboard, MessagesSquare, FileText, Database, PanelLeftClose, PanelLeftOpen, FileBarChart2 } from 'lucide-react'
import Image from 'next/image'
import logo from '@/logo-ppi.svg'
import logoIcon from '@/PPI_Icone.svg'
import type { Message } from '@/types'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

type View = 'chat' | 'dashboard' | 'report' | 'relatorio-dashboard' | 'dashboard-geral'

interface Props {
  messages: Message[]
  onClear: () => void
  user: User
  view: View
  onViewChange: (v: View) => void
  dashboardCount: number
  reportCount?: number
}

const NAV_ITEMS: { id: View; label: string; icon: React.ElementType }[] = [
  { id: 'chat', label: 'Chat', icon: MessagesSquare },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'report', label: 'Relatório', icon: FileText },
  { id: 'relatorio-dashboard', label: 'Dashboard Relatório', icon: FileBarChart2 },
]

const DATASETS = [
  { label: 'Nascidos vivos', count: '10.800 reg.', color: '#2DBE7A' },
  { label: 'Mortalidade', count: '75.600 reg.', color: '#e8197e' },
  { label: 'Cobertura vacinal', count: '14.400 reg.', color: '#1B3A6B' },
]

export default function Sidebar({ messages, onClear, user, view, onViewChange, dashboardCount, reportCount = 0 }: Props) {
  const [open, setOpen] = useState(true)
  const userMessages = messages.filter((m) => m.role === 'user')

  const displayName =
    (user.user_metadata?.name as string | undefined) ??
    user.email?.split('@')[0] ??
    'Usuário'

  const initials = displayName
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

  const handleLogout = async () => {
    await supabase.auth.signOut()
  }

  return (
    <aside
      className={`relative shrink-0 flex flex-col bg-card border-r border-border h-full transition-[width] duration-200 ease-in-out overflow-hidden ${
        open ? 'w-64' : 'w-16'
      }`}
    >
      {/* Logo + toggle */}
      <div className="flex items-center justify-between border-b border-border h-[73px] px-4">
        {open ? (
          <>
            <Image src={logo} alt="Piauí Primeira Infância" height={44} priority />
            <button
              onClick={() => setOpen(false)}
              title="Recolher menu"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-surface transition-all shrink-0"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </>
        ) : (
          <>
            <Image src={logoIcon} alt="PPi" width={28} height={28} priority />
            <button
              onClick={() => setOpen(true)}
              title="Expandir menu"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-surface transition-all shrink-0"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      {/* Vertical Nav */}
      <nav className={`py-3 border-b border-border space-y-0.5 ${open ? 'px-3' : 'px-2'}`}>
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = view === id
          const badge = id === 'dashboard' ? dashboardCount : id === 'report' ? reportCount : 0
          return (
            <button
              key={id}
              onClick={() => onViewChange(id)}
              title={!open ? label : undefined}
              className={`w-full flex items-center gap-3 rounded-xl text-sm font-medium transition-all ${
                open ? 'px-3 py-2.5' : 'px-0 py-2.5 justify-center'
              } ${
                isActive
                  ? 'bg-accent/10 text-accent border border-accent/20'
                  : 'text-slate-600 hover:bg-surface hover:text-slate-800 border border-transparent'
              }`}
            >
              <div className="relative shrink-0">
                <Icon className="w-4 h-4" />
                {!open && badge > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-accent text-white text-[8px] font-bold flex items-center justify-center leading-none">
                    {badge}
                  </span>
                )}
              </div>
              {open && (
                <>
                  <span className="flex-1 text-left">{label}</span>
                  {badge > 0 && (
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      isActive ? 'bg-accent text-white' : 'bg-accent/15 text-accent'
                    }`}>
                      {badge}
                    </span>
                  )}
                </>
              )}
            </button>
          )
        })}
      </nav>

      {/* History — only when open */}
      {open && (
        <div className="flex-1 overflow-y-auto py-3">
          {userMessages.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <div className="w-10 h-10 rounded-2xl bg-surface border border-border flex items-center justify-center mx-auto mb-3">
                <MessageSquare className="w-5 h-5 text-slate-400" />
              </div>
              <p className="text-xs font-medium text-slate-500">Nenhuma consulta ainda</p>
              <p className="text-[11px] text-slate-400 mt-1">Faça uma pergunta para começar</p>
            </div>
          ) : (
            <div className="space-y-0.5 px-2">
              {userMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="px-3 py-2 rounded-lg hover:bg-surface transition-colors cursor-default group"
                >
                  <p className="text-xs text-slate-600 group-hover:text-slate-700 line-clamp-2 leading-relaxed">
                    {msg.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Spacer when collapsed */}
      {!open && <div className="flex-1" />}

      {/* Clear — only when open */}
      {open && userMessages.length > 0 && (
        <div className="px-3 pb-2 border-t border-border pt-2">
          <button
            onClick={onClear}
            className="w-full flex items-center justify-center gap-2 text-xs text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg px-3 py-2 transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Limpar conversa
          </button>
        </div>
      )}

      {/* Dataset info — only when open */}
      {open && (
        <div className="px-3 pb-3 border-t border-border pt-3">
          <div className="bg-surface rounded-xl p-3.5">
            <div className="flex items-center gap-2 mb-3">
              <Database className="w-3.5 h-3.5 text-slate-400" />
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Dados disponíveis</p>
            </div>
            <div className="space-y-2">
              {DATASETS.map((d) => (
                <div key={d.label} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                    <span className="text-[11px] text-slate-600">{d.label}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-medium tabular-nums">{d.count}</span>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-slate-400 pt-2.5 mt-1 border-t border-border">225 municípios · 2022–2026</p>
          </div>
        </div>
      )}

      {/* User + Logout */}
      <div className={`border-t border-border ${open ? 'px-3 pb-3 pt-3' : 'px-2 pb-3 pt-3'}`}>
        {open ? (
          <div className="flex items-center gap-2.5 bg-surface rounded-xl px-3 py-2.5">
            <div className="w-8 h-8 rounded-full bg-navy flex items-center justify-center shrink-0">
              <span className="text-[10px] font-bold text-white">{initials}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-700 truncate">{displayName}</p>
              <p className="text-[10px] text-slate-400 truncate">{user.email}</p>
            </div>
            <button
              onClick={handleLogout}
              title="Sair"
              className="text-slate-400 hover:text-red-600 transition-colors p-1.5 rounded-lg hover:bg-red-50"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-navy flex items-center justify-center" title={displayName}>
              <span className="text-[10px] font-bold text-white">{initials}</span>
            </div>
            <button
              onClick={handleLogout}
              title="Sair"
              className="text-slate-400 hover:text-red-600 transition-colors p-1.5 rounded-lg hover:bg-red-50"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </aside>
  )
}
