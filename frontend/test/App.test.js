import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import App from '../src/App.vue'
import { splitCitations } from '../src/citations'

const handbook = { id: 'a', filename: 'handbook.pdf', wordCount: 1200 }
const source = { id: 1, number: 1, filename: 'handbook.pdf', page: 4, content: 'The office opens at nine.', cited: true }

function serve(answers) {
  const fetch = vi.fn(async (path, { method = 'GET' } = {}) => {
    const { status = 200, body } = answers[`${method} ${path}`]
    return { ok: status < 400, status, json: async () => body }
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

async function askAbout(answers) {
  serve({ 'GET /api/documents': { body: [handbook] }, ...answers })
  const page = mount(App)
  await flushPromises()
  await page.get('input[aria-label="Your question"]').setValue('When does it open?')
  await page.get('form').trigger('submit')
  await flushPromises()
  return page
}

it('links an answer to the page it comes from', async () => {
  const page = await askAbout({ 'POST /api/query': { body: { answer: 'At nine [1].', sources: [source] } } })
  expect(page.get('a[href="#source-1"]').text()).toBe('1')
  expect(page.get('#source-1').text()).toContain('handbook.pdf, page 4')
})

it('shows the passages when there is no chat model', async () => {
  const page = await askAbout({ 'POST /api/query': { body: { answer: null, sources: [source] } } })
  expect(page.text()).toContain('No chat model is set up')
  expect(page.text()).toContain('The office opens at nine.')
})

it('shows why something failed', async () => {
  const page = await askAbout({ 'POST /api/query': { status: 502, body: { error: 'The chat model did not answer.' } } })
  expect(page.get('[role=alert]').text()).toBe('The chat model did not answer.')
})

it('asks for documents first', async () => {
  serve({ 'GET /api/documents': { body: [] } })
  const page = mount(App)
  await flushPromises()
  expect(page.find('form').exists()).toBe(false)
  expect(page.text()).toContain('Upload PDF')
})

it('leaves numbers alone that are not sources', () => {
  expect(splitCitations('Yes [1, 2]. See [9].', 2)).toEqual([
    { text: 'Yes ' }, { source: 1 }, { source: 2 }, { text: '. See ' }, { text: '[9]' }, { text: '.' }
  ])
})
