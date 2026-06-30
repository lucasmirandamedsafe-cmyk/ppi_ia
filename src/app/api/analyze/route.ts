import { NextRequest, NextResponse } from 'next/server'
import OpenAI from 'openai'
import { executeQuery } from '@/lib/postgres'
import { DB_SCHEMA } from '@/lib/db-schema'
import { QUERY_CATALOG, CATALOG_MAP, type CatalogParams } from '@/lib/query-catalog'
import { resolveCityName, resolveTerritorioName } from '@/lib/city-resolver'
import type { AnalysisResponse, ChartConfig } from '@/types'

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
const MODEL = process.env.OPENAI_MODEL ?? 'gpt-4o'

/* ── Descrição do catálogo para o AI ─────────────────────────────────────── */
const CATALOG_DESC = QUERY_CATALOG.map(t =>
  `• "${t.id}" [${t.db}] — ${t.description}`
).join('\n')

/* ── Estrutura de seleção do catálogo ────────────────────────────────────── */
interface CatalogSelection {
  catalog_queries: {
    id: string
    params: {
      vacina?: string
      grupo?: 'Infantil' | 'Neonatal' | 'Pós-neonatal'
    }
  }[]
  custom_sql: { sql: string; label: string }[] | null
  city_name: string | null
  territorio_name: string | null
  explanation: string
}

// ──────────────────────────────────────────────────────────────────────────
// Phase 1: Selecionar do catálogo + extrair parâmetros da pergunta
// ──────────────────────────────────────────────────────────────────────────
async function selectFromCatalog(question: string): Promise<CatalogSelection> {
  const response = await openai.chat.completions.create({
    model: MODEL,
    temperature: 0,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content: `Você é um roteador de consultas para o sistema PPI (Piauí Primeira Infância).

Dado uma pergunta em português, determine qual(is) query(s) do catálogo usar e extraia parâmetros do texto.

━━━━ CATÁLOGO DISPONÍVEL (USE SEMPRE QUE COBRIR A PERGUNTA) ━━━━
${CATALOG_DESC}

━━━━ REGRAS DE SELEÇÃO (LEIA COM ATENÇÃO) ━━━━
1. SEMPRE prefira o catálogo. Use custom_sql SOMENTE quando o catálogo não cobre a pergunta.
2. "cobertura vacinal BCG", "vacinação BCG", "BCG ao longo dos anos" → use "cobertura-vacinal" com params.vacina="BCG"
3. "mortalidade neonatal", "óbitos neonatais" → use "mortalidade-infantil" com params.grupo="Neonatal"
4. "mortalidade infantil" (sem especificar) → use "mortalidade-infantil" com params.grupo="Infantil"
5. "mortalidade pós-neonatal" → use "mortalidade-infantil" com params.grupo="Pós-neonatal"
6. "mortalidade materna" → use "mortalidade-materna"
7. "insegurança alimentar", "pobreza", "CadÚnico", "benefícios", "saneamento", "água", "escolaridade dos pais", "comunidades indígenas/quilombolas", "trabalho infantil", "RCN", "violência contra gestante" → use "seguranca-social"
8. "crianças cadastradas", "gestantes ativas", "faixa etária", "zona urbana vs rural", "cor/raça" → use "dashboard-demographics"
9. "unidade de saúde com alto risco", "calendário de partos", "meses prováveis de parto" → use "saude-gestantes"
10. "perímetro cefálico", "microcefalia", "perímetro braquial" → use "nutricao"
11. "matrícula por zona/cor/etapa", "encaminhamento por especialidade", "psicólogo escolar", "fonoaudiólogo BNCC" → use "educacao"
12. "carretinha", "saúde móvel", "óculos", "oftalmologia", "atendimento oftalmológico" → use "carretinha"
13. "BNCC", "avaliação desenvolvimento infantil", "encaminhamento por idade" → use "avaliacoes-bncc"
14. "PPAIC", "leitura", "alfabetização", "1º ano EF", "2º ano EF" → use "ppaic-leitura"
15. "nascidos vivos", "natalidade", "número de nascimentos por ano" → use "nascidos-vivos"
16. Múltiplos domínios na mesma pergunta → retorne múltiplos catalog_queries (máx 2)
17. city_name: extraia SOMENTE se mencionar explicitamente um município do Piauí

PARÂMETROS DO CATÁLOGO:
- "cobertura-vacinal": params pode ter { vacina: "nome exato da vacina" }. Vacinas disponíveis: BCG, Polio, Hepatite B (< 30 Dias), Pentavalente, Pneumocócica 10V, Rotavírus, Meningocócica C, Febre Amarela, Tríplice Viral D1, Tríplice Viral D2, DTP (4º Dose), Varicela, HPV, entre outras.
- "mortalidade-infantil": params pode ter { grupo: "Infantil" | "Neonatal" | "Pós-neonatal" }. Padrão: "Infantil".
- "seguranca-social", "educacao", "nutricao", etc.: params pode ser {}

custom_sql APENAS quando o catálogo absolutamente não cobre a pergunta E é sobre DATASUS (tb_fat_gov_*).
Nunca gere custom_sql para dados de famílias/crianças/gestantes (esses estão no catálogo MySQL).

━━━━ SCHEMA DATASUS (para custom_sql se necessário) ━━━━
${DB_SCHEMA}

━━━━ FORMATO DE RESPOSTA ━━━━
Retorne SOMENTE JSON válido:
{
  "catalog_queries": [
    { "id": "cobertura-vacinal", "params": { "vacina": "BCG" } }
  ],
  "custom_sql": null,
  "city_name": null,
  "territorio_name": null,
  "explanation": "Cobertura vacinal BCG por ano (todos os municípios)"
}

Exemplos:
- "BCG ao longo dos anos" → catalog_queries: [{"id":"cobertura-vacinal","params":{"vacina":"BCG"}}], custom_sql: null
- "mortalidade neonatal em Teresina" → catalog_queries: [{"id":"mortalidade-infantil","params":{"grupo":"Neonatal"}}], city_name: "TERESINA"
- "insegurança alimentar em Parnaíba" → catalog_queries: [{"id":"seguranca-social","params":{}}], city_name: "PARNAÍBA"
- "nascidos vivos por município em 2024" → catalog_queries: [], custom_sql: [{"sql":"SELECT...","label":"Nascidos vivos 2024"}]

Se completamente fora do domínio (futebol, receitas, etc.):
{ "catalog_queries": [], "custom_sql": null, "city_name": null, "territorio_name": null, "explanation": "FORA_DO_DOMINIO: motivo" }`,
      },
      { role: 'user', content: question },
    ],
  })

  return JSON.parse(response.choices[0].message.content!) as CatalogSelection
}

// ──────────────────────────────────────────────────────────────────────────
// Execute custom PostgreSQL SQL with auto-fix on error
// ──────────────────────────────────────────────────────────────────────────
async function runCustomSQL(sql: string): Promise<{ data: Record<string, unknown>[]; finalSql: string }> {
  try {
    const data = await executeQuery(sql)
    return { data, finalSql: sql }
  } catch (firstErr) {
    const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr)

    let fixedSql: string | null = null
    try {
      const fixResp = await openai.chat.completions.create({
        model: MODEL,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `Especialista em PostgreSQL. Corrija o SQL com erro. Retorne JSON: { "sql": "SELECT ..." }\n\n${DB_SCHEMA}`,
          },
          { role: 'user', content: `SQL:\n${sql}\n\nErro:\n${firstMsg}` },
        ],
      })
      fixedSql = JSON.parse(fixResp.choices[0].message.content!).sql ?? null
    } catch { /* ignore */ }

    if (!fixedSql) throw new Error(firstMsg)

    const data = await executeQuery(fixedSql)
    return { data, finalSql: fixedSql }
  }
}

// ──────────────────────────────────────────────────────────────────────────
// Phase 3: Data → Insights + charts (unchanged)
// ──────────────────────────────────────────────────────────────────────────
async function generateInsights(
  question: string,
  datasets: { sql: string; label: string; data: Record<string, unknown>[] }[],
): Promise<{ answer: string; insights: string[]; charts: ChartConfig[]; followup: string[] }> {

  const datasetsDesc = datasets.map((ds, i) => {
    const cols = ds.data.length > 0 ? Object.keys(ds.data[0]) : []
    const total = ds.data.length
    const rows = ds.data

    let dataSection: string
    if (total <= 60) {
      dataSection = `Dados (${total} linhas):\n${JSON.stringify(rows, null, 2)}`
    } else {
      const top25 = rows.slice(0, 25)
      const bottom15 = rows.slice(-15)
      const numCols = cols.filter((c) => {
        const v = rows[0][c]
        return typeof v === 'number' || typeof v === 'bigint' ||
               (typeof v === 'string' && v !== '' && !isNaN(Number(v)))
      })
      const stats: Record<string, { min: number; max: number; avg: number; sum: number }> = {}
      for (const col of numCols) {
        const vals = rows.map((r) => Number(r[col])).filter((v) => !isNaN(v))
        if (vals.length) {
          const sum = vals.reduce((a, b) => a + b, 0)
          stats[col] = {
            min: Math.round(Math.min(...vals) * 100) / 100,
            max: Math.round(Math.max(...vals) * 100) / 100,
            avg: Math.round((sum / vals.length) * 100) / 100,
            sum: Math.round(sum * 100) / 100,
          }
        }
      }
      dataSection = `Total de linhas: ${total}
Estatísticas do dataset completo: ${JSON.stringify(stats)}
Top 25 (maiores valores): ${JSON.stringify(top25, null, 2)}
Bottom 15 (menores valores): ${JSON.stringify(bottom15, null, 2)}`
    }

    return `--- Dataset ${i}: ${ds.label} ---
Colunas: ${cols.join(', ')}
${dataSection}`
  }).join('\n\n')

  const response = await openai.chat.completions.create({
    model: MODEL,
    temperature: 0.3,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content: `Você é um analista sênior de saúde pública especializado em dados municipais do Piauí, Brasil.

CONTEXTO — regras de interpretação dos dados:
1. Cobertura vacinal: o campo "cobertura" é um FLOAT armazenado como texto com vírgula decimal
   ('0,95' = 95%, '1,15' = 115%, '2,03' = 203%). O backend já multiplica por 100 e retorna o
   percentual em colunas alias como cobertura_pct ou cobertura_media (valores tipo 95.4, 115.0, 203.0).
   - Cite normalmente com o símbolo %: "cobertura de 115%", "índice de 203%"
   - Quando o valor supera 100%, significa que o município vacinou mais pessoas do que a
     população-alvo estimada (supercobertura — fenômeno real e legítimo em municípios pequenos
     que recebem população de cidades vizinhas). Explique esse contexto ao leitor.
2. O mesmo município aparecendo múltiplas vezes com valores diferentes NÃO é duplicidade — são
   períodos diferentes (anos, meses) ou vacinas diferentes.
3. Foque os insights em padrões epidemiológicos reais, não em supostos problemas de qualidade de dados.
4. PORTE DO MUNICÍPIO — sempre contextualize os dados pelo tamanho do município:
   - Municípios pequenos (< 10.000 hab): valores absolutos baixos são esperados; taxas por habitante são o indicador relevante.
   - Municípios grandes (> 100.000 hab, ex: Teresina, Parnaíba, Picos): volumes absolutos altos são esperados — compare pela taxa.
5. DADOS DO CATÁLOGO PPI: quando o dataset tiver coluna "indicador" com "total" e "pct", exiba
   como ranking horizontal de indicadores com seus percentuais.
6. COMPARAÇÕES TEMPORAIS — regra obrigatória:
   - NUNCA compare meses diferentes de anos diferentes
   - Para tendência anual: use soma ou média do ano inteiro, não um mês isolado

Analise os datasets e retorne SOMENTE JSON:
{
  "answer": "Resposta direta com números específicos",
  "insights": ["insight 1 com dados", "insight 2", "insight 3"],
  "charts": [
    {
      "type": "...",
      "title": "Título do gráfico",
      "x_key": "coluna exata do eixo X",
      "y_key": "coluna exata do eixo Y",
      "y_keys": ["col1", "col2"],
      "label_key": "coluna de rótulo (só pie)",
      "dataset": 0
    }
  ],
  "followup": ["pergunta 1?", "pergunta 2?", "pergunta 3?"]
}

CAMPO "dataset": índice (0, 1, 2...) indicando qual dataset o gráfico usa.

TIPOS DISPONÍVEIS:
"bar" → comparação entre categorias (≤15 itens)
"bar_horizontal" → ranking com nomes longos (5–15 itens, 1 linha por item)
  x_key = coluna TEXTO/CATEGORIA; y_key = coluna NUMÉRICA
"line" → série temporal — uma métrica
"multiline" → série temporal — múltiplas métricas; y_keys: ["col1","col2"]
"area" → tendência/acumulado no tempo
"pie" → composição proporcional (≤8 fatias)
"composed" → barra + linha para SÉRIES TEMPORAIS; y_key=barra, y_keys=["outra_coluna"]
"scatter" → correlação dois valores numéricos
"none" → não visualizável

PARA DATASETS DO CATÁLOGO PPI (com coluna "indicador" e "pct"):
- Use "bar_horizontal" com x_key="indicador", y_key="pct" para mostrar ranking de indicadores
- Se tiver coluna "total" e "pct", prefira mostrar pct como barras e total como linha ("composed")

REGRAS:
- x_key, y_key, y_keys devem ser nomes EXATOS das colunas do dataset indicado
- bar_horizontal: só quando x_key não tem valores duplicados no dataset e há ≤15 linhas
- Para uma métrica ao longo de anos: use "line"
- NUNCA retorne "charts": [] quando há colunas numéricas e uma dimensão de categoria com ≤20 valores únicos`,
      },
      {
        role: 'user',
        content: `Pergunta: ${question}\n\n${datasetsDesc}`,
      },
    ],
  })

  const result = JSON.parse(response.choices[0].message.content!)
  const charts: ChartConfig[] = []

  for (const c of (result.charts ?? [])) {
    if (c.type === 'none') continue
    const dsIndex = c.dataset ?? 0
    const ds = datasets[dsIndex]
    if (!ds || ds.data.length === 0) continue
    const cols = Object.keys(ds.data[0])
    const xOk = cols.includes(c.x_key)
    const yOk = cols.includes(c.y_key)
    const yKeysOk = !c.y_keys || c.y_keys.every((k: string) => cols.includes(k))
    if (xOk && yOk && yKeysOk) charts.push(c)
  }

  return { answer: result.answer, insights: result.insights ?? [], charts, followup: result.followup ?? [] }
}

// ──────────────────────────────────────────────────────────────────────────
// POST /api/analyze
// ──────────────────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const { question } = await req.json()
    if (!question?.trim()) {
      return NextResponse.json({ error: 'Pergunta não fornecida.' }, { status: 400 })
    }

    const q = question.trim()

    // ── Phase 1: selecionar catálogo + extrair parâmetros ──────────────────
    const selection = await selectFromCatalog(q)

    // Fora do domínio
    if (
      selection.catalog_queries.length === 0 &&
      (!selection.custom_sql || selection.custom_sql.length === 0)
    ) {
      return NextResponse.json(
        { error: selection.explanation, cannotAnswer: true },
        { status: 422 },
      )
    }

    // ── Phase 1.5: resolver cidade/território ──────────────────────────────
    let resolvedCity: { id: number; nome: string } | null = null
    let resolvedTerritorio: { id: number; nome: string } | null = null

    if (selection.city_name) {
      try {
        resolvedCity = await resolveCityName(selection.city_name)
      } catch { /* continua sem filtro de cidade */ }
    }

    if (selection.territorio_name) {
      try {
        resolvedTerritorio = await resolveTerritorioName(selection.territorio_name)
      } catch { /* continua sem filtro de território */ }
    }

    // ── Phase 2: executar queries ──────────────────────────────────────────
    const datasets: { sql: string; label: string; data: Record<string, unknown>[] }[] = []

    // 2a. Queries do catálogo
    for (const cq of selection.catalog_queries) {
      const template = CATALOG_MAP[cq.id]
      if (!template) continue

      const catalogParams: CatalogParams = {
        cidadeId:    resolvedCity?.id,
        cidadeNome:  resolvedCity?.nome ?? (selection.city_name ?? undefined),
        territorioId: resolvedTerritorio?.id,
        vacina:      cq.params?.vacina,
        grupo:       cq.params?.grupo,
      }

      try {
        const data = await template.execute(catalogParams)
        const cityLabel = resolvedCity ? ` — ${resolvedCity.nome}` : (resolvedTerritorio ? ` — ${resolvedTerritorio.nome}` : '')
        datasets.push({
          sql: `[catálogo: ${cq.id}]`,
          label: `${template.id}${cityLabel}`,
          data,
        })
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        console.error(`[/api/analyze] catálogo "${cq.id}" falhou:`, msg)
        return NextResponse.json(
          { error: `Erro ao consultar "${cq.id}": ${msg}` },
          { status: 500 },
        )
      }
    }

    // 2b. Custom SQL (PostgreSQL apenas)
    if (Array.isArray(selection.custom_sql) && selection.custom_sql.length > 0) {
      for (const cq of selection.custom_sql) {
        // Valida que a entrada tem sql e label como strings
        const sql   = typeof cq?.sql   === 'string' ? cq.sql   : null
        const label = typeof cq?.label === 'string' ? cq.label : 'Consulta personalizada'
        if (!sql) {
          console.warn('[/api/analyze] custom_sql entry sem sql válido, ignorando:', cq)
          continue
        }
        try {
          const { data, finalSql } = await runCustomSQL(sql)
          datasets.push({ sql: finalSql, label, data })
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          return NextResponse.json(
            { error: `Erro na consulta "${label}": ${msg}`, sql },
            { status: 500 },
          )
        }
      }
    }

    if (datasets.length === 0) {
      return NextResponse.json(
        { error: 'Nenhum dado retornado pelas consultas selecionadas.', cannotAnswer: true },
        { status: 422 },
      )
    }

    // ── Phase 3: insights + gráficos ──────────────────────────────────────
    const { answer, insights, charts, followup } = await generateInsights(q, datasets)

    const sqlDisplay = datasets.map(d => d.sql)

    const response: AnalysisResponse = {
      sql: sqlDisplay,
      explanation: selection.explanation,
      answer,
      insights,
      charts,
      followup,
      data: datasets.map(d => d.data),
      rowCount: datasets.map(d => d.data.length),
    }

    return NextResponse.json(response)
  } catch (err) {
    console.error('[/api/analyze]', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro interno' },
      { status: 500 },
    )
  }
}
