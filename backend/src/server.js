import { createAnswerer } from './answers.js'
import { createApp } from './app.js'
import { readConfig } from './config.js'
import { openDatabase } from './database.js'
import { createEmbedder } from './embeddings.js'
import { createRag } from './rag.js'
import { createStore } from './store.js'

try {
  const config = readConfig()
  console.log(config.embedding ? `Search model: ${config.embedding.model}` : 'Loading the local search model (about 130 MB the first time)…')
  const embedder = await createEmbedder(config)
  const db = await openDatabase(config)
  const store = await createStore(db, embedder)
  const app = createApp(createRag({ store, embedder, answerer: createAnswerer(config.chat) }), config)

  const server = app.listen(config.port, config.host, (error) => {
    if (error) {
      console.error(`Could not start: ${error.message}`)
      process.exit(1)
    }
    console.log(`Ready on http://${config.host}:${config.port}. Answers: ${config.chat?.model ?? 'off, showing passages only'}`)
  })
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      server.close(async () => {
        await db.close()
        process.exit(0)
      })
      server.closeIdleConnections()
    })
  }
} catch (error) {
  console.error(`Could not start: ${error.message}`)
  process.exit(1)
}
