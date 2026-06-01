import mysql from 'mysql2/promise'

let pool: mysql.Pool | null = null

function getPool(): mysql.Pool {
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.MYSQL_HOST ?? 'localhost',
      port: Number(process.env.MYSQL_PORT ?? 3307),
      user: process.env.MYSQL_USER ?? 'dev',
      password: process.env.MYSQL_PASSWORD ?? 'dev1234',
      database: process.env.MYSQL_DATABASE ?? 'dbprimeirainfancia',
      waitForConnections: true,
      connectionLimit: 10,
      timezone: '+00:00',
    })
  }
  return pool
}

export async function queryMySQL<T = Record<string, unknown>>(sql: string): Promise<T[]> {
  const [rows] = await getPool().execute(sql)
  return rows as T[]
}
