import { NextResponse } from 'next/server'
import { buildPresentation, type Recomendacoes } from '@/lib/presentationTemplate'
import { aggregateReport, gerarRecomendacoes } from '@/lib/reportData'

// Agrega ~16 endpoints internos + IA e monta o .pptx — runtime Node e tempo.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const slug = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'piaui'

export async function GET(req: Request) {
  try {
    const { data, narrative, municipio } = await aggregateReport(req)

    // topicos=mortalidade-materna,cobertura-vacinal → filtra os slides gerados
    const { searchParams } = new URL(req.url)
    const topicos = (searchParams.get('topicos') ?? '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)

    // recomendacoes=true → IA analisa os tópicos selecionados e sugere condutas
    let recomendacoes: Recomendacoes | undefined
    if (searchParams.get('recomendacoes') === 'true') {
      recomendacoes = await gerarRecomendacoes(data, topicos, municipio)
    }

    const pres = buildPresentation(data, narrative, topicos, recomendacoes)

    // pptxgenjs devolve um Buffer Node quando outputType = 'nodebuffer'
    const buf = (await pres.write({ outputType: 'nodebuffer' })) as Buffer
    const fname = `apresentacao-primeira-infancia-${slug(municipio)}.pptx`

    return new Response(buf as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'Content-Disposition': `attachment; filename="${fname}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    console.error('[/api/gerar-pptx]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao gerar apresentação' }, { status: 500 })
  }
}
