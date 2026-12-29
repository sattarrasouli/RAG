import { extname } from 'node:path'
import mammoth from 'mammoth'
import { extractText } from 'unpdf'
import { UserError } from './errors.js'

const plain = async (buffer) => [{ page: null, text: buffer.toString('utf8') }]

const readers = {
  '.pdf': async (buffer) => {
    const { text } = await extractText(new Uint8Array(buffer))
    return text.map((content, index) => ({ page: index + 1, text: content }))
  },
  '.docx': async (buffer) => [{ page: null, text: (await mammoth.extractRawText({ buffer })).value }],
  '.txt': plain,
  '.md': plain
}

export const supportedTypes = Object.keys(readers)

/** The text of a file, by page where the format has pages. */
export async function readDocument(filename, buffer) {
  const read = readers[extname(filename).toLowerCase()]
  if (!read) throw new UserError(`${filename}: only ${supportedTypes.join(', ')} files are supported.`, 415)
  let pages
  try {
    pages = await read(buffer)
  } catch {
    throw new UserError(`${filename} could not be read. It may be damaged or protected by a password.`, 422)
  }
  // PostgreSQL cannot store the character U+0000, which some PDFs contain.
  pages = pages.map(({ page, text }) => ({ page, text: text.replaceAll('\0', '') }))
  if (!pages.some(({ text }) => text.trim())) {
    throw new UserError(`${filename} contains no text. A scanned document needs text recognition first.`, 422)
  }
  return pages
}

const sentences = new Intl.Segmenter(undefined, { granularity: 'sentence' })
const words = (text) => text.split(/\s+/).filter(Boolean)
export const countWords = (text) => words(text).length

/**
 * Splits pages into passages of whole sentences. They are short, because the local model reads
 * at most 512 tokens, and overlap, so that nothing is lost at the border between two.
 */
export function splitIntoChunks(pages, { size = 180, overlap = 30 } = {}) {
  const chunks = []
  for (const { page, text } of pages) {
    const pieces = [...sentences.segment(text)].flatMap(({ segment }) => {
      const all = words(segment)
      const parts = []
      for (let i = 0; i < all.length; i += size) parts.push(all.slice(i, i + size))
      return parts
    })
    let current = []
    let count = 0
    for (const piece of pieces) {
      if (count + piece.length > size) {
        chunks.push({ page, text: current.flat().join(' ') })
        const kept = []
        let keptCount = 0
        while (current.length && keptCount + current.at(-1).length <= overlap) {
          const last = current.pop()
          kept.unshift(last)
          keptCount += last.length
        }
        const fits = keptCount + piece.length <= size
        current = fits ? kept : []
        count = fits ? keptCount : 0
      }
      current.push(piece)
      count += piece.length
    }
    if (count) chunks.push({ page, text: current.flat().join(' ') })
  }
  return chunks
}
