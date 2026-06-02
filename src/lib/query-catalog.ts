/**
 * Catálogo de queries do BI disponíveis para o chat text-to-SQL.
 *
 * Cada template encapsula o SQL de uma rota BI existente e retorna dados
 * tabulares (array de objetos planos) prontos para o AI gerar insights e gráficos.
 *
 * MySQL:      dados operacionais PPI (famílias, crianças, gestantes, etc.)
 * PostgreSQL: dados DATASUS públicos (mortalidade, vacinas, nascidos vivos)
 */

import { queryMySQL } from './mysql'
import { executeQuery } from './postgres'
import { cityFilter, bairroCityFilter, hasFilter, type LocationFilter } from './locationFilter'

export interface CatalogParams {
  /** ID numérico da cidade (para queries MySQL). Vem de resolveCityName(). */
  cidadeId?: number
  /** Nome da cidade como string (para queries PostgreSQL). */
  cidadeNome?: string
  /** ID numérico do território (para queries MySQL). */
  territorioId?: number
  /** Nome da vacina específica (para cobertura-vacinal). */
  vacina?: string
  /** Grupo etário (para mortalidade-infantil). */
  grupo?: 'Infantil' | 'Neonatal' | 'Pós-neonatal'
}

export interface QueryTemplate {
  id: string
  /** Descrição para o AI selecionar o template correto. */
  description: string
  db: 'mysql' | 'postgres'
  execute(params: CatalogParams): Promise<Record<string, unknown>[]>
}

/* ── Helpers ──────────────────────────────────────────────────────────────── */

function toLoc(p: CatalogParams): LocationFilter {
  return {
    cidade:     p.cidadeId,
    territorio: p.territorioId,
  }
}

const pct = (n: number, d: number) => d > 0 ? Math.round((n / d) * 10000) / 100 : 0

/* ══════════════════════════════════════════════════════════════════════════ */
/* 1. DEMOGRAFIAS — crianças 0-6 e gestantes (MySQL)                         */
/* ══════════════════════════════════════════════════════════════════════════ */

const baseCriancas = (loc: LocationFilter) => `
  FROM usuario u
  JOIN end_bairro b ON b.id = u.end_bairro_id
  WHERE u.excluido = 0
    AND u.perfil_id IN (5, 9)
    AND b.end_cidade_id <> 283
    ${cityFilter(loc, 'b.end_cidade_id')}
    AND u.nome IS NOT NULL AND u.nome <> ''
    AND UPPER(u.nome) NOT LIKE '%TESTE%'
    AND UPPER(u.nome) NOT LIKE '%CRIANÇA%'
    AND UPPER(u.nome) NOT LIKE '%BRINCADEIRA%'
    AND u.data_nascimento IS NOT NULL
    AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
`

async function executeDashboardDemographics(p: CatalogParams): Promise<Record<string, unknown>[]> {
  const loc = toLoc(p)

  const [criancasRows, gestantesRows, zonaRows, corRows] = await Promise.all([
    queryMySQL<{ total: number }>(`SELECT COUNT(DISTINCT u.cpf) AS total ${baseCriancas(loc)}`),
    queryMySQL<{ total: number }>(`
      SELECT COUNT(DISTINCT ug.usuario_has_unidade_saude_id) AS total
      FROM usu_gestacao ug
      JOIN usuario_has_unidade_saude uhu ON ug.usuario_has_unidade_saude_id = uhu.id
      JOIN usuario u ON uhu.usuario_id = u.id
      JOIN end_bairro b ON b.id = u.end_bairro_id
      WHERE ug.excluido = 0 AND u.excluido = 0
        AND b.end_cidade_id <> 283 ${cityFilter(loc, 'b.end_cidade_id')}
        AND u.nome IS NOT NULL AND u.nome <> ''
        AND u.data_nascimento IS NOT NULL
        AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) > 10
        AND ug.status = 'Em concepção'
        AND FLOOR(DATEDIFF(CURDATE(), ug.data_ultima_menstruacao) / 7) BETWEEN 0 AND 42
    `),
    queryMySQL<{ zona: string; total: number }>(`
      SELECT CASE WHEN b.nome = 'ZONA RURAL' THEN 'rural' ELSE 'urbana' END AS zona,
             COUNT(DISTINCT u.cpf) AS total
      ${baseCriancas(loc)} GROUP BY 1
    `),
    queryMySQL<{ cor: string; total: number }>(`
      SELECT IF(u.cor IS NULL OR u.cor = '' OR UPPER(u.cor) = 'UNDEFINED', 'PARDA', UPPER(u.cor)) AS cor,
             COUNT(DISTINCT u.cpf) AS total
      ${baseCriancas(loc)} GROUP BY 1 ORDER BY total DESC
    `),
  ])

  const criancas   = Number(criancasRows[0]?.total  ?? 0)
  const gestantes  = Number(gestantesRows[0]?.total ?? 0)
  const zonaMap    = Object.fromEntries(zonaRows.map(r => [r.zona, Number(r.total)]))
  const zonaRural  = zonaMap['rural']  ?? 0
  const zonaUrbana = zonaMap['urbana'] ?? 0
  const zonaTotal  = zonaRural + zonaUrbana
  const corTotal   = corRows.reduce((s, r) => s + Number(r.total), 0)

  const rows: Record<string, unknown>[] = [
    { indicador: 'Crianças 0-6 anos cadastradas', total: criancas, pct: null },
    { indicador: 'Gestantes ativas', total: gestantes, pct: null },
    { indicador: 'Zona Rural', total: zonaRural,  pct: pct(zonaRural,  zonaTotal) },
    { indicador: 'Zona Urbana', total: zonaUrbana, pct: pct(zonaUrbana, zonaTotal) },
    ...corRows.map(r => ({
      indicador: `Cor/Raça: ${r.cor}`,
      total: Number(r.total),
      pct: pct(Number(r.total), corTotal),
    })),
  ]

  return rows
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 2. SAÚDE — métricas gestacionais (MySQL)                                   */
/* ══════════════════════════════════════════════════════════════════════════ */

const BASE_GEST_JOIN = `
  FROM usu_gestacao ug
  JOIN usuario_has_unidade_saude uhu ON ug.usuario_has_unidade_saude_id = uhu.id
  JOIN usuario u ON uhu.usuario_id = u.id
  JOIN end_bairro b ON b.id = u.end_bairro_id
`
const baseGestWhere = (loc: LocationFilter) => `
  WHERE ug.excluido = 0 AND u.excluido = 0
    AND b.end_cidade_id <> 283 ${cityFilter(loc, 'b.end_cidade_id')}
    AND u.nome IS NOT NULL AND u.nome <> ''
    AND u.data_nascimento IS NOT NULL
    AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) > 10
    AND ug.status = 'Em concepção'
    AND FLOOR(DATEDIFF(CURDATE(), ug.data_ultima_menstruacao) / 7) BETWEEN 0 AND 42
`

async function executeSaudeGestantes(p: CatalogParams): Promise<Record<string, unknown>[]> {
  const loc = toLoc(p)

  const [geralRows, mais6Rows, trimestreRows, riscoRows] = await Promise.all([
    queryMySQL<{ total: number; zona_rural: number; adolescentes: number; ima: number }>(`
      SELECT COUNT(DISTINCT ug.usuario_has_unidade_saude_id) AS total,
             SUM(CASE WHEN b.nome = 'ZONA RURAL' THEN 1 ELSE 0 END) AS zona_rural,
             SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) <= 19 THEN 1 ELSE 0 END) AS adolescentes,
             SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) >= 35 THEN 1 ELSE 0 END) AS ima
      ${BASE_GEST_JOIN} ${baseGestWhere(loc)}
    `),
    queryMySQL<{ mais_6_consultas: number }>(`
      SELECT COUNT(DISTINCT ug.usuario_has_unidade_saude_id) AS mais_6_consultas
      ${BASE_GEST_JOIN} ${baseGestWhere(loc)}
        AND (SELECT MAX(CAST(SUBSTRING_INDEX(ta.nome, 'ª', 1) AS UNSIGNED))
             FROM timeline_resposta tr JOIN timeline_aplicada ta ON ta.id = tr.timeline_aplicada_id
             WHERE tr.usu_gestacao_id = ug.id AND tr.excluido = 0
               AND ta.nome LIKE '%Consulta gestacional%') >= 7
    `),
    queryMySQL<{ trimestre: string; total: number }>(`
      SELECT CASE
               WHEN FLOOR(DATEDIFF(CURDATE(), ug.data_ultima_menstruacao)/7) BETWEEN 0 AND 13 THEN '1º Trimestre'
               WHEN FLOOR(DATEDIFF(CURDATE(), ug.data_ultima_menstruacao)/7) BETWEEN 14 AND 27 THEN '2º Trimestre'
               ELSE '3º Trimestre'
             END AS trimestre,
             COUNT(DISTINCT ug.usuario_has_unidade_saude_id) AS total
      ${BASE_GEST_JOIN} ${baseGestWhere(loc)} GROUP BY 1 ORDER BY 1
    `),
    queryMySQL<{ estratificadas: number; alto_risco: number; sem_estratificacao: number }>(`
      SELECT
        SUM(CASE WHEN risco <> 'Sem estratificação' THEN 1 ELSE 0 END) AS estratificadas,
        SUM(CASE WHEN risco = 'Alto risco'           THEN 1 ELSE 0 END) AS alto_risco,
        SUM(CASE WHEN risco = 'Sem estratificação'  THEN 1 ELSE 0 END) AS sem_estratificacao
      FROM (
        SELECT ug.usuario_has_unidade_saude_id,
          CASE
            WHEN MAX(CASE WHEN aa.analise_id = 36 AND aa.situacao = 'ALTERADO' THEN aa.data_aplicacao END) IS NOT NULL THEN 'Alto risco'
            WHEN MAX(CASE WHEN aa.analise_id = 37 AND aa.situacao = 'ALTERADO' THEN aa.data_aplicacao END) IS NOT NULL THEN 'Baixo risco (situações especiais)'
            WHEN MAX(CASE WHEN aa.analise_id = 38 AND aa.situacao IN ('ALTERADO','NORMAL') THEN aa.data_aplicacao END) IS NOT NULL THEN 'Baixo risco'
            ELSE 'Sem estratificação'
          END AS risco
        ${BASE_GEST_JOIN}
        LEFT JOIN analise_aplicacao aa ON aa.usu_gestacao_id = ug.id AND aa.excluido = 0 AND aa.analise_id IN (36,37,38)
        ${baseGestWhere(loc)} GROUP BY ug.usuario_has_unidade_saude_id
      ) t
    `),
  ])

  const g     = geralRows[0]
  const total = Number(g?.total ?? 0)

  const rows: Record<string, unknown>[] = [
    { indicador: 'Total gestantes ativas',            total, pct: null },
    { indicador: 'Zona Rural',    total: Number(g?.zona_rural    ?? 0), pct: pct(Number(g?.zona_rural    ?? 0), total) },
    { indicador: 'Adolescentes (≤19 anos)', total: Number(g?.adolescentes ?? 0), pct: pct(Number(g?.adolescentes ?? 0), total) },
    { indicador: 'IMA (≥35 anos)',          total: Number(g?.ima          ?? 0), pct: pct(Number(g?.ima          ?? 0), total) },
    { indicador: '+6 consultas gestacionais', total: Number(mais6Rows[0]?.mais_6_consultas ?? 0), pct: pct(Number(mais6Rows[0]?.mais_6_consultas ?? 0), total) },
    { indicador: 'Estratificadas',    total: Number(riscoRows[0]?.estratificadas   ?? 0), pct: pct(Number(riscoRows[0]?.estratificadas   ?? 0), total) },
    { indicador: 'Alto risco',        total: Number(riscoRows[0]?.alto_risco       ?? 0), pct: pct(Number(riscoRows[0]?.alto_risco       ?? 0), total) },
    { indicador: 'Sem estratificação',total: Number(riscoRows[0]?.sem_estratificacao ?? 0), pct: pct(Number(riscoRows[0]?.sem_estratificacao ?? 0), total) },
    ...trimestreRows.map(r => ({
      indicador: r.trimestre,
      total: Number(r.total),
      pct: pct(Number(r.total), total),
    })),
  ]

  return rows
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 3. NUTRIÇÃO — classificações antropométricas (MySQL)                       */
/* ══════════════════════════════════════════════════════════════════════════ */

async function executeNutricao(p: CatalogParams): Promise<Record<string, unknown>[]> {
  const loc = toLoc(p)

  const SEXO = `IF(u.sexo IN ('M','Masculino'), 'masculino', 'feminino')`
  const ULT  = (campo: string) =>
    `(SELECT id FROM medidas WHERE usuario_id = u.id AND ${campo} IS NOT NULL AND excluido = 0 ORDER BY data_registro DESC LIMIT 1)`

  const sql = `
    SELECT
      CASE
        WHEN mp.peso IS NULL OR zp.\`class-2\` IS NULL THEN 'Sem dados'
        WHEN mp.peso < zp.\`class-3\` THEN 'Muito Baixo Peso'
        WHEN mp.peso < zp.\`class-2\` THEN 'Baixo Peso'
        WHEN mp.peso < zp.\`class2\`  THEN 'Normal'
        ELSE 'Peso Elevado'
      END AS peso_b,
      CASE
        WHEN ma.altura IS NULL OR za.\`class-2\` IS NULL THEN 'Sem dados'
        WHEN ma.altura < za.\`class-3\` THEN 'Estatura Muito Baixa'
        WHEN ma.altura < za.\`class-2\` THEN 'Estatura Baixa'
        WHEN ma.altura < za.\`class3\`  THEN 'Normal'
        ELSE 'Estatura Z-Score 3'
      END AS est_b,
      CASE
        WHEN mi.imc IS NULL OR zi.\`class-2\` IS NULL THEN 'Sem dados'
        WHEN mi.imc < zi.\`class-3\` THEN 'Magreza Acentuada'
        WHEN mi.imc < zi.\`class-2\` THEN 'Magreza'
        WHEN mi.imc < zi.\`class2\`  THEN 'Normal'
        WHEN mi.imc < zi.\`class3\`  THEN 'Sobrepeso'
        ELSE 'Obesidade'
      END AS imc_b
    FROM usuario u
    JOIN end_bairro b ON b.id = u.end_bairro_id
    LEFT JOIN medidas mp ON mp.id = ${ULT('peso')}
    LEFT JOIN medidas ma ON ma.id = ${ULT('altura')}
    LEFT JOIN medidas mi ON mi.id = ${ULT('imc')}
    LEFT JOIN z_score zp ON zp.tipo = 'peso'     AND zp.meses = mp.idade_meses AND zp.sexo = ${SEXO}
    LEFT JOIN z_score za ON za.tipo = 'estatura'  AND za.meses = ma.idade_meses AND za.sexo = ${SEXO}
    LEFT JOIN z_score zi ON zi.tipo = 'imc'       AND zi.meses = mi.idade_meses AND zi.sexo = ${SEXO}
    WHERE u.excluido = 0 AND u.perfil_id IN (5, 9)
      AND b.end_cidade_id <> 283 ${cityFilter(loc, 'b.end_cidade_id')}
      AND u.sexo IS NOT NULL AND u.sexo <> ''
      AND u.nome IS NOT NULL AND u.nome <> ''
      AND u.data_nascimento IS NOT NULL
      AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 0 AND 6
      AND EXISTS (SELECT 1 FROM medidas m WHERE m.usuario_id = u.id AND m.excluido = 0)
  `

  type Row = { peso_b: string; est_b: string; imc_b: string }
  const rows = await queryMySQL<Row>(sql)
  const total = rows.length

  // Agrega por classificação para cada métrica
  const countBy = (col: keyof Row, buckets: string[]) => {
    const counts: Record<string, number> = {}
    for (const b of buckets) counts[b] = 0
    for (const r of rows) counts[r[col]] = (counts[r[col]] ?? 0) + 1
    return buckets.map(b => ({
      metrica: col === 'peso_b' ? 'Peso' : col === 'est_b' ? 'Estatura' : 'IMC',
      classificacao: b,
      total: counts[b] ?? 0,
      pct_do_total: pct(counts[b] ?? 0, total),
    }))
  }

  return [
    { indicador: 'Total crianças avaliadas', total, pct: null },
    ...countBy('peso_b', ['Muito Baixo Peso', 'Baixo Peso', 'Normal', 'Peso Elevado', 'Sem dados']),
    ...countBy('est_b',  ['Estatura Muito Baixa', 'Estatura Baixa', 'Normal', 'Estatura Z-Score 3', 'Sem dados']),
    ...countBy('imc_b',  ['Magreza Acentuada', 'Magreza', 'Normal', 'Sobrepeso', 'Obesidade', 'Sem dados']),
  ]
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 4. PARENTALIDADE — famílias, monoparentalidade, matrículas (MySQL)         */
/* ══════════════════════════════════════════════════════════════════════════ */

async function executeParentalidade(p: CatalogParams): Promise<Record<string, unknown>[]> {
  const loc = toLoc(p)

  const insegFamJoin = (rrA: string, uhufA: string, ufA: string) =>
    hasFilter(loc)
      ? `JOIN usu_familia ${ufA} ON ${ufA}.id = COALESCE(${rrA}.usu_familia_id, ${uhufA}.usu_familia_id)${bairroCityFilter(loc, `${ufA}.end_bairro_id`)}`
      : ''

  const [totalRows, matriculadosRows, famTotalRows, famCriancaRows, monoRows, insegRows] =
    await Promise.all([
      queryMySQL<{ total: number; creche_total: number; pre_total: number }>(`
        SELECT COUNT(DISTINCT u.cpf) AS total,
               SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 4 THEN 1 ELSE 0 END) AS creche_total,
               SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 4 AND 5 THEN 1 ELSE 0 END) AS pre_total
        FROM usuario u JOIN end_bairro b ON b.id = u.end_bairro_id
        WHERE u.excluido = 0 AND u.perfil_id IN (5, 9) AND b.end_cidade_id <> 283
          ${cityFilter(loc, 'b.end_cidade_id')}
          AND u.nome IS NOT NULL AND u.nome <> '' AND u.data_nascimento IS NOT NULL
          AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
      `),
      queryMySQL<{ matriculados: number; creche_mat: number; pre_mat: number }>(`
        SELECT COUNT(DISTINCT u.cpf) AS matriculados,
               SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 4 THEN 1 ELSE 0 END) AS creche_mat,
               SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 4 AND 5 THEN 1 ELSE 0 END) AS pre_mat
        FROM usuario u JOIN end_bairro b ON b.id = u.end_bairro_id
        JOIN usuario_has_unidade_saude uhu ON uhu.usuario_id = u.id
        JOIN escola_turma_has_aluno etha ON etha.usuario_has_unidade_saude_id = uhu.id
          AND etha.excluido = 0 AND etha.situacao = 'ativo'
        WHERE u.excluido = 0 AND u.perfil_id IN (5, 9) AND b.end_cidade_id <> 283
          ${cityFilter(loc, 'b.end_cidade_id')}
          AND u.nome IS NOT NULL AND u.nome <> '' AND u.data_nascimento IS NOT NULL
          AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
      `),
      queryMySQL<{ total_familias: number }>(`
        SELECT COUNT(DISTINCT uf.nome) AS total_familias
        FROM usu_familia uf
        WHERE uf.excluido = 0 AND uf.end_bairro_id <> 15955
          ${bairroCityFilter(loc, 'uf.end_bairro_id')}
          AND LOWER(uf.nome) NOT LIKE '%teste%'
          AND LOWER(uf.nome) NOT LIKE '%gestant%'
          AND LOWER(uf.nome) NOT LIKE '%criançs%'
      `),
      queryMySQL<{ familias_crianca: number }>(`
        SELECT COUNT(DISTINCT uf.nome) AS familias_crianca
        FROM usu_familia uf
        JOIN usuario_has_usu_familia uhuf ON uhuf.usu_familia_id = uf.id
        JOIN usuario u ON u.id = uhuf.usuario_id
          AND u.excluido = 0 AND u.perfil_id IN (5, 9)
          AND u.data_nascimento IS NOT NULL
          AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
        WHERE uf.excluido = 0 AND uf.end_bairro_id <> 15955
          ${bairroCityFilter(loc, 'uf.end_bairro_id')}
          AND LOWER(uf.nome) NOT LIKE '%teste%'
          AND LOWER(uf.nome) NOT LIKE '%gestant%'
          AND LOWER(uf.nome) NOT LIKE '%criançs%'
      `),
      queryMySQL<{ total: number; mae: number; pai: number }>(`
        SELECT COUNT(DISTINCT u.cpf) AS total,
               COUNT(DISTINCT CASE WHEN mp.mora = 'Mãe' THEN u.cpf END) AS mae,
               COUNT(DISTINCT CASE WHEN mp.mora = 'Pai' THEN u.cpf END) AS pai
        FROM usuario u JOIN end_bairro b ON b.id = u.end_bairro_id
        LEFT JOIN (
          SELECT cpf, MAX(aluno_mora_com) AS mora
          FROM esc_processo_matricula WHERE excluido = 0 AND aluno_mora_com IN ('Mãe','Pai')
          GROUP BY cpf
        ) mp ON mp.cpf = u.cpf
        WHERE u.excluido = 0 AND u.perfil_id IN (5, 9)
          AND b.end_cidade_id <> 283 ${cityFilter(loc, 'b.end_cidade_id')}
          AND u.nome IS NOT NULL AND u.nome <> '' AND u.data_nascimento IS NOT NULL
          AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
      `),
      queryMySQL<{ inseg: number; total_parecer: number }>(`
        SELECT COUNT(DISTINCT COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)) AS inseg,
          (SELECT COUNT(DISTINCT COALESCE(rr2.usu_familia_id, uhuf2.usu_familia_id))
           FROM roteiro_responder rr2
           LEFT JOIN usuario_has_usu_familia uhuf2 ON uhuf2.id = rr2.usuario_has_usu_familia_id
           ${insegFamJoin('rr2', 'uhuf2', 'uf2')}
           WHERE rr2.excluido = 0 AND rr2.roteiro_parecer_id = 53) AS total_parecer
        FROM roteiro_responder rr
        LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
        ${insegFamJoin('rr', 'uhuf', 'uf')}
        JOIN roteiro_resposta rrs ON rrs.roteiro_responder_id = rr.id
          AND rrs.excluido = 0 AND rrs.roteiro_questao_id IN (839, 840) AND rrs.resposta_booleana = 1
        WHERE rr.excluido = 0 AND rr.roteiro_parecer_id = 53
      `),
    ])

  const t         = totalRows[0]
  const m         = matriculadosRows[0]
  const total     = Number(t?.total      ?? 0)
  const matricul  = Number(m?.matriculados ?? 0)
  const crecheMat = Number(m?.creche_mat   ?? 0)
  const crescTotal= Number(t?.creche_total ?? 0)
  const preMat    = Number(m?.pre_mat      ?? 0)
  const preTotal  = Number(t?.pre_total    ?? 0)
  const totalFam  = Number(famTotalRows[0]?.total_familias ?? 0)
  const famCrianca= Number(famCriancaRows[0]?.familias_crianca ?? 0)
  const monoMae   = Number(monoRows[0]?.mae   ?? 0)
  const monoPai   = Number(monoRows[0]?.pai   ?? 0)
  const monop     = monoMae + monoPai
  const inseg     = Number(insegRows[0]?.inseg        ?? 0)
  const totParecer= Number(insegRows[0]?.total_parecer ?? 0)

  return [
    { indicador: 'Crianças 0-6 anos',         total, pct: null },
    { indicador: 'Insegurança Alimentar (famílias)', total: inseg, pct: pct(inseg, totParecer) },
    { indicador: 'Famílias com criança 0-6',   total: famCrianca, pct: pct(famCrianca, totalFam) },
    { indicador: 'Em famílias monoparentais',  total: monop,     pct: pct(monop, total) },
    { indicador: 'Monoparental — Mãe',         total: monoMae,   pct: pct(monoMae, total) },
    { indicador: 'Monoparental — Pai',         total: monoPai,   pct: pct(monoPai, total) },
    { indicador: 'Matriculados',               total: matricul,  pct: pct(matricul, total) },
    { indicador: 'Creche (0-3 anos)',           total: crecheMat, pct: pct(crecheMat, crescTotal) },
    { indicador: 'Pré-escola (4-5 anos)',       total: preMat,    pct: pct(preMat, preTotal) },
  ]
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 5. EDUCAÇÃO — matrícula, frequência, BNCC (MySQL)                          */
/* ══════════════════════════════════════════════════════════════════════════ */

async function executeEducacao(p: CatalogParams): Promise<Record<string, unknown>[]> {
  const loc = toLoc(p)

  const encamJoin = hasFilter(loc)
    ? `JOIN usuario u ON u.id = aa.usuario_id JOIN end_bairro b ON b.id = u.end_bairro_id`
    : ''

  const [totalRows, matriculadosRows, freqRows, encamRows] = await Promise.all([
    queryMySQL<{ total: number; creche_total: number; pre_total: number }>(`
      SELECT COUNT(DISTINCT u.cpf) AS total,
             SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 4 THEN 1 ELSE 0 END) AS creche_total,
             SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 4 AND 5 THEN 1 ELSE 0 END) AS pre_total
      FROM usuario u JOIN end_bairro b ON b.id = u.end_bairro_id
      WHERE u.excluido = 0 AND u.perfil_id IN (5, 9) AND b.end_cidade_id <> 283
        ${cityFilter(loc, 'b.end_cidade_id')}
        AND u.nome IS NOT NULL AND u.nome <> '' AND u.data_nascimento IS NOT NULL
        AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
    `),
    queryMySQL<{ matriculados: number; creche_mat: number; pre_mat: number }>(`
      SELECT COUNT(DISTINCT u.cpf) AS matriculados,
             SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 4 THEN 1 ELSE 0 END) AS creche_mat,
             SUM(CASE WHEN TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 4 AND 5 THEN 1 ELSE 0 END) AS pre_mat
      FROM usuario u JOIN end_bairro b ON b.id = u.end_bairro_id
      JOIN usuario_has_unidade_saude uhu ON uhu.usuario_id = u.id
      JOIN escola_turma_has_aluno etha ON etha.usuario_has_unidade_saude_id = uhu.id
        AND etha.excluido = 0 AND etha.situacao = 'ativo'
      WHERE u.excluido = 0 AND u.perfil_id IN (5, 9) AND b.end_cidade_id <> 283
        ${cityFilter(loc, 'b.end_cidade_id')}
        AND u.nome IS NOT NULL AND u.nome <> '' AND u.data_nascimento IS NOT NULL
        AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
    `),
    hasFilter(loc)
      ? queryMySQL<{ presencas: number; total_aulas: number }>(`
          SELECT SUM(CASE WHEN eaha.frequencia = 1 THEN 1 ELSE 0 END) AS presencas,
                 COUNT(*) AS total_aulas
          FROM escola_aluno_has_aula eaha
          JOIN escola_turma_has_aluno etha ON etha.id = eaha.escola_turma_has_aluno_id
          JOIN usuario_has_unidade_saude uhu ON uhu.id = etha.usuario_has_unidade_saude_id
          JOIN usuario u ON u.id = uhu.usuario_id
          JOIN end_bairro b ON b.id = u.end_bairro_id
          WHERE eaha.excluido <> 1 ${cityFilter(loc, 'b.end_cidade_id')}
        `)
      : queryMySQL<{ presencas: number; total_aulas: number }>(`
          SELECT SUM(CASE WHEN eaha.frequencia = 1 THEN 1 ELSE 0 END) AS presencas,
                 COUNT(*) AS total_aulas
          FROM escola_aluno_has_aula eaha WHERE eaha.excluido <> 1
        `),
    queryMySQL<{ encam: number; bncc_total: number }>(`
      SELECT
        (SELECT COUNT(DISTINCT aa.usuario_id)
         FROM analise_aplicacao aa
         JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
         JOIN ana_resposta_ana ara ON ara.analise_aplicacao_id = aa.id
         JOIN ana_resposta ar ON ar.id = ara.ana_resposta_id AND ar.excluido = 0
         ${encamJoin}
         WHERE aa.excluido = 0 AND aa.usuario_id IS NOT NULL
           ${cityFilter(loc, 'b.end_cidade_id')}
           AND ar.resposta IN (
             'Acompanhamento com psicopedagogo(a)',
             'Acompanhamento com psicólogo(a)',
             'Acompanhamento com assistencia social',
             'Avaliação com Neuropediatra',
             'Avaliação com Fonoaudiólogo(a)',
             'Avaliação com Médico na UBS'
           )) AS encam,
        (SELECT COUNT(DISTINCT aa.usuario_id)
         FROM analise_aplicacao aa
         JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
         ${encamJoin}
         WHERE aa.excluido = 0 AND aa.usuario_id IS NOT NULL
           ${cityFilter(loc, 'b.end_cidade_id')}) AS bncc_total
    `),
  ])

  const t         = totalRows[0]
  const m         = matriculadosRows[0]
  const total     = Number(t?.total       ?? 0)
  const matricul  = Number(m?.matriculados ?? 0)
  const crecheMat = Number(m?.creche_mat   ?? 0)
  const crescTotal= Number(t?.creche_total ?? 0)
  const preMat    = Number(m?.pre_mat      ?? 0)
  const preTotal  = Number(t?.pre_total    ?? 0)
  const presencas = Number(freqRows[0]?.presencas   ?? 0)
  const totalAulas= Number(freqRows[0]?.total_aulas ?? 0)
  const encam     = Number(encamRows[0]?.encam      ?? 0)
  const bnccTotal = Number(encamRows[0]?.bncc_total ?? 0)

  return [
    { indicador: 'Total crianças 0-6',       total, pct: null },
    { indicador: 'Matriculados',             total: matricul,  pct: pct(matricul, total) },
    { indicador: 'Sem matrícula',            total: total - matricul, pct: pct(total - matricul, total) },
    { indicador: 'Frequência escolar',       total: presencas, pct: pct(presencas, totalAulas) },
    { indicador: 'Creche (0-3 anos)',         total: crecheMat, pct: pct(crecheMat, crescTotal) },
    { indicador: 'Pré-escola (4-5 anos)',     total: preMat,    pct: pct(preMat, preTotal) },
    { indicador: 'Encaminhamento BNCC',      total: encam,     pct: pct(encam, bnccTotal) },
  ]
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 6. SEGURANÇA SOCIAL — famílias, pobreza, benefícios (MySQL)                */
/* ══════════════════════════════════════════════════════════════════════════ */

const famFilter = (loc: LocationFilter) => `
  JOIN usu_familia uf ON uf.id = COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)
    AND uf.excluido = 0
    AND uf.end_bairro_id <> 15955
    ${bairroCityFilter(loc, 'uf.end_bairro_id')}
    AND LOWER(uf.nome) NOT LIKE '%teste%'
    AND LOWER(uf.nome) NOT LIKE '%gestant%'
    AND LOWER(uf.nome) NOT LIKE '%criançs%'
`

const FAM_BASE = (loc: LocationFilter) => `
  FROM roteiro_responder rr
  LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
  JOIN usu_familia uf ON uf.id = COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)
    AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
    ${bairroCityFilter(loc, 'uf.end_bairro_id')}
    AND LOWER(uf.nome) NOT LIKE '%teste%' AND LOWER(uf.nome) NOT LIKE '%gestant%' AND LOWER(uf.nome) NOT LIKE '%criançs%'
  JOIN roteiro_resposta rrs ON rrs.roteiro_responder_id = rr.id AND rrs.excluido = 0
`

async function executeSegurancaSocial(p: CatalogParams): Promise<Record<string, unknown>[]> {
  const loc = toLoc(p)

  const sqlParecer57 = `
    SELECT COUNT(*) AS total_avaliadas,
           SUM(has_cadunico) AS cadunico, SUM(has_beneficio) AS beneficio,
           SUM(has_acs) AS visita_acs,   SUM(has_cras) AS visita_cras,
           SUM(has_risco) AS area_risco
    FROM (
      SELECT fam_id,
        MAX(CASE WHEN questao_id = 897 AND boolv = 1 THEN 1 ELSE 0 END) AS has_cadunico,
        MAX(CASE WHEN questao_id = 910 AND boolv = 1 THEN 1 ELSE 0 END) AS has_acs,
        MAX(CASE WHEN questao_id = 911 AND boolv = 1 THEN 1 ELSE 0 END) AS has_cras,
        MAX(CASE WHEN questao_id = 908 AND boolv = 1 THEN 1 ELSE 0 END) AS has_risco,
        MAX(CASE WHEN rq_beneficio = 1  AND boolv = 1 THEN 1 ELSE 0 END) AS has_beneficio
      FROM (
        SELECT COALESCE(rr.usu_familia_id, uhuf.usu_familia_id) AS fam_id,
               rrs.roteiro_questao_id AS questao_id, rrs.resposta_booleana AS boolv,
               IF(rq.enunciado LIKE '%benefici%Programas Sociais%', 1, 0) AS rq_beneficio
        FROM roteiro_responder rr
        LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
        ${famFilter(loc)}
        JOIN roteiro_resposta rrs ON rrs.roteiro_responder_id = rr.id AND rrs.excluido = 0
        LEFT JOIN roteiro_questao rq ON rq.id = rrs.roteiro_questao_id
        WHERE rr.excluido = 0 AND rr.roteiro_parecer_id = 57
      ) t GROUP BY fam_id
    ) agg
  `

  const sqlPobreza = `
    SELECT COUNT(DISTINCT COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)) AS extrema,
      (SELECT COUNT(DISTINCT COALESCE(rr2.usu_familia_id, uhuf2.usu_familia_id))
       FROM roteiro_responder rr2
       LEFT JOIN usuario_has_usu_familia uhuf2 ON uhuf2.id = rr2.usuario_has_usu_familia_id
       JOIN usu_familia uf2 ON uf2.id = COALESCE(rr2.usu_familia_id, uhuf2.usu_familia_id)
         AND uf2.excluido = 0 AND uf2.end_bairro_id <> 15955
         ${bairroCityFilter(loc, 'uf2.end_bairro_id')}
       JOIN roteiro_resposta rrs2 ON rrs2.roteiro_responder_id = rr2.id
         AND rrs2.excluido = 0 AND rrs2.roteiro_questao_id = 896
       WHERE rr2.excluido = 0) AS total_q896
    FROM roteiro_responder rr
    LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
    JOIN usu_familia uf ON uf.id = COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)
      AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
      ${bairroCityFilter(loc, 'uf.end_bairro_id')}
    JOIN roteiro_resposta rrs ON rrs.roteiro_responder_id = rr.id
      AND rrs.excluido = 0 AND rrs.roteiro_questao_id = 896 AND rrs.roteiro_escolha_id = 1086
    WHERE rr.excluido = 0
  `

  const sqlInseg = `
    SELECT rrs.roteiro_questao_id AS q,
           SUM(CASE WHEN rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS sim,
           SUM(CASE WHEN rrs.resposta_booleana = 0 THEN 1 ELSE 0 END) AS nao
    ${FAM_BASE(loc)} AND rrs.roteiro_questao_id IN (943, 944)
    WHERE rr.excluido = 0 GROUP BY rrs.roteiro_questao_id
  `

  const sqlBeneficios = `
    SELECT re.opcao, COUNT(DISTINCT COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)) AS familias
    ${FAM_BASE(loc)} AND rrs.roteiro_questao_id = 899
    JOIN roteiro_escolha re ON re.id = rrs.roteiro_escolha_id
    WHERE rr.excluido = 0 GROUP BY re.id, re.opcao ORDER BY familias DESC LIMIT 8
  `

  const [p57Rows, pobRows, insegRows, benefRows] = await Promise.all([
    queryMySQL<{ total_avaliadas: number; cadunico: number; beneficio: number; visita_acs: number; visita_cras: number; area_risco: number }>(sqlParecer57),
    queryMySQL<{ extrema: number; total_q896: number }>(sqlPobreza),
    queryMySQL<{ q: number; sim: number; nao: number }>(sqlInseg),
    queryMySQL<{ opcao: string; familias: number }>(sqlBeneficios),
  ])

  const kpiRow  = p57Rows[0]
  const total   = Number(kpiRow?.total_avaliadas ?? 0)
  const extrema = Number(pobRows[0]?.extrema      ?? 0)
  const totQ896 = Number(pobRows[0]?.total_q896   ?? 0)

  const INSEG_Q: Record<number, string> = {
    943: 'Alimentos acabaram antes de ter dinheiro',
    944: 'Comeu só o que restava por falta de dinheiro',
  }

  const kpis = [
    { indicador: 'Famílias avaliadas (roteiro 57)',    total, pct: null },
    { indicador: 'Inscritas no CadÚnico',              total: Number(kpiRow?.cadunico      ?? 0), pct: pct(Number(kpiRow?.cadunico      ?? 0), total) },
    { indicador: 'Têm benefício social',               total: Number(kpiRow?.beneficio     ?? 0), pct: pct(Number(kpiRow?.beneficio     ?? 0), total) },
    { indicador: 'Recebem visita de ACS',              total: Number(kpiRow?.visita_acs    ?? 0), pct: pct(Number(kpiRow?.visita_acs    ?? 0), total) },
    { indicador: 'Recebem visita do CRAS',             total: Number(kpiRow?.visita_cras   ?? 0), pct: pct(Number(kpiRow?.visita_cras   ?? 0), total) },
    { indicador: 'Moram em área de risco',             total: Number(kpiRow?.area_risco    ?? 0), pct: pct(Number(kpiRow?.area_risco    ?? 0), total) },
    { indicador: 'Em pobreza extrema (até R$105/cap)', total: extrema,                             pct: pct(extrema, totQ896) },
  ]

  const insegRows2 = [943, 944].map(q => {
    const row = insegRows.find(r => Number(r.q) === q)
    const sim = Number(row?.sim ?? 0), nao = Number(row?.nao ?? 0), tot = sim + nao
    return { indicador: `Inseg. Alimentar: ${INSEG_Q[q]}`, total_sim: sim, total_nao: nao, pct_sim: pct(sim, tot) }
  })

  const benefRows2 = benefRows.map(r => ({
    beneficio: r.opcao,
    familias: Number(r.familias),
  }))

  return [...kpis, ...insegRows2, ...benefRows2]
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 7. COBERTURA VACINAL — DATASUS (PostgreSQL)                                 */
/* ══════════════════════════════════════════════════════════════════════════ */

async function executeCoberturaVacinal(p: CatalogParams): Promise<Record<string, unknown>[]> {
  const cidadeClause = p.cidadeNome
    ? `AND (municipio = '${p.cidadeNome.replace(/'/g, "''")}' OR municipio = 'TODAS')`
    : `AND municipio = 'TODAS'`

  const vacinaClause = p.vacina
    ? `AND vacina = '${p.vacina.replace(/'/g, "''")}'`
    : ''

  const anoRows = await executeQuery(`SELECT MAX(ano)::int AS ano FROM tb_fat_gov_cobertura_vacinal`)
  const ano = Number(anoRows[0]?.ano ?? 2024)

  let rows = await executeQuery(`
    SELECT vacina, ano,
           ROUND(AVG(REPLACE(cobertura, ',', '.')::numeric) * 100, 2) AS cobertura_pct
    FROM tb_fat_gov_cobertura_vacinal
    WHERE ano >= (${ano} - 4)
      ${cidadeClause} ${vacinaClause}
    GROUP BY vacina, ano
    ORDER BY vacina, ano
  `)

  // Se não retornou dados com municipio='TODAS', tenta sem filtro de município (média geral)
  if (rows.length === 0 && !p.cidadeNome) {
    rows = await executeQuery(`
      SELECT vacina, ano,
             ROUND(AVG(REPLACE(cobertura, ',', '.')::numeric) * 100, 2) AS cobertura_pct
      FROM tb_fat_gov_cobertura_vacinal
      WHERE ano >= (${ano} - 4)
        AND municipio <> 'TODAS'
        ${vacinaClause}
      GROUP BY vacina, ano
      ORDER BY vacina, ano
      LIMIT 100
    `)
  }

  return rows
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 8. MORTALIDADE INFANTIL — DATASUS/SIM (PostgreSQL)                         */
/* ══════════════════════════════════════════════════════════════════════════ */

async function executeMortalidadeInfantil(p: CatalogParams): Promise<Record<string, unknown>[]> {
  const grupo = p.grupo ?? 'Infantil'
  const cidadeClause = p.cidadeNome
    ? `AND m."localidade (nome)" = '${p.cidadeNome.replace(/'/g, "''")}'`
    : ''

  const rows = await executeQuery(`
    SELECT m.ano,
           SUM(CASE WHEN m."indicador (nome)" = 'Óbitos totais'      THEN m.valor ELSE 0 END)::int AS obitos_totais,
           SUM(CASE WHEN m."indicador (nome)" = 'Causas evitáveis'    THEN m.valor ELSE 0 END)::int AS obitos_evitaveis,
           SUM(n.valor)::int AS nascidos_vivos,
           ROUND(
             SUM(CASE WHEN m."indicador (nome)" = 'Óbitos totais' THEN m.valor ELSE 0 END)::numeric
             / NULLIF(SUM(n.valor), 0) * 1000, 2
           ) AS taxa_totais,
           ROUND(
             SUM(CASE WHEN m."indicador (nome)" = 'Causas evitáveis' THEN m.valor ELSE 0 END)::numeric
             / NULLIF(SUM(n.valor), 0) * 1000, 2
           ) AS taxa_evitaveis
    FROM tb_fat_gov_mortalidade m
    JOIN tb_fat_gov_nascidos_vivos n ON n.chave = m.chave
    WHERE m."categoria (nome)" = 'Notificação de óbitos infantis e fetais'
      AND m."grupoetario (nome)" = '${grupo}'
      ${cidadeClause}
    GROUP BY m.ano ORDER BY m.ano
  `)

  return rows
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 9. MORTALIDADE MATERNA — DATASUS/SIM (PostgreSQL)                          */
/* ══════════════════════════════════════════════════════════════════════════ */

async function executeMortalidadeMaterna(p: CatalogParams): Promise<Record<string, unknown>[]> {
  const cidadeClause = p.cidadeNome
    ? `AND m."localidade (nome)" = '${p.cidadeNome.replace(/'/g, "''")}'`
    : ''

  const rows = await executeQuery(`
    SELECT m.ano,
           SUM(m.valor)::int AS obitos_maternos,
           SUM(n.valor)::int AS nascidos_vivos,
           ROUND(SUM(m.valor)::numeric / NULLIF(SUM(n.valor), 0) * 100000, 1) AS taxa_100mil
    FROM tb_fat_gov_mortalidade m
    JOIN tb_fat_gov_nascidos_vivos n ON n.chave = m.chave
    WHERE m."indicador (nome)" = 'Maternos declarados'
      ${cidadeClause}
    GROUP BY m.ano ORDER BY m.ano
  `)

  return rows
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* CATÁLOGO EXPORTADO                                                          */
/* ══════════════════════════════════════════════════════════════════════════ */

export const QUERY_CATALOG: QueryTemplate[] = [
  {
    id: 'dashboard-demographics',
    db: 'mysql',
    description:
      'Contagem total de crianças de 0 a 6 anos e gestantes ativas cadastradas no sistema PPI. Inclui distribuição por zona (rural/urbana) e por cor/raça. Use para perguntas como: quantas crianças, quantas gestantes, distribuição racial, zona rural vs urbana.',
    execute: executeDashboardDemographics,
  },
  {
    id: 'saude-gestantes',
    db: 'mysql',
    description:
      'Métricas de saúde gestacional: total de gestantes, adolescentes (<19 anos), IMA (≥35 anos), gestantes com 6+ consultas pré-natal, distribuição por trimestre, estratificação de risco (alto risco, baixo risco, sem estratificação). Use para perguntas sobre risco gestacional, pré-natal, trimestres de gestação.',
    execute: executeSaudeGestantes,
  },
  {
    id: 'nutricao',
    db: 'mysql',
    description:
      'Avaliação nutricional de crianças 0-6 anos: classificação de peso (baixo peso, normal, peso elevado), estatura (baixa estatura, normal), IMC (magreza, normal, sobrepeso, obesidade). Indica % fora do padrão normal. Use para perguntas sobre desnutrição, obesidade, antropometria infantil.',
    execute: executeNutricao,
  },
  {
    id: 'parentalidade',
    db: 'mysql',
    description:
      'Métricas de parentalidade e família: insegurança alimentar (% de famílias), famílias com criança 0-6, famílias monoparentais (Mãe/Pai), taxa de matrícula escolar, creche e pré-escola. Use para perguntas sobre famílias, monoparentalidade, insegurança alimentar (roteiro 53), matrículas.',
    execute: executeParentalidade,
  },
  {
    id: 'educacao',
    db: 'mysql',
    description:
      'Métricas educacionais de crianças 0-6 anos: total cadastrados, taxa de matrícula, frequência escolar (%), creche (0-3), pré-escola (4-5), encaminhamentos intersetoriais BNCC. Use para perguntas sobre escola, matrícula, frequência, educação infantil, BNCC.',
    execute: executeEducacao,
  },
  {
    id: 'seguranca-social',
    db: 'mysql',
    description:
      'Segurança social e vulnerabilidade de famílias: total avaliadas (roteiro 57), % inscritas no CadÚnico, % com benefício social, % com visita de ACS, % com visita do CRAS, % em área de risco, pobreza extrema (renda ≤R$105/cap), distribuição de benefícios sociais, insegurança alimentar (questões 943/944). Use para perguntas sobre pobreza, vulnerabilidade, Bolsa Família, CadÚnico, insegurança alimentar (roteiro 57), assistência social.',
    execute: executeSegurancaSocial,
  },
  {
    id: 'cobertura-vacinal',
    db: 'postgres',
    description:
      'Cobertura vacinal por vacina e ano — dados DATASUS/RNDS. Retorna % de cobertura por vacina nos últimos 5 anos. Aceita filtro por cidade e vacina específica. Use para perguntas sobre vacinas (BCG, Polio, Hepatite B, Pentavalente, etc.), cobertura imunológica, imunização.',
    execute: executeCoberturaVacinal,
  },
  {
    id: 'mortalidade-infantil',
    db: 'postgres',
    description:
      'Mortalidade infantil por ano — dados DATASUS/SIM. Retorna óbitos totais, causas evitáveis, taxa por 1.000 nascidos vivos. Grupos etários: Infantil (< 1 ano), Neonatal (< 28 dias), Pós-neonatal (28 dias a 1 ano). Use para perguntas sobre óbitos infantis, mortalidade neonatal, causas evitáveis.',
    execute: executeMortalidadeInfantil,
  },
  {
    id: 'mortalidade-materna',
    db: 'postgres',
    description:
      'Mortalidade materna por ano — dados DATASUS/SIM. Retorna número de óbitos maternos declarados e taxa por 100.000 nascidos vivos. Use para perguntas sobre mortalidade materna, razão de mortalidade materna, óbitos de gestantes.',
    execute: executeMortalidadeMaterna,
  },
]

/** Mapa id → template para lookup rápido. */
export const CATALOG_MAP = Object.fromEntries(QUERY_CATALOG.map(t => [t.id, t]))
