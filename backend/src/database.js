import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * PostgreSQL with pgvector, either a server or PGlite, which is PostgreSQL inside this process.
 * Both are used through `query(sql, params)`, which returns rows, and `transaction(fn)`.
 */
export async function openDatabase({ databaseUrl, dataDir }) {
  return databaseUrl ? openServer(databaseUrl) : openEmbedded(dataDir)
}

async function openServer(connectionString) {
  const { default: pg } = await import('pg')
  const pool = new pg.Pool({ connectionString })
  pool.on('error', (error) => console.error('Lost a database connection:', error.message))
  const rows = async (client, sql, params) => (await client.query(sql, params)).rows
  return {
    query: (sql, params) => rows(pool, sql, params),
    async transaction(fn) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await fn((sql, params) => rows(client, sql, params))
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {})
        throw error
      } finally {
        client.release()
      }
    },
    close: () => pool.end()
  }
}

/** Without `dataDir` everything stays in memory, for tests. */
async function openEmbedded(dataDir) {
  const { PGlite } = await import('@electric-sql/pglite')
  const { vector } = await import('@electric-sql/pglite-pgvector')
  if (dataDir) await mkdir(dataDir, { recursive: true })
  const db = await PGlite.create({ dataDir: dataDir && join(dataDir, 'db'), extensions: { vector } })
  return {
    query: async (sql, params) => (await db.query(sql, params)).rows,
    transaction: (fn) => db.transaction((tx) => fn(async (sql, params) => (await tx.query(sql, params)).rows)),
    close: () => db.close()
  }
}
