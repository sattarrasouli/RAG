import OpenAI from 'openai';
import logger from '../utils/logger.js';
import 'dotenv/config';

class AIService {
  constructor() {
    console.log('🔍 Environment Debug:');
    console.log('AI_API_KEY:', process.env.AI_API_KEY ? `${process.env.AI_API_KEY.substring(0,10)}...` : 'UNDEFINED');
    console.log('AI_BASE_URL:', process.env.AI_BASE_URL);
    console.log('CHAT_MODEL:', process.env.CHAT_MODEL);
    
    this.client = new OpenAI({
      apiKey: process.env.AI_API_KEY,
      baseURL: process.env.AI_BASE_URL
    });
    
    this.chatModel = process.env.CHAT_MODEL;
  }

  async generateEmbedding(text) {
    try {
      // For free APIs without embedding support, you can use local embeddings
      // or Hugging Face transformers.js for client-side embeddings
      
      // Fallback to simple hash-based embedding for demo
      if (!process.env.AI_API_KEY || process.env.AI_API_KEY === 'your_groq_api_key_here') {
        logger.info('No API key configured, using fallback embedding method');
        return this.generateSimpleEmbedding(text);
      }

      const response = await this.client.embeddings.create({
        model: this.embeddingModel,
        input: text,
      });

      return response.data[0].embedding;
    } catch (error) {
      logger.warn('Using fallback embedding method:', error.message);
      return this.generateSimpleEmbedding(text);
    }
  }

  generateSimpleEmbedding(text) {
    // Simple TF-IDF-like embedding for demo purposes
    // In production, use proper embedding models
    const words = text.toLowerCase().match(/\b\w+\b/g) || [];
    const embedding = new Array(1536).fill(0);
    
    words.forEach((word, index) => {
      const hash = this.simpleHash(word);
      const position = Math.abs(hash) % 1536;
      embedding[position] += 1 / Math.sqrt(words.length);
    });

    // Normalize
    const norm = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
    return embedding.map(val => val / (norm || 1));
  }

  simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash;
  }

  async generateResponse(query, context) {
    try {
      // Check if we have a valid API key
      if (!process.env.AI_API_KEY || process.env.AI_API_KEY === 'your_groq_api_key_here') {
        logger.info('No API key configured, using fallback response method');
        return this.generateFallbackResponse(query, context);
      }

      const systemPrompt = `You are a helpful assistant that answers questions based on the provided context. 
Use the context information to provide accurate and relevant answers. If the context doesn't contain 
enough information to answer the question, say so clearly.

Context:
${context}`;

      const response = await this.client.chat.completions.create({
        model: this.chatModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: query }
        ],
        max_tokens: 1000,
        temperature: 0.7,
      });

      return response.choices[0].message.content;
    } catch (error) {
      logger.error('Error generating response:', error);
      return this.generateFallbackResponse(query, context);
    }
  }

  generateFallbackResponse(query, context) {
    // Simple keyword-based response for when AI service is unavailable
    const queryWords = query.toLowerCase().split(/\s+/);
    const contextWords = context.toLowerCase().split(/\s+/);
    
    // Find matching keywords
    const matches = queryWords.filter(word => 
      contextWords.some(contextWord => contextWord.includes(word) || word.includes(contextWord))
    );
    
    if (matches.length > 0) {
      // Extract sentences containing matching keywords
      const sentences = context.split(/[.!?]+/).filter(sentence => {
        const sentenceLower = sentence.toLowerCase();
        return matches.some(match => sentenceLower.includes(match));
      });
      
      if (sentences.length > 0) {
        return `Based on the document content, I found some relevant information:\n\n${sentences.slice(0, 3).join('. ')}.`;
      }
    }
    
    return `I found some content in the document, but I'm having trouble generating a specific answer to your question. Here's a preview of the relevant content: ${context.substring(0, 300)}...`;
  }

  async summarizeText(text, maxLength = 200) {
    try {
      const response = await this.client.chat.completions.create({
        model: this.chatModel,
        messages: [
          {
            role: 'system',
            content: `Summarize the following text in ${maxLength} words or less. Focus on the key points and main ideas.`
          },
          { role: 'user', content: text }
        ],
        max_tokens: Math.floor(maxLength * 1.5),
        temperature: 0.5,
      });

      return response.choices[0].message.content;
    } catch (error) {
      logger.error('Error summarizing text:', error);
      
      // Simple fallback summarization
      const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
      return sentences.slice(0, 3).join('. ') + '.';
    }
  }

  async isServiceAvailable() {
    try {
      // Check if we have a valid API key
      if (!process.env.AI_API_KEY || process.env.AI_API_KEY === 'your_groq_api_key_here') {
        return false;
      }
      
      await this.client.models.list();
      return true;
    } catch (error) {
      logger.warn('AI service not available:', error.message);
      return false;
    }
  }
}

export default AIService;