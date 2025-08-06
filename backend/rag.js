const { RAGApplicationBuilder, HNSWDb, WebLoader, OpenAi, LmdbCache } = require('@llm-tools/embedjs');
const fs = require('fs').promises;

let ragApplication;

async function initializeRAG() {
  ragApplication = await new RAGApplicationBuilder()
    .setVectorDb(new HNSWDb({ path: './vectorstore' }))
    .setEmbeddingModel(new OpenAi({ apiKey: process.env.OPENAI_API_KEY }))
    .setCache(new LmdbCache({ path: './cache' }))
    .build();
}

async function processDocument(filePath) {
  if (!ragApplication) await initializeRAG();

  const loader = new WebLoader({ source: filePath });
  await ragApplication.addLoader(loader);
}

async function queryRAG(query) {
  if (!ragApplication) await initializeRAG();

  const result = await ragApplication.query(query);
  return result.result;
}

module.exports = { processDocument, queryRAG };