import { NextResponse } from 'next/server'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, cityFilter, hasFilter, type LocationFilter } from '@/lib/locationFilter'

/**
 * Métricas de Educação (crianças 0-6 anos)
 *
 * Base (_USUARIOS_0_6 do BI):
 *   perfil_id IN (5, 9), end_cidade_id <> 283, nome NOT NULL, age < 7, excluido = 0
 *
 * Matrícula: JOIN direto em escola_turma_has_aluno (evita EXISTS correlated lento)
 *
 * Frequência: SUM(frequencia=1) / COUNT(*) de escola_aluno_has_aula (excluido <> 1)
 *
 * Creche / Pré-escola (ATENDIMENTO_CRECHE% / ATENDIMENTO_PREESCOLA% do BI):
 *   creche:    matriculados age < 4  / total 0-6 age < 4
 *   preescola: matriculados age 4-5  / total 0-6 age 4-5
 *
 * Encaminhamento Intersetorial (ALUNOS_BNCC_ENCAMINHAMENTO_INTER% do BI):
 *   numerador  : distinct usuario_id com analise BNCC E ana_resposta de encaminhamento
 *   denominador: distinct usuario_id com analise BNCC (qualquer resposta)
 */

/* ── Totais por faixa etária (sem JOIN de matrícula) ─────────────────────── */
const sqlTotal = (loc: LocationFilter) => `
  SELECT
    COUNT(DISTINCT u.cpf) AS total,
    SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 4 THEN 1 ELSE 0 END)             AS creche_total,
    SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 4 AND 5 THEN 1 ELSE 0 END) AS pre_total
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

/* ── Matriculados via JOIN direto (sem correlated subquery) ─────────────── */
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

/* ── Frequência: presença / total aulas registradas ─────────────────────────
 *   Sem filtro: agregação global. Com filtro: restringe via aluno → unidade →
 *   usuário → bairro → cidade (eaha.escola_turma_has_aluno_id → etha → uhu → u → b). */
const sqlFreq = (loc: LocationFilter) => hasFilter(loc) ? `
  SELECT
    SUM(CASE WHEN eaha.frequencia = 1 THEN 1 ELSE 0 END) AS presencas,
    COUNT(*)                                               AS total_aulas
  FROM escola_aluno_has_aula eaha
  JOIN escola_turma_has_aluno etha ON etha.id = eaha.escola_turma_has_aluno_id
  JOIN usuario_has_unidade_saude uhu ON uhu.id = etha.usuario_has_unidade_saude_id
  JOIN usuario u ON u.id = uhu.usuario_id
  JOIN end_bairro b ON b.id = u.end_bairro_id
  WHERE eaha.excluido <> 1
    ${cityFilter(loc, 'b.end_cidade_id')}
` : `
  SELECT
    SUM(CASE WHEN eaha.frequencia = 1 THEN 1 ELSE 0 END) AS presencas,
    COUNT(*)                                               AS total_aulas
  FROM escola_aluno_has_aula eaha
  WHERE eaha.excluido <> 1
`

/* ── Matrícula (Sim/Não) por Zona, Cor e Idade Escolar ───────────────────────
 *   "tem matrícula" = existe escola_turma_has_aluno (excluido=0, situacao='ativo')
 *   Cor unificada como no BI: REPLACE(cor,'o','a') + UPPER, blank/undefined → PARDA
 *   Idade escolar (class_idade_escolar do BI), corte fixo 2026-03-31:
 *     idade < 4 → Creche | < 6 → Pré-escola | senão → Ensino Fundamental
 *   Conta por criança (DISTINCT cpf) — agregação cruzada, somada por dimensão na API
 */
const sqlMatriculaBreakdown = (loc: LocationFilter) => `
  SELECT zona, cor, etapa,
    SUM(has_mat)            AS sim,
    COUNT(*) - SUM(has_mat) AS nao,
    COUNT(*)                AS total
  FROM (
    SELECT u.cpf,
      MAX(CASE WHEN b.nome = 'ZONA RURAL' THEN 'rural' ELSE 'urbana' END) AS zona,
      MAX(CASE
        WHEN u.cor IS NULL OR u.cor = '' THEN 'PARDA'
        WHEN UPPER(REPLACE(u.cor, 'o', 'a')) = 'UNDEFINED' THEN 'PARDA'
        ELSE UPPER(REPLACE(u.cor, 'o', 'a'))
      END) AS cor,
      MAX(CASE
        WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, '2026-03-31') < 4 THEN 'Creche'
        WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, '2026-03-31') < 6 THEN 'Pré-escola'
        ELSE 'Ensino Fundamental'
      END) AS etapa,
      MAX(CASE WHEN etha.id IS NOT NULL THEN 1 ELSE 0 END) AS has_mat
    FROM usuario u
    JOIN end_bairro b ON b.id = u.end_bairro_id
    LEFT JOIN usuario_has_unidade_saude uhu ON uhu.usuario_id = u.id
    LEFT JOIN escola_turma_has_aluno etha
      ON etha.usuario_has_unidade_saude_id = uhu.id AND etha.excluido = 0 AND etha.situacao = 'ativo'
    WHERE u.excluido = 0
      AND u.perfil_id IN (5, 9)
      AND b.end_cidade_id <> 283
      ${cityFilter(loc, 'b.end_cidade_id')}
      AND u.nome IS NOT NULL AND u.nome <> ''
      AND u.data_nascimento IS NOT NULL
      AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
    GROUP BY u.cpf
  ) t
  GROUP BY zona, cor, etapa
`

/* ── BNCC: avaliados + encaminhamentos saúde + encaminhamentos assistência ───
 *
 * Espelha exatamente as medidas do modelo semântico Power BI:
 *   ALUNOS_BNCC            → DISTINCTCOUNT(analise_aplicacao.usuario_id)
 *                             WHERE analise.titulo LIKE '%BNCC%'
 *   ALUNOS_BNCC_AVALIACAO  → BNCC WHERE resposta LIKE 'Avaliação%'
 *                             (exceto 'Reavaliação em 3 meses' e 'Avaliação dentro do esperado...')
 *   ALUNOS_BNCC_ACOMPANHAMENTO → BNCC WHERE resposta LIKE 'Acompanhamento%'
 *                             (exceto 'Manter acompanhamento...' e 'Reforçar acompanhamento...')
 */
/* Join obrigatório a usuário + bairro — sempre presente, pois é necessário para
 * aplicar o filtro de criança 0-6 anos (mesma base _USUARIOS_0_6 do BI). */
const BNCC_USER_JOIN = `
  JOIN usuario u ON u.id = aa.usuario_id
  JOIN end_bairro b ON b.id = u.end_bairro_id`

/* Critério de criança 0-6 idêntico a sqlTotal/sqlMatriculados (perfil 5/9, exclui
 * cidade Treinamento 283, nome e nascimento preenchidos, idade < 7). */
const bnccChildWhere = (loc: LocationFilter) => `
        AND u.excluido = 0
        AND u.perfil_id IN (5, 9)
        AND b.end_cidade_id <> 283
        ${cityFilter(loc, 'b.end_cidade_id')}
        AND u.nome IS NOT NULL AND u.nome <> ''
        AND u.data_nascimento IS NOT NULL
        AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7`

const sqlEncam = (loc: LocationFilter) => `
  SELECT
    (
      SELECT COUNT(DISTINCT aa.usuario_id)
      FROM analise_aplicacao aa
      JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
      ${BNCC_USER_JOIN}
      WHERE aa.excluido = 0
        AND aa.usuario_id IS NOT NULL
        AND aa.escola_turma_has_aluno_id IS NOT NULL
        ${bnccChildWhere(loc)}
    ) AS bncc_total,
    (
      SELECT COUNT(DISTINCT aa.usuario_id)
      FROM analise_aplicacao aa
      JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
      JOIN ana_resposta_ana ara ON ara.analise_aplicacao_id = aa.id
      JOIN ana_resposta ar ON ar.id = ara.ana_resposta_id AND ar.excluido = 0
      ${BNCC_USER_JOIN}
      WHERE aa.excluido = 0
        AND aa.usuario_id IS NOT NULL
        AND aa.escola_turma_has_aluno_id IS NOT NULL
        ${bnccChildWhere(loc)}
        AND ar.resposta LIKE 'Avaliação%'
        AND ar.resposta NOT IN (
          'Reavaliação em 3 meses',
          'Avaliação dentro do esperado para a idade, manter acompanhamento da rotina escolar'
        )
    ) AS encam_saude,
    (
      SELECT COUNT(DISTINCT aa.usuario_id)
      FROM analise_aplicacao aa
      JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
      JOIN ana_resposta_ana ara ON ara.analise_aplicacao_id = aa.id
      JOIN ana_resposta ar ON ar.id = ara.ana_resposta_id AND ar.excluido = 0
      ${BNCC_USER_JOIN}
      WHERE aa.excluido = 0
        AND aa.usuario_id IS NOT NULL
        AND aa.escola_turma_has_aluno_id IS NOT NULL
        ${bnccChildWhere(loc)}
        AND ar.resposta LIKE 'Acompanhamento%'
        AND ar.resposta NOT IN (
          'Manter acompanhamento na rotina escolar',
          'Reforçar acompanhamento familiar nas tarefas de casa'
        )
    ) AS encam_assist
`

/* ── Encaminhamentos por especialidade ───────────────────────────────────── */
const sqlEncamEspecialidade = (loc: LocationFilter) => `
    SELECT ar.resposta AS especialidade, COUNT(DISTINCT aa.usuario_id) AS n
    FROM analise_aplicacao aa
    JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
    JOIN ana_resposta_ana ara ON ara.analise_aplicacao_id = aa.id
    JOIN ana_resposta ar ON ar.id = ara.ana_resposta_id AND ar.excluido = 0
    ${BNCC_USER_JOIN}
    WHERE aa.excluido = 0
      AND aa.usuario_id IS NOT NULL
      AND aa.escola_turma_has_aluno_id IS NOT NULL
      ${bnccChildWhere(loc)}
      AND ar.resposta IN (
        'Acompanhamento com psicólogo(a)',
        'Acompanhamento com psicopedagogo(a)',
        'Acompanhamento com assistencia social',
        'Avaliação com Neuropediatra',
        'Avaliação com Fonoaudiólogo(a)',
        'Avaliação com Médico na UBS'
      )
    GROUP BY ar.resposta
    ORDER BY n DESC
  `

export async function GET(req: Request) {
  try {
    const loc = parseLocation(req)
    const [totalRows, matriculadosRows, freqRows, encamRows, breakdownRows, encamEspRows] = await Promise.all([
      queryMySQL<{ total: number; creche_total: number; pre_total: number }>(sqlTotal(loc)),
      queryMySQL<{ matriculados: number; creche_mat: number; pre_mat: number }>(sqlMatriculados(loc)),
      queryMySQL<{ presencas: number; total_aulas: number }>(sqlFreq(loc)),
      queryMySQL<{ bncc_total: number; encam_saude: number; encam_assist: number }>(sqlEncam(loc)),
      queryMySQL<{ zona: string; cor: string; etapa: string; sim: number; nao: number; total: number }>(sqlMatriculaBreakdown(loc)),
      queryMySQL<{ especialidade: string; n: number }>(sqlEncamEspecialidade(loc)),
    ])

    const t          = totalRows[0]
    const m          = matriculadosRows[0]
    const total      = Number(t?.total        ?? 0)
    const matricul   = Number(m?.matriculados  ?? 0)
    const semMatric  = total - matricul
    const crecheMat  = Number(m?.creche_mat    ?? 0)
    const crescTotal = Number(t?.creche_total  ?? 0)
    const preMat     = Number(m?.pre_mat       ?? 0)
    const preTotal   = Number(t?.pre_total     ?? 0)

    const presencas  = Number(freqRows[0]?.presencas   ?? 0)
    const totalAulas = Number(freqRows[0]?.total_aulas ?? 0)
    const bnccTotal   = Number(encamRows[0]?.bncc_total  ?? 0)
    const encamSaude  = Number(encamRows[0]?.encam_saude ?? 0)
    const encamAssist = Number(encamRows[0]?.encam_assist ?? 0)
    const encam       = encamSaude + encamAssist

    const pct = (n: number, d: number) => d > 0 ? Math.round((n / d) * 10000) / 100 : 0

    /* ── Agrega o breakdown cruzado em 3 dimensões ─────────────────────────── */
    type Agg = { sim: number; nao: number; total: number }
    const sumInto = (map: Map<string, Agg>, key: string, sim: number, nao: number) => {
      const a = map.get(key) ?? { sim: 0, nao: 0, total: 0 }
      a.sim += sim; a.nao += nao; a.total += sim + nao
      map.set(key, a)
    }
    const zonaMap  = new Map<string, Agg>()
    const corMap   = new Map<string, Agg>()
    const etapaMap = new Map<string, Agg>()

    for (const r of breakdownRows) {
      const sim = Number(r.sim), nao = Number(r.nao)
      sumInto(zonaMap,  r.zona,  sim, nao)
      sumInto(corMap,   r.cor,   sim, nao)
      sumInto(etapaMap, r.etapa, sim, nao)
    }

    const toRows = (map: Map<string, Agg>) =>
      [...map.entries()].map(([key, a]) => ({
        key,
        sim: a.sim, nao: a.nao, total: a.total,
        pctSim: pct(a.sim, a.total),
        pctNao: pct(a.nao, a.total),
      }))

    const zonaOrder  = ['urbana', 'rural']
    const etapaOrder = ['Creche', 'Pré-escola', 'Ensino Fundamental']

    const matriculaZona  = toRows(zonaMap).sort((a, b) => zonaOrder.indexOf(a.key) - zonaOrder.indexOf(b.key))
    const matriculaCor   = toRows(corMap).sort((a, b) => b.total - a.total)
    const matriculaEtapa = toRows(etapaMap).sort((a, b) => etapaOrder.indexOf(a.key) - etapaOrder.indexOf(b.key))

    return NextResponse.json({
      matriculaZona,
      matriculaCor,
      matriculaEtapa,
      total,
      matriculados:    matricul,
      pctMatriculados: pct(matricul, total),
      semMatricula:    semMatric,
      pctSemMatricula: pct(semMatric, total),
      frequencia:      pct(presencas, totalAulas),
      creche:          crecheMat,
      pctCreche:       pct(crecheMat, crescTotal),
      preEscola:       preMat,
      pctPreEscola:    pct(preMat, preTotal),
      bnccTotal,
      encamIntersetorial:    encam,
      pctEncamIntersetorial: pct(encam, bnccTotal),
      encamSaude,   pctEncamSaude:   pct(encamSaude,  bnccTotal),
      encamAssist,  pctEncamAssist:  pct(encamAssist, bnccTotal),
      encamEspecialidade: encamEspRows.map(r => ({
        label: String(r.especialidade),
        n: Number(r.n),
        pct: pct(Number(r.n), bnccTotal),
      })),
    })
  } catch (err) {
    console.error('[/api/educacao-metrics]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
