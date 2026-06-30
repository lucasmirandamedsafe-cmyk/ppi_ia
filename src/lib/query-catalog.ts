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

  const [criancasRows, gestantesRows, zonaRows, corRows, faixaRows] = await Promise.all([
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
    queryMySQL<{ f03: number; f45: number; f6: number }>(`
      SELECT
        SUM(CASE WHEN idade < 4 THEN 1 ELSE 0 END)             AS f03,
        SUM(CASE WHEN idade BETWEEN 4 AND 5 THEN 1 ELSE 0 END) AS f45,
        SUM(CASE WHEN idade = 6 THEN 1 ELSE 0 END)             AS f6
      FROM (
        SELECT u.cpf, MAX(TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE())) AS idade
        ${baseCriancas(loc)} GROUP BY u.cpf
      ) t
    `),
  ])

  const criancas   = Number(criancasRows[0]?.total  ?? 0)
  const gestantes  = Number(gestantesRows[0]?.total ?? 0)
  const zonaMap    = Object.fromEntries(zonaRows.map(r => [r.zona, Number(r.total)]))
  const zonaRural  = zonaMap['rural']  ?? 0
  const zonaUrbana = zonaMap['urbana'] ?? 0
  const zonaTotal  = zonaRural + zonaUrbana
  const corTotal   = corRows.reduce((s, r) => s + Number(r.total), 0)
  const f          = faixaRows[0] ?? { f03: 0, f45: 0, f6: 0 }
  const f03        = Number(f.f03 ?? 0)
  const f45        = Number(f.f45 ?? 0)
  const f6         = Number(f.f6  ?? 0)

  const rows: Record<string, unknown>[] = [
    { indicador: 'Crianças 0-6 anos cadastradas', total: criancas, pct: null },
    { indicador: 'Gestantes ativas', total: gestantes, pct: null },
    { indicador: 'Faixa 0-3 anos',   total: f03, pct: pct(f03, criancas) },
    { indicador: 'Faixa 4-5 anos',   total: f45, pct: pct(f45, criancas) },
    { indicador: 'Faixa 6 anos',     total: f6,  pct: pct(f6,  criancas) },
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

  const RISCO_CASE = `
    CASE
      WHEN MAX(CASE WHEN aa.analise_id = 36 AND aa.situacao = 'ALTERADO' THEN aa.data_aplicacao END) IS NOT NULL THEN 'Alto risco'
      WHEN MAX(CASE WHEN aa.analise_id = 37 AND aa.situacao = 'ALTERADO' THEN aa.data_aplicacao END) IS NOT NULL THEN 'Baixo risco (situações especiais)'
      WHEN MAX(CASE WHEN aa.analise_id = 38 AND aa.situacao IN ('ALTERADO','NORMAL') THEN aa.data_aplicacao END) IS NOT NULL THEN 'Baixo risco'
      ELSE 'Sem estratificação'
    END`

  const [geralRows, mais6Rows, trimestreRows, riscoRows, mesesPartoRows, unidadeRiscoRows] = await Promise.all([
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
        SELECT ug.usuario_has_unidade_saude_id, ${RISCO_CASE} AS risco
        ${BASE_GEST_JOIN}
        LEFT JOIN analise_aplicacao aa ON aa.usu_gestacao_id = ug.id AND aa.excluido = 0 AND aa.analise_id IN (36,37,38)
        ${baseGestWhere(loc)} GROUP BY ug.usuario_has_unidade_saude_id
      ) t
    `),
    queryMySQL<{ ano: number; mes: number; n: number }>(`
      SELECT YEAR(ug.data_provavel_parto) AS ano, MONTH(ug.data_provavel_parto) AS mes,
             COUNT(DISTINCT ug.usuario_has_unidade_saude_id) AS n
      ${BASE_GEST_JOIN} ${baseGestWhere(loc)}
        AND ug.data_provavel_parto IS NOT NULL AND ug.data_provavel_parto >= CURDATE()
      GROUP BY ano, mes ORDER BY ano, mes LIMIT 12
    `),
    queryMySQL<{ unidade: string; gestantes: number; alto_risco: number }>(`
      SELECT unidade,
        COUNT(*) AS gestantes,
        SUM(CASE WHEN risco = 'Alto risco' THEN 1 ELSE 0 END) AS alto_risco
      FROM (
        SELECT ug.usuario_has_unidade_saude_id,
               COALESCE(us.nome, 'SEM UNIDADE') AS unidade,
               ${RISCO_CASE} AS risco
        ${BASE_GEST_JOIN}
        LEFT JOIN unidade_saude us ON us.id = uhu.unidade_saude_id
        LEFT JOIN analise_aplicacao aa ON aa.usu_gestacao_id = ug.id AND aa.excluido = 0 AND aa.analise_id IN (36,37,38)
        ${baseGestWhere(loc)} GROUP BY ug.usuario_has_unidade_saude_id, us.nome
      ) t
      GROUP BY unidade
      HAVING alto_risco > 0
      ORDER BY alto_risco DESC, gestantes DESC LIMIT 20
    `),
  ])

  const MESES_PT = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']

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
    ...mesesPartoRows.map(r => ({
      indicador: `Parto previsto: ${MESES_PT[Number(r.mes) - 1]}/${Number(r.ano)}`,
      total: Number(r.n),
      pct: pct(Number(r.n), total),
    })),
    ...unidadeRiscoRows.map(r => ({
      indicador: `Unidade c/ Alto Risco: ${r.unidade}`,
      total: Number(r.alto_risco),
      gestantes_total: Number(r.gestantes),
      pct: pct(Number(r.alto_risco), Number(r.gestantes)),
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
      END AS imc_b,
      CASE
        WHEN mc.perimetro_cefalico IS NULL OR zc.\`class-2\` IS NULL THEN 'Sem dados'
        WHEN mc.perimetro_cefalico < zc.\`class-2\` THEN 'Microcefalia'
        WHEN mc.perimetro_cefalico < zc.\`class3\`  THEN 'Normal'
        ELSE 'Macrocefalia'
      END AS cef_b,
      CASE
        WHEN mb.perimetro_braco IS NULL OR zb.\`class-2\` IS NULL THEN 'Sem dados'
        WHEN mb.perimetro_braco < zb.\`class-2\` THEN 'Perímetro Baixo'
        ELSE 'Normal'
      END AS bra_b
    FROM usuario u
    JOIN end_bairro b ON b.id = u.end_bairro_id
    LEFT JOIN medidas mp ON mp.id = ${ULT('peso')}
    LEFT JOIN medidas ma ON ma.id = ${ULT('altura')}
    LEFT JOIN medidas mi ON mi.id = ${ULT('imc')}
    LEFT JOIN medidas mc ON mc.id = ${ULT('perimetro_cefalico')}
    LEFT JOIN medidas mb ON mb.id = ${ULT('perimetro_braco')}
    LEFT JOIN z_score zp ON zp.tipo = 'peso'           AND zp.meses = mp.idade_meses AND zp.sexo = ${SEXO}
    LEFT JOIN z_score za ON za.tipo = 'estatura'        AND za.meses = ma.idade_meses AND za.sexo = ${SEXO}
    LEFT JOIN z_score zi ON zi.tipo = 'imc'             AND zi.meses = mi.idade_meses AND zi.sexo = ${SEXO}
    LEFT JOIN z_score zc ON zc.tipo = 'per. cefálico'   AND zc.meses = mc.idade_meses AND zc.sexo = ${SEXO}
    LEFT JOIN z_score zb ON zb.tipo = 'cir. braço'      AND zb.meses = mb.idade_meses AND zb.sexo = ${SEXO}
    WHERE u.excluido = 0 AND u.perfil_id IN (5, 9)
      AND b.end_cidade_id <> 283 ${cityFilter(loc, 'b.end_cidade_id')}
      AND u.sexo IS NOT NULL AND u.sexo <> ''
      AND u.nome IS NOT NULL AND u.nome <> ''
      AND u.data_nascimento IS NOT NULL
      AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 0 AND 6
      AND EXISTS (SELECT 1 FROM medidas m WHERE m.usuario_id = u.id AND m.excluido = 0)
  `

  type Row = { peso_b: string; est_b: string; imc_b: string; cef_b: string; bra_b: string }
  const rows = await queryMySQL<Row>(sql)
  const total = rows.length

  const countBy = (col: keyof Row, metrica: string, buckets: string[]) => {
    const counts: Record<string, number> = {}
    for (const b of buckets) counts[b] = 0
    for (const r of rows) counts[r[col]] = (counts[r[col]] ?? 0) + 1
    return buckets.map(b => ({
      metrica,
      classificacao: b,
      total: counts[b] ?? 0,
      pct_do_total: pct(counts[b] ?? 0, total),
    }))
  }

  return [
    { indicador: 'Total crianças avaliadas', total, pct: null },
    ...countBy('peso_b', 'Peso',     ['Muito Baixo Peso', 'Baixo Peso', 'Normal', 'Peso Elevado', 'Sem dados']),
    ...countBy('est_b',  'Estatura', ['Estatura Muito Baixa', 'Estatura Baixa', 'Normal', 'Estatura Z-Score 3', 'Sem dados']),
    ...countBy('imc_b',  'IMC',      ['Magreza Acentuada', 'Magreza', 'Normal', 'Sobrepeso', 'Obesidade', 'Sem dados']),
    ...countBy('cef_b',  'Perímetro Cefálico', ['Microcefalia', 'Normal', 'Macrocefalia', 'Sem dados']),
    ...countBy('bra_b',  'Perímetro Braquial', ['Perímetro Baixo', 'Normal', 'Sem dados']),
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

  const BNCC_USER_JOIN = `JOIN usuario u ON u.id = aa.usuario_id JOIN end_bairro b ON b.id = u.end_bairro_id`
  const bnccChildWhere = `
    AND u.excluido = 0 AND u.perfil_id IN (5, 9) AND b.end_cidade_id <> 283
    ${cityFilter(loc, 'b.end_cidade_id')}
    AND u.nome IS NOT NULL AND u.nome <> ''
    AND u.data_nascimento IS NOT NULL
    AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7`

  const [totalRows, matriculadosRows, freqRows, encamRows, breakdownRows, encamEspRows] = await Promise.all([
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
    queryMySQL<{ zona: string; cor: string; etapa: string; sim: number; nao: number; total: number }>(`
      SELECT zona, cor, etapa,
        SUM(has_mat) AS sim, COUNT(*) - SUM(has_mat) AS nao, COUNT(*) AS total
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
        LEFT JOIN escola_turma_has_aluno etha ON etha.usuario_has_unidade_saude_id = uhu.id
          AND etha.excluido = 0 AND etha.situacao = 'ativo'
        WHERE u.excluido = 0 AND u.perfil_id IN (5, 9) AND b.end_cidade_id <> 283
          ${cityFilter(loc, 'b.end_cidade_id')}
          AND u.nome IS NOT NULL AND u.nome <> ''
          AND u.data_nascimento IS NOT NULL
          AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
        GROUP BY u.cpf
      ) t
      GROUP BY zona, cor, etapa
    `),
    queryMySQL<{ especialidade: string; n: number }>(`
      SELECT ar.resposta AS especialidade, COUNT(DISTINCT aa.usuario_id) AS n
      FROM analise_aplicacao aa
      JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
      JOIN ana_resposta_ana ara ON ara.analise_aplicacao_id = aa.id
      JOIN ana_resposta ar ON ar.id = ara.ana_resposta_id AND ar.excluido = 0
      ${BNCC_USER_JOIN}
      WHERE aa.excluido = 0 AND aa.usuario_id IS NOT NULL
        AND aa.escola_turma_has_aluno_id IS NOT NULL
        ${bnccChildWhere}
        AND ar.resposta IN (
          'Acompanhamento com psicólogo(a)',
          'Acompanhamento com psicopedagogo(a)',
          'Acompanhamento com assistencia social',
          'Avaliação com Neuropediatra',
          'Avaliação com Fonoaudiólogo(a)',
          'Avaliação com Médico na UBS'
        )
      GROUP BY ar.resposta ORDER BY n DESC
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

  // Agrega o breakdown cruzado em 3 dimensões (zona, cor, etapa)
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

  const breakdownRowsOut = (map: Map<string, Agg>, prefix: string) =>
    [...map.entries()].map(([key, a]) => ({
      indicador: `${prefix}: ${key}`,
      matriculados: a.sim,
      sem_matricula: a.nao,
      total: a.total,
      pct: pct(a.sim, a.total),
    }))

  return [
    { indicador: 'Total crianças 0-6',       total, pct: null },
    { indicador: 'Matriculados',             total: matricul,  pct: pct(matricul, total) },
    { indicador: 'Sem matrícula',            total: total - matricul, pct: pct(total - matricul, total) },
    { indicador: 'Frequência escolar',       total: presencas, pct: pct(presencas, totalAulas) },
    { indicador: 'Creche (0-3 anos)',         total: crecheMat, pct: pct(crecheMat, crescTotal) },
    { indicador: 'Pré-escola (4-5 anos)',     total: preMat,    pct: pct(preMat, preTotal) },
    { indicador: 'Encaminhamento BNCC',      total: encam,     pct: pct(encam, bnccTotal) },
    ...breakdownRowsOut(zonaMap,  'Matrícula por Zona'),
    ...breakdownRowsOut(corMap,   'Matrícula por Cor/Raça'),
    ...breakdownRowsOut(etapaMap, 'Matrícula por Etapa'),
    ...encamEspRows.map(r => ({
      indicador: `Encaminhamento: ${r.especialidade}`,
      total: Number(r.n),
      pct: pct(Number(r.n), bnccTotal),
    })),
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
    WHERE rr.excluido = 0 AND LOWER(re.opcao) NOT LIKE '%aplica%'
    GROUP BY re.id, re.opcao ORDER BY familias DESC LIMIT 8
  `

  const sqlRenda = `
    SELECT re.opcao, COUNT(DISTINCT COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)) AS familias
    ${FAM_BASE(loc)} AND rrs.roteiro_questao_id = 896
    JOIN roteiro_escolha re ON re.id = rrs.roteiro_escolha_id
    WHERE rr.excluido = 0 GROUP BY re.id, re.opcao ORDER BY re.id
  `

  const sqlAgua = `
    SELECT rrs.roteiro_escolha_id, re.opcao,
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
    WHERE rr.excluido = 0 GROUP BY rrs.roteiro_escolha_id, re.opcao ORDER BY familias DESC
  `

  const sqlEscolaridade = `
    SELECT u.escolaridade, COUNT(DISTINCT u.id) AS total
    FROM usuario u
    JOIN usuario_has_usu_familia uhuf ON uhuf.usuario_id = u.id
    JOIN usu_familia uf ON uf.id = uhuf.usu_familia_id
    WHERE u.excluido = 0 AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
      ${bairroCityFilter(loc, 'uf.end_bairro_id')}
      AND LOWER(uf.nome) NOT LIKE '%teste%' AND LOWER(uf.nome) NOT LIKE '%gestant%' AND LOWER(uf.nome) NOT LIKE '%criançs%'
      AND u.escolaridade IS NOT NULL AND u.escolaridade <> ''
      AND uhuf.responsavel = 1
    GROUP BY u.escolaridade ORDER BY total DESC
  `

  const sqlComunidades = `
    SELECT u.tipo_comunidade, COUNT(DISTINCT u.id) AS total
    FROM usuario u
    JOIN usuario_has_usu_familia uhuf ON uhuf.usuario_id = u.id AND uhuf.responsavel = 1
    JOIN usu_familia uf ON uf.id = uhuf.usu_familia_id
    JOIN roteiro_responder rr ON rr.usu_familia_id = uf.id
      AND rr.roteiro_parecer_id = 57 AND rr.excluido = 0
    WHERE u.excluido = 0 AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
      ${bairroCityFilter(loc, 'uf.end_bairro_id')}
      AND LOWER(uf.nome) NOT LIKE '%teste%' AND LOWER(uf.nome) NOT LIKE '%gestant%' AND LOWER(uf.nome) NOT LIKE '%criançs%'
      AND u.tipo_comunidade IS NOT NULL AND u.tipo_comunidade <> ''
    GROUP BY u.tipo_comunidade ORDER BY total DESC
  `

  const sqlIndicadores = `
    SELECT rrs.roteiro_questao_id AS q,
      SUM(CASE WHEN rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS sim,
      SUM(CASE WHEN rrs.resposta_booleana IN (0, 1) THEN 1 ELSE 0 END) AS total
    ${FAM_BASE(loc)} AND rrs.roteiro_questao_id IN (908, 906)
    WHERE rr.excluido = 0 GROUP BY rrs.roteiro_questao_id
  `

  const sqlCriancas = `
    SELECT
      SUM(rcn_total) AS rcn_total, SUM(rcn_sim) AS rcn_sim,
      SUM(laudo_total) AS laudo_total, SUM(laudo_sim) AS laudo_sim,
      SUM(creche_total) AS creche_total, SUM(creche_sim) AS creche_sim,
      SUM(pre_total) AS pre_total, SUM(pre_sim) AS pre_sim,
      SUM(trab_total) AS trab_total, SUM(trab_sim) AS trab_sim
    FROM (
      SELECT rr.usuario_has_usu_familia_id AS uhuf_id,
        MAX(CASE WHEN rrs.roteiro_questao_id = 927 THEN 1 ELSE 0 END) AS rcn_total,
        MAX(CASE WHEN rrs.roteiro_questao_id = 927 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS rcn_sim,
        MAX(CASE WHEN rrs.roteiro_questao_id = 931 THEN 1 ELSE 0 END) AS laudo_total,
        MAX(CASE WHEN rrs.roteiro_questao_id = 931 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS laudo_sim,
        MAX(CASE WHEN rrs.roteiro_questao_id = 934 THEN 1 ELSE 0 END) AS creche_total,
        MAX(CASE WHEN rrs.roteiro_questao_id = 934 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS creche_sim,
        MAX(CASE WHEN rrs.roteiro_questao_id = 935 THEN 1 ELSE 0 END) AS pre_total,
        MAX(CASE WHEN rrs.roteiro_questao_id = 935 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS pre_sim,
        MAX(CASE WHEN rrs.roteiro_questao_id = 938 THEN 1 ELSE 0 END) AS trab_total,
        MAX(CASE WHEN rrs.roteiro_questao_id = 938 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS trab_sim
      FROM roteiro_responder rr
      LEFT JOIN usuario_has_usu_familia uhuf ON uhuf.id = rr.usuario_has_usu_familia_id
      JOIN usu_familia uf ON uf.id = COALESCE(rr.usu_familia_id, uhuf.usu_familia_id)
        AND uf.excluido = 0 AND uf.end_bairro_id <> 15955
        ${bairroCityFilter(loc, 'uf.end_bairro_id')}
        AND LOWER(uf.nome) NOT LIKE '%teste%' AND LOWER(uf.nome) NOT LIKE '%gestant%' AND LOWER(uf.nome) NOT LIKE '%criançs%'
      LEFT JOIN roteiro_resposta rrs ON rrs.roteiro_responder_id = rr.id AND rrs.excluido = 0
        AND rrs.roteiro_questao_id IN (927, 931, 934, 935, 938)
      WHERE rr.excluido <> 1 AND rr.roteiro_parecer_id = 59
      GROUP BY rr.usuario_has_usu_familia_id
    ) t
  `

  const sqlGestante = `
    SELECT
      SUM(menor_14) AS menor_14, SUM(de_14_17) AS de_14_17, SUM(maior_18) AS maior_18,
      SUM(pre_total) AS pre_total, SUM(pre_sim) AS pre_sim,
      SUM(viol_total) AS viol_total, SUM(viol_sim) AS viol_sim
    FROM (
      SELECT rr.usuario_has_usu_familia_id AS uhuf_id,
        MAX(CASE WHEN rrs.roteiro_questao_id = 913 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS menor_14,
        CASE
          WHEN MAX(CASE WHEN rrs.roteiro_questao_id = 913 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) = 0
           AND MAX(CASE WHEN rrs.roteiro_questao_id = 914 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) = 1 THEN 1 ELSE 0
        END AS de_14_17,
        CASE
          WHEN MAX(CASE WHEN rrs.roteiro_questao_id IN (913, 914) THEN 1 ELSE 0 END) = 1
           AND MAX(CASE WHEN rrs.roteiro_questao_id = 914 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) = 0 THEN 1 ELSE 0
        END AS maior_18,
        MAX(CASE WHEN rrs.roteiro_questao_id = 921 THEN 1 ELSE 0 END) AS pre_total,
        MAX(CASE WHEN rrs.roteiro_questao_id = 921 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS pre_sim,
        MAX(CASE WHEN rrs.roteiro_questao_id = 923 THEN 1 ELSE 0 END) AS viol_total,
        MAX(CASE WHEN rrs.roteiro_questao_id = 923 AND rrs.resposta_booleana = 1 THEN 1 ELSE 0 END) AS viol_sim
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
    ) t
  `

  const [p57Rows, pobRows, insegRows, benefRows, rendaRows, aguaRows, escolRows, comunRows, indicRows, criRows, gestRows] = await Promise.all([
    queryMySQL<{ total_avaliadas: number; cadunico: number; beneficio: number; visita_acs: number; visita_cras: number; area_risco: number }>(sqlParecer57),
    queryMySQL<{ extrema: number; total_q896: number }>(sqlPobreza),
    queryMySQL<{ q: number; sim: number; nao: number }>(sqlInseg),
    queryMySQL<{ opcao: string; familias: number }>(sqlBeneficios),
    queryMySQL<{ opcao: string; familias: number }>(sqlRenda),
    queryMySQL<{ roteiro_escolha_id: number; opcao: string; familias: number }>(sqlAgua),
    queryMySQL<{ escolaridade: string; total: number }>(sqlEscolaridade),
    queryMySQL<{ tipo_comunidade: string; total: number }>(sqlComunidades),
    queryMySQL<{ q: number; sim: number; total: number }>(sqlIndicadores),
    queryMySQL<{ rcn_total: number; rcn_sim: number; laudo_total: number; laudo_sim: number; creche_total: number; creche_sim: number; pre_total: number; pre_sim: number; trab_total: number; trab_sim: number }>(sqlCriancas),
    queryMySQL<{ menor_14: number; de_14_17: number; maior_18: number; pre_total: number; pre_sim: number; viol_total: number; viol_sim: number }>(sqlGestante),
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
    indicador: `Benefício: ${r.opcao}`,
    total: Number(r.familias),
    pct: null as number | null,
  }))

  // Renda per capita (escolha única → denominador soma das faixas)
  const rendaTotal = rendaRows.reduce((s, r) => s + Number(r.familias), 0)
  const rendaRows2 = rendaRows.map(r => ({
    indicador: `Renda per capita: ${r.opcao}`,
    total: Number(r.familias),
    pct: pct(Number(r.familias), rendaTotal),
  }))

  // Abastecimento de água — escolha 1109 = Rede pública (TEM saneamento)
  const REDE_PUBLICA_ID = 1109
  const aguaTotal = aguaRows.reduce((s, r) => s + Number(r.familias), 0)
  const semSan = aguaRows.filter(r => Number(r.roteiro_escolha_id) !== REDE_PUBLICA_ID).reduce((s, r) => s + Number(r.familias), 0)
  const aguaRows2 = aguaRows.map(r => ({
    indicador: `Abastecimento de água: ${r.opcao}`,
    total: Number(r.familias),
    pct: pct(Number(r.familias), aguaTotal),
  }))

  // Escolaridade dos responsáveis
  const escolTotal = escolRows.reduce((s, r) => s + Number(r.total), 0)
  const escolRows2 = escolRows.map(r => ({
    indicador: `Escolaridade: ${r.escolaridade}`,
    total: Number(r.total),
    pct: pct(Number(r.total), escolTotal),
  }))

  // Comunidades tradicionais / etnias
  const comunTotal = comunRows.reduce((s, r) => s + Number(r.total), 0)
  const comunRows2 = comunRows.map(r => ({
    indicador: `Comunidade: ${r.tipo_comunidade}`,
    total: Number(r.total),
    pct: pct(Number(r.total), comunTotal),
  }))

  // Indicadores de vulnerabilidade (q 908 sim_ruim, q 906 sim_bom)
  const INDIC_DEF: Record<number, { label: string; dir: 'sim_ruim' | 'sim_bom' }> = {
    908: { label: 'Reside em área de risco', dir: 'sim_ruim' },
    906: { label: 'Não possui fornecimento de energia elétrica', dir: 'sim_bom' },
  }
  const indicRows2 = Object.entries(INDIC_DEF).map(([qStr, def]) => {
    const q = Number(qStr)
    const row = indicRows.find(r => Number(r.q) === q)
    const sim = Number(row?.sim ?? 0), totalQ = Number(row?.total ?? 0)
    const n = def.dir === 'sim_ruim' ? sim : Math.max(0, totalQ - sim)
    return { indicador: `Vulnerabilidade: ${def.label}`, total: n, pct: pct(n, totalQ) }
  })

  // Caracterização da criança (parecer 59)
  const c = criRows[0] ?? {} as Record<string, unknown>
  const criancaRows = [
    { indicador: 'Caracterização Criança — Possui RCN',          total: Number(c.rcn_sim ?? 0),    pct: pct(Number(c.rcn_sim ?? 0), Number(c.rcn_total ?? 0)) },
    { indicador: 'Caracterização Criança — Possui laudo médico', total: Number(c.laudo_sim ?? 0),  pct: pct(Number(c.laudo_sim ?? 0), Number(c.laudo_total ?? 0)) },
    { indicador: 'Caracterização Criança — Sem creche (0-3)',     total: Number(c.creche_sim ?? 0), pct: pct(Number(c.creche_sim ?? 0), Number(c.creche_total ?? 0)) },
    { indicador: 'Caracterização Criança — Sem pré-escola (4-6)', total: Number(c.pre_sim ?? 0),    pct: pct(Number(c.pre_sim ?? 0),    Number(c.pre_total ?? 0)) },
    { indicador: 'Caracterização Criança — Trabalho infantil',     total: Number(c.trab_sim ?? 0),   pct: pct(Number(c.trab_sim ?? 0),   Number(c.trab_total ?? 0)) },
  ]

  // Caracterização da gestante (parecer 58)
  const g = gestRows[0] ?? {} as Record<string, unknown>
  const faixaTotG = Number(g.menor_14 ?? 0) + Number(g.de_14_17 ?? 0) + Number(g.maior_18 ?? 0)
  const gestanteRows = [
    { indicador: 'Caracterização Gestante — Menor de 14 anos', total: Number(g.menor_14 ?? 0), pct: pct(Number(g.menor_14 ?? 0), faixaTotG) },
    { indicador: 'Caracterização Gestante — De 14 a 17 anos',  total: Number(g.de_14_17 ?? 0), pct: pct(Number(g.de_14_17 ?? 0), faixaTotG) },
    { indicador: 'Caracterização Gestante — 18 anos ou mais',  total: Number(g.maior_18 ?? 0), pct: pct(Number(g.maior_18 ?? 0), faixaTotG) },
    { indicador: 'Caracterização Gestante — Já fez pré-natal', total: Number(g.pre_sim ?? 0),  pct: pct(Number(g.pre_sim ?? 0),  Number(g.pre_total ?? 0)) },
    { indicador: 'Caracterização Gestante — Vivenciou violência', total: Number(g.viol_sim ?? 0), pct: pct(Number(g.viol_sim ?? 0), Number(g.viol_total ?? 0)) },
  ]

  const saneamentoRow = [{ indicador: 'Famílias sem saneamento básico', total: semSan, pct: pct(semSan, aguaTotal) }]

  return [
    ...kpis,
    ...insegRows2,
    ...benefRows2,
    ...rendaRows2,
    ...saneamentoRow,
    ...aguaRows2,
    ...escolRows2,
    ...comunRows2,
    ...indicRows2,
    ...criancaRows,
    ...gestanteRows,
  ]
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

  // Tabela com mojibake nos acentos; excluímos MIF e usamos a coluna "ano (uid)".
  const rows = await executeQuery(`
    SELECT m."ano (uid)" AS ano,
           SUM(m.valor)::int AS obitos_maternos,
           SUM(n.valor)::int AS nascidos_vivos,
           ROUND(SUM(m.valor)::numeric / NULLIF(SUM(n.valor), 0) * 100000, 1) AS taxa_100mil
    FROM mortalidade_materna_completa_pi m
    JOIN tb_fat_gov_nascidos_vivos n ON n.chave = m.chave
    WHERE m."indicador (nome)" = 'Maternos declarados'
      AND m."indicador (nome)" NOT LIKE '%MIF%' AND m."indicador (nome)" NOT LIKE '%mif%'
      ${cidadeClause}
    GROUP BY m."ano (uid)" ORDER BY m."ano (uid)"
  `)

  return rows
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 10. CARRETINHA — saúde móvel/oftalmologia (PostgreSQL)                      */
/* ══════════════════════════════════════════════════════════════════════════ */

async function executeCarretinha(p: CatalogParams): Promise<Record<string, unknown>[]> {
  const cidadeClause = p.cidadeNome
    ? `AND t.cd_ibge::bigint = (SELECT DISTINCT "localidade (uid)" FROM tb_fat_gov_nascidos_vivos WHERE "localidade (nome)" = '${p.cidadeNome.replace(/'/g, "''")}' LIMIT 1)`
    : ''

  const [totalRows, carretinhaRows, zonaRows, sexoRows, corRows, espRows, idadeRows, oculosRows] = await Promise.all([
    executeQuery(`SELECT COUNT(*) AS total FROM tbmvcarretinha t WHERE 1=1 ${cidadeClause}`),
    executeQuery(`SELECT ds_ori_ate AS k, COUNT(*) AS total FROM tbmvcarretinha t WHERE ds_ori_ate IS NOT NULL ${cidadeClause} GROUP BY ds_ori_ate ORDER BY total DESC`),
    executeQuery(`SELECT zona_moradia AS k, COUNT(*) AS total FROM tbmvcarretinha t WHERE zona_moradia IS NOT NULL ${cidadeClause} GROUP BY zona_moradia ORDER BY total DESC`),
    executeQuery(`SELECT sexo AS k, COUNT(*) AS total FROM tbmvcarretinha t WHERE sexo IS NOT NULL AND sexo <> '' ${cidadeClause} GROUP BY sexo ORDER BY total DESC`),
    executeQuery(`SELECT cor AS k, COUNT(*) AS total FROM tbmvcarretinha t WHERE cor IS NOT NULL AND cor <> '' ${cidadeClause} GROUP BY cor ORDER BY total DESC`),
    executeQuery(`SELECT ds_especialid AS k, COUNT(*) AS total FROM tbmvcarretinha t WHERE ds_especialid IS NOT NULL AND ds_especialid <> '' ${cidadeClause} GROUP BY ds_especialid ORDER BY total DESC LIMIT 15`),
    executeQuery(`
      SELECT faixa AS k, COUNT(*) AS total FROM (
        SELECT CASE
          WHEN EXTRACT(YEAR FROM AGE(TO_DATE(data_nascimento, 'DD/MM/YYYY')))::int = 0 THEN '0 anos'
          WHEN EXTRACT(YEAR FROM AGE(TO_DATE(data_nascimento, 'DD/MM/YYYY')))::int BETWEEN 1 AND 2 THEN '1-2 anos'
          WHEN EXTRACT(YEAR FROM AGE(TO_DATE(data_nascimento, 'DD/MM/YYYY')))::int BETWEEN 3 AND 4 THEN '3-4 anos'
          WHEN EXTRACT(YEAR FROM AGE(TO_DATE(data_nascimento, 'DD/MM/YYYY')))::int BETWEEN 5 AND 6 THEN '5-6 anos'
          WHEN EXTRACT(YEAR FROM AGE(TO_DATE(data_nascimento, 'DD/MM/YYYY')))::int BETWEEN 7 AND 8 THEN '7-8 anos'
          ELSE '9+ anos' END AS faixa
        FROM tbmvcarretinha t
        WHERE data_nascimento IS NOT NULL AND data_nascimento ~ '^\\d{2}/\\d{2}/\\d{4}$' ${cidadeClause}
      ) sub GROUP BY faixa ORDER BY faixa
    `),
    executeQuery(`
      SELECT
        SUM(CASE WHEN sn_prescricao_oculos = 'S' THEN 1 ELSE 0 END) AS com_oculos,
        COUNT(*) AS total_oftalmologia
      FROM tbmvcarretinha t WHERE ds_especialid = 'OFTALMOLOGIA' ${cidadeClause}
    `),
  ])

  const total = Number((totalRows[0] as { total: unknown })?.total ?? 0)
  const comOculos = Number((oculosRows[0] as { com_oculos: unknown })?.com_oculos ?? 0)
  const totalOft = Number((oculosRows[0] as { total_oftalmologia: unknown })?.total_oftalmologia ?? 0)

  const mapRows = (rows: Record<string, unknown>[], prefix: string) => rows.map(r => ({
    indicador: `${prefix}: ${String(r.k)}`,
    total: Number(r.total ?? 0),
    pct: pct(Number(r.total ?? 0), total),
  }))

  return [
    { indicador: 'Total atendimentos Carretinha', total, pct: null },
    { indicador: 'Com prescrição de óculos (entre atendimentos oftalmológicos)', total: comOculos, oftalmologia_total: totalOft, pct: pct(comOculos, totalOft) },
    ...mapRows(carretinhaRows, 'Por carretinha'),
    ...mapRows(zonaRows, 'Por zona'),
    ...mapRows(sexoRows, 'Por sexo'),
    ...mapRows(corRows, 'Por cor/raça'),
    ...mapRows(espRows, 'Por especialidade'),
    ...mapRows(idadeRows, 'Por faixa etária'),
  ]
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 11. AVALIAÇÕES BNCC — encaminhamentos por idade (MySQL)                     */
/* ══════════════════════════════════════════════════════════════════════════ */

async function executeAvaliacoesBncc(p: CatalogParams): Promise<Record<string, unknown>[]> {
  const loc = toLoc(p)
  const SOCIAL = ['Acompanhamento com psicopedagogo(a)', 'Acompanhamento com psicólogo(a)', 'Acompanhamento com assistencia social']
  const SAUDE  = ['Avaliação com Neuropediatra', 'Avaliação com Fonoaudiólogo(a)', 'Avaliação com Médico na UBS']
  const ESP_DETALHE = ['Acompanhamento com psicopedagogo(a)', 'Acompanhamento com psicólogo(a)', 'Avaliação com Neuropediatra', 'Avaliação com Fonoaudiólogo(a)']
  const toSql = (arr: string[]) => arr.map(s => `'${s.replace(/'/g, "''")}'`).join(',')
  const ALL = [...SOCIAL, ...SAUDE]

  const userJoin = `JOIN usuario u ON u.id = aa.usuario_id JOIN end_bairro b ON b.id = u.end_bairro_id`
  const cityClause = hasFilter(loc) ? cityFilter(loc, 'b.end_cidade_id') : ''

  const [idadeRows, totalIdadeRows, espRows, globalRows] = await Promise.all([
    queryMySQL<{ idade: number; social: number; saude: number }>(`
      SELECT TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) AS idade,
        SUM(CASE WHEN ar.resposta IN (${toSql(SOCIAL)}) THEN 1 ELSE 0 END) AS social,
        SUM(CASE WHEN ar.resposta IN (${toSql(SAUDE)})  THEN 1 ELSE 0 END) AS saude
      FROM analise_aplicacao aa
      JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
      JOIN ana_resposta_ana ara ON ara.analise_aplicacao_id = aa.id
      JOIN ana_resposta ar ON ar.id = ara.ana_resposta_id AND ar.excluido = 0
        AND ar.resposta IN (${toSql(ALL)})
      ${userJoin}
      WHERE aa.excluido = 0 AND aa.usuario_id IS NOT NULL ${cityClause}
        AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 1 AND 6
      GROUP BY idade ORDER BY idade
    `),
    queryMySQL<{ idade: number; total_bncc: number }>(`
      SELECT TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) AS idade,
        COUNT(DISTINCT aa.usuario_id) AS total_bncc
      FROM analise_aplicacao aa
      JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
      ${userJoin}
      WHERE aa.excluido = 0 AND aa.usuario_id IS NOT NULL ${cityClause}
        AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) BETWEEN 1 AND 6
      GROUP BY idade ORDER BY idade
    `),
    queryMySQL<{ especialidade: string; total: number }>(`
      SELECT ar.resposta AS especialidade, COUNT(DISTINCT aa.usuario_id) AS total
      FROM analise_aplicacao aa
      JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
      JOIN ana_resposta_ana ara ON ara.analise_aplicacao_id = aa.id
      JOIN ana_resposta ar ON ar.id = ara.ana_resposta_id AND ar.excluido = 0
        AND ar.resposta IN (${toSql(ESP_DETALHE)})
      ${userJoin}
      WHERE aa.excluido = 0 AND aa.usuario_id IS NOT NULL ${cityClause}
      GROUP BY ar.resposta
    `),
    queryMySQL<{ total_bncc: number }>(`
      SELECT COUNT(DISTINCT aa.usuario_id) AS total_bncc
      FROM analise_aplicacao aa
      JOIN analise a ON a.id = aa.analise_id AND a.titulo LIKE '%BNCC%'
      ${userJoin}
      WHERE aa.excluido = 0 AND aa.usuario_id IS NOT NULL ${cityClause}
    `),
  ])

  const totalBncc = Number(globalRows[0]?.total_bncc ?? 0)
  const bnccMap = Object.fromEntries(totalIdadeRows.map(r => [Number(r.idade), Number(r.total_bncc)]))

  const porIdade = idadeRows.map(r => {
    const idade = Number(r.idade)
    const totalI = bnccMap[idade] ?? 0
    const social = Number(r.social), saude = Number(r.saude)
    return {
      indicador: `BNCC ${idade} ano(s) — Social/Saúde`,
      idade, social, saude, total_avaliados: totalI,
      pct_social: pct(social, totalI), pct_saude: pct(saude, totalI),
    }
  })

  const porEspecialidade = espRows.map(r => ({
    indicador: `BNCC encaminhamento: ${r.especialidade}`,
    total: Number(r.total),
    pct: pct(Number(r.total), totalBncc),
  }))

  return [
    { indicador: 'Total avaliados BNCC', total: totalBncc, pct: null },
    ...porIdade,
    ...porEspecialidade,
  ]
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 12. PPAIC LEITURA — avaliação 1º/2º ano EF (MySQL)                          */
/* ══════════════════════════════════════════════════════════════════════════ */

async function executePpaicLeitura(p: CatalogParams): Promise<Record<string, unknown>[]> {
  const loc = toLoc(p)
  const ANALISE_ID = 111
  const SERIES = [6, 7]

  const cityJoinEtha = hasFilter(loc) ? `
    JOIN usuario_has_unidade_saude uhu ON uhu.id = etha.usuario_has_unidade_saude_id
    JOIN usuario u ON u.id = uhu.usuario_id
    JOIN end_bairro b ON b.id = u.end_bairro_id
  ` : ''
  const cityClauseEtha = hasFilter(loc) ? cityFilter(loc, 'b.end_cidade_id') : ''

  const aaJoinUser = hasFilter(loc) ? `
    JOIN escola_turma_has_aluno etha ON etha.id = aa.escola_turma_has_aluno_id
    JOIN usuario_has_unidade_saude uhu ON uhu.id = etha.usuario_has_unidade_saude_id
    JOIN usuario u ON u.id = uhu.usuario_id
    JOIN end_bairro b ON b.id = u.end_bairro_id
  ` : ''

  const [elegRows, avalRows, respRows] = await Promise.all([
    queryMySQL<{ elegiveis: number }>(`
      SELECT COUNT(DISTINCT etha.id) AS elegiveis
      FROM escola_turma_has_aluno etha
      JOIN escola_turma et ON et.id = etha.escola_turma_id AND et.excluido = 0 AND et.ano = YEAR(CURDATE())
      JOIN escola_serie_vinculada esv ON esv.id = et.escola_serie_vinculada_id AND esv.excluido = 0
      ${cityJoinEtha}
      WHERE etha.excluido = 0 AND etha.situacao = 'ativo'
        AND esv.escola_serie_id IN (${SERIES.join(',')})
        ${cityClauseEtha}
    `),
    queryMySQL<{ avaliados: number }>(`
      SELECT COUNT(DISTINCT aa.escola_turma_has_aluno_id) AS avaliados
      FROM analise_aplicacao aa ${aaJoinUser}
      WHERE aa.analise_id = ${ANALISE_ID} AND aa.excluido = 0
        AND aa.escola_turma_has_aluno_id IS NOT NULL
        ${hasFilter(loc) ? cityFilter(loc, 'b.end_cidade_id') : ''}
    `),
    queryMySQL<{ questao: string; sim: number; nao: number }>(`
      SELECT aq.questao,
        SUM(CASE WHEN ar.resposta = 'Sim' THEN 1 ELSE 0 END) AS sim,
        SUM(CASE WHEN ar.resposta = 'Não' THEN 1 ELSE 0 END) AS nao
      FROM analise_aplicacao aa
      JOIN ana_resposta_ana ara ON ara.analise_aplicacao_id = aa.id
      JOIN ana_resposta ar ON ar.id = ara.ana_resposta_id AND ar.excluido = 0
      JOIN ana_questao aq ON aq.id = ar.ana_questao_id
        AND aq.id IN (2127, 2128, 2129, 2130, 2131, 2132, 2133, 2134)
      ${aaJoinUser}
      WHERE aa.analise_id = ${ANALISE_ID} AND aa.excluido = 0
        AND aa.escola_turma_has_aluno_id IS NOT NULL
        ${hasFilter(loc) ? cityFilter(loc, 'b.end_cidade_id') : ''}
      GROUP BY aq.id, aq.questao
    `),
  ])

  const elegiveis = Number(elegRows[0]?.elegiveis ?? 0)
  const avaliados = Number(avalRows[0]?.avaliados ?? 0)

  return [
    { indicador: 'PPAIC — Alunos elegíveis (1º e 2º ano EF)', total: elegiveis, pct: null },
    { indicador: 'PPAIC — Alunos avaliados',                  total: avaliados, pct: pct(avaliados, elegiveis) },
    ...respRows.map(r => {
      const sim = Number(r.sim), nao = Number(r.nao), tot = sim + nao
      return {
        indicador: `PPAIC: ${r.questao.trim()}`,
        total_sim: sim,
        total_nao: nao,
        pct_sim: pct(sim, tot),
        pct_nao: pct(nao, tot),
      }
    }),
  ]
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 13. NASCIDOS VIVOS — DATASUS/SINASC (PostgreSQL)                            */
/* ══════════════════════════════════════════════════════════════════════════ */

async function executeNascidosVivos(p: CatalogParams): Promise<Record<string, unknown>[]> {
  const cidadeClause = p.cidadeNome
    ? `AND "localidade (nome)" = '${p.cidadeNome.replace(/'/g, "''")}'`
    : ''

  const rows = await executeQuery(`
    SELECT ano, SUM(valor)::int AS nascidos_vivos
    FROM tb_fat_gov_nascidos_vivos
    WHERE 1=1 ${cidadeClause}
    GROUP BY ano ORDER BY ano
  `)

  return rows.map(r => ({
    ano: Number(r.ano),
    nascidos_vivos: Number(r.nascidos_vivos),
  }))
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* CATÁLOGO EXPORTADO                                                          */
/* ══════════════════════════════════════════════════════════════════════════ */

export const QUERY_CATALOG: QueryTemplate[] = [
  {
    id: 'dashboard-demographics',
    db: 'mysql',
    description:
      'Demografia das crianças 0-6 anos e gestantes ativas do PPI: contagens totais, distribuição por faixa etária (0-3 anos, 4-5 anos, 6 anos), por zona (rural/urbana) e por cor/raça. Use para perguntas como: quantas crianças, quantas gestantes, faixa etária, distribuição por zona, distribuição racial.',
    execute: executeDashboardDemographics,
  },
  {
    id: 'saude-gestantes',
    db: 'mysql',
    description:
      'Saúde gestacional completa: total de gestantes, adolescentes (≤19 anos), IMA (≥35 anos), 6+ consultas pré-natal, distribuição por trimestre, estratificação de risco (alto risco, baixo risco, sem estratificação), meses prováveis de parto, ranking de unidades de saúde com mais gestantes de alto risco. Use para perguntas sobre risco gestacional, pré-natal, trimestres, unidades com alto risco, calendário de partos.',
    execute: executeSaudeGestantes,
  },
  {
    id: 'nutricao',
    db: 'mysql',
    description:
      'Avaliação nutricional/antropométrica de crianças 0-6 anos. Classifica cada criança em 5 métricas: Peso (baixo peso/normal/elevado), Estatura (baixa/normal), IMC (magreza/normal/sobrepeso/obesidade), Perímetro Cefálico (microcefalia/normal/macrocefalia), Perímetro Braquial (baixo/normal). Use para desnutrição, obesidade, microcefalia, antropometria infantil.',
    execute: executeNutricao,
  },
  {
    id: 'parentalidade',
    db: 'mysql',
    description:
      'Parentalidade e família: insegurança alimentar (roteiro 53), famílias com criança 0-6, famílias monoparentais (Mãe/Pai), taxa de matrícula, creche e pré-escola. Use para perguntas sobre famílias, monoparentalidade, matrículas, insegurança alimentar leve.',
    execute: executeParentalidade,
  },
  {
    id: 'educacao',
    db: 'mysql',
    description:
      'Educação completa para crianças 0-6 anos: matrícula total/sem matrícula, frequência escolar (%), creche (0-3 anos), pré-escola (4-5 anos), encaminhamentos intersetoriais BNCC, breakdown de matrícula por zona (urbana/rural), por cor/raça, por etapa (Creche/Pré-escola/Ensino Fundamental) e encaminhamentos por especialidade (psicólogo, psicopedagogo, fonoaudiólogo, neuropediatra, médico UBS, assistência social). Use para perguntas sobre escola, matrícula, frequência, BNCC, encaminhamentos.',
    execute: executeEducacao,
  },
  {
    id: 'seguranca-social',
    db: 'mysql',
    description:
      'Segurança social e vulnerabilidade de famílias avaliadas (roteiro 57). Cobre: CadÚnico, benefícios sociais, visitas ACS/CRAS, área de risco, pobreza extrema (≤R$105/cap), insegurança alimentar grave (943/944), distribuição de benefícios, renda per capita, abastecimento de água e saneamento básico, escolaridade dos responsáveis, comunidades tradicionais e etnias (quilombolas, indígenas), indicadores de vulnerabilidade (energia elétrica, área de risco), caracterização da criança (RCN, laudo, sem creche, sem pré-escola, trabalho infantil) e caracterização da gestante (faixa etária, pré-natal, violência). Use para pobreza, Bolsa Família, saneamento, comunidades, escolaridade, vulnerabilidade.',
    execute: executeSegurancaSocial,
  },
  {
    id: 'cobertura-vacinal',
    db: 'postgres',
    description:
      'Cobertura vacinal por vacina e ano — dados DATASUS/RNDS. Retorna % de cobertura por vacina nos últimos 5 anos. Aceita filtro por cidade e vacina específica. Use para perguntas sobre vacinas (BCG, Polio, Hepatite B, Pentavalente, Pneumo 10, Rotavírus, Meningo C, DTP, Tríplice Viral, Hepatite A, Varicela, Febre Amarela), cobertura imunológica, imunização.',
    execute: executeCoberturaVacinal,
  },
  {
    id: 'mortalidade-infantil',
    db: 'postgres',
    description:
      'Mortalidade infantil por ano — dados DATASUS/SIM. Retorna óbitos totais, causas evitáveis e taxa por 1.000 nascidos vivos. Grupos: Infantil (<1 ano), Neonatal (<28 dias), Pós-neonatal (28d a 1 ano). Use para óbitos infantis, mortalidade neonatal, causas evitáveis.',
    execute: executeMortalidadeInfantil,
  },
  {
    id: 'mortalidade-materna',
    db: 'postgres',
    description:
      'Mortalidade materna por ano — dados DATASUS/SIM. Óbitos maternos declarados e taxa por 100.000 nascidos vivos. Use para mortalidade materna, óbitos de gestantes.',
    execute: executeMortalidadeMaterna,
  },
  {
    id: 'nascidos-vivos',
    db: 'postgres',
    description:
      'Nascidos vivos por ano — dados DATASUS/SINASC. Use para perguntas sobre natalidade, número de nascimentos, tendência de partos.',
    execute: executeNascidosVivos,
  },
  {
    id: 'carretinha',
    db: 'postgres',
    description:
      'Atendimentos da Carretinha de Saúde (saúde móvel itinerante): total de atendimentos, prescrição de óculos (oftalmologia), distribuição por carretinha (nome/origem), por cidade, por zona de moradia, por sexo, por cor/raça, por especialidade médica e por faixa etária. Use para perguntas sobre carretinha, óculos, oftalmologia, saúde móvel, especialidades atendidas em comunidades.',
    execute: executeCarretinha,
  },
  {
    id: 'avaliacoes-bncc',
    db: 'mysql',
    description:
      'Avaliações BNCC (Base Nacional Comum Curricular) por idade: encaminhamentos sociais (psicopedagogo, psicólogo, assistência social) e de saúde (neuropediatra, fonoaudiólogo, médico UBS) por idade (1 a 6 anos). Distribuição de encaminhamentos por especialidade. Use para BNCC, avaliação desenvolvimento infantil, encaminhamentos pedagógicos por idade.',
    execute: executeAvaliacoesBncc,
  },
  {
    id: 'ppaic-leitura',
    db: 'mysql',
    description:
      'PPAIC — Acompanhamento do Desenvolvimento da Leitura no 1º e 2º ano do Ensino Fundamental (analise 111). Mostra alunos elegíveis, alunos avaliados, % de avaliação e desempenho em cada questão (NRL Não reconhece letras, RAL Reconhece algumas letras, RA Reconhece alfabeto, RS Reconhece sílabas, LP Lê palavras, LTSF Lê texto sem fluência, LTCF Lê texto com fluência, PCD Produz com desafio). Use para alfabetização, leitura, ensino fundamental, desempenho em leitura.',
    execute: executePpaicLeitura,
  },
]

/** Mapa id → template para lookup rápido. */
export const CATALOG_MAP = Object.fromEntries(QUERY_CATALOG.map(t => [t.id, t]))
