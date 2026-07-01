import { NextResponse } from 'next/server'
import { buildMortalidadeMaternaReportHtml } from '@/lib/reportTemplate'
import { aggregateMortalidadeMaterna } from '@/lib/reportData'

// Relatório focado em mortalidade materna: agregação leve (sem IA), runtime Node.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function GET(req: Request) {
  try {
    const data = await aggregateMortalidadeMaterna(req)
    const html = buildMortalidadeMaternaReportHtml(data)
    return NextResponse.json({ html, municipio: data.municipio, escopo: data.escopo })
  } catch (err) {
    console.error('[/api/gerar-relatorio-materna]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao gerar relatório' }, { status: 500 })
  }
}
