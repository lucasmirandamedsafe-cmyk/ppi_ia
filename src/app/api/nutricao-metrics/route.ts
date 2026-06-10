import { NextResponse } from 'next/server'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, cityFilter, type LocationFilter } from '@/lib/locationFilter'

/**
 * Lógica fiel ao modelo semântico do BI (Medsafe - Primeira Infância):
 *
 * Base (USUARIOS_TEM_MEDIDAS / "avaliadas"):
 *   - perfil_id IN (5, 9)  → Infância + Membro familiar
 *   - end_cidade_id <> 283 → exclui cidade Treinamento
 *   - sexo e nome preenchidos
 *   - 0–6 anos
 *   - tem ao menos 1 medida registrada
 *
 * Classificação por métrica (colunas score_*_nome do BI):
 * usa a ÚLTIMA medida registrada por criança por métrica, cruza com z_score
 * (sexo + meses) e classifica em faixas. Quando não há medida válida (ou idade
 * fora da faixa de referência → z_score sem linha) → "Sem dados".
 *
 *   PESO      (-3 Muito Baixo Peso | -2 Baixo Peso | -1..1 Normal | 2..3 Peso Elevado)
 *   ESTATURA  (-3 Muito Baixa | -2 Baixa | -1..2 Normal | 3 Z-Score 3)
 *   IMC       (-3 Magreza Acentuada | -2 Magreza | -1..1 Normal | 2 Sobrepeso | 3 Obesidade)
 *   CEFÁLICO  (<=-2 Microcefalia | -1..2 Normal | 3 Macrocefalia)  — ref. até 60 meses
 *   BRAQUIAL  (<=-2 Perímetro Baixo | -1..3 Normal)                — ref. 3 a 60 meses
 *
 * "Fora do normal" = faixas baixas (desnutrição) + faixas altas (excesso).
 */

const SEXO = `IF(u.sexo IN ('M','Masculino'), 'masculino', 'feminino')`

const ULT = (campo: string) =>
  `(SELECT id FROM medidas WHERE usuario_id = u.id AND ${campo} IS NOT NULL AND excluido = 0
    ORDER BY data_registro DESC LIMIT 1)`

/* Uma linha por criança avaliada, com a classificação de cada métrica. */
const sqlPerchild = (loc: LocationFilter) => `
  SELECT
    ${SEXO}                                                       AS sexo,
    TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE())             AS idade,

    CASE
      WHEN mp.peso IS NULL OR zp.\`class-2\` IS NULL THEN 'Sem dados'
      WHEN mp.peso < zp.\`class-3\`                   THEN 'Muito Baixo Peso'
      WHEN mp.peso < zp.\`class-2\`                   THEN 'Baixo Peso'
      WHEN mp.peso < zp.\`class2\`                    THEN 'Normal'
      ELSE 'Peso Elevado'
    END AS peso_b,

    mp.data_registro AS peso_data,

    CASE
      WHEN ma.altura IS NULL OR za.\`class-2\` IS NULL THEN 'Sem dados'
      WHEN ma.altura < za.\`class-3\`                  THEN 'Estatura Muito Baixa'
      WHEN ma.altura < za.\`class-2\`                  THEN 'Estatura Baixa'
      WHEN ma.altura < za.\`class3\`                   THEN 'Normal'
      ELSE 'Estatura Z-Score 3'
    END AS est_b,

    ma.data_registro AS est_data,

    CASE
      WHEN mi.imc IS NULL OR zi.\`class-2\` IS NULL THEN 'Sem dados'
      WHEN mi.imc < zi.\`class-3\`                  THEN 'Magreza Acentuada'
      WHEN mi.imc < zi.\`class-2\`                  THEN 'Magreza'
      WHEN mi.imc < zi.\`class2\`                   THEN 'Normal'
      WHEN mi.imc < zi.\`class3\`                   THEN 'Sobrepeso'
      ELSE 'Obesidade'
    END AS imc_b,

    CASE
      WHEN mc.perimetro_cefalico IS NULL OR zc.\`class-2\` IS NULL THEN 'Sem dados'
      WHEN mc.perimetro_cefalico < zc.\`class-2\`                  THEN 'Microcefalia'
      WHEN mc.perimetro_cefalico < zc.\`class3\`                   THEN 'Normal'
      ELSE 'Macrocefalia'
    END AS cef_b,

    mc.data_registro AS cef_data,

    CASE
      WHEN mb.perimetro_braco IS NULL OR zb.\`class-2\` IS NULL THEN 'Sem dados'
      WHEN mb.perimetro_braco < zb.\`class-2\`                  THEN 'Perímetro Baixo'
      ELSE 'Normal'
    END AS bra_b,

    mb.data_registro AS bra_data

  FROM usuario u
  JOIN end_bairro b ON b.id = u.end_bairro_id

  LEFT JOIN medidas mp ON mp.id = ${ULT('peso')}
  LEFT JOIN medidas ma ON ma.id = ${ULT('altura')}
  LEFT JOIN medidas mi ON mi.id = ${ULT('imc')}
  LEFT JOIN medidas mc ON mc.id = ${ULT('perimetro_cefalico')}
  LEFT JOIN medidas mb ON mb.id = ${ULT('perimetro_braco')}

  LEFT JOIN z_score zp ON zp.tipo = 'peso'          AND zp.meses = mp.idade_meses AND zp.sexo = ${SEXO}
  LEFT JOIN z_score za ON za.tipo = 'estatura'       AND za.meses = ma.idade_meses AND za.sexo = ${SEXO}
  LEFT JOIN z_score zi ON zi.tipo = 'imc'            AND zi.meses = mi.idade_meses AND zi.sexo = ${SEXO}
  LEFT JOIN z_score zc ON zc.tipo = 'per. cefálico'  AND zc.meses = mc.idade_meses AND zc.sexo = ${SEXO}
  LEFT JOIN z_score zb ON zb.tipo = 'cir. braço'     AND zb.meses = mb.idade_meses AND zb.sexo = ${SEXO}

  WHERE u.excluido = 0
    AND u.perfil_id IN (5, 9)
    AND b.end_cidade_id <> 283
    ${cityFilter(loc, 'b.end_cidade_id')}
    AND u.sexo IS NOT NULL AND u.sexo <> ''
    AND u.nome IS NOT NULL AND u.nome <> ''
    AND u.data_nascimento IS NOT NULL
    AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 0 AND 6
    AND EXISTS (SELECT 1 FROM medidas m WHERE m.usuario_id = u.id AND m.excluido = 0)
`

/* ── Metadados por métrica: ordem dos buckets na distribuição + quais buckets
 *   contam como "baixo" (desnutrição) e "alto" (excesso) ─────────────────── */
type MetricKey = 'peso' | 'estatura' | 'imc' | 'cefalico' | 'braquial'

const METRIC_DEF: Record<MetricKey, { col: keyof PerChild; order: string[]; low: string[]; high: string[] }> = {
  peso: {
    col: 'peso_b',
    order: ['Sem dados', 'Muito Baixo Peso', 'Baixo Peso', 'Normal', 'Peso Elevado'],
    low:  ['Muito Baixo Peso', 'Baixo Peso'],
    high: ['Peso Elevado'],
  },
  estatura: {
    col: 'est_b',
    order: ['Sem dados', 'Estatura Muito Baixa', 'Estatura Baixa', 'Normal', 'Estatura Z-Score 3'],
    low:  ['Estatura Muito Baixa', 'Estatura Baixa'],
    high: ['Estatura Z-Score 3'],
  },
  imc: {
    col: 'imc_b',
    order: ['Sem dados', 'Magreza Acentuada', 'Magreza', 'Normal', 'Sobrepeso', 'Obesidade'],
    low:  ['Magreza Acentuada', 'Magreza'],
    high: ['Sobrepeso', 'Obesidade'],
  },
  cefalico: {
    col: 'cef_b',
    order: ['Sem dados', 'Microcefalia', 'Normal', 'Macrocefalia'],
    low:  ['Microcefalia'],
    high: ['Macrocefalia'],
  },
  braquial: {
    col: 'bra_b',
    order: ['Sem dados', 'Perímetro Baixo', 'Normal'],
    low:  ['Perímetro Baixo'],
    high: [],
  },
}

interface PerChild {
  sexo: 'masculino' | 'feminino'
  idade: number
  peso_b: string; est_b: string; imc_b: string; cef_b: string; bra_b: string
  peso_data: string | null
  est_data: string | null
  cef_data: string | null
  bra_data: string | null
}

const round2 = (n: number) => Math.round(n * 100) / 100

function buildMetric(rows: PerChild[], def: typeof METRIC_DEF[MetricKey], dateCol?: keyof PerChild) {
  const avaliadas = rows.length
  const cutoff = new Date(); cutoff.setMonth(cutoff.getMonth() - 6)

  // distribuição por bucket
  const counts: Record<string, number> = {}
  const counts12m: Record<string, number> = {}
  const countsMais12m: Record<string, number> = {}
  for (const b of def.order) { counts[b] = 0; counts12m[b] = 0; countsMais12m[b] = 0 }
  for (const r of rows) {
    const v = r[def.col] as string
    counts[v] = (counts[v] ?? 0) + 1
    if (dateCol) {
      const raw = r[dateCol] as string | null
      const d = raw ? new Date(raw) : null
      if (d && !isNaN(d.getTime())) {
        if (d >= cutoff) counts12m[v] = (counts12m[v] ?? 0) + 1
        else countsMais12m[v] = (countsMais12m[v] ?? 0) + 1
      }
    }
  }
  const dist = def.order.map(bucket => ({
    bucket,
    value: counts[bucket] ?? 0,
    pct:   avaliadas > 0 ? round2(((counts[bucket] ?? 0) / avaliadas) * 100) : 0,
    n12m:  counts12m[bucket] ?? 0,
    nMais12m: countsMais12m[bucket] ?? 0,
  }))

  const isLow  = (v: string) => def.low.includes(v)
  const isHigh = (v: string) => def.high.includes(v)

  // por sexo
  const sexoAgg: Record<'masculino' | 'feminino', { low: number; high: number; total: number }> = {
    masculino: { low: 0, high: 0, total: 0 },
    feminino:  { low: 0, high: 0, total: 0 },
  }
  // por idade (0-6)
  const idadeAgg = new Map<number, { low: number; high: number; total: number }>()

  for (const r of rows) {
    const v = r[def.col] as string
    const s = sexoAgg[r.sexo]
    if (s) { s.total++; if (isLow(v)) s.low++; else if (isHigh(v)) s.high++ }

    let ia = idadeAgg.get(r.idade)
    if (!ia) { ia = { low: 0, high: 0, total: 0 }; idadeAgg.set(r.idade, ia) }
    ia.total++; if (isLow(v)) ia.low++; else if (isHigh(v)) ia.high++
  }

  const sexoOut = (['masculino', 'feminino'] as const).map(k => {
    const a = sexoAgg[k]
    return {
      sexo:    k,
      low:     a.low,
      high:    a.high,
      total:   a.total,
      pctLow:  a.total > 0 ? round2((a.low  / a.total) * 100) : 0,
      pctHigh: a.total > 0 ? round2((a.high / a.total) * 100) : 0,
    }
  })

  const idadeOut = [...idadeAgg.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([idade, a]) => ({
      idade,
      low:     a.low,
      high:    a.high,
      total:   a.total,
      pctLow:  a.total > 0 ? round2((a.low  / a.total) * 100) : 0,
      pctHigh: a.total > 0 ? round2((a.high / a.total) * 100) : 0,
    }))

  const foraNormal = rows.reduce((s, r) => s + (isLow(r[def.col] as string) || isHigh(r[def.col] as string) ? 1 : 0), 0)

  return {
    dist,
    sexo: sexoOut,
    idade: idadeOut,
    foraNormal,
    pctForaNormal: avaliadas > 0 ? round2((foraNormal / avaliadas) * 100) : 0,
  }
}

export async function GET(req: Request) {
  try {
    const loc = parseLocation(req)
    const rows = await queryMySQL<PerChild>(sqlPerchild(loc))
    const avaliadas = rows.length

    const metrics = {
      peso:     buildMetric(rows, METRIC_DEF.peso, 'peso_data'),
      estatura: buildMetric(rows, METRIC_DEF.estatura, 'est_data'),
      imc:      buildMetric(rows, METRIC_DEF.imc),
      cefalico: buildMetric(rows, METRIC_DEF.cefalico, 'cef_data'),
      braquial: buildMetric(rows, METRIC_DEF.braquial, 'bra_data'),
    }

    return NextResponse.json({
      avaliadas,
      metrics,
      // KPIs (compatibilidade com a faixa de cards existente)
      peso:     metrics.peso.foraNormal,     pctPeso:     metrics.peso.pctForaNormal,
      estatura: metrics.estatura.foraNormal, pctEstatura: metrics.estatura.pctForaNormal,
      imc:      metrics.imc.foraNormal,       pctImc:      metrics.imc.pctForaNormal,
      cefalico: metrics.cefalico.foraNormal,  pctCefalico: metrics.cefalico.pctForaNormal,
      braquial: metrics.braquial.foraNormal,  pctBraquial: metrics.braquial.pctForaNormal,
    })
  } catch (err) {
    console.error('[/api/nutricao-metrics]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
