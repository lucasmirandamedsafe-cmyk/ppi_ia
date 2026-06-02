import { NextResponse } from 'next/server'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, cityFilter, hasFilter, type LocationFilter } from '@/lib/locationFilter'

const SOCIAL = [
  'Acompanhamento com psicopedagogo(a)',
  'Acompanhamento com psicólogo(a)',
  'Acompanhamento com assistencia social',
]
const SAUDE = [
  'Avaliação com Neuropediatra',
  'Avaliação com Fonoaudiólogo(a)',
  'Avaliação com Médico na UBS',
]
const ESPECIALIDADES_DETALHE = [
  'Acompanhamento com psicopedagogo(a)',
  'Acompanhamento com psicólogo(a)',
  'Avaliação com Neuropediatra',
  'Avaliação com Fonoaudiólogo(a)',
]

const toSql = (arr: string[]) => arr.map(s => `'${s.replace(/'/g, "''")}'`).join(',')
const ALL = [...SOCIAL, ...SAUDE]

const userJoin = (loc: LocationFilter) =>
  hasFilter(loc)
    ? `JOIN usuario u ON u.id = aa.usuario_id JOIN end_bairro b ON b.id = u.end_bairro_id`
    : `JOIN usuario u ON u.id = aa.usuario_id`

const cityClause = (loc: LocationFilter) =>
  hasFilter(loc) ? cityFilter(loc, 'b.end_cidade_id') : ''

/* Encaminhamentos por faixa de idade (1-6 anos) */
const sqlPorIdade = (loc: LocationFilter) => `
  SELECT
    TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) AS idade,
    SUM(CASE WHEN ar.resposta IN (${toSql(SOCIAL)}) THEN 1 ELSE 0 END) AS social,
    SUM(CASE WHEN ar.resposta IN (${toSql(SAUDE)})  THEN 1 ELSE 0 END) AS saude
  FROM analise_aplicacao aa
  JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
  JOIN ana_resposta_ana ara ON ara.analise_aplicacao_id = aa.id
  JOIN ana_resposta ar ON ar.id = ara.ana_resposta_id AND ar.excluido = 0
    AND ar.resposta IN (${toSql(ALL)})
  ${userJoin(loc)}
  WHERE aa.excluido = 0 AND aa.usuario_id IS NOT NULL
    ${cityClause(loc)}
    AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 1 AND 6
  GROUP BY idade ORDER BY idade
`

/* Total avaliados BNCC por idade (denominador) */
const sqlTotalBnccPorIdade = (loc: LocationFilter) => `
  SELECT
    TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) AS idade,
    COUNT(DISTINCT aa.usuario_id) AS total_bncc
  FROM analise_aplicacao aa
  JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
  ${userJoin(loc)}
  WHERE aa.excluido = 0 AND aa.usuario_id IS NOT NULL
    ${cityClause(loc)}
    AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 1 AND 6
  GROUP BY idade ORDER BY idade
`

/* Encaminhamentos por especialidade específica */
const sqlPorEspecialidade = (loc: LocationFilter) => `
  SELECT ar.resposta AS especialidade, COUNT(DISTINCT aa.usuario_id) AS total
  FROM analise_aplicacao aa
  JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
  JOIN ana_resposta_ana ara ON ara.analise_aplicacao_id = aa.id
  JOIN ana_resposta ar ON ar.id = ara.ana_resposta_id AND ar.excluido = 0
    AND ar.resposta IN (${toSql(ESPECIALIDADES_DETALHE)})
  ${userJoin(loc)}
  WHERE aa.excluido = 0 AND aa.usuario_id IS NOT NULL
    ${cityClause(loc)}
  GROUP BY ar.resposta
`

/* Total global BNCC (denominador para especialidade) */
const sqlTotalGlobal = (loc: LocationFilter) => `
  SELECT COUNT(DISTINCT aa.usuario_id) AS total_bncc
  FROM analise_aplicacao aa
  JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
  ${userJoin(loc)}
  WHERE aa.excluido = 0 AND aa.usuario_id IS NOT NULL ${cityClause(loc)}
`

export async function GET(req: Request) {
  try {
    const loc = parseLocation(req)
    const [idadeRows, bnccIdadeRows, espRows, globalRows] = await Promise.all([
      queryMySQL<{ idade: number; social: number; saude: number }>(sqlPorIdade(loc)),
      queryMySQL<{ idade: number; total_bncc: number }>(sqlTotalBnccPorIdade(loc)),
      queryMySQL<{ especialidade: string; total: number }>(sqlPorEspecialidade(loc)),
      queryMySQL<{ total_bncc: number }>(sqlTotalGlobal(loc)),
    ])

    const pct = (n: number, d: number) => d > 0 ? Math.round((n / d) * 10000) / 100 : 0
    const totalBncc = Number(globalRows[0]?.total_bncc ?? 0)

    const bnccMap = Object.fromEntries(bnccIdadeRows.map(r => [Number(r.idade), Number(r.total_bncc)]))

    const porIdade = idadeRows.map(r => {
      const idade = Number(r.idade)
      const total = bnccMap[idade] ?? 0
      const social = Number(r.social)
      const saude = Number(r.saude)
      return {
        idade,
        social, pctSocial: pct(social, total),
        saude,  pctSaude:  pct(saude,  total),
        total,
      }
    })

    const porEspecialidade = espRows.map(r => ({
      especialidade: r.especialidade,
      total: Number(r.total),
      pct: pct(Number(r.total), totalBncc),
      tipo: SOCIAL.includes(r.especialidade) ? 'social' : 'saude' as 'social' | 'saude',
    }))

    return NextResponse.json({ porIdade, porEspecialidade, totalBncc })
  } catch (err) {
    console.error('[/api/avaliacoes-bncc-metrics]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
