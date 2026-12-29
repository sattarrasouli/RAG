/**
 * Measures how often search finds the passage that answers a question. The documents and
 * questions are invented; most questions avoid the words of the text on purpose.
 * Fails when the search the app uses gets worse than `REQUIRED`.
 */
import { readdir, readFile } from 'node:fs/promises'
import { openDatabase } from '../src/database.js'
import { readConfig } from '../src/config.js'
import { splitIntoChunks, readDocument } from '../src/documents.js'
import { createEmbedder } from '../src/embeddings.js'
import { createStore } from '../src/store.js'

const REQUIRED = { first: 0.65, top5: 0.9 }

/** What the first version of this app searched with: every word adds to one of 1536 positions. */
const wordHashEmbedder = {
  model: 'word-hash',
  dimensions: 1536,
  embedQuestion: async (text) => wordHash(text),
  embedPassages: async (texts) => texts.map(wordHash)
}

function wordHash(text) {
  const vector = new Array(1536).fill(0)
  for (const word of text.toLowerCase().match(/\b\w+\b/g) ?? []) {
    let hash = 0
    for (const letter of word) hash = ((hash << 5) - hash + letter.charCodeAt(0)) | 0
    vector[Math.abs(hash) % 1536] += 1
  }
  return vector
}

const folder = new URL('./documents/', import.meta.url)
const questions = JSON.parse(await readFile(new URL('./questions.json', import.meta.url), 'utf8'))
// Smaller passages than in the app, about a paragraph each, or five short files would be too easy.
const files = await Promise.all(
  (await readdir(folder)).map(async (filename) => {
    const pages = await readDocument(filename, await readFile(new URL(filename, folder)))
    return { filename, chunks: splitIntoChunks(pages, { size: 60, overlap: 15 }) }
  })
)

async function measure(embedder) {
  const db = await openDatabase({})
  const store = await createStore(db, embedder)
  for (const { filename, chunks } of files) {
    const vectors = await embedder.embedPassages(chunks.map((chunk) => chunk.text))
    await store.addDocument({ filename, wordCount: 0, chunks: chunks.map((chunk, i) => ({ ...chunk, embedding: vectors[i] })) })
  }
  const ranks = []
  for (const { question, file, passage } of questions) {
    const found = await store.search(await embedder.embedQuestion(question), 5)
    ranks.push(found.findIndex((chunk) => chunk.filename === file && chunk.content.includes(passage)) + 1)
  }
  await db.close()
  return {
    first: ranks.filter((rank) => rank === 1).length / ranks.length,
    top3: ranks.filter((rank) => rank && rank <= 3).length / ranks.length,
    top5: ranks.filter(Boolean).length / ranks.length,
    missed: questions.filter((_, i) => !ranks[i]).map(({ question }) => question)
  }
}

for (const { question, file, passage } of questions) {
  if (!files.some(({ filename, chunks }) => filename === file && chunks.some(({ text }) => text.includes(passage)))) {
    throw new Error(`No passage of ${file} contains the whole answer to: ${question}`)
  }
}

const embedder = await createEmbedder(readConfig())
const old = await measure(wordHashEmbedder)
const current = await measure(embedder)

const percent = (value) => `${Math.round(value * 100)}%`
console.log(`${questions.length} questions, ${files.reduce((sum, { chunks }) => sum + chunks.length, 0)} passages, ${embedder.model}\n`)
console.log('| Search | Right passage first | In the top 3 | In the top 5 |\n|---|---|---|---|')
for (const [name, { first, top3, top5 }] of Object.entries({
  'First version (word hashes)': old,
  Now: current
})) {
  console.log(`| ${name} | ${percent(first)} | ${percent(top3)} | ${percent(top5)} |`)
}
if (current.missed.length) console.log(`\nNot in the top 5: ${current.missed.join(' / ')}`)
if (current.first < REQUIRED.first || current.top5 < REQUIRED.top5) {
  console.error(`\nWorse than required: ${percent(REQUIRED.first)} first, ${percent(REQUIRED.top5)} in the top 5.`)
  process.exitCode = 1
}
