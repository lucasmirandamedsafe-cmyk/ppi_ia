import { NextResponse } from 'next/server'
import { buildReportHtml } from '@/lib/reportTemplate'
import { aggregateReport } from '@/lib/reportData'

// Relatório agrega ~16 endpoints internos + IA — precisa de tempo e runtime Node.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: Request) {
  try {
    const { data, narrative, municipio, escopo } = await aggregateReport(req)
    const html = buildReportHtml(data, narrative)
    return NextResponse.json({ html, municipio, escopo })
  } catch (err) {
    console.error('[/api/gerar-relatorio]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao gerar relatório' }, { status: 500 })
  }
}
