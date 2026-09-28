import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Modal from '../components/ui/Modal.jsx'
import Select from '../components/ui/Select.jsx'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { TodoFormModal, TodoGroupCard, dueLabel, emptyTodoForm, priorityMeta, toLocalDateTime } from '../components/todos/TodoWidgets.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { applicationStageMeta } from '../data/applicationOptions.js'
import { createTodo, deleteTodo, getApplications, getJobs, getTodos, updateTodo } from '../services/api.js'
import { queryKeys } from '../services/queryClient.js'

const VIEW_STORAGE_KEY = 'jobflow-todos-display-mode'

function sortGroupTodos(items) {
  return [...items].sort((a, b) => {
    if (a.is_completed !== b.is_completed) return a.is_completed ? 1 : -1
    if (!a.due_at && !b.due_at) return a.created_at.localeCompare(b.created_at)
    if (!a.due_at) return 1
    if (!b.due_at) return -1
    return new Date(a.due_at) - new Date(b.due_at)
  })
}

function groupUrgency(group) {
  const incomplete = group.todos.filter((todo) => !todo.is_completed)
  if (!incomplete.length) return { bucket: 4, due: Number.POSITIVE_INFINITY, incomplete: 0, high: 0 }

  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const dueTodos = incomplete.filter((todo) => todo.due_at)
  const earliestDue = dueTodos.length ? Math.min(...dueTodos.map((todo) => new Date(todo.due_at).getTime())) : Number.POSITIVE_INFINITY
  let bucket = 3
  if (Number.isFinite(earliestDue)) {
    const due = new Date(earliestDue)
    const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate())
    if (due < now) bucket = 0
    else if (dueDay.getTime() === today.getTime()) bucket = 1
    else bucket = 2
  }
  return {
    bucket,
    due: earliestDue,
    incomplete: incomplete.length,
    high: incomplete.filter((todo) => todo.priority === 'high').length,
  }
}

function TodosPage() {
  const { session, user } = useAuth()
  const queryClient = useQueryClient()
  const accessToken = session?.access_token
  const [displayMode, setDisplayMode] = useState(() => localStorage.getItem(VIEW_STORAGE_KEY) || 'list')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [view, setView] = useState('active')
  const [priority, setPriority] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyTodoForm)
  const [fixedApplication, setFixedApplication] = useState(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [actionId, setActionId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [expandedGroups, setExpandedGroups] = useState(() => new Set())

  usePageHeader('할 일')

  const queryFilters = useMemo(() => {
    if (view === 'completed') return { completed: true }
    if (view === 'today' || view === 'upcoming' || view === 'overdue') return { completed: false, period: view }
    return view === 'active' ? { completed: false } : {}
  }, [view])

  const todoParams = useMemo(() => displayMode === 'grouped'
    ? { sort: 'due_at', order: 'asc', limit: 500, offset: 0 }
    : { search, priority, ...queryFilters, sort: 'due_at', order: 'asc', limit: 100, offset: 0 },
  [displayMode, search, priority, queryFilters])
  const todosQueryKey = queryKeys.todos(user?.id, todoParams)
  const todosQuery = useQuery({
    queryKey: todosQueryKey,
    queryFn: () => getTodos(accessToken, todoParams),
    enabled: Boolean(accessToken && user?.id),
    placeholderData: (previousData) => previousData,
  })
  const referencesQuery = useQuery({
    queryKey: queryKeys.jobApplicationReferences(user?.id),
    queryFn: async () => {
      const [jobResponse, applicationResponse] = await Promise.all([
        getJobs(accessToken, { limit: 100, offset: 0 }),
        getApplications(accessToken, { limit: 100, offset: 0 }),
      ])
      return { jobs: jobResponse.items, applications: applicationResponse.items }
    },
    enabled: Boolean(accessToken && user?.id),
  })
  const todos = todosQuery.data?.items ?? []
  const total = todosQuery.data?.total ?? 0
  const jobs = referencesQuery.data?.jobs ?? []
  const applications = referencesQuery.data?.applications ?? []
  const loading = todosQuery.isPending || referencesQuery.isPending
  const error = todosQuery.error?.message || referencesQuery.error?.message || ''

  function changeDisplayMode(mode) {
    setDisplayMode(mode)
    localStorage.setItem(VIEW_STORAGE_KEY, mode)
  }

  const jobMap = useMemo(() => Object.fromEntries(jobs.map((job) => [job.id, `${job.company_name} · ${job.position}`])), [jobs])
  const applicationMap = useMemo(() => Object.fromEntries(applications.map((item) => [item.id, `${item.company_name} · ${item.position}`])), [applications])
  const groups = useMemo(() => {
    const grouped = applications.map((application) => ({
      key: `application:${application.id}`, title: `${application.company_name} · ${application.position}`,
      subtitle: applicationStageMeta[application.current_stage]?.label, application, job: null,
      todos: sortGroupTodos(todos.filter((todo) => todo.application_id === application.id || (!todo.application_id && application.job_id && todo.job_id === application.job_id))),
    }))
    const applicationJobIds = new Set(applications.map((item) => item.job_id).filter(Boolean))
    jobs.forEach((job) => {
      const linkedTodos = todos.filter((todo) => !todo.application_id && todo.job_id === job.id)
      if (linkedTodos.length && !applicationJobIds.has(job.id)) grouped.push({ key: `job:${job.id}`, title: `${job.company_name} · ${job.position}`, subtitle: '공고 검토 할 일', application: null, job, todos: sortGroupTodos(linkedTodos) })
    })
    const commonTodos = todos.filter((todo) => !todo.application_id && !todo.job_id)
    if (commonTodos.length) grouped.push({ key: 'common', title: '공통 할 일', subtitle: '특정 회사·직무에 연결되지 않은 할 일', application: null, job: null, todos: sortGroupTodos(commonTodos) })
    return grouped.sort((a, b) => {
      const aUrgency = groupUrgency(a)
      const bUrgency = groupUrgency(b)
      if (aUrgency.bucket !== bUrgency.bucket) return aUrgency.bucket - bUrgency.bucket
      if (aUrgency.due !== bUrgency.due) return aUrgency.due - bUrgency.due
      if (aUrgency.incomplete !== bUrgency.incomplete) return bUrgency.incomplete - aUrgency.incomplete
      if (aUrgency.high !== bUrgency.high) return bUrgency.high - aUrgency.high
      return a.title.localeCompare(b.title, 'ko')
    })
  }, [applications, jobs, todos])

  function toggleGroup(groupKey) {
    setExpandedGroups((current) => {
      const next = new Set(current)
      if (next.has(groupKey)) next.delete(groupKey)
      else next.add(groupKey)
      return next
    })
  }

  function openCreate(context = {}) {
    const application = context.application ?? null
    setEditingId(null); setFixedApplication(application)
    setForm({ ...emptyTodoForm, job_id: application?.job_id ?? context.job?.id ?? '', application_id: application?.id ?? '' })
    setFormError(''); setModalOpen(true)
  }

  function openEdit(todo) {
    setEditingId(todo.id)
    setFixedApplication(displayMode === 'grouped' && todo.application_id ? applications.find((item) => item.id === todo.application_id) ?? null : null)
    setForm({ title: todo.title, description: todo.description ?? '', priority: todo.priority, due_at: toLocalDateTime(todo.due_at), job_id: todo.job_id ?? '', application_id: todo.application_id ?? '' })
    setFormError(''); setModalOpen(true)
  }

  async function save(event) {
    event.preventDefault()
    if (!form.title.trim()) { setFormError('할 일 제목을 입력해주세요.'); return }
    const payload = { title: form.title.trim(), description: form.description.trim() || null, priority: form.priority, due_at: form.due_at ? new Date(form.due_at).toISOString() : null, job_id: form.job_id || null, application_id: form.application_id || null }
    setSaving(true); setFormError('')
    try {
      if (editingId) await updateTodo(accessToken, editingId, payload)
      else await createTodo(accessToken, payload)
      setModalOpen(false); await todosQuery.refetch()
    } catch (requestError) { setFormError(requestError.message) }
    finally { setSaving(false) }
  }

  async function toggle(todo) {
    setActionId(todo.id); setActionError('')
    await queryClient.cancelQueries({ queryKey: todosQueryKey })
    const previous = queryClient.getQueryData(todosQueryKey)
    queryClient.setQueryData(todosQueryKey, (current) => current ? {
      ...current,
      items: current.items.map((item) => item.id === todo.id ? { ...item, is_completed: !item.is_completed } : item),
    } : current)
    try { await updateTodo(accessToken, todo.id, { is_completed: !todo.is_completed }); await todosQuery.refetch() }
    catch (requestError) { queryClient.setQueryData(todosQueryKey, previous); setActionError(requestError.message) }
    finally { setActionId(null) }
  }

  async function remove() {
    setDeleting(true)
    try { await deleteTodo(accessToken, deleteTarget.id); setDeleteTarget(null); await todosQuery.refetch() }
    catch (requestError) { setActionError(requestError.message); setDeleteTarget(null) }
    finally { setDeleting(false) }
  }

  return (
    <section className="todos-page">
      <div className="todo-display-heading">
        <div><h1>할 일</h1><p>목록으로 일정을 관리하거나 회사·직무별 준비도를 확인하세요.</p></div>
        <div className="segmented-control" aria-label="할 일 보기 방식"><button type="button" className={displayMode === 'list' ? 'active' : ''} onClick={() => changeDisplayMode('list')}>목록 보기</button><button type="button" className={displayMode === 'grouped' ? 'active' : ''} onClick={() => changeDisplayMode('grouped')}>회사·직무별 보기</button></div>
      </div>
      {displayMode === 'list' && <Card className="jobs-toolbar">
        <form className="jobs-search" onSubmit={(event) => { event.preventDefault(); setSearch(searchInput.trim()) }}><input className="input" type="search" placeholder="할 일 제목 검색" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} /><Button variant="secondary" type="submit">검색</Button></form>
        <div className="todo-filter-row"><div className="segmented-control">{[['all','전체'],['active','미완료'],['today','오늘'],['upcoming','예정'],['overdue','기한 지남'],['completed','완료']].map(([value,label]) => <button type="button" className={view === value ? 'active' : ''} key={value} onClick={() => setView(value)}>{label}</button>)}</div><Select options={[{value:'',label:'전체 우선순위'},{value:'high',label:'높음'},{value:'medium',label:'보통'},{value:'low',label:'낮음'}]} value={priority} onChange={setPriority} placeholder="전체 우선순위"/></div>
      </Card>}
      <div className="list-heading"><span>{displayMode === 'grouped' ? `${groups.length}개 회사·직무 · 총 ${total}개 할 일` : `총 ${total}개의 할 일`}</span>{displayMode === 'list' && <Button onClick={() => openCreate()}>+ 할 일 등록</Button>}</div>
      {actionError && <p className="form-error jobs-action-error">{actionError}</p>}
      {loading ? <Card><LoadingState message="할 일을 불러오는 중입니다." /></Card> : error ? <Card><ErrorState message={error} action={<Button onClick={() => { todosQuery.refetch(); referencesQuery.refetch() }}>다시 시도</Button>} /></Card> : displayMode === 'grouped' ? (
        groups.length ? <div className="todo-group-grid">{groups.map((group) => <TodoGroupCard key={group.key} title={group.title} subtitle={group.subtitle} applicationId={group.application?.id} todos={group.todos} expanded={expandedGroups.has(group.key)} actionId={actionId} onExpand={() => toggleGroup(group.key)} onCreate={() => openCreate(group)} onEdit={openEdit} onToggle={toggle} onDelete={setDeleteTarget} />)}</div> : <Card><EmptyState title="표시할 회사·직무가 없습니다." description="지원 기록을 등록하면 준비할 일 폴더가 생성됩니다." /></Card>
      ) : todos.length === 0 ? <Card><EmptyState title="조건에 맞는 할 일이 없습니다." description="새로운 할 일을 등록해보세요." action={<Button onClick={() => openCreate()}>할 일 등록</Button>} /></Card> : (
        <div className="todo-list">{todos.map((todo) => { const priorityInfo = priorityMeta[todo.priority]; const linkLabel = todo.application_id ? applicationMap[todo.application_id] : jobMap[todo.job_id]; return <article className={`card todo-item ${todo.is_completed ? 'todo-item--completed' : ''}`} key={todo.id}><button className="todo-check" type="button" disabled={actionId === todo.id} onClick={() => toggle(todo)} aria-label={todo.is_completed ? '미완료로 변경' : '완료로 변경'}>{todo.is_completed ? '✓' : ''}</button><button className="todo-content" type="button" onClick={() => openEdit(todo)}><strong>{todo.title}</strong>{todo.description && <span>{todo.description}</span>}<div className="todo-meta"><Badge tone={priorityInfo.tone}>{priorityInfo.label}</Badge>{dueLabel(todo)}{linkLabel && <span className="todo-link-label">{linkLabel}</span>}</div></button><Button variant="secondary" onClick={() => setDeleteTarget(todo)}>삭제</Button></article> })}</div>
      )}
      <TodoFormModal open={modalOpen} editing={Boolean(editingId)} form={form} setForm={setForm} jobs={jobs} applications={applications} fixedApplication={fixedApplication} saving={saving} error={formError} onClose={() => setModalOpen(false)} onSubmit={save} />
      <Modal isOpen={Boolean(deleteTarget)} title="할 일 삭제" onClose={() => !deleting && setDeleteTarget(null)}><div className="delete-confirm"><p><strong>{deleteTarget?.title}</strong> 할 일을 삭제하시겠습니까?</p><div className="modal-actions"><Button variant="secondary" disabled={deleting} onClick={() => setDeleteTarget(null)}>취소</Button><Button variant="danger" disabled={deleting} onClick={remove}>{deleting ? '삭제 중...' : '삭제'}</Button></div></div></Modal>
    </section>
  )
}

export default TodosPage
