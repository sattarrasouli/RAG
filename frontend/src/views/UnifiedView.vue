<template>
  <div class="space-y-6">
    <!-- File Upload Section -->
    <div class="bg-white shadow rounded-lg p-6">
      <h2 class="text-lg font-medium text-gray-900 mb-4">Upload Document</h2>
      
      <div class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">
            Select File
          </label>
          <input
            ref="fileInput"
            type="file"
            accept=".pdf,.docx,.txt"
            @change="handleFileSelect"
            class="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
          />
        </div>
        
        <div v-if="selectedFile" class="space-y-2">
          <h3 class="text-sm font-medium text-gray-700">Selected File:</h3>
          <div class="flex items-center justify-between p-2 bg-gray-50 rounded">
            <span class="text-sm text-gray-600">{{ selectedFile.name }}</span>
            <button
              @click="removeFile"
              class="text-red-500 hover:text-red-700"
            >
              Remove
            </button>
          </div>
        </div>
        
        <button
          @click="uploadFile"
          :disabled="isUploading || !selectedFile"
          class="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {{ isUploading ? 'Uploading...' : 'Upload Document' }}
        </button>
      </div>
    </div>

    <!-- Current Document Status -->
    <div v-if="currentDocument" class="bg-white shadow rounded-lg p-6">
      <h2 class="text-lg font-medium text-gray-900 mb-4">Current Document</h2>
      <div class="flex items-center justify-between p-4 border border-gray-200 rounded-lg">
        <div>
          <h3 class="font-medium text-gray-900">{{ currentDocument.filename }}</h3>
          <p class="text-sm text-gray-500">
            Uploaded: {{ new Date(currentDocument.processedAt).toLocaleDateString() }}
          </p>
          <p class="text-sm text-gray-500">
            Words: {{ currentDocument.wordCount }} | Chunks: {{ currentDocument.chunkCount }}
          </p>
        </div>
        <button
          @click="clearDocument"
          class="text-red-600 hover:text-red-800"
        >
          Clear
        </button>
      </div>
    </div>

    <!-- Query Section -->
    <div class="bg-white shadow rounded-lg p-6">
      <h2 class="text-lg font-medium text-gray-900 mb-4">Ask Questions</h2>
      
      <div v-if="!currentDocument" class="text-center py-8">
        <p class="text-gray-500">Please upload a document first to ask questions about it.</p>
      </div>
      
      <div v-else class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">
            Your Question
          </label>
          <textarea
            v-model="question"
            rows="4"
            placeholder="Ask a question about the uploaded document..."
            class="block w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          ></textarea>
        </div>
        
        <button
          @click="askQuestion"
          :disabled="isQuerying || !question.trim()"
          class="w-full bg-green-600 text-white py-2 px-4 rounded-md hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {{ isQuerying ? 'Processing...' : 'Ask Question' }}
        </button>
      </div>
    </div>

    <!-- Answer Section -->
    <div v-if="answer" class="bg-white shadow rounded-lg p-6">
      <h3 class="text-lg font-medium text-gray-900 mb-4">Answer</h3>
      <div class="prose max-w-none">
        <p class="text-gray-700 whitespace-pre-wrap">{{ answer }}</p>
      </div>
    </div>

    <!-- Query History -->
    <div v-if="queryHistory.length > 0" class="bg-white shadow rounded-lg p-6">
      <h3 class="text-lg font-medium text-gray-900 mb-4">Recent Questions</h3>
      <div class="space-y-4">
        <div
          v-for="query in queryHistory"
          :key="query.id"
          class="border border-gray-200 rounded-lg p-4"
        >
          <div class="flex justify-between items-start mb-2">
            <h4 class="font-medium text-gray-900">{{ query.question }}</h4>
            <span class="text-sm text-gray-500">
              {{ new Date(query.timestamp).toLocaleString() }}
            </span>
          </div>
          <p class="text-gray-700 text-sm">{{ query.answer }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, computed } from 'vue'
import { useDocumentStore } from '../stores/documentStore'
import { useQueryStore } from '../stores/queryStore'

export default {
  name: 'UnifiedView',
  setup() {
    const documentStore = useDocumentStore()
    const queryStore = useQueryStore()
    
    const fileInput = ref(null)
    const selectedFile = ref(null)
    const isUploading = ref(false)
    const question = ref('')
    const isQuerying = ref(false)
    const answer = ref('')

    const currentDocument = computed(() => {
      const docs = documentStore.documents
      return docs.length > 0 ? docs[0] : null
    })

    const queryHistory = computed(() => queryStore.queryHistory)

    const handleFileSelect = (event) => {
      const files = Array.from(event.target.files)
      selectedFile.value = files.length > 0 ? files[0] : null
    }

    const removeFile = () => {
      selectedFile.value = null
      if (fileInput.value) {
        fileInput.value.value = ''
      }
    }

    const uploadFile = async () => {
      if (!selectedFile.value) return
      
      isUploading.value = true
      answer.value = '' // Clear previous answer
      try {
        await documentStore.uploadDocuments([selectedFile.value])
        selectedFile.value = null
        if (fileInput.value) {
          fileInput.value.value = ''
        }
      } catch (error) {
        console.error('Upload failed:', error)
      } finally {
        isUploading.value = false
      }
    }

    const askQuestion = async () => {
      if (!question.value.trim() || !currentDocument.value) return
      
      isQuerying.value = true
      try {
        const result = await queryStore.askQuestion(question.value)
        answer.value = result.answer
        question.value = ''
      } catch (error) {
        console.error('Query failed:', error)
        answer.value = 'Sorry, there was an error processing your question. Please try again.'
      } finally {
        isQuerying.value = false
      }
    }

    const clearDocument = async () => {
      if (currentDocument.value) {
        try {
          await documentStore.deleteDocument(currentDocument.value.id)
          answer.value = ''
        } catch (error) {
          console.error('Delete failed:', error)
        }
      }
    }

    return {
      fileInput,
      selectedFile,
      isUploading,
      question,
      isQuerying,
      answer,
      currentDocument,
      queryHistory,
      handleFileSelect,
      removeFile,
      uploadFile,
      askQuestion,
      clearDocument
    }
  }
}
</script> 