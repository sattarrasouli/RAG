<script setup>
import { computed, onMounted, ref } from 'vue'
import * as api from './api'
import { splitCitations } from './citations'

const documents = ref([])
const loaded = ref(false)
const busy = ref('')
const problem = ref('')
const question = ref('')
const result = ref(null)

const parts = computed(() => splitCitations(result.value?.answer ?? '', result.value?.sources.length ?? 0))

async function run(name, action) {
  busy.value = name
  problem.value = ''
  try {
    await action()
  } catch (error) {
    problem.value = error.message
  } finally {
    busy.value = ''
  }
}

const load = async () => {
  documents.value = await api.listDocuments()
  loaded.value = true
}

function upload(event) {
  const files = [...event.target.files]
  event.target.value = ''
  if (!files.length) return
  run('upload', async () => {
    const { errors } = await api.uploadDocuments(files)
    await load()
    problem.value = errors.join(' ')
  })
}

const remove = (document) =>
  run('delete', async () => {
    await api.deleteDocument(document.id)
    result.value = null
    await load()
  })

const ask = () =>
  run('ask', async () => {
    const asked = question.value.trim()
    result.value = null
    result.value = { question: asked, ...(await api.ask(asked)) }
  })

onMounted(() => run('load', load))
</script>

<template>
  <main class="mx-auto max-w-3xl space-y-8 px-4 py-10">
    <h1 class="text-2xl font-semibold">Ask your documents</h1>

    <p v-if="problem" role="alert" class="rounded border border-red-300 bg-red-50 px-4 py-3 text-red-900">{{ problem }}</p>

    <section aria-labelledby="documents">
      <div class="flex items-center justify-between gap-4">
        <h2 id="documents" class="text-lg font-medium">Documents</h2>
        <label
          class="cursor-pointer rounded border border-slate-400 bg-white px-3 py-1.5 focus-within:outline-2 focus-within:outline-blue-700 hover:bg-slate-100"
          :class="{ 'pointer-events-none opacity-60': busy }"
        >
          {{ busy === 'upload' ? 'Reading…' : 'Upload files' }}
          <input type="file" multiple accept=".pdf,.docx,.txt,.md" class="sr-only" :disabled="!!busy" @change="upload" />
        </label>
      </div>
      <p v-if="loaded && !documents.length" class="mt-3 text-slate-600">
        Upload PDF, Word, text or Markdown files, then ask about what is in them.
      </p>
      <ul v-else class="mt-3 divide-y divide-slate-200">
        <li v-for="document in documents" :key="document.id" class="flex items-center justify-between gap-4 py-2">
          <span class="min-w-0 truncate">{{ document.filename }}</span>
          <span class="flex shrink-0 items-center gap-4 text-sm text-slate-600">
            {{ document.wordCount.toLocaleString() }} words
            <button
              type="button"
              class="cursor-pointer text-red-700 underline disabled:opacity-60"
              :disabled="!!busy"
              :aria-label="`Delete ${document.filename}`"
              @click="remove(document)"
            >
              Delete
            </button>
          </span>
        </li>
      </ul>
    </section>

    <form v-if="documents.length" class="flex gap-2" @submit.prevent="ask">
      <input
        v-model="question"
        aria-label="Your question"
        placeholder="What would you like to know?"
        maxlength="1000"
        class="min-w-0 flex-1 rounded border border-slate-400 bg-white px-3 py-2"
      />
      <button class="cursor-pointer rounded bg-blue-700 px-4 py-2 text-white hover:bg-blue-800 disabled:opacity-60" :disabled="!!busy || !question.trim()">
        {{ busy === 'ask' ? 'Searching…' : 'Ask' }}
      </button>
    </form>

    <section v-if="result" aria-live="polite" class="space-y-4">
      <h2 class="text-lg font-medium">{{ result.question }}</h2>
      <p v-if="result.answer" class="leading-relaxed whitespace-pre-wrap"
        ><template v-for="(part, index) in parts" :key="index"
          ><a v-if="part.source" :href="`#source-${part.source}`" :aria-label="`Source ${part.source}`" class="mx-0.5 rounded bg-blue-100 px-1.5 text-sm text-blue-900 hover:bg-blue-200">{{ part.source }}</a
          ><template v-else>{{ part.text }}</template></template
        ></p
      >
      <p v-else class="text-slate-600">No chat model is set up, so these are the passages that fit your question best.</p>

      <ol class="space-y-3">
        <li
          v-for="source in result.sources"
          :id="`source-${source.number}`"
          :key="source.id"
          class="rounded border bg-white p-4 target:border-blue-700"
          :class="source.cited ? 'border-blue-300' : 'border-slate-200'"
        >
          <h3 class="text-sm font-medium">
            {{ source.number }}. {{ source.filename }}<template v-if="source.page">, page {{ source.page }}</template>
          </h3>
          <p class="mt-1 text-sm text-slate-700">{{ source.content }}</p>
        </li>
      </ol>
    </section>
  </main>
</template>
