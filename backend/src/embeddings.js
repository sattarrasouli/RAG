import { join } from 'node:path'
import OpenAI from 'openai'

// Reads about 100 languages. See eval/ for how it compares.
const LOCAL_MODEL = 'Xenova/multilingual-e5-small'
const API_BATCH = 64

/**
 * Turns texts into vectors whose distance reflects their meaning. There is no silent fallback:
 * vectors of different models cannot be compared, so a failure has to be seen.
 */
export async function createEmbedder({ embedding, dataDir }) {
  const embed = embedding ? apiEmbedder(embedding) : await localEmbedder(dataDir)
  const embedQuestion = async (text) => (await embed([text], 'query'))[0]
  return {
    model: embedding?.model ?? LOCAL_MODEL,
    dimensions: (await embedQuestion('size')).length,
    embedQuestion,
    embedPassages: (texts) => embed(texts, 'passage')
  }
}

function apiEmbedder({ model, apiKey, baseURL }) {
  const client = new OpenAI({ apiKey: apiKey || 'none', baseURL, timeout: 60_000 })
  return async (texts) => {
    const vectors = []
    for (let i = 0; i < texts.length; i += API_BATCH) {
      const input = texts.slice(i, i + API_BATCH)
      const { data } = await client.embeddings.create({ model, input, encoding_format: 'float' })
      vectors.push(...data.map((item) => item.embedding))
    }
    return vectors
  }
}

async function localEmbedder(dataDir) {
  const { env, pipeline } = await import('@huggingface/transformers')
  if (dataDir) env.cacheDir = join(dataDir, 'models')
  const extract = await pipeline('feature-extraction', LOCAL_MODEL, { dtype: 'q8' })
  return async (texts, kind) => {
    const vectors = []
    // One at a time: in this compressed model, texts processed together change each other's vectors.
    for (const text of texts) {
      // The model was trained with the kind in front of each text.
      const output = await extract(`${kind}: ${text}`, { pooling: 'mean', normalize: true })
      vectors.push(output.tolist()[0])
    }
    return vectors
  }
}
