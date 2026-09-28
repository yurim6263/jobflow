// 프론트엔드에서 백엔드로 요청을 보내는 파일입니다.
// 서버 주소와 기본 오류 처리를 관리합니다.

import { queryClient } from './queryClient.js'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

async function apiRequest(path, { accessToken, ...options } = {}) {
  const method = (options.method || 'GET').toUpperCase()
  const headers = new Headers(options.headers)
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  if (options.body) headers.set('Content-Type', 'application/json')
  const requestUrl = `${API_URL}${path}`
  let response
  try {
    response = await fetch(requestUrl, { ...options, headers })
    if (method === 'GET' && response.status === 304) {
      // 일부 브라우저는 304를 저장된 본문과 결합하지 않고 그대로 전달합니다.
      // 화면에 사용할 본문이 없으므로 HTTP 캐시를 우회해 한 번만 다시 받습니다.
      response = await fetch(requestUrl, { ...options, headers, cache: 'no-store' })
    }
  } catch {
    throw new Error('백엔드 서버에 연결할 수 없습니다. 서버 실행 상태를 확인해주세요.')
  }

  if (!response.ok) {
    let message = '요청을 처리하지 못했습니다.'
    try {
      const body = await response.json()
      if (typeof body.detail === 'string') message = body.detail
      else if (typeof body.message === 'string') message = body.message
      else if (Array.isArray(body.detail)) message = '입력한 내용을 다시 확인해주세요.'
    } catch {
      // Keep the fallback message when the response has no JSON body.
    }
    throw new Error(message)
  }
  const result = response.status === 204 ? null : await response.json()
  if (method !== 'GET') queryClient.invalidateQueries()
  return result
}

export async function checkServerHealth() {
  const response = await fetch(`${API_URL}/health`)
  if (!response.ok) throw new Error('서버 연결에 실패했습니다.')
  return response.json()
}

export async function deleteAccount(accessToken) {
  const response = await fetch(`${API_URL}/account`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (!response.ok) {
    let message = '회원탈퇴에 실패했습니다.'
    try {
      const body = await response.json()
      message = body.detail ?? body.message ?? message
    } catch {
      // Keep the fallback message when the server has no JSON response.
    }
    throw new Error(message)
  }
}

export function getJobs(accessToken, params = {}) {
  const searchParams = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') searchParams.set(key, String(value))
  })
  const query = searchParams.toString()
  return apiRequest(`/jobs${query ? `?${query}` : ''}`, { accessToken })
}

export function createJob(accessToken, job) {
  return apiRequest('/jobs', { accessToken, method: 'POST', body: JSON.stringify(job) })
}

export function getJob(accessToken, jobId) {
  return apiRequest(`/jobs/${jobId}`, { accessToken })
}

export function updateJob(accessToken, jobId, changes) {
  return apiRequest(`/jobs/${jobId}`, { accessToken, method: 'PATCH', body: JSON.stringify(changes) })
}

export function deleteJob(accessToken, jobId) {
  return apiRequest(`/jobs/${jobId}`, { accessToken, method: 'DELETE' })
}

export function getApplications(accessToken, params = {}) {
  const searchParams = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') searchParams.set(key, String(value))
  })
  const query = searchParams.toString()
  return apiRequest(`/applications${query ? `?${query}` : ''}`, { accessToken })
}

export function createApplication(accessToken, application) {
  return apiRequest('/applications', { accessToken, method: 'POST', body: JSON.stringify(application) })
}

export function startApplicationFromJob(accessToken, jobId) {
  return apiRequest(`/applications/from-job/${jobId}`, { accessToken, method: 'POST' })
}

export function getApplication(accessToken, applicationId) {
  return apiRequest(`/applications/${applicationId}`, { accessToken })
}

export function updateApplication(accessToken, applicationId, changes) {
  return apiRequest(`/applications/${applicationId}`, { accessToken, method: 'PATCH', body: JSON.stringify(changes) })
}

export function deleteApplication(accessToken, applicationId) {
  return apiRequest(`/applications/${applicationId}`, { accessToken, method: 'DELETE' })
}

export function getTodos(accessToken, params = {}) {
  const searchParams = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') searchParams.set(key, String(value))
  })
  const query = searchParams.toString()
  return apiRequest(`/todos${query ? `?${query}` : ''}`, { accessToken })
}

export function createTodo(accessToken, todo) {
  return apiRequest('/todos', { accessToken, method: 'POST', body: JSON.stringify(todo) })
}

export function updateTodo(accessToken, todoId, changes) {
  return apiRequest(`/todos/${todoId}`, { accessToken, method: 'PATCH', body: JSON.stringify(changes) })
}

export function deleteTodo(accessToken, todoId) {
  return apiRequest(`/todos/${todoId}`, { accessToken, method: 'DELETE' })
}

export function getCalendarEvents(accessToken, start, end) {
  const query = new URLSearchParams({ start, end }).toString()
  return apiRequest(`/calendar/events?${query}`, { accessToken })
}

export function createPersonalEvent(accessToken, event) {
  return apiRequest('/calendar/personal-events', { accessToken, method: 'POST', body: JSON.stringify(event) })
}

export function updatePersonalEvent(accessToken, eventId, changes) {
  return apiRequest(`/calendar/personal-events/${eventId}`, { accessToken, method: 'PATCH', body: JSON.stringify(changes) })
}

export function deletePersonalEvent(accessToken, eventId) {
  return apiRequest(`/calendar/personal-events/${eventId}`, { accessToken, method: 'DELETE' })
}

export function getDocuments(accessToken, params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '' && value != null)).toString()
  return apiRequest(`/documents${query ? `?${query}` : ''}`, { accessToken })
}
export const getDocument = (token, id) => apiRequest(`/documents/${id}`, { accessToken: token })
export const createDocument = (token, body) => apiRequest('/documents', { accessToken: token, method: 'POST', body: JSON.stringify(body) })
export const updateDocument = (token, id, body) => apiRequest(`/documents/${id}`, { accessToken: token, method: 'PATCH', body: JSON.stringify(body) })
export const setDocumentCareerEvidence = (token, id, items) => apiRequest(`/documents/${id}/career-evidence`, { accessToken: token, method: 'PUT', body: JSON.stringify({ items }) })
export const deleteDocument = (token, id) => apiRequest(`/documents/${id}`, { accessToken: token, method: 'DELETE' })
export const duplicateDocument = (token, id) => apiRequest(`/documents/${id}/duplicate`, { accessToken: token, method: 'POST' })
export const addDocumentItem = (token, id, body) => apiRequest(`/documents/${id}/items`, { accessToken: token, method: 'POST', body: JSON.stringify(body) })
export const updateDocumentItem = (token, id, itemId, body) => apiRequest(`/documents/${id}/items/${itemId}`, { accessToken: token, method: 'PATCH', body: JSON.stringify(body) })
export const reviewDocumentItem = (token, id, itemId, focus) => apiRequest(`/documents/${id}/items/${itemId}/ai-review`, { accessToken: token, method: 'POST', body: JSON.stringify({ focus }) })
export const deleteDocumentItem = (token, id, itemId) => apiRequest(`/documents/${id}/items/${itemId}`, { accessToken: token, method: 'DELETE' })
export const reorderDocumentItems = (token, id, itemIds) => apiRequest(`/documents/${id}/items/order`, { accessToken: token, method: 'PUT', body: JSON.stringify({ item_ids: itemIds }) })
export const addDocumentAttachment = (token, id, body) => apiRequest(`/documents/${id}/attachments`, { accessToken: token, method: 'POST', body: JSON.stringify(body) })
export const deleteDocumentAttachment = (token, id, attachmentId) => apiRequest(`/documents/${id}/attachments/${attachmentId}`, { accessToken: token, method: 'DELETE' })

export const getCareer = (token) => apiRequest('/career', { accessToken: token })
export const saveCareerProfile = (token, body) => apiRequest('/career/profile', { accessToken: token, method: 'PUT', body: JSON.stringify(body) })
export const createCareerEntry = (token, section, body) => apiRequest(`/career/${section}`, { accessToken: token, method: 'POST', body: JSON.stringify(body) })
export const updateCareerEntry = (token, section, id, body) => apiRequest(`/career/${section}/${id}`, { accessToken: token, method: 'PUT', body: JSON.stringify(body) })
export const deleteCareerEntry = (token, section, id) => apiRequest(`/career/${section}/${id}`, { accessToken: token, method: 'DELETE' })
export const addCareerAttachment = (token, section, id, body) => apiRequest(`/career/${section}/${id}/attachments`, { accessToken: token, method: 'POST', body: JSON.stringify(body) })
export const deleteCareerAttachment = (token, section, id, attachmentId) => apiRequest(`/career/${section}/${id}/attachments/${attachmentId}`, { accessToken: token, method: 'DELETE' })
export async function exportCareerDocument(token, format, body) {
  const response = await fetch(`${API_URL}/career/exports/${format}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!response.ok) { let message = '문서를 생성하지 못했습니다.'; try { const result = await response.json(); message = result.detail || result.message || message } catch {} throw new Error(message) }
  const disposition = response.headers.get('Content-Disposition') || ''
  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  return { blob: await response.blob(), fileName: encoded ? decodeURIComponent(encoded) : 'JobFlow.pdf' }
}
export const exportCareerPdf = (token, body) => exportCareerDocument(token, 'pdf', body)

export function getInterviews(accessToken, params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '' && value != null)).toString()
  return apiRequest(`/interviews${query ? `?${query}` : ''}`, { accessToken })
}
export const getInterview = (token, id) => apiRequest(`/interviews/${id}`, { accessToken: token })
export const createInterview = (token, body) => apiRequest('/interviews', { accessToken: token, method: 'POST', body: JSON.stringify(body) })
export const updateInterview = (token, id, body) => apiRequest(`/interviews/${id}`, { accessToken: token, method: 'PATCH', body: JSON.stringify(body) })
export const deleteInterview = (token, id) => apiRequest(`/interviews/${id}`, { accessToken: token, method: 'DELETE' })
export const addInterviewQuestion = (token, id, body) => apiRequest(`/interviews/${id}/questions`, { accessToken: token, method: 'POST', body: JSON.stringify(body) })
export const updateInterviewQuestion = (token, id, questionId, body) => apiRequest(`/interviews/${id}/questions/${questionId}`, { accessToken: token, method: 'PATCH', body: JSON.stringify(body) })
export const deleteInterviewQuestion = (token, id, questionId) => apiRequest(`/interviews/${id}/questions/${questionId}`, { accessToken: token, method: 'DELETE' })
export const reorderInterviewQuestions = (token, id, questionIds) => apiRequest(`/interviews/${id}/questions/order`, { accessToken: token, method: 'PUT', body: JSON.stringify({ question_ids: questionIds }) })
export const generateInterviewMock = (token, id, documentId, questionCount = 7) => apiRequest(`/interviews/${id}/ai-mock`, { accessToken: token, method: 'POST', body: JSON.stringify({ document_id: documentId, question_count: questionCount }) })
export const generateInterviewFeedback = (token, id, documentId = null) => apiRequest(`/interviews/${id}/ai-feedback`, { accessToken: token, method: 'POST', body: JSON.stringify({ document_id: documentId || null }) })
export const getDashboardSummary = (token) => apiRequest('/dashboard/summary', { accessToken: token })
export function getAnalyticsOverview(token, startDate, endDate) {
  const query = new URLSearchParams()
  if (startDate) query.set('start_date', startDate)
  if (endDate) query.set('end_date', endDate)
  return apiRequest(`/analytics/overview?${query}`, { accessToken: token })
}
export const analyzeJobUrl = (token, url) => apiRequest('/job-imports/analyze', { accessToken: token, method: 'POST', body: JSON.stringify({ url }) })
export function getJobImports(token, params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '' && value != null)).toString()
  return apiRequest(`/job-imports${query ? `?${query}` : ''}`, { accessToken: token })
}
export const createJobImport = (token, body) => apiRequest('/job-imports', { accessToken: token, method: 'POST', body: JSON.stringify(body) })
export const updateJobImport = (token, id, body) => apiRequest(`/job-imports/${id}`, { accessToken: token, method: 'PATCH', body: JSON.stringify(body) })
export const deleteJobImport = (token, id) => apiRequest(`/job-imports/${id}`, { accessToken: token, method: 'DELETE' })
export const saveJobImport = (token, id) => apiRequest(`/job-imports/${id}/save-to-jobs`, { accessToken: token, method: 'POST' })
export const createJobImportPosition = (token, importId, body) => apiRequest(`/job-imports/${importId}/positions`, { accessToken: token, method: 'POST', body: JSON.stringify(body) })
export const updateJobImportPosition = (token, positionId, body) => apiRequest(`/job-imports/positions/${positionId}`, { accessToken: token, method: 'PATCH', body: JSON.stringify(body) })
export const deleteJobImportPosition = (token, positionId) => apiRequest(`/job-imports/positions/${positionId}`, { accessToken: token, method: 'DELETE' })
export const saveJobImportPosition = (token, positionId) => apiRequest(`/job-imports/positions/${positionId}/save-to-jobs`, { accessToken: token, method: 'POST' })
export const saveJobImportsBatch = (token, positionIds) => apiRequest('/job-imports/save-to-jobs/batch', { accessToken: token, method: 'POST', body: JSON.stringify({ position_ids: positionIds }) })
