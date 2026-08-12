'use client'

import { useEffect, useRef, useState } from 'react'
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis,
  ResponsiveContainer, LabelList,
} from 'recharts'
import { RefreshCw, Users, MapPin, Smile, Heart, ClipboardList, Activity, AlertTriangle, Baby, Palette, HeartPulse, Stethoscope, Apple, GraduationCap, Shield, Syringe, Truck, Check, Lightbulb, Target } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import SaudeView from './SaudeView'
import NutricaoView from './NutricaoView'
import EducacaoView from './EducacaoView'
import ParentalidadeView from './ParentalidadeView'
import SegurancaView from './SegurancaView'
import MortalidadeMaternaView from './MortalidadeMaternaView'
import MortalidadeInfantilView from './MortalidadeInfantilView'
import CoberturaVacinalView from './CoberturaVacinalView'
import CarretinhaView from './CarretinhaView'
import ImplantacaoView from './ImplantacaoView'
import PiauiMap from './PiauiMap'
import SearchSelect from './SearchSelect'
import RelatorioIAModal from './RelatorioIAModal'
import { Sparkles, Presentation } from 'lucide-react'

interface ZonaMetrics { rural: number; urbana: number; pctRural: number; pctUrbana: number }
interface CorEntry  { cor: string; total: number; pct: number }
interface FaixaEntry { faixa: string; total: number; pct: number }
interface Metrics   { criancas: number; gestantes: number; zona?: ZonaMetrics; cor?: CorEntry[]; faixa?: FaixaEntry[] }
interface Populacao { populacao_0_6: number; populacao_total: number }

interface FiltroTerr  { id: number; nome: string }
interface FiltroCidade { id: number; nome: string; territorioId: number }
interface FiltroOpts  { territorios: FiltroTerr[]; cidades: FiltroCidade[] }

interface SaudeZona { rural: number; urbana: number; pctRural: number; pctUrbana: number }
interface SaudeMetrics {
  total: number
  zonaRural: number;    pctZonaRural: number
  adolescentes: number; pctAdolescentes: number
  ima: number;          pctIma: number
  mais6: number;        pctMais6: number
  estratific: number;   pctEstratifc: number
  altoRisco: number;    pctAltoRisco: number
  zona?: SaudeZona
  trimestre?: { trimestre: string; total: number; pct: number }[]
}

/* ── palette ─────────────────────────────────────────────────────────── */
const NAVY  = '#0D1F3C'
const NAVY2 = '#1B3A6B'
const GREEN = '#10B981'
const PINK  = '#EC4899'

const TABS = [
  { id: 'demografia',   label: 'Demografia',   bg: '#7C3AED' },
  { id: 'saude',        label: 'Saúde',        bg: '#D97706' },
  { id: 'nutricao',     label: 'Nutrição',     bg: '#F97316' },
  { id: 'educacao',     label: 'Educação',     bg: '#059669' },
  { id: 'parentalidade',label: 'Parentalidade',bg: '#1E293B' },
  { id: 'seguranca',           label: 'Segurança e Proteção',      bg: '#EC4899' },
  { id: 'mortalidade-materna', label: 'Mort. Materna',  bg: '#1B5E42' },
  { id: 'mortalidade-infantil',label: 'Mort. Infantil', bg: '#1B3A6B' },
  { id: 'cobertura-vacinal',   label: 'Cob. Vacinal',   bg: '#7C3AED' },
  { id: 'carretinha',          label: 'Carretinha',     bg: '#0891B2' },
  { id: 'implantacao',         label: 'Implantação',    bg: '#0D1F3C' },
]

const TAB_ICONS: Record<string, LucideIcon> = {
  'demografia':          Users,
  'saude':               Stethoscope,
  'nutricao':            Apple,
  'educacao':            GraduationCap,
  'parentalidade':       Baby,
  'seguranca':           Shield,
  'mortalidade-materna': HeartPulse,
  'mortalidade-infantil':Activity,
  'cobertura-vacinal':   Syringe,
  'carretinha':          Truck,
}

const COR_COLOR_MAP: Record<string, string> = {
  PARDA:    '#D97706',
  BRANCA:   '#F59E0B',
  PRETA:    '#FBBF24',
  AMARELA:  '#FCD34D',
  'INDÍGENA': '#FDE68A',
}

const COR_KPI_BG: Record<string, string> = {
  AMARELA:  '#B45309',
  PARDA:    '#7C3AED',
  PRETA:    '#F97316',
  BRANCA:   '#DB2777',
  'INDÍGENA': '#475569',
}

const ZONA_DATA_FALLBACK = [
  { name: 'ZONA URBANA', value: 0, pct: '—', color: NAVY2 },
  { name: 'ZONA RURAL',  value: 0, pct: '—', color: '#F97316' },
]

/* ── helpers ─────────────────────────────────────────────────────────── */
function fmtMil(n: number) {
  return n.toLocaleString('pt-BR')
}

/* ── custom donut label ──────────────────────────────────────────────── */
function makeDonutLabel(data: { pct: string; value: number }[]) {
  return function DonutLabel(props: Record<string, unknown>) {
    const { cx, cy, midAngle, outerRadius, index } = props as {
      cx: number; cy: number; midAngle: number; outerRadius: number; index: number
    }
    const RADIAN = Math.PI / 180
    const r = Number(outerRadius) + 22
    const x = Number(cx) + r * Math.cos(-midAngle * RADIAN)
    const y = Number(cy) + r * Math.sin(-midAngle * RADIAN)
    const entry = data[index]
    if (!entry) return null
    return (
      <text x={x} y={y} textAnchor={x > Number(cx) ? 'start' : 'end'} dominantBaseline="central"
        fontSize={16} fontFamily="'Barlow Condensed', sans-serif" fill={NAVY2} fontWeight={600}>
        {entry.pct} ({entry.value.toLocaleString('pt-BR')})
      </text>
    )
  }
}

/* ═══════════════════════════════════════════════════════════════════════ */
export default function RelatorioDashboard() {
  const [metrics, setMetrics]         = useState<Metrics | null>(null)
  const [populacao, setPopulacao]     = useState<Populacao | null>(null)
  const [saude, setSaude]             = useState<SaudeMetrics | null>(null)
  const [loading, setLoading]         = useState(true)
  const [loadingSaude, setLoadingSaude] = useState(false)
  const [activeTab, setActiveTab]     = useState('demografia')
  const [group, setGroup]             = useState<'criancas' | 'gestantes'>('criancas')

  /* ── Filtros globais TERRITÓRIO / CIDADE ───────────────────────────────── */
  const [opts, setOpts]           = useState<FiltroOpts | null>(null)
  const [territorio, setTerritorio] = useState('')
  const [cidade, setCidade]         = useState('')

  const locQuery = () => {
    const p = new URLSearchParams()
    if (territorio) p.set('territorio', territorio)
    if (cidade)     p.set('cidade', cidade)
    const s = p.toString()
    return s ? `?${s}` : ''
  }

  /* ── Relatório IA ──────────────────────────────────────────────────────── */
  const [relOpen, setRelOpen]       = useState(false)
  const [relLoading, setRelLoading] = useState(false)
  const [relHtml, setRelHtml]       = useState<string | null>(null)
  const [relMun, setRelMun]         = useState<string | null>(null)
  const [relError, setRelError]     = useState<string | null>(null)

  async function gerarRelatorio() {
    setRelOpen(true); setRelLoading(true); setRelHtml(null); setRelError(null); setRelMun(null)
    try {
      const res = await fetch(`/api/gerar-relatorio${locQuery()}`)
      const d = await res.json()
      if (res.ok && d.html) { setRelHtml(d.html); setRelMun(d.municipio ?? null) }
      else setRelError(d.error ?? 'Erro ao gerar relatório')
    } catch (e) {
      setRelError(e instanceof Error ? e.message : 'Erro de rede')
    } finally {
      setRelLoading(false)
    }
  }

  /* ── Apresentação PPTX ─────────────────────────────────────────────────── */
  const [pptLoading, setPptLoading]         = useState(false)
  const [showTopicPicker, setShowTopicPicker] = useState(false)
  const [selectedTopics, setSelectedTopics] = useState<string[]>(TABS.map(t => t.id))
  const [includeRecomendacoes, setIncludeRecomendacoes] = useState(false)

  const toggleTopic = (id: string) =>
    setSelectedTopics(prev => prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id])

  async function gerarApresentacao(topicos: string[]) {
    setShowTopicPicker(false)
    setPptLoading(true)
    try {
      const base = locQuery()
      const sep = base ? '&' : '?'
      const topicQuery = topicos.length ? `${sep}topicos=${encodeURIComponent(topicos.join(','))}` : ''
      const recQuery = includeRecomendacoes ? `${base || topicQuery ? '&' : '?'}recomendacoes=true` : ''
      const res = await fetch(`/api/gerar-pptx${base}${topicQuery}${recQuery}`)
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error ?? 'Erro ao gerar apresentação')
      }
      const blob = await res.blob()
      const disp = res.headers.get('Content-Disposition') ?? ''
      const fname = /filename="?([^"]+)"?/.exec(disp)?.[1] ?? 'apresentacao-primeira-infancia.pptx'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = fname
      document.body.appendChild(a); a.click(); a.remove()
      URL.revokeObjectURL(url)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Erro ao gerar apresentação')
    } finally {
      setPptLoading(false)
    }
  }

  const cidadesFiltradas = (opts?.cidades ?? []).filter(
    c => !territorio || c.territorioId === Number(territorio)
  )
  const cidadeNome = cidade
    ? (opts?.cidades ?? []).find(c => c.id === Number(cidade))?.nome
    : undefined

  /* clique no mapa → seleciona a cidade pelo nome (normalizado) */
  const normName = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim()
  const selectCityByName = (nome: string) => {
    const match = (opts?.cidades ?? []).find(c => normName(c.nome) === normName(nome))
    if (match) { setTerritorio(''); setCidade(String(match.id)) }
  }

  const handleGroupChange = (g: 'criancas' | 'gestantes') => {
    setGroup(g)
    if (g === 'gestantes') fetchSaude()
  }

  /*
   * Guarda contra respostas obsoletas: a consulta de TODO O ESTADO é muito mais
   * lenta que a de um município. Se o usuário troca o filtro enquanto a primeira
   * ainda está em voo, ela chegava depois e sobrescrevia os dados da cidade
   * (o painel "voltava" para os números do estado). Cada requisição carrega um
   * número de sequência e só aplica o resultado se ainda for a mais recente.
   */
  const metricsSeq   = useRef(0)
  const populacaoSeq = useRef(0)
  const saudeSeq     = useRef(0)

  async function fetchMetrics() {
    const seq = ++metricsSeq.current
    setLoading(true)
    try {
      const res = await fetch(`/api/dashboard-metrics${locQuery()}`)
      const data = res.ok ? await res.json() : null
      if (seq !== metricsSeq.current) return
      if (data) setMetrics(data)
    } finally {
      if (seq === metricsSeq.current) setLoading(false)
    }
  }

  async function fetchPopulacao() {
    const seq = ++populacaoSeq.current
    try {
      const res = await fetch(`/api/populacao-metrics${locQuery()}`)
      const data = res.ok ? await res.json() : null
      if (seq !== populacaoSeq.current) return
      if (data) setPopulacao(data)
    } catch { /* ignore */ }
  }

  async function fetchSaude(force = false) {
    if (saude && !force) return
    const seq = ++saudeSeq.current
    setLoadingSaude(true)
    try {
      const res = await fetch(`/api/saude-metrics${locQuery()}`)
      const data = res.ok ? await res.json() : null
      if (seq !== saudeSeq.current) return
      if (data) setSaude(data)
    } finally {
      if (seq === saudeSeq.current) setLoadingSaude(false)
    }
  }

  useEffect(() => {
    fetch('/api/filtros').then(r => r.ok ? r.json() : null).then(d => d && setOpts(d)).catch(() => {})
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@400;600;700;800;900&family=Barlow:wght@400;500;600&display=swap'
    document.head.appendChild(link)
  }, [])

  /* Refaz demografia (e gestantes, se ativo) sempre que o filtro muda. */
  useEffect(() => {
    fetchMetrics()
    fetchPopulacao()
    setSaude(null)
    if (group === 'gestantes') fetchSaude(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [territorio, cidade])

  const criancasVal = loading ? '...' : fmtMil(metrics?.criancas ?? 0)
  const gestantesVal = loading ? '...' : fmtMil(metrics?.gestantes ?? 0)

  /* cobertura = crianças 0-6 cadastradas / população 0-6 */
  const cobertura = populacao && populacao.populacao_0_6
    ? (metrics?.criancas ?? 0) / populacao.populacao_0_6 * 100
    : null
  const coberturaVal = (loading || !populacao)
    ? '...'
    : (cobertura !== null ? cobertura.toFixed(2).replace('.', ',') + '%' : '—')

  const zonaRural  = metrics?.zona?.rural  ?? 0
  const zonaUrbana = metrics?.zona?.urbana ?? 0
  const pctRural   = metrics?.zona ? metrics.zona.pctRural.toFixed(2).replace('.', ',') + '%' : '—'
  const pctUrbana  = metrics?.zona ? metrics.zona.pctUrbana.toFixed(2).replace('.', ',') + '%' : '—'

  /* zona: usa dados de gestantes quando grupo = gestantes */
  const zonaDataCriancas = metrics?.zona
    ? [
        { name: 'ZONA URBANA', value: zonaUrbana, pct: pctUrbana, color: NAVY2 },
        { name: 'ZONA RURAL',  value: zonaRural,  pct: pctRural,  color: '#F97316' },
      ]
    : ZONA_DATA_FALLBACK

  const zonaDataGestantes = saude?.zona
    ? [
        { name: 'ZONA URBANA', value: saude.zona.urbana, pct: saude.zona.pctUrbana.toFixed(2).replace('.', ',') + '%', color: NAVY2 },
        { name: 'ZONA RURAL',  value: saude.zona.rural,  pct: saude.zona.pctRural.toFixed(2).replace('.', ',')  + '%', color: '#F97316' },
      ]
    : ZONA_DATA_FALLBACK

  const zonaData = group === 'gestantes' ? zonaDataGestantes : zonaDataCriancas

  /* faixa/trimestre: usa dados de gestantes quando grupo = gestantes */
  const trimestreData = (saude?.trimestre ?? []).map(t => ({
    faixa: t.trimestre,
    total: t.total,
    pct:   t.pct.toFixed(2).replace('.', ',') + '%',
  }))
  const faixaCriancas = (metrics?.faixa ?? []).map(f => ({
    faixa: f.faixa,
    total: f.total,
    pct:   f.pct.toFixed(2).replace('.', ',') + '%',
  }))
  const faixaData = group === 'gestantes' ? trimestreData : faixaCriancas

  const corData = (metrics?.cor ?? []).map(r => ({
    cor:   r.cor,
    total: r.total,
    pct:   r.pct.toFixed(2).replace('.', ',') + '%',
    color: COR_COLOR_MAP[r.cor] ?? '#CBD5E1',
  }))

  const corKpiOrder = ['AMARELA', 'PARDA', 'PRETA', 'BRANCA', 'INDÍGENA']
  const kpiExtras = [
    { sub: 'ZONA RURAL', value: loading ? '...' : pctRural, bg: '#1E293B', Icon: MapPin },
    ...corKpiOrder.map(c => {
      const entry = corData.find(d => d.cor === c)
      return {
        sub:   c + 'S',
        value: loading ? '...' : (entry?.pct ?? '0,00%'),
        bg:    COR_KPI_BG[c] ?? '#475569',
        Icon:  Palette,
      }
    }),
  ]

  return (
    <div
      className="flex-1 flex flex-col overflow-hidden"
      style={{ fontFamily: "'Barlow Condensed', sans-serif", background: '#E4ECF5' }}
    >

      {/* ── HEADER ───────────────────────────────────────────────────────── */}
      <header className="shrink-0 bg-card border-b border-border px-6 py-3 flex items-center gap-4">
        {/* Logos / identidade */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex flex-col leading-none">
            <span style={{ fontSize: 8, letterSpacing: '0.18em' }} className="font-bold uppercase text-slate-400">GOVERNO DO</span>
            <span style={{ fontSize: 11, letterSpacing: '0.12em' }} className="font-black uppercase text-navy">PIAUÍ</span>
          </div>
          <div className="w-px h-8 bg-border" />
          <div className="flex flex-col leading-none">
            <span style={{ fontSize: 7, letterSpacing: '0.1em' }} className="font-semibold uppercase text-slate-400">Pacto pelas</span>
            <span style={{ fontSize: 9, letterSpacing: '0.08em' }} className="font-bold uppercase text-slate-600">crianças do Piauí</span>
          </div>
          <div className="w-px h-8 bg-border" />
          <div className="flex flex-col leading-none">
            <span style={{ fontSize: 7, letterSpacing: '0.15em' }} className="font-semibold uppercase text-slate-400">empresa de tecnologia</span>
            <span style={{ fontSize: 11, letterSpacing: '0.2em' }} className="font-black uppercase text-navy">ETIPI</span>
          </div>
        </div>

        {/* Title */}
        <div className="flex-1 text-center">
          <h1
            style={{ fontSize: '1.35rem', fontWeight: 900, letterSpacing: '0.22em' }}
            className="uppercase tracking-widest text-navy"
          >
            PAINEL DA PRIMEIRA INFÂNCIA
          </h1>
        </div>

        {/* Filtros globais + Refresh */}
        <div className="flex items-center gap-3 shrink-0">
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
            placeholder="Todos"
            options={cidadesFiltradas.map(c => ({ value: String(c.id), label: c.nome }))}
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
            onClick={() => setShowTopicPicker(true)}
            disabled={pptLoading}
            className="self-end flex items-center gap-1.5 rounded-lg border transition-all shrink-0 disabled:opacity-60"
            style={{
              background: 'rgba(27,58,107,.08)', borderColor: 'rgba(27,58,107,.35)', color: '#1B3A6B',
              fontSize: 12, fontWeight: 700, letterSpacing: '0.03em', padding: '6px 12px', height: 30,
            }}
            title="Escolher tópicos e gerar apresentação (.pptx) com IA"
          >
            <Presentation className={`w-3.5 h-3.5 ${pptLoading ? 'animate-pulse' : ''}`} />
            {pptLoading ? 'Gerando…' : 'Personalizar Apresentação'}
          </button>
          <button
            onClick={() => { fetchMetrics(); fetchPopulacao(); setSaude(null); if (group === 'gestantes') fetchSaude(true) }}
            style={{ width: 30, height: 30 }}
            className="self-end rounded-lg border border-border bg-surface flex items-center justify-center text-slate-400 hover:text-accent hover:border-accent/40 transition-all shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {/* ── TABS ─────────────────────────────────────────────────────────── */}
      <nav className="shrink-0 bg-card border-b border-border px-5 py-2.5 flex items-center gap-1.5">
        {TABS.map(tab => {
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

      {/* ── KPI ROW (oculto nas tabs com view própria e no modo gestantes) ── */}
      {!['saude','nutricao','educacao','parentalidade','seguranca','mortalidade-materna','mortalidade-infantil','cobertura-vacinal','carretinha','implantacao'].includes(activeTab) && !(activeTab === 'demografia' && group === 'gestantes') && <div className="shrink-0 px-4 pt-3 pb-2 flex gap-2">
        {/* Main KPI — crianças */}
        <div style={{ background: GREEN, minWidth: 148 }} className="rounded-2xl px-4 py-3 flex flex-col shrink-0">
          <div className="flex items-center justify-between">
            <span style={{ fontSize: 14, letterSpacing: '0.12em', color: 'rgba(255,255,255,.8)' }} className="font-bold uppercase">CRIANÇAS DE 0 A 6 ANOS</span>
            <Baby className="w-4 h-4 shrink-0" style={{ color: 'rgba(255,255,255,.35)' }} />
          </div>
          <span style={{ fontSize: '2.4rem', fontWeight: 900, lineHeight: 1, color: '#fff', marginTop: 6 }}>{criancasVal}</span>
          <span style={{ fontSize: 15, letterSpacing: '0.15em', color: 'rgba(255,255,255,.8)', marginTop: 4 }} className="font-bold uppercase">CADASTRADAS</span>
        </div>

        {/* Cobertura KPI */}
        <div style={{ background: NAVY2, minWidth: 148 }} className="rounded-2xl px-4 py-3 flex flex-col shrink-0">
          <div className="flex items-center justify-between">
            <span style={{ fontSize: 14, letterSpacing: '0.12em', color: 'rgba(255,255,255,.8)' }} className="font-bold uppercase">CRIANÇAS DE 0 A 6 ANOS</span>
            <Target className="w-4 h-4 shrink-0" style={{ color: 'rgba(255,255,255,.35)' }} />
          </div>
          <span style={{ fontSize: '2.4rem', fontWeight: 900, lineHeight: 1, color: '#fff', marginTop: 6 }}>{coberturaVal}</span>
          <span style={{ fontSize: 15, letterSpacing: '0.15em', color: 'rgba(255,255,255,.8)', marginTop: 4 }} className="font-bold uppercase">COBERTURA</span>
        </div>

        {/* Breakdown KPIs */}
        {kpiExtras.map(card => (
          <div key={card.sub} style={{ background: card.bg, flex: 1 }} className="rounded-2xl px-3 py-3 flex flex-col min-w-0">
            <div className="flex items-center justify-between">
              <span style={{ fontSize: 13, letterSpacing: '0.1em', color: 'rgba(255,255,255,.65)', lineHeight: 1.3 }} className="font-bold uppercase">CRIANÇAS DE 0 A 6 ANOS</span>
              <card.Icon className="w-4 h-4 shrink-0" style={{ color: 'rgba(255,255,255,.35)' }} />
            </div>
            <span style={{ fontSize: '1.95rem', fontWeight: 900, lineHeight: 1, color: '#fff', marginTop: 4 }}>{card.value}</span>
            <span style={{ fontSize: 14, letterSpacing: '0.14em', color: 'rgba(255,255,255,.75)', marginTop: 4 }} className="font-bold uppercase">{card.sub}</span>
          </div>
        ))}

        {/* Gestantes KPI */}
        <div style={{ background: PINK, minWidth: 120 }} className="rounded-2xl px-3 py-3 flex flex-col shrink-0">
          <div className="flex items-center justify-between">
            <span style={{ fontSize: 13, letterSpacing: '0.1em', color: 'rgba(255,255,255,.8)' }} className="font-bold uppercase">GESTANTES ATIVAS</span>
            <HeartPulse className="w-4 h-4 shrink-0" style={{ color: 'rgba(255,255,255,.35)' }} />
          </div>
          <span style={{ fontSize: '2.4rem', fontWeight: 900, lineHeight: 1, color: '#fff', marginTop: 6 }}>{gestantesVal}</span>
          <span style={{ fontSize: 14, letterSpacing: '0.14em', color: 'rgba(255,255,255,.75)', marginTop: 4 }} className="font-bold uppercase">EM CONCEPÇÃO</span>
        </div>
      </div>}

      {/* ── GESTANTES KPI STRIP (demografia, grupo gestantes) ────────────── */}
      {activeTab === 'demografia' && group === 'gestantes' && (
        <div className="shrink-0 px-4 pt-3 pb-2 flex gap-2">
          {[
            { label: 'GESTANTES',            value: loadingSaude ? '...' : (saude?.total ?? metrics?.gestantes ?? 0).toLocaleString('pt-BR'), bg: '#0F766E', warn: false, excl: false, Icon: Users },
            { label: 'ZONA RURAL',           value: loadingSaude ? '...' : (saude?.pctZonaRural    ?? 0).toFixed(2).replace('.',',') + '%', bg: '#1B3A6B', warn: true,  excl: false, Icon: MapPin },
            { label: 'ADOLESCENTES',         value: loadingSaude ? '...' : (saude?.pctAdolescentes ?? 0).toFixed(2).replace('.',',') + '%', bg: '#B45309', warn: false, excl: true,  Icon: Smile },
            { label: 'IMA (35 ANOS OU MAIS)', value: loadingSaude ? '...' : (saude?.pctIma         ?? 0).toFixed(2).replace('.',',') + '%', bg: '#7C3AED', warn: true,  excl: false, Icon: Heart },
            { label: 'MAIS DE 6 CONSULTAS',  value: loadingSaude ? '...' : (saude?.pctMais6        ?? 0).toFixed(2).replace('.',',') + '%', bg: '#EA580C', warn: false, excl: false, Icon: ClipboardList },
            { label: 'ESTRATIFICADAS',       value: loadingSaude ? '...' : (saude?.pctEstratifc    ?? 0).toFixed(2).replace('.',',') + '%', bg: '#DB2777', warn: false, excl: false, Icon: Activity },
            { label: 'EM ALTO RISCO',        value: loadingSaude ? '...' : (saude?.pctAltoRisco    ?? 0).toFixed(2).replace('.',',') + '%', bg: '#0F766E', warn: true,  excl: false, Icon: AlertTriangle },
            { label: 'COBERTURA (POP. TOTAL)', value: (populacao && populacao.populacao_total) ? (((saude?.total ?? metrics?.gestantes ?? 0) / populacao.populacao_total) * 100).toFixed(2).replace('.',',') + '%' : '...', bg: '#0369A1', warn: false, excl: false, Icon: Target },
          ].map((card, i) => (
            <div key={i} className="rounded-2xl px-4 py-3 flex flex-col flex-1 min-w-0"
              style={{ background: card.bg }}>
              <div className="flex items-center justify-between">
                <span style={{ fontSize: 14, letterSpacing: '0.12em', color: 'rgba(255,255,255,.7)' }}
                  className="font-bold uppercase">GESTANTES</span>
                <card.Icon className="w-4 h-4 shrink-0" style={{ color: 'rgba(255,255,255,.35)' }} />
              </div>
              <div className="flex items-end gap-1 mt-1">
                <span style={{ fontSize: '2.4rem', fontWeight: 900, lineHeight: 1, color: '#fff' }}>{card.value}</span>
                {card.warn && <span style={{ fontSize: 14, fontWeight: 900, color: '#FCD34D', lineHeight: 1, marginBottom: 3 }}>⚠</span>}
                {card.excl && <span style={{ fontSize: 18, fontWeight: 900, color: '#FCD34D', lineHeight: 1, marginBottom: 2 }}>!</span>}
              </div>
              <span style={{ fontSize: 14, letterSpacing: '0.12em', color: 'rgba(255,255,255,.85)', marginTop: 4 }}
                className="font-bold uppercase">{card.label}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── TAB VIEWS (sempre montados, escondidos com display:none para preservar cache) */}
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'saude'                ? 'flex' : 'none' }}><SaudeView              territorio={territorio} cidade={cidade} active={activeTab === 'saude'} /></div>
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'nutricao'             ? 'flex' : 'none' }}><NutricaoView           territorio={territorio} cidade={cidade} active={activeTab === 'nutricao'}      totalCriancas={metrics?.criancas ?? 0} /></div>
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'educacao'             ? 'flex' : 'none' }}><EducacaoView           territorio={territorio} cidade={cidade} active={activeTab === 'educacao'}      totalCriancas={metrics?.criancas ?? 0} /></div>
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'parentalidade'        ? 'flex' : 'none' }}><ParentalidadeView      territorio={territorio} cidade={cidade} active={activeTab === 'parentalidade'} totalCriancas={metrics?.criancas ?? 0} /></div>
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'seguranca'            ? 'flex' : 'none' }}><SegurancaView          territorio={territorio} cidade={cidade} active={activeTab === 'seguranca'} /></div>
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'mortalidade-materna'  ? 'flex' : 'none' }}><MortalidadeMaternaView  cidade={cidadeNome ?? null} onSelectCity={selectCityByName} /></div>
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'mortalidade-infantil' ? 'flex' : 'none' }}><MortalidadeInfantilView cidade={cidadeNome ?? null} onSelectCity={selectCityByName} /></div>
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'cobertura-vacinal'    ? 'flex' : 'none' }}><CoberturaVacinalView    cidade={cidadeNome ?? null} onSelectCity={selectCityByName} /></div>
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'carretinha'           ? 'flex' : 'none' }}><CarretinhaView active={activeTab === 'carretinha'} cidade={cidadeNome ?? null} /></div>
      <div className="flex-1 flex flex-col min-h-0" style={{ display: activeTab === 'implantacao'          ? 'flex' : 'none' }}><ImplantacaoView         territorio={territorio} cidade={cidade} active={activeTab === 'implantacao'} cidadeNome={cidadeNome ?? null} onSelectCity={selectCityByName} /></div>

      {/* ── MAIN CONTENT (demografia + outras tabs) ──────────────────────── */}
      {!['saude','nutricao','educacao','parentalidade','seguranca','mortalidade-materna','mortalidade-infantil','cobertura-vacinal','carretinha','implantacao'].includes(activeTab) && (
      <div className="flex-1 px-4 pb-4 grid min-h-0 gap-3" style={{ gridTemplateColumns: '220px 1fr' }}>

        {/* LEFT PANEL ─────────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl overflow-hidden flex flex-col shadow-sm">
          {/* Toggle */}
          <div className="flex shrink-0">
            {(['criancas', 'gestantes'] as const).map(g => {
              const active = group === g
              const color  = g === 'criancas' ? GREEN : PINK
              return (
                <button
                  key={g}
                  onClick={() => handleGroupChange(g)}
                  style={{
                    flex: 1,
                    fontFamily: "'Barlow Condensed', sans-serif",
                    fontSize: 15,
                    fontWeight: 700,
                    letterSpacing: '0.12em',
                    background: active ? color : '#fff',
                    color: active ? '#fff' : color,
                    borderBottom: `2px solid ${active ? color : '#E2E8F0'}`,
                    padding: '8px 0',
                    transition: 'all .2s',
                  }}
                  className="uppercase"
                >
                  {g === 'criancas' ? 'CRIANÇAS' : 'GESTANTES'}
                </button>
              )
            })}
          </div>

          <div className="flex-1 p-4 flex flex-col min-h-0">
            <div style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.15, color: NAVY2 }}>
              {group === 'criancas' ? 'Demografia das crianças' : 'Perfil das gestantes'}
            </div>
            <div style={{ fontSize: 15, color: '#94A3B8', marginTop: 4, fontFamily: 'Barlow, sans-serif' }}>
              {group === 'criancas'
                ? `${(metrics?.criancas ?? 0).toLocaleString('pt-BR')} cadastradas`
                : `${(metrics?.gestantes ?? 0).toLocaleString('pt-BR')} ativas`}
            </div>

            {/* Mapa do Piauí (GeoJSON) — destaca + dá zoom na cidade selecionada */}
            <div className="flex-1 mt-3 min-h-0">
              <PiauiMap selectedCity={cidadeNome} onSelectCity={selectCityByName} />
            </div>
          </div>
        </div>

        {/* RIGHT CHARTS ───────────────────────────────────────────────── */}
        <div className="flex flex-col gap-3 min-h-0">

          {/* Top row: donut + bar faixa */}
          <div className="flex gap-3 flex-1 min-h-0">

            {/* Donut — Zona */}
            <div className="bg-white rounded-2xl p-4 flex flex-col shadow-sm" style={{ flex: '0 0 42%' }}>
              <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.14em', color: NAVY2 }} className="uppercase mb-1">
                {group === 'criancas' ? 'Crianças por Zona' : 'Gestantes por Zona'}
              </div>
              <div className="flex gap-3 mb-2">
                {zonaData.map(z => (
                  <div key={z.name} className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: z.color }} />
                    <span style={{ fontSize: 15, color: '#64748B', fontFamily: 'Barlow, sans-serif', fontWeight: 500 }}>
                      {z.name}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex-1 min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={zonaData}
                      cx="50%"
                      cy="50%"
                      innerRadius="42%"
                      outerRadius="65%"
                      dataKey="value"
                      labelLine={false}
                      label={makeDonutLabel(zonaData)}
                      startAngle={90}
                      endAngle={-270}
                    >
                      {zonaData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} strokeWidth={0} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Bar — Faixa etária */}
            <div className="bg-white rounded-2xl p-4 flex flex-col shadow-sm flex-1 min-w-0">
              <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.14em', color: NAVY2 }} className="uppercase mb-3">
                {group === 'criancas' ? 'Crianças por Faixa Etária' : 'Gestantes por Trimestre'}
              </div>
              <div className="flex-1 min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={faixaData} barCategoryGap="25%" margin={{ top: 44, right: 10, left: 0, bottom: 0 }}>
                    <XAxis
                      dataKey="faixa"
                      tick={{ fontSize: 16, fontFamily: "'Barlow Condensed', sans-serif", fill: '#64748B', fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis hide domain={[0, (faixaData.length ? Math.max(...faixaData.map(d => d.total)) : 0) * 1.35 || 100]} />
                    <Bar dataKey="total" fill="#0F766E" radius={[4, 4, 0, 0]}>
                      <LabelList content={(props) => {
                        const { x, y, width, index } = props as { x: number; y: number; width: number; index: number }
                        const entry = faixaData[index]
                        if (!entry) return null
                        return (
                          <g>
                            <text x={x + width / 2} y={y - 16} textAnchor="middle" fill="#1e293b"
                              fontSize={16} fontWeight={700} fontFamily="'Barlow Condensed', sans-serif">
                              {entry.pct}
                            </text>
                            <text x={x + width / 2} y={y - 2} textAnchor="middle" fill="#64748b"
                              fontSize={13} fontFamily="'Barlow Condensed', sans-serif">
                              {entry.total.toLocaleString('pt-BR')}
                            </text>
                          </g>
                        )
                      }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Bottom: Cor/Raça (crianças) ou Estratificação de Risco (gestantes) */}
          {group === 'criancas' ? (
            <div className="bg-white rounded-2xl p-4 shadow-sm shrink-0" style={{ height: 170 }}>
              <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.14em', color: NAVY2 }} className="uppercase mb-2">
                Crianças por Cor / Raça
              </div>
              <ResponsiveContainer width="100%" height={120}>
                <BarChart data={corData} barCategoryGap="18%" margin={{ top: 32, right: 8, left: 0, bottom: 0 }}>
                  <XAxis dataKey="cor"
                    tick={{ fontSize: 15, fontFamily: "'Barlow Condensed', sans-serif", fill: '#64748B', fontWeight: 600 }}
                    axisLine={false} tickLine={false} />
                  <YAxis hide domain={[0, (corData[0]?.total ?? 90000) * 1.35]} />
                  <Bar dataKey="total" radius={[3, 3, 0, 0]}>
                    {corData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                    <LabelList position="top" content={(props) => {
                      const { x, y, width, index } = props as { x: number; y: number; width: number; index: number }
                      const entry = corData[index]
                      if (!entry) return null
                      return (
                        <g>
                          <text x={Number(x) + Number(width) / 2} y={Number(y) - 14} textAnchor="middle"
                            fontSize={15} fontWeight={700} fill="#1e293b" fontFamily="'Barlow Condensed', sans-serif">
                            {entry.pct}
                          </text>
                          <text x={Number(x) + Number(width) / 2} y={Number(y) - 2} textAnchor="middle"
                            fontSize={15} fill="#64748b" fontFamily="'Barlow Condensed', sans-serif">
                            {entry.total.toLocaleString('pt-BR')}
                          </text>
                        </g>
                      )
                    }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-4 shadow-sm shrink-0" style={{ height: 170 }}>
              <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.14em', color: NAVY2 }} className="uppercase mb-3">
                Estratificação de Risco
              </div>
              <div className="flex flex-col gap-2">
                {[
                  { label: 'Alto Risco',               value: saude?.altoRisco ?? 0, pct: saude?.pctAltoRisco ?? 0, color: '#EF4444' },
                  { label: 'Estratificadas (total)',    value: saude?.estratific ?? 0, pct: saude?.pctEstratifc ?? 0, color: '#DB2777' },
                  { label: 'Sem Estratificação',        value: (saude?.total ?? 0) - (saude?.estratific ?? 0), pct: 100 - (saude?.pctEstratifc ?? 0), color: '#94A3B8' },
                ].map(row => (
                  <div key={row.label} className="flex flex-col gap-0.5">
                    <div className="flex justify-between">
                      <span style={{ fontSize: 16, color: '#475569', fontFamily: 'Barlow, sans-serif' }}>{row.label}</span>
                      <span style={{ fontSize: 16, fontWeight: 700, color: NAVY2 }}>{row.value.toLocaleString('pt-BR')} <span style={{ color: '#94A3B8', fontWeight: 400 }}>({Math.max(0, row.pct).toFixed(2).replace('.', ',')}%)</span></span>
                    </div>
                    <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(row.pct, 100))}%`, background: row.color }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
      )}

      <RelatorioIAModal
        open={relOpen}
        loading={relLoading}
        html={relHtml}
        municipio={relMun}
        error={relError}
        onClose={() => setRelOpen(false)}
      />

      {/* ── PICKER DE TÓPICOS DA APRESENTAÇÃO ────────────────────────────── */}
      {showTopicPicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(13,31,60,.55)', animation: 'ppiBackdropIn .18s ease-out' }}
          onClick={() => setShowTopicPicker(false)}
        >
          <style>{`
            @keyframes ppiBackdropIn { from { opacity: 0 } to { opacity: 1 } }
            @keyframes ppiModalIn { from { opacity: 0; transform: scale(.95) translateY(8px) } to { opacity: 1; transform: scale(1) translateY(0) } }
          `}</style>
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col"
            style={{ fontFamily: "'Barlow Condensed', sans-serif", maxHeight: '90vh', animation: 'ppiModalIn .22s cubic-bezier(.16,1,.3,1)' }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 flex items-center gap-3 shrink-0" style={{ background: NAVY }}>
              <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'rgba(255,255,255,.12)' }}>
                <Presentation className="w-4.5 h-4.5 text-white" />
              </div>
              <div>
                <h3 style={{ fontSize: 18, fontWeight: 800, letterSpacing: '0.04em' }} className="text-white uppercase leading-none">
                  Personalizar Apresentação
                </h3>
                <p style={{ fontSize: 12.5, fontFamily: 'Barlow, sans-serif' }} className="text-white/60 mt-1">Selecione os tópicos a incluir no .pptx</p>
              </div>
            </div>

            {/* Selecionar / Desmarcar todos */}
            <div className="px-6 pt-4 flex items-center justify-between shrink-0">
              <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em' }} className="text-slate-400 uppercase">
                {selectedTopics.length} de {TABS.length} selecionados
              </span>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setSelectedTopics(TABS.map(t => t.id))}
                  style={{ fontSize: 12, fontWeight: 700 }}
                  className="text-navy uppercase tracking-wide hover:underline"
                >
                  Selecionar todos
                </button>
                <span className="text-slate-300">·</span>
                <button
                  onClick={() => setSelectedTopics([])}
                  style={{ fontSize: 12, fontWeight: 700 }}
                  className="text-slate-500 uppercase tracking-wide hover:underline"
                >
                  Desmarcar todos
                </button>
              </div>
            </div>

            {/* Cards de tópicos */}
            <div className="px-6 py-4 grid grid-cols-2 gap-3 overflow-auto">
              {TABS.map(tab => {
                const checked = selectedTopics.includes(tab.id)
                const Icon = TAB_ICONS[tab.id] ?? Palette
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => toggleTopic(tab.id)}
                    className="relative flex items-center gap-3 rounded-xl px-3 py-3 text-left transition-all duration-150 select-none"
                    style={{
                      background: checked ? `${tab.bg}14` : '#F8FAFC',
                      border: `1.5px solid ${checked ? `${tab.bg}88` : '#E2E8F0'}`,
                      borderLeft: `4px solid ${tab.bg}`,
                      boxShadow: checked ? `0 1px 8px ${tab.bg}1F` : 'none',
                    }}
                  >
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-all"
                      style={{ background: checked ? tab.bg : `${tab.bg}1A`, color: checked ? '#fff' : tab.bg }}
                    >
                      <Icon className="w-4.5 h-4.5" />
                    </div>
                    <span
                      className="flex-1 min-w-0"
                      style={{ fontSize: 15.5, fontWeight: checked ? 700 : 600, color: checked ? '#1e293b' : '#64748b', lineHeight: 1.1 }}
                    >
                      {tab.label}
                    </span>
                    {/* badge de seleção */}
                    <span
                      className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-all"
                      style={{
                        background: checked ? tab.bg : 'transparent',
                        border: `1.5px solid ${checked ? tab.bg : '#CBD5E1'}`,
                      }}
                    >
                      {checked && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Toggle de recomendações */}
            <div className="px-6 pb-4 shrink-0">
              <button
                type="button"
                onClick={() => setIncludeRecomendacoes(v => !v)}
                className="w-full flex items-center gap-3 rounded-xl px-4 py-3 text-left transition-all duration-150"
                style={{
                  background: includeRecomendacoes ? 'rgba(16,149,109,.08)' : '#F8FAFC',
                  border: `1.5px solid ${includeRecomendacoes ? 'rgba(16,149,109,.5)' : '#E2E8F0'}`,
                }}
              >
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                  style={{ background: includeRecomendacoes ? '#10956D' : 'rgba(16,149,109,.12)', color: includeRecomendacoes ? '#fff' : '#10956D' }}
                >
                  <Lightbulb className="w-4.5 h-4.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div style={{ fontSize: 15.5, fontWeight: 700, color: '#1e293b', lineHeight: 1.15 }}>
                    Incluir recomendações baseadas nos dados
                  </div>
                  <div style={{ fontSize: 12.5, color: '#64748b', fontFamily: 'Barlow, sans-serif', marginTop: 2, lineHeight: 1.25 }}>
                    A IA analisa os indicadores selecionados e sugere condutas para os principais problemas identificados
                  </div>
                </div>
                {/* switch */}
                <span
                  className="relative shrink-0 rounded-full transition-all duration-200"
                  style={{ width: 42, height: 24, background: includeRecomendacoes ? '#10956D' : '#CBD5E1' }}
                >
                  <span
                    className="absolute rounded-full bg-white shadow transition-all duration-200"
                    style={{ width: 18, height: 18, top: 3, left: includeRecomendacoes ? 21 : 3 }}
                  />
                </span>
              </button>
            </div>

            {/* Ações */}
            <div className="px-6 py-4 border-t border-border flex items-center justify-end gap-2 shrink-0">
              <button
                onClick={() => setShowTopicPicker(false)}
                style={{ fontSize: 13, fontWeight: 700, padding: '9px 18px' }}
                className="rounded-lg border border-border text-slate-600 hover:bg-surface uppercase tracking-wide transition-all"
              >
                Cancelar
              </button>
              <button
                onClick={() => gerarApresentacao(selectedTopics)}
                disabled={selectedTopics.length === 0}
                style={{ fontSize: 13, fontWeight: 700, padding: '9px 22px', background: NAVY }}
                className="rounded-lg text-white uppercase tracking-wide transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 hover:brightness-110"
              >
                <Presentation className="w-4 h-4" />
                Gerar Apresentação
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
