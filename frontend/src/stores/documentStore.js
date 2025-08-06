import { defineStore } from 'pinia'
import { ref } from 'vue'
import api from '../services/api'

export const useDocumentStore = defineStore('document', () => {
  const documents = ref([])
  const loading = ref(false)
  const error = ref(null)

  const fetchDocuments = async () => {
    loading.value = true
    error.value = null
    try {
      const response = await api.get('/documents')
      if (response.data.success) {
        documents.value = response.data.documents || []
      } else {
        error.value = response.data.message || 'Failed to fetch documents'
      }
    } catch (err) {
      error.value = err.response?.data?.message || 'Failed to fetch documents'
      console.error('Error fetching documents:', err)
    } finally {
      loading.value = false
    }
  }

  const uploadDocuments = async (files) => {
    loading.value = true
    error.value = null
    try {
      const formData = new FormData()
      files.forEach(file => {
        formData.append('documents', file)
      })

      const response = await api.post('/documents/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      })

      if (response.data.success) {
        // Refresh documents list
        await fetchDocuments()
        return response.data
      } else {
        error.value = response.data.message || 'Upload failed'
        throw new Error(response.data.message || 'Upload failed')
      }
    } catch (err) {
      error.value = err.response?.data?.message || 'Failed to upload documents'
      console.error('Error uploading documents:', err)
      throw err
    } finally {
      loading.value = false
    }
  }

  const deleteDocument = async (id) => {
    try {
      await api.delete(`/documents/${id}`)
      // Remove from local state
      documents.value = documents.value.filter(doc => doc.id !== id)
    } catch (err) {
      error.value = err.response?.data?.message || 'Failed to delete document'
      console.error('Error deleting document:', err)
      throw err
    }
  }

  return {
    documents,
    loading,
    error,
    fetchDocuments,
    uploadDocuments,
    deleteDocument
  }
}) 