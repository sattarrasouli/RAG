async function request(path, options) {
  let response
  try {
    response = await fetch(`/api${path}`, options)
  } catch {
    throw new Error('The server cannot be reached. Is it running?')
  }
  if (response.status === 204) return null
  const body = await response.json().catch(() => ({}))
  // An upload can fail for each file with its own reason.
  if (!response.ok) throw new Error(body.error ?? body.errors?.join(' ') ?? 'The server cannot be reached. Is it running?')
  return body
}

export const listDocuments = () => request('/documents')
export const deleteDocument = (id) => request(`/documents/${id}`, { method: 'DELETE' })

export function uploadDocuments(files) {
  const body = new FormData()
  for (const file of files) body.append('documents', file)
  return request('/documents', { method: 'POST', body })
}

export const ask = (query) =>
  request('/query', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) })
