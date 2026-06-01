import { NextResponse } from 'next/server'
import { queryMySQL } from '@/lib/mysql'

/**
 * Opções dos filtros globais TERRITÓRIO e CIDADE (MySQL dbprimeirainfancia).
 * A cascata (cidades de um território) é resolvida no cliente via territorioId.
 */

const SQL_TERRITORIOS = `
  SELECT id, nome FROM territorio WHERE excluido = 0 ORDER BY nome
`

const SQL_CIDADES = `
  SELECT id, nome, territorio_id
  FROM end_cidade
  WHERE end_estado_id = 18 AND id <> 283
  ORDER BY nome
`

export async function GET() {
  try {
    const [terrRows, cidRows] = await Promise.all([
      queryMySQL<{ id: number; nome: string }>(SQL_TERRITORIOS),
      queryMySQL<{ id: number; nome: string; territorio_id: number }>(SQL_CIDADES),
    ])

    return NextResponse.json({
      territorios: terrRows.map(r => ({ id: Number(r.id), nome: r.nome })),
      cidades:     cidRows.map(r => ({ id: Number(r.id), nome: r.nome, territorioId: Number(r.territorio_id) })),
    })
  } catch (err) {
    console.error('[/api/filtros]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
