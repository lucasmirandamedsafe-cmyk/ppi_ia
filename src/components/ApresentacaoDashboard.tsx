'use client'

import { useEffect, useState } from 'react'
import { RefreshCw, Sparkles } from 'lucide-react'
import SearchSelect from './SearchSelect'
import MortalidadeMaternaCEView from './MortalidadeMaternaCEView'
import MortalidadeInfantilCEView from './MortalidadeInfantilCEView'
import CoberturaVacinalCEView from './CoberturaVacinalCEView'
import NascidosVivosCEView from './NascidosVivosCEView'
import RelatorioIAModal from './RelatorioIAModal'

const TABS = [
  { id: 'nascidos-vivos',       label: 'Nascidos Vivos',  bg: '#7C3AED' },
  { id: 'mortalidade-materna',  label: 'Mort. Materna',   bg: '#1B5E42' },
  { id: 'mortalidade-infantil', label: 'Mort. Infantil',  bg: '#1B3A6B' },
  { id: 'cobertura-vacinal',    label: 'Cob. Vacinal',    bg: '#E86F3A' },
]

export default function ApresentacaoDashboard() {
  const [activeTab, setActiveTab] = useState('nascidos-vivos')
  const [cidades, setCidades] = useState<string[]>([])
  const [cidade, setCidade] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  /* ── Relatório IA ──────────────────────────────────────────────────────── */
  const [relOpen, setRelOpen] = useState(false)
  const [relLoading, setRelLoading] = useState(false)
  const [relHtml, setRelHtml] = useState<string | null>(null)
  const [relMun, setRelMun] = useState<string | null>(null)
  const [relError, setRelError] = useState<string | null>(null)

  async function gerarRelatorio() {
    setRelOpen(true); setRelLoading(true); setRelHtml(null); setRelError(null); setRelMun(null)
    try {
      const qs = cidade ? `?cidade=${encodeURIComponent(cidade)}` : ''
      const res = await fetch(`/api/ce-gerar-relatorio${qs}`)
      const d = await res.json()
      if (res.ok && d.html) { setRelHtml(d.html); setRelMun(d.municipio ?? null) }
      else setRelError(d.error ?? 'Erro ao gerar relatório')
    } catch (e) {
      setRelError(e instanceof Error ? e.message : 'Erro de rede')
    } finally {
      setRelLoading(false)
    }
  }

  useEffect(() => {
    fetch('/api/ce-cidades')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.cidades && setCidades(d.cidades))
      .catch(() => {})
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@400;600;700;800;900&family=Barlow:wght@400;500;600&display=swap'
    document.head.appendChild(link)
  }, [])

  const cidadeAtual = cidade || null

  return (
    <div
      className="flex-1 flex flex-col overflow-hidden"
      style={{ fontFamily: "'Barlow Condensed', sans-serif", background: '#E4ECF5' }}
    >
      {/* ── HEADER ───────────────────────────────────────────────────────── */}
      <header className="shrink-0 bg-card border-b border-border px-6 py-3 flex items-center gap-4">
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex flex-col leading-none">
            <span style={{ fontSize: 8, letterSpacing: '0.18em' }} className="font-bold uppercase text-slate-400">GOVERNO DO</span>
            <span style={{ fontSize: 11, letterSpacing: '0.12em' }} className="font-black uppercase text-navy">CEARÁ</span>
          </div>
          <div className="w-px h-8 bg-border" />
          <div className="flex flex-col leading-none">
            <span style={{ fontSize: 7, letterSpacing: '0.1em' }} className="font-semibold uppercase text-slate-400">Pacto pela</span>
            <span style={{ fontSize: 9, letterSpacing: '0.08em' }} className="font-bold uppercase text-slate-600">primeira infância</span>
          </div>
        </div>

        <div className="flex-1 text-center">
          <h1
            style={{ fontSize: '1.35rem', fontWeight: 900, letterSpacing: '0.18em' }}
            className="uppercase text-navy"
          >
            PAINEL DA PRIMEIRA INFÂNCIA · CEARÁ
          </h1>
        </div>

        {/* Filtro de cidade + Refresh */}
        <div className="flex items-center gap-3 shrink-0">
          <SearchSelect
            label="Município"
            value={cidade}
            placeholder="Todos (Ceará)"
            options={cidades.map((c) => ({ value: c, label: c }))}
            onChange={setCidade}
          />
          <button
            onClick={gerarRelatorio}
            disabled={relLoading}
            className="self-end flex items-center gap-1.5 rounded-lg border transition-all shrink-0 disabled:opacity-60"
            style={{
              background: 'rgba(45,190,122,.10)', borderColor: 'rgba(45,190,122,.4)', color: '#10956d',
              fontSize: 12, fontWeight: 700, letterSpacing: '0.03em', padding: '6px 12px', height: 30,
            }}
            title="Gerar relatório completo com IA"
          >
            <Sparkles className={`w-3.5 h-3.5 ${relLoading ? 'animate-pulse' : ''}`} />
            {relLoading ? 'Gerando…' : 'Gerar Relatório IA'}
          </button>
          <button
            onClick={() => setReloadKey((k) => k + 1)}
            style={{ width: 30, height: 30 }}
            className="self-end rounded-lg border border-border bg-surface flex items-center justify-center text-slate-400 hover:text-accent hover:border-accent/40 transition-all shrink-0"
            title="Atualizar"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* ── TABS ─────────────────────────────────────────────────────────── */}
      <nav className="shrink-0 bg-card border-b border-border px-5 py-2.5 flex items-center gap-1.5">
        {TABS.map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                background: active ? `${tab.bg}1A` : 'transparent',
                borderColor: active ? `${tab.bg}55` : 'transparent',
                color: active ? tab.bg : undefined,
                fontFamily: "'Barlow Condensed', sans-serif",
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: '0.08em',
              }}
              className={`px-4 py-2 rounded-xl border uppercase flex items-center gap-2 transition-all ${
                active ? '' : 'text-slate-500 hover:bg-surface hover:text-slate-700'
              }`}
            >
              {active && <span className="w-2 h-2 rounded-full shrink-0" style={{ background: tab.bg }} />}
              {tab.label}
            </button>
          )
        })}
      </nav>

      {/* ── TAB VIEWS (montadas sob demanda; key força refetch no refresh) ── */}
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'nascidos-vivos' ? 'flex' : 'none' }}>
        <NascidosVivosCEView key={`nv-${cidade}-${reloadKey}`} cidade={cidadeAtual} />
      </div>
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'mortalidade-materna' ? 'flex' : 'none' }}>
        <MortalidadeMaternaCEView key={`mm-${cidade}-${reloadKey}`} cidade={cidadeAtual} />
      </div>
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'mortalidade-infantil' ? 'flex' : 'none' }}>
        <MortalidadeInfantilCEView key={`mi-${cidade}-${reloadKey}`} cidade={cidadeAtual} />
      </div>
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'cobertura-vacinal' ? 'flex' : 'none' }}>
        <CoberturaVacinalCEView key={`cv-${cidade}-${reloadKey}`} cidade={cidadeAtual} />
      </div>

      <RelatorioIAModal
        open={relOpen}
        loading={relLoading}
        html={relHtml}
        municipio={relMun}
        error={relError}
        onClose={() => setRelOpen(false)}
      />
    </div>
  )
}
