import { queryMySQL } from './mysql'

function normalize(s: string): string {
  return (s || '').toUpperCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim()
}

/**
 * Resolve um nome de cidade (extraído do texto) para o ID numérico MySQL.
 * Busca na tabela end_cidade do Piauí (end_estado_id = 18), excluindo a cidade
 * de Treinamento (id = 283). Normaliza acentos antes de comparar.
 */
export async function resolveCityName(
  name: string,
): Promise<{ id: number; nome: string } | null> {
  if (!name?.trim()) return null

  // Sanitize: remove aspas simples para evitar injeção (o valor vem do AI, não do usuário direto)
  const safe = normalize(name).replace(/'/g, '')
  if (!safe) return null

  const rows = await queryMySQL<{ id: number; nome: string }>(
    `SELECT id, nome
     FROM end_cidade
     WHERE end_estado_id = 18
       AND id <> 283
       AND UPPER(CONVERT(nome USING utf8mb4)) LIKE '%${safe}%'
     ORDER BY nome
     LIMIT 1`,
  )

  if (!rows[0]) return null
  return { id: Number(rows[0].id), nome: rows[0].nome }
}

/**
 * Resolve um nome de território para o ID numérico MySQL.
 */
export async function resolveTerritorioName(
  name: string,
): Promise<{ id: number; nome: string } | null> {
  if (!name?.trim()) return null

  const safe = normalize(name).replace(/'/g, '')
  if (!safe) return null

  const rows = await queryMySQL<{ id: number; nome: string }>(
    `SELECT id, nome
     FROM territorio
     WHERE excluido = 0
       AND UPPER(CONVERT(nome USING utf8mb4)) LIKE '%${safe}%'
     ORDER BY nome
     LIMIT 1`,
  )

  if (!rows[0]) return null
  return { id: Number(rows[0].id), nome: rows[0].nome }
}
