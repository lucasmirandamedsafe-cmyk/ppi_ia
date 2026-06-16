import { NextResponse } from 'next/server'
import { executeQuery } from '@/lib/postgres'

/**
 * Cobertura vacinal — CEARÁ (tb_fat_gov_cobertura_vacinal_ce).
 * Diferença vs Piauí: a coluna `cobertura` aqui é `double precision`
 * (fração; ×100 = %), então NÃO há REPLACE de vírgula. Como AVG(double)
 * gera double, é preciso castar para numeric antes do ROUND.
 *
 * Regra de negócio: o ano de 2026 é incompleto/preliminar e NÃO deve ser
 * exibido nem considerado em nenhum cálculo (quadro, tendência ou ano máximo).
 */

// Anos que devem ser ignorados em toda a análise de cobertura vacinal do Ceará.
const ANO_EXCLUIDO = 2026

function sqlQuadro(ano: number, cidade?: string) {
  // 'TODAS' = estado inteiro; cidade específica = filtro direto
  const filtro = cidade
    ? `AND municipio = '${cidade.replace(/'/g, "''")}'`
    : `AND municipio = 'TODAS'`
  return `
    SELECT
      vacina,
      ROUND((AVG(cobertura) * 100)::numeric, 2) AS cobertura_pct
    FROM tb_fat_gov_cobertura_vacinal_ce
    WHERE ano = ${ano}
      AND ano <> ${ANO_EXCLUIDO}
      ${filtro}
    GROUP BY vacina
    ORDER BY vacina
  `
}

function sqlTrend(vacina: string, cidade?: string) {
  const filtro = cidade
    ? `AND municipio = '${cidade.replace(/'/g, "''")}'`
    : `AND municipio = 'TODAS'`
  return `
    SELECT
      ano,
      ROUND((AVG(cobertura) * 100)::numeric, 2) AS cobertura_pct
    FROM tb_fat_gov_cobertura_vacinal_ce
    WHERE vacina = '${vacina.replace(/'/g, "''")}'
      AND ano <> ${ANO_EXCLUIDO}
      ${filtro}
    GROUP BY ano
    ORDER BY ano
  `
}

const SQL_ANO_MAX = `SELECT MAX(ano)::int AS ano FROM tb_fat_gov_cobertura_vacinal_ce WHERE ano <> ${ANO_EXCLUIDO}`

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const vacinaParam = searchParams.get('vacina') ?? 'BCG'
  const cidade = searchParams.get('cidade') ?? undefined

  try {
    const [anoRows] = await Promise.all([executeQuery(SQL_ANO_MAX)])
    const anoMax = Number((anoRows[0] as { ano: number }).ano)

    const [quadro, trend] = await Promise.all([
      executeQuery(sqlQuadro(anoMax, cidade)),
      executeQuery(sqlTrend(vacinaParam, cidade)),
    ])

    const map: Record<string, number> = {}
    for (const r of quadro) {
      map[String(r.vacina)] = Number(r.cobertura_pct)
    }

    return NextResponse.json({
      cidade: cidade ?? null,
      anoRecente: anoMax,
      vacinas: map,
      trend: trend.map((r) => ({
        ano: Number(r.ano),
        cobertura: Number(r.cobertura_pct),
      })),
    })
  } catch (err) {
    console.error('ce-cobertura-vacinal-metrics:', err)
    return NextResponse.json({ error: 'Erro ao buscar dados' }, { status: 500 })
  }
}
