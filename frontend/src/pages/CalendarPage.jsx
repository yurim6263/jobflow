// 공고, 지원, Todo, 등록 일정을 월간 달력과 목록으로 보여줍니다.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import Select from '../components/ui/Select.jsx'
import { ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { createPersonalEvent, deletePersonalEvent, getApplications, getCalendarEvents, getJobs, updatePersonalEvent } from '../services/api.js'

const weekDays = ['일', '월', '화', '수', '목', '금', '토']
const sourceLabels = { job: '공고 마감', application: '지원 일정', todo: '할 일', personal: '등록 일정', interview: '면접 일정' }
const statusLabels = { past: '지난 일정', today: '오늘', imminent: '임박', upcoming: '예정' }
const emptyForm = { title: '', description: '', start_at: '', end_at: '', is_all_day: false, job_id: '', application_id: '' }

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function monthGrid(month) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const start = new Date(first)
  start.setDate(first.getDate() - first.getDay())
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const requiredWeeks = Math.max(5, Math.ceil((first.getDay() + daysInMonth) / 7))
  const dayCount = requiredWeeks * 7
  const days = Array.from({ length: dayCount }, (_, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index)
    return date
  })
  const end = new Date(start)
  end.setDate(start.getDate() + dayCount)
  return { days, start, end }
}

function dateKey(value) {
  const date = new Date(value)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function toLocalDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function eventStatus(event) {
  const now = new Date()
  const eventDate = new Date(event.start_at)
  const today = startOfDay(now)
  const eventDay = startOfDay(eventDate)
  const dayDifference = Math.round((eventDay - today) / 86400000)
  if (event.is_all_day ? eventDay < today : eventDate < now) return 'past'
  if (dayDifference === 0) return 'today'
  if (dayDifference <= 3) return 'imminent'
  return 'upcoming'
}

function CalendarPage() {
  const { session } = useAuth()
  const accessToken = session?.access_token
  const navigate = useNavigate()
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [expandedDay, setExpandedDay] = useState(null)
  const [jobs, setJobs] = useState([])
  const [applications, setApplications] = useState([])
  const [view, setView] = useState(() => window.matchMedia('(max-width: 640px)').matches ? 'list' : 'month')
  const grid = useMemo(() => monthGrid(month), [month])

  usePageHeader('캘린더')

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 640px)')
    const preferListView = (event) => { if (event.matches) setView('list') }
    mobileQuery.addEventListener('change', preferListView)
    return () => mobileQuery.removeEventListener('change', preferListView)
  }, [])

  const loadEvents = useCallback(async () => {
    if (!accessToken) return
    setLoading(true)
    setError('')
    try {
      const response = await getCalendarEvents(accessToken, grid.start.toISOString(), grid.end.toISOString())
      setEvents(response.items)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [accessToken, grid.start.getTime(), grid.end.getTime()])

  useEffect(() => { loadEvents() }, [loadEvents])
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

  const eventsByDate = useMemo(() => events.reduce((groups, event) => {
    const key = dateKey(event.start_at)
    groups[key] = [...(groups[key] || []), event]
    return groups
  }, {}), [events])
  const monthEventGroups = useMemo(() => {
    const monthStart = new Date(month.getFullYear(), month.getMonth(), 1)
    const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 1)
    return events
      .filter((event) => {
        const date = new Date(event.start_at)
        return date >= monthStart && date < monthEnd
      })
      .sort((left, right) => new Date(left.start_at) - new Date(right.start_at))
      .reduce((groups, event) => {
        const key = dateKey(event.start_at)
        groups[key] = [...(groups[key] || []), event]
        return groups
      }, {})
  }, [events, month])

  function moveMonth(amount) {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1))
  }

  function openCreate(date = new Date()) {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 9, 0)
    setEditingId(null)
    setForm({ ...emptyForm, start_at: toLocalDateTime(start) })
    setFormError('')
    setFormOpen(true)
  }

  function openEdit(event) {
    setSelectedEvent(null)
    setEditingId(event.source_id)
    setForm({
      title: event.title, description: event.description || '', start_at: toLocalDateTime(event.start_at),
      end_at: toLocalDateTime(event.end_at), is_all_day: event.is_all_day,
      job_id: event.job_id || '', application_id: event.application_id || '',
    })
    setFormError('')
    setFormOpen(true)
  }

  function updateForm(event) {
    const { name, value, type, checked } = event.target
    setForm((current) => {
      if (name === 'application_id') {
        const selected = applications.find((item) => item.id === value)
        return { ...current, application_id: value, job_id: selected?.job_id || current.job_id }
      }
      if (name === 'job_id' && value !== current.job_id) {
        return { ...current, job_id: value, application_id: '' }
      }
      return { ...current, [name]: type === 'checkbox' ? checked : value }
    })
  }

  async function saveEvent(event) {
    event.preventDefault()
    setFormError('')
    if (!form.title.trim() || !form.start_at) {
      setFormError('제목과 시작 일시를 입력해주세요.')
      return
    }
    const payload = {
      title: form.title.trim(), description: form.description.trim() || null,
      start_at: new Date(form.start_at).toISOString(),
      end_at: form.end_at ? new Date(form.end_at).toISOString() : null,
      is_all_day: form.is_all_day,
      job_id: form.job_id || null, application_id: form.application_id || null,
    }
    setSaving(true)
    try {
      if (editingId) await updatePersonalEvent(accessToken, editingId, payload)
      else await createPersonalEvent(accessToken, payload)
      setFormOpen(false)
      await loadEvents()
    } catch (requestError) {
      setFormError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  async function removeEvent() {
    setDeleting(true)
    try {
      await deletePersonalEvent(accessToken, selectedEvent.source_id)
      setSelectedEvent(null)
      await loadEvents()
    } catch (requestError) {
      setError(requestError.message)
      setSelectedEvent(null)
    } finally {
      setDeleting(false)
    }
  }

  function chooseEvent(event) {
    setSelectedEvent(event)
  }

  function followEvent(event) {
    if (event.route) navigate(event.route)
  }

  const today = dateKey(new Date())
  const monthTitle = new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long' }).format(month)

  return (
    <section className="calendar-page">
      <Card className="calendar-card">
        <div className="calendar-toolbar">
          <div className="calendar-navigation"><div className="calendar-period-navigation"><Button variant="secondary" onClick={() => moveMonth(-1)} aria-label="이전 달">‹</Button><Button variant="secondary" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>오늘</Button><Button variant="secondary" onClick={() => moveMonth(1)} aria-label="다음 달">›</Button></div><div className="segmented-control calendar-view-switch"><button type="button" className={view === 'month' ? 'active' : ''} onClick={() => setView('month')}>월간</button><button type="button" className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}>목록</button></div></div>
          <h2>{monthTitle}</h2>
          <div className="calendar-toolbar-right"><div className="calendar-legend">{Object.entries(sourceLabels).map(([source, label]) => <span key={source}><i className={`calendar-dot calendar-dot--${source}`} />{label}</span>)}</div><Button onClick={() => openCreate()}>+ 일정 등록</Button></div>
        </div>
        {loading ? <LoadingState message="일정을 불러오는 중입니다." /> : error ? <ErrorState message={error} action={<Button onClick={loadEvents}>다시 시도</Button>} /> : (
          view === 'month' ? <div className="calendar-grid">
            {weekDays.map((day, index) => <div className={`calendar-weekday calendar-weekday--${index}`} key={day}>{day}</div>)}
            {grid.days.map((day) => {
              const key = dateKey(day)
              const dayEvents = eventsByDate[key] || []
              const outside = day.getMonth() !== month.getMonth()
              return <div className={`calendar-day ${outside ? 'calendar-day--outside' : ''} ${key === today ? 'calendar-day--today' : ''}`} key={key} onDoubleClick={() => openCreate(day)}>
                <button type="button" className="calendar-day-number" onClick={() => openCreate(day)} aria-label={`${key} 일정 추가`}>{day.getDate()}</button>
                <div className="calendar-day-events">{dayEvents.slice(0, 2).map((event) => { const status = eventStatus(event); return <button type="button" className={`calendar-event calendar-event--${event.source_type} calendar-event--${status} ${event.interview_status === 'cancelled' ? 'calendar-interview--cancelled' : ''}`} key={event.id} onClick={() => chooseEvent(event)} title={`${statusLabels[status]} · ${event.title}`}>{!event.is_all_day && <time>{new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit' }).format(new Date(event.start_at))}</time>}<span>{event.title}</span></button> })}{dayEvents.length > 2 && <button type="button" className="calendar-more" onClick={() => setExpandedDay({ date: day, events: dayEvents })}>+{dayEvents.length - 2}개 더보기</button>}</div>
              </div>
            })}
          </div> : <div className="calendar-agenda">{Object.keys(monthEventGroups).length === 0 ? <div className="calendar-agenda-empty">이 달에 등록된 일정이 없습니다.</div> : Object.entries(monthEventGroups).map(([key, dayEvents]) => <section className="calendar-agenda-day" key={key}><div className="calendar-agenda-date"><strong>{new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(new Date(`${key}T00:00:00`))}</strong><span>{new Intl.DateTimeFormat('ko-KR', { weekday: 'short' }).format(new Date(`${key}T00:00:00`))}</span></div><div className="calendar-agenda-events">{dayEvents.map((event) => { const status = eventStatus(event); return <button type="button" className={`calendar-agenda-event calendar-agenda-event--${event.source_type} calendar-agenda-event--${status} ${event.interview_status === 'cancelled' ? 'calendar-interview--cancelled' : ''}`} key={event.id} onClick={() => chooseEvent(event)}><time>{event.is_all_day ? '종일' : new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit' }).format(new Date(event.start_at))}</time><div><strong>{event.title}</strong><span>{sourceLabels[event.source_type]}</span></div><em className={`calendar-status calendar-status--${status}`}>{statusLabels[status]}</em></button> })}</div></section>)}</div>
        )}
      </Card>

      <Modal isOpen={Boolean(expandedDay)} title={expandedDay ? `${new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(expandedDay.date)} 일정` : '일정'} onClose={() => setExpandedDay(null)}>
        <div className="calendar-expanded-list">{expandedDay?.events.map((event) => <button type="button" className={`calendar-expanded-event calendar-expanded-event--${event.source_type} ${event.interview_status === 'cancelled' ? 'calendar-interview--cancelled' : ''}`} key={event.id} onClick={() => { setExpandedDay(null); chooseEvent(event) }}><span>{sourceLabels[event.source_type]}</span><strong>{event.title}</strong><time>{event.is_all_day ? '종일' : new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit' }).format(new Date(event.start_at))}</time></button>)}</div>
      </Modal>

      <Modal isOpen={Boolean(selectedEvent)} title={sourceLabels[selectedEvent?.source_type] || '일정 상세'} onClose={() => !deleting && setSelectedEvent(null)}>
        {selectedEvent && <div className="calendar-detail"><span className={`calendar-source calendar-source--${selectedEvent.source_type}`}>{sourceLabels[selectedEvent.source_type]}</span><h3>{selectedEvent.title}</h3>{selectedEvent.description && <p>{selectedEvent.description}</p>}<dl><div><dt>시작</dt><dd>{new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', ...(!selectedEvent.is_all_day && { timeStyle: 'short' }) }).format(new Date(selectedEvent.start_at))}</dd></div>{selectedEvent.end_at && <div><dt>종료</dt><dd>{new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', ...(!selectedEvent.is_all_day && { timeStyle: 'short' }) }).format(new Date(selectedEvent.end_at))}</dd></div>}</dl><div className="modal-actions">{selectedEvent.source_type === 'personal' ? <>{selectedEvent.route && <Button variant="secondary" onClick={() => followEvent(selectedEvent)}>연결 항목 보기</Button>}<Button variant="danger" disabled={deleting} onClick={removeEvent}>{deleting ? '삭제 중...' : '삭제'}</Button><Button onClick={() => openEdit(selectedEvent)}>수정</Button></> : <Button onClick={() => followEvent(selectedEvent)}>원본 보기</Button>}</div></div>}
      </Modal>

      <Modal isOpen={formOpen} title={editingId ? '일정 수정' : '일정 등록'} className="modal--wide" onClose={() => !saving && setFormOpen(false)}>
        <form className="job-form" onSubmit={saveEvent}><Input id="calendar-title" name="title" label="제목 *" value={form.title} onChange={updateForm} required /><label className="field" htmlFor="calendar-description"><span className="field__label">설명</span><textarea id="calendar-description" name="description" className="input textarea" value={form.description} onChange={updateForm} /></label><div className="form-grid form-grid--two"><Input id="calendar-start" name="start_at" label="시작 일시 *" type="datetime-local" value={form.start_at} onChange={updateForm} required /><Input id="calendar-end" name="end_at" label="종료 일시" type="datetime-local" value={form.end_at} onChange={updateForm} /></div><div className="form-grid form-grid--two"><Select id="calendar-job" name="job_id" label="연결 공고" options={[{value:'',label:'연결 안 함'},...jobs.map((job)=>({value:job.id,label:`${job.company_name} · ${job.position}`}))]} value={form.job_id} onChange={(value)=>setForm((current)=>({...current,job_id:value,application_id:value===current.job_id?current.application_id:''}))}/><Select id="calendar-application" name="application_id" label="연결 지원 기록" options={[{value:'',label:'연결 안 함'},...applications.map((item)=>({value:item.id,label:`${item.company_name} · ${item.position}`}))]} value={form.application_id} onChange={(value)=>setForm((current)=>{const selected=applications.find((item)=>item.id===value);return {...current,application_id:value,job_id:selected?.job_id||current.job_id}})}/></div><label className="checkbox-field"><input type="checkbox" name="is_all_day" checked={form.is_all_day} onChange={updateForm} /> 종일 일정</label>{formError && <p className="form-error">{formError}</p>}<div className="modal-actions"><Button type="button" variant="secondary" disabled={saving} onClick={() => setFormOpen(false)}>취소</Button><Button type="submit" disabled={saving}>{saving ? '저장 중...' : '저장'}</Button></div></form>
      </Modal>
    </section>
  )
}

export default CalendarPage
