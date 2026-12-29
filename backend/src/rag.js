import { citedNumbers } from './answers.js'
import { countWords, readDocument, splitIntoChunks } from './documents.js'
import { UserError } from './errors.js'

export function createRag({ store, embedder, answerer }) {
  const search = async (question, limit) => store.search(await embedder.embedQuestion(question), limit)

  return {
    search,
    listDocuments: store.listDocuments,
    deleteDocument: store.deleteDocument,

    async addDocument(filename, buffer) {
      const pages = await readDocument(filename, buffer)
      const chunks = splitIntoChunks(pages)
      const vectors = await embedder.embedPassages(chunks.map((chunk) => chunk.text))
      return store.addDocument({
        filename,
        wordCount: pages.reduce((sum, { text }) => sum + countWords(text), 0),
        chunks: chunks.map((chunk, index) => ({ ...chunk, embedding: vectors[index] }))
      })
    },

    /** `answer` is null when no chat model is set up. */
    async ask(question) {
      const found = await search(question, 5)
      if (!found.length) throw new UserError('Upload a document first.', 409)
      const sources = found.map((source, index) => ({ number: index + 1, ...source }))
      if (!answerer) return { answer: null, sources }
      let answer
      try {
        answer = await answerer(question, sources)
      } catch (error) {
        console.error('The chat model failed:', error.message)
        throw new UserError('The chat model did not answer. Check its settings and try again.', 502)
      }
      const cited = citedNumbers(answer)
      return { answer, sources: sources.map((source) => ({ ...source, cited: cited.has(source.number) })) }
    }
  }
}
