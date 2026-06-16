import { NextResponse } from 'next/server'
import { executeQuery } from '@/lib/postgres'

/**
 * Nascidos vivos — CEARÁ (tb_fat_gov_nascidos_vivos_ce).
 * A tabela contém apenas registros de nascidos ("Número de nascidos"),
 * então basta somar `valor` por ano e por município.
 */

function sqlPorAno(cidade?: string) {
  const filtro = cidade ? `AND "localidade (nome)" = '${cidade.replace(/'/g, "''")}'` : ''
  return `
    SELECT ano, SUM(valor)::int AS total
    FROM tb_fat_gov_nascidos_vivos_ce
    WHERE 1 = 1
      ${filtro}
    GROUP BY ano
    ORDER BY ano
  `
}

function sqlPorCidade(cidade?: string) {
  if (cidade) return null
  return `
    SELECT "localidade (nome)" AS cidade, SUM(valor)::int AS total
    FROM tb_fat_gov_nascidos_vivos_ce
    WHERE ano = (SELECT MAX(ano) FROM tb_fat_gov_nascidos_vivos_ce)
      AND "localidade (nome)" NOT ILIKE '%indefinido%'
    GROUP BY "localidade (nome)"
    HAVING SUM(valor) > 0
    ORDER BY total DESC
    LIMIT 10
  `
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const cidade = searchParams.get('cidade') ?? undefined

  try {
    const sqlC = sqlPorCidade(cidade)
    const [porAno, porCidade] = await Promise.all([
      executeQuery(sqlPorAno(cidade)),
      sqlC ? executeQuery(sqlC) : Promise.resolve([]),
    ])

    const anoRecente = porAno.at(-1)
    const anoAnterior = porAno.at(-2)
    const totalRecente = Number(anoRecente?.total ?? 0)
    const totalAnterior = Number(anoAnterior?.total ?? 0)
    const variacao = totalAnterior > 0
      ? Math.round(((totalRecente - totalAnterior) / totalAnterior) * 1000) / 10
      : 0

    return NextResponse.json({
      cidade: cidade ?? null,
      anoRecente: anoRecente?.ano ? Number(anoRecente.ano) : null,
      totalRecente,
      variacao,
      porAno: porAno.map((r) => ({
        ano: Number(r.ano),
        total: Number(r.total),
      })),
      porCidade: porCidade.map((r) => ({
        cidade: String(r.cidade),
        total: Number(r.total),
      })),
    })
  } catch (err) {
    console.error('ce-nascidos-vivos-metrics:', err)
    return NextResponse.json({ error: 'Erro ao buscar dados' }, { status: 500 })
  }
}
