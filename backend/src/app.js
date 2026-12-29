import { existsSync } from 'node:fs'
import { join } from 'node:path'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import multer from 'multer'
import { z } from 'zod'
import { UserError } from './errors.js'

const MB = 1024 * 1024
const Question = z.object({ query: z.string().trim().min(1, 'Ask a question.').max(1000, 'Ask a shorter question.') })
const Search = Question.extend({ limit: z.int().min(1).max(20).default(5) })
const Id = z.uuid()

function parse(schema, value) {
  const result = schema.safeParse(value)
  if (!result.success) throw new UserError(result.error.issues[0].message)
  return result.data
}

export function createApp(rag, { frontendDir, requestsPerMinute = 60 } = {}) {
  const app = express()
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 20 * MB, files: 10 },
    defParamCharset: 'utf8'
  })

  app.use(helmet())
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }))
  app.use('/api', rateLimit({ windowMs: 60_000, limit: requestsPerMinute, message: { error: 'Too many requests. Wait a minute.' } }))
  app.use(express.json({ limit: '100kb' }))

  app.get('/api/documents', async (req, res) => res.json(await rag.listDocuments()))

  /** One bad file does not stop the others, so the answer lists both kinds. */
  app.post('/api/documents', upload.array('documents'), async (req, res) => {
    if (!req.files?.length) throw new UserError('Choose a file to upload.')
    const documents = []
    const errors = []
    for (const file of req.files) {
      try {
        documents.push(await rag.addDocument(file.originalname, file.buffer))
      } catch (error) {
        if (!(error instanceof UserError)) throw error
        errors.push(error.message)
      }
    }
    res.status(documents.length ? 201 : 422).json({ documents, errors })
  })

  app.delete('/api/documents/:id', async (req, res) => {
    const id = Id.safeParse(req.params.id)
    if (!id.success || !(await rag.deleteDocument(id.data))) throw new UserError('There is no such document.', 404)
    res.status(204).end()
  })

  app.post('/api/query', async (req, res) => res.json(await rag.ask(parse(Question, req.body).query)))

  app.post('/api/search', async (req, res) => {
    const { query, limit } = parse(Search, req.body)
    res.json(await rag.search(query, limit))
  })

  app.use('/api', () => {
    throw new UserError('There is no such address.', 404)
  })
  if (frontendDir && existsSync(join(frontendDir, 'index.html'))) app.use(express.static(frontendDir))

  // Express recognises error handlers by their four parameters.
  app.use((error, req, res, _next) => {
    if (error instanceof multer.MulterError) error = new UserError(`${error.message}. At most 10 files of 20 MB.`, 413)
    // Errors of Express itself, such as invalid JSON, carry a status and may be shown.
    const status = error.status >= 400 && error.status < 600 ? error.status : 500
    if (status === 500) console.error(error)
    res.status(status).json({ error: status === 500 ? 'Something went wrong on the server.' : error.message })
  })
  return app
}
