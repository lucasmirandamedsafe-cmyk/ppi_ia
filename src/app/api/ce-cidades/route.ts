import { NextResponse } from 'next/server'
import { executeQuery } from '@/lib/postgres'

/**
 * Lista de municípios do Ceará para o filtro do Dashboard Apresentação.
 * Fonte: tb_fat_gov_cobertura_vacinal_ce (exclui o agregado 'TODAS').
 * Os nomes coincidem com "localidade (nome)" das tabelas de mortalidade e
 * nascidos vivos, então servem de filtro único para todas as abas.
 */
const SQL = `
  SELECT DISTINCT municipio AS nome
  FROM tb_fat_gov_cobertura_vacinal_ce
  WHERE municipio <> 'TODAS'
  ORDER BY municipio
`

export async function GET() {
  try {
    const rows = await executeQuery(SQL)
    return NextResponse.json({
      cidades: rows.map((r) => String(r.nome)),
    })
  } catch (err) {
    console.error('ce-cidades:', err)
    return NextResponse.json({ error: 'Erro ao buscar cidades' }, { status: 500 })
  }
}
