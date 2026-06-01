import { NextResponse } from 'next/server'
import { executeQuery } from '@/lib/postgres'

function sqlPorAno(cidade?: string) {
  const filtro = cidade ? `AND m."localidade (nome)" = '${cidade.replace(/'/g, "''")}'` : ''
  return `
    SELECT
      m.ano,
      SUM(m.valor)::int AS obitos,
      SUM(n.valor)::int AS nascidos,
      ROUND(SUM(m.valor)::numeric / NULLIF(SUM(n.valor), 0) * 100000, 1) AS taxa
    FROM tb_fat_gov_mortalidade m
    JOIN tb_fat_gov_nascidos_vivos n ON n.chave = m.chave
    WHERE m."indicador (nome)" = 'Maternos declarados'
      ${filtro}
    GROUP BY m.ano
    ORDER BY m.ano
  `
}

function sqlPorCidade(cidade?: string) {
  if (cidade) return null // gráfico por cidade não faz sentido com 1 cidade
  return `
    SELECT
      m."localidade (nome)" AS cidade,
      SUM(m.valor)::int AS obitos,
      ROUND(SUM(m.valor)::numeric / NULLIF(SUM(n.valor), 0) * 100000, 1) AS taxa
    FROM tb_fat_gov_mortalidade m
    JOIN tb_fat_gov_nascidos_vivos n ON n.chave = m.chave
    WHERE m."indicador (nome)" = 'Maternos declarados'
      AND m.ano = (SELECT MAX(ano) FROM tb_fat_gov_mortalidade)
    GROUP BY m."localidade (nome)"
    HAVING SUM(m.valor) > 0
    ORDER BY obitos DESC, taxa DESC
    LIMIT 10
  `
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const cidade = searchParams.get('cidade') ?? undefined

  try {
    const sqlCidade = sqlPorCidade(cidade)
    const [porAno, porCidade] = await Promise.all([
      executeQuery(sqlPorAno(cidade)),
      sqlCidade ? executeQuery(sqlCidade) : Promise.resolve([]),
    ])

    const anoRecente = porAno.at(-1)

    return NextResponse.json({
      cidade: cidade ?? null,
      anoRecente: anoRecente?.ano ?? null,
      obitos: Number(anoRecente?.obitos ?? 0),
      taxa: Number(anoRecente?.taxa ?? 0),
      porAno: porAno.map((r) => ({
        ano: Number(r.ano),
        taxa: Number(r.taxa),
        obitos: Number(r.obitos),
      })),
      porCidade: porCidade.map((r) => ({
        cidade: String(r.cidade),
        taxa: Number(r.taxa),
        obitos: Number(r.obitos),
      })),
    })
  } catch (err) {
    console.error('mortalidade-materna-metrics:', err)
    return NextResponse.json({ error: 'Erro ao buscar dados' }, { status: 500 })
  }
}
