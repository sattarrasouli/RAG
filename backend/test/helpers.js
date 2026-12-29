import { openDatabase } from '../src/database.js'

const TOPICS = [/\b(bike|bicycle|cycle)\b/i, /\b(holiday|vacation|leave)\b/i, /\b(open|office|hours)\b/i]

const embed = (text) => [...TOPICS.map((topic) => (topic.test(text) ? 1 : 0)), 0.1]

/** Stands in for the model: one dimension per topic, so that synonyms are close to each other. */
export const topicEmbedder = {
  model: 'topics',
  dimensions: TOPICS.length + 1,
  embedQuestion: async (text) => embed(text),
  embedPassages: async (texts) => texts.map(embed)
}

/** In memory, or with TEST_DATABASE_URL an emptied PostgreSQL database. */
export async function testDatabase() {
  const databaseUrl = process.env.TEST_DATABASE_URL
  const db = await openDatabase({ databaseUrl })
  if (databaseUrl) await db.query('DROP TABLE IF EXISTS chunks, documents, settings')
  return db
}
