import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { citedNumbers } from '../src/answers.js'
import { createApp } from '../src/app.js'
import { readConfig } from '../src/config.js'
import { createRag } from '../src/rag.js'
import { createStore } from '../src/store.js'
import { testDatabase, topicEmbedder } from './helpers.js'

let db, store, app
const answerer = vi.fn()

beforeAll(async () => {
  db = await testDatabase()
  store = await createStore(db, topicEmbedder)
})
afterAll(() => db.close())
beforeEach(async () => {
  await db.query('DELETE FROM documents')
  answerer.mockReset().mockResolvedValue('At nine [1].')
  app = createApp(createRag({ store, embedder: topicEmbedder, answerer }), { requestsPerMinute: 1000 })
})

const upload = (name, text) => request(app).post('/api/documents').attach('documents', Buffer.from(text), name)
const ask = (query, to = app) => request(to).post('/api/query').send({ query })

describe('documents', () => {
  it('can be asked about at once, however short', async () => {
    const { status, body } = await upload('hours.txt', 'The office opens at nine.')
    expect(status).toBe(201)
    expect(body.documents[0]).toMatchObject({ filename: 'hours.txt', wordCount: 5, chunkCount: 1 })
    const answer = await ask('When does the office open?')
    expect(answer.body).toMatchObject({ answer: 'At nine [1].', sources: [{ number: 1, filename: 'hours.txt', cited: true }] })
  })

  it('are gone from the list and the search once deleted', async () => {
    const { body } = await upload('hours.txt', 'The office opens at nine.')
    const url = `/api/documents/${body.documents[0].id}`
    expect((await request(app).delete(url)).status).toBe(204)
    expect((await request(app).get('/api/documents')).body).toEqual([])
    expect(await db.query('SELECT 1 FROM chunks')).toEqual([])
    expect((await request(app).delete(url)).status).toBe(404)
    expect((await request(app).delete('/api/documents/nonsense')).status).toBe(404)
  })

  it('do not fail together', async () => {
    const { status, body } = await upload('اداره.txt', 'Hello.').attach('documents', Buffer.from('x'), 'virus.exe')
    expect(status).toBe(201)
    expect(body.documents.map((document) => document.filename)).toEqual(['اداره.txt'])
    expect(body.errors).toEqual([expect.stringContaining('virus.exe')])
    expect((await upload('empty.txt', ' ')).status).toBe(422)
    expect((await request(app).post('/api/documents')).status).toBe(400)
  })
})

it('search finds other words for the same thing', async () => {
  await upload('bikes.txt', 'Every bicycle gets a yearly check.')
  await upload('leave.txt', 'Staff have 25 days of holiday.')
  const { body } = await request(app).post('/api/search').send({ query: 'How much vacation?', limit: 1 })
  expect(body).toMatchObject([{ filename: 'leave.txt', content: 'Staff have 25 days of holiday.' }])
  expect(body[0].similarity).toBeCloseTo(1)
})

describe('questions', () => {
  it('need a document and a text', async () => {
    expect((await ask('Anything?')).status).toBe(409)
    expect((await ask('  ')).status).toBe(400)
    expect((await ask('x'.repeat(1001))).status).toBe(400)
    expect((await request(app).post('/api/query').type('json').send('{')).status).toBe(400)
  })

  it('return the passages when there is no chat model', async () => {
    await upload('hours.txt', 'The office opens at nine.')
    const { body } = await ask('Office?', createApp(createRag({ store, embedder: topicEmbedder, answerer: null })))
    expect(body).toMatchObject({ answer: null, sources: [{ content: 'The office opens at nine.' }] })
  })

  it('say so when the chat model fails, without its message', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    answerer.mockRejectedValue(new Error('401 wrong key sk-secret'))
    await upload('hours.txt', 'The office opens at nine.')
    const { status, text } = await ask('Office?')
    expect(status).toBe(502)
    expect(text).not.toContain('sk-secret')
  })
})

it('refuses to mix vectors of two models', async () => {
  await expect(createStore(db, { ...topicEmbedder, model: 'other' })).rejects.toThrow('indexed with topics, not other')
})

it('reads citations in both notations', () => {
  expect([...citedNumbers('Yes [1][3], and [2, 4]. Not [x].')]).toEqual([1, 3, 2, 4])
})

it('needs to know which model should answer', () => {
  expect(() => readConfig({ OPENAI_API_KEY: 'k' })).toThrow('CHAT_MODEL')
  expect(readConfig({ OPENAI_API_KEY: 'k', CHAT_MODEL: 'm' }).chat).toMatchObject({ model: 'm', apiKey: 'k' })
  expect(readConfig({}).chat).toBeNull()
})
