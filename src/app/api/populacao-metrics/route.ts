import { NextResponse } from 'next/server'
import { executeQuery } from '@/lib/postgres'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, type LocationFilter } from '@/lib/locationFilter'

/**
 * População 0-6 (denominador da COBERTURA) — aba Demografia.
 *
 * Cross-DB: a população vive no Supabase (public.populacao_piaui_2025),
 * mas o mapeamento territorio→cidades vive no MySQL (end_cidade.territorio_id).
 *
 * Colunas reais da tabela Supabase (confirmadas via information_schema):
 *   cidade (text), cod_ibge (bigint), end_cidade_id (bigint),
 *   populacao_0_6 (bigint), populacao_total (bigint).
 *   → NÃO existe coluna de territorio no Supabase.
 *
 * Filtro:
 *   - ?cidade=<id>     → WHERE end_cidade_id = <id> direto no Supabase
 *   - ?territorio=<id> → resolve os end_cidade_id no MySQL e filtra por IN (...)
 *   - sem filtro       → soma total do Piauí
 *
 * Valores são inteiros validados por parseLocation (sem injeção de SQL).
 */

/** Resolve a cláusula WHERE (fragmento) para a tabela do Supabase. */
async function buildCityFilter(loc: LocationFilter): Promise<string> {
  if (loc.cidade) {
    return `WHERE end_cidade_id = ${loc.cidade}`
  }

  if (loc.territorio) {
    // territorio→cidades só existe no MySQL
    const rows = await queryMySQL<{ id: number }>(
      `SELECT id FROM end_cidade WHERE territorio_id = ${loc.territorio}`,
    )
    const ids = rows
      .map(r => Number(r.id))
      .filter(id => Number.isInteger(id) && id > 0)

    // território sem cidades → resultado vazio (evita IN () inválido)
    if (ids.length === 0) return 'WHERE 1 = 0'
    return `WHERE end_cidade_id IN (${ids.join(', ')})`
  }

  return ''
}

export async function GET(req: Request) {
  try {
    const loc = parseLocation(req)
    const where = await buildCityFilter(loc)

    const sql = `
      SELECT
        COALESCE(SUM(populacao_0_6), 0)   AS populacao_0_6,
        COALESCE(SUM(populacao_total), 0) AS populacao_total
      FROM public.populacao_piaui_2025
      ${where}
    `

    const rows = await executeQuery(sql)
    const row = rows[0] ?? {}

    return NextResponse.json({
      populacao_0_6:   Number(row.populacao_0_6   ?? 0),
      populacao_total: Number(row.populacao_total ?? 0),
    })
  } catch (err) {
    console.error('[/api/populacao-metrics]', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro interno' },
      { status: 500 },
    )
  }
}
