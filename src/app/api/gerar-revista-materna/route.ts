import { NextResponse } from 'next/server'
import { buildRevistaMaternaHtml } from '@/lib/reportTemplate'

// Revista técnico-editorial de mortalidade materna (conteúdo curado, sem DB/IA).
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const html = buildRevistaMaternaHtml()
    return NextResponse.json({ html })
  } catch (err) {
    console.error('[/api/gerar-revista-materna]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao gerar a revista' }, { status: 500 })
  }
}
