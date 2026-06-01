import { NextRequest, NextResponse } from 'next/server'
import OpenAI from 'openai'
import { executeQuery } from '@/lib/postgres'
import { DB_SCHEMA } from '@/lib/db-schema'
import type { AnalysisResponse, ChartConfig } from '@/types'

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
const MODEL = process.env.OPENAI_MODEL ?? 'gpt-4o'

// ──────────────────────────────────────────────
// Phase 1: Question → one or more SQL queries
// ──────────────────────────────────────────────
async function generateSQL(question: string): Promise<{
  queries: { sql: string; label: string }[] | null
  explanation: string
}> {
  const response = await openai.chat.completions.create({
    model: MODEL,
    temperature: 0,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content: `Você é um especialista em PostgreSQL especializado em análise de dados de saúde pública brasileira.

${DB_SCHEMA}

Dado uma pergunta do usuário em português, gere um ou mais SQLs PostgreSQL para respondê-la.

━━━━ QUANDO AGREGAR SEM DIMENSÃO DE MUNICÍPIO ━━━━
- Quando o usuário pede totais/tendências para "todos os municípios", "o estado", "geral":
  → NUNCA retorne uma linha por município — agrupe por ano/mês com SUM(valor)
  → SEMPRE inclua coluna "periodo" = SUBSTRING(mes,1,3)||'/'||SUBSTRING(ano::text,3,2) como rótulo do eixo X
  → Exemplo (óbitos neonatais 2022-2026 todos os municípios):
    SELECT ano,
           CASE mes WHEN 'Janeiro' THEN 1 WHEN 'Fevereiro' THEN 2 WHEN 'Março' THEN 3
             WHEN 'Abril' THEN 4 WHEN 'Maio' THEN 5 WHEN 'Junho' THEN 6
             WHEN 'Julho' THEN 7 WHEN 'Agosto' THEN 8 WHEN 'Setembro' THEN 9
             WHEN 'Outubro' THEN 10 WHEN 'Novembro' THEN 11 WHEN 'Dezembro' THEN 12 END AS num_mes,
           mes,
           SUBSTRING(mes,1,3)||'/'||SUBSTRING(ano::text,3,2) AS periodo,
           SUM(valor) AS total_obitos
    FROM tb_fat_gov_mortalidade
    WHERE "grupoetario (nome)" = 'Neonatal'
    GROUP BY ano, mes
    ORDER BY ano, num_mes
  → Resultado: 1 linha por (ano, mes), coluna "periodo" = "Jan/22", "Fev/22"...
  → Gráfico: "line" com x_key="periodo", y_key="total_obitos" — linha contínua com todos os pontos

━━━━ QUANDO USAR UMA SÓ QUERY (preferência padrão) ━━━━
- Comparativo entre duas métricas na MESMA dimensão (ex: nascimentos vs óbitos por município)
  → Use CTE/JOIN para trazer as duas métricas em colunas do MESMO resultado
  → Exemplo:
    WITH nasc AS (SELECT "localidade (nome)" municipio, SUM(valor) nascimentos
                  FROM tb_fat_gov_nascidos_vivos WHERE ano=2025 GROUP BY 1),
         obit AS (SELECT "localidade (nome)" municipio, SUM(valor) obitos
                  FROM tb_fat_gov_mortalidade
                  WHERE ano=2025 AND "grupoetario (nome)"='Infantil' GROUP BY 1)
    SELECT n.municipio, n.nascimentos, o.obitos
    FROM nasc n JOIN obit o USING(municipio)
    ORDER BY n.nascimentos DESC LIMIT 15

━━━━ QUANDO USAR MÚLTIPLOS SQLs ━━━━
- O usuário pede explicitamente gráficos de NATUREZAS diferentes (ex: tendência temporal + ranking)
- Cada métrica precisa de estrutura muito diferente (meses vs municípios)
- Máximo de 2 queries por resposta

━━━━ REGRAS GERAIS ━━━━
- NUNCA retorne queries: null alegando impossibilidade — sempre existe uma query válida
- Perguntas de catálogo/enumeração ("quais são os X", "liste os Y", "quais municípios") são SEMPRE respondíveis:
    SELECT DISTINCT vacina FROM tb_fat_gov_cobertura_vacinal ORDER BY vacina
    SELECT DISTINCT "localidade (nome)" FROM tb_fat_gov_nascidos_vivos ORDER BY 1
- Resultados para gráficos: sempre LIMIT 15-20 quando são municípios/categorias
- SEMPRE use ROUND() em métricas calculadas: ROUND(SUM(valor)*1000.0/NULLIF(pop,0), 1) — NUNCA retorne decimais longos como 333.333333...
- Para comparativo entre métricas: prefira uma query com JOIN em vez de duas queries separadas
- Coluna "label": quando houver múltiplas dimensões (município+vacina), crie:
    municipio || ' — ' || vacina AS label

Retorne SOMENTE JSON:
{
  "queries": [
    { "sql": "SELECT ...", "label": "Descrição curta desta query" },
    { "sql": "SELECT ...", "label": "Descrição curta desta query" }
  ],
  "explanation": "O que estas queries respondem juntas"
}

queries: null APENAS se a pergunta for completamente fora do domínio de saúde pública (ex: futebol, receitas culinárias):
{
  "queries": null,
  "explanation": "Motivo"
}`,
      },
      { role: 'user', content: question },
    ],
  })

  return JSON.parse(response.choices[0].message.content!)
}

// ──────────────────────────────────────────────
// Execute one SQL with auto-fix on error
// ──────────────────────────────────────────────
async function runSQL(sql: string): Promise<{ data: Record<string, unknown>[]; finalSql: string }> {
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

// ──────────────────────────────────────────────
// Phase 2: Data → Insights + multiple charts
// ──────────────────────────────────────────────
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
      // Top 25 + bottom 15 + numeric stats for full dataset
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
   - Teresina e outras capitais tipicamente ficam entre 90–115% (índice estável por ter
     denominador populacional grande). Municípios pequenos podem chegar a 200%+ por inflar
     o numerador sobre denominador baixo — isso NÃO é erro de dados.
2. O mesmo município aparecendo múltiplas vezes com valores diferentes NÃO é duplicidade — são
   períodos diferentes (anos, meses) ou vacinas diferentes. Nunca sugira "revisar dados" ou
   "evitar duplicidades" — os dados estão corretos por design.
3. Foque os insights em padrões epidemiológicos reais, não em supostos problemas de qualidade de dados.
4. PORTE DO MUNICÍPIO — sempre contextualize os dados pelo tamanho do município:
   - Municípios pequenos (< 10.000 hab): valores absolutos baixos são esperados; taxas por habitante
     são o indicador relevante. Um óbito em município pequeno pode representar taxa altíssima.
   - Municípios médios (10.000–100.000 hab): analise tanto valores absolutos quanto relativos.
   - Municípios grandes (> 100.000 hab, ex: Teresina, Parnaíba, Picos): volumes absolutos altos são
     esperados — compare pela taxa, não pelo número bruto.
   - NUNCA compare diretamente números absolutos de municípios de portes muito diferentes sem
     relativizar. Ex: "Teresina tem 500 óbitos vs Acauã com 3" não é comparação válida sem ajuste.
5. ANÁLISE GERAL — além dos destaques individuais, identifique:
   - Padrões regionais (municípios do interior vs capital vs região sul/norte do estado)
   - Tendências temporais quando há dados de múltiplos anos
   - Desigualdades entre municípios de mesmo porte (mais relevante que comparar portes diferentes)
   - Correlações com indicadores socioeconômicos conhecidos do Piauí quando pertinente
6. COMPARAÇÕES TEMPORAIS — regra obrigatória:
   - NUNCA compare meses diferentes de anos diferentes (ex: janeiro/2022 vs dezembro/2025 é inválido)
   - Comparações válidas: mesmo mês em anos diferentes (jan/22 vs jan/23 vs jan/24) OU totais/médias anuais
   - Para tendência anual: use a soma ou média do ano inteiro, não um mês isolado como representante do ano
   - Para sazonalidade: compare o mesmo mês entre os anos disponíveis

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
Gere UM gráfico por dataset quando fizer sentido visualizar. Se um dataset não for visualizável, omita.

TIPOS DISPONÍVEIS:
"bar" → comparação entre categorias (≤15 itens)
"bar_horizontal" → ranking com nomes longos (5–15 itens, 1 linha por item, sem duplicatas no eixo)
  IMPORTANTE: x_key = coluna TEXTO/CATEGORIA (município, vacina...) — aparece no eixo Y (esquerda)
              y_key = coluna NUMÉRICA (contagem, índice, média...) — determina o comprimento da barra
"line" → série temporal — uma métrica
"multiline" → série temporal — múltiplas métricas; y_keys: ["col1","col2"]
"area" → tendência/acumulado no tempo
"pie" → composição proporcional (≤8 fatias)
"composed" → barra + linha com DUAS MÉTRICAS DIFERENTES para SÉRIES TEMPORAIS (eixo X = mês/ano); y_key=barra, y_keys=["outra_coluna"] — NUNCA use a mesma coluna em y_key e y_keys
"scatter" → correlação dois valores numéricos
"none" → não visualizável

REGRAS:
- x_key, y_key, y_keys devem ser nomes EXATOS das colunas do dataset indicado
- Se a coluna "label" existe, use-a como x_key
- bar_horizontal: só quando x_key não tem valores duplicados no dataset e há ≤15 linhas
- Dataset com 2+ colunas numéricas e uma coluna de categoria: use "composed" (y_key=maior métrica, y_keys=[menor métrica]) ou "bar" com múltiplas barras via y_keys
- Para comparativos entre 2+ métricas por município/categoria: use "bar_horizontal" com y_key=métrica principal e y_keys=["métrica2"] — barras agrupadas side-by-side
- "composed" só quando há DUAS métricas numéricas distintas e eixo X é temporal — se há só uma métrica use "bar" ou "line"
- Para uma métrica ao longo de anos (2-6 pontos temporais): use "line" — mostra tendência de crescimento/queda melhor que barras
- Para dataset com coluna "periodo" (ex: "Jan/22"): use "line" com x_key=periodo, y_key=total — linha contínua, todos os pontos visíveis, ticks rotacionados automaticamente
- Para cobertura de uma vacina por município ao longo de anos: use "line" com x_key=ano, y_key=cobertura_pct (o frontend divide por município automaticamente)
- Se dataset tiver >20 linhas sem agregação por uma dimensão clara: use "none"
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

// ──────────────────────────────────────────────
// POST /api/analyze
// ──────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const { question } = await req.json()
    if (!question?.trim()) {
      return NextResponse.json({ error: 'Pergunta não fornecida.' }, { status: 400 })
    }

    // Phase 1
    const { queries, explanation } = await generateSQL(question.trim())
    if (!queries) {
      return NextResponse.json({ error: explanation, cannotAnswer: true }, { status: 422 })
    }

    // Phase 2: Execute all queries
    const datasets: { sql: string; label: string; data: Record<string, unknown>[] }[] = []
    for (const q of queries) {
      try {
        const { data, finalSql } = await runSQL(q.sql)
        datasets.push({ sql: finalSql, label: q.label, data })
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        return NextResponse.json({ error: `Erro na consulta "${q.label}": ${msg}`, sql: q.sql }, { status: 500 })
      }
    }

    // Phase 3
    const { answer, insights, charts, followup } = await generateInsights(question, datasets)

    const response: AnalysisResponse = {
      sql: datasets.map(d => d.sql),
      explanation,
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
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
