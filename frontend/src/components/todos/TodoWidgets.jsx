import { Link } from 'react-router-dom'
import Badge from '../ui/Badge.jsx'
import Button from '../ui/Button.jsx'
import Input from '../ui/Input.jsx'
import Modal from '../ui/Modal.jsx'
import Select from '../ui/Select.jsx'
import { deadlineMeta, formatDeadline } from '../../utils/deadline.js'

export const emptyTodoForm = { title: '', description: '', priority: 'medium', due_at: '', job_id: '', application_id: '' }

export const priorityMeta = {
  low: { label: '낮음', tone: 'info' },
  medium: { label: '보통', tone: 'warning' },
  high: { label: '높음', tone: 'danger' },
}

export function toLocalDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

export function dueLabel(todo) {
  if (!todo.due_at) return <span>마감일 없음</span>
  const meta = deadlineMeta(todo.due_at, { exact: true })
  const level = todo.is_completed ? 'completed' : meta.level
  const prefix = todo.is_completed ? '' : `${meta.label} · `
  return <span className={`todo-due todo-due--${level}`}>{prefix}{formatDeadline(todo.due_at, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
}

export function TodoProgress({ todos }) {
  const completed = todos.filter((todo) => todo.is_completed).length
  const percent = todos.length ? Math.round((completed / todos.length) * 100) : 0
  return (
    <div className="todo-progress">
      <div><span>{todos.length ? `${completed}/${todos.length} 완료` : '할 일 없음'}</span><strong>{percent}%</strong></div>
      <div className="todo-progress__track" role="progressbar" aria-valuenow={percent} aria-valuemin="0" aria-valuemax="100"><span style={{ width: `${percent}%` }} /></div>
    </div>
  )
}

export function CompactTodoRow({ todo, busy, onToggle, onEdit, onDelete }) {
  const priority = priorityMeta[todo.priority]
  return (
    <div className={`preparation-todo ${todo.is_completed ? 'preparation-todo--completed' : ''}`}>
      <button className="todo-check" type="button" disabled={busy} onClick={() => onToggle(todo)} aria-label={todo.is_completed ? '미완료로 변경' : '완료로 변경'}>{todo.is_completed ? '✓' : ''}</button>
      <button className="preparation-todo__content" type="button" onClick={() => onEdit(todo)}>
        <strong>{todo.title}</strong>
        <span>{dueLabel(todo)}<Badge tone={priority.tone}>{priority.label}</Badge></span>
      </button>
      <button className="todo-icon-action" type="button" onClick={() => onDelete(todo)} aria-label={`${todo.title} 삭제`}>×</button>
    </div>
  )
}

export function TodoGroupCard({ title, subtitle, applicationId, todos, expanded, actionId, onExpand, onCreate, onEdit, onToggle, onDelete }) {
  const incomplete = todos.filter((todo) => !todo.is_completed).length
  return (
    <article className={`todo-group-card ${expanded ? 'todo-group-card--open' : ''}`}>
      <header className="todo-group-card__header">
        <button className="todo-folder-trigger" type="button" aria-expanded={expanded} onClick={onExpand}>
          <i className="todo-folder-icon" aria-hidden="true" />
          <span className="todo-folder-title">
            <strong>{title}</strong>
            <small>{[subtitle, incomplete ? `미완료 ${incomplete}개` : '모두 완료'].filter(Boolean).join(' · ')}</small>
          </span>
          <i className="todo-folder-chevron" aria-hidden="true" />
        </button>
        <div className="todo-folder-actions">
          {applicationId && <Link className="todo-folder-link" to={`/applications/${applicationId}`}>지원 관리</Link>}
          <Button variant="secondary" onClick={onCreate}>+ 할 일</Button>
        </div>
      </header>
      <TodoProgress todos={todos} />
      <div className="todo-folder-content" aria-hidden={!expanded}><div className="todo-folder-content__inner">{todos.length ? <div className="preparation-todo-list">{todos.map((todo) => <CompactTodoRow key={todo.id} todo={todo} busy={actionId === todo.id} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} />)}</div> : <p className="todo-group-empty">아직 준비할 일이 없습니다.</p>}</div></div>
    </article>
  )
}

export function TodoFormModal({ open, editing, form, setForm, jobs = [], applications = [], fixedApplication, saving, error, onClose, onSubmit }) {
  function change(event) {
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

  return (
    <Modal isOpen={open} title={editing ? '할 일 수정' : '할 일 등록'} className="modal--wide" onClose={() => !saving && onClose()}>
      <form className="job-form" onSubmit={onSubmit}>
        {fixedApplication && <div className="todo-fixed-context"><span>연결된 지원</span><strong>{fixedApplication.company_name} · {fixedApplication.position}</strong></div>}
        <Input id="todo-title" name="title" label="제목 *" value={form.title} onChange={change} required />
        <label className="field" htmlFor="todo-description"><span className="field__label">설명</span><textarea id="todo-description" name="description" className="input textarea" value={form.description} onChange={change} /></label>
        <div className="form-grid form-grid--two">
          <Select id="todo-priority" name="priority" label="우선순위" options={[{value:'low',label:'낮음'},{value:'medium',label:'보통'},{value:'high',label:'높음'}]} value={form.priority} onChange={(value)=>setForm((current)=>({...current,priority:value}))}/>
          <Input id="todo-due" name="due_at" label="마감일과 시간" type="datetime-local" value={form.due_at} onChange={change} />
        </div>
        <p className="field-hint">높음: 2일 내 처리하거나 다음 단계를 막는 일 · 보통: 일주일 내 중요한 일 · 낮음: 기한 없는 개선·정리 작업</p>
        {!fixedApplication && <div className="form-grid form-grid--two">
          <Select id="todo-job" name="job_id" label="연결 공고" options={[{value:'',label:'연결 안 함'},...jobs.map((job)=>({value:job.id,label:`${job.company_name} · ${job.position}`}))]} value={form.job_id} onChange={(value)=>setForm((current)=>({...current,job_id:value,application_id:value===current.job_id?current.application_id:''}))}/>
          <Select id="todo-application" name="application_id" label="연결 지원 기록" options={[{value:'',label:'연결 안 함'},...applications.map((item)=>({value:item.id,label:`${item.company_name} · ${item.position}`}))]} value={form.application_id} onChange={(value)=>setForm((current)=>{const selected=applications.find((item)=>item.id===value);return {...current,application_id:value,job_id:selected?.job_id??current.job_id}})}/>
        </div>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions"><Button type="button" variant="secondary" disabled={saving} onClick={onClose}>취소</Button><Button type="submit" disabled={saving}>{saving ? '저장 중...' : '저장'}</Button></div>
      </form>
    </Modal>
  )
}
