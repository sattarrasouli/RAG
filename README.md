# Ask your documents

[![CI](https://github.com/sattarrasouli/RAG/actions/workflows/ci.yml/badge.svg)](https://github.com/sattarrasouli/RAG/actions/workflows/ci.yml)

Upload PDF, Word, text or Markdown files and ask questions about them. Answers cite their
sources, down to the page of a PDF, so you can check them.

![An answer that cites page 2 of handbook.pdf](docs/screenshot.png)

- **Works without an API key.** A small model on your computer finds the right passages, in about
  100 languages. Add a chat model, in the cloud or local with Ollama, to get written answers.
- **Finds meaning, not only words.** "How much vacation do I get?" finds "27 days of paid holiday".
- **Measured.** A test with 45 questions checks the search on every push.

Node.js, Express, PostgreSQL with pgvector, Transformers.js, Vue and Tailwind CSS.

## Run it

Needs Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. The first start downloads the search model, about 130 MB.
Documents are kept in `backend/data`, in a PostgreSQL that runs inside the app (PGlite).

For written answers, copy `backend/.env.example` to `backend/.env` and name a chat model there.
Any service with an OpenAI-compatible API works. The question and the five best passages are sent
to that service.

### With containers

```bash
echo "POSTGRES_PASSWORD=$(openssl rand -hex 16)" > .env   # CHAT_MODEL and the others go here too
docker compose up --build
```

Open <http://localhost:3000>. The app has no sign-in, so it listens on your own computer only. Put
a proxy with a sign-in in front of it before you share it.

## How it works

1. **Read:** the text of each page is split into passages of up to 180 words, between sentences.
2. **Index:** a model turns each passage into a vector, stored with its page number in pgvector.
3. **Search:** the question becomes a vector too, and the five closest passages are its sources.
4. **Answer:** the chat model may use only these sources and has to cite them. Without a chat
   model, the app shows the passages themselves.

When a model fails, the app says so. It never replaces it by something worse without telling you.

## How good is the search?

`npm run eval` asks 45 questions about five invented documents of a bike shop. Most questions use
other words than the text.

| Search | Right passage first | In the top 3 | In the top 5 |
|---|---|---|---|
| First version (word hashes) | 31% | 53% | 64% |
| Now | 73% | 89% | 96% |

What the numbers changed:

- **No keyword search.** Combining it with the search by meaning is often recommended, but here it
  gave worse results with all four models I tried, so I left it out.
- **The model.** The best English-only model of the four, `gte-small`, was one question ahead,
  which is too close to call. `multilingual-e5-small` reads many languages.
- **One passage at a time.** Processed in batches, the compressed model gives slightly different
  vectors, enough to change some results.

The test is small and says nothing about the quality of the written answers, which depends on
the chat model.

## API

| Request | What it does |
|---|---|
| `GET /api/documents` | The uploaded documents |
| `POST /api/documents` | Upload up to 10 files of 20 MB, form field `documents` |
| `DELETE /api/documents/{id}` | Delete a document and its passages |
| `POST /api/query` | `{ "query": "…" }` gives `answer` and the numbered `sources` |
| `POST /api/search` | `{ "query": "…", "limit": 5 }` gives the passages only |

## Tests

```bash
npm test
npm run lint
npm run eval
```
