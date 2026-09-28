import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import Modal from '../ui/Modal.jsx'
import { createTodo, deleteTodo, getTodos, updateTodo } from '../../services/api.js'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { queryKeys } from '../../services/queryClient.js'
import { CompactTodoRow, emptyTodoForm, TodoFormModal, TodoProgress, toLocalDateTime } from './TodoWidgets.jsx'

function PreparationTodoBox({ accessToken, application }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [actionError, setActionError] = useState('')
  const [form, setForm] = useState(emptyTodoForm)
  const [editingId, setEditingId] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [actionId, setActionId] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const todosQueryKey = queryKeys.preparationTodos(user?.id, application.id, application.job_id)
  const todosQuery = useQuery({
    queryKey: todosQueryKey,
    queryFn: async () => {
      const requests = [getTodos(accessToken, { application_id: application.id, limit: 100, sort: 'due_at', order: 'asc' })]
      if (application.job_id) requests.push(getTodos(accessToken, { job_id: application.job_id, limit: 100, sort: 'due_at', order: 'asc' }))
      const responses = await Promise.all(requests)
      const unique = new Map(responses.flatMap((response) => response.items).map((todo) => [todo.id, todo]))
      return [...unique.values()].sort((a, b) => {
        if (a.is_completed !== b.is_completed) return a.is_completed ? 1 : -1
        if (!a.due_at && !b.due_at) return a.created_at.localeCompare(b.created_at)
        if (!a.due_at) return 1
        if (!b.due_at) return -1
        return new Date(a.due_at) - new Date(b.due_at)
      })
    },
    enabled: Boolean(accessToken && user?.id && application.id),
  })
  const todos = todosQuery.data ?? []
  const loading = todosQuery.isPending
  const error = actionError || todosQuery.error?.message || ''

  function openCreate() {
    setEditingId(null)
    setForm({ ...emptyTodoForm, job_id: application.job_id ?? '', application_id: application.id })
    setFormError('')
    setModalOpen(true)
  }

  function openEdit(todo) {
    setEditingId(todo.id)
    setForm({ title: todo.title, description: todo.description ?? '', priority: todo.priority, due_at: toLocalDateTime(todo.due_at), job_id: todo.job_id ?? '', application_id: application.id })
    setFormError('')
    setModalOpen(true)
  }

  async function save(event) {
    event.preventDefault()
    if (!form.title.trim()) { setFormError('할 일 제목을 입력해주세요.'); return }
    setSaving(true)
    setFormError('')
    const payload = { title: form.title.trim(), description: form.description.trim() || null, priority: form.priority, due_at: form.due_at ? new Date(form.due_at).toISOString() : null, job_id: application.job_id, application_id: application.id }
    try {
      if (editingId) await updateTodo(accessToken, editingId, payload)
      else await createTodo(accessToken, payload)
      setModalOpen(false)
      await todosQuery.refetch()
    } catch (requestError) {
      setFormError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  async function toggle(todo) {
    setActionId(todo.id)
    setActionError('')
    await queryClient.cancelQueries({ queryKey: todosQueryKey })
    const previous = queryClient.getQueryData(todosQueryKey)
    queryClient.setQueryData(todosQueryKey, (current = []) => current.map((item) => item.id === todo.id ? { ...item, is_completed: !item.is_completed } : item))
    try { await updateTodo(accessToken, todo.id, { is_completed: !todo.is_completed }); await todosQuery.refetch() }
    catch (requestError) { queryClient.setQueryData(todosQueryKey, previous); setActionError(requestError.message) }
    finally { setActionId(null) }
  }

  async function remove() {
    setActionId(deleteTarget.id)
    try { await deleteTodo(accessToken, deleteTarget.id); setDeleteTarget(null); await todosQuery.refetch() }
    catch (requestError) { setActionError(requestError.message); setDeleteTarget(null) }
    finally { setActionId(null) }
  }

  return (
    <Card className="preparation-box" title="준비할 일" action={<Button onClick={openCreate}>+ 할 일 추가</Button>}>
      <TodoProgress todos={todos} />
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? <p className="todo-group-empty">할 일을 불러오는 중입니다.</p> : todos.length ? <div className="preparation-todo-list">{todos.map((todo) => <CompactTodoRow key={todo.id} todo={todo} busy={actionId === todo.id} onToggle={toggle} onEdit={openEdit} onDelete={setDeleteTarget} />)}</div> : <div className="preparation-empty"><strong>아직 준비할 일이 없습니다.</strong><span>이 회사와 직무를 위해 해야 할 일을 추가해보세요.</span></div>}
      <TodoFormModal open={modalOpen} editing={Boolean(editingId)} form={form} setForm={setForm} fixedApplication={application} saving={saving} error={formError} onClose={() => setModalOpen(false)} onSubmit={save} />
      <Modal isOpen={Boolean(deleteTarget)} title="할 일 삭제" onClose={() => !actionId && setDeleteTarget(null)}><div className="delete-confirm"><p><strong>{deleteTarget?.title}</strong> 할 일을 삭제하시겠습니까?</p><div className="modal-actions"><Button variant="secondary" disabled={Boolean(actionId)} onClick={() => setDeleteTarget(null)}>취소</Button><Button variant="danger" disabled={Boolean(actionId)} onClick={remove}>{actionId ? '삭제 중...' : '삭제'}</Button></div></div></Modal>
    </Card>
  )
}

export default PreparationTodoBox
