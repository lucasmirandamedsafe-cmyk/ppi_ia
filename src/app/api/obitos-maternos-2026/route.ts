import { NextResponse } from 'next/server'
import { executeQuery } from '@/lib/postgres'

export async function GET() {
  try {
    const rows = await executeQuery('SELECT * FROM public.planilha_obitos_maternos_2026 ORDER BY "ORDEM"')
    return NextResponse.json({ total: rows.length, rows })
  } catch (err) {
    console.error('obitos-maternos-2026:', err)
    return NextResponse.json({ error: 'Erro ao buscar dados' }, { status: 500 })
  }
}
