import { NextResponse } from 'next/server'
import OpenAI from 'openai'
import { buildCeReportHtml, type CeReportData, type ReportNarrative, type ReportVacinaGrupo } from '@/lib/reportTemplate'

// Agrega os endpoints CE + IA — precisa de runtime Node e tempo.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
const MODEL = process.env.OPENAI_MODEL ?? 'gpt-4o'

/* Referências nacionais (DATASUS/SIM) — cards comparativos Brasil */
const BR_MAT = 50.9   // óbitos maternos / 100 mil NV
const BR_INF = 12.4   // óbitos infantis / 1.000 NV

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyObj = Record<string, any>
const num = (v: unknown) => (v == null || Number.isNaN(Number(v)) ? 0 : Number(v))

/* ── agrupamento de vacinas (mesma lógica do dashboard) ──────────────────── */
const VACINA_GRUPOS: { titulo: string; chaves: string[] }[] = [
  { titulo: 'Ao Nascer', chaves: ['bcg', 'hepatite b (< 30', 'hepatite b (<30', 'hepatite b (30'] },
  { titulo: 'Menores de 1 Ano de Idade', chaves: ['pneumo 10', 'polio injet', 'polio oral', 'febre amarela', 'rotav', 'rotavirus', 'penta (dtp', 'pentavalente', 'meningo c', 'dtp', 'poliomielite'] },
  { titulo: '1 Ano de Idade', chaves: ['varicela', 'hepatite a', 'triplice viral', 'tríplice viral', 'pneumo 10 (1', 'dtp (1', 'meningo c (1', 'meningo c (reforc', 'meningo c (reforç'] },
]
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')

function agruparVacinas(vacMap: Record<string, number>): ReportVacinaGrupo[] {
  const grupos: ReportVacinaGrupo[] = VACINA_GRUPOS.map(g => ({ titulo: g.titulo, items: [] }))
  const usadas = new Set<string>()
  for (const grupo of grupos) {
    const def = VACINA_GRUPOS.find(g => g.titulo === grupo.titulo)!
    const entries = Object.entries(vacMap).sort(([a], [b]) => a.localeCompare(b))
    for (const [nome, pct] of entries) {
      if (usadas.has(nome)) continue
      if (def.chaves.some(c => norm(nome).includes(c))) {
        grupo.items.push({ label: nome, pct })
        usadas.add(nome)
      }
    }
  }
  const restantes = Object.entries(vacMap).filter(([n]) => !usadas.has(n)).sort(([a], [b]) => a.localeCompare(b))
  if (restantes.length) grupos.push({ titulo: 'Outras Vacinas', items: restantes.map(([label, pct]) => ({ label, pct })) })
  return grupos.filter(g => g.items.length > 0)
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const cidade = searchParams.get('cidade') ?? undefined
    const origin = new URL(req.url).origin
    const cidadeQs = cidade ? `&cidade=${encodeURIComponent(cidade)}` : ''
    const escopo: 'estadual' | 'municipal' = cidade ? 'municipal' : 'estadual'
    const local = cidade ?? 'Ceará'

    const j = async (path: string): Promise<AnyObj> => {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const r = await fetch(`${origin}${path}`, { cache: 'no-store' })
          if (r.ok) return await r.json()
          console.error(`[ce-gerar-relatorio] ${path} → HTTP ${r.status} (tentativa ${attempt})`)
        } catch (e) {
          console.error(`[ce-gerar-relatorio] ${path} falhou (tentativa ${attempt}):`, e)
        }
      }
      return {}
    }

    const [nasc, matMun, matCe, infMun, infCe, infNeo, infPos, cob] = await Promise.all([
      j(`/api/ce-nascidos-vivos-metrics?x=1${cidadeQs}`),
      j(`/api/ce-mortalidade-materna-metrics?x=1${cidadeQs}`),
      j(`/api/ce-mortalidade-materna-metrics?x=1`),
      j(`/api/ce-mortalidade-infantil-metrics?grupo=Infantil${cidadeQs}`),
      j(`/api/ce-mortalidade-infantil-metrics?grupo=Infantil`),
      j(`/api/ce-mortalidade-infantil-metrics?grupo=Neonatal${cidadeQs}`),
      j(`/api/ce-mortalidade-infantil-metrics?grupo=Pós-neonatal${cidadeQs}`),
      j(`/api/ce-cobertura-vacinal-metrics?vacina=BCG${cidadeQs}`),
    ])

    /* ── Mortalidade materna: tendência ─────────────────────────────────────── */
    const matArr: AnyObj[] = matMun.porAno ?? []
    let matTend: 'up' | 'down' | 'neutral' = 'neutral'
    let matTendLabel = 'Estável'
    if (matArr.length >= 2) {
      const first = num(matArr[0].taxa), last = num(matArr.at(-1)?.taxa)
      if (last > first * 1.05) { matTend = 'up'; matTendLabel = 'Crescente' }
      else if (last < first * 0.95) { matTend = 'down'; matTendLabel = 'Decrescente' }
    }

    /* ── Mortalidade infantil: tabela por grupo etário ──────────────────────── */
    const infRow = (label: string, r: AnyObj) => {
      const last = r.porAno?.at(-1) ?? {}
      const obitos = num(last.obitosTotais)
      const evitaveis = num(last.obitosEvitaveis)
      return { grupo: label, obitos, evitaveis, pctEvit: obitos ? evitaveis / obitos * 100 : 0 }
    }
    const infTable = [
      infRow('Neonatal (0–27 dias)', infNeo),
      infRow('Pós-neonatal (28d–1 ano)', infPos),
      infRow('Infantil (total < 1 ano)', infMun),
    ]

    /* ── Cobertura vacinal ──────────────────────────────────────────────────── */
    const vacMap: Record<string, number> = {}
    for (const [k, v] of Object.entries(cob.vacinas ?? {})) vacMap[k] = num(v)
    const vacinaGrupos = agruparVacinas(vacMap)
    const vacVals = Object.values(vacMap)
    const vacMediaPct = vacVals.length ? vacVals.reduce((s, v) => s + v, 0) / vacVals.length : 0

    /* ── headers ────────────────────────────────────────────────────────────── */
    const now = new Date()
    const mesAno = `${cap(MESES[now.getMonth()])}/${now.getFullYear()}`
    const dataGeracao = now.toLocaleDateString('pt-BR')

    const data: CeReportData = {
      escopo, local, mesAno, dataGeracao,
      nascAnoRecente: num(nasc.anoRecente) || null,
      nascTotalRecente: num(nasc.totalRecente),
      nascVariacao: num(nasc.variacao),
      nascPorAno: (nasc.porAno ?? []).map((r: AnyObj) => ({ ano: num(r.ano), total: num(r.total) })),
      nascPorCidade: (nasc.porCidade ?? []).map((r: AnyObj) => ({ cidade: String(r.cidade), total: num(r.total) })),
      matAnoRecente: num(matMun.anoRecente) || null,
      matMun: num(matMun.taxa), matObitos: num(matMun.obitos), matBrasil: BR_MAT,
      matCeara: num(matCe.taxa) || null,
      matTendencia: matTend, matTendLabel,
      matPorAno: (matMun.porAno ?? []).map((r: AnyObj) => ({ ano: num(r.ano), taxa: num(r.taxa), obitos: num(r.obitos) })),
      infAnoRecente: num(infMun.anoRecente) || null,
      infMun: num(infMun.taxaTotais), infBrasil: BR_INF, infCeara: num(infCe.taxaTotais) || null,
      infPorAno: (infMun.porAno ?? []).map((r: AnyObj) => ({ ano: num(r.ano), taxa: num(r.taxaTotais), obitos: num(r.obitosTotais) })),
      infTable,
      vacAno: num(cob.anoRecente) || '—',
      vacMediaPct,
      vacinaGrupos,
    }

    const narrative = await gerarNarrativa(data)
    const html = buildCeReportHtml(data, narrative)
    return NextResponse.json({ html, municipio: local, escopo })
  } catch (err) {
    console.error('[/api/ce-gerar-relatorio]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao gerar relatório' }, { status: 500 })
  }
}

async function gerarNarrativa(d: CeReportData): Promise<ReportNarrative> {
  const estadual = d.escopo === 'estadual'
  const ENT = estadual ? 'estado do Ceará' : 'município'
  const ENT_ART = estadual ? 'do estado' : 'do município'

  const resumo = {
    escopo: d.escopo,
    local: d.local,
    nascidos_vivos: { ano: d.nascAnoRecente, total: d.nascTotalRecente, variacao_pct: d.nascVariacao, por_ano: d.nascPorAno },
    mortalidade_materna: { taxa_local: d.matMun, taxa_ceara: d.matCeara, taxa_brasil: d.matBrasil, obitos: d.matObitos, tendencia: d.matTendLabel, por_ano: d.matPorAno },
    mortalidade_infantil: { taxa_local: d.infMun, taxa_ceara: d.infCeara, taxa_brasil: d.infBrasil, por_grupo: d.infTable, por_ano: d.infPorAno },
    cobertura_vacinal: { ano: d.vacAno, media_pct: d.vacMediaPct, vacinas: d.vacinaGrupos.flatMap(g => g.items.map(v => ({ grupo: g.titulo, vacina: v.label, cobertura: v.pct }))) },
  }

  try {
    const resp = await openai.chat.completions.create({
      model: MODEL,
      temperature: 0.35,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `Você é um analista sênior de saúde pública e primeira infância. Receberá DADOS REAIS consolidados ${estadual ? 'do estado do Ceará' : 'de um município do Ceará'} (nascidos vivos SINASC, mortalidade materna e infantil SIM/DATASUS, cobertura vacinal RNDS).
Produza o conteúdo analítico do relatório com tom acolhedor, propositivo e sem alarmismo.

ESCOPO — REGRA OBRIGATÓRIA:
- Este relatório é ${estadual ? 'ESTADUAL: refere-se ao ESTADO DO CEARÁ. Use "o estado", "o Ceará". NUNCA diga "município".' : 'MUNICIPAL: refere-se a um único município do Ceará. Use "o município".'}
- Ao nomear o recorte, use "${ENT}".

REGRAS DOS DADOS:
- NUNCA invente números; baseie-se SOMENTE nos dados fornecidos. Se um dado for null/ausente, não o cite.
- Cobertura vacinal é um ÍNDICE (pode passar de 100%); não trate como proporção simples.
- Compare taxas com Brasil/Ceará de forma contextualizada, sem alarmismo.

Retorne SOMENTE JSON no formato:
{
  "resumoExecutivo": "Parágrafo único (3-5 frases) acolhedor sobre os indicadores ${ENT_ART} (nascidos vivos, mortalidade materna/infantil, cobertura vacinal).",
  "notas": {
    "nascidos": "1 frase sobre os nascidos vivos e sua evolução.",
    "mortMaterna": "1 frase contextualizada sobre mortalidade materna comparando com Ceará/Brasil.",
    "mortInfantil": "1 frase contextualizada sobre mortalidade infantil e causas evitáveis.",
    "vacinal": "1 frase sobre cobertura vacinal em tom de incentivo, lembrando que é índice."
  },
  "insights": [
    {"titulo": "título curto e positivo", "texto": "2-3 frases com orientação concreta"},
    {"titulo": "...", "texto": "..."},
    {"titulo": "...", "texto": "..."}
  ],
  "cartaBullets": [
    "1 frase reconhecendo avanços ${ENT_ART}.",
    "1 frase de orientação em vigilância da mortalidade materna/infantil.",
    "1 frase de orientação sobre cobertura vacinal.",
    "1 frase de compromisso com a primeira infância no Ceará."
  ]
}`,
        },
        { role: 'user', content: `DADOS:\n${JSON.stringify(resumo)}` },
      ],
    })
    const r = JSON.parse(resp.choices[0].message.content!)
    const insights = Array.isArray(r.insights) ? r.insights.slice(0, 3) : []
    const cartaBullets = Array.isArray(r.cartaBullets) ? r.cartaBullets.slice(0, 4) : []
    const resumoExecutivo = typeof r.resumoExecutivo === 'string' ? r.resumoExecutivo : ''
    const notas = (r.notas && typeof r.notas === 'object') ? r.notas as Record<string, string> : {}
    if (insights.length && cartaBullets.length) return { resumoExecutivo, notas, insights, cartaBullets }
  } catch (err) {
    console.error('[ce-gerar-relatorio] IA falhou:', err)
  }

  // fallback se IA indisponível
  return {
    resumoExecutivo: `${estadual ? 'O estado do Ceará' : `O município de ${d.local}`} apresenta um panorama consolidado da primeira infância, reunindo nascidos vivos, mortalidade materna e infantil e cobertura vacinal. Este relatório oferece uma leitura integrada desses indicadores para apoiar o planejamento de ações de cuidado.`,
    notas: {
      nascidos: 'O registro de nascidos vivos é a base para o cálculo das taxas de mortalidade e para o planejamento da rede de atenção materno-infantil.',
      mortMaterna: 'Os dados de mortalidade materna devem ser lidos em contexto, considerando as referências estadual e nacional.',
      mortInfantil: 'O monitoramento da mortalidade infantil, em especial das causas evitáveis, orienta o fortalecimento das ações preventivas.',
      vacinal: 'A cobertura vacinal reflete o esforço das equipes de saúde — manter o calendário em dia protege as crianças (lembrando que a cobertura é um índice e pode passar de 100%).',
    },
    insights: [
      { titulo: 'Fortalecer a vigilância', texto: 'O acompanhamento integrado de nascidos vivos e óbitos permite identificar oportunidades de melhoria na atenção materno-infantil.' },
      { titulo: 'Causas evitáveis', texto: 'Priorizar a redução das mortes por causas evitáveis é um caminho concreto para melhorar os indicadores infantis.' },
      { titulo: 'Cobertura vacinal', texto: 'Manter altas coberturas vacinais é uma das ações de maior impacto na saúde da primeira infância.' },
    ],
    cartaBullets: [
      `Reconhecemos o esforço ${ENT_ART} no cuidado com a primeira infância.`,
      'Seguimos juntos no fortalecimento da vigilância da mortalidade materna e infantil.',
      'Incentivamos a manutenção de altas coberturas vacinais em todas as faixas.',
      'O compromisso com a primeira infância no Ceará orienta as próximas ações.',
    ],
  }
}
