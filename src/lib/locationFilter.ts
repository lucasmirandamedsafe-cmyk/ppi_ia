/**
 * Filtros globais TERRITÓRIO e CIDADE (replicam os slicers do BI).
 *
 * Modelo: end_bairro.end_cidade_id → end_cidade.id; end_cidade.territorio_id → territorio.id.
 *   - CIDADE selecionada     → end_cidade.id = <cidade>
 *   - TERRITÓRIO selecionado → end_cidade.territorio_id = <territorio>
 *   - Ambos "Todos"          → sem condição extra
 *
 * Valores são inteiros validados (sem injeção de SQL).
 */

export interface LocationFilter {
  territorio?: number
  cidade?: number
}

export function parseLocation(req: Request): LocationFilter {
  const sp = new URL(req.url).searchParams
  const t = Number(sp.get('territorio'))
  const c = Number(sp.get('cidade'))
  return {
    territorio: Number.isInteger(t) && t > 0 ? t : undefined,
    cidade:     Number.isInteger(c) && c > 0 ? c : undefined,
  }
}

export function hasFilter(loc: LocationFilter): boolean {
  return !!(loc.cidade || loc.territorio)
}

/** Fragmento para uma coluna que JÁ é um end_cidade_id (ex.: b.end_cidade_id). */
export function cityFilter(loc: LocationFilter, col: string): string {
  if (loc.cidade)     return ` AND ${col} = ${loc.cidade}`
  if (loc.territorio) return ` AND ${col} IN (SELECT id FROM end_cidade WHERE territorio_id = ${loc.territorio})`
  return ''
}

/** Fragmento para uma coluna que é um end_bairro_id (queries de família). */
export function bairroCityFilter(loc: LocationFilter, col: string): string {
  if (!hasFilter(loc)) return ''
  const inner = loc.cidade ? `id = ${loc.cidade}` : `territorio_id = ${loc.territorio}`
  return ` AND ${col} IN (SELECT id FROM end_bairro WHERE end_cidade_id IN (SELECT id FROM end_cidade WHERE ${inner}))`
}
