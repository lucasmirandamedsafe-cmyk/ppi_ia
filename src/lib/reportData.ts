/**
 * Agregação compartilhada do Relatório Piauí.
 * Reúne ~16 endpoints internos + IA e devolve o ReportData + narrativa,
 * consumido tanto por /api/gerar-relatorio (HTML) quanto por /api/gerar-pptx (PPTX).
 */

import OpenAI from 'openai'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, cityFilter, type LocationFilter } from '@/lib/locationFilter'
import type { ReportData, ReportNarrative, ReportCarretinha, MatReportInput } from '@/lib/reportTemplate'
import type { Recomendacoes } from '@/lib/presentationTemplate'

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
const MODEL = process.env.OPENAI_MODEL ?? 'gpt-4o'

/* Referências nacionais (DATASUS/SIM) — cards comparativos Brasil */
const BR_MAT = 50.9   // óbitos maternos / 100 mil NV (referência nacional recente)
const BR_INF = 12.4   // óbitos infantis / 1.000 NV (referência nacional recente)

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/* ── extra MySQL: faixa etária 0-3 / 4-5 / 6 (DISTINCT cpf) ───────────────── */
const sqlFaixa = (loc: LocationFilter) => `
  SELECT
    SUM(CASE WHEN idade < 4 THEN 1 ELSE 0 END)              AS f03,
    SUM(CASE WHEN idade BETWEEN 4 AND 5 THEN 1 ELSE 0 END)  AS f45,
    SUM(CASE WHEN idade = 6 THEN 1 ELSE 0 END)              AS f6
  FROM (
    SELECT u.cpf, MAX(TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE())) AS idade
    FROM usuario u
    JOIN end_bairro b ON b.id = u.end_bairro_id
    WHERE u.excluido = 0 AND u.perfil_id IN (5,9) AND b.end_cidade_id <> 283
      ${cityFilter(loc, 'b.end_cidade_id')}
      AND u.nome IS NOT NULL AND u.nome <> '' AND u.data_nascimento IS NOT NULL
      AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
    GROUP BY u.cpf
  ) t
`

/* ── extra MySQL: meses prováveis de parto (top 3) ────────────────────────── */
const sqlMesesParto = (loc: LocationFilter) => `
  SELECT YEAR(ug.data_provavel_parto) AS ano, MONTH(ug.data_provavel_parto) AS mes,
    COUNT(DISTINCT ug.usuario_has_unidade_saude_id) AS n
  FROM usu_gestacao ug
  JOIN usuario_has_unidade_saude uhu ON ug.usuario_has_unidade_saude_id = uhu.id
  JOIN usuario u ON uhu.usuario_id = u.id
  JOIN end_bairro b ON b.id = u.end_bairro_id
  WHERE ug.excluido = 0 AND u.excluido = 0 AND b.end_cidade_id <> 283
    ${cityFilter(loc, 'b.end_cidade_id')}
    AND u.nome IS NOT NULL AND u.nome <> '' AND u.data_nascimento IS NOT NULL
    AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) > 10
    AND ug.status = 'Em concepção'
    AND FLOOR(DATEDIFF(CURDATE(), ug.data_ultima_menstruacao) / 7) BETWEEN 0 AND 42
    AND ug.data_provavel_parto IS NOT NULL AND ug.data_provavel_parto >= CURDATE()
  GROUP BY ano, mes ORDER BY n DESC, ano, mes LIMIT 3
`

const VACINA_GRUPOS: { titulo: string; chaves: string[] }[] = [
  { titulo: 'Ao Nascer', chaves: ['bcg', 'hepatite b (< 30', 'hepatite b (<30', 'hepatite b (30'] },
  { titulo: 'Menores de 1 Ano de Idade', chaves: ['pneumo 10', 'polio injet', 'polio oral', 'febre amarela', 'rotav', 'rotavirus', 'penta (dtp', 'pentavalente', 'meningo c', 'dtp', 'poliomielite'] },
  { titulo: '1 Ano de Idade', chaves: ['varicela', 'hepatite a', 'triplice viral', 'tríplice viral', 'pneumo 10 (1', 'dtp (1', 'meningo c (reforco', 'meningo c (reforç'] },
]
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')

function agruparVacinas(vacMap: Record<string, number>) {
  const grupos: { titulo: string; items: { label: string; pct: number | null }[] }[] = VACINA_GRUPOS.map(g => ({ titulo: g.titulo, items: [] }))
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

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyObj = Record<string, any>
const num = (v: unknown) => (v == null || Number.isNaN(Number(v)) ? 0 : Number(v))
function fmtMaybe(n: number) { return n ? n.toLocaleString('pt-BR') : '—' }

export interface AggregatedReport {
  data: ReportData
  narrative: ReportNarrative
  municipio: string
  escopo: 'municipal' | 'estadual'
}

/** Reúne todos os indicadores do relatório Piauí e gera a narrativa de IA. */
/**
 * Agregação LEVE — só mortalidade materna (sem IA, sem os ~16 endpoints).
 * Usada pelo /api/gerar-relatorio-materna para o relatório focado.
 */
export async function aggregateMortalidadeMaterna(req: Request): Promise<MatReportInput> {
  const origin = new URL(req.url).origin
  // Aceita o NOME da cidade (mesmo formato do /api/mortalidade-materna-metrics
  // e do que a MortalidadeMaternaView já possui). Vazio = estadual.
  const cidadeNome = (new URL(req.url).searchParams.get('cidade') ?? '').trim() || undefined

  const j = async (path: string): Promise<AnyObj> => {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const r = await fetch(`${origin}${path}`, { cache: 'no-store' })
        if (r.ok) return await r.json()
      } catch { /* tenta de novo */ }
    }
    return {}
  }

  const filtros = cidadeNome ? await j('/api/filtros') : {}
  const cidadeObj = cidadeNome ? (filtros.cidades ?? []).find((c: AnyObj) => c.nome === cidadeNome) : undefined
  const territObj = cidadeObj?.territorioId
    ? (filtros.territorios ?? []).find((t: AnyObj) => t.id === cidadeObj.territorioId)
    : undefined
  const escopo: 'municipal' | 'estadual' = cidadeNome ? 'municipal' : 'estadual'
  const municipio = cidadeNome ?? 'Piauí (Estado)'
  const cidadePgQs = cidadeNome ? `&cidade=${encodeURIComponent(cidadeNome)}` : ''

  const [matMunR, matPiR] = await Promise.all([
    j(`/api/mortalidade-materna-metrics?x=1${cidadePgQs}`),
    j(`/api/mortalidade-materna-metrics?x=1`),
  ])

  const tendArr: AnyObj[] = matMunR.porAno ?? []
  let matTend: 'up' | 'down' | 'neutral' = 'neutral'
  let matTendLabel = 'Estável'
  if (tendArr.length >= 2) {
    const first = num(tendArr[0].taxa), last = num(tendArr.at(-1)?.taxa)
    if (last > first * 1.05) { matTend = 'up'; matTendLabel = 'Crescente' }
    else if (last < first * 0.95) { matTend = 'down'; matTendLabel = 'Decrescente' }
  }

  const now = new Date()
  return {
    municipio, escopo,
    mesAno: `${cap(MESES[now.getMonth()])}/${now.getFullYear()}`,
    dataGeracao: now.toLocaleDateString('pt-BR'),
    mesorregiao: escopo === 'estadual' ? 'Todos os territórios' : (territObj?.nome ?? '—'),
    matBrasil: BR_MAT,
    matPiaui: num(matPiR.taxa) || null,
    matMun: num(matMunR.taxa),
    matObitos: num(matMunR.obitos),
    matTendencia: matTend,
    matTendLabel,
    matPorAno: (matMunR.porAno ?? []).map((r: AnyObj) => ({ ano: num(r.ano), taxa: num(r.taxa), obitos: num(r.obitos) })),
    matAnoRecente: num(matMunR.anoRecente) || null,
    matPorCausa: matMunR.porCausa ?? null,
    matPorCausaPorAno: (matMunR.porCausaPorAno ?? []).map((r: AnyObj) => ({ ano: num(r.ano), diretas: num(r.diretas), indiretas: num(r.indiretas), total: num(r.total) })),
  }
}

export async function aggregateReport(req: Request): Promise<AggregatedReport> {
  const loc = parseLocation(req)
  const origin = new URL(req.url).origin
  const qs = new URL(req.url).searchParams.toString()
  const q = qs ? `?${qs}` : ''

  const j = async (path: string): Promise<AnyObj> => {
    // Tenta 2x: no deploy serverless, picos de latência/pool podem derrubar
    // a 1ª chamada. Engolir o erro silenciosamente deixava seções vazias.
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const r = await fetch(`${origin}${path}`, { cache: 'no-store' })
        if (r.ok) return await r.json()
        console.error(`[reportData] ${path} → HTTP ${r.status} (tentativa ${attempt})`)
      } catch (e) {
        console.error(`[reportData] ${path} falhou (tentativa ${attempt}):`, e)
      }
    }
    return {}
  }

  /* nome da cidade (p/ Postgres) + território */
  const filtros = await j('/api/filtros')
  const cidadeObj = loc.cidade ? (filtros.cidades ?? []).find((c: AnyObj) => c.id === loc.cidade) : undefined
  const cidadeNome: string | undefined = cidadeObj?.nome
  const territObj = (loc.territorio ?? cidadeObj?.territorioId)
    ? (filtros.territorios ?? []).find((t: AnyObj) => t.id === (loc.territorio ?? cidadeObj?.territorioId))
    : undefined
  const escopo: 'municipal' | 'estadual' = cidadeNome ? 'municipal' : 'estadual'
  const municipio = cidadeNome ?? 'Piauí (Estado)'
  const cidadePg = cidadeNome // Postgres usa nome; undefined = estadual
  const cidadePgQs = cidadePg ? `&cidade=${encodeURIComponent(cidadePg)}` : ''

  /* coleta paralela */
  const [
    demo, saude, nut, edu, par, seg,
    matMunR, matPiR, infIMunR, infIPiR, infNeoR, infPosR, cob, carr, obitos2026R,
    impl,
    faixaRows, mesesRows,
  ] = await Promise.all([
    j(`/api/dashboard-metrics${q}`),
    j(`/api/saude-metrics${q}`),
    j(`/api/nutricao-metrics${q}`),
    j(`/api/educacao-metrics${q}`),
    j(`/api/parentalidade-metrics${q}`),
    j(`/api/seguranca-metrics${q}`),
    j(`/api/mortalidade-materna-metrics?x=1${cidadePgQs}`),
    j(`/api/mortalidade-materna-metrics?x=1`),
    j(`/api/mortalidade-infantil-metrics?grupo=Infantil${cidadePgQs}`),
    j(`/api/mortalidade-infantil-metrics?grupo=Infantil`),
    j(`/api/mortalidade-infantil-metrics?grupo=Neonatal${cidadePgQs}`),
    j(`/api/mortalidade-infantil-metrics?grupo=Pós-neonatal${cidadePgQs}`),
    j(`/api/cobertura-vacinal-metrics?vacina=BCG${cidadePgQs}`),
    j(`/api/carretinha-metrics${cidadePgQs ? `?${cidadePgQs.slice(1)}` : ''}`),
    j(`/api/obitos-maternos-2026`),
    j(`/api/implantacao-metrics${q}`),
    queryMySQL<{ f03: number; f45: number; f6: number }>(sqlFaixa(loc)),
    queryMySQL<{ ano: number; mes: number; n: number }>(sqlMesesParto(loc)),
  ])

  /* ── Crianças ─────────────────────────────────────────────────────────── */
  const criancasTotal = num(demo.criancas)
  const f = faixaRows[0] ?? { f03: 0, f45: 0, f6: 0 }

  // cor: mescla variantes (PARDO→Parda etc.)
  const corBuckets: { key: string; label: string; cls: string }[] = [
    { key: 'PARD', label: 'Parda', cls: '' },
    { key: 'PRET', label: 'Preta', cls: 'c-navy' },
    { key: 'BRANC', label: 'Branca', cls: 'c-yellow' },
    { key: 'AMAREL', label: 'Amarela', cls: 'c-purple' },
    { key: 'IND', label: 'Indígena', cls: 'c-pink' },
  ]
  const corArr: AnyObj[] = demo.cor ?? []
  const cor = corBuckets.map(b => {
    const total = corArr.filter(c => String(c.cor).toUpperCase().startsWith(b.key)).reduce((s, c) => s + num(c.total), 0)
    return { label: b.label, total, pct: criancasTotal ? total / criancasTotal * 100 : 0, cls: b.cls }
  }).filter(b => b.total > 0)

  /* ── Gestantes ────────────────────────────────────────────────────────── */
  const mesesParto = mesesRows.map((r, i) => ({
    mes: `${cap(MESES[(num(r.mes) - 1 + 12) % 12])}/${num(r.ano)}`,
    n: num(r.n),
    pct: num(saude.total) ? num(r.n) / num(saude.total) * 100 : 0,
    badge: (i === 0 ? 'green' : i === 1 ? 'yellow' : 'gray') as 'green' | 'yellow' | 'gray',
    relevancia: i === 0 ? 'Planejamento prioritário' : i === 1 ? 'Atenção moderada' : 'Regular',
  }))

  /* ── Mortalidade ──────────────────────────────────────────────────────── */
  const tendArr: AnyObj[] = matMunR.porAno ?? []
  let matTend: 'up' | 'down' | 'neutral' = 'neutral'
  let matTendLabel = 'Estável'
  if (tendArr.length >= 2) {
    const first = num(tendArr[0].taxa), last = num(tendArr.at(-1)?.taxa)
    if (last > first * 1.05) { matTend = 'up'; matTendLabel = 'Crescente' }
    else if (last < first * 0.95) { matTend = 'down'; matTendLabel = 'Decrescente' }
  }
  const infRow = (label: string, r: AnyObj) => ({
    grupo: label, obitos: num(r.taxaTotais ? r.porAno?.at(-1)?.obitosTotais : 0) || num(r.porAno?.at(-1)?.obitosTotais),
    evitaveis: num(r.porAno?.at(-1)?.obitosEvitaveis),
    pctEvit: num(r.porAno?.at(-1)?.obitosTotais) ? num(r.porAno?.at(-1)?.obitosEvitaveis) / num(r.porAno?.at(-1)?.obitosTotais) * 100 : 0,
  })
  const infTable = [
    infRow('Neonatal (0–27 dias)', infNeoR),
    infRow('Pós-neonatal (28d–1 ano)', infPosR),
    infRow('Infantil (total < 1 ano)', infIMunR),
  ]

  /* ── Nutrição ─────────────────────────────────────────────────────────── */
  const M = nut.metrics ?? {}
  const aval = num(nut.avaliadas)
  const pesoDistSrc: AnyObj[] = M.peso?.dist ?? []
  const badgeFor = (label: string) =>
    /muito baixo/i.test(label) ? 'badge-red'
      : /baixo/i.test(label) ? 'badge-yellow'
      : /normal/i.test(label) ? 'badge-green'
      : /elevado/i.test(label) ? 'badge-yellow'
      : 'badge-gray'
  const pesoDist = pesoDistSrc.map(r => ({ label: String(r.bucket), n: num(r.value), pct: num(r.pct), badge: badgeFor(String(r.bucket)), n12m: num(r.n12m), nMais12m: num(r.nMais12m) }))
  const semDados = (metric: AnyObj) => num((metric?.dist ?? []).find((x: AnyObj) => x.bucket === 'Sem dados')?.value)
  const comDados = (metric: AnyObj) => Math.max(0, aval - semDados(metric))
  const estaturaComDados = comDados(M.estatura)
  const imcComDados = comDados(M.imc)
  const cefalicoComDados = comDados(M.cefalico)
  const braquialComDados = comDados(M.braquial)
  const pctOf = (n: number) => aval ? n / aval * 100 : 0

  /* ── Educação ─────────────────────────────────────────────────────────── */
  const zonaMat: AnyObj[] = edu.matriculaZona ?? []
  const urb = zonaMat.find(z => z.key === 'urbana') ?? {}
  const rur = zonaMat.find(z => z.key === 'rural') ?? {}
  const bncc = num(edu.bnccTotal) > 0 ? {
    avaliadas:  num(edu.bnccTotal),
    encamSaude: num(edu.encamSaude),  pctSaude:  num(edu.pctEncamSaude),
    encamAssist: num(edu.encamAssist), pctAssist: num(edu.pctEncamAssist),
  } : null

  /* ── Vacinas ──────────────────────────────────────────────────────────── */
  const vacMap: Record<string, number> = {}
  for (const [k, v] of Object.entries(cob.vacinas ?? {})) vacMap[k] = num(v)
  const vacinaGrupos = agruparVacinas(vacMap)

  /* ── Socioeconômico ───────────────────────────────────────────────────── */
  const insegPct = num(seg.totalAvaliadas) ? num(par.insegAlimentar) / num(seg.totalAvaliadas) * 100 : num(par.pctInsegAlimentar)

  /* ── data/headers ─────────────────────────────────────────────────────── */
  const now = new Date()
  const mesAno = `${cap(MESES[now.getMonth()])}/${now.getFullYear()}`
  const dataGeracao = now.toLocaleDateString('pt-BR')
  const mesorregiao = escopo === 'estadual' ? 'Todos os territórios' : (territObj?.nome ?? '—')

  const data: ReportData = {
    municipio, escopo, mesAno, dataGeracao, mesorregiao,
    populacaoEst: '—', pop06Est: fmtMaybe(criancasTotal),
    criancasTotal,
    faixa: { f03: num(f.f03), f45: num(f.f45), f6: num(f.f6) },
    zona: { urbana: num(demo.zona?.urbana), rural: num(demo.zona?.rural), pctUrbana: num(demo.zona?.pctUrbana), pctRural: num(demo.zona?.pctRural) },
    cor,
    gestTotal: num(saude.total), gestAdolescentes: num(saude.adolescentes), gestPctAdolescentes: num(saude.pctAdolescentes), gestAltoRisco: num(saude.altoRisco),
    mesesParto,
    matBrasil: BR_MAT, matPiaui: num(matPiR.taxa) || null, matMun: num(matMunR.taxa), matObitos: num(matMunR.obitos), matTendencia: matTend, matTendLabel,
    matPorAno: (matMunR.porAno ?? []).map((r: AnyObj) => ({ ano: num(r.ano), taxa: num(r.taxa), obitos: num(r.obitos) })),
    matAnoRecente: num(matMunR.anoRecente) || null,
    matPorCausa: matMunR.porCausa ?? null,
    matPorCausaPorAno: (matMunR.porCausaPorAno ?? []).map((r: AnyObj) => ({ ano: num(r.ano), diretas: num(r.diretas), indiretas: num(r.indiretas), total: num(r.total) })),
    infBrasil: BR_INF, infPiaui: num(infIPiR.taxaTotais) || null, infMun: num(infIMunR.taxaTotais), infTable,
    infPorAno: (infIMunR.porAno ?? []).map((r: AnyObj) => ({ ano: num(r.ano), taxa: num(r.taxaTotais), obitos: num(r.obitosTotais) })),
    infAnoRecente: num(infIMunR.anoRecente) || null,
    pesoDist,
    estaturaDist: (M.estatura?.dist ?? []).map((r: AnyObj) => ({ label: String(r.bucket), n: num(r.value), pct: num(r.pct), n12m: num(r.n12m), nMais12m: num(r.nMais12m) })),
    cefalicoDist: (M.cefalico?.dist ?? []).map((r: AnyObj) => ({ label: String(r.bucket), n: num(r.value), pct: num(r.pct), n12m: num(r.n12m), nMais12m: num(r.nMais12m) })),
    braquialDist: (M.braquial?.dist ?? []).map((r: AnyObj) => ({ label: String(r.bucket), n: num(r.value), pct: num(r.pct), n12m: num(r.n12m), nMais12m: num(r.nMais12m) })),
    estaturaComDados, estaturaPct: pctOf(estaturaComDados), imcN: imcComDados, imcPct: pctOf(imcComDados),
    cefalicoComDados, cefalicoPct: pctOf(cefalicoComDados), braquialN: braquialComDados,
    matriculados: num(edu.matriculados), pctMatriculados: num(edu.pctMatriculados), matUrbana: num(urb.sim), matRural: num(rur.sim),
    naoMatriculados: num(edu.semMatricula), pctNaoMatriculados: num(edu.pctSemMatricula), naoUrbana: num(urb.nao), naoRural: num(rur.nao),
    bncc,
    encamEspecialidade: (edu.encamEspecialidade ?? []).map((r: AnyObj) => ({ label: String(r.label), n: num(r.n), pct: num(r.pct) })),
    vacinaGrupos, vacAno: num(cob.anoRecente) || '—',
    monoTotal: num(par.monoparental), assistTotal: num(seg.totalAvaliadas), bolsaFamilia: num(seg.beneficio),
    acessoServicos: [
      { label: 'Inscritas no CadÚnico',   n: num(seg.cadunico),  pct: num(seg.pctCadunico),  cls: 'c-navy'   },
      { label: 'Com Benefício Social',     n: num(seg.beneficio), pct: num(seg.pctBeneficio),  cls: 'c-yellow' },
      { label: 'Recebem Visita de ACS',    n: num(seg.visitaAcs), pct: num(seg.pctVisitaAcs),  cls: 'c-purple' },
      { label: 'Recebem Visita do CRAS',   n: num(seg.visitaCras),pct: num(seg.pctVisitaCras), cls: 'c-orange' },
    ],
    renda: (seg.renda ?? []).map((r: AnyObj) => ({ label: String(r.label), n: num(r.n), pct: num(r.pct), cls: 'c-orange' })),
    beneficios: (seg.beneficios ?? []).map((r: AnyObj) => ({ label: String(r.label), n: num(r.n), pct: num(r.pct) })),
    insegQuestoes: (seg.inseg ?? []).map((r: AnyObj) => ({ pergunta: String(r.pergunta), sim: num(r.sim), nao: num(r.nao), pctSim: num(r.pctSim), pctNao: num(r.pctNao) })),
    insegGrave: num(par.insegAlimentar), insegRural: null, insegPct,
    /* Novas seções socioeconômicas */
    criancaCaracterizacao: seg.criancaCaracterizacao ?? undefined,
    gestanteCaracterizacao: seg.gestanteCaracterizacao ?? undefined,
    comunidades: (seg.comunidades ?? []).map((r: AnyObj) => ({
      comunidade: String(r.comunidade),
      total: num(r.total),
      pct: num(r.pct),
    })),
    abastecimentoAgua: (seg.abastecimentoAgua ?? []).map((r: AnyObj) => ({
      escolha_id: num(r.escolha_id),
      opcao: String(r.opcao),
      familias: num(r.familias),
    })),
    pctSemSaneamento: num(seg.pctSemSaneamento),
    familiasSemSaneamento: num(seg.familiasSemSaneamento),
    indicadores: (seg.indicadores ?? []).map((r: AnyObj) => ({
      id: num(r.id),
      label: String(r.label),
      dir: String(r.dir),
      sim: num(r.sim),
      total: num(r.total),
      pctSim: num(r.pctSim),
      pctVuln: num(r.pctVuln),
      n: num(r.n),
    })),
    escolaridadeResponsaveis: (seg.escolaridadeResponsaveis ?? []).map((r: AnyObj) => ({
      nivel: String(r.nivel),
      total: num(r.total),
      pct: num(r.pct),
    })),
    carretinha: carr.total > 0 ? {
      total: num(carr.total),
      comOculos: num(carr.comOculos),
      totalOftalmologia: num(carr.totalOftalmologia),
      pctOculos: num(carr.pctOculos),
      totalMunicipios: (carr.porCidade ?? []).length,
      porCarretinha: (carr.porCarretinha ?? []).map((r: AnyObj) => ({ label: String(r.label), total: num(r.total), pct: num(r.pct) })),
      porEspecialidade: (carr.porEspecialidade ?? []).map((r: AnyObj) => ({ label: String(r.label), total: num(r.total), pct: num(r.pct) })),
      porCor: (carr.porCor ?? []).map((r: AnyObj) => ({ label: String(r.label), total: num(r.total), pct: num(r.pct) })),
      porIdade: (carr.porIdade ?? []).map((r: AnyObj) => ({ label: String(r.label), total: num(r.total), pct: num(r.pct) })),
      porZona: (carr.porZona ?? []).map((r: AnyObj) => ({ label: String(r.label), total: num(r.total), pct: num(r.pct) })),
    } as ReportCarretinha : undefined,
    obitosMaternos2026: (obitos2026R?.rows ?? []).map((r: Record<string, unknown>) => ({
      ordem: Number(r.ORDEM),
      idade: String(r.IDADE ?? ''),
      municipio: String(r['MUNICIPIO-R'] ?? ''),
      causa: String(r['SCB_DO_SIM/ORIGINAL'] ?? ''),
      status: String(r['STATUS_DA_INVEST.'] ?? '—'),
    })),
    /* IMPLANTAÇÃO — área = área de atuação, território = território (recortes distintos).
     * As queries do /api/implantacao-metrics já vêm filtradas por município (loc/q).
     * Território só faz sentido no escopo estadual. */
    implantacao: {
      profissionais: {
        porArea: {
          saude:       num(impl.profissionais?.porArea?.saude),
          educacao:    num(impl.profissionais?.porArea?.educacao),
          assistencia: num(impl.profissionais?.porArea?.assistencia),
          total:       num(impl.profissionais?.porArea?.total),
        },
        porCidade: (impl.profissionais?.porCidade ?? []).map((r: AnyObj) => ({
          cidade: String(r.cidade), saude: num(r.saude), educacao: num(r.educacao),
          assistencia: num(r.assistencia), total: num(r.total),
        })),
      },
      unidades: {
        total: num(impl.unidades?.total),
        porArea: {
          saude:       num(impl.unidades?.porArea?.saude),
          educacao:    num(impl.unidades?.porArea?.educacao),
          assistencia: num(impl.unidades?.porArea?.assistencia),
        },
        porCidade: (impl.unidades?.porCidade ?? []).map((r: AnyObj) => ({ cidade: String(r.cidade), total: num(r.total) })),
      },
      solicitacoes: {
        total: num(impl.solicitacoes?.total),
        porArea: (impl.solicitacoes?.porArea ?? []).map((r: AnyObj) => ({ area: String(r.area), total: num(r.total) })),
        porTerritorio: escopo === 'estadual'
          ? (impl.solicitacoes?.porTerritorio ?? []).map((r: AnyObj) => ({ territorio: String(r.territorio), total: num(r.total) }))
          : [],
      },
    },
  }

  const narrative = await gerarNarrativa(data)
  return { data, narrative, municipio, escopo }
}

export async function gerarNarrativa(d: ReportData): Promise<ReportNarrative> {
  const resumo = {
    escopo: d.escopo,
    local: d.municipio,
    criancas_0_6: d.criancasTotal,
    faixa_etaria: d.faixa,
    zona: d.zona,
    cor_raca: d.cor.map(c => ({ cor: c.label, n: c.total, pct: c.pct })),
    gestantes: { total: d.gestTotal, adolescentes: d.gestAdolescentes, pct_adolescentes: d.gestPctAdolescentes, alto_risco: d.gestAltoRisco },
    mortalidade_materna: { taxa_municipio: d.matMun, taxa_piaui: d.matPiaui, taxa_brasil: d.matBrasil, obitos: d.matObitos, tendencia: d.matTendLabel },
    mortalidade_infantil: { taxa_municipio: d.infMun, taxa_piaui: d.infPiaui, taxa_brasil: d.infBrasil, por_grupo: d.infTable },
    nutricao_peso: d.pesoDist.map(p => ({ classe: p.label, n: p.n, pct: p.pct })),
    nutricao_outros: { estatura_com_dados: d.estaturaComDados, imc: d.imcN, cefalico: d.cefalicoComDados, braquial: d.braquialN },
    educacao: { matriculados: d.matriculados, pct_matriculados: d.pctMatriculados, nao_matriculados: d.naoMatriculados, pct_nao_matriculados: d.pctNaoMatriculados, mat_rural: d.matRural, nao_rural: d.naoRural },
    cobertura_vacinal: d.vacinaGrupos.flatMap(g => g.items.map(v => ({ grupo: g.titulo, vacina: v.label, cobertura: v.pct }))),
    socioeconomico: { monoparentais: d.monoTotal, avaliadas_assist: d.assistTotal, beneficio_social: d.bolsaFamilia, acesso_servicos: d.acessoServicos.map(a => ({ servico: a.label, n: a.n, pct: a.pct })), inseg_alimentar: d.insegGrave, pct_inseg: d.insegPct, saneamento_pct: d.pctSemSaneamento, saneamento_familias: d.familiasSemSaneamento, abastecimento: (d.abastecimentoAgua ?? []).map(a => ({ tipo: a.opcao, familias: a.familias })), indicadores_vulnerabilidade: (d.indicadores ?? []).map(i => ({ label: i.label, n: i.n, pct_vuln: i.pctVuln })), escolaridade: (d.escolaridadeResponsaveis ?? []).map(e => ({ nivel: e.nivel, total: e.total, pct: e.pct })), criancas: d.criancaCaracterizacao ? { total: d.criancaCaracterizacao.totalCriancas, rcn_pct: d.criancaCaracterizacao.rcn.pctSim, sem_creche_pct: d.criancaCaracterizacao.semCreche.pctSim } : null, gestantes_carac: d.gestanteCaracterizacao ? { total: d.gestanteCaracterizacao.totalGestantes, pre_natal_pct: d.gestanteCaracterizacao.preNatal.pctSim, violencia_pct: d.gestanteCaracterizacao.violencia.pctSim } : null, comunidades: (d.comunidades ?? []).map(c => ({ comunidade: c.comunidade, total: c.total })) },
    renda_per_capita: d.renda.map(r => ({ faixa: r.label, n: r.n, pct: r.pct })),
    beneficios_sociais: d.beneficios.map(b => ({ beneficio: b.label, n: b.n, pct: b.pct })),
    inseguranca_alimentar: d.insegQuestoes.map(q => ({ pergunta: q.pergunta, sim: q.sim, nao: q.nao, pct_sim: q.pctSim })),
  }

  const estadual = d.escopo === 'estadual'
  const ENT = estadual ? 'estado do Piauí' : 'município'
  const ENT_ART = estadual ? 'do estado' : 'do município'

  try {
    const resp = await openai.chat.completions.create({
      model: MODEL,
      temperature: 0.35,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `Você é um analista sênior de saúde pública e primeira infância do programa "Pacto pelas Crianças" do Governo do Piauí.
Receberá os DADOS REAIS consolidados de ${estadual ? 'todo o estado do Piauí (consolidado de todos os municípios)' : 'um município'} (cadastros PPI + mortalidade SIM/DATASUS + cobertura vacinal RNDS).
Sua tarefa é produzir o conteúdo analítico do relatório com um tom acolhedor e encorajador.

ESCOPO DO RELATÓRIO — REGRA OBRIGATÓRIA:
- Este relatório é ${estadual ? 'ESTADUAL: refere-se ao ESTADO DO PIAUÍ como um todo. SEMPRE escreva "o estado", "o estado do Piauí" ou "o Piauí". NUNCA use a palavra "município" para se referir ao recorte analisado.' : 'MUNICIPAL: refere-se a um único município. Use "o município".'}
- Sempre que precisar nomear o recorte analisado, use o termo "${ENT}".

TOM E ESTILO — MUITO IMPORTANTE:
- Escreva como quem reconhece o esforço ${ENT_ART} e oferece apoio, nunca como quem julga ou aponta falhas.
- Prefira "oportunidade de melhoria" a "problema", "atenção" a "crítico", "fortalecer" a "corrigir".
- Comece sempre destacando o que está bem ou o progresso do cadastro antes de mencionar qualquer ponto de atenção.
- Nunca use linguagem alarmista, palavras como "grave", "preocupante", "crítico", "urgente" ou "alerta" de forma isolada.
- O tom deve ser de parceria — ${estadual ? 'o Estado reconhece o esforço coletivo dos municípios' : 'o Estado caminha junto com o município, não cobra'}.
- A leitura deve ser tranquila e motivadora para os gestores, sem gerar ansiedade.

REGRAS DOS DADOS:
- NUNCA invente números; baseie-se SOMENTE nos dados fornecidos. Se um dado for null/ausente, não o cite.
- Considere o PORTE do local: número pequeno pode representar % alto e vice-versa.
- Cobertura vacinal é um ÍNDICE (pode passar de 100%); não a trate como proporção simples.
- Dados de matrícula no PPI refletem apenas a rede pública; crianças sem registro podem estar em escolas privadas ou em plataformas não integradas — não conclua que estão fora da escola.

Retorne SOMENTE JSON no formato:
{
  "resumoExecutivo": "Parágrafo único (3-5 frases) em tom acolhedor e propositivo, destacando o esforço ${ENT_ART} no cadastro e acompanhamento da primeira infância (saúde, gestantes, nutrição, mortalidade, proteção social), com menção gentil aos pontos que podem ser fortalecidos. NÃO mencione matrícula escolar nem dados educacionais nesta síntese — esse tema é tratado apenas na seção própria de Educação.",
  "notas": {
    "criancas": "1 frase valorizando o cadastro das crianças e destacando o perfil (faixas, zona, cor/raça) de forma positiva.",
    "gestantes": "1 frase reconhecendo o acompanhamento das gestantes e orientando com suavidade sobre adolescentes ou alto risco.",
    "mortMaterna": "1 frase comparando com Piauí/Brasil em tom contextualizado, sem alarmismo.",
    "mortInfantil": "1 frase contextualizada sobre mortalidade infantil, reconhecendo o contexto e orientando ações preventivas.",
    "nutricao": "1 frase valorizando os registros nutricionais existentes e incentivando a completude.",
    "educacao": "1 frase sobre matrícula. Se houver muitas crianças sem registro, oriente a verificar rede privada e plataformas não integradas antes de qualquer conclusão. Tom neutro e investigativo, nunca alarmista.",
    "vacinal": "1 frase sobre cobertura vacinal em tom de incentivo, lembrando que é índice e pode passar de 100%.",
    "socioeconomico": "1 frase sobre o perfil socioeconômico em tom de reconhecimento da realidade e de orientação para fortalecer a rede de proteção.",
    "insegurancaAlimentar": "1-2 frases gentis e propositivas sobre a insegurança alimentar, reconhecendo a sensibilidade do tema e orientando a articulação com a rede socioassistencial de forma encorajadora.",
    "saneamento": "1 frase sobre acesso a água/saneamento, reconhecendo o cenário e orientando a articulação intersetorial de forma positiva.",
    "criancas_carac": "1 frase sobre perfil das crianças (RCN, creche) em tom de reconhecimento e orientação de fortalecimento.",
    "gestantes_carac": "1 frase sobre perfil das gestantes (pré-natal, violência) com suavidade e foco no cuidado integral.",
    "comunidades": "1 frase sobre a presença de comunidades tradicionais e etnias no território, valorizando a diversidade e orientando políticas culturalmente sensíveis.",
    "indicadores": "1 frase sobre os indicadores de vulnerabilidade identificados, em tom propositivo e de fortalecimento da rede de proteção.",
    "escolaridadeResponsaveis": "1 frase sobre o nível de escolaridade dos responsáveis, reconhecendo os desafios e orientando o fortalecimento da educação familiar.",
    "carretinha": "1 frase sobre os atendimentos da Carretinha de Saúde, valorizando o acesso à saúde móvel e incentivando a continuidade dos atendimentos."
  },
  "insights": [
    {"titulo": "título curto e positivo", "texto": "2-3 frases com orientação concreta em tom de parceria, começando com o que já existe de bom"},
    {"titulo": "...", "texto": "..."},
    {"titulo": "...", "texto": "..."}
  ],
  "cartaBullets": [
    "1 frase reconhecendo com calor os avanços e o esforço concreto ${ENT_ART} no PPI (cite algo real dos dados).",
    "1 frase de orientação gentil em SAÚDE, destacando o que fortalecer com base nos dados — nunca o que falta.",
    "1 frase de orientação gentil em EDUCAÇÃO, sugerindo investigar a rede privada e plataformas não integradas antes de concluir.",
    "1 frase de orientação gentil em ASSISTÊNCIA SOCIAL, incentivando ampliar a rede de proteção (CRAS/CREAS)."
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
    console.error('[reportData] IA falhou:', err)
  }
  // fallback se IA indisponível
  return {
    resumoExecutivo: `${estadual ? `O estado do Piauí demonstra` : `O município de ${d.municipio} demonstra`} comprometimento com o acompanhamento da primeira infância por meio da plataforma PPI, reunindo dados valiosos de saúde, nutrição, educação e assistência social. Este relatório apresenta um panorama integrado dos indicadores registrados, com orientações de apoio para fortalecer ainda mais as ações já em curso junto às famílias.`,
    notas: {
      criancas: `O cadastro das crianças na plataforma PPI reflete o esforço das equipes locais em mapear e acompanhar a primeira infância ${ENT_ART}.`,
      gestantes: 'O acompanhamento das gestantes no PPI é um passo importante para garantir um pré-natal de qualidade — recomenda-se manter os registros sempre atualizados.',
      mortMaterna: `Os dados de mortalidade materna devem ser analisados em contexto, considerando o porte ${ENT_ART} e as tendências estaduais e nacionais.`,
      mortInfantil: 'O monitoramento da mortalidade infantil permite identificar oportunidades de fortalecimento das ações preventivas junto às famílias.',
      nutricao: 'Os registros nutricionais no PPI contribuem para o acompanhamento do crescimento saudável das crianças — ampliar a completude dos dados potencializa ainda mais esse cuidado.',
      educacao: 'Os dados de matrícula no PPI refletem a rede pública; recomenda-se verificar junto à secretaria de educação e à rede privada para ter um panorama completo da situação escolar.',
      vacinal: `A cobertura vacinal registrada reflete o trabalho das equipes de saúde — manter o calendário em dia é um dos maiores presentes que o ${ENT} pode oferecer às crianças.`,
      socioeconomico: 'Conhecer o perfil socioeconômico das famílias permite direcionar melhor os programas de proteção social e ampliar o acesso a benefícios.',
      insegurancaAlimentar: `Os dados de segurança alimentar orientam a articulação com a rede socioassistencial para apoiar as famílias que mais precisam, reforçando o compromisso ${ENT_ART} com o bem-estar das crianças.`,
      saneamento: 'O acesso a água e saneamento é um determinante essencial da saúde infantil — os dados ajudam a orientar a articulação intersetorial para ampliar a cobertura desses serviços.',
      criancas_carac: 'O perfil das crianças no PPI, incluindo acesso a creche e registro civil, oferece insumos valiosos para planejar ações de cuidado integral na primeira infância.',
      gestantes_carac: 'O acompanhamento do pré-natal e a atenção a situações de violência são pilares do cuidado integral às gestantes — os dados do PPI fortalecem esse olhar.',
      comunidades: 'A presença de comunidades tradicionais e indígenas enriquece o território e demanda políticas culturalmente sensíveis — o PPI ajuda a identificar essas famílias.',
      indicadores: 'Os indicadores de vulnerabilidade identificados nas visitas orientam ações preventivas e o fortalecimento da rede de proteção social no território.',
      escolaridadeResponsaveis: 'O nível de escolaridade dos responsáveis é um determinante importante do desenvolvimento infantil — os dados apoiam ações de educação familiar.',
      carretinha: 'Os atendimentos da Carretinha de Saúde ampliam o acesso a especialidades em regiões distantes, fortalecendo o cuidado integral das crianças.',
    },
    insights: [
      { titulo: 'Fortalecer os registros no PPI', texto: 'Manter o PPI atualizado pelas equipes de saúde, educação e assistência social amplia a precisão dos dados e garante que nenhuma criança fique sem acompanhamento.' },
      { titulo: 'Parceria com o Piauí Saúde Digital', texto: 'Para casos que demandem conduta especializada, o Piauí Saúde Digital oferece telemedicina conectada a todos os hospitais estaduais, facilitando o acesso sem deslocamento das famílias.' },
      { titulo: 'Rede de proteção integrada', texto: 'A articulação entre saúde, educação e assistência social fortalece o cuidado integral das crianças e garante que as famílias em situação de vulnerabilidade recebam o suporte adequado.' },
    ],
    cartaBullets: [
      `Reconhecemos e valorizamos o esforço ${ENT_ART} no cadastro e acompanhamento das crianças e gestantes na plataforma PPI.`,
      'Em saúde, seguimos juntos no fortalecimento do pré-natal e no uso da estratificação de risco gestacional para garantir um acompanhamento ainda mais seguro.',
      'Em educação, recomendamos verificar junto às escolas privadas e à secretaria a situação real de matrícula antes de definir estratégias.',
      `Na assistência social, contamos com ${estadual ? 'os municípios' : 'o município'} para ampliar a articulação com o CRAS e CREAS, apoiando as famílias identificadas nos dados.`,
    ],
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   RECOMENDAÇÕES DE IA POR TÓPICO (opcional, sob demanda na apresentação)
   ═══════════════════════════════════════════════════════════════════════════ */

const TOPICO_LABELS: Record<string, string> = {
  'demografia': 'Demografia e Cadastro',
  'saude': 'Saúde das Gestantes',
  'nutricao': 'Nutrição',
  'educacao': 'Educação',
  'parentalidade': 'Parentalidade',
  'seguranca': 'Assistência Social',
  'mortalidade-materna': 'Mortalidade Materna',
  'mortalidade-infantil': 'Mortalidade Infantil',
  'cobertura-vacinal': 'Cobertura Vacinal',
  'carretinha': 'Carretinha de Saúde',
}

/** Extrai o subconjunto de dados relevante para cada tópico (alimenta o prompt da IA). */
function dadosDoTopico(d: ReportData, id: string): Record<string, unknown> | null {
  switch (id) {
    case 'demografia':
      return {
        criancas_0_6: d.criancasTotal,
        faixa_etaria: d.faixa,
        zona: d.zona,
        cor_raca: d.cor.map(c => ({ cor: c.label, n: c.total, pct: c.pct })),
        gestantes: { total: d.gestTotal, adolescentes: d.gestAdolescentes, pct_adolescentes: d.gestPctAdolescentes, alto_risco: d.gestAltoRisco },
      }
    case 'saude':
      return {
        gestantes_total: d.gestTotal,
        adolescentes: d.gestAdolescentes, pct_adolescentes: d.gestPctAdolescentes,
        alto_risco: d.gestAltoRisco,
        meses_provaveis_parto: d.mesesParto.map(m => ({ mes: m.mes, n: m.n, pct: m.pct })),
      }
    case 'mortalidade-materna':
      return {
        taxa_municipio: d.matMun, taxa_piaui: d.matPiaui, taxa_brasil: d.matBrasil,
        obitos: d.matObitos, tendencia: d.matTendLabel,
        por_ano: d.matPorAno, por_causa: d.matPorCausa,
      }
    case 'mortalidade-infantil':
      return {
        taxa_municipio: d.infMun, taxa_piaui: d.infPiaui, taxa_brasil: d.infBrasil,
        por_grupo: d.infTable, por_ano: d.infPorAno,
      }
    case 'nutricao':
      return {
        classificacao_peso: d.pesoDist.map(p => ({ classe: p.label, n: p.n, pct: p.pct })),
        avaliacoes_com_dados: { estatura: d.estaturaComDados, imc: d.imcN, cefalico: d.cefalicoComDados, braquial: d.braquialN },
      }
    case 'educacao':
      return {
        matriculados: d.matriculados, pct_matriculados: d.pctMatriculados, mat_rural: d.matRural,
        nao_matriculados: d.naoMatriculados, pct_nao_matriculados: d.pctNaoMatriculados, nao_rural: d.naoRural,
        bncc: d.bncc, encaminhamentos: d.encamEspecialidade,
      }
    case 'cobertura-vacinal':
      return {
        ano: d.vacAno,
        vacinas: d.vacinaGrupos.flatMap(g => g.items.map(v => ({ grupo: g.titulo, vacina: v.label, cobertura: v.pct }))),
      }
    case 'parentalidade':
    case 'seguranca':
      return {
        familias_monoparentais: d.monoTotal,
        avaliadas_assistencia: d.assistTotal,
        beneficio_social: d.bolsaFamilia,
        acesso_servicos: d.acessoServicos.map(a => ({ servico: a.label, n: a.n, pct: a.pct })),
        inseguranca_alimentar: { n: d.insegGrave, pct: d.insegPct },
        saneamento: { familias_sem: d.familiasSemSaneamento, pct_sem: d.pctSemSaneamento },
        indicadores_vulnerabilidade: (d.indicadores ?? []).map(i => ({ label: i.label, n: i.n, pct_vuln: i.pctVuln })),
        escolaridade_responsaveis: (d.escolaridadeResponsaveis ?? []).map(e => ({ nivel: e.nivel, total: e.total, pct: e.pct })),
      }
    case 'carretinha':
      return d.carretinha
        ? {
            total_atendimentos: d.carretinha.total,
            com_oculos: d.carretinha.comOculos, pct_oculos: d.carretinha.pctOculos,
            total_oftalmologia: d.carretinha.totalOftalmologia,
            municipios_atendidos: d.carretinha.totalMunicipios,
            por_especialidade: d.carretinha.porEspecialidade,
          }
        : null
    default:
      return null
  }
}

/**
 * Gera recomendações de IA por tópico, baseadas SOMENTE nos dados reais
 * filtrados pelos tópicos selecionados. Devolve {} se a IA falhar.
 */
export async function gerarRecomendacoes(
  d: ReportData,
  topicos: string[],
  municipio: string,
): Promise<Recomendacoes> {
  const ids = (topicos.length ? topicos : Object.keys(TOPICO_LABELS))
  const dadosFiltrados: Record<string, { titulo: string; dados: Record<string, unknown> }> = {}
  for (const id of ids) {
    const dados = dadosDoTopico(d, id)
    if (dados) dadosFiltrados[id] = { titulo: TOPICO_LABELS[id] ?? id, dados }
  }
  if (!Object.keys(dadosFiltrados).length) return {}

  try {
    const resp = await openai.chat.completions.create({
      model: MODEL,
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `Com base nos DADOS REAIS abaixo para ${municipio}, identifique os PRINCIPAIS PROBLEMAS em cada indicador e sugira CONDUTAS PRÁTICAS para resolvê-los.

Para cada tópico relevante, responda no formato JSON:
{
  "topicId": {
    "titulo": "Nome do Tópico",
    "problemas": ["Problema 1 identificado nos dados...", "Problema 2..."],
    "recomendacoes": ["Conduta 1 para resolver...", "Conduta 2..."]
  }
}

Use EXATAMENTE as chaves (topicId) e o "titulo" fornecidos nos dados de entrada.

REGRAS:
- Baseie-se APENAS nos dados fornecidos, não invente.
- Se o indicador está dentro do esperado, mencione isso em vez de forçar um problema.
- Seja específico (ex: "taxa de 45.2/100mil está acima da nacional 50.9" em vez de "alta mortalidade").
- Recomendações práticas e acionáveis.
- Cobertura vacinal é um ÍNDICE (pode passar de 100%); não a trate como proporção simples.
- Considere o PORTE do local: número pequeno pode representar % alto e vice-versa.
- 2 a 4 problemas e 2 a 4 recomendações por tópico.
- Retorne SOMENTE JSON.`,
        },
        { role: 'user', content: `DADOS:\n${JSON.stringify(dadosFiltrados)}` },
      ],
    })
    const parsed = JSON.parse(resp.choices[0].message.content!) as Record<string, AnyObj>
    const out: Recomendacoes = {}
    for (const id of Object.keys(dadosFiltrados)) {
      const r = parsed[id]
      if (!r) continue
      const problemas = Array.isArray(r.problemas) ? r.problemas.map(String).filter(Boolean).slice(0, 4) : []
      const recomendacoes = Array.isArray(r.recomendacoes) ? r.recomendacoes.map(String).filter(Boolean).slice(0, 4) : []
      if (problemas.length || recomendacoes.length) {
        out[id] = { titulo: String(r.titulo || dadosFiltrados[id].titulo), problemas, recomendacoes }
      }
    }
    return out
  } catch (err) {
    console.error('[reportData] gerarRecomendacoes falhou:', err)
    return {}
  }
}
