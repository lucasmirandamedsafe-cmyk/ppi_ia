import { NextResponse } from 'next/server'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, bairroCityFilter, type LocationFilter } from '@/lib/locationFilter'

/**
 * Métricas de Segurança / Assistência Social (famílias)
 *
 * Base _FAMILIAS: usu_familia excluido=0, end_bairro_id<>15955,
 *   nome sem 'teste'/'gestant'/'criançs'
 *
 * Todos os KPIs de roteiro_parecer 57 (avaliação socioeconômica):
 *   - total_avaliadas  : famílias com roteiro_parecer_id = 57
 *   - cadunico         : questão 897, resposta_booleana = 1
 *   - beneficio_social : questão com enunciado "benefici%Programas Sociais", resposta_booleana = 1
 *   - visita_acs       : questão 910, resposta_booleana = 1
 *   - visita_cras      : questão 911, resposta_booleana = 1
 *   - area_risco       : questão 908, resposta_booleana = 1
 *
 * Pobreza extrema (FAMILIAS_POBREZA_EXTREMA% do BI):
 *   - roteiro_questao_id = 896 + roteiro_escolha_id = 1086 (Até R$105,00)
 *   - denominador: famílias com roteiro_questao_id = 896
 */

const famFilter = (loc: LocationFilter) => `
  JOIN usu_familia uf ON uf.id = COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)
    AND uf.excluido = 0
    AND uf.end_bairro_id <> 15955
    ${bairroCityFilter(loc, 'uf.end_bairro_id')}
    AND LOWER(uf.nome) NOT LIKE '%teste%'
    AND LOWER(uf.nome) NOT LIKE '%gestant%'
    AND LOWER(uf.nome) NOT LIKE '%criançs%'
`

/* ── KPIs parecer 57 — single query, todos em paralelo por família ────────── */
const sqlParecer57 = (loc: LocationFilter) => `
  SELECT
    COUNT(*)             AS total_avaliadas,
    SUM(has_cadunico)    AS cadunico,
    SUM(has_beneficio)   AS beneficio,
    SUM(has_acs)         AS visita_acs,
    SUM(has_cras)        AS visita_cras,
    SUM(has_risco)       AS area_risco
  FROM (
    SELECT
      fam_id,
      MAX(CASE WHEN questao_id = 897 AND boolv = 1 THEN 1 ELSE 0 END) AS has_cadunico,
      MAX(CASE WHEN questao_id = 910 AND boolv = 1 THEN 1 ELSE 0 END) AS has_acs,
      MAX(CASE WHEN questao_id = 911 AND boolv = 1 THEN 1 ELSE 0 END) AS has_cras,
      MAX(CASE WHEN questao_id = 908 AND boolv = 1 THEN 1 ELSE 0 END) AS has_risco,
      MAX(CASE WHEN rq_beneficio = 1  AND boolv = 1 THEN 1 ELSE 0 END) AS has_beneficio
    FROM (
      SELECT
        COALESCE(rr.usu_familia_id, uhuf.usu_familia_id) AS fam_id,
        rrs.roteiro_questao_id                            AS questao_id,
        rrs.resposta_booleana                             AS boolv,
        IF(rq.enunciado LIKE '%benefici%Programas Sociais%', 1, 0) AS rq_beneficio
      FROM roteiro_responder rr
      LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
      ${famFilter(loc)}
      JOIN roteiro_resposta rrs ON rrs.roteiro_responder_id = rr.id AND rrs.excluido = 0
      LEFT JOIN roteiro_questao rq ON rq.id = rrs.roteiro_questao_id
      WHERE rr.excluido = 0 AND rr.roteiro_parecer_id = 57
    ) t
    GROUP BY fam_id
  ) agg
`

/* ── Pobreza extrema (roteiro_escolha_id = 1086 = Até R$105) ─────────────── */
const sqlPobreza = (loc: LocationFilter) => `
  SELECT
    COUNT(DISTINCT COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)) AS extrema,
    (
      SELECT COUNT(DISTINCT COALESCE(rr2.usu_familia_id, uhuf2.usu_familia_id))
      FROM roteiro_responder rr2
      LEFT JOIN usuario_has_usu_familia uhuf2 ON uhuf2.id = rr2.usuario_has_usu_familia_id
      JOIN usu_familia uf2 ON uf2.id = COALESCE(rr2.usu_familia_id, uhuf2.usu_familia_id)
        AND uf2.excluido = 0 AND uf2.end_bairro_id <> 15955
        ${bairroCityFilter(loc, 'uf2.end_bairro_id')}
      JOIN roteiro_resposta rrs2 ON rrs2.roteiro_responder_id = rr2.id
        AND rrs2.excluido = 0 AND rrs2.roteiro_questao_id = 896
      WHERE rr2.excluido = 0
    ) AS total_q896
  FROM roteiro_responder rr
  LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
  JOIN usu_familia uf ON uf.id = COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)
    AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
    ${bairroCityFilter(loc, 'uf.end_bairro_id')}
  JOIN roteiro_resposta rrs ON rrs.roteiro_responder_id = rr.id
    AND rrs.excluido = 0 AND rrs.roteiro_questao_id = 896
    AND rrs.roteiro_escolha_id = 1086
  WHERE rr.excluido = 0
`

/* ── Base família (reutilizável p/ contagens por escolha) ─────────────────── */
const FAM_BASE = (loc: LocationFilter) => `
  FROM roteiro_responder rr
  LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
  JOIN usu_familia uf ON uf.id = COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)
    AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
    ${bairroCityFilter(loc, 'uf.end_bairro_id')}
    AND LOWER(uf.nome) NOT LIKE '%teste%' AND LOWER(uf.nome) NOT LIKE '%gestant%' AND LOWER(uf.nome) NOT LIKE '%criançs%'
  JOIN roteiro_resposta rrs ON rrs.roteiro_responder_id = rr.id AND rrs.excluido = 0`

/* ── Famílias por renda per capita (questão 896, escolha única) ───────────── */
const sqlRenda = (loc: LocationFilter) => `
  SELECT re.id, re.opcao,
    COUNT(DISTINCT COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)) AS familias
  ${FAM_BASE(loc)} AND rrs.roteiro_questao_id = 896
  JOIN roteiro_escolha re ON re.id = rrs.roteiro_escolha_id
  WHERE rr.excluido = 0
  GROUP BY re.id, re.opcao ORDER BY re.id`

/* ── Principais benefícios sociais (questão 899, múltipla escolha) ──────────
   "Não se aplica" é excluído da listagem e do cálculo. */
const sqlBeneficios = (loc: LocationFilter) => `
  SELECT re.id, re.opcao,
    COUNT(DISTINCT COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)) AS familias
  ${FAM_BASE(loc)} AND rrs.roteiro_questao_id = 899
  JOIN roteiro_escolha re ON re.id = rrs.roteiro_escolha_id
  WHERE rr.excluido = 0 AND LOWER(re.opcao) NOT LIKE '%aplica%'
  GROUP BY re.id, re.opcao ORDER BY re.id`

// Denominador = famílias beneficiárias (≥1 benefício real, exclui "Não se aplica")
const sqlBeneficiosTotal = (loc: LocationFilter) => `
  SELECT COUNT(DISTINCT COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)) AS total
  ${FAM_BASE(loc)} AND rrs.roteiro_questao_id = 899
  JOIN roteiro_escolha re ON re.id = rrs.roteiro_escolha_id
  WHERE rr.excluido = 0 AND LOWER(re.opcao) NOT LIKE '%aplica%'`

/* ── Insegurança alimentar (questões 943/944, Sim/Não) ────────────────────── */
const sqlInseg = (loc: LocationFilter) => `
  SELECT rrs.roteiro_questao_id AS q,
    SUM(CASE WHEN rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS sim,
    SUM(CASE WHEN rrs.resposta_booleana = 0 THEN 1 ELSE 0 END) AS nao
  ${FAM_BASE(loc)} AND rrs.roteiro_questao_id IN (943, 944)
  WHERE rr.excluido = 0
  GROUP BY rrs.roteiro_questao_id`

const INSEG_PERGUNTA: Record<number, string> = {
  943: 'Nos últimos três meses, os alimentos acabaram antes que você tivesse dinheiro para comprar mais comida?',
  944: 'Nos últimos três meses, você comeu apenas alguns alimentos que ainda tinha, porque o dinheiro acabou?',
}

export async function GET(req: Request) {
  try {
    const loc = parseLocation(req)
    const [p57Rows, pobRows, rendaRows, benefRows, benefTotRows, insegRows] = await Promise.all([
      queryMySQL<{
        total_avaliadas: number; cadunico: number; beneficio: number
        visita_acs: number; visita_cras: number; area_risco: number
      }>(sqlParecer57(loc)),
      queryMySQL<{ extrema: number; total_q896: number }>(sqlPobreza(loc)),
      queryMySQL<{ id: number; opcao: string; familias: number }>(sqlRenda(loc)),
      queryMySQL<{ id: number; opcao: string; familias: number }>(sqlBeneficios(loc)),
      queryMySQL<{ total: number }>(sqlBeneficiosTotal(loc)),
      queryMySQL<{ q: number; sim: number; nao: number }>(sqlInseg(loc)),
    ])

    const p        = p57Rows[0]
    const total    = Number(p?.total_avaliadas ?? 0)
    const cadunico = Number(p?.cadunico        ?? 0)
    const benefic  = Number(p?.beneficio       ?? 0)
    const acs      = Number(p?.visita_acs      ?? 0)
    const cras     = Number(p?.visita_cras     ?? 0)
    const risco    = Number(p?.area_risco      ?? 0)
    const extrema  = Number(pobRows[0]?.extrema   ?? 0)
    const totQ896  = Number(pobRows[0]?.total_q896 ?? 0)

    const pct = (n: number, d: number) => d > 0 ? Math.round((n / d) * 10000) / 100 : 0

    // Renda per capita (escolha única → denominador = soma das faixas)
    const rendaTotal = rendaRows.reduce((s, r) => s + Number(r.familias), 0)
    const renda = rendaRows.map(r => ({
      label: r.opcao,
      n:     Number(r.familias),
      pct:   pct(Number(r.familias), rendaTotal),
    }))

    // Benefícios sociais (múltipla escolha → denominador = famílias que responderam q899)
    const benefTotal = Number(benefTotRows[0]?.total ?? 0)
    const beneficios = benefRows.map(r => ({
      label: r.opcao,
      n:     Number(r.familias),
      pct:   pct(Number(r.familias), benefTotal),
    }))

    // Insegurança alimentar (943/944, Sim/Não)
    const inseg = [943, 944].map(q => {
      const row = insegRows.find(r => Number(r.q) === q)
      const sim = Number(row?.sim ?? 0), nao = Number(row?.nao ?? 0)
      const tot = sim + nao
      return { pergunta: INSEG_PERGUNTA[q], sim, nao, pctSim: pct(sim, tot), pctNao: pct(nao, tot) }
    })

    return NextResponse.json({
      totalAvaliadas:    total,
      cadunico,          pctCadunico:   pct(cadunico, total),
      beneficio:         benefic,       pctBeneficio:  pct(benefic,  total),
      visitaAcs:         acs,           pctVisitaAcs:  pct(acs,      total),
      visitaCras:        cras,          pctVisitaCras: pct(cras,     total),
      areaRisco:         risco,         pctAreaRisco:  pct(risco,    total),
      pobrezaExtrema:    extrema,       pctPobrezaExtrema: pct(extrema, totQ896),
      renda, beneficios, inseg,
    })
  } catch (err) {
    console.error('[/api/seguranca-metrics]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
