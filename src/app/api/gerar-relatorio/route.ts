import { NextResponse } from 'next/server'
import OpenAI from 'openai'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, cityFilter, type LocationFilter } from '@/lib/locationFilter'
import { buildReportHtml, type ReportData, type ReportNarrative, type ReportCarretinha } from '@/lib/reportTemplate'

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

const VACINA_MAP: { label: string; cands: string[]; cls: '' | 'medio' | 'baixo' }[] = [
  { label: 'BCG', cands: ['bcg'], cls: '' },
  { label: 'Hepatite B (ao nascer)', cands: ['hepatite b'], cls: '' },
  { label: 'Pentavalente (DTP-HB-Hib)', cands: ['pentavalente', 'penta', 'dtp'], cls: 'medio' },
  { label: 'Poliomielite (VIP/VOP)', cands: ['polio injet', 'polio oral', 'polio', 'vip', 'vop'], cls: 'baixo' },
  { label: 'Rotavírus', cands: ['rotav', 'rota'], cls: '' },
  { label: 'Pneumocócica 10-valente', cands: ['pneumo 10', 'pneumo', 'pneumoc'], cls: 'medio' },
]
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyObj = Record<string, any>
const num = (v: unknown) => (v == null || Number.isNaN(Number(v)) ? 0 : Number(v))

export async function GET(req: Request) {
  try {
    const loc = parseLocation(req)
    const origin = new URL(req.url).origin
    const qs = new URL(req.url).searchParams.toString()
    const q = qs ? `?${qs}` : ''

    const j = async (path: string): Promise<AnyObj> => {
      try {
        const r = await fetch(`${origin}${path}`, { cache: 'no-store' })
        return r.ok ? await r.json() : {}
      } catch { return {} }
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
      matMunR, matPiR, infIMunR, infIPiR, infNeoR, infPosR, cob, carr,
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
    ].filter(r => r.obitos > 0 || r.evitaveis > 0)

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
    const pesoDist = pesoDistSrc.map(r => ({ label: String(r.bucket), n: num(r.value), pct: num(r.pct), badge: badgeFor(String(r.bucket)) }))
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
    const bncc = num(edu.encamIntersetorial) || num(edu.pctEncamIntersetorial)
      ? [{ indicador: 'Avaliações BNCC com encaminhamento intersetorial', avaliadas: num(edu.encamIntersetorial), encam: num(edu.encamIntersetorial), status: 'yellow' as const, statusLabel: 'Atenção' }]
      : []

    /* ── Vacinas ──────────────────────────────────────────────────────────── */
    const vacMap: AnyObj = cob.vacinas ?? {}
    const vacKeys = Object.keys(vacMap)
    const vacinas = VACINA_MAP.map(v => {
      const key = vacKeys.find(k => v.cands.some(c => norm(k).includes(c)))
      return { label: v.label, pct: key ? num(vacMap[key]) : null, cls: v.cls }
    })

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
      matBrasil: BR_MAT, matPiaui: num(matPiR.taxa) || null, matMun: num(matMunR.taxa) || null, matObitos: num(matMunR.obitos), matTendencia: matTend, matTendLabel,
      infBrasil: BR_INF, infPiaui: num(infIPiR.taxaTotais) || null, infMun: num(infIMunR.taxaTotais) || null, infTable,
      pesoDist, estaturaComDados, estaturaPct: pctOf(estaturaComDados), imcN: imcComDados, imcPct: pctOf(imcComDados),
      cefalicoComDados, cefalicoPct: pctOf(cefalicoComDados), braquialN: braquialComDados,
      matriculados: num(edu.matriculados), pctMatriculados: num(edu.pctMatriculados), matUrbana: num(urb.sim), matRural: num(rur.sim),
      naoMatriculados: num(edu.semMatricula), pctNaoMatriculados: num(edu.pctSemMatricula), naoUrbana: num(urb.nao), naoRural: num(rur.nao),
      bncc,
      vacinas, vacAno: num(cob.anoRecente) || '—',
      monoTotal: num(par.monoparental), assistTotal: num(seg.totalAvaliadas), bolsaFamilia: num(seg.beneficio),
      renda: (seg.renda ?? []).map((r: AnyObj) => ({ label: String(r.label), n: num(r.n), pct: num(r.pct), cls: 'c-orange' })),
      beneficios: (seg.beneficios ?? []).map((r: AnyObj) => ({ label: String(r.label), n: num(r.n), pct: num(r.pct) })),
      insegQuestoes: (seg.inseg ?? []).map((r: AnyObj) => ({ pergunta: String(r.pergunta), sim: num(r.sim), nao: num(r.nao), pctSim: num(r.pctSim), pctNao: num(r.pctNao) })),
      insegGrave: num(par.insegAlimentar), insegRural: null, insegPct,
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
    }

    /* ── IA: narrativa (insights + carta) ─────────────────────────────────── */
    const narrative = await gerarNarrativa(data)

    const html = buildReportHtml(data, narrative)
    return NextResponse.json({ html, municipio, escopo })
  } catch (err) {
    console.error('[/api/gerar-relatorio]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao gerar relatório' }, { status: 500 })
  }
}

function fmtMaybe(n: number) { return n ? n.toLocaleString('pt-BR') : '—' }

async function gerarNarrativa(d: ReportData): Promise<ReportNarrative> {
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
    cobertura_vacinal: d.vacinas.map(v => ({ vacina: v.label, cobertura: v.pct })),
    socioeconomico: { monoparentais: d.monoTotal, avaliadas_assist: d.assistTotal, beneficio_social: d.bolsaFamilia, inseg_alimentar: d.insegGrave, pct_inseg: d.insegPct },
    renda_per_capita: d.renda.map(r => ({ faixa: r.label, n: r.n, pct: r.pct })),
    beneficios_sociais: d.beneficios.map(b => ({ beneficio: b.label, n: b.n, pct: b.pct })),
    inseguranca_alimentar: d.insegQuestoes.map(q => ({ pergunta: q.pergunta, sim: q.sim, nao: q.nao, pct_sim: q.pctSim })),
  }

  try {
    const resp = await openai.chat.completions.create({
      model: MODEL,
      temperature: 0.35,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `Você é um analista sênior de saúde pública e primeira infância do programa "Pactos pelas Crianças" do Governo do Piauí.
Receberá os DADOS REAIS consolidados de ${d.escopo === 'estadual' ? 'todo o estado do Piauí' : 'um município'} (cadastros PPI + mortalidade SIM/DATASUS + cobertura vacinal RNDS).
Sua tarefa é ANALISAR o conjunto e produzir o conteúdo analítico do relatório.

REGRAS:
- NUNCA invente números; baseie-se SOMENTE nos dados fornecidos. Se um dado for null/ausente, não o cite.
- Considere o PORTE (escala) do local ao interpretar (um número absoluto pequeno pode ser % alto e vice-versa).
- Cobertura vacinal é um ÍNDICE (pode passar de 100%); não a trate como proporção simples.
- Priorize os PONTOS MAIS IMPORTANTES: o que está crítico, o que merece atenção e o que é positivo.
- Linguagem institucional, objetiva e propositiva, dirigida à 1ª Dama e gestores municipais.
- Recomendações CONCRETAS e acionáveis (busca ativa, articulação intersetorial, capacitação, etc.).

Retorne SOMENTE JSON no formato:
{
  "resumoExecutivo": "Parágrafo único (3-5 frases) de panorama geral, em tom institucional e propositivo, sintetizando a situação da primeira infância e os pontos que mais demandam atenção.",
  "notas": {
    "criancas": "1 frase analítica sobre os dados de crianças cadastradas (faixas, zona, cor/raça).",
    "gestantes": "1 frase analítica sobre as gestantes (adolescentes, alto risco, meses de parto).",
    "mortMaterna": "1 frase analítica comparando a mortalidade materna do local com Piauí/Brasil.",
    "mortInfantil": "1 frase analítica sobre a mortalidade infantil e causas evitáveis.",
    "nutricao": "1 frase analítica sobre o estado nutricional (peso, completude dos registros).",
    "educacao": "1 frase analítica sobre matrícula na rede pública e não matriculados.",
    "vacinal": "1 frase analítica sobre a cobertura vacinal (lembrando que é índice).",
    "socioeconomico": "1 frase analítica sobre renda per capita e benefícios sociais (dependência do Bolsa Família, concentração em baixa renda).",
    "insegurancaAlimentar": "1-2 frases analíticas e propositivas sobre a insegurança alimentar (parcela de famílias que responderam SIM às perguntas EBIA) — este é o ponto mais sensível."
  },
  "insights": [
    {"titulo": "string curto", "texto": "2-3 frases com recomendação concreta baseada nos dados"},
    {"titulo": "...", "texto": "..."},
    {"titulo": "...", "texto": "..."}
  ],
  "cartaBullets": [
    "Reconhecimento dos avanços identificados nos dados",
    "Ponto de atenção prioritário em SAÚDE com recomendação concreta",
    "Ponto de atenção prioritário em EDUCAÇÃO com recomendação concreta",
    "Ponto de atenção prioritário em ASSISTÊNCIA SOCIAL com recomendação concreta"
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
    console.error('[gerar-relatorio] IA falhou:', err)
  }
  // fallback se IA indisponível
  return {
    resumoExecutivo: `Este relatório consolida os indicadores da primeira infância de ${d.municipio}, integrando cadastros da plataforma PPI, dados de mortalidade (SIM/DATASUS) e cobertura vacinal. Os números reunidos a seguir orientam a priorização de ações intersetoriais em saúde, educação e assistência social.`,
    notas: {
      criancas: 'A distribuição por faixa etária, zona e cor/raça orienta o planejamento territorial das ações de primeira infância.',
      gestantes: 'O acompanhamento de gestantes adolescentes e de alto risco deve ser priorizado no pré-natal.',
      mortMaterna: 'A taxa local deve ser monitorada em relação às médias estadual e nacional.',
      mortInfantil: 'A parcela de óbitos por causas evitáveis indica oportunidades concretas de prevenção.',
      nutricao: 'A completude dos registros nutricionais no PPI é essencial para a vigilância do estado nutricional.',
      educacao: 'A parcela de crianças não matriculadas na rede pública merece busca ativa, sobretudo na zona rural.',
      vacinal: 'A cobertura vacinal é um índice de captação; vacinas abaixo da meta exigem reforço da rotina.',
      socioeconomico: 'A forte concentração em faixas de baixa renda e a dependência do Bolsa Família reforçam a vulnerabilidade das famílias.',
      insegurancaAlimentar: 'A parcela expressiva de famílias que relatam ter ficado sem alimentos exige ação imediata de segurança alimentar e articulação com a rede socioassistencial.',
    },
    insights: [
      { titulo: 'Qualidade e completude dos dados', texto: 'Reforçar o preenchimento regular do PPI por todas as equipes para ampliar a confiabilidade das análises e o alcance das políticas.' },
      { titulo: 'Busca ativa em saúde', texto: 'Articular com os ACS a busca ativa de crianças e gestantes com acompanhamento incompleto, priorizando zonas rurais.' },
      { titulo: 'Articulação intersetorial', texto: 'Integrar saúde, educação e assistência social no acompanhamento das famílias mais vulneráveis identificadas nos dados.' },
    ],
    cartaBullets: [
      'Reconhecemos o empenho do município no cadastro e acompanhamento da primeira infância na plataforma PPI.',
      'Em saúde, recomenda-se reforço do pré-natal e da estratificação de risco gestacional.',
      'Em educação, ampliar a cobertura de matrícula da primeira infância, com atenção à zona rural.',
      'Na assistência social, priorizar as famílias em insegurança alimentar identificadas no relatório.',
    ],
  }
}
