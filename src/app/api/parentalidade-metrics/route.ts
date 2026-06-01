import { NextResponse } from 'next/server'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, cityFilter, bairroCityFilter, hasFilter, type LocationFilter } from '@/lib/locationFilter'

/**
 * Métricas de Parentalidade
 *
 * Cards:
 * 1. Crianças 0-6 cadastradas      — repassado via prop do pai (não consultado aqui)
 * 2. Insegurança Alimentar %        — FAMILIAS_INSEGURANCA_ALIMENTAR% (roteiro_parecer 53, questões 839/840)
 * 3. Famílias com criança 0-6 %     — FAMILIAS_TEM_CRIANCA% (usu_familia -> usuario_has_usu_familia -> usuario age<7)
 * 4. Em famílias monoparentais %    — CRIANCAS_MONOPARENTAIS (esc_processo_matricula aluno_mora_com Mãe/Pai)
 * 5. Creche (0-3 anos) %            — matriculados age<4 / total 0-6 age<4
 * 6. Pré-escola (4-5 anos) %        — matriculados age 4-5 / total 0-6 age 4-5
 * 7. Taxa de Matrícula %            — USUARIOS_MATRICULADOS_0_6 / _USUARIOS_0_6
 *
 * _FAMILIAS base: excluido=0, end_bairro_id<>15955, nome sem 'teste'/'gestant'/'criançs'
 */

/* ── Base crianças 0-6 (_USUARIOS_0_6) ──────────────────────────────────── */
const baseCriancas = (loc: LocationFilter) => `
  FROM usuario u
  JOIN end_bairro b ON b.id = u.end_bairro_id
  WHERE u.excluido = 0
    AND u.perfil_id IN (5, 9)
    AND b.end_cidade_id <> 283
    ${cityFilter(loc, 'b.end_cidade_id')}
    AND u.nome IS NOT NULL AND u.nome <> ''
    AND u.data_nascimento IS NOT NULL
    AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
`

/* ── Totais 0-6 por faixa etária ─────────────────────────────────────────── */
const sqlTotal = (loc: LocationFilter) => `
  SELECT
    COUNT(DISTINCT u.cpf)                                                                               AS total,
    SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 4 THEN 1 ELSE 0 END)             AS creche_total,
    SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 4 AND 5 THEN 1 ELSE 0 END) AS pre_total
  ${baseCriancas(loc)}
`

/* ── Matriculados via JOIN direto ────────────────────────────────────────── */
const sqlMatriculados = (loc: LocationFilter) => `
  SELECT
    COUNT(DISTINCT u.cpf) AS matriculados,
    SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 4 THEN 1 ELSE 0 END)             AS creche_mat,
    SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 4 AND 5 THEN 1 ELSE 0 END) AS pre_mat
  FROM usuario u
  JOIN end_bairro b ON b.id = u.end_bairro_id
  JOIN usuario_has_unidade_saude uhu ON uhu.usuario_id = u.id
  JOIN escola_turma_has_aluno etha ON etha.usuario_has_unidade_saude_id = uhu.id
    AND etha.excluido = 0 AND etha.situacao = 'ativo'
  WHERE u.excluido = 0
    AND u.perfil_id IN (5, 9)
    AND b.end_cidade_id <> 283
    ${cityFilter(loc, 'b.end_cidade_id')}
    AND u.nome IS NOT NULL AND u.nome <> ''
    AND u.data_nascimento IS NOT NULL
    AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
`

/* ── Total de famílias (_FAMILIAS) ───────────────────────────────────────── */
const sqlFamiliasTotal = (loc: LocationFilter) => `
  SELECT COUNT(DISTINCT uf.nome) AS total_familias
  FROM usu_familia uf
  WHERE uf.excluido = 0
    AND uf.end_bairro_id <> 15955
    ${bairroCityFilter(loc, 'uf.end_bairro_id')}
    AND LOWER(uf.nome) NOT LIKE '%teste%'
    AND LOWER(uf.nome) NOT LIKE '%gestant%'
    AND LOWER(uf.nome) NOT LIKE '%criançs%'
`

/* ── Famílias com criança 0-6 (JOIN — evita correlated subquery) ─────────── */
const sqlFamiliasCrianca = (loc: LocationFilter) => `
  SELECT COUNT(DISTINCT uf.nome) AS familias_crianca
  FROM usu_familia uf
  JOIN usuario_has_usu_familia uhuf ON uhuf.usu_familia_id = uf.id
  JOIN usuario u ON u.id = uhuf.usuario_id
    AND u.excluido = 0 AND u.perfil_id IN (5, 9)
    AND u.data_nascimento IS NOT NULL
    AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
  WHERE uf.excluido = 0
    AND uf.end_bairro_id <> 15955
    ${bairroCityFilter(loc, 'uf.end_bairro_id')}
    AND LOWER(uf.nome) NOT LIKE '%teste%'
    AND LOWER(uf.nome) NOT LIKE '%gestant%'
    AND LOWER(uf.nome) NOT LIKE '%criançs%'
`

/* ── Crianças por monoparentalidade (monoparental_mae_pai? do BI) ────────────
 *   Fonte tb_matriculas_monoparental: esc_processo_matricula (excluido=0,
 *   aluno_mora_com IN Mãe/Pai), distinct por cpf. Lookup por cpf → Mãe/Pai,
 *   ausência → "Não monoparental". Conta _USUARIOS_0_6 (DISTINCT cpf). */
const sqlMonoparental = (loc: LocationFilter) => `
  SELECT
    COUNT(DISTINCT u.cpf)                                          AS total,
    COUNT(DISTINCT CASE WHEN mp.mora = 'Mãe' THEN u.cpf END)       AS mae,
    COUNT(DISTINCT CASE WHEN mp.mora = 'Pai' THEN u.cpf END)       AS pai
  FROM usuario u
  JOIN end_bairro b ON b.id = u.end_bairro_id
  LEFT JOIN (
    SELECT cpf, MAX(aluno_mora_com) AS mora
    FROM esc_processo_matricula
    WHERE excluido = 0 AND aluno_mora_com IN ('Mãe', 'Pai')
    GROUP BY cpf
  ) mp ON mp.cpf = u.cpf
  WHERE u.excluido = 0 AND u.perfil_id IN (5, 9)
    AND b.end_cidade_id <> 283
    ${cityFilter(loc, 'b.end_cidade_id')}
    AND u.nome IS NOT NULL AND u.nome <> ''
    AND u.data_nascimento IS NOT NULL
    AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
`

/* ── Insegurança Alimentar (roteiro_parecer 53, questões 839/840) ─────────────
 *   Com filtro: junta usu_familia (via id da família) para restringir por bairro→cidade. */
const insegFamJoin = (loc: LocationFilter, rrAlias: string, uhufAlias: string, ufAlias: string) =>
  hasFilter(loc)
    ? `JOIN usu_familia ${ufAlias} ON ${ufAlias}.id = COALESCE(${rrAlias}.usu_familia_id, ${uhufAlias}.usu_familia_id)${bairroCityFilter(loc, `${ufAlias}.end_bairro_id`)}`
    : ''
const sqlInseg = (loc: LocationFilter) => `
  SELECT
    COUNT(DISTINCT COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)) AS inseg,
    (
      SELECT COUNT(DISTINCT COALESCE(rr2.usu_familia_id, uhuf2.usu_familia_id))
      FROM roteiro_responder rr2
      LEFT JOIN usuario_has_usu_familia uhuf2 ON uhuf2.id = rr2.usuario_has_usu_familia_id
      ${insegFamJoin(loc, 'rr2', 'uhuf2', 'uf2')}
      WHERE rr2.excluido = 0 AND rr2.roteiro_parecer_id = 53
    ) AS total_parecer
  FROM roteiro_responder rr
  LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
  ${insegFamJoin(loc, 'rr', 'uhuf', 'uf')}
  JOIN roteiro_resposta rrs ON rrs.roteiro_responder_id = rr.id
    AND rrs.excluido = 0
    AND rrs.roteiro_questao_id IN (839, 840)
    AND rrs.resposta_booleana = 1
  WHERE rr.excluido = 0 AND rr.roteiro_parecer_id = 53
`

export async function GET(req: Request) {
  try {
    const loc = parseLocation(req)
    const [totalRows, matriculadosRows, famTotalRows, famCriancaRows, monoRows, insegRows] =
      await Promise.all([
        queryMySQL<{ total: number; creche_total: number; pre_total: number }>(sqlTotal(loc)),
        queryMySQL<{ matriculados: number; creche_mat: number; pre_mat: number }>(sqlMatriculados(loc)),
        queryMySQL<{ total_familias: number }>(sqlFamiliasTotal(loc)),
        queryMySQL<{ familias_crianca: number }>(sqlFamiliasCrianca(loc)),
        queryMySQL<{ total: number; mae: number; pai: number }>(sqlMonoparental(loc)),
        queryMySQL<{ inseg: number; total_parecer: number }>(sqlInseg(loc)),
      ])

    const t          = totalRows[0]
    const m          = matriculadosRows[0]
    const total      = Number(t?.total          ?? 0)
    const matricul   = Number(m?.matriculados    ?? 0)
    const crecheMat  = Number(m?.creche_mat      ?? 0)
    const crescTotal = Number(t?.creche_total    ?? 0)
    const preMat     = Number(m?.pre_mat         ?? 0)
    const preTotal   = Number(t?.pre_total       ?? 0)

    const totalFam   = Number(famTotalRows[0]?.total_familias   ?? 0)
    const famCrianca = Number(famCriancaRows[0]?.familias_crianca ?? 0)
    const monoMae    = Number(monoRows[0]?.mae   ?? 0)
    const monoPai    = Number(monoRows[0]?.pai   ?? 0)
    const monoTotal  = Number(monoRows[0]?.total ?? total)
    const monop      = monoMae + monoPai
    const monoNao    = Math.max(0, monoTotal - monop)
    const inseg      = Number(insegRows[0]?.inseg                ?? 0)
    const totParecer = Number(insegRows[0]?.total_parecer        ?? 0)

    const pct = (n: number, d: number) => d > 0 ? Math.round((n / d) * 10000) / 100 : 0

    return NextResponse.json({
      total,
      insegAlimentar:    inseg,
      pctInsegAlimentar: pct(inseg, totParecer),
      familiasCrianca:    famCrianca,
      pctFamiliasCrianca: pct(famCrianca, totalFam),
      monoparental:       monop,
      pctMonoparental:    pct(monop, total),
      monoparentalDist: [
        { label: 'Não monoparental', value: monoNao, pct: pct(monoNao, monoTotal) },
        { label: 'Mãe',              value: monoMae, pct: pct(monoMae, monoTotal) },
        { label: 'Pai',              value: monoPai, pct: pct(monoPai, monoTotal) },
      ],
      creche:             crecheMat,
      pctCreche:          pct(crecheMat, crescTotal),
      preEscola:          preMat,
      pctPreEscola:       pct(preMat, preTotal),
      taxaMatricula:      matricul,
      pctTaxaMatricula:   pct(matricul, total),
    })
  } catch (err) {
    console.error('[/api/parentalidade-metrics]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
