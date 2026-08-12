'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, ResponsiveContainer, LabelList, Cell,
} from 'recharts'
import { RefreshCw, Building2, Stethoscope, GraduationCap, HeartHandshake } from 'lucide-react'
import PiauiMap from './PiauiMap'

/* ── tipos ─────────────────────────────────────────────────────────────── */
interface AreaCount { saude: number; educacao: number; assistencia: number; total: number }
interface CidadeArea { cidade: string; saude: number; educacao: number; assistencia: number; total: number }
interface PerfilRow  { perfil: string; total: number }
interface CidadeRow    { cidade: string; total: number }
interface TerritorioRow { territorio: string; total: number }
interface StatusRow    { status: string; total: number }
interface AreaRow      { area: string; total: number }

interface ImplantacaoMetrics {
  profissionais: { porArea: AreaCount; porCidade: CidadeArea[]; porPerfil: PerfilRow[] }
  unidades:      { total: number; porArea: { saude: number; educacao: number; assistencia: number }; porCidade: CidadeRow[] }
  solicitacoes:  { total: number; porStatus: StatusRow[]; porArea: AreaRow[]; porCidade: CidadeRow[]; porTerritorio: TerritorioRow[]; porPerfil: PerfilRow[] }
}

/* ── paleta da plataforma (tokens de marca) ────────────────────────────── */
const NAVY  = '#1B3A6B'   // navy — total / eixos
const PINK  = '#DB2777'   // saúde
const GREEN = '#059669'   // educação
const AMBER = '#D97706'   // assistência social

function fmt(n: number) { return (n ?? 0).toLocaleString('pt-BR') }
function norm(s: string) {
  return (s || '').trim().toUpperCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

interface ViewProps {
  territorio?: string
  cidade?: string
  active?: boolean
  cidadeNome?: string | null
  onSelectCity?: (nome: string) => void
}

function locQuery(territorio?: string, cidade?: string) {
  const p = new URLSearchParams()
  if (territorio) p.set('territorio', territorio)
  if (cidade)     p.set('cidade', cidade)
  const s = p.toString()
  return s ? `?${s}` : ''
}

/* ── KPI card de área (padrão da plataforma) ───────────────────────────── */
function AreaCard({ label, value, bg, icon }: { label: string; value: number; bg: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-2xl px-4 py-3 flex flex-col flex-1 min-w-0 relative overflow-hidden" style={{ background: bg }}>
      <div className="flex items-start justify-between gap-1 mb-1">
        <span style={{ fontSize: 14, letterSpacing: '0.1em', color: 'rgba(255,255,255,.7)', lineHeight: 1.4 }}
          className="font-bold uppercase">{label}</span>
        <div className="shrink-0 opacity-30">{icon}</div>
      </div>
      <span style={{ fontSize: '1.8rem', fontWeight: 900, lineHeight: 1, color: '#fff' }}>{fmt(value)}</span>
    </div>
  )
}

/* ── título de painel (padrão da plataforma) ───────────────────────────── */
const PanelTitle = ({ children }: { children: React.ReactNode }) => (
  <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.1em', color: NAVY }} className="uppercase text-center shrink-0">
    {children}
  </div>
)

/* ── tabela com mini-barras (cidade / território) ──────────────────────── */
function MiniBarTable({ title, rows, total }: { title: string; rows: { label: string; total: number }[]; total: number }) {
  const max = Math.max(...rows.map(r => r.total), 1)
  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm flex flex-col gap-3 min-h-0">
      <PanelTitle>{title}</PanelTitle>
      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full border-collapse" style={{ fontFamily: 'Barlow, sans-serif' }}>
          <tbody>
            {rows.map(r => (
              <tr key={r.label} className="hover:bg-gray-50 transition-colors">
                <td className="py-1.5 px-2 border-b border-gray-100 text-left truncate max-w-[130px]"
                  style={{ fontSize: 12, color: '#334155', fontWeight: 600 }}>{r.label}</td>
                <td className="py-1.5 px-1 border-b border-gray-100" style={{ width: '42%' }}>
                  <div className="rounded-full" style={{ height: 10, width: `${Math.max(4, (r.total / max) * 100)}%`, background: GREEN }} />
                </td>
                <td className="py-1.5 px-2 border-b border-gray-100 text-right"
                  style={{ fontSize: 12, fontWeight: 700, color: NAVY }}>{fmt(r.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="sticky bottom-0 bg-white">
            <tr style={{ fontSize: 12, fontWeight: 800, color: NAVY }}>
              <td className="py-2 px-2 border-t-2 border-gray-300 text-left uppercase">Total</td>
              <td className="border-t-2 border-gray-300" />
              <td className="py-2 px-2 border-t-2 border-gray-300 text-right">{fmt(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}

export default function ImplantacaoView({ territorio = '', cidade = '', active = true, cidadeNome = null, onSelectCity }: ViewProps) {
  const [data, setData]       = useState<ImplantacaoMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [sub, setSub]         = useState<'profissionais' | 'unidades' | 'solicitacoes'>('profissionais')
  const lastKey = useRef<string | null>(null)
  /* Guarda contra respostas obsoletas: a consulta estadual é muito mais lenta que a
     municipal; sem isso a resposta do estado chega depois e sobrescreve a da cidade. */
  const dataSeq = useRef(0)

  async function fetchData() {
    const seq = ++dataSeq.current
    setLoading(true)
    try {
      const res = await fetch(`/api/implantacao-metrics${locQuery(territorio, cidade)}`)
      const json = res.ok ? await res.json() : null
      if (seq !== dataSeq.current) return          // resposta obsoleta: descarta
      if (json) setData(json)
    } catch { /* noop */ } finally { if (seq === dataSeq.current) setLoading(false) }
  }

  useEffect(() => {
    if (!active) return
    const key = `${territorio}|${cidade}`
    if (lastKey.current === key && data) return
    lastKey.current = key
    fetchData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [territorio, cidade, active])

  const SUBTABS = [
    { id: 'profissionais', label: 'PROFISSIONAIS CADASTRADOS' },
    { id: 'unidades',      label: 'UNIDADES CADASTRADAS' },
    { id: 'solicitacoes',  label: 'SOLICITAÇÕES DE CADASTRO' },
  ] as const

  const prof = data?.profissionais
  const unid = data?.unidades
  const sol  = data?.solicitacoes

  /* mapa de calor: profissionais por município (nome normalizado → total) */
  const heatValues = useMemo(() => {
    const m: Record<string, number> = {}
    prof?.porCidade.forEach(c => { if (c.cidade) m[norm(c.cidade)] = c.total })
    return m
  }, [prof])

  /* headline (card verde) por sub-aba */
  const headline = sub === 'profissionais'
    ? { value: prof?.porArea.total ?? 0, top: 'Profissionais', bottom: 'Profissionais Cadastrados' }
    : sub === 'unidades'
    ? { value: unid?.total ?? 0, top: 'Unidades', bottom: 'Unidades Cadastradas' }
    : { value: sol?.total ?? 0, top: 'Solicitações', bottom: 'Solicitações de Cadastro' }

  const statusColor = (s: string) => {
    const t = s.toLowerCase()
    if (t.includes('aprov')) return GREEN
    if (t.includes('aguard')) return AMBER
    if (t.includes('reprov') || t.includes('recus')) return '#DC2626'
    return '#64748B'
  }

  return (
    <div className="flex-1 min-h-0 px-4 pb-4 pt-3 grid gap-3" style={{ gridTemplateColumns: '230px 1fr' }}>

      {/* ══════════════ LEFT PANEL — KPI + MAPA DE CALOR ══════════════ */}
      <div className="bg-white rounded-2xl overflow-hidden flex flex-col shadow-sm min-h-0">
        <div className="p-3">
          <div className="rounded-2xl px-4 py-3 text-center" style={{ background: GREEN }}>
            <div style={{ fontSize: 13, letterSpacing: '0.14em', color: 'rgba(255,255,255,.75)' }} className="font-bold uppercase">{headline.top}</div>
            <div style={{ fontSize: '2.4rem', fontWeight: 900, lineHeight: 1.05, color: '#fff' }}>{fmt(headline.value)}</div>
            <div style={{ fontSize: 12, letterSpacing: '0.12em', color: 'rgba(255,255,255,.85)' }} className="font-bold uppercase">{headline.bottom}</div>
          </div>
        </div>
        <div className="flex-1 px-3 pb-2 min-h-0">
          <PiauiMap selectedCity={cidadeNome ?? undefined} onSelectCity={onSelectCity} heatValues={heatValues} />
        </div>
        <div className="px-4 pb-4">
          <div style={{ fontSize: '1.25rem', fontWeight: 800, lineHeight: 1.15, color: NAVY, fontFamily: 'Barlow, sans-serif' }}>Mapa de calor</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, lineHeight: 1.15, color: NAVY, fontFamily: 'Barlow, sans-serif' }}>profissionais</div>
        </div>
      </div>

      {/* ══════════════ RIGHT — SUB-TABS + CONTEÚDO ══════════════ */}
      <div className="flex flex-col min-h-0 gap-3">
        {/* sub-tabs + refresh */}
        <div className="shrink-0 flex items-center gap-2">
          <div className="flex-1 flex gap-2">
            {SUBTABS.map(t => {
              const on = sub === t.id
              return (
                <button key={t.id} onClick={() => setSub(t.id)}
                  className="flex-1 rounded-full py-2 transition-all"
                  style={{
                    fontSize: 15, fontWeight: 700, letterSpacing: '0.04em',
                    background: on ? NAVY : '#EEF2F6', color: on ? '#fff' : '#64748B',
                  }}>
                  {t.label}
                </button>
              )
            })}
          </div>
          <button onClick={fetchData}
            className="shrink-0 rounded-full border border-gray-300 flex items-center justify-center hover:border-gray-500 transition-all self-center"
            style={{ width: 32, height: 32 }}>
            <RefreshCw className={`w-3.5 h-3.5 text-gray-500 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {loading && !data && (
          <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">Carregando dados de implantação…</div>
        )}

        {/* ─────────────── PROFISSIONAIS ─────────────── */}
        {sub === 'profissionais' && prof && (
          <div className="flex-1 min-h-0 grid gap-3" style={{ gridTemplateRows: 'auto auto 1fr' }}>
            <div className="flex gap-2">
              <AreaCard label="Saúde"              value={prof.porArea.saude}       bg={PINK}  icon={<Stethoscope className="w-5 h-5 text-white" />} />
              <AreaCard label="Educação"           value={prof.porArea.educacao}    bg={GREEN} icon={<GraduationCap className="w-5 h-5 text-white" />} />
              <AreaCard label="Assistência Social" value={prof.porArea.assistencia} bg={AMBER} icon={<HeartHandshake className="w-5 h-5 text-white" />} />
              <AreaCard label="Total"              value={prof.porArea.total}       bg={NAVY}  icon={<Building2 className="w-5 h-5 text-white" />} />
            </div>

            <div className="bg-white rounded-2xl p-4 shadow-sm flex flex-col gap-3 min-h-0" style={{ maxHeight: 220 }}>
              <PanelTitle>Profissionais cadastrados | por cidade e área</PanelTitle>
              <div className="flex-1 min-h-0 overflow-auto">
                <table className="w-full border-collapse" style={{ fontFamily: 'Barlow, sans-serif' }}>
                  <thead className="sticky top-0 bg-white z-10">
                    <tr style={{ fontSize: 11, letterSpacing: '0.08em', color: '#64748B' }} className="uppercase font-bold">
                      <th className="text-left  py-2 px-2 border-b border-gray-200">Cidade</th>
                      <th className="text-center py-2 px-2 border-b border-gray-200" style={{ color: PINK }}>Saúde</th>
                      <th className="text-center py-2 px-2 border-b border-gray-200" style={{ color: GREEN }}>Educação</th>
                      <th className="text-center py-2 px-2 border-b border-gray-200" style={{ color: AMBER }}>Assist. Social</th>
                      <th className="text-center py-2 px-2 border-b border-gray-200" style={{ color: NAVY }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prof.porCidade.map(c => (
                      <tr key={c.cidade} className="hover:bg-gray-50 transition-colors">
                        <td className="text-left  py-1.5 px-2 border-b border-gray-100 truncate max-w-[220px]" style={{ fontSize: 12, color: '#334155', fontWeight: 500 }}>{c.cidade}</td>
                        <td className="text-center py-1.5 px-2 border-b border-gray-100" style={{ fontSize: 12, color: '#475569' }}>{fmt(c.saude)}</td>
                        <td className="text-center py-1.5 px-2 border-b border-gray-100" style={{ fontSize: 12, color: '#475569' }}>{fmt(c.educacao)}</td>
                        <td className="text-center py-1.5 px-2 border-b border-gray-100" style={{ fontSize: 12, color: '#475569' }}>{fmt(c.assistencia)}</td>
                        <td className="text-center py-1.5 px-2 border-b border-gray-100" style={{ fontSize: 12, fontWeight: 700, color: NAVY }}>{fmt(c.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 shadow-sm flex flex-col gap-3 min-h-0">
              <PanelTitle>Profissionais cadastrados | por perfil</PanelTitle>
              <div className="flex-1 min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart layout="vertical" data={prof.porPerfil.slice(0, 12)} margin={{ left: 8, right: 48, top: 4, bottom: 4 }}>
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="perfil" width={210} tick={{ fontSize: 12, fontFamily: "'Barlow', sans-serif", fill: '#334155', fontWeight: 500 }} axisLine={false} tickLine={false} />
                    <Bar dataKey="total" fill={NAVY} radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}>
                      <LabelList dataKey="total" position="right" formatter={(v: number) => fmt(v)} style={{ fontSize: 12, fontWeight: 700, fill: '#334155' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* ─────────────── UNIDADES ─────────────── */}
        {sub === 'unidades' && unid && (
          <div className="flex-1 min-h-0 grid gap-3" style={{ gridTemplateRows: 'auto 1fr' }}>
            <div className="flex gap-2">
              <AreaCard label="Total"              value={unid.total}               bg={NAVY}  icon={<Building2 className="w-5 h-5 text-white" />} />
              <AreaCard label="Saúde"              value={unid.porArea.saude}       bg={PINK}  icon={<Stethoscope className="w-5 h-5 text-white" />} />
              <AreaCard label="Educação"           value={unid.porArea.educacao}    bg={GREEN} icon={<GraduationCap className="w-5 h-5 text-white" />} />
              <AreaCard label="Assistência Social" value={unid.porArea.assistencia} bg={AMBER} icon={<HeartHandshake className="w-5 h-5 text-white" />} />
            </div>
            <div className="bg-white rounded-2xl p-4 shadow-sm flex flex-col gap-3 min-h-0">
              <PanelTitle>Unidades cadastradas | por cidade</PanelTitle>
              <div className="flex-1 min-h-0 overflow-auto">
                <table className="w-full border-collapse" style={{ fontFamily: 'Barlow, sans-serif' }}>
                  <thead className="sticky top-0 bg-white z-10">
                    <tr style={{ fontSize: 11, letterSpacing: '0.08em', color: '#64748B' }} className="uppercase font-bold">
                      <th className="text-left  py-2 px-2 border-b border-gray-200">Cidade</th>
                      <th className="text-center py-2 px-2 border-b border-gray-200" style={{ color: NAVY }}>Unidades</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unid.porCidade.map(c => (
                      <tr key={c.cidade} className="hover:bg-gray-50 transition-colors">
                        <td className="text-left  py-1.5 px-2 border-b border-gray-100" style={{ fontSize: 12, color: '#334155', fontWeight: 500 }}>{c.cidade}</td>
                        <td className="text-center py-1.5 px-2 border-b border-gray-100" style={{ fontSize: 12, fontWeight: 700, color: NAVY }}>{fmt(c.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ─────────────── SOLICITAÇÕES (layout do BI) ─────────────── */}
        {sub === 'solicitacoes' && sol && (
          <div className="flex-1 min-h-0 grid gap-3" style={{ gridTemplateRows: 'auto 1fr' }}>
            {/* por área — barras verticais */}
            <div className="bg-white rounded-2xl p-4 shadow-sm flex flex-col gap-3" style={{ height: 200 }}>
              <PanelTitle>Solicitações por área</PanelTitle>
              <div className="flex-1 min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sol.porArea} margin={{ left: 8, right: 8, top: 18, bottom: 4 }}>
                    <XAxis dataKey="area" tick={{ fontSize: 13, fontFamily: "'Barlow', sans-serif", fill: '#334155', fontWeight: 600 }} axisLine={false} tickLine={false} />
                    <YAxis hide />
                    <Bar dataKey="total" fill={NAVY} radius={[4, 4, 0, 0]} barSize={90} isAnimationActive={false}>
                      <LabelList dataKey="total" position="top" formatter={(v: number) => fmt(v)} style={{ fontSize: 13, fontWeight: 800, fill: NAVY }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* por cidade + por território + por perfil */}
            <div className="grid gap-3 min-h-0" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
              {/* por cidade — tabela alfabética com mini-barras */}
              <MiniBarTable
                title="Solicitações por cidade"
                rows={[...sol.porCidade].sort((a, b) => a.cidade.localeCompare(b.cidade, 'pt-BR')).map(c => ({ label: c.cidade, total: c.total }))}
                total={sol.total}
              />

              {/* por território — tabela ordenada desc com mini-barras */}
              <MiniBarTable
                title="Solicitações por território"
                rows={sol.porTerritorio.map(t => ({ label: t.territorio, total: t.total }))}
                total={sol.total}
              />

              {/* por perfil — barras horizontais verdes */}
              <div className="bg-white rounded-2xl p-4 shadow-sm flex flex-col gap-3 min-h-0">
                <PanelTitle>Solicitações por perfil</PanelTitle>
                <div className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart layout="vertical" data={sol.porPerfil.slice(0, 12)} margin={{ left: 8, right: 48, top: 4, bottom: 4 }}>
                      <XAxis type="number" hide />
                      <YAxis type="category" dataKey="perfil" width={150} tick={{ fontSize: 11, fontFamily: "'Barlow', sans-serif", fill: '#334155', fontWeight: 500 }} axisLine={false} tickLine={false} />
                      <Bar dataKey="total" radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false}>
                        {sol.porPerfil.slice(0, 12).map((_, i) => <Cell key={i} fill={GREEN} />)}
                        <LabelList dataKey="total" position="right" formatter={(v: number) => fmt(v)} style={{ fontSize: 11, fontWeight: 700, fill: '#334155' }} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
