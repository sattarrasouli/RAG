import express from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import DocumentProcessor from '../services/DocumentProcessor.js';
import AIService from '../services/AIService.js';
import VectorStore from '../services/VectorStore.js';
import logger from '../utils/logger.js';
import { validateDocument } from '../utils/validation.js';

const router = express.Router();

// Initialize services
const documentProcessor = new DocumentProcessor();
const aiService = new AIService();
const vectorStore = new VectorStore();

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
  },
  fileFilter: (req, file, cb) => {
    if (documentProcessor.isSupported(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}`), false);
    }
  }
});

// Upload and process documents
router.post('/upload', upload.array('documents', 10), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No files uploaded'
      });
    }

    const results = [];
    const errors = [];

    for (const file of req.files) {
      try {
        const validationError = validateDocument(file);
        if (validationError) {
          errors.push({
            filename: file.originalname,
            error: validationError
          });
          continue;
        }

        logger.info(`Processing uploaded file: ${file.originalname}`);

        // Process the document
        const processed = await documentProcessor.processDocument(file);
        logger.info(`Document processed - Word count: ${processed.metadata.wordCount}, Chunks: ${processed.metadata.chunkCount}`);
        
        if (processed.metadata.wordCount === 0) {
          logger.warn(`Warning: Document ${file.originalname} has 0 words - processing may have failed`);
        }
        
        logger.info(`Processing ${processed.chunks.length} chunks for document ${file.originalname}`);
        
        const documentId = uuidv4();

        // Generate embeddings and store in vector database
        const promises = processed.chunks.map(async (chunk) => {
          const chunkId = `${documentId}_${chunk.chunkId}`;
          const embedding = await aiService.generateEmbedding(chunk.text);
          
          await vectorStore.addDocument(chunkId, embedding, chunk.text, {
            documentId,
            chunkIndex: chunk.chunkId,
            filename: processed.metadata.filename,
            startIndex: chunk.startIndex,
            endIndex: chunk.endIndex,
            wordCount: processed.metadata.wordCount,
            chunkCount: processed.metadata.chunkCount,
            size: processed.metadata.size,
            processedAt: processed.metadata.processedAt
          });
        });

        await Promise.all(promises);

        // Check how many documents are now in the vector store
        const totalDocs = vectorStore.getDocumentCount();
        logger.info(`Vector store now has ${totalDocs} total documents after adding ${processed.chunks.length} chunks`);

        results.push({
          id: documentId,
          filename: processed.metadata.filename,
          size: processed.metadata.size,
          wordCount: processed.metadata.wordCount,
          chunkCount: processed.metadata.chunkCount,
          processedAt: processed.metadata.processedAt
        });

        logger.info(`Document ${documentId} processed successfully`);
      } catch (error) {
        logger.error(`Error processing file ${file.originalname}:`, error);
        errors.push({
          filename: file.originalname,
          error: error.message || 'Failed to process document'
        });
      }
    }

    // Save vector store
    await vectorStore.saveIndex();

    const response = {
      success: true,
      documents: results,
      errors: errors,
      message: `Processed ${results.length} documents successfully${errors.length > 0 ? `, ${errors.length} failed` : ''}`
    };

    res.status(201).json(response);

  } catch (error) {
    logger.error('Document upload error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to process documents'
    });
  }
});

// Upload text directly
router.post('/text', async (req, res) => {
  try {
    const { text, filename } = req.body;

    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Text content is required'
      });
    }

    if (text.length > 1000000) { // 1MB text limit
      return res.status(400).json({
        success: false,
        message: 'Text content too large (max 1MB)'
      });
    }

    logger.info('Processing direct text input');

    // Process the text
    const processed = await documentProcessor.processTextDirectly(
      text, 
      filename || `text-input-${Date.now()}.txt`
    );
    const documentId = uuidv4();

    // Generate embeddings and store in vector database
    const promises = processed.chunks.map(async (chunk) => {
      const chunkId = `${documentId}_${chunk.chunkId}`;
      const embedding = await aiService.generateEmbedding(chunk.text);
      
      await vectorStore.addDocument(chunkId, embedding, chunk.text, {
        documentId,
        chunkIndex: chunk.chunkId,
        filename: processed.metadata.filename,
        startIndex: chunk.startIndex,
        endIndex: chunk.endIndex,
        wordCount: processed.metadata.wordCount,
        chunkCount: processed.metadata.chunkCount,
        size: processed.metadata.size,
        processedAt: processed.metadata.processedAt
      });
    });

    await Promise.all(promises);

    // Save vector store
    await vectorStore.saveIndex();

    const response = {
      success: true,
      document: {
        id: documentId,
        filename: processed.metadata.filename,
        wordCount: processed.metadata.wordCount,
        chunkCount: processed.metadata.chunkCount,
        processedAt: processed.metadata.processedAt
      },
      message: 'Text processed and indexed successfully'
    };

    logger.info(`Text document ${documentId} processed successfully`);
    res.status(201).json(response);

  } catch (error) {
    logger.error('Text processing error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to process text'
    });
  }
});

// Get all documents
router.get('/', async (req, res) => {
  try {
    const documents = vectorStore.getAllDocuments();
    
    res.json({
      success: true,
      documents: documents || []
    });
  } catch (error) {
    logger.error('Error fetching documents:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch documents'
    });
  }
});

// Get document statistics
router.get('/stats', async (req, res) => {
  try {
    const stats = {
      totalDocuments: vectorStore.getDocumentCount(),
      supportedTypes: documentProcessor.getSupportedTypes(),
      aiServiceAvailable: await aiService.isServiceAvailable()
    };

    res.json({
      success: true,
      stats
    });
  } catch (error) {
    logger.error('Error getting stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get statistics'
    });
  }
});

// Delete document
router.delete('/:documentId', async (req, res) => {
  try {
    const { documentId } = req.params;
    
    // This is a simplified deletion - in production you'd want to 
    // track document chunks and remove them properly
    const deleted = vectorStore.deleteDocument(documentId);
    
    if (deleted) {
      await vectorStore.saveIndex();
      res.json({
        success: true,
        message: 'Document deleted successfully'
      });
    } else {
      res.status(404).json({
        success: false,
        message: 'Document not found'
      });
    }
  } catch (error) {
    logger.error('Document deletion error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete document'
    });
  }
});

// Clear all documents
router.delete('/', async (req, res) => {
  try {
    vectorStore.clear();
    await vectorStore.saveIndex();
    
    res.json({
      success: true,
      message: 'All documents cleared successfully'
    });
  } catch (error) {
    logger.error('Error clearing documents:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to clear documents'
    });
  }
});

export default router;