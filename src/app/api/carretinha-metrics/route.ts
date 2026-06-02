import { NextResponse } from 'next/server'
import { executeQuery } from '@/lib/postgres'

// Resolve cidade name → cd_ibge filter clause for tbmvcarretinha
function cidadeFilter(cidade?: string) {
  if (!cidade) return ''
  const safe = cidade.replace(/'/g, "''")
  return `
    AND t.cd_ibge::bigint = (
      SELECT DISTINCT "localidade (uid)"
      FROM tb_fat_gov_nascidos_vivos
      WHERE "localidade (nome)" = '${safe}'
      LIMIT 1
    )
  `
}

function sqlTotal(cidade?: string) {
  return `SELECT COUNT(*) AS total FROM tbmvcarretinha t WHERE 1=1 ${cidadeFilter(cidade)}`
}

function sqlPorCarretinha(cidade?: string) {
  return `
    SELECT ds_ori_ate AS carretinha, COUNT(*) AS total
    FROM tbmvcarretinha t
    WHERE ds_ori_ate IS NOT NULL ${cidadeFilter(cidade)}
    GROUP BY ds_ori_ate
    ORDER BY total DESC
  `
}

function sqlPorCidade(cidade?: string) {
  return `
    SELECT nv."localidade (nome)" AS cidade, COUNT(*) AS total
    FROM tbmvcarretinha t
    JOIN (
      SELECT DISTINCT "localidade (uid)", "localidade (nome)"
      FROM tb_fat_gov_nascidos_vivos
    ) nv ON nv."localidade (uid)" = t.cd_ibge::bigint
    WHERE nv."localidade (nome)" IS NOT NULL ${cidadeFilter(cidade)}
    GROUP BY nv."localidade (nome)"
    ORDER BY total DESC
    LIMIT 20
  `
}

function sqlPorZona(cidade?: string) {
  return `
    SELECT zona_moradia AS zona, COUNT(*) AS total
    FROM tbmvcarretinha t
    WHERE zona_moradia IS NOT NULL ${cidadeFilter(cidade)}
    GROUP BY zona_moradia
    ORDER BY total DESC
  `
}

function sqlPorSexo(cidade?: string) {
  return `
    SELECT sexo, COUNT(*) AS total
    FROM tbmvcarretinha t
    WHERE sexo IS NOT NULL AND sexo <> '' ${cidadeFilter(cidade)}
    GROUP BY sexo
    ORDER BY total DESC
  `
}

function sqlPorCor(cidade?: string) {
  return `
    SELECT cor, COUNT(*) AS total
    FROM tbmvcarretinha t
    WHERE cor IS NOT NULL AND cor <> '' ${cidadeFilter(cidade)}
    GROUP BY cor
    ORDER BY total DESC
  `
}

function sqlPorEspecialidade(cidade?: string) {
  return `
    SELECT ds_especialid AS especialidade, COUNT(*) AS total
    FROM tbmvcarretinha t
    WHERE ds_especialid IS NOT NULL AND ds_especialid <> '' ${cidadeFilter(cidade)}
    GROUP BY ds_especialid
    ORDER BY total DESC
    LIMIT 15
  `
}

function sqlOculos(cidade?: string) {
  return `
    SELECT
      SUM(CASE WHEN sn_prescricao_oculos = 'S' THEN 1 ELSE 0 END) AS com_oculos,
      COUNT(*) AS total_oftalmologia
    FROM tbmvcarretinha t
    WHERE ds_especialid = 'OFTALMOLOGIA' ${cidadeFilter(cidade)}
  `
}

function sqlPorIdade(cidade?: string) {
  return `
    SELECT faixa, COUNT(*) AS total, MIN(idade) AS ordem
    FROM (
      SELECT
        EXTRACT(YEAR FROM AGE(TO_DATE(data_nascimento, 'DD/MM/YYYY')))::int AS idade,
        CASE
          WHEN EXTRACT(YEAR FROM AGE(TO_DATE(data_nascimento, 'DD/MM/YYYY')))::int = 0             THEN '0 anos'
          WHEN EXTRACT(YEAR FROM AGE(TO_DATE(data_nascimento, 'DD/MM/YYYY')))::int BETWEEN 1 AND 2 THEN '1-2 anos'
          WHEN EXTRACT(YEAR FROM AGE(TO_DATE(data_nascimento, 'DD/MM/YYYY')))::int BETWEEN 3 AND 4 THEN '3-4 anos'
          WHEN EXTRACT(YEAR FROM AGE(TO_DATE(data_nascimento, 'DD/MM/YYYY')))::int BETWEEN 5 AND 6 THEN '5-6 anos'
          WHEN EXTRACT(YEAR FROM AGE(TO_DATE(data_nascimento, 'DD/MM/YYYY')))::int BETWEEN 7 AND 8 THEN '7-8 anos'
          ELSE '9+ anos'
        END AS faixa
      FROM tbmvcarretinha t
      WHERE data_nascimento IS NOT NULL
        AND data_nascimento ~ '^\\d{2}/\\d{2}/\\d{4}$'
        ${cidadeFilter(cidade)}
    ) sub
    GROUP BY faixa
    ORDER BY MIN(idade)
  `
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const cidade = searchParams.get('cidade') ?? undefined
  try {
    const [
      totalRows,
      carretinhaRows,
      cidadeRows,
      zonaRows,
      sexoRows,
      corRows,
      especialidadeRows,
      oculosRows,
      idadeRows,
    ] = await Promise.all([
      executeQuery(sqlTotal(cidade)),
      executeQuery(sqlPorCarretinha(cidade)),
      executeQuery(sqlPorCidade(cidade)),
      executeQuery(sqlPorZona(cidade)),
      executeQuery(sqlPorSexo(cidade)),
      executeQuery(sqlPorCor(cidade)),
      executeQuery(sqlPorEspecialidade(cidade)),
      executeQuery(sqlOculos(cidade)),
      executeQuery(sqlPorIdade(cidade)),
    ])

    const total = Number((totalRows[0] as { total: unknown }).total ?? 0)
    const comOculos = Number((oculosRows[0] as { com_oculos: unknown }).com_oculos ?? 0)
    const totalOftalmologia = Number((oculosRows[0] as { total_oftalmologia: unknown }).total_oftalmologia ?? 0)
    const pctOculos = totalOftalmologia > 0 ? Math.round((comOculos / totalOftalmologia) * 10000) / 100 : 0

    const toList = (rows: Record<string, unknown>[], keyField: string) =>
      rows.map((r) => ({
        label: String(r[keyField] ?? ''),
        total: Number(r.total ?? 0),
        pct: total > 0 ? Math.round((Number(r.total ?? 0) / total) * 10000) / 100 : 0,
      }))

    return NextResponse.json({
      total,
      comOculos,
      totalOftalmologia,
      pctOculos,
      porCarretinha: toList(carretinhaRows as Record<string, unknown>[], 'carretinha'),
      porCidade: toList(cidadeRows as Record<string, unknown>[], 'cidade'),
      porZona: toList(zonaRows as Record<string, unknown>[], 'zona'),
      porSexo: toList(sexoRows as Record<string, unknown>[], 'sexo'),
      porCor: toList(corRows as Record<string, unknown>[], 'cor'),
      porEspecialidade: toList(especialidadeRows as Record<string, unknown>[], 'especialidade'),
      porIdade: toList(idadeRows as Record<string, unknown>[], 'faixa'),
    })
  } catch (err) {
    console.error('[/api/carretinha-metrics]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
