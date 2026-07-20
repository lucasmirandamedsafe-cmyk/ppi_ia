import { NextResponse } from 'next/server'
import { buildEducacaoPresentation } from '@/lib/presentationEducacaoTemplate'
import { aggregateEducacaoReport, type EducacaoReportData, type EducacaoApontamentos, type EducacaoCarta } from '@/lib/reportEducacaoData'

/* ═══════════════════════════════════════════════════════════════════════════
   /api/gerar-pptx-educacao — gera o .pptx do RELATÓRIO DE EDUCAÇÃO.

   GET  → agrega os dados do recorte e devolve o arquivo .pptx.
   POST → recebe apontamentos ESTRUTURADOS editados pelo usuário, reagrega os
          dados e sobrepõe apenas os textos editados não-vazios. Body:
            { apontamentos: Partial<EducacaoApontamentos> }
          (NÃO recebe html — o Dashboard envia apontamentos estruturados.)
   ═══════════════════════════════════════════════════════════════════════════ */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const slug = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'piaui'

function pptxResponse(data: EducacaoReportData, buf: Buffer): Response {
  const fname = `relatorio-educacao-${slug(data.escopo === 'estadual' ? 'piaui' : data.municipio)}.pptx`
  return new Response(buf as unknown as BodyInit, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'Content-Disposition': `attachment; filename="${fname}"`,
      'Cache-Control': 'no-store',
    },
  })
}

export async function GET(req: Request) {
  try {
    const data = await aggregateEducacaoReport(req)
    const pres = buildEducacaoPresentation(data)
    const buf = (await pres.write({ outputType: 'nodebuffer' })) as Buffer
    return pptxResponse(data, buf)
  } catch (err) {
    console.error('[/api/gerar-pptx-educacao GET]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao gerar apresentação' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      apontamentos?: Partial<EducacaoApontamentos>
      carta?: Partial<EducacaoCarta>
    }
    /* agrega os dados base e sobrepõe SOMENTE os textos editados não-vazios */
    const data = await aggregateEducacaoReport(req)
    const edits = body.apontamentos ?? {}
    const apontamentos: EducacaoApontamentos = { ...data.apontamentos }
    ;(Object.keys(apontamentos) as (keyof EducacaoApontamentos)[]).forEach((k) => {
      const v = edits[k]
      if (typeof v === 'string' && v.trim()) apontamentos[k] = v
    })
    const ce = body.carta
    const carta: EducacaoCarta = ce
      ? {
          bullets: Array.isArray(ce.bullets) && ce.bullets.some(b => b && b.trim())
            ? ce.bullets.map(b => (b ?? '').trim()).filter(Boolean)
            : data.carta.bullets,
          insights: Array.isArray(ce.insights) && ce.insights.length
            ? ce.insights.map(i => ({ titulo: (i?.titulo ?? '').trim(), texto: (i?.texto ?? '').trim() })).filter(i => i.titulo || i.texto)
            : data.carta.insights,
        }
      : data.carta
    const merged: EducacaoReportData = { ...data, apontamentos, carta }
    const pres = buildEducacaoPresentation(merged)
    const buf = (await pres.write({ outputType: 'nodebuffer' })) as Buffer
    return pptxResponse(merged, buf)
  } catch (err) {
    console.error('[/api/gerar-pptx-educacao POST]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao gerar apresentação' }, { status: 500 })
  }
}
