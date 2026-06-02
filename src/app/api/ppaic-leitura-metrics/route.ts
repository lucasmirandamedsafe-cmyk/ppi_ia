import { NextResponse } from 'next/server'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, cityFilter, hasFilter, type LocationFilter } from '@/lib/locationFilter'

/*
 * PPAIC – Acompanhamento do Desenvolvimento da Leitura (analise_id = 111)
 *
 * Elegíveis = alunos ATIVOS em turmas onde o PPAIC foi efetivamente APLICADO
 * (escola_analise_aplicada.analise_id = 111), via escola_turma_has_disciplina.
 * Isso replica exatamente o denominador do BI (turmas que iniciaram a avaliação).
 *
 * Questões (ana_questao_id → sigla):
 *   2127 NRL, 2128 RAL, 2129 RA, 2130 RS, 2131 LP, 2132 LTSF, 2133 LTCF, 2134 PCD
 */

const ANALISE_ID = 111
const SERIES_ELEGIVEIS = [6, 7]

const cityJoinEtha = (loc: LocationFilter) => hasFilter(loc)
  ? `JOIN usuario_has_unidade_saude uhu ON uhu.id = etha.usuario_has_unidade_saude_id
     JOIN usuario u ON u.id = uhu.usuario_id
     JOIN end_bairro b ON b.id = u.end_bairro_id`
  : ''

const cityClauseEtha = (loc: LocationFilter) =>
  hasFilter(loc) ? cityFilter(loc, 'b.end_cidade_id') : ''

/*
 * Elegíveis = alunos ativos em turmas ativas das séries 6 e 7
 * (1º e 2º ANO do Ensino Fundamental).
 * Filtros aplicados: etha.excluido=0, situacao='ativo',
 *   et.excluido=0, et.status='ativo',
 *   esv.excluido=0, esv.status='ativo'.
 */
const sqlElegiveis = (loc: LocationFilter) => `
  SELECT COUNT(DISTINCT etha.id) AS elegiveis
  FROM escola_turma_has_aluno etha
  JOIN escola_turma et
    ON et.id = etha.escola_turma_id
    AND et.excluido = 0
    AND et.ano = YEAR(CURDATE())
  JOIN escola_serie_vinculada esv
    ON esv.id = et.escola_serie_vinculada_id
    AND esv.excluido = 0
  ${cityJoinEtha(loc)}
  WHERE etha.excluido = 0 AND etha.situacao = 'ativo'
    AND esv.escola_serie_id IN (${SERIES_ELEGIVEIS.join(',')})
    ${cityClauseEtha(loc)}
`

/* Alunos avaliados: com analise_aplicacao para analise 111 */
const sqlAvaliados = (loc: LocationFilter) => `
  SELECT COUNT(DISTINCT aa.escola_turma_has_aluno_id) AS avaliados
  FROM analise_aplicacao aa
  ${hasFilter(loc)
    ? `JOIN escola_turma_has_aluno etha ON etha.id = aa.escola_turma_has_aluno_id
       JOIN usuario_has_unidade_saude uhu ON uhu.id = etha.usuario_has_unidade_saude_id
       JOIN usuario u ON u.id = uhu.usuario_id
       JOIN end_bairro b ON b.id = u.end_bairro_id`
    : ''}
  WHERE aa.analise_id = ${ANALISE_ID} AND aa.excluido = 0
    AND aa.escola_turma_has_aluno_id IS NOT NULL
    ${hasFilter(loc) ? cityFilter(loc, 'b.end_cidade_id') : ''}
`

/* Respostas Sim/Não por questão entre os avaliados */
const sqlRespostas = (loc: LocationFilter) => `
  SELECT
    aq.id AS questao_id,
    aq.questao,
    SUM(CASE WHEN ar.resposta = 'Sim' THEN 1 ELSE 0 END) AS sim,
    SUM(CASE WHEN ar.resposta = 'Não' THEN 1 ELSE 0 END) AS nao,
    COUNT(*) AS total
  FROM analise_aplicacao aa
  JOIN ana_resposta_ana ara ON ara.analise_aplicacao_id = aa.id
  JOIN ana_resposta ar ON ar.id = ara.ana_resposta_id AND ar.excluido = 0
  JOIN ana_questao aq ON aq.id = ar.ana_questao_id
    AND aq.id IN (2127, 2128, 2129, 2130, 2131, 2132, 2133, 2134)
  ${hasFilter(loc)
    ? `JOIN escola_turma_has_aluno etha ON etha.id = aa.escola_turma_has_aluno_id
       JOIN usuario_has_unidade_saude uhu ON uhu.id = etha.usuario_has_unidade_saude_id
       JOIN usuario u ON u.id = uhu.usuario_id
       JOIN end_bairro b ON b.id = u.end_bairro_id`
    : ''}
  WHERE aa.analise_id = ${ANALISE_ID} AND aa.excluido = 0
    AND aa.escola_turma_has_aluno_id IS NOT NULL
    ${hasFilter(loc) ? cityFilter(loc, 'b.end_cidade_id') : ''}
  GROUP BY aq.id, aq.questao
  ORDER BY aq.id
`

const SIGLA_ORDER = ['RS','RAL','RA','PCD','NRL','LTSF','LTCF','LP']
function getSigla(questao: string): string {
  const m = questao.match(/^([A-Z]+):/)
  return m ? m[1] : questao.substring(0, 4)
}

export async function GET(req: Request) {
  try {
    const loc = parseLocation(req)
    const [eleg, aval, respRows] = await Promise.all([
      queryMySQL<{ elegiveis: number }>(sqlElegiveis(loc)),
      queryMySQL<{ avaliados: number }>(sqlAvaliados(loc)),
      queryMySQL<{ questao_id: number; questao: string; sim: number; nao: number; total: number }>(sqlRespostas(loc)),
    ])

    const pct = (n: number, d: number) => d > 0 ? Math.round((n / d) * 10000) / 100 : 0

    const elegiveis = Number(eleg[0]?.elegiveis ?? 0)
    const avaliados = Number(aval[0]?.avaliados ?? 0)

    const respostas = respRows
      .map(r => {
        const sigla = getSigla(r.questao.trim())
        const sim = Number(r.sim)
        const nao = Number(r.nao)
        const total = sim + nao
        return {
          questao_id: Number(r.questao_id),
          sigla,
          questao: r.questao.trim(),
          sim, nao, total,
          pctSim: pct(sim, total),
          pctNao: pct(nao, total),
        }
      })
      .sort((a, b) => SIGLA_ORDER.indexOf(a.sigla) - SIGLA_ORDER.indexOf(b.sigla))

    return NextResponse.json({
      elegiveis,
      avaliados,
      pctAvaliados: pct(avaliados, elegiveis),
      respostas,
    })
  } catch (err) {
    console.error('[/api/ppaic-leitura-metrics]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
