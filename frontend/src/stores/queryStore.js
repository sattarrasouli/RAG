import { defineStore } from 'pinia'
import { ref } from 'vue'
import api from '../services/api'

export const useQueryStore = defineStore('query', () => {
  const queryHistory = ref([])
  const loading = ref(false)
  const error = ref(null)

  const askQuestion = async (question) => {
    loading.value = true
    error.value = null
    try {
      const response = await api.post('/query', { query: question })
      
      if (response.data.success) {
        // Add to history
        const newQuery = {
          id: Date.now(),
          question,
          answer: response.data.answer,
          timestamp: new Date().toISOString()
        }
        queryHistory.value.unshift(newQuery)
        
        return response.data
      } else {
        throw new Error(response.data.message || 'Query failed')
      }
    } catch (err) {
      error.value = err.response?.data?.message || 'Failed to process question'
      console.error('Error asking question:', err)
      throw err
    } finally {
      loading.value = false
    }
  }

  const fetchQueryHistory = async () => {
    // Query history is stored locally, no need to fetch from backend
    // This function is kept for compatibility but does nothing
    return
  }

  const clearHistory = () => {
    queryHistory.value = []
  }

  return {
    queryHistory,
    loading,
    error,
    askQuestion,
    fetchQueryHistory,
    clearHistory
  }
}) 