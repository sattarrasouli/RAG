import fs from 'fs/promises';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import * as cheerio from 'cheerio';
import logger from '../utils/logger.js';

class DocumentProcessor {
  constructor() {
    this.supportedTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'text/plain',
      'text/html',
      'application/json'
    ];
  }

  async processDocument(file) {
    try {
      logger.info(`Processing document: ${file.originalname} (${file.mimetype})`);

      const buffer = file.buffer;
      let text = '';
      let metadata = {
        filename: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
        processedAt: new Date().toISOString()
      };

      switch (file.mimetype) {
        case 'application/pdf':
          text = await this.extractFromPDF(buffer);
          break;
        
        case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
        case 'application/msword':
          text = await this.extractFromWord(buffer);
          break;
        
        case 'text/plain':
          text = buffer.toString('utf-8');
          break;
        
        case 'text/html':
          text = await this.extractFromHTML(buffer);
          break;
        
        case 'application/json':
          const jsonData = JSON.parse(buffer.toString('utf-8'));
          text = this.extractFromJSON(jsonData);
          metadata.jsonStructure = Object.keys(jsonData);
          break;
        
        default:
          throw new Error(`Unsupported file type: ${file.mimetype}`);
      }

      if (!text || text.trim().length === 0) {
        throw new Error('No text content extracted from document');
      }

      // Clean and normalize text
      text = this.cleanText(text);
      
      // Split into chunks for better processing
      const chunks = this.chunkText(text);
      
      logger.info(`Extracted ${text.length} characters, split into ${chunks.length} chunks`);

      return {
        text,
        chunks,
        metadata: {
          ...metadata,
          wordCount: text.split(/\s+/).length,
          chunkCount: chunks.length
        }
      };

    } catch (error) {
      logger.error(`Error processing document ${file.originalname}:`, error);
      throw error;
    }
  }

  async extractFromPDF(buffer) {
    try {
      const data = await pdfParse(buffer);
      return data.text;
    } catch (error) {
      logger.error('PDF extraction error:', error);
      throw new Error('Failed to extract text from PDF');
    }
  }

  async extractFromWord(buffer) {
    try {
      const result = await mammoth.extractRawText({ buffer });
      return result.value;
    } catch (error) {
      logger.error('Word document extraction error:', error);
      throw new Error('Failed to extract text from Word document');
    }
  }

  async extractFromHTML(buffer) {
    try {
      const html = buffer.toString('utf-8');
      const $ = cheerio.load(html);
      
      // Remove script and style elements
      $('script, style, nav, header, footer').remove();
      
      // Extract text from body or entire document
      const text = $('body').length ? $('body').text() : $.text();
      return text;
    } catch (error) {
      logger.error('HTML extraction error:', error);
      throw new Error('Failed to extract text from HTML');
    }
  }

  extractFromJSON(jsonData) {
    const extractText = (obj, path = '') => {
      let text = '';
      
      if (typeof obj === 'string') {
        return obj + ' ';
      } else if (typeof obj === 'number' || typeof obj === 'boolean') {
        return String(obj) + ' ';
      } else if (Array.isArray(obj)) {
        obj.forEach((item, index) => {
          text += extractText(item, `${path}[${index}]`);
        });
      } else if (typeof obj === 'object' && obj !== null) {
        Object.entries(obj).forEach(([key, value]) => {
          text += `${key}: ` + extractText(value, `${path}.${key}`);
        });
      }
      
      return text;
    };

    return extractText(jsonData);
  }

  cleanText(text) {
    return text
      .replace(/\s+/g, ' ') // Normalize whitespace
      .replace(/\n\s*\n/g, '\n') // Remove extra line breaks
      .replace(/[^\w\s\-.,!?;:()"']/g, '') // Remove special characters except common punctuation
      .trim();
  }

  chunkText(text, maxChunkSize = 1000, overlap = 200) {
    const words = text.split(/\s+/);
    const chunks = [];
    
    if (words.length <= maxChunkSize) {
      return [text];
    }

    let startIndex = 0;
    
    while (startIndex < words.length) {
      const endIndex = Math.min(startIndex + maxChunkSize, words.length);
      const chunk = words.slice(startIndex, endIndex).join(' ');
      
      chunks.push({
        text: chunk,
        startIndex,
        endIndex: endIndex - 1,
        chunkId: chunks.length
      });
      
      // Move start index with overlap
      startIndex += maxChunkSize - overlap;
      
      if (startIndex >= words.length) break;
    }

    return chunks;
  }

  isSupported(mimetype) {
    return this.supportedTypes.includes(mimetype);
  }

  getSupportedTypes() {
    return [...this.supportedTypes];
  }

  async processTextDirectly(text, filename = 'direct-input.txt') {
    const metadata = {
      filename,
      mimetype: 'text/plain',
      size: text.length,
      processedAt: new Date().toISOString()
    };

    const cleanedText = this.cleanText(text);
    const chunks = this.chunkText(cleanedText);

    return {
      text: cleanedText,
      chunks,
      metadata: {
        ...metadata,
        wordCount: cleanedText.split(/\s+/).length,
        chunkCount: chunks.length
      }
    };
  }
}

export default DocumentProcessor;