import { NextResponse } from 'next/server'
import { executeQuery } from '@/lib/postgres'

function sqlQuadro(ano: number, cidade?: string) {
  // 'TODAS' = estado inteiro; cidade específica = filtro direto
  const filtro = cidade
    ? `AND municipio = '${cidade.replace(/'/g, "''")}'`
    : `AND municipio = 'TODAS'`
  return `
    SELECT
      vacina,
      ROUND(AVG(REPLACE(cobertura, ',', '.')::numeric) * 100, 2) AS cobertura_pct
    FROM tb_fat_gov_cobertura_vacinal
    WHERE ano = ${ano}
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
      ROUND(AVG(REPLACE(cobertura, ',', '.')::numeric) * 100, 2) AS cobertura_pct
    FROM tb_fat_gov_cobertura_vacinal
    WHERE vacina = '${vacina.replace(/'/g, "''")}'
      ${filtro}
    GROUP BY ano
    ORDER BY ano
  `
}

const SQL_ANO_MAX = `SELECT MAX(ano)::int AS ano FROM tb_fat_gov_cobertura_vacinal`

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
    console.error('cobertura-vacinal-metrics:', err)
    return NextResponse.json({ error: 'Erro ao buscar dados' }, { status: 500 })
  }
}
