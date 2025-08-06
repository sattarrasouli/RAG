import express from 'express';
import AIService from '../services/AIService.js';
import VectorStore from '../services/VectorStore.js';
import logger from '../utils/logger.js';
import { validateQuery } from '../utils/validation.js';

const router = express.Router();

// Initialize services
const aiService = new AIService();
const vectorStore = new VectorStore();

// Query the RAG system
router.post('/', async (req, res) => {
  try {
    const { query, options = {} } = req.body;
    
    // Validate the query
    const validationError = validateQuery(query);
    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError
      });
    }

    logger.info(`Processing query: ${query.substring(0, 100)}...`);

    const startTime = Date.now();

    // Check if we have any documents in the vector store
    const documentCount = vectorStore.getDocumentCount();
    logger.info(`Vector store has ${documentCount} documents`);
    if (documentCount === 0) {
      return res.json({
        success: true,
        answer: "I couldn't find any relevant documents to answer your question. Please try uploading some documents first or rephrase your question.",
        sources: [],
        searchResults: [],
        processingTime: Date.now() - startTime
      });
    }

    // Generate embedding for the query
    const queryEmbedding = await aiService.generateEmbedding(query);
    logger.info(`Generated query embedding with ${queryEmbedding.length} dimensions`);

    // Search for similar documents
    const searchResults = await vectorStore.searchSimilar(
      queryEmbedding, 
      options.topK || 5
    );

    logger.info(`Search returned ${searchResults.length} results`);

    if (searchResults.length === 0) {
      return res.json({
        success: true,
        answer: "I couldn't find any relevant documents to answer your question. Please try uploading some documents first or rephrase your question.",
        sources: [],
        searchResults: [],
        processingTime: Date.now() - startTime
      });
    }

    // Prepare context from search results
    const context = searchResults
      .map((result, index) => `[${index + 1}] ${result.document.content}`)
      .join('\n\n');

    // Generate response using AI
    const answer = await aiService.generateResponse(query, context);

    // Prepare sources information
    const sources = searchResults.map((result, index) => ({
      id: result.id,
      filename: result.document.metadata.filename,
      relevanceScore: Math.round(result.score * 100) / 100,
      chunkIndex: result.document.metadata.chunkIndex,
      preview: result.document.content.substring(0, 200) + '...'
    }));

    const response = {
      success: true,
      query,
      answer,
      sources,
      searchResults: searchResults.length,
      processingTime: Date.now() - startTime,
      timestamp: new Date().toISOString()
    };

    logger.info(`Query processed in ${response.processingTime}ms, found ${searchResults.length} relevant chunks`);
    res.json(response);

  } catch (error) {
    logger.error('Query processing error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to process query'
    });
  }
});

// Batch query processing
router.post('/batch', async (req, res) => {
  try {
    const { queries, options = {} } = req.body;

    if (!Array.isArray(queries) || queries.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Queries array is required'
      });
    }

    if (queries.length > 10) {
      return res.status(400).json({
        success: false,
        message: 'Maximum 10 queries per batch'
      });
    }

    logger.info(`Processing batch of ${queries.length} queries`);

    const startTime = Date.now();
    const results = [];

    for (const [index, query] of queries.entries()) {
      try {
        const validationError = validateQuery(query);
        if (validationError) {
          results.push({
            index,
            success: false,
            error: validationError
          });
          continue;
        }

        const queryEmbedding = await aiService.generateEmbedding(query);
        const searchResults = await vectorStore.searchSimilar(
          queryEmbedding, 
          options.topK || 3
        );

        if (searchResults.length === 0) {
          results.push({
            index,
            success: true,
            query,
            answer: "No relevant documents found for this query.",
            sources: []
          });
          continue;
        }

        const context = searchResults
          .map((result, idx) => `[${idx + 1}] ${result.document.content}`)
          .join('\n\n');

        const answer = await aiService.generateResponse(query, context);
        const sources = searchResults.map(result => ({
          filename: result.document.metadata.filename,
          relevanceScore: Math.round(result.score * 100) / 100
        }));

        results.push({
          index,
          success: true,
          query,
          answer,
          sources
        });

      } catch (error) {
        logger.error(`Error processing query ${index}:`, error);
        results.push({
          index,
          success: false,
          error: error.message
        });
      }
    }

    const response = {
      success: true,
      batchId: `batch_${Date.now()}`,
      results,
      totalQueries: queries.length,
      successfulQueries: results.filter(r => r.success).length,
      processingTime: Date.now() - startTime,
      timestamp: new Date().toISOString()
    };

    logger.info(`Batch processed: ${response.successfulQueries}/${response.totalQueries} successful`);
    res.json(response);

  } catch (error) {
    logger.error('Batch query error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process batch queries'
    });
  }
});

// Get similar documents without generating answer
router.post('/search', async (req, res) => {
  try {
    const { query, topK = 5 } = req.body;

    const validationError = validateQuery(query);
    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError
      });
    }

    const startTime = Date.now();
    const queryEmbedding = await aiService.generateEmbedding(query);
    const searchResults = await vectorStore.searchSimilar(queryEmbedding, topK);

    const results = searchResults.map(result => ({
      id: result.id,
      relevanceScore: Math.round(result.score * 100) / 100,
      content: result.document.content,
      metadata: result.document.metadata,
      preview: result.document.content.substring(0, 300) + '...'
    }));

    res.json({
      success: true,
      query,
      results,
      totalFound: results.length,
      processingTime: Date.now() - startTime
    });

  } catch (error) {
    logger.error('Search error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search documents'
    });
  }
});

// Health check for query service
router.get('/health', async (req, res) => {
  try {
    const aiAvailable = await aiService.isServiceAvailable();
    const documentsCount = vectorStore.getDocumentCount();
    const allDocuments = vectorStore.getAllDocuments();

    res.json({
      success: true,
      status: 'healthy',
      aiService: aiAvailable ? 'available' : 'unavailable',
      documentsIndexed: documentsCount,
      documents: allDocuments,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Health check error:', error);
    res.status(500).json({
      success: false,
      message: 'Service health check failed'
    });
  }
});

export default router;