import { NextResponse } from 'next/server'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, cityFilter, hasFilter, type LocationFilter } from '@/lib/locationFilter'

/**
 * Métricas de FREQUÊNCIA escolar (crianças da rede pública PPI).
 *
 * Base: escola_aluno_has_aula (eaha) — 1 linha por aluno/aula, coluna `frequencia`
 * (1 = presença) e `excluido`. Espelha a medida de frequência do dashboard BI:
 *   frequência% = SUM(frequencia = 1) / COUNT(*)   (registros com excluido <> 1)
 *
 * Cadeia de joins (validada — cobre 100% das linhas de eaha):
 *   eaha → escola_turma_has_aluno (etha)         eaha.escola_turma_has_aluno_id = etha.id
 *        → escola_turma (et)                      etha.escola_turma_id = et.id
 *        → escola_serie_vinculada (esv)           et.escola_serie_vinculada_id = esv.id
 *        → escola_serie (es)                      esv.escola_serie_id = es.id      (nome da SÉRIE)
 *        → unidade_saude (us)                     esv.unidade_saude_id = us.id     (nome da ESCOLA/UNIDADE)
 *   Data da aula: eaha.escola_aula_id → escola_aula.data (data_aula está vazia no banco).
 *
 * Filtro território/cidade: mesmo critério das demais queries de educação —
 * pela RESIDÊNCIA da criança (usuario → end_bairro → end_cidade), via
 * etha → usuario_has_unidade_saude → usuario → end_bairro (b.end_cidade_id).
 *
 * DOIS recortes (como no BI):
 *   (a) POR SÉRIE/UNIDADE  → unidade + série: matriculadas, alunos com freq, registros, freq%
 *   (b) POR TRIMESTRE      → trimestre do ANO LETIVO CORRENTE (YEAR(data)=YEAR(CURDATE())),
 *       filtro necessário porque há datas sujas (anos 20, 226, 2202…) residuais no banco.
 */

/* fragmento de join residência (só quando há filtro) */
const resJoin = (loc: LocationFilter) => hasFilter(loc) ? `
  JOIN usuario_has_unidade_saude uhu ON uhu.id = etha.usuario_has_unidade_saude_id
  JOIN usuario u ON u.id = uhu.usuario_id
  JOIN end_bairro b ON b.id = u.end_bairro_id` : ''

/* ── Frequência geral (headline) — espelha sqlFreq de educacao-metrics ─────── */
const sqlGeral = (loc: LocationFilter) => `
  SELECT
    SUM(CASE WHEN eaha.frequencia = 1 THEN 1 ELSE 0 END) AS presencas,
    COUNT(*)                                             AS total_aulas
  FROM escola_aluno_has_aula eaha
  JOIN escola_turma_has_aluno etha ON etha.id = eaha.escola_turma_has_aluno_id
  ${resJoin(loc)}
  WHERE eaha.excluido <> 1
    ${cityFilter(loc, 'b.end_cidade_id')}
`

/* ── Frequência por SÉRIE/UNIDADE ──────────────────────────────────────────── */
const sqlPorSerie = (loc: LocationFilter) => `
  SELECT
    us.nome AS unidade,
    es.nome AS serie,
    COUNT(DISTINCT etha.id)                                            AS matriculadas,
    COUNT(DISTINCT CASE WHEN eaha.frequencia = 1 THEN etha.id END)     AS alunos_com_freq,
    COUNT(*)                                                           AS registros,
    SUM(CASE WHEN eaha.frequencia = 1 THEN 1 ELSE 0 END)               AS presencas
  FROM escola_aluno_has_aula eaha
  JOIN escola_turma_has_aluno etha ON etha.id = eaha.escola_turma_has_aluno_id
  JOIN escola_turma et             ON et.id  = etha.escola_turma_id
  JOIN escola_serie_vinculada esv  ON esv.id = et.escola_serie_vinculada_id
  JOIN escola_serie es             ON es.id  = esv.escola_serie_id
  JOIN unidade_saude us            ON us.id  = esv.unidade_saude_id
  ${resJoin(loc)}
  WHERE eaha.excluido <> 1
    ${cityFilter(loc, 'b.end_cidade_id')}
  GROUP BY us.nome, es.nome
  ORDER BY registros DESC
`

/* ── Frequência por UNIDADE DE ENSINO (agregado da escola, sem série) ──────── */
const sqlPorUnidade = (loc: LocationFilter) => `
  SELECT
    us.nome AS unidade,
    COUNT(DISTINCT etha.id)                                            AS matriculadas,
    COUNT(DISTINCT CASE WHEN eaha.frequencia = 1 THEN etha.id END)     AS alunos_com_freq,
    COUNT(*)                                                           AS registros,
    SUM(CASE WHEN eaha.frequencia = 1 THEN 1 ELSE 0 END)               AS presencas
  FROM escola_aluno_has_aula eaha
  JOIN escola_turma_has_aluno etha ON etha.id = eaha.escola_turma_has_aluno_id
  JOIN escola_turma et             ON et.id  = etha.escola_turma_id
  JOIN escola_serie_vinculada esv  ON esv.id = et.escola_serie_vinculada_id
  JOIN unidade_saude us            ON us.id  = esv.unidade_saude_id
  ${resJoin(loc)}
  WHERE eaha.excluido <> 1
    ${cityFilter(loc, 'b.end_cidade_id')}
  GROUP BY us.nome
  ORDER BY registros DESC
`

/* ── Frequência por TRIMESTRE (ano letivo corrente) ────────────────────────── */
const sqlPorTrimestre = (loc: LocationFilter) => `
  SELECT
    QUARTER(ea.data) AS trimestre,
    YEAR(ea.data)    AS ano,
    COUNT(*)                                             AS registros,
    SUM(CASE WHEN eaha.frequencia = 1 THEN 1 ELSE 0 END) AS presencas
  FROM escola_aluno_has_aula eaha
  JOIN escola_aula ea              ON ea.id   = eaha.escola_aula_id
  JOIN escola_turma_has_aluno etha ON etha.id = eaha.escola_turma_has_aluno_id
  ${resJoin(loc)}
  WHERE eaha.excluido <> 1
    AND ea.data IS NOT NULL
    AND YEAR(ea.data) = YEAR(CURDATE())
    ${cityFilter(loc, 'b.end_cidade_id')}
  GROUP BY ano, trimestre
  ORDER BY ano, trimestre
`

const TRIMESTRE_LABEL: Record<number, string> = {
  1: '1º Trimestre', 2: '2º Trimestre', 3: '3º Trimestre', 4: '4º Trimestre',
}

export async function GET(req: Request) {
  try {
    const loc = parseLocation(req)
    const [geralRows, serieRows, unidadeRows, trimRows] = await Promise.all([
      queryMySQL<{ presencas: number; total_aulas: number }>(sqlGeral(loc)),
      queryMySQL<{ unidade: string; serie: string; matriculadas: number; alunos_com_freq: number; registros: number; presencas: number }>(sqlPorSerie(loc)),
      queryMySQL<{ unidade: string; matriculadas: number; alunos_com_freq: number; registros: number; presencas: number }>(sqlPorUnidade(loc)),
      queryMySQL<{ trimestre: number; ano: number; registros: number; presencas: number }>(sqlPorTrimestre(loc)),
    ])

    const pct = (n: number, d: number) => d > 0 ? Math.round((n / d) * 10000) / 100 : 0

    const geralPct = pct(Number(geralRows[0]?.presencas ?? 0), Number(geralRows[0]?.total_aulas ?? 0))

    const porSerie = serieRows.map(r => {
      const registros = Number(r.registros)
      return {
        unidade: String(r.unidade ?? '').trim(),
        serie: String(r.serie ?? '').trim(),
        matriculadas: Number(r.matriculadas),
        alunosComFreq: Number(r.alunos_com_freq),
        registros,
        freqPct: pct(Number(r.presencas), registros),
      }
    })

    const porUnidade = unidadeRows.map(r => {
      const registros = Number(r.registros)
      return {
        unidade: String(r.unidade ?? '').trim(),
        matriculadas: Number(r.matriculadas),
        alunosComFreq: Number(r.alunos_com_freq),
        registros,
        freqPct: pct(Number(r.presencas), registros),
      }
    })

    const porTrimestre = trimRows.map(r => {
      const registros = Number(r.registros)
      return {
        trimestre: TRIMESTRE_LABEL[Number(r.trimestre)] ?? `${r.trimestre}º Trimestre`,
        ano: Number(r.ano),
        freqPct: pct(Number(r.presencas), registros),
        registros,
      }
    })

    return NextResponse.json({ geralPct, porSerie, porUnidade, porTrimestre })
  } catch (err) {
    console.error('[/api/educacao-frequencia-metrics]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
