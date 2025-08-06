async function indexDocuments(documents) {
  const index = pinecone.index('rag-index');
  const embeddings = await hf.featureExtraction({
    model: 'sentence-transformers/all-MiniLM-L6-v2',
    inputs: documents,
  });
  const vectors = documents.map((doc, i) => ({
    id: `doc-${i}`,
    values: embeddings[i],
    metadata: { text: doc },
  }));
  await index.upsert(vectors);
}