import { NextResponse } from 'next/server'
import { executeQuery } from '@/lib/postgres'

const GRUPOS = ['Infantil', 'Neonatal', 'Pós-neonatal'] as const
type Grupo = typeof GRUPOS[number]

function sqlPorAno(grupo: Grupo, cidade?: string) {
  const filtro = cidade ? `AND m."localidade (nome)" = '${cidade.replace(/'/g, "''")}'` : ''
  return `
    SELECT
      m.ano,
      SUM(CASE WHEN m."indicador (nome)" = 'Óbitos totais' THEN m.valor ELSE 0 END)::int AS obitos_totais,
      SUM(CASE WHEN m."indicador (nome)" = 'Causas evitáveis' THEN m.valor ELSE 0 END)::int AS obitos_evitaveis,
      ROUND(SUM(CASE WHEN m."indicador (nome)" = 'Óbitos totais' THEN m.valor ELSE 0 END)::numeric
        / NULLIF(SUM(n.valor) / 2, 0) * 1000, 2) AS taxa_totais,
      ROUND(SUM(CASE WHEN m."indicador (nome)" = 'Causas evitáveis' THEN m.valor ELSE 0 END)::numeric
        / NULLIF(SUM(n.valor) / 2, 0) * 1000, 2) AS taxa_evitaveis
    FROM tb_fat_gov_mortalidade m
    JOIN tb_fat_gov_nascidos_vivos n ON n.chave = m.chave
    WHERE m."categoria (nome)" = 'Notificação de óbitos infantis e fetais'
      AND m."grupoetario (nome)" = '${grupo}'
      ${filtro}
    GROUP BY m.ano
    ORDER BY m.ano
  `
}

function sqlPorCidade(grupo: Grupo, cidade?: string) {
  if (cidade) return null
  return `
    SELECT
      m."localidade (nome)" AS cidade,
      SUM(CASE WHEN m."indicador (nome)" = 'Óbitos totais' THEN m.valor ELSE 0 END)::int AS obitos_totais,
      SUM(CASE WHEN m."indicador (nome)" = 'Causas evitáveis' THEN m.valor ELSE 0 END)::int AS obitos_evitaveis,
      ROUND(SUM(CASE WHEN m."indicador (nome)" = 'Óbitos totais' THEN m.valor ELSE 0 END)::numeric
        / NULLIF(SUM(n.valor) / 2, 0) * 1000, 1) AS taxa_totais,
      ROUND(SUM(CASE WHEN m."indicador (nome)" = 'Causas evitáveis' THEN m.valor ELSE 0 END)::numeric
        / NULLIF(SUM(n.valor) / 2, 0) * 1000, 1) AS taxa_evitaveis
    FROM tb_fat_gov_mortalidade m
    JOIN tb_fat_gov_nascidos_vivos n ON n.chave = m.chave
    WHERE m."categoria (nome)" = 'Notificação de óbitos infantis e fetais'
      AND m."grupoetario (nome)" = '${grupo}'
      AND m.ano = (SELECT MAX(ano) FROM tb_fat_gov_mortalidade WHERE "categoria (nome)" = 'Notificação de óbitos infantis e fetais')
    GROUP BY m."localidade (nome)"
    HAVING SUM(CASE WHEN m."indicador (nome)" = 'Óbitos totais' THEN m.valor ELSE 0 END) > 10
    ORDER BY obitos_totais DESC
    LIMIT 8
  `
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const grupoParam = searchParams.get('grupo') ?? 'Infantil'
  const grupo = (GRUPOS.includes(grupoParam as Grupo) ? grupoParam : 'Infantil') as Grupo
  const cidade = searchParams.get('cidade') ?? undefined

  try {
    const sqlC = sqlPorCidade(grupo, cidade)
    const [porAno, porCidade] = await Promise.all([
      executeQuery(sqlPorAno(grupo, cidade)),
      sqlC ? executeQuery(sqlC) : Promise.resolve([]),
    ])

    const anoRecente = porAno.at(-1)

    return NextResponse.json({
      grupo,
      cidade: cidade ?? null,
      anoRecente: anoRecente?.ano ?? null,
      taxaTotais: Number(anoRecente?.taxa_totais ?? 0),
      taxaEvitaveis: Number(anoRecente?.taxa_evitaveis ?? 0),
      porAno: porAno.map((r) => ({
        ano: Number(r.ano),
        taxaTotais: Number(r.taxa_totais),
        taxaEvitaveis: Number(r.taxa_evitaveis),
        obitosTotais: Number(r.obitos_totais),
        obitosEvitaveis: Number(r.obitos_evitaveis),
      })),
      porCidade: porCidade.map((r) => ({
        cidade: String(r.cidade),
        taxaTotais: Number(r.taxa_totais),
        taxaEvitaveis: Number(r.taxa_evitaveis),
        obitosTotais: Number(r.obitos_totais),
        obitosEvitaveis: Number(r.obitos_evitaveis),
      })),
    })
  } catch (err) {
    console.error('mortalidade-infantil-metrics:', err)
    return NextResponse.json({ error: 'Erro ao buscar dados' }, { status: 500 })
  }
}
