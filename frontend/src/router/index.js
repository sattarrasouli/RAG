import { createRouter, createWebHistory } from 'vue-router'
import UnifiedView from '../views/UnifiedView.vue'

const routes = [
  {
    path: '/',
    name: 'Unified',
    component: UnifiedView,
    meta: { title: 'RAG Application' }
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

export default router 