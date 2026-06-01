import { NextResponse } from 'next/server'
import { executeQuery } from '@/lib/postgres'

// Lista de municípios — usa a tabela de cobertura (tem coluna municipio limpa),
// excluindo o agregado estadual 'TODAS'.
const SQL = `
  SELECT DISTINCT municipio AS cidade
  FROM tb_fat_gov_cobertura_vacinal
  WHERE municipio <> 'TODAS'
  ORDER BY municipio
`

export async function GET() {
  try {
    const rows = await executeQuery(SQL)
    return NextResponse.json({ cidades: rows.map((r) => String(r.cidade)) })
  } catch (err) {
    console.error('cidades:', err)
    return NextResponse.json({ error: 'Erro ao buscar cidades' }, { status: 500 })
  }
}
