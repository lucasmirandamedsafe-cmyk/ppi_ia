import { NextResponse } from 'next/server'
import { executeQuery } from '@/lib/postgres'

/**
 * Mortalidade infantil — CEARÁ (tb_fat_gov_mortalidade_ce).
 * Diferenças vs Piauí:
 *  - coluna do ano é "ano (uid)" e `valor` é texto (cast com NULLIF/::numeric);
 *  - a base tem acentos corrompidos (mojibake) em alguns rótulos, então a
 *    categoria e o grupo "Pós-neonatal" usam LIKE tolerante para casar as
 *    duas grafias ("Pós-neonatal" e "P��s-neonatal").
 * Taxa = óbitos / (nascidos/2) * 1000 — o /2 compensa a duplicação do JOIN
 * (2 indicadores: "Óbitos totais" e "Causas evitáveis" por chave/grupo).
 */

const GRUPOS = ['Infantil', 'Neonatal', 'Pós-neonatal'] as const
type Grupo = typeof GRUPOS[number]

const CATEGORIA = `m."categoria (nome)" LIKE '%bitos infantis e fetais'`

/* "Pós-neonatal" casa as duas grafias sem pegar "Neonatal" */
function grupoFilter(grupo: Grupo) {
  if (grupo === 'Pós-neonatal') return `m."grupoetario (nome)" LIKE '%s-neonatal'`
  return `m."grupoetario (nome)" = '${grupo}'`
}

function sqlPorAno(grupo: Grupo, cidade?: string) {
  const filtro = cidade ? `AND m."localidade (nome)" = '${cidade.replace(/'/g, "''")}'` : ''
  return `
    SELECT
      m."ano (uid)" AS ano,
      SUM(CASE WHEN m."indicador (nome)" = 'Óbitos totais' THEN NULLIF(m.valor, '')::numeric ELSE 0 END)::int AS obitos_totais,
      SUM(CASE WHEN m."indicador (nome)" = 'Causas evitáveis' THEN NULLIF(m.valor, '')::numeric ELSE 0 END)::int AS obitos_evitaveis,
      ROUND(SUM(CASE WHEN m."indicador (nome)" = 'Óbitos totais' THEN NULLIF(m.valor, '')::numeric ELSE 0 END)
        / NULLIF(SUM(n.valor) / 2, 0) * 1000, 2) AS taxa_totais,
      ROUND(SUM(CASE WHEN m."indicador (nome)" = 'Causas evitáveis' THEN NULLIF(m.valor, '')::numeric ELSE 0 END)
        / NULLIF(SUM(n.valor) / 2, 0) * 1000, 2) AS taxa_evitaveis
    FROM tb_fat_gov_mortalidade_ce m
    JOIN tb_fat_gov_nascidos_vivos_ce n ON n.chave = m.chave
    WHERE ${CATEGORIA}
      AND ${grupoFilter(grupo)}
      ${filtro}
    GROUP BY m."ano (uid)"
    ORDER BY m."ano (uid)"
  `
}

function sqlPorCidade(grupo: Grupo, cidade?: string) {
  if (cidade) return null
  return `
    SELECT
      m."localidade (nome)" AS cidade,
      SUM(CASE WHEN m."indicador (nome)" = 'Óbitos totais' THEN NULLIF(m.valor, '')::numeric ELSE 0 END)::int AS obitos_totais,
      SUM(CASE WHEN m."indicador (nome)" = 'Causas evitáveis' THEN NULLIF(m.valor, '')::numeric ELSE 0 END)::int AS obitos_evitaveis,
      ROUND(SUM(CASE WHEN m."indicador (nome)" = 'Óbitos totais' THEN NULLIF(m.valor, '')::numeric ELSE 0 END)
        / NULLIF(SUM(n.valor) / 2, 0) * 1000, 1) AS taxa_totais,
      ROUND(SUM(CASE WHEN m."indicador (nome)" = 'Causas evitáveis' THEN NULLIF(m.valor, '')::numeric ELSE 0 END)
        / NULLIF(SUM(n.valor) / 2, 0) * 1000, 1) AS taxa_evitaveis
    FROM tb_fat_gov_mortalidade_ce m
    JOIN tb_fat_gov_nascidos_vivos_ce n ON n.chave = m.chave
    WHERE ${CATEGORIA}
      AND ${grupoFilter(grupo)}
      AND m."ano (uid)" = (SELECT MAX("ano (uid)") FROM tb_fat_gov_mortalidade_ce WHERE "categoria (nome)" LIKE '%bitos infantis e fetais')
      AND m."localidade (nome)" NOT ILIKE '%indefinido%'
    GROUP BY m."localidade (nome)"
    HAVING SUM(CASE WHEN m."indicador (nome)" = 'Óbitos totais' THEN NULLIF(m.valor, '')::numeric ELSE 0 END) > 10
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
    console.error('ce-mortalidade-infantil-metrics:', err)
    return NextResponse.json({ error: 'Erro ao buscar dados' }, { status: 500 })
  }
}
