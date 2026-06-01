'use client'

import { useState, useEffect } from 'react'
import { Heart, Baby, Syringe, ArrowLeft } from 'lucide-react'
import MortalidadeMaternaView from './MortalidadeMaternaView'
import MortalidadeInfantilView from './MortalidadeInfantilView'
import CoberturaVacinalView from './CoberturaVacinalView'
import CitySelect from './CitySelect'

type Section = 'mortalidade-materna' | 'mortalidade-infantil' | 'cobertura-vacinal'

const CARDS = [
  {
    id: 'mortalidade-materna' as Section,
    label: 'Mortalidade Materna',
    description: 'Taxa por 100 mil nascidos vivos · Óbitos maternos declarados por ano e município',
    icon: Heart,
    color: '#1B5E42',
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    iconBg: 'bg-emerald-100',
    iconColor: 'text-emerald-700',
  },
  {
    id: 'mortalidade-infantil' as Section,
    label: 'Mortalidade Infantil',
    description: 'Óbitos em menores de 1 ano · Causas evitáveis e totais por município',
    icon: Baby,
    color: '#1B3A6B',
    bg: 'bg-blue-50',
    border: 'border-blue-200',
    iconBg: 'bg-blue-100',
    iconColor: 'text-blue-700',
  },
  {
    id: 'cobertura-vacinal' as Section,
    label: 'Cobertura Vacinal',
    description: 'Percentual de cobertura por vacina e município · Evolução anual',
    icon: Syringe,
    color: '#7C3AED',
    bg: 'bg-violet-50',
    border: 'border-violet-200',
    iconBg: 'bg-violet-100',
    iconColor: 'text-violet-700',
  },
]

function ComingSoon({ label }: { label: string }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
      <div className="w-14 h-14 rounded-2xl bg-surface border border-border flex items-center justify-center mb-4">
        <span className="text-2xl">🚧</span>
      </div>
      <h2 className="text-lg font-semibold text-slate-700 mb-1">{label}</h2>
      <p className="text-sm text-slate-400 max-w-xs">Em construção. Este painel será disponibilizado em breve.</p>
    </div>
  )
}

export default function DashboardGeral() {
  const [active, setActive] = useState<Section | null>(null)
  const [cidade, setCidade] = useState<string | null>(null)
  const [cidades, setCidades] = useState<string[]>([])

  useEffect(() => {
    fetch('/api/cidades')
      .then((r) => (r.ok ? r.json() : { cidades: [] }))
      .then((d) => setCidades(d.cidades ?? []))
      .catch(() => setCidades([]))
  }, [])

  if (active) {
    const card = CARDS.find((c) => c.id === active)!
    return (
      <div className="flex flex-col h-full">
        {/* Sub-header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-card">
          <button
            onClick={() => setActive(null)}
            className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Dashboard Geral
          </button>
          <span className="text-slate-300">/</span>
          <span className="text-xs font-semibold text-slate-700">{card.label}</span>
          <div className="ml-auto">
            <CitySelect cidades={cidades} value={cidade} onChange={setCidade} />
          </div>
        </div>

        {active === 'mortalidade-materna' && <MortalidadeMaternaView cidade={cidade} />}
        {active === 'mortalidade-infantil' && <MortalidadeInfantilView cidade={cidade} />}
        {active === 'cobertura-vacinal' && <CoberturaVacinalView cidade={cidade} />}
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-6 py-5 border-b border-border">
        <h1 className="text-lg font-bold text-slate-800">Dashboard Geral</h1>
        <p className="text-sm text-slate-400 mt-0.5">Selecione um indicador para explorar os dados</p>
      </div>

      <div className="flex-1 flex items-center justify-center px-8">
        <div className="grid grid-cols-3 gap-5 w-full max-w-3xl">
          {CARDS.map(({ id, label, description, icon: Icon, bg, border, iconBg, iconColor }) => (
            <button
              key={id}
              onClick={() => setActive(id)}
              className={`group text-left rounded-2xl border ${border} ${bg} p-6 hover:shadow-md transition-all hover:-translate-y-0.5`}
            >
              <div className={`w-11 h-11 rounded-xl ${iconBg} flex items-center justify-center mb-4`}>
                <Icon className={`w-5 h-5 ${iconColor}`} />
              </div>
              <p className="text-sm font-bold text-slate-800 mb-1.5">{label}</p>
              <p className="text-xs text-slate-500 leading-relaxed">{description}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
