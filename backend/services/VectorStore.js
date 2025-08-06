import pkg from 'hnswlib-node';
const { HierarchicalNSW } = pkg;
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import logger from '../utils/logger.js';

class VectorStore {
  constructor(dimension = 1536, maxElements = 10000) {
    this.dimension = dimension;
    this.maxElements = maxElements;
    this.index = null;
    this.documents = new Map();
    this.idToLabel = new Map();
    this.labelToId = new Map();
    this.nextLabel = 0;
    this.indexPath = './data/vector_index.bin';
    this.documentsPath = './data/documents.json';
    this.idMappingPath = './data/id_mapping.json';
    
    this.ensureDataDirectory();
    this.initializeIndex();
    this.loadExistingData();
  }

  ensureDataDirectory() {
    const dataDir = './data';
    if (!existsSync(dataDir)) {
      mkdirSync(dataDir, { recursive: true });
    }
  }

  initializeIndex() {
    this.index = new HierarchicalNSW('cosine', this.dimension);
    this.index.initIndex(this.maxElements);
  }

  async addDocument(id, embedding, content, metadata = {}) {
    try {
      // Validate inputs
      if (!id || !embedding || !content) {
        throw new Error('Missing required parameters: id, embedding, or content');
      }

      if (!Array.isArray(embedding) || embedding.length !== this.dimension) {
        throw new Error(`Embedding must be an array of length ${this.dimension}, got ${embedding?.length}`);
      }

      const stringId = id.toString();
      let label = this.idToLabel.get(stringId);
      if (label === undefined) {
        label = this.nextLabel++;
        this.idToLabel.set(stringId, label);
        this.labelToId.set(label, stringId);
      }

      // Store document with embedding for potential rebuilding
      this.documents.set(stringId, {
        content,
        metadata,
        embedding, // Store embedding for rebuilding
        timestamp: new Date().toISOString()
      });

      await this.index.addPoint(embedding, label);
      
      logger.info(`Document ${stringId} added to vector store with label ${label}`);
      logger.debug(`Current mappings: idToLabel size=${this.idToLabel.size}, labelToId size=${this.labelToId.size}`);
      return true;
    } catch (error) {
      logger.error(`Error adding document ${id}:`, error);
      throw error;
    }
  }

  async searchSimilar(queryEmbedding, k = 5) {
    try {
      // Validate query embedding
      if (!Array.isArray(queryEmbedding) || queryEmbedding.length !== this.dimension) {
        throw new Error(`Query embedding must be an array of length ${this.dimension}, got ${queryEmbedding?.length}`);
      }

      const currentCount = this.index.getCurrentCount();
      if (!currentCount || currentCount === 0) {
        logger.warn('No documents in index - returning empty results');
        return [];
      }

      logger.info(`Searching index with ${currentCount} documents for ${k} similar results`);
      
      // Adjust k if we have fewer documents than requested
      const actualK = Math.min(k, currentCount);
      
      const result = this.index.searchKnn(queryEmbedding, actualK);
      
      // Handle different return formats
      let neighbors, distances;
      if (result && typeof result === 'object') {
        neighbors = result.neighbors || [];
        distances = result.distances || [];
      } else {
        logger.error('Unexpected search result format:', result);
        return [];
      }

      logger.info(`Raw search results - Neighbors: [${neighbors.join(',')}], Distances: [${distances.join(',')}]`);

      if (neighbors.length === 0) {
        logger.warn('Search returned no neighbors');
        return [];
      }

      const mappedResults = [];
      for (let i = 0; i < neighbors.length; i++) {
        const label = Number(neighbors[i]);
        const stringId = this.labelToId.get(label);
        const distance = distances[i] || 0;
        const score = Math.max(0, 1 - distance); // Ensure score is not negative
        
        if (!stringId) {
          logger.warn(`No document ID found for label ${label}`);
          continue;
        }
        
        const document = this.documents.get(stringId);
        if (!document) {
          logger.warn(`No document found for ID ${stringId}`);
          continue;
        }

        mappedResults.push({
          id: stringId,
          score,
          distance,
          document: {
            content: document.content,
            metadata: document.metadata,
            timestamp: document.timestamp
          }
        });
      }

      logger.info(`Mapped ${mappedResults.length} valid results from ${neighbors.length} neighbors`);
      
      // Sort by score (highest first)
      mappedResults.sort((a, b) => b.score - a.score);
      
      return mappedResults;
    } catch (error) {
      logger.error('Error searching similar documents:', error);
      throw error;
    }
  }

  // Add diagnostic method
  async diagnose() {
    const diagnostics = {
      indexCount: this.index ? this.index.getCurrentCount() : 0,
      documentsCount: this.documents.size,
      idToLabelCount: this.idToLabel.size,
      labelToIdCount: this.labelToId.size,
      nextLabel: this.nextLabel,
      filesExist: {
        index: existsSync(this.indexPath),
        documents: existsSync(this.documentsPath),
        idMapping: existsSync(this.idMappingPath)
      }
    };
    
    logger.info('VectorStore Diagnostics:', diagnostics);
    
    // Check for consistency
    const isConsistent = diagnostics.indexCount === diagnostics.documentsCount && 
                        diagnostics.documentsCount === diagnostics.idToLabelCount;
    
    if (!isConsistent) {
      logger.error('VectorStore is in inconsistent state!');
    }
    
    return diagnostics;
  }

  async saveIndex() {
    try {
      if (this.index.getCurrentCount() > 0) {
        this.index.writeIndexSync(this.indexPath);
      }
      
      const documentsData = Object.fromEntries(this.documents);
      writeFileSync(this.documentsPath, JSON.stringify(documentsData, null, 2));
      
      const idMappingData = {
        idToLabel: Object.fromEntries(this.idToLabel),
        labelToId: Object.fromEntries(this.labelToId),
        nextLabel: this.nextLabel
      };
      writeFileSync(this.idMappingPath, JSON.stringify(idMappingData, null, 2));
      
      logger.info('Vector store saved successfully');
      logger.debug(`Saved mappings: idToLabel size=${this.idToLabel.size}, labelToId size=${this.labelToId.size}`);
    } catch (error) {
      logger.error('Error saving vector store:', error);
      throw error;
    }
  }

  loadExistingData() {
    try {
      if (existsSync(this.documentsPath)) {
        const documentsData = JSON.parse(readFileSync(this.documentsPath, 'utf8'));
        this.documents = new Map(Object.entries(documentsData));
        logger.info(`Loaded ${this.documents.size} documents from storage`);
      }

      if (existsSync(this.idMappingPath)) {
        const idMappingData = JSON.parse(readFileSync(this.idMappingPath, 'utf8'));
        this.idToLabel = new Map(Object.entries(idMappingData.idToLabel).map(([k, v]) => [k, Number(v)]));
        this.labelToId = new Map(Object.entries(idMappingData.labelToId).map(([k, v]) => [Number(k), v]));
        this.nextLabel = idMappingData.nextLabel || 0;
        logger.info(`Loaded ID mappings for ${this.idToLabel.size} documents`);
      }

      if (existsSync(this.indexPath)) {
        this.index.readIndexSync(this.indexPath);
        logger.info(`Loaded vector index with ${this.index.getCurrentCount()} vectors`);
      }

      // Validate consistency
      const indexCount = this.index.getCurrentCount();
      const docsCount = this.documents.size;
      const mappingsCount = this.idToLabel.size;
      
      if (indexCount !== docsCount || docsCount !== mappingsCount) {
        logger.warn(`Inconsistent state: index=${indexCount}, documents=${docsCount}, mappings=${mappingsCount}`);
        logger.info('Attempting to rebuild index from documents');
        this.rebuildIndexFromDocuments();
      }
    } catch (error) {
      logger.warn('Could not load existing data, clearing index:', error.message);
      this.clear();
    }
  }

  async rebuildIndexFromDocuments() {
    try {
      logger.info('Rebuilding HNSW index from documents');
      this.initializeIndex();
      this.idToLabel.clear();
      this.labelToId.clear();
      this.nextLabel = 0;

      let rebuiltCount = 0;
      for (const [stringId, doc] of this.documents) {
        if (doc.embedding && Array.isArray(doc.embedding) && doc.embedding.length === this.dimension) {
          const label = this.nextLabel++;
          this.idToLabel.set(stringId, label);
          this.labelToId.set(label, stringId);
          await this.index.addPoint(doc.embedding, label);
          rebuiltCount++;
          logger.debug(`Re-added document ${stringId} with label ${label}`);
        } else {
          logger.warn(`Skipping document ${stringId}: invalid or missing embedding`);
        }
      }
      logger.info(`Rebuilt index with ${rebuiltCount} vectors (${this.documents.size - rebuiltCount} skipped)`);
    } catch (error) {
      logger.error('Error rebuilding index:', error);
      throw error;
    }
  }

  getDocumentCount() {
    return this.documents.size;
  }

  getDocument(id) {
    return this.documents.get(id.toString()) || null;
  }

  getAllDocuments() {
    const documentMap = new Map();
    
    for (const [id, doc] of this.documents) {
      const documentId = id.split('_')[0];
      
      if (!documentMap.has(documentId)) {
        documentMap.set(documentId, {
          id: documentId,
          filename: doc.metadata.filename || 'Unknown',
          wordCount: doc.metadata.wordCount || 0,
          chunkCount: doc.metadata.chunkCount || 1,
          processedAt: doc.metadata.processedAt || doc.timestamp,
          size: doc.metadata.size || 0
        });
      }
    }
    
    return Array.from(documentMap.values());
  }

  deleteDocument(id) {
    try {
      const stringId = id.toString();
      const label = this.idToLabel.get(stringId);
      if (label !== undefined) {
        this.idToLabel.delete(stringId);
        this.labelToId.delete(label);
      }
      this.documents.delete(stringId);
      logger.info(`Document ${stringId} removed from metadata`);
      return true;
    } catch (error) {
      logger.error(`Error deleting document ${id}:`, error);
      return false;
    }
  }

  clear() {
    this.documents.clear();
    this.idToLabel.clear();
    this.labelToId.clear();
    this.nextLabel = 0;
    this.initializeIndex();
    logger.info('Vector store cleared');
  }
}

export default VectorStore;