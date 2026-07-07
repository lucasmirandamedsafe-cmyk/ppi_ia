import { NextResponse } from 'next/server'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, cityFilter, type LocationFilter } from '@/lib/locationFilter'

/**
 * IMPLANTAÇÃO — replica o displayFolder IMPLANTACAO do modelo semântico (Power BI).
 *
 * ⚠ Os nomes de tabela do modelo semântico são ALIASES do Power Query. As tabelas
 * reais no MySQL dbprimeirainfancia são outras (validado pelos agentes Maestri):
 *   modelo `unidade_saude_cadastro`  → real `unidade_saude`
 *   modelo `perfil_unidade`/`perfil_cadastro` → real `perfil`
 *   modelo `end_cidade_unidade`      → real `end_cidade`
 *   `area_atuacao` NÃO existe em unidade_saude: vem de
 *     unidade_saude.unidade_tipo_id → unidade_tipo.id → unidade_tipo.area_atuacao
 *   valores da coluna (sem acento/underscore): 'SAUDE', 'EDUCACAO', 'ASSISTENCIA_SOCIAL'
 *                                              (+ 'ADMINISTRATIVA', 'PPAIC', NULL)
 *
 * Medidas base (tables/_medidas.tmdl):
 *   PROFISSIONAIS_CADASTRADOS  = DISTINCTCOUNT(usuario[cpf]) com cpf<>'', excluindo
 *                                perfil_na_unidade_id (perfil.id) IN {1,5,6,9,54,10}
 *   PROFISSIONAIS_SAUDE/EDUC/ASSIST = idem, filtrado por unidade_tipo.area_atuacao
 *   UNIDADES_CADASTRADAS       = DISTINCTCOUNT(unidade_saude.id)  (sem filtro de excluído)
 *   SOLICITACOES_CADASTRADO    = DISTINCTCOUNT(usu_cadastro[id]) com excluido=0,
 *                                excluindo perfil_id IN {1,5,6,9,54,10};
 *                                status: Aprovado / Aguardando análise / Reprovado
 *
 * Filtros de localização: cityFilter(loc, '<col end_cidade_id>') — end_cidade é real.
 */

const PERFIS_EXCLUIDOS = '(1, 5, 6, 9, 54, 10)'

const AREA_KEY = (a: string | null): 'saude' | 'educacao' | 'assistencia' | null => {
  switch ((a ?? '').toUpperCase()) {
    case 'SAUDE':              return 'saude'
    case 'EDUCACAO':           return 'educacao'
    case 'ASSISTENCIA_SOCIAL': return 'assistencia'
    default:                   return null
  }
}

/* rótulo amigável para as áreas de atuação (valores crus vêm sem acento) */
const AREA_LABEL = (a: string | null): string => {
  switch ((a ?? '').toUpperCase()) {
    case 'SAUDE':              return 'Saúde'
    case 'EDUCACAO':           return 'Educação'
    case 'ASSISTENCIA_SOCIAL': return 'Assistência Social'
    case 'PPAIC':              return 'PPAIC'
    case 'ADMINISTRATIVA':     return 'Administrativa'
    default:                   return a ?? 'Sem área'
  }
}

/* ───────────────── PROFISSIONAIS CADASTRADOS ───────────────── */
const BASE_PROF = `
  FROM usuario u
  JOIN usuario_has_unidade_saude uhu ON uhu.usuario_id = u.id AND uhu.excluido = 0
  JOIN unidade_saude us ON us.id = uhu.unidade_saude_id AND us.excluido = 0
`
const WHERE_PROF = (loc: LocationFilter) => `
  WHERE u.cpf <> '' AND u.excluido = 0
    AND uhu.perfil_na_unidade_id NOT IN ${PERFIS_EXCLUIDOS}
    ${cityFilter(loc, 'us.end_cidade_id')}
`

const sqlProfArea = (loc: LocationFilter) => `
  SELECT
    COUNT(DISTINCT CASE WHEN ut.area_atuacao='SAUDE'              THEN u.cpf END) AS saude,
    COUNT(DISTINCT CASE WHEN ut.area_atuacao='EDUCACAO'           THEN u.cpf END) AS educacao,
    COUNT(DISTINCT CASE WHEN ut.area_atuacao='ASSISTENCIA_SOCIAL' THEN u.cpf END) AS assistencia,
    COUNT(DISTINCT u.cpf)                                                          AS total
  ${BASE_PROF}
  JOIN unidade_tipo ut ON ut.id = us.unidade_tipo_id
  ${WHERE_PROF(loc)}
`

const sqlProfCidade = (loc: LocationFilter) => `
  SELECT ec.nome AS cidade,
    COUNT(DISTINCT CASE WHEN ut.area_atuacao='SAUDE'              THEN u.cpf END) AS saude,
    COUNT(DISTINCT CASE WHEN ut.area_atuacao='EDUCACAO'           THEN u.cpf END) AS educacao,
    COUNT(DISTINCT CASE WHEN ut.area_atuacao='ASSISTENCIA_SOCIAL' THEN u.cpf END) AS assistencia,
    COUNT(DISTINCT u.cpf)                                                          AS total
  ${BASE_PROF}
  JOIN unidade_tipo ut ON ut.id = us.unidade_tipo_id
  JOIN end_cidade   ec ON ec.id = us.end_cidade_id
  ${WHERE_PROF(loc)}
  GROUP BY ec.nome
  ORDER BY total DESC
`

const sqlProfPerfil = (loc: LocationFilter) => `
  SELECT p.nome AS perfil, COUNT(DISTINCT u.cpf) AS total
  ${BASE_PROF}
  JOIN perfil p ON p.id = uhu.perfil_na_unidade_id
  ${WHERE_PROF(loc)}
  GROUP BY p.nome
  ORDER BY total DESC
`

/* ───────────────── UNIDADES CADASTRADAS ───────────────── */
/* Medida fiel: sem filtro de excluído (o partition M de unidade_saude não filtra). */
const sqlUnidArea = (loc: LocationFilter) => `
  SELECT ut.area_atuacao AS area, COUNT(DISTINCT us.id) AS total
  FROM unidade_saude us
  LEFT JOIN unidade_tipo ut ON ut.id = us.unidade_tipo_id
  WHERE 1=1 ${cityFilter(loc, 'us.end_cidade_id')}
  GROUP BY ut.area_atuacao
`

const sqlUnidCidade = (loc: LocationFilter) => `
  SELECT ec.nome AS cidade, COUNT(DISTINCT us.id) AS total
  FROM unidade_saude us
  JOIN end_cidade ec ON ec.id = us.end_cidade_id
  WHERE 1=1 ${cityFilter(loc, 'us.end_cidade_id')}
  GROUP BY ec.nome
  ORDER BY total DESC
`

/* ───────────────── SOLICITAÇÕES DE CADASTRO ───────────────── */
const BASE_SOL = `
  FROM usu_cadastro sc
  LEFT JOIN unidade_saude us ON us.id = sc.unidade_saude_id
`
const WHERE_SOL = (loc: LocationFilter) => `
  WHERE sc.excluido = 0
    AND sc.perfil_id NOT IN ${PERFIS_EXCLUIDOS}
    ${cityFilter(loc, 'us.end_cidade_id')}
`

const sqlSolStatus = (loc: LocationFilter) => `
  SELECT sc.status AS status, COUNT(DISTINCT sc.id) AS total
  ${BASE_SOL} ${WHERE_SOL(loc)}
  GROUP BY sc.status
  ORDER BY total DESC
`

/* solicitações por área de atuação (via unidade_tipo) — inclui PPAIC */
const sqlSolArea = (loc: LocationFilter) => `
  SELECT ut.area_atuacao AS area, COUNT(DISTINCT sc.id) AS total
  ${BASE_SOL}
  LEFT JOIN unidade_tipo ut ON ut.id = us.unidade_tipo_id
  ${WHERE_SOL(loc)}
  GROUP BY ut.area_atuacao
  ORDER BY total DESC
`

const sqlSolCidade = (loc: LocationFilter) => `
  SELECT ec.nome AS cidade, COUNT(DISTINCT sc.id) AS total
  ${BASE_SOL}
  JOIN end_cidade ec ON ec.id = us.end_cidade_id
  ${WHERE_SOL(loc)}
  GROUP BY ec.nome
  ORDER BY total DESC
`

const sqlSolTerritorio = (loc: LocationFilter) => `
  SELECT t.nome AS territorio, COUNT(DISTINCT sc.id) AS total
  ${BASE_SOL}
  JOIN end_cidade ec ON ec.id = us.end_cidade_id
  JOIN territorio  t ON t.id = ec.territorio_id
  ${WHERE_SOL(loc)}
  GROUP BY t.nome
  ORDER BY total DESC
`

const sqlSolPerfil = (loc: LocationFilter) => `
  SELECT p.nome AS perfil, COUNT(DISTINCT sc.id) AS total
  ${BASE_SOL}
  JOIN perfil p ON p.id = sc.perfil_id
  ${WHERE_SOL(loc)}
  GROUP BY p.nome
  ORDER BY total DESC
`

export async function GET(req: Request) {
  try {
    const loc = parseLocation(req)
    const [
      profAreaRows, profCidadeRows, profPerfilRows,
      unidAreaRows, unidCidadeRows,
      solStatusRows, solAreaRows, solCidadeRows, solTerritorioRows, solPerfilRows,
    ] = await Promise.all([
      queryMySQL<{ saude: number; educacao: number; assistencia: number; total: number }>(sqlProfArea(loc)),
      queryMySQL<{ cidade: string; saude: number; educacao: number; assistencia: number; total: number }>(sqlProfCidade(loc)),
      queryMySQL<{ perfil: string; total: number }>(sqlProfPerfil(loc)),
      queryMySQL<{ area: string; total: number }>(sqlUnidArea(loc)),
      queryMySQL<{ cidade: string; total: number }>(sqlUnidCidade(loc)),
      queryMySQL<{ status: string; total: number }>(sqlSolStatus(loc)),
      queryMySQL<{ area: string; total: number }>(sqlSolArea(loc)),
      queryMySQL<{ cidade: string; total: number }>(sqlSolCidade(loc)),
      queryMySQL<{ territorio: string; total: number }>(sqlSolTerritorio(loc)),
      queryMySQL<{ perfil: string; total: number }>(sqlSolPerfil(loc)),
    ])

    const pa = profAreaRows[0]
    const profArea = {
      saude:       Number(pa?.saude       ?? 0),
      educacao:    Number(pa?.educacao    ?? 0),
      assistencia: Number(pa?.assistencia ?? 0),
      total:       Number(pa?.total       ?? 0),
    }

    /* unidades por área (só as 3 do card) + total (todas as áreas) */
    const unidArea = { saude: 0, educacao: 0, assistencia: 0 }
    let unidTotal = 0
    unidAreaRows.forEach(r => {
      const t = Number(r.total); unidTotal += t
      const k = AREA_KEY(r.area); if (k) unidArea[k] += t
    })

    const solPorStatus = solStatusRows.map(r => ({ status: r.status ?? 'Sem status', total: Number(r.total) }))
    const solTotal = solPorStatus.reduce((s, r) => s + r.total, 0)

    return NextResponse.json({
      profissionais: {
        porArea: profArea,
        porCidade: profCidadeRows.map(r => ({
          cidade: r.cidade,
          saude: Number(r.saude), educacao: Number(r.educacao),
          assistencia: Number(r.assistencia), total: Number(r.total),
        })),
        porPerfil: profPerfilRows.filter(r => r.perfil).map(r => ({ perfil: r.perfil, total: Number(r.total) })),
      },
      unidades: {
        total: unidTotal,
        porArea: unidArea,
        porCidade: unidCidadeRows.filter(r => r.cidade).map(r => ({ cidade: r.cidade, total: Number(r.total) })),
      },
      solicitacoes: {
        total: solTotal,
        porStatus: solPorStatus,
        porArea: solAreaRows
          .filter(r => r.area)
          .map(r => ({ area: AREA_LABEL(r.area), total: Number(r.total) })),
        porCidade: solCidadeRows.filter(r => r.cidade).map(r => ({ cidade: r.cidade, total: Number(r.total) })),
        porTerritorio: solTerritorioRows.filter(r => r.territorio).map(r => ({ territorio: r.territorio, total: Number(r.total) })),
        porPerfil: solPerfilRows.filter(r => r.perfil).map(r => ({ perfil: r.perfil, total: Number(r.total) })),
      },
    })
  } catch (err) {
    console.error('[/api/implantacao-metrics]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
