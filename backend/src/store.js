// pgvector cannot index longer vectors; search then compares with every passage.
const MAX_INDEXED_DIMENSIONS = 2000

export async function createStore(db, { model, dimensions }) {
  await db.query('CREATE EXTENSION IF NOT EXISTS vector')
  await db.query('CREATE TABLE IF NOT EXISTS settings (name text PRIMARY KEY, value text NOT NULL)')
  await db.query("INSERT INTO settings VALUES ('embedding_model', $1) ON CONFLICT DO NOTHING", [model])
  const [{ value: stored }] = await db.query("SELECT value FROM settings WHERE name = 'embedding_model'")
  if (stored !== model) {
    throw new Error(
      `The stored documents were indexed with ${stored}, not ${model}. ` +
        'Go back to that model, or start with an empty database and upload them again.'
    )
  }
  await db.query(`CREATE TABLE IF NOT EXISTS documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    filename text NOT NULL,
    word_count int NOT NULL,
    chunk_count int NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`)
  await db.query(`CREATE TABLE IF NOT EXISTS chunks (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    document_id uuid NOT NULL REFERENCES documents ON DELETE CASCADE,
    page int,
    content text NOT NULL,
    embedding vector(${Number(dimensions)}) NOT NULL
  )`)
  await db.query('CREATE INDEX IF NOT EXISTS chunks_document ON chunks (document_id)')
  if (dimensions <= MAX_INDEXED_DIMENSIONS) {
    await db.query('CREATE INDEX IF NOT EXISTS chunks_embedding ON chunks USING hnsw (embedding vector_cosine_ops)')
  }

  const documentColumns = `id, filename, word_count AS "wordCount", chunk_count AS "chunkCount", created_at AS "createdAt"`

  return {
    /** `chunks` are `{ page, text, embedding }`. A document is stored whole or not at all. */
    addDocument({ filename, wordCount, chunks }) {
      return db.transaction(async (query) => {
        const [document] = await query(
          `INSERT INTO documents (filename, word_count, chunk_count) VALUES ($1, $2, $3) RETURNING ${documentColumns}`,
          [filename, wordCount, chunks.length]
        )
        await query(
          `INSERT INTO chunks (document_id, page, content, embedding)
           SELECT $1, page, content, embedding::vector
           FROM unnest($2::int[], $3::text[], $4::text[]) AS t (page, content, embedding)`,
          [
            document.id,
            chunks.map((chunk) => chunk.page),
            chunks.map((chunk) => chunk.text),
            chunks.map((chunk) => JSON.stringify(chunk.embedding))
          ]
        )
        return document
      })
    },

    listDocuments: () => db.query(`SELECT ${documentColumns} FROM documents ORDER BY created_at DESC, id`),

    async deleteDocument(id) {
      return (await db.query('DELETE FROM documents WHERE id = $1 RETURNING id', [id])).length > 0
    },

    /** The passages closest in meaning to a question. */
    search(embedding, limit) {
      return db.query(
        `SELECT chunks.id::int, document_id AS "documentId", filename, page, content,
                1 - (embedding <=> $1::vector) AS similarity
         FROM chunks JOIN documents ON documents.id = document_id
         ORDER BY embedding <=> $1::vector LIMIT $2`,
        [JSON.stringify(embedding), limit]
      )
    }
  }
}
