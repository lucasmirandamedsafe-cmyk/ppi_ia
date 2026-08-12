import { NextResponse } from 'next/server'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, cityFilter, type LocationFilter } from '@/lib/locationFilter'

/**
 * Filtro base crianças (_USUARIOS_0_6 do BI):
 *   perfil_id IN (5, 9)  — Infância + Membro familiar
 *   end_cidade_id <> 283 — exclui cidade Treinamento
 *   nome NOT BLANK
 *   excluido = false
 *   nomes de teste excluídos na partição: TESTE, CRIANÇA, BRINCADEIRA
 *   idade_anos < 7  → TIMESTAMPDIFF(YEAR, data_nascimento, CURDATE()) < 7
 *   DISTINCTCOUNT(cpf)
 */

/* ── Filtro base reutilizado ─────────────────────────────────────────────── */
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

/* ── Total crianças 0-6 ──────────────────────────────────────────────────── */
const sqlCriancas = (loc: LocationFilter) => `
  SELECT COUNT(DISTINCT u.cpf) AS total
  ${baseCriancas(loc)}
`

/* ── Zona rural / urbana (zona = 'ZONA RURAL' — match exato do BI) ───────── */
const sqlZona = (loc: LocationFilter) => `
  SELECT
    CASE WHEN b.nome = 'ZONA RURAL' THEN 'rural' ELSE 'urbana' END AS zona,
    COUNT(DISTINCT u.cpf) AS total
  ${baseCriancas(loc)}
  GROUP BY 1
`

/* ── Cor / Raça (cor_format do BI: blank→PARDA, demais UPPER) ────────────── */
const sqlCor = (loc: LocationFilter) => `
  SELECT
    IF(u.cor IS NULL OR u.cor = '' OR UPPER(u.cor) = 'UNDEFINED', 'PARDA', UPPER(u.cor)) AS cor,
    COUNT(DISTINCT u.cpf) AS total
  ${baseCriancas(loc)}
  GROUP BY 1
  ORDER BY total DESC
`

/* ── Faixa etária (0-2 / 3-4 / 5-6 anos) — DISTINCTCOUNT(cpf) ────────────── */
const sqlFaixa = (loc: LocationFilter) => `
  SELECT
    SUM(CASE WHEN idade <= 2 THEN 1 ELSE 0 END)            AS f02,
    SUM(CASE WHEN idade BETWEEN 3 AND 4 THEN 1 ELSE 0 END) AS f34,
    SUM(CASE WHEN idade BETWEEN 5 AND 6 THEN 1 ELSE 0 END) AS f56
  FROM (
    SELECT u.cpf, MAX(TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE())) AS idade
    ${baseCriancas(loc)}
    GROUP BY u.cpf
  ) t
  WHERE t.cpf IS NOT NULL
`

/* ── Gestantes ativas (_GESTANTES do BI) ─────────────────────────────────── */
const sqlGestantes = (loc: LocationFilter) => `
  SELECT COUNT(DISTINCT ug.usuario_has_unidade_saude_id) AS total
  FROM usu_gestacao ug
  JOIN usuario_has_unidade_saude uhu ON ug.usuario_has_unidade_saude_id = uhu.id
  JOIN usuario u ON uhu.usuario_id = u.id
  JOIN end_bairro b ON b.id = u.end_bairro_id
  WHERE ug.excluido = 0
    AND u.excluido = 0
    AND b.end_cidade_id <> 283
    ${cityFilter(loc, 'b.end_cidade_id')}
    AND u.nome IS NOT NULL AND u.nome <> ''
    AND u.data_nascimento IS NOT NULL
    AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) > 10
    AND ug.status = 'Em concepção'
    AND FLOOR(DATEDIFF(CURDATE(), ug.data_ultima_menstruacao) / 7) BETWEEN 0 AND 42
`

export async function GET(req: Request) {
  try {
    const loc = parseLocation(req)
    const [criancasRows, gestantesRows, zonaRows, corRows, faixaRows] = await Promise.all([
      queryMySQL<{ total: number }>(sqlCriancas(loc)),
      queryMySQL<{ total: number }>(sqlGestantes(loc)),
      queryMySQL<{ zona: string; total: number }>(sqlZona(loc)),
      queryMySQL<{ cor: string; total: number }>(sqlCor(loc)),
      queryMySQL<{ f02: number; f34: number; f56: number }>(sqlFaixa(loc)),
    ])

    const zonaMap   = Object.fromEntries(zonaRows.map(r => [r.zona, Number(r.total)]))
    const zonaRural  = zonaMap['rural']  ?? 0
    const zonaUrbana = zonaMap['urbana'] ?? 0
    const zonaTotal  = zonaRural + zonaUrbana

    const corTotal = corRows.reduce((s, r) => s + Number(r.total), 0)
    const cor = corRows.map(r => ({
      cor:   r.cor,
      total: Number(r.total),
      pct:   corTotal > 0 ? Math.round((Number(r.total) / corTotal) * 10000) / 100 : 0,
    }))

    const f          = faixaRows[0]
    const f02        = Number(f?.f02 ?? 0)
    const f34        = Number(f?.f34 ?? 0)
    const f56        = Number(f?.f56 ?? 0)
    const faixaTotal = f02 + f34 + f56
    const faixa = [
      { faixa: '00-02 anos', total: f02 },
      { faixa: '03-04 anos', total: f34 },
      { faixa: '05-06 anos', total: f56 },
    ].map(r => ({
      ...r,
      pct: faixaTotal > 0 ? Math.round((r.total / faixaTotal) * 10000) / 100 : 0,
    }))

    return NextResponse.json({
      criancas:  Number(criancasRows[0]?.total  ?? 0),
      gestantes: Number(gestantesRows[0]?.total ?? 0),
      cor,
      faixa,
      zona: {
        rural:    zonaRural,
        urbana:   zonaUrbana,
        pctRural:  zonaTotal > 0 ? Math.round((zonaRural  / zonaTotal) * 10000) / 100 : 0,
        pctUrbana: zonaTotal > 0 ? Math.round((zonaUrbana / zonaTotal) * 10000) / 100 : 0,
      },
    })
  } catch (err) {
    console.error('[/api/dashboard-metrics]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro interno' }, { status: 500 })
  }
}
