import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { readDocument, splitIntoChunks } from '../src/documents.js'

async function pdf(...pages) {
  const file = await PDFDocument.create()
  for (const text of pages) file.addPage().drawText(text, { x: 40, y: 700, size: 12 })
  return Buffer.from(await file.save())
}

describe('readDocument', () => {
  it('keeps the page numbers of a PDF', async () => {
    const pages = await readDocument('a.PDF', await pdf('First page.', 'Second page.'))
    expect(pages.map(({ page, text }) => [page, text.trim()])).toEqual([[1, 'First page.'], [2, 'Second page.']])
  })

  it('keeps letters of every language', async () => {
    const [{ text }] = await readDocument('a.txt', Buffer.from('سلام، Grüße, 100 €'))
    expect(text).toBe('سلام، Grüße, 100 €')
  })

  it.each([
    ['a.exe', 'x', 415],
    ['a.pdf', 'not a PDF', 422],
    ['a.docx', 'not a Word file', 422],
    ['a.txt', ' \n\0', 422]
  ])('explains what is wrong with %s', async (name, content, status) => {
    await expect(readDocument(name, Buffer.from(content))).rejects.toMatchObject({ status })
  })
})

describe('splitIntoChunks', () => {
  const sentence = (name) => `${name} one two three.`

  it('keeps a short document as one passage', () => {
    expect(splitIntoChunks([{ page: null, text: 'The office opens at nine.' }])).toEqual([
      { page: null, text: 'The office opens at nine.' }
    ])
  })

  it('cuts between sentences and repeats the last one', () => {
    const text = ['A', 'B', 'C', 'D', 'E'].map(sentence).join(' ')
    const chunks = splitIntoChunks([{ page: 1, text }], { size: 12, overlap: 4 })
    expect(chunks.map((chunk) => chunk.text.match(/[A-E]/g).join(''))).toEqual(['ABC', 'CDE'])
  })

  it('never mixes pages and never exceeds the size', () => {
    const long = Array.from({ length: 50 }, (_, i) => `w${i}`).join(' ')
    const chunks = splitIntoChunks([{ page: 1, text: long }, { page: 2, text: 'End.' }], { size: 20, overlap: 5 })
    expect(chunks.map(({ page, text }) => [page, text.split(' ').length])).toEqual([[1, 20], [1, 20], [1, 10], [2, 1]])
  })
})
