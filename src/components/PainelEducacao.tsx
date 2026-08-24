'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { RefreshCw, MapPin } from 'lucide-react'
import logoIcon from '@/PPI_Icone.svg'
import EducacaoView from './EducacaoView'
import SearchSelect from './SearchSelect'

interface ZonaMetrics { rural: number; urbana: number; pctRural: number; pctUrbana: number }
interface CorEntry  { cor: string; total: number; pct: number }
interface Metrics   { criancas: number; gestantes: number; zona?: ZonaMetrics; cor?: CorEntry[] }

interface FiltroTerr  { id: number; nome: string }
interface FiltroCidade { id: number; nome: string; territorioId: number }
interface FiltroOpts  { territorios: FiltroTerr[]; cidades: FiltroCidade[] }

export default function PainelEducacao() {
  const [metrics, setMetrics] = useState<Metrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [atualizadoEm, setAtualizadoEm] = useState<string | null>(null)

  /* ── Filtros globais TERRITÓRIO / CIDADE ───────────────────────────────── */
  const [opts, setOpts]             = useState<FiltroOpts | null>(null)
  const [territorio, setTerritorio] = useState('')
  const [cidade, setCidade]         = useState('')

  const locQuery = () => {
    const p = new URLSearchParams()
    if (territorio) p.set('territorio', territorio)
    if (cidade)     p.set('cidade', cidade)
    const s = p.toString()
    return s ? `?${s}` : ''
  }

  const cidadesFiltradas = (opts?.cidades ?? []).filter(
    c => !territorio || c.territorioId === Number(territorio)
  )

  const escopo = cidade
    ? ((opts?.cidades ?? []).find(c => c.id === Number(cidade))?.nome ?? 'Município')
    : territorio
      ? ((opts?.territorios ?? []).find(t => t.id === Number(territorio))?.nome ?? 'Território')
      : 'Estado do Piauí'

  async function fetchMetrics() {
    setLoading(true)
    try {
      const res = await fetch(`/api/dashboard-metrics${locQuery()}`)
      if (res.ok) {
        setMetrics(await res.json())
        setAtualizadoEm(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetch('/api/filtros').then(r => r.ok ? r.json() : null).then(d => d && setOpts(d)).catch(() => {})
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@400;600;700;800;900&family=Barlow:wght@400;500;600;700&display=swap'
    document.head.appendChild(link)
  }, [])

  /* Refaz métricas sempre que o filtro muda. */
  useEffect(() => {
    fetchMetrics()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [territorio, cidade])

  return (
    <div
      className="flex-1 flex flex-col overflow-hidden"
      style={{ fontFamily: "'Barlow', sans-serif", background: '#F1F5FA' }}
    >
      {/* ── HEADER ───────────────────────────────────────────────────────── */}
      <header
        className="shrink-0"
        style={{ background: '#FFFFFF', boxShadow: '0 1px 0 #E4EAF2, 0 4px 16px -12px rgba(13,31,60,.35)' }}
      >
        {/* filete institucional */}
        <div style={{ height: 3, background: 'linear-gradient(90deg,#0D1F3C 0%,#1B3A6B 34%,#059669 68%,#D97706 100%)' }} />

        <div className="h-[66px] px-6 flex items-center gap-4">
          {/* Marca + título */}
          <div className="flex items-center gap-3.5 min-w-0">
            <Image src={logoIcon} alt="Piauí Primeira Infância" width={30} height={30} priority />
            <span style={{ width: 1, height: 34, background: '#E4EAF2' }} />
            <div className="flex flex-col leading-none min-w-0">
              <span
                className="uppercase truncate"
                style={{ fontSize: 9, letterSpacing: '0.18em', fontWeight: 700, color: '#A3B0C4' }}
              >
                Primeira Infância · PPI · ETIPI
              </span>
              <h1
                className="uppercase truncate"
                style={{
                  fontFamily: "'Barlow Condensed', sans-serif",
                  fontSize: 24, fontWeight: 800, letterSpacing: '0.1em',
                  color: '#0D1F3C', marginTop: 4,
                }}
              >
                Painel da Educação
              </h1>
            </div>

            {/* Recorte etário do painel */}
            <span
              className="hidden md:inline-flex items-center gap-2 rounded-full shrink-0 ml-1"
              style={{
                background: 'rgba(5,150,105,.08)', border: '1px solid rgba(5,150,105,.25)',
                color: '#047857', fontSize: 11, fontWeight: 700, letterSpacing: '0.12em',
                padding: '5px 12px', textTransform: 'uppercase',
              }}
            >
              <span className="rounded-full" style={{ width: 6, height: 6, background: '#059669' }} />
              0 a 6 anos
            </span>
          </div>

          <div className="flex-1" />

          {/* Escopo + filtros globais + refresh */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden xl:flex items-center gap-2 rounded-lg shrink-0"
              style={{ background: '#F4F7FC', border: '1px solid #E7EDF6', padding: '6px 12px' }}
            >
              <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: '#94A3B8' }} />
              <span className="truncate max-w-[190px]" style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                {escopo}
              </span>
              {atualizadoEm && (
                <>
                  <span style={{ width: 1, height: 14, background: '#DEE5EF' }} />
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: '#94A3B8' }}>{atualizadoEm}</span>
                </>
              )}
            </div>

            <div className="flex items-end gap-2">
              <SearchSelect
                label="Território"
                value={territorio}
                placeholder="Todos"
                options={(opts?.territorios ?? []).map(t => ({ value: String(t.id), label: t.nome }))}
                onChange={v => { setTerritorio(v); setCidade('') }}
              />
              <SearchSelect
                label="Cidade"
                value={cidade}
                placeholder="Todas"
                options={cidadesFiltradas.map(c => ({ value: String(c.id), label: c.nome }))}
                onChange={setCidade}
              />
              <button
                onClick={() => { fetchMetrics() }}
                title={atualizadoEm ? `Atualizado às ${atualizadoEm}` : 'Atualizar dados'}
                style={{ width: 34, height: 34, border: '1px solid #DEE5EF', background: '#fff' }}
                className="rounded-lg flex items-center justify-center transition-all shrink-0 hover:bg-slate-50"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
                  style={{ color: '#64748B' }}
                />
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 flex flex-col min-h-0">
        <EducacaoView territorio={territorio} cidade={cidade} active totalCriancas={metrics?.criancas ?? 0} />
      </div>
    </div>
  )
}
