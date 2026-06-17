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

/* ── Indicadores de Vulnerabilidade (questões Sim/Não, parecer 57) ────────────
   Cada indicador tem uma "direção": se 'sim_ruim', responder Sim é o estado
   vulnerável; se 'sim_bom', responder Não é o estado vulnerável (falta de acesso). */
const INDICADORES: { id: number; label: string; dir: 'sim_ruim' | 'sim_bom' }[] = [
  { id: 908, label: 'Reside em área de risco',                 dir: 'sim_ruim' },
  { id: 906, label: 'Não possui fornecimento de energia elétrica', dir: 'sim_bom' },
]

const sqlIndicadores = (loc: LocationFilter) => `
  SELECT rrs.roteiro_questao_id AS q,
    SUM(CASE WHEN rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS sim,
    SUM(CASE WHEN rrs.resposta_booleana IN (0, 1) THEN 1 ELSE 0 END) AS total
  ${FAM_BASE(loc)} AND rrs.roteiro_questao_id IN (${INDICADORES.map(i => i.id).join(', ')})
  WHERE rr.excluido = 0
  GROUP BY rrs.roteiro_questao_id`

/* ── Abastecimento de água / saneamento básico (questão 904, escolha única) ───
   "Rede/Pública" (escolha 1109) = TEM saneamento básico; demais = SEM. */
const sqlAbastecimentoAgua = (loc: LocationFilter) => `
  SELECT
    rrs.roteiro_escolha_id,
    re.opcao,
    COUNT(DISTINCT COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)) AS familias
  FROM roteiro_responder rr
  LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
  JOIN usu_familia uf ON uf.id = COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)
    AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
    ${bairroCityFilter(loc, 'uf.end_bairro_id')}
    AND LOWER(uf.nome) NOT LIKE '%teste%' AND LOWER(uf.nome) NOT LIKE '%gestant%' AND LOWER(uf.nome) NOT LIKE '%criançs%'
  JOIN roteiro_resposta rrs ON rrs.roteiro_responder_id = rr.id AND rrs.excluido = 0
    AND rrs.roteiro_questao_id = 904
  JOIN roteiro_escolha re ON re.id = rrs.roteiro_escolha_id
  WHERE rr.excluido = 0
  GROUP BY rrs.roteiro_escolha_id, re.opcao
  ORDER BY familias DESC
`

/* ── Área de Risco por Cidade (questão 908) ───────────────────────────── */
const sqlAreaRiscoPorCidade = (loc: LocationFilter) => `
  SELECT
    ec.nome                                        AS cidade,
    COUNT(DISTINCT CASE WHEN tem_risco = 1 THEN fam_id END) AS familias_risco,
    COUNT(DISTINCT fam_id)                         AS total_familias
  FROM (
    SELECT
      COALESCE(rr.usu_familia_id, uhuf.usu_familia_id) AS fam_id,
      MAX(CASE WHEN rrs.roteiro_questao_id = 908 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS tem_risco
    FROM roteiro_responder rr
    LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
    JOIN usu_familia uf ON uf.id = COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)
      AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
      ${bairroCityFilter(loc, 'uf.end_bairro_id')}
      AND LOWER(uf.nome) NOT LIKE '%teste%'
      AND LOWER(uf.nome) NOT LIKE '%gestant%'
      AND LOWER(uf.nome) NOT LIKE '%criançs%'
    JOIN roteiro_resposta rrs ON rrs.roteiro_responder_id = rr.id AND rrs.excluido = 0
    WHERE rr.excluido = 0 AND rr.roteiro_parecer_id = 57
    GROUP BY 1
  ) agg
  JOIN end_bairro eb ON eb.id = (SELECT uf2.end_bairro_id FROM usu_familia uf2 WHERE uf2.id = agg.fam_id)
  JOIN end_cidade ec ON ec.id = eb.end_cidade_id
  GROUP BY ec.id, ec.nome
  ORDER BY familias_risco DESC
  LIMIT 15
`

/* ── Escolaridade dos Responsáveis (usuario.escolaridade) ─────────────────────
   Conta adultos responsáveis vinculados a famílias (exclui perfis de criança). */
const sqlEscolaridadeResponsaveis = (loc: LocationFilter) => `
  SELECT u.escolaridade, COUNT(DISTINCT u.id) AS total
  FROM usuario u
  JOIN usuario_has_usu_familia uhuf ON uhuf.usuario_id = u.id
  JOIN usu_familia uf ON uf.id = uhuf.usu_familia_id
  WHERE u.excluido = 0
    AND uf.excluido = 0
    AND uf.end_bairro_id <> 15955
    ${bairroCityFilter(loc, 'uf.end_bairro_id')}
    AND LOWER(uf.nome) NOT LIKE '%teste%'
    AND LOWER(uf.nome) NOT LIKE '%gestant%'
    AND LOWER(uf.nome) NOT LIKE '%criançs%'
    AND u.escolaridade IS NOT NULL AND u.escolaridade <> ''
    AND uhuf.responsavel = 1
  GROUP BY u.escolaridade
  ORDER BY total DESC
`

/* ── Etnias / Comunidades (usuario.tipo_comunidade) ──────────────────────────
   Conta responsáveis (uhuf.responsavel = 1) das famílias avaliadas (parecer 57). */
const sqlComunidades = (loc: LocationFilter) => `
  SELECT u.tipo_comunidade, COUNT(DISTINCT u.id) AS total
  FROM usuario u
  JOIN usuario_has_usu_familia uhuf ON uhuf.usuario_id = u.id
    AND uhuf.responsavel = 1
  JOIN usu_familia uf ON uf.id = uhuf.usu_familia_id
  JOIN roteiro_responder rr ON rr.usu_familia_id = uf.id
    AND rr.roteiro_parecer_id = 57 AND rr.excluido = 0
  WHERE u.excluido = 0
    AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
    ${bairroCityFilter(loc, 'uf.end_bairro_id')}
    AND LOWER(uf.nome) NOT LIKE '%teste%' AND LOWER(uf.nome) NOT LIKE '%gestant%' AND LOWER(uf.nome) NOT LIKE '%criançs%'
    AND u.tipo_comunidade IS NOT NULL AND u.tipo_comunidade <> ''
  GROUP BY u.tipo_comunidade
  ORDER BY total DESC
`

/* ── Caracterização da Gestante (seção 119) ───────────────────────────────────
   Conta DISTINCT uhuf.id (usuario_has_usu_familia) para não duplicar gestantes
   dentro da mesma família. Agrega por uhuf as questões Sim/Não:
     913 = menor de 14 anos · 914 = menor de 18 anos
     921 = já realizou pré-natal · 923 = vivenciou situação de violência
   Faixa etária derivada: <14 (913 sim); 14–17 (914 sim e 913 não); 18+ (914 não). */
const sqlGestante = (loc: LocationFilter) => `
  SELECT
    SUM(age_resp)                                                AS faixa_total,
    SUM(CASE WHEN menor_14 = 1 THEN 1 ELSE 0 END)                AS menor_14,
    SUM(CASE WHEN menor_14 = 0 AND menor_18 = 1 THEN 1 ELSE 0 END) AS de_14_17,
    SUM(CASE WHEN age_resp = 1 AND menor_18 = 0 THEN 1 ELSE 0 END) AS maior_18,
    SUM(prenatal_resp)                                           AS prenatal_total,
    SUM(prenatal_sim)                                            AS prenatal_sim,
    SUM(violencia_resp)                                          AS violencia_total,
    SUM(violencia_sim)                                           AS violencia_sim
  FROM (
    SELECT
      rr.usuario_has_usu_familia_id AS uhuf_id,
      MAX(CASE WHEN rrs.roteiro_questao_id IN (913, 914) THEN 1 ELSE 0 END)                       AS age_resp,
      MAX(CASE WHEN rrs.roteiro_questao_id = 913 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS menor_14,
      MAX(CASE WHEN rrs.roteiro_questao_id = 914 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS menor_18,
      MAX(CASE WHEN rrs.roteiro_questao_id = 921 THEN 1 ELSE 0 END)                               AS prenatal_resp,
      MAX(CASE WHEN rrs.roteiro_questao_id = 921 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS prenatal_sim,
      MAX(CASE WHEN rrs.roteiro_questao_id = 923 THEN 1 ELSE 0 END)                               AS violencia_resp,
      MAX(CASE WHEN rrs.roteiro_questao_id = 923 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS violencia_sim
    FROM roteiro_responder rr
    LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
    JOIN usu_familia uf ON uf.id = COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)
      AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
      ${bairroCityFilter(loc, 'uf.end_bairro_id')}
      AND LOWER(uf.nome) NOT LIKE '%teste%' AND LOWER(uf.nome) NOT LIKE '%gestant%' AND LOWER(uf.nome) NOT LIKE '%criançs%'
    LEFT JOIN roteiro_resposta rrs ON rrs.roteiro_responder_id = rr.id AND rrs.excluido = 0
      AND rrs.roteiro_questao_id IN (913, 914, 921, 923)
    WHERE rr.excluido <> 1 AND rr.roteiro_parecer_id = 58
    GROUP BY rr.usuario_has_usu_familia_id
  ) base
`

/* ── Total gestantes (regra exata do BI) ─────────────────────────────── */
const sqlGestantesTotal = (loc: LocationFilter) => `
  SELECT COUNT(rr.usuario_has_usu_familia_id) AS total
  FROM roteiro_responder rr
  LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
  JOIN usu_familia uf ON uf.id = COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)
    AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
    ${bairroCityFilter(loc, 'uf.end_bairro_id')}
    AND LOWER(uf.nome) NOT LIKE '%teste%' AND LOWER(uf.nome) NOT LIKE '%gestant%' AND LOWER(uf.nome) NOT LIKE '%criançs%'
  WHERE rr.roteiro_parecer_id = 58 AND rr.excluido <> 1
`

/* ── Caracterização da Criança (seção 120 / parecer 59) ───────────────────────
   Mesmo padrão da gestante: agrega por uhuf.id as questões Sim/Não da seção 120.
     927 = possui RCN (reg. civil)        928 = ambos os pais no RCN
     931 = possui laudo médico            932 = problema de saúde diagnosticado
     934 = criança 0–3 sem creche         935 = criança 4–6 sem pré-escola
     938 = trabalho infantil */
const sqlCriancas = (loc: LocationFilter) => `
  SELECT
    SUM(rcn_resp)              AS rcn_total,           SUM(rcn_sim)              AS rcn_sim,
    SUM(pais_rcn_resp)         AS pais_rcn_total,      SUM(pais_rcn_sim)         AS pais_rcn_sim,
    SUM(laudo_resp)            AS laudo_total,         SUM(laudo_sim)            AS laudo_sim,
    SUM(problema_resp)         AS problema_total,      SUM(problema_sim)         AS problema_sim,
    SUM(creche_resp)           AS creche_total,        SUM(creche_sim)           AS creche_sim,
    SUM(preescola_resp)        AS preescola_total,     SUM(preescola_sim)        AS preescola_sim,
    SUM(trab_resp)             AS trab_total,          SUM(trab_sim)             AS trab_sim
  FROM (
    SELECT
      rr.usuario_has_usu_familia_id AS uhuf_id,
      MAX(CASE WHEN rrs.roteiro_questao_id = 927 THEN 1 ELSE 0 END)                               AS rcn_resp,
      MAX(CASE WHEN rrs.roteiro_questao_id = 927 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS rcn_sim,
      MAX(CASE WHEN rrs.roteiro_questao_id = 928 THEN 1 ELSE 0 END)                               AS pais_rcn_resp,
      MAX(CASE WHEN rrs.roteiro_questao_id = 928 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS pais_rcn_sim,
      MAX(CASE WHEN rrs.roteiro_questao_id = 931 THEN 1 ELSE 0 END)                               AS laudo_resp,
      MAX(CASE WHEN rrs.roteiro_questao_id = 931 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS laudo_sim,
      MAX(CASE WHEN rrs.roteiro_questao_id = 932 THEN 1 ELSE 0 END)                               AS problema_resp,
      MAX(CASE WHEN rrs.roteiro_questao_id = 932 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS problema_sim,
      MAX(CASE WHEN rrs.roteiro_questao_id = 934 THEN 1 ELSE 0 END)                               AS creche_resp,
      MAX(CASE WHEN rrs.roteiro_questao_id = 934 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS creche_sim,
      MAX(CASE WHEN rrs.roteiro_questao_id = 935 THEN 1 ELSE 0 END)                               AS preescola_resp,
      MAX(CASE WHEN rrs.roteiro_questao_id = 935 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS preescola_sim,
      MAX(CASE WHEN rrs.roteiro_questao_id = 938 THEN 1 ELSE 0 END)                               AS trab_resp,
      MAX(CASE WHEN rrs.roteiro_questao_id = 938 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS trab_sim
    FROM roteiro_responder rr
    LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
    JOIN usu_familia uf ON uf.id = COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)
      AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
      ${bairroCityFilter(loc, 'uf.end_bairro_id')}
      AND LOWER(uf.nome) NOT LIKE '%teste%' AND LOWER(uf.nome) NOT LIKE '%gestant%' AND LOWER(uf.nome) NOT LIKE '%criançs%'
    LEFT JOIN roteiro_resposta rrs ON rrs.roteiro_responder_id = rr.id AND rrs.excluido = 0
      AND rrs.roteiro_questao_id IN (927, 928, 931, 932, 934, 935, 938)
    WHERE rr.excluido <> 1 AND rr.roteiro_parecer_id = 59
    GROUP BY rr.usuario_has_usu_familia_id
  ) base
`

/* ── Total crianças (regra exata do BI) ──────────────────────────────── */
const sqlCriancasTotal = (loc: LocationFilter) => `
  SELECT COUNT(rr.usuario_has_usu_familia_id) AS total
  FROM roteiro_responder rr
  LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
  JOIN usu_familia uf ON uf.id = COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)
    AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
    ${bairroCityFilter(loc, 'uf.end_bairro_id')}
    AND LOWER(uf.nome) NOT LIKE '%teste%' AND LOWER(uf.nome) NOT LIKE '%gestant%' AND LOWER(uf.nome) NOT LIKE '%criançs%'
  WHERE rr.roteiro_parecer_id = 59 AND rr.excluido <> 1
`
export async function GET(req: Request) {
  try {
    const loc = parseLocation(req)
    const [p57Rows, pobRows, rendaRows, benefRows, benefTotRows, insegRows, riscoCidadeRows, indicRows, aguaRows, escolRows, comunRows, gestRows, gestTotRows, criRows, criTotRows] = await Promise.all([
      queryMySQL<{
        total_avaliadas: number; cadunico: number; beneficio: number
        visita_acs: number; visita_cras: number; area_risco: number
      }>(sqlParecer57(loc)),
      queryMySQL<{ extrema: number; total_q896: number }>(sqlPobreza(loc)),
      queryMySQL<{ id: number; opcao: string; familias: number }>(sqlRenda(loc)),
      queryMySQL<{ id: number; opcao: string; familias: number }>(sqlBeneficios(loc)),
      queryMySQL<{ total: number }>(sqlBeneficiosTotal(loc)),
      queryMySQL<{ q: number; sim: number; nao: number }>(sqlInseg(loc)),
      queryMySQL<{ cidade: string; familias_risco: number; total_familias: number }>(sqlAreaRiscoPorCidade(loc)),
      queryMySQL<{ q: number; sim: number; total: number }>(sqlIndicadores(loc)),
      queryMySQL<{ roteiro_escolha_id: number; opcao: string; familias: number }>(sqlAbastecimentoAgua(loc)),
      queryMySQL<{ escolaridade: string; total: number }>(sqlEscolaridadeResponsaveis(loc)),
      queryMySQL<{ tipo_comunidade: string; total: number }>(sqlComunidades(loc)),
      queryMySQL<{
        faixa_total: number; menor_14: number; de_14_17: number; maior_18: number
        prenatal_total: number; prenatal_sim: number
        violencia_total: number; violencia_sim: number
      }>(sqlGestante(loc)),
      queryMySQL<{ total: number }>(sqlGestantesTotal(loc)),
      queryMySQL<{
        rcn_total: number; rcn_sim: number; pais_rcn_total: number; pais_rcn_sim: number
        laudo_total: number; laudo_sim: number; problema_total: number; problema_sim: number
        creche_total: number; creche_sim: number; preescola_total: number; preescola_sim: number
        trab_total: number; trab_sim: number
      }>(sqlCriancas(loc)),
      queryMySQL<{ total: number }>(sqlCriancasTotal(loc)),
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

    // Área de Risco por Cidade
    const areaRiscoPorCidade = riscoCidadeRows.map(r => ({
      cidade: r.cidade,
      familias: Number(r.familias_risco),
      totalFamilias: Number(r.total_familias),
      pct: pct(Number(r.familias_risco), Number(r.total_familias)),
    }))

    // Indicadores de Vulnerabilidade (Sim/Não) — ordenados por gravidade desc
    const indicadores = INDICADORES.map(def => {
      const row = indicRows.find(r => Number(r.q) === def.id)
      const sim = Number(row?.sim ?? 0), total = Number(row?.total ?? 0)
      const pctSim = pct(sim, total)
      const pctVuln = def.dir === 'sim_ruim' ? pctSim : (total > 0 ? 100 - pctSim : 0)
      // n = nº de famílias no estado vulnerável (Sim p/ sim_ruim, Não p/ sim_bom)
      const n = def.dir === 'sim_ruim' ? sim : (total - sim)
      return { id: def.id, label: def.label, dir: def.dir, sim, total, pctSim, pctVuln, n }
    }).sort((a, b) => b.pctVuln - a.pctVuln)

    // Abastecimento de água / saneamento básico (questão 904, escolha única)
    const REDE_PUBLICA_ID = 1109
    const abastecimentoAgua = aguaRows.map(r => ({
      escolha_id: Number(r.roteiro_escolha_id),
      opcao:      r.opcao,
      familias:   Number(r.familias),
    }))
    const aguaTotal = abastecimentoAgua.reduce((s, r) => s + r.familias, 0)
    const familiasSemSaneamento = abastecimentoAgua
      .filter(r => r.escolha_id !== REDE_PUBLICA_ID)
      .reduce((s, r) => s + r.familias, 0)
    const pctSemSaneamento = pct(familiasSemSaneamento, aguaTotal)

    // Escolaridade dos responsáveis (usuario.escolaridade)
    const escolTotal = escolRows.reduce((s, r) => s + Number(r.total), 0)
    const escolaridadeResponsaveis = escolRows.map(r => ({
      nivel: r.escolaridade,
      total: Number(r.total),
      pct:   pct(Number(r.total), escolTotal),
    }))

    // Etnias / Comunidades (usuario.tipo_comunidade)
    const comunTotal = comunRows.reduce((s, r) => s + Number(r.total), 0)
    const comunidades = comunRows.map(r => ({
      comunidade: r.tipo_comunidade,
      total: Number(r.total),
      pct:   pct(Number(r.total), comunTotal),
    }))

    // Caracterização da Gestante (seção 119 / parecer 58) — DISTINCT uhuf.id
    const g = gestRows[0]
    const totalGestantes = Number(gestTotRows[0]?.total ?? 0)
    const faixaTot   = Number(g?.faixa_total      ?? 0)
    const preNatalT  = Number(g?.prenatal_total   ?? 0)
    const preNatalS  = Number(g?.prenatal_sim     ?? 0)
    const violT      = Number(g?.violencia_total  ?? 0)
    const violS      = Number(g?.violencia_sim    ?? 0)

    const faixaEtaria = [
      { label: 'Menor de 14 anos',  total: Number(g?.menor_14 ?? 0) },
      { label: 'De 14 a 17 anos',   total: Number(g?.de_14_17 ?? 0) },
      { label: '18 anos ou mais',   total: Number(g?.maior_18 ?? 0) },
    ].map(r => ({ ...r, pct: pct(r.total, faixaTot) }))

    const gestanteCaracterizacao = {
      totalGestantes,
      faixaEtaria,
      preNatal:  { sim: preNatalS, nao: preNatalT - preNatalS, pctSim: pct(preNatalS, preNatalT) },
      violencia: { sim: violS,     nao: violT - violS,         pctSim: pct(violS, violT) },
    }

    // Caracterização da Criança (seção 120 / parecer 59) — DISTINCT uhuf.id
    const c = criRows[0]
    const totalCriancas = Number(criTotRows[0]?.total ?? 0)
    const simNao = (sim: number, tot: number) => ({ sim, nao: tot - sim, pctSim: pct(sim, tot) })
    const criancaCaracterizacao = {
      totalCriancas,
      rcn:              simNao(Number(c?.rcn_sim ?? 0),       Number(c?.rcn_total ?? 0)),
      paisRcn:          simNao(Number(c?.pais_rcn_sim ?? 0),  Number(c?.pais_rcn_total ?? 0)),
      laudo:            simNao(Number(c?.laudo_sim ?? 0),     Number(c?.laudo_total ?? 0)),
      problemaSaude:    simNao(Number(c?.problema_sim ?? 0),  Number(c?.problema_total ?? 0)),
      semCreche:        simNao(Number(c?.creche_sim ?? 0),    Number(c?.creche_total ?? 0)),
      semPreEscola:     simNao(Number(c?.preescola_sim ?? 0), Number(c?.preescola_total ?? 0)),
      trabalhoInfantil: simNao(Number(c?.trab_sim ?? 0),      Number(c?.trab_total ?? 0)),
    }

    return NextResponse.json({
      totalAvaliadas:    total,
      cadunico,          pctCadunico:   pct(cadunico, total),
      beneficio:         benefic,       pctBeneficio:  pct(benefic,  total),
      visitaAcs:         acs,           pctVisitaAcs:  pct(acs,      total),
      visitaCras:        cras,          pctVisitaCras: pct(cras,     total),
      areaRisco:         risco,         pctAreaRisco:  pct(risco,    total),
      pobrezaExtrema:    extrema,       pctPobrezaExtrema: pct(extrema, totQ896),
      renda, beneficios, inseg, areaRiscoPorCidade, indicadores,
      abastecimentoAgua, pctSemSaneamento, familiasSemSaneamento,
      escolaridadeResponsaveis,
      comunidades,
      gestanteCaracterizacao,
      criancaCaracterizacao,
    })
  } catch (err) {
    console.error('[/api/seguranca-metrics]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
