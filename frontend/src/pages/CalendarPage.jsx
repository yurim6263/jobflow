// 공고, 지원, Todo, 등록 일정을 월간 달력과 목록으로 보여줍니다.

import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PersonalEventFormModal, { emptyPersonalEventForm, localDateTime } from '../components/calendar/PersonalEventFormModal.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Modal from '../components/ui/Modal.jsx'
import { ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { createPersonalEvent, deletePersonalEvent, getApplications, getCalendarEvents, getJobs, updatePersonalEvent } from '../services/api.js'
import { queryKeys } from '../services/queryClient.js'

const weekDays = ['일', '월', '화', '수', '목', '금', '토']
const sourceLabels = { job: '공고 마감', application: '지원 일정', todo: '할 일', personal: '등록 일정', interview: '면접 일정' }
const statusLabels = { past: '지난 일정', today: '오늘', imminent: '임박', upcoming: '예정' }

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
  const { session, user } = useAuth()
  const accessToken = session?.access_token
  const navigate = useNavigate()
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyPersonalEventForm)
  const [formError, setFormError] = useState('')
  const [actionError, setActionError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [expandedDay, setExpandedDay] = useState(null)
  const [view, setView] = useState(() => window.matchMedia('(max-width: 640px)').matches ? 'list' : 'month')
  const [listScrollRequest, setListScrollRequest] = useState(1)
  const agendaRef = useRef(null)
  const [visibleSources, setVisibleSources] = useState(() => new Set(Object.keys(sourceLabels)))
  const grid = useMemo(() => monthGrid(month), [month])

  usePageHeader('캘린더')

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 640px)')
    const preferListView = (event) => { if (event.matches) setView('list') }
    mobileQuery.addEventListener('change', preferListView)
    return () => mobileQuery.removeEventListener('change', preferListView)
  }, [])

  const gridStart = grid.start.toISOString()
  const gridEnd = grid.end.toISOString()
  const eventsQuery = useQuery({
    queryKey: queryKeys.calendar(user?.id, gridStart, gridEnd),
    queryFn: () => getCalendarEvents(accessToken, gridStart, gridEnd),
    enabled: Boolean(accessToken && user?.id),
    placeholderData: (previousData) => previousData,
  })
  const referencesQuery = useQuery({
    queryKey: queryKeys.jobApplicationReferences(user?.id),
    queryFn: async () => {
      const [jobsResponse, applicationsResponse] = await Promise.all([
        getJobs(accessToken, { limit: 100, offset: 0 }),
        getApplications(accessToken, { limit: 100, offset: 0 }),
      ])
      return { jobs: jobsResponse.items, applications: applicationsResponse.items }
    },
    enabled: Boolean(accessToken && user?.id),
  })
  const events = eventsQuery.data?.items ?? []
  const jobs = referencesQuery.data?.jobs ?? []
  const applications = referencesQuery.data?.applications ?? []
  const loading = eventsQuery.isPending
  const error = actionError || eventsQuery.error?.message || ''

  const visibleEvents = useMemo(() => events.filter((event) => visibleSources.has(event.source_type)), [events, visibleSources])
  const eventsByDate = useMemo(() => visibleEvents.reduce((groups, event) => {
    const key = dateKey(event.start_at)
    groups[key] = [...(groups[key] || []), event]
    return groups
  }, {}), [visibleEvents])
  const monthEventGroups = useMemo(() => {
    const monthStart = new Date(month.getFullYear(), month.getMonth(), 1)
    const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 1)
    return visibleEvents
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
  }, [visibleEvents, month])

  useEffect(() => {
    if (view !== 'list' || loading || !agendaRef.current) return
    const keys = Object.keys(monthEventGroups)
    if (!keys.length) return
    const now = new Date()
    const currentMonth = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth()
    const targetKey = currentMonth ? keys.find((key) => key >= dateKey(now)) || keys[0] : keys[0]
    requestAnimationFrame(() => agendaRef.current?.querySelector(`[data-agenda-date="${targetKey}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }, [view, loading, month, listScrollRequest, eventsQuery.dataUpdatedAt])

  function toggleSource(source) {
    setVisibleSources((current) => {
      const next = new Set(current)
      if (next.has(source)) next.delete(source)
      else next.add(source)
      return next
    })
  }

  function toggleAllSources() {
    setVisibleSources((current) => current.size === Object.keys(sourceLabels).length
      ? new Set()
      : new Set(Object.keys(sourceLabels)))
  }

  function moveMonth(amount) {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1))
  }

  function openCreate(date = new Date()) {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 9, 0)
    setEditingId(null)
    setForm({ ...emptyPersonalEventForm, start_at: localDateTime(start) })
    setFormError('')
    setFormOpen(true)
  }

  function openEdit(event) {
    setSelectedEvent(null)
    setEditingId(event.source_id)
    setForm({
      title: event.title, description: event.description || '', start_at: localDateTime(event.start_at),
      end_at: localDateTime(event.end_at), is_all_day: event.is_all_day,
      job_id: event.job_id || '', application_id: event.application_id || '',
    })
    setFormError('')
    setFormOpen(true)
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
      await eventsQuery.refetch()
    } catch (requestError) {
      setFormError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  async function removeEvent() {
    setDeleting(true)
    setActionError('')
    try {
      await deletePersonalEvent(accessToken, selectedEvent.source_id)
      setSelectedEvent(null)
      await eventsQuery.refetch()
    } catch (requestError) {
      setActionError(requestError.message)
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
          <div className="calendar-navigation"><div className="calendar-period-navigation"><Button variant="secondary" onClick={() => moveMonth(-1)} aria-label="이전 달">‹</Button><Button variant="secondary" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>오늘</Button><Button variant="secondary" onClick={() => moveMonth(1)} aria-label="다음 달">›</Button></div></div>
          <h2>{monthTitle}</h2>
          <div className="calendar-toolbar-right"><div className="segmented-control calendar-view-switch"><button type="button" className={view === 'month' ? 'active' : ''} onClick={() => setView('month')}>월간</button><button type="button" className={view === 'list' ? 'active' : ''} onClick={() => { setView('list'); setListScrollRequest((value) => value + 1) }}>목록</button></div><Button onClick={() => openCreate()}>+ 일정 등록</Button></div>
        </div>
        <div className="calendar-filter-row"><span>일정 유형</span><div className="calendar-legend" aria-label="일정 유형 필터"><button type="button" className={`calendar-filter calendar-filter--all ${visibleSources.size === Object.keys(sourceLabels).length ? 'is-selected' : ''}`} aria-pressed={visibleSources.size === Object.keys(sourceLabels).length} onClick={toggleAllSources}>전체</button>{Object.entries(sourceLabels).map(([source, label]) => { const selected = visibleSources.has(source); return <button type="button" className={`calendar-filter calendar-filter--${source} ${selected ? 'is-selected' : ''}`} aria-pressed={selected} key={source} onClick={() => toggleSource(source)}><i className={`calendar-dot calendar-dot--${source}`} />{label}</button> })}</div></div>
        {loading ? <LoadingState message="일정을 불러오는 중입니다." /> : error ? <ErrorState message={error} action={<Button onClick={() => eventsQuery.refetch()}>다시 시도</Button>} /> : (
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
          </div> : <div className="calendar-agenda" ref={agendaRef}>{Object.keys(monthEventGroups).length === 0 ? <div className="calendar-agenda-empty">이 달에 등록된 일정이 없습니다.</div> : Object.entries(monthEventGroups).map(([key, dayEvents]) => <section className="calendar-agenda-day" data-agenda-date={key} key={key}><div className="calendar-agenda-date"><strong>{new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(new Date(`${key}T00:00:00`))}</strong><span>{new Intl.DateTimeFormat('ko-KR', { weekday: 'short' }).format(new Date(`${key}T00:00:00`))}</span></div><div className="calendar-agenda-events">{dayEvents.map((event) => { const status = eventStatus(event); return <button type="button" className={`calendar-agenda-event calendar-agenda-event--${event.source_type} calendar-agenda-event--${status} ${event.interview_status === 'cancelled' ? 'calendar-interview--cancelled' : ''}`} key={event.id} onClick={() => chooseEvent(event)}><time>{event.is_all_day ? '종일' : new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit' }).format(new Date(event.start_at))}</time><div><strong>{event.title}</strong><span>{sourceLabels[event.source_type]}</span></div><em className={`calendar-status calendar-status--${status}`}>{statusLabels[status]}</em></button> })}</div></section>)}</div>
        )}
      </Card>

      <Modal isOpen={Boolean(expandedDay)} title={expandedDay ? `${new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(expandedDay.date)} 일정` : '일정'} onClose={() => setExpandedDay(null)}>
        <div className="calendar-expanded-list">{expandedDay?.events.map((event) => <button type="button" className={`calendar-expanded-event calendar-expanded-event--${event.source_type} ${event.interview_status === 'cancelled' ? 'calendar-interview--cancelled' : ''}`} key={event.id} onClick={() => { setExpandedDay(null); chooseEvent(event) }}><span>{sourceLabels[event.source_type]}</span><strong>{event.title}</strong><time>{event.is_all_day ? '종일' : new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit' }).format(new Date(event.start_at))}</time></button>)}</div>
      </Modal>

      <Modal isOpen={Boolean(selectedEvent)} title={sourceLabels[selectedEvent?.source_type] || '일정 상세'} onClose={() => !deleting && setSelectedEvent(null)}>
        {selectedEvent && <div className="calendar-detail"><span className={`calendar-source calendar-source--${selectedEvent.source_type}`}>{sourceLabels[selectedEvent.source_type]}</span><h3>{selectedEvent.title}</h3>{selectedEvent.description && <p>{selectedEvent.description}</p>}<dl><div><dt>시작</dt><dd>{new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', ...(!selectedEvent.is_all_day && { timeStyle: 'short' }) }).format(new Date(selectedEvent.start_at))}</dd></div>{selectedEvent.end_at && <div><dt>종료</dt><dd>{new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', ...(!selectedEvent.is_all_day && { timeStyle: 'short' }) }).format(new Date(selectedEvent.end_at))}</dd></div>}</dl><div className="modal-actions">{selectedEvent.source_type === 'personal' ? <>{selectedEvent.route && <Button variant="secondary" onClick={() => followEvent(selectedEvent)}>연결 항목 보기</Button>}<Button variant="danger" disabled={deleting} onClick={removeEvent}>{deleting ? '삭제 중...' : '삭제'}</Button><Button onClick={() => openEdit(selectedEvent)}>수정</Button></> : <Button onClick={() => followEvent(selectedEvent)}>원본 보기</Button>}</div></div>}
      </Modal>

      <PersonalEventFormModal open={formOpen} editing={Boolean(editingId)} form={form} setForm={setForm} jobs={jobs} applications={applications} saving={saving} error={formError} onClose={() => setFormOpen(false)} onSubmit={saveEvent} />
    </section>
  )
}

export default CalendarPage
