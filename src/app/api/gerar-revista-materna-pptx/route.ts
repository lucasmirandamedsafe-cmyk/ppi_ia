import { NextResponse } from 'next/server'
import { buildRevistaMaternaPresentation } from '@/lib/presentationTemplate'

// Apresentação .pptx da Revista Alerta 2026 (conteúdo curado, sem DB/IA).
// Dados vêm do PDF "Revista Alerta 2026"; o design reaproveita o template PPTX.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET() {
  try {
    const pres = buildRevistaMaternaPresentation()
    const buf = (await pres.write({ outputType: 'nodebuffer' })) as Buffer
    const fname = 'apresentacao-alerta-2026-mortalidade-materna.pptx'

    return new Response(buf as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'Content-Disposition': `attachment; filename="${fname}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    console.error('[/api/gerar-revista-materna-pptx]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao gerar apresentação' }, { status: 500 })
  }
}
