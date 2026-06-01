import { NextResponse } from 'next/server'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, cityFilter, type LocationFilter } from '@/lib/locationFilter'

/**
 * Filtro base gestantes (_GESTANTES do BI):
 *   excluido = 0 (usu_gestacao + usuario)
 *   end_cidade_id <> 283  — exclui cidade Treinamento
 *   nome NOT BLANK
 *   data_nascimento NOT NULL  (idade_anos NOT BLANK)
 *   TIMESTAMPDIFF(YEAR, ...) > 10  (idade_anos > 10)
 *   status = 'Em concepção'
 *   semanas_gestacao = FLOOR(DATEDIFF(CURDATE(), dum) / 7) BETWEEN 0 AND 42
 *
 * Faixas etárias (faixa_etaria_gestante do BI):
 *   <= 19  → adolescentes
 *   >= 35  → IMA (Idade Materna Avançada)
 *
 * Zona rural: b.nome = 'ZONA RURAL' (match exato, igual ao BI)
 *
 * Consultas >= 7 (GESTANTES_7_CONSULTAS do BI)
 *
 * Risco: lógica do analise_aplicacao com analise_id 36/37/38
 */

const BASE_JOIN = `
  FROM usu_gestacao ug
  JOIN usuario_has_unidade_saude uhu ON ug.usuario_has_unidade_saude_id = uhu.id
  JOIN usuario u ON uhu.usuario_id = u.id
  JOIN end_bairro b ON b.id = u.end_bairro_id
`

const baseWhere = (loc: LocationFilter) => `
  WHERE ug.excluido = 0
    AND u.excluido = 0
    AND b.end_cidade_id <> 283
    ${cityFilter(loc, 'b.end_cidade_id')}
    AND u.nome IS NOT NULL AND u.nome <> ''
    AND u.data_nascimento IS NOT NULL
    AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) > 10
    AND ug.status = 'Em concepção'
    AND FLOOR(DATEDIFF(CURDATE(), ug.data_ultima_menstruacao) / 7) BETWEEN 0 AND 42
`

/* ── KPIs gerais ─────────────────────────────────────────────────────────── */
const sqlGeral = (loc: LocationFilter) => `
  SELECT
    COUNT(DISTINCT ug.usuario_has_unidade_saude_id)                                          AS total,
    SUM(CASE WHEN b.nome = 'ZONA RURAL' THEN 1 ELSE 0 END)                                   AS zona_rural,
    SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) <= 19 THEN 1 ELSE 0 END) AS adolescentes,
    SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) >= 35 THEN 1 ELSE 0 END) AS ima
  ${BASE_JOIN}
  ${baseWhere(loc)}
`

/* ── Mais de 6 consultas (>= 7 conforme GESTANTES_7_CONSULTAS do BI)
 *   Fonte: timeline_resposta → timeline_aplicada com nome "Xª Consulta gestacional"
 *   Pega o MAX do número extraído antes do "ª" por gestação ─────────────── */
const sqlMais6 = (loc: LocationFilter) => `
  SELECT COUNT(DISTINCT ug.usuario_has_unidade_saude_id) AS mais_6_consultas
  ${BASE_JOIN}
  ${baseWhere(loc)}
    AND (
      SELECT MAX(CAST(SUBSTRING_INDEX(ta.nome, 'ª', 1) AS UNSIGNED))
      FROM timeline_resposta tr
      JOIN timeline_aplicada ta ON ta.id = tr.timeline_aplicada_id
      WHERE tr.usu_gestacao_id = ug.id
        AND tr.excluido = 0
        AND ta.nome LIKE '%Consulta gestacional%'
    ) >= 7
`

/* ── Gestantes por Trimestre ─────────────────────────────────────────────── */
const sqlTrimestre = (loc: LocationFilter) => `
  SELECT
    CASE
      WHEN FLOOR(DATEDIFF(CURDATE(), ug.data_ultima_menstruacao) / 7) BETWEEN 0  AND 13 THEN '1º Trimestre'
      WHEN FLOOR(DATEDIFF(CURDATE(), ug.data_ultima_menstruacao) / 7) BETWEEN 14 AND 27 THEN '2º Trimestre'
      ELSE '3º Trimestre'
    END AS trimestre,
    COUNT(DISTINCT ug.usuario_has_unidade_saude_id) AS total
  ${BASE_JOIN}
  ${baseWhere(loc)}
  GROUP BY 1
  ORDER BY 1
`

/* ── Gestantes zona (para donut) ─────────────────────────────────────────── */
const sqlZonaGest = (loc: LocationFilter) => `
  SELECT
    CASE WHEN b.nome = 'ZONA RURAL' THEN 'rural' ELSE 'urbana' END AS zona,
    COUNT(DISTINCT ug.usuario_has_unidade_saude_id) AS total
  ${BASE_JOIN}
  ${baseWhere(loc)}
  GROUP BY 1
`

/* ── Classificação de risco por gestação (replica uso_gestacao[risco_classificacao]
 *   via analise_aplicacao g[ultima_classificacao]: analise 36→Alto, 37→Baixo sit.
 *   especiais, 38→Baixo risco; ausência → Sem estratificação) ──────────────── */
const RISCO_CASE = `
  CASE
    WHEN MAX(CASE WHEN aa.analise_id = 36 AND aa.situacao = 'ALTERADO' THEN aa.data_aplicacao END) IS NOT NULL
      THEN 'Alto risco'
    WHEN MAX(CASE WHEN aa.analise_id = 37 AND aa.situacao = 'ALTERADO' THEN aa.data_aplicacao END) IS NOT NULL
      THEN 'Baixo risco (situações especiais)'
    WHEN MAX(CASE WHEN aa.analise_id = 38 AND aa.situacao IN ('ALTERADO','NORMAL') THEN aa.data_aplicacao END) IS NOT NULL
      THEN 'Baixo risco'
    ELSE 'Sem estratificação'
  END`

/* ── Estratificadas + Alto Risco + breakdown das 4 faixas ─────────────────── */
const sqlRisco = (loc: LocationFilter) => `
  SELECT
    SUM(CASE WHEN risco <> 'Sem estratificação'              THEN 1 ELSE 0 END) AS estratificadas,
    SUM(CASE WHEN risco = 'Alto risco'                       THEN 1 ELSE 0 END) AS alto_risco,
    SUM(CASE WHEN risco = 'Baixo risco'                      THEN 1 ELSE 0 END) AS baixo_risco,
    SUM(CASE WHEN risco = 'Baixo risco (situações especiais)' THEN 1 ELSE 0 END) AS baixo_risco_sit,
    SUM(CASE WHEN risco = 'Sem estratificação'              THEN 1 ELSE 0 END) AS sem_estratificacao
  FROM (
    SELECT
      ug.usuario_has_unidade_saude_id,
      ${RISCO_CASE} AS risco
    ${BASE_JOIN}
    LEFT JOIN analise_aplicacao aa
      ON aa.usu_gestacao_id = ug.id AND aa.excluido = 0 AND aa.analise_id IN (36, 37, 38)
    ${baseWhere(loc)}
    GROUP BY ug.usuario_has_unidade_saude_id
  ) t
`

/* ── Gestantes de Alto Risco por Unidade de Saúde (tabela do BI) ──────────── */
const sqlUnidadeRisco = (loc: LocationFilter) => `
  SELECT
    unidade,
    COUNT(*)                                          AS gestantes,
    SUM(CASE WHEN risco = 'Alto risco' THEN 1 ELSE 0 END) AS alto_risco
  FROM (
    SELECT
      ug.usuario_has_unidade_saude_id,
      COALESCE(us.nome, 'SEM UNIDADE') AS unidade,
      ${RISCO_CASE} AS risco
    ${BASE_JOIN}
    LEFT JOIN unidade_saude us ON us.id = uhu.unidade_saude_id
    LEFT JOIN analise_aplicacao aa
      ON aa.usu_gestacao_id = ug.id AND aa.excluido = 0 AND aa.analise_id IN (36, 37, 38)
    ${baseWhere(loc)}
    GROUP BY ug.usuario_has_unidade_saude_id, us.nome
  ) t
  GROUP BY unidade
  ORDER BY gestantes DESC, unidade
`

export async function GET(req: Request) {
  try {
    const loc = parseLocation(req)
    const [geralRows, mais6Rows, riscoRows, trimestreRows, zonaRows, unidadeRows] = await Promise.all([
      queryMySQL<{ total: number; zona_rural: number; adolescentes: number; ima: number }>(sqlGeral(loc)),
      queryMySQL<{ mais_6_consultas: number }>(sqlMais6(loc)),
      queryMySQL<{ estratificadas: number; alto_risco: number; baixo_risco: number; baixo_risco_sit: number; sem_estratificacao: number }>(sqlRisco(loc)),
      queryMySQL<{ trimestre: string; total: number }>(sqlTrimestre(loc)),
      queryMySQL<{ zona: string; total: number }>(sqlZonaGest(loc)),
      queryMySQL<{ unidade: string; gestantes: number; alto_risco: number }>(sqlUnidadeRisco(loc)),
    ])

    const g     = geralRows[0]
    const total = Number(g?.total ?? 0)
    const pct   = (n: number) => total > 0 ? Math.round((n / total) * 10000) / 100 : 0

    const zonaRural    = Number(g?.zona_rural    ?? 0)
    const adolescentes = Number(g?.adolescentes  ?? 0)
    const ima          = Number(g?.ima           ?? 0)
    const mais6        = Number(mais6Rows[0]?.mais_6_consultas ?? 0)
    const estratific   = Number(riscoRows[0]?.estratificadas   ?? 0)
    const altoRisco    = Number(riscoRows[0]?.alto_risco        ?? 0)
    const baixoRisco       = Number(riscoRows[0]?.baixo_risco        ?? 0)
    const baixoRiscoSit    = Number(riscoRows[0]?.baixo_risco_sit    ?? 0)
    const semEstratificacao = Number(riscoRows[0]?.sem_estratificacao ?? 0)

    // Estratificação de risco — 4 faixas (ordem do BI: Sem estrat. → Baixo → Baixo sit. → Alto)
    const estratificacao = [
      { label: 'Sem estratificação',               value: semEstratificacao, pct: pct(semEstratificacao), color: '#94A3B8' },
      { label: 'Baixo risco',                       value: baixoRisco,        pct: pct(baixoRisco),        color: '#2E9B5F' },
      { label: 'Baixo risco (situações especiais)', value: baixoRiscoSit,     pct: pct(baixoRiscoSit),     color: '#E0A82E' },
      { label: 'Alto risco',                        value: altoRisco,         pct: pct(altoRisco),         color: '#E0622C' },
    ]

    // Tabela: gestantes de alto risco por unidade de saúde
    const unidadesRisco = unidadeRows.map(r => {
      const gestantes = Number(r.gestantes)
      const alto      = Number(r.alto_risco)
      return {
        unidade:      r.unidade,
        gestantes,
        altoRisco:    alto,
        pctAltoRisco: gestantes > 0 ? Math.round((alto / gestantes) * 10000) / 100 : 0,
      }
    })

    const zonaMap   = Object.fromEntries(zonaRows.map(r => [r.zona, Number(r.total)]))
    const zonaUrb   = zonaMap['urbana'] ?? 0
    const zonaRur   = zonaMap['rural']  ?? 0
    const zonaT     = zonaUrb + zonaRur

    const trimestre = trimestreRows.map(r => ({
      trimestre: r.trimestre,
      total:     Number(r.total),
      pct:       total > 0 ? Math.round((Number(r.total) / total) * 10000) / 100 : 0,
    }))

    return NextResponse.json({
      total,
      zonaRural,    pctZonaRural:    pct(zonaRural),
      adolescentes, pctAdolescentes: pct(adolescentes),
      ima,          pctIma:          pct(ima),
      mais6,        pctMais6:        pct(mais6),
      estratific,   pctEstratifc:    pct(estratific),
      altoRisco,    pctAltoRisco:    pct(altoRisco),
      estratificacao,
      unidadesRisco,
      trimestre,
      zona: {
        rural:     zonaRur,
        urbana:    zonaUrb,
        pctRural:  zonaT > 0 ? Math.round((zonaRur / zonaT) * 10000) / 100 : 0,
        pctUrbana: zonaT > 0 ? Math.round((zonaUrb / zonaT) * 10000) / 100 : 0,
      },
    })
  } catch (err) {
    console.error('[/api/saude-metrics]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
