import { NextResponse } from 'next/server'
import { buildEducacaoReportHtml } from '@/lib/reportEducacaoTemplate'
import { aggregateEducacaoReport } from '@/lib/reportEducacaoData'
import type { EducacaoApontamentos, EducacaoCarta } from '@/lib/reportEducacaoData'

// Agrega os endpoints de educação + gera os apontamentos por IA: runtime Node e tempo extra.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** GET /api/gerar-relatorio-educacao?cidade=... → { html, municipio, escopo } */
export async function GET(req: Request) {
  try {
    const data = await aggregateEducacaoReport(req)
    const html = buildEducacaoReportHtml(data)
    return NextResponse.json({ html, municipio: data.municipio, escopo: data.escopo })
  } catch (err) {
    console.error('[/api/gerar-relatorio-educacao GET]', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao gerar relatório de educação' },
      { status: 500 },
    )
  }
}

/**
 * POST /api/gerar-relatorio-educacao?cidade=...
 * Body: { apontamentos: { criancas?, matricula?, frequencia?, avaliacoes?, ppaic? } }
 *
 * Re-renderiza o relatório com os apontamentos editados pelo usuário. Os dados são
 * reagregados (a query é a fonte da verdade dos números); só o texto vem do cliente.
 * Chaves ausentes ou vazias mantêm o texto original gerado na agregação.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      apontamentos?: Partial<EducacaoApontamentos>
      carta?: Partial<EducacaoCarta>
    }
    const data = await aggregateEducacaoReport(req)
    const html = buildEducacaoReportHtml({
      ...data,
      apontamentos: mergeApontamentos(data.apontamentos, body.apontamentos),
      carta: mergeCarta(data.carta, body.carta),
    })
    return NextResponse.json({ html, municipio: data.municipio, escopo: data.escopo })
  } catch (err) {
    console.error('[/api/gerar-relatorio-educacao POST]', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao regerar relatório de educação' },
      { status: 500 },
    )
  }
}

/** Sobrepõe apenas as chaves que o usuário de fato editou (não vazias). */
function mergeApontamentos(
  base: EducacaoApontamentos,
  edits?: Partial<EducacaoApontamentos>,
): EducacaoApontamentos {
  if (!edits) return base
  const out = { ...base }
  for (const k of ['criancas', 'matricula', 'frequencia', 'avaliacoes', 'ppaic'] as const) {
    const v = edits[k]
    if (typeof v === 'string' && v.trim()) out[k] = v.trim()
  }
  return out
}

/** Sobrepõe a carta (bullets/insights) quando o usuário editou; senão mantém a original. */
function mergeCarta(base: EducacaoCarta, edits?: Partial<EducacaoCarta>): EducacaoCarta {
  if (!edits) return base
  const bullets = Array.isArray(edits.bullets) && edits.bullets.some(b => b && b.trim())
    ? edits.bullets.map(b => (b ?? '').trim()).filter(Boolean)
    : base.bullets
  const insights = Array.isArray(edits.insights) && edits.insights.length
    ? edits.insights
        .map(i => ({ titulo: (i?.titulo ?? '').trim(), texto: (i?.texto ?? '').trim() }))
        .filter(i => i.titulo || i.texto)
    : base.insights
  return { bullets, insights }
}
