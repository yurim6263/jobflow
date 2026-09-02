// Todo 목록을 필터링하고 등록, 수정, 완료, 삭제를 관리합니다.

import { useCallback, useEffect, useMemo, useState } from 'react'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { createTodo, deleteTodo, getApplications, getJobs, getTodos, updateTodo } from '../services/api.js'

const priorityMeta = {
  low: { label: '낮음', tone: 'info' }, medium: { label: '보통', tone: 'warning' }, high: { label: '높음', tone: 'danger' },
}
const emptyForm = { title: '', description: '', priority: 'medium', due_at: '', job_id: '', application_id: '' }

function toLocalDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

function TodosPage() {
  const { session } = useAuth()
  const accessToken = session?.access_token
  const [todos, setTodos] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [view, setView] = useState('active')
  const [priority, setPriority] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [jobs, setJobs] = useState([])
  const [applications, setApplications] = useState([])
  const [deletingTodo, setDeletingTodo] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [actionId, setActionId] = useState(null)
  const [actionError, setActionError] = useState('')

  usePageHeader('Todo')

  const queryFilters = useMemo(() => {
    if (view === 'completed') return { completed: true }
    if (view === 'today' || view === 'upcoming' || view === 'overdue') return { completed: false, period: view }
    return view === 'active' ? { completed: false } : {}
  }, [view])

  const loadTodos = useCallback(async () => {
    if (!accessToken) return
    setLoading(true)
    setError('')
    try {
      const response = await getTodos(accessToken, {
        search, priority, ...queryFilters, sort: 'due_at', order: 'asc', limit: 100, offset: 0,
      })
      setTodos(response.items)
      setTotal(response.total)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [accessToken, search, priority, queryFilters])

  useEffect(() => { loadTodos() }, [loadTodos])
  useEffect(() => {
    if (!accessToken) return
    Promise.all([
      getJobs(accessToken, { limit: 100, offset: 0 }),
      getApplications(accessToken, { limit: 100, offset: 0 }),
    ]).then(([jobsResponse, applicationsResponse]) => {
      setJobs(jobsResponse.items)
      setApplications(applicationsResponse.items)
    }).catch(() => {})
  }, [accessToken])

  const jobMap = useMemo(() => Object.fromEntries(jobs.map((job) => [job.id, `${job.company_name} · ${job.position}`])), [jobs])
  const applicationMap = useMemo(() => Object.fromEntries(applications.map((item) => [item.id, `${item.company_name} · ${item.position}`])), [applications])

  function openCreate() {
    setEditingId(null)
    setForm(emptyForm)
    setFormError('')
    setModalOpen(true)
  }

  function openEdit(todo) {
    setEditingId(todo.id)
    setForm({ title: todo.title, description: todo.description ?? '', priority: todo.priority,
      due_at: toLocalDateTime(todo.due_at), job_id: todo.job_id ?? '', application_id: todo.application_id ?? '' })
    setFormError('')
    setModalOpen(true)
  }

  function updateForm(event) {
    const { name, value } = event.target
    setForm((current) => {
      if (name === 'application_id') {
        const selected = applications.find((item) => item.id === value)
        return { ...current, application_id: value, job_id: selected?.job_id ?? current.job_id }
      }
      if (name === 'job_id' && value !== current.job_id) return { ...current, job_id: value, application_id: '' }
      return { ...current, [name]: value }
    })
  }

  async function handleSave(event) {
    event.preventDefault()
    setFormError('')
    if (!form.title.trim()) { setFormError('Todo 제목을 입력해주세요.'); return }
    const payload = {
      title: form.title.trim(), description: form.description.trim() || null, priority: form.priority,
      due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
      job_id: form.job_id || null, application_id: form.application_id || null,
    }
    setSaving(true)
    try {
      if (editingId) await updateTodo(accessToken, editingId, payload)
      else await createTodo(accessToken, payload)
      setModalOpen(false)
      await loadTodos()
    } catch (requestError) {
      setFormError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  async function toggleCompleted(todo) {
    setActionId(todo.id)
    setActionError('')
    try {
      await updateTodo(accessToken, todo.id, { is_completed: !todo.is_completed })
      await loadTodos()
    } catch (requestError) {
      setActionError(requestError.message)
    } finally {
      setActionId(null)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    try {
      await deleteTodo(accessToken, deletingTodo.id)
      setDeletingTodo(null)
      await loadTodos()
    } catch (requestError) {
      setActionError(requestError.message)
      setDeletingTodo(null)
    } finally {
      setDeleting(false)
    }
  }

  function dueLabel(todo) {
    if (!todo.due_at) return '마감일 없음'
    const due = new Date(todo.due_at)
    const overdue = !todo.is_completed && due < new Date()
    return <span className={overdue ? 'todo-due todo-due--overdue' : 'todo-due'}>{overdue ? '기한 지남 · ' : ''}{new Intl.DateTimeFormat('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(due)}</span>
  }

  return (
    <section>
      <Card className="jobs-toolbar">
        <form className="jobs-search" onSubmit={(event) => { event.preventDefault(); setSearch(searchInput.trim()) }}><input className="input" type="search" placeholder="Todo 제목 검색" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} /><Button variant="secondary" type="submit">검색</Button></form>
        <div className="todo-filter-row"><div className="segmented-control">{[['all','전체'],['active','미완료'],['today','오늘'],['upcoming','예정'],['overdue','기한 지남'],['completed','완료']].map(([value,label]) => <button type="button" className={view === value ? 'active' : ''} key={value} onClick={() => setView(value)}>{label}</button>)}</div><select className="input select" value={priority} onChange={(event) => setPriority(event.target.value)} aria-label="우선순위"><option value="">전체 우선순위</option><option value="high">높음</option><option value="medium">보통</option><option value="low">낮음</option></select></div>
      </Card>
      <div className="list-heading"><span>총 {total}개의 Todo</span><Button onClick={openCreate}>+ Todo 등록</Button></div>
      {actionError && <p className="form-error jobs-action-error">{actionError}</p>}
      {loading ? <Card><LoadingState message="Todo를 불러오는 중입니다." /></Card> : error ? <Card><ErrorState message={error} action={<Button onClick={loadTodos}>다시 시도</Button>} /></Card> : todos.length === 0 ? <Card><EmptyState title="조건에 맞는 Todo가 없습니다." description="새로운 할 일을 등록해보세요." action={<Button onClick={openCreate}>Todo 등록</Button>} /></Card> :
        <div className="todo-list">{todos.map((todo) => { const priorityInfo = priorityMeta[todo.priority]; const linkLabel = todo.application_id ? applicationMap[todo.application_id] : jobMap[todo.job_id]; return <article className={`card todo-item ${todo.is_completed ? 'todo-item--completed' : ''}`} key={todo.id}><button className="todo-check" type="button" disabled={actionId === todo.id} onClick={() => toggleCompleted(todo)} aria-label={todo.is_completed ? '미완료로 변경' : '완료로 변경'}>{todo.is_completed ? '✓' : ''}</button><button className="todo-content" type="button" onClick={() => openEdit(todo)}><strong>{todo.title}</strong>{todo.description && <span>{todo.description}</span>}<div className="todo-meta"><Badge tone={priorityInfo.tone}>{priorityInfo.label}</Badge>{dueLabel(todo)}{linkLabel && <span className="todo-link-label">{linkLabel}</span>}</div></button><Button variant="secondary" onClick={() => setDeletingTodo(todo)}>삭제</Button></article> })}</div>}

      <Modal isOpen={modalOpen} title={editingId ? 'Todo 수정' : 'Todo 등록'} className="modal--wide" onClose={() => !saving && setModalOpen(false)}><form className="job-form" onSubmit={handleSave}><Input id="todo-title" name="title" label="제목 *" value={form.title} onChange={updateForm} required /><label className="field" htmlFor="todo-description"><span className="field__label">설명</span><textarea id="todo-description" name="description" className="input textarea" value={form.description} onChange={updateForm} /></label><div className="form-grid form-grid--two"><label className="field" htmlFor="todo-priority"><span className="field__label">우선순위</span><select id="todo-priority" name="priority" className="input select" value={form.priority} onChange={updateForm}><option value="low">낮음</option><option value="medium">보통</option><option value="high">높음</option></select></label><Input id="todo-due" name="due_at" label="마감일과 시간" type="datetime-local" value={form.due_at} onChange={updateForm} /></div><div className="form-grid form-grid--two"><label className="field" htmlFor="todo-job"><span className="field__label">연결 공고</span><select id="todo-job" name="job_id" className="input select" value={form.job_id} onChange={updateForm}><option value="">연결 안 함</option>{jobs.map((job) => <option key={job.id} value={job.id}>{job.company_name} · {job.position}</option>)}</select></label><label className="field" htmlFor="todo-application"><span className="field__label">연결 지원 기록</span><select id="todo-application" name="application_id" className="input select" value={form.application_id} onChange={updateForm}><option value="">연결 안 함</option>{applications.map((item) => <option key={item.id} value={item.id}>{item.company_name} · {item.position}</option>)}</select></label></div>{formError && <p className="form-error">{formError}</p>}<div className="modal-actions"><Button type="button" variant="secondary" disabled={saving} onClick={() => setModalOpen(false)}>취소</Button><Button type="submit" disabled={saving}>{saving ? '저장 중...' : '저장'}</Button></div></form></Modal>
      <Modal isOpen={Boolean(deletingTodo)} title="Todo 삭제" onClose={() => !deleting && setDeletingTodo(null)}><div className="delete-confirm"><p><strong>{deletingTodo?.title}</strong> Todo를 삭제하시겠습니까?</p><div className="modal-actions"><Button variant="secondary" disabled={deleting} onClick={() => setDeletingTodo(null)}>취소</Button><Button variant="danger" disabled={deleting} onClick={handleDelete}>{deleting ? '삭제 중...' : '삭제'}</Button></div></div></Modal>
    </section>
  )
}

export default TodosPage
