import postgres from 'postgres'

let db: ReturnType<typeof postgres> | null = null

function getDb() {
  if (!db) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('DATABASE_URL não configurada no .env.local')
    db = postgres(url, {
      max: 10,
      idle_timeout: 20,
      connect_timeout: 10,
      ssl: 'require',
      prepare: false, // obrigatório no transaction pooler do Supabase (porta 6543)
    })
  }
  return db
}

const DANGEROUS_KEYWORDS = /^\s*(insert|update|delete|drop|truncate|alter|create|grant|revoke|copy|vacuum|analyze)\b/i

export async function executeQuery(sql: string): Promise<Record<string, unknown>[]> {
  if (DANGEROUS_KEYWORDS.test(sql)) {
    throw new Error('Apenas queries SELECT são permitidas.')
  }

  const client = getDb()
  const result = await client.unsafe(sql)
  return result as unknown as Record<string, unknown>[]
}
