import { fileURLToPath } from 'node:url'

const fromBackend = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))

export function readConfig(env = process.env) {
  // The first version of this app used other names; they still work.
  const chatKey = env.CHAT_API_KEY || env.AI_API_KEY || env.OPENAI_API_KEY || ''
  const chatUrl = env.CHAT_BASE_URL || env.AI_BASE_URL || undefined
  if (chatKey && !env.CHAT_MODEL) {
    throw new Error('A chat API key is set but CHAT_MODEL is not. Name the model that should write the answers.')
  }
  return {
    port: Number(env.PORT) || 3000,
    host: env.HOST || '127.0.0.1',
    databaseUrl: env.DATABASE_URL || '',
    dataDir: env.DATA_DIR || fromBackend('data'),
    frontendDir: fromBackend('../frontend/dist'),
    chat: env.CHAT_MODEL ? { model: env.CHAT_MODEL, apiKey: chatKey, baseURL: chatUrl } : null,
    embedding: env.EMBEDDING_MODEL
      ? {
          model: env.EMBEDDING_MODEL,
          apiKey: env.EMBEDDING_API_KEY || chatKey,
          baseURL: env.EMBEDDING_BASE_URL || chatUrl
        }
      : null
  }
}
