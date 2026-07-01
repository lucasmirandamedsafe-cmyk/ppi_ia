import { NextResponse } from 'next/server'
import { executeQuery } from '@/lib/postgres'

// A tabela `mortalidade_materna_completa_pi` tem mojibake nos acentos
// (ex.: "infecç�o", "presum�vel"). Por isso usamos LIKE com patterns
// que capturam as duas variantes (com e sem acento) e excluímos MIF.
// A coluna do ano nesta tabela é "ano (uid)" (e não "ano").

function sqlPorAno(cidade?: string) {
  const filtro = cidade ? `AND m."localidade (nome)" = '${cidade.replace(/'/g, "''")}'` : ''
  return `
    SELECT
      m."ano (uid)" AS ano,
      SUM(m.valor)::int AS obitos,
      SUM(n.valor)::int AS nascidos,
      ROUND(SUM(m.valor)::numeric / NULLIF(SUM(n.valor), 0) * 100000, 1) AS taxa
    FROM mortalidade_materna_completa_pi m
    JOIN tb_fat_gov_nascidos_vivos n ON n.chave = m.chave
    WHERE m."indicador (nome)" = 'Maternos declarados'
      AND m."indicador (nome)" NOT LIKE '%MIF%' AND m."indicador (nome)" NOT LIKE '%mif%'
      ${filtro}
    GROUP BY m."ano (uid)"
    ORDER BY m."ano (uid)"
  `
}

function sqlPorCidade(cidade?: string) {
  if (cidade) return null // gráfico por cidade não faz sentido com 1 cidade
  return `
    SELECT
      m."localidade (nome)" AS cidade,
      SUM(m.valor)::int AS obitos,
      ROUND(SUM(m.valor)::numeric / NULLIF(SUM(n.valor), 0) * 100000, 1) AS taxa
    FROM mortalidade_materna_completa_pi m
    JOIN tb_fat_gov_nascidos_vivos n ON n.chave = m.chave
    WHERE m."indicador (nome)" = 'Maternos declarados'
      AND m."indicador (nome)" NOT LIKE '%MIF%' AND m."indicador (nome)" NOT LIKE '%mif%'
      AND m."ano (uid)" = (SELECT MAX("ano (uid)") FROM mortalidade_materna_completa_pi)
    GROUP BY m."localidade (nome)"
    HAVING SUM(m.valor) > 0
    ORDER BY obitos DESC, taxa DESC
    LIMIT 10
  `
}

// NOVA: breakdown por causa obstétrica (ano mais recente).
// "obst%tricas" tolera mojibake no "é"; "circulat%" casa com "circulatório"
// (NÃO usar "circular%", que não casa). "infec%" casa com "infecção"/"infecç�o".
function sqlPorCausa(cidade?: string) {
  const filtro = cidade ? `AND m."localidade (nome)" = '${cidade.replace(/'/g, "''")}'` : ''
  const anoAtual = `(SELECT MAX(m2."ano (uid)") FROM mortalidade_materna_completa_pi m2 WHERE m2."categoria (nome)" LIKE 'Notifica%mulheres')`
  return `
    SELECT
      COALESCE(SUM(CASE WHEN m."indicador (nome)" = 'Maternos declarados' THEN m.valor END), 0)::int AS total_maternos,
      COALESCE(SUM(CASE WHEN m."indicador (nome)" LIKE 'Com causas obst%tricas diretas' AND m."indicador (nome)" NOT LIKE 'Com causas obst%tricas diretas -%' THEN m.valor END), 0)::int AS diretas,
      COALESCE(SUM(CASE WHEN m."indicador (nome)" LIKE 'Com causas obst%tricas diretas - aborto%' THEN m.valor END), 0)::int AS aborto,
      COALESCE(SUM(CASE WHEN m."indicador (nome)" LIKE 'Com causas obst%tricas diretas - hemorragia%' THEN m.valor END), 0)::int AS hemorragia,
      COALESCE(SUM(CASE WHEN m."indicador (nome)" LIKE 'Com causas obst%tricas diretas - hipertens%' THEN m.valor END), 0)::int AS hipertensao,
      COALESCE(SUM(CASE WHEN m."indicador (nome)" LIKE 'Com causas obst%tricas diretas - infec%' THEN m.valor END), 0)::int AS infeccao,
      COALESCE(SUM(CASE WHEN m."indicador (nome)" LIKE 'Com causas obst%tricas indiretas' AND m."indicador (nome)" NOT LIKE 'Com causas obst%tricas indiretas -%' THEN m.valor END), 0)::int AS indiretas,
      COALESCE(SUM(CASE WHEN m."indicador (nome)" LIKE 'Com causas obst%tricas indiretas - aids%' THEN m.valor END), 0)::int AS aids,
      COALESCE(SUM(CASE WHEN m."indicador (nome)" LIKE 'Com causas obst%tricas indiretas - doen%circulat%' THEN m.valor END), 0)::int AS circulatorio,
      COALESCE(SUM(CASE WHEN m."indicador (nome)" LIKE 'Com causas obst%tricas n%especificadas%' THEN m.valor END), 0)::int AS nao_especificadas
    FROM mortalidade_materna_completa_pi m
    WHERE m."indicador (nome)" NOT LIKE '%MIF%' AND m."indicador (nome)" NOT LIKE '%mif%'
      AND m."estatistica (nome)" = 'Número de óbitos'
      AND m."ano (uid)" = ${anoAtual}
      ${filtro}
  `
}

// NOVA: evolução por ano de diretas vs indiretas (não só o ano mais recente).
// Mesmos patterns mojibake-tolerantes de sqlPorCausa ("obst%tricas").
function sqlPorCausaPorAno(cidade?: string) {
  const filtro = cidade ? `AND m."localidade (nome)" = '${cidade.replace(/'/g, "''")}'` : ''
  return `
    SELECT
      m."ano (uid)" AS ano,
      COALESCE(SUM(CASE WHEN m."indicador (nome)" LIKE 'Com causas obst%tricas diretas' AND m."indicador (nome)" NOT LIKE 'Com causas obst%tricas diretas -%' THEN m.valor ELSE 0 END), 0)::int AS diretas,
      COALESCE(SUM(CASE WHEN m."indicador (nome)" LIKE 'Com causas obst%tricas indiretas' AND m."indicador (nome)" NOT LIKE 'Com causas obst%tricas indiretas -%' THEN m.valor ELSE 0 END), 0)::int AS indiretas,
      COALESCE(SUM(CASE WHEN m."indicador (nome)" = 'Maternos declarados' THEN m.valor ELSE 0 END), 0)::int AS total
    FROM mortalidade_materna_completa_pi m
    WHERE m."indicador (nome)" NOT LIKE '%MIF%' AND m."indicador (nome)" NOT LIKE '%mif%'
      AND m."estatistica (nome)" = 'Número de óbitos'
      ${filtro}
    GROUP BY m."ano (uid)"
    ORDER BY m."ano (uid)"
  `
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const cidade = searchParams.get('cidade') ?? undefined

  try {
    const sqlCidade = sqlPorCidade(cidade)
    const [porAno, porCidade, porCausa, porCausaPorAno] = await Promise.all([
      executeQuery(sqlPorAno(cidade)),
      sqlCidade ? executeQuery(sqlCidade) : Promise.resolve([]),
      executeQuery(sqlPorCausa(cidade)),
      executeQuery(sqlPorCausaPorAno(cidade)),
    ])

    const anoRecente = porAno.at(-1)
    const causaRow = porCausa[0] ?? {}

    return NextResponse.json({
      cidade: cidade ?? null,
      anoRecente: anoRecente?.ano ?? null,
      obitos: Number(anoRecente?.obitos ?? 0),
      taxa: Number(anoRecente?.taxa ?? 0),
      porAno: porAno.map((r) => ({
        ano: Number(r.ano),
        taxa: Number(r.taxa),
        obitos: Number(r.obitos),
      })),
      porCidade: porCidade.map((r) => ({
        cidade: String(r.cidade),
        taxa: Number(r.taxa),
        obitos: Number(r.obitos),
      })),
      porCausaPorAno: porCausaPorAno.map((r) => ({
        ano: Number(r.ano),
        diretas: Number(r.diretas),
        indiretas: Number(r.indiretas),
        total: Number(r.total),
      })),
      porCausa: {
        total: Number(causaRow.total_maternos ?? 0),
        diretas: Number(causaRow.diretas ?? 0),
        aborto: Number(causaRow.aborto ?? 0),
        hemorragia: Number(causaRow.hemorragia ?? 0),
        hipertensao: Number(causaRow.hipertensao ?? 0),
        infeccao: Number(causaRow.infeccao ?? 0),
        indiretas: Number(causaRow.indiretas ?? 0),
        aids: Number(causaRow.aids ?? 0),
        circulatorio: Number(causaRow.circulatorio ?? 0),
        naoEspecificadas: Number(causaRow.nao_especificadas ?? 0),
      },
    })
  } catch (err) {
    console.error('mortalidade-materna-metrics:', err)
    return NextResponse.json({ error: 'Erro ao buscar dados' }, { status: 500 })
  }
}
