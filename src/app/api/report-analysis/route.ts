import { NextRequest, NextResponse } from 'next/server'
import OpenAI from 'openai'

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
const MODEL = process.env.OPENAI_MODEL ?? 'gpt-4o'

export async function POST(req: NextRequest) {
  try {
    const { items } = await req.json() as {
      items: {
        question: string
        answer: string
        insights: string[]
        data: Record<string, unknown>[][]
      }[]
    }

    if (!items?.length || items.length < 2) {
      return NextResponse.json({ error: 'São necessários ao menos 2 itens para gerar análise.' }, { status: 400 })
    }

    const summarise = (rows: Record<string, unknown>[]) => {
      if (!rows.length) return '(sem dados)'
      const cols = Object.keys(rows[0])
      const total = rows.length
      if (total <= 40) return JSON.stringify(rows, null, 2)
      const numCols = cols.filter((c) => {
        const v = rows[0][c]
        return typeof v === 'number' || typeof v === 'bigint' ||
               (typeof v === 'string' && v !== '' && !isNaN(Number(v)))
      })
      const stats: Record<string, { min: number; max: number; avg: number }> = {}
      for (const col of numCols) {
        const vals = rows.map((r) => Number(r[col])).filter((v) => !isNaN(v))
        if (vals.length) {
          const sum = vals.reduce((a, b) => a + b, 0)
          stats[col] = {
            min: Math.round(Math.min(...vals) * 100) / 100,
            max: Math.round(Math.max(...vals) * 100) / 100,
            avg: Math.round((sum / vals.length) * 100) / 100,
          }
        }
      }
      return `Total: ${total} linhas | Stats: ${JSON.stringify(stats)}
Top 20: ${JSON.stringify(rows.slice(0, 20))}
Bottom 10: ${JSON.stringify(rows.slice(-10))}`
    }

    const itemsDesc = items.map((item, i) => {
      const allRows = item.data.flatMap((ds) => ds)
      return `--- Item ${i + 1}: ${item.question} ---
Resposta: ${item.answer}
Insights: ${item.insights.join(' | ')}
Dados: ${summarise(allRows)}`
    }).join('\n\n')

    const response = await openai.chat.completions.create({
      model: MODEL,
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `Você é um analista sênior de saúde pública especializado em dados municipais do Piauí, Brasil.

Você receberá múltiplos datasets de saúde pública (nascimentos, mortalidade, cobertura vacinal) e deverá identificar padrões transversais — correlações, contrastes e insights que emergem da análise CONJUNTA dos dados, não de cada dataset isoladamente.

REGRAS DE ANÁLISE:
1. PORTE DO MUNICÍPIO — contextualize SEMPRE pelo tamanho:
   - Municípios pequenos (< 10.000 hab): taxas por habitante são o indicador relevante; volumes absolutos baixos são esperados.
   - Municípios grandes (ex: Teresina, Parnaíba, Picos): compare por taxa, não por número bruto.
   - NUNCA compare números absolutos de municípios de portes muito diferentes sem relativizar.
   - Desigualdades entre municípios de mesmo porte são mais significativas que comparações entre portes distintos.

2. ANÁLISE GERAL — identifique além dos destaques individuais:
   - Padrões regionais (capital vs interior, sul vs norte do estado)
   - Tendências temporais quando há dados de múltiplos anos
   - Correlações cruzadas entre os datasets (ex: municípios com baixa cobertura vacinal E alta mortalidade infantil)
   - Municípios que aparecem como outliers em múltiplos indicadores (positivo ou negativo)
3. COMPARAÇÕES TEMPORAIS — regra obrigatória:
   - NUNCA compare meses diferentes de anos diferentes (ex: janeiro/2022 vs março/2023 é inválido)
   - Comparações válidas: mesmo mês em anos diferentes OU totais/médias anuais
   - Para tendências: use soma ou média anual, nunca um mês isolado como representante do ano

3. Cobertura vacinal: NUNCA use % — é um índice de registros. Valores > 100 = supercobertura legítima.

Retorne SOMENTE JSON:
{
  "synthesis": "Parágrafo de síntese geral (3-5 frases) conectando os dados, contextualizando pelo porte dos municípios",
  "keyFindings": [
    "Achado relevante 1 com números específicos e contexto de porte",
    "Achado relevante 2",
    "Achado relevante 3",
    "Achado relevante 4 (opcional)",
    "Achado relevante 5 (opcional)"
  ],
  "recommendations": [
    "Recomendação 1 baseada nos dados, direcionada ao porte e perfil do município",
    "Recomendação 2",
    "Recomendação 3 (opcional)"
  ]
}

- keyFindings: 3-5 achados, cada um citando municípios, valores e porte quando relevante
- Priorize correlações entre datasets
- Seja específico: cite município, valor, ano, porte quando possível
- Evite generalidades sem dados concretos`,
        },
        {
          role: 'user',
          content: `Analise os seguintes datasets em conjunto:\n\n${itemsDesc}`,
        },
      ],
    })

    const result = JSON.parse(response.choices[0].message.content!)
    return NextResponse.json({
      synthesis: result.synthesis ?? '',
      keyFindings: result.keyFindings ?? [],
      recommendations: result.recommendations ?? [],
    })
  } catch (err) {
    console.error('[/api/report-analysis]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
