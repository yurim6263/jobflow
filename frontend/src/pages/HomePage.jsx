// 오늘의 우선 행동과 취업 준비 흐름을 한눈에 보여주는 Dashboard입니다.

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import PersonalEventFormModal, { emptyPersonalEventForm, localDateTime } from '../components/calendar/PersonalEventFormModal.jsx'
import { TodoFormModal, emptyTodoForm } from '../components/todos/TodoWidgets.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import { ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { documentStatusLabels, documentStatusTones, documentTypeLabels } from '../data/documentOptions.js'
import { interviewStageLabels } from '../data/interviewOptions.js'
import { createPersonalEvent, createTodo, getApplications, getDashboardSummary, getJobs } from '../services/api.js'
import { queryKeys } from '../services/queryClient.js'
import { deadlineMeta } from '../utils/deadline.js'

const stageLabels = { preparing: '지원 준비', applied: '지원 완료', screening: '서류 심사', interview: '면접', completed: '최종 결과' }
const sourceLabels = { job: '공고 마감', application: '지원 일정', todo: '할 일', personal: '개인 일정', interview: '면접 일정' }

function formatDateTime(value) {
  return new Intl.DateTimeFormat('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
}

function dayLabel(value) {
  const meta = deadlineMeta(value)
  if (meta.days === 0) return 'D-Day'
  return meta.days > 0 ? `D-${meta.days}` : `D+${Math.abs(meta.days)}`
}

function DashboardMore({ total, shown, to }) {
  const remaining = Math.max((total || 0) - shown, 0)
  if (!remaining) return null
  return <Link className="dashboard-more" to={to}>+ {remaining}개 더보기</Link>
}

function HomePage() {
  const { session, profile, user } = useAuth()
  const token = session?.access_token
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [todoOpen, setTodoOpen] = useState(false)
  const [todoForm, setTodoForm] = useState(emptyTodoForm)
  const [todoError, setTodoError] = useState('')
  const [todoSaving, setTodoSaving] = useState(false)
  const [eventOpen, setEventOpen] = useState(false)
  const [eventForm, setEventForm] = useState(emptyPersonalEventForm)
  const [eventError, setEventError] = useState('')
  const [eventSaving, setEventSaving] = useState(false)
  usePageHeader('홈')

  const dashboardQuery = useQuery({ queryKey: queryKeys.dashboard(user?.id), queryFn: () => getDashboardSummary(token), enabled: Boolean(token && user?.id) })
  const referencesQuery = useQuery({
    queryKey: queryKeys.jobApplicationReferences(user?.id),
    queryFn: async () => {
      const [jobsResponse, applicationsResponse] = await Promise.all([getJobs(token, { limit: 100, offset: 0 }), getApplications(token, { limit: 100, offset: 0 })])
      return { jobs: jobsResponse.items, applications: applicationsResponse.items }
    },
    enabled: Boolean(token && user?.id && (todoOpen || eventOpen)),
  })
  const data = dashboardQuery.data
  const loading = dashboardQuery.isPending
  const error = dashboardQuery.error?.message || ''
  const jobs = referencesQuery.data?.jobs ?? []
  const applications = referencesQuery.data?.applications ?? []

  async function refreshUserData() {
    await queryClient.invalidateQueries({ queryKey: ['user-data', user?.id] })
  }

  async function submitTodo(event) {
    event.preventDefault()
    setTodoError('')
    if (!todoForm.title.trim()) return setTodoError('할 일 제목을 입력해주세요.')
    setTodoSaving(true)
    try {
      await createTodo(token, { title: todoForm.title.trim(), description: todoForm.description.trim() || null, priority: todoForm.priority, due_at: todoForm.due_at ? new Date(todoForm.due_at).toISOString() : null, job_id: todoForm.job_id || null, application_id: todoForm.application_id || null })
      setTodoOpen(false)
      setTodoForm(emptyTodoForm)
      await refreshUserData()
    } catch (requestError) { setTodoError(requestError.message) } finally { setTodoSaving(false) }
  }

  async function submitEvent(event) {
    event.preventDefault()
    setEventError('')
    if (!eventForm.title.trim() || !eventForm.start_at) return setEventError('제목과 시작 일시를 입력해주세요.')
    setEventSaving(true)
    try {
      await createPersonalEvent(token, { title: eventForm.title.trim(), description: eventForm.description.trim() || null, start_at: new Date(eventForm.start_at).toISOString(), end_at: eventForm.end_at ? new Date(eventForm.end_at).toISOString() : null, is_all_day: eventForm.is_all_day, job_id: eventForm.job_id || null, application_id: eventForm.application_id || null })
      setEventOpen(false)
      setEventForm(emptyPersonalEventForm)
      await refreshUserData()
    } catch (requestError) { setEventError(requestError.message) } finally { setEventSaving(false) }
  }

  if (loading) return <Card><LoadingState message="홈을 불러오는 중입니다." /></Card>
  if (error && !data) return <Card><ErrorState message={error} action={<Button onClick={() => dashboardQuery.refetch()}>다시 시도</Button>} /></Card>

  const nickname = profile?.display_name || user?.user_metadata?.display_name || user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email
  const nextInterviews = data.next_interviews ?? (data.next_interview ? [data.next_interview] : [])
  const writingDocuments = data.writing_documents ?? data.recent_documents.filter((document) => document.status !== 'completed')

  return <section className="dashboard">
    <div className="dashboard-welcome">
      <div><h1>{nickname} 님의 취업 준비 현황</h1><p>공고부터 문서와 면접까지, 지원별 준비 과정을 하나의 흐름으로 관리하세요.</p></div>
      <div className="dashboard-quick-actions"><Button variant="secondary" onClick={() => { setTodoError(''); setTodoOpen(true) }}>+ 할 일</Button><Button variant="secondary" onClick={() => { setEventError(''); setEventForm({ ...emptyPersonalEventForm, start_at: localDateTime(new Date()) }); setEventOpen(true) }}>+ 일정</Button></div>
    </div>
    {error && <p className="form-error">{error}</p>}

    <div className="dashboard-focus-grid">
      <Card className="dashboard-focus-card dashboard-schedule-card" title="예정 일정" action={<Link className="text-link" to="/calendar">캘린더 보기</Link>}>
        {data.upcoming_events.length === 0 ? <p className="dashboard-focus-empty">7일 이내 예정된 일정이 없습니다.</p> : <div className="dashboard-list">{data.upcoming_events.slice(0, 3).map((event) => <button type="button" className="dashboard-event" key={event.id} onClick={() => navigate(event.route || '/calendar')}><i className={`calendar-dot calendar-dot--${event.source_type}`} /><div><strong>{event.title}</strong><span>{formatDateTime(event.start_at)} · {sourceLabels[event.source_type]}</span></div></button>)}</div>}
        <DashboardMore total={data.list_counts?.upcoming_events} shown={Math.min(data.upcoming_events.length, 3)} to="/calendar" />
      </Card>

      <Card className="dashboard-focus-card dashboard-deadline-card" title="마감 임박 공고" action={<Link className="text-link" to="/jobs">전체 보기</Link>}>
        {data.urgent_jobs.length === 0 ? <p className="dashboard-focus-empty">마감일이 예정된 공고가 없습니다.</p> : <div className="dashboard-focus-list">{data.urgent_jobs.map((job) => { const meta = deadlineMeta(job.deadline); const tone = meta.days <= 7 ? 'overdue' : meta.days <= 14 ? 'today' : 'safe'; const route = job.application_id ? `/applications/${job.application_id}` : `/jobs/${job.id}`; return <Link className={`dashboard-focus-row dashboard-focus-row--${tone}`} to={route} key={job.id}><span className="dashboard-dday">[{dayLabel(job.deadline)}]</span><strong>{job.company_name} · {job.position}</strong></Link> })}</div>}
      </Card>

      <Card className="dashboard-focus-card dashboard-next-interview" title="다음 면접" action={<Link className="text-link" to="/interview">면접 보기</Link>}>
        {nextInterviews.length ? <div className="dashboard-interview-list">{nextInterviews.map((interview) => <Link className="dashboard-interview-row" to={`/applications/${interview.application_id}`} key={interview.id}><strong>{dayLabel(interview.interview_at)}</strong><span><b>{interview.application?.company_name || '연결된 회사'} · {interview.application?.position || '직무 정보 없음'}</b><small>{formatDateTime(interview.interview_at)} · {interviewStageLabels[interview.stage]}</small></span></Link>)}</div> : <p className="dashboard-focus-empty">예정된 면접이 없습니다.</p>}
      </Card>
    </div>

    <div className="dashboard-grid">
      <Card className="dashboard-content-card" title="지원 관리" action={<Link className="text-link" to="/applications">지원 관리 보기</Link>}>
        <div className="dashboard-stages">{Object.entries(stageLabels).map(([stage, label]) => <div key={stage}><span>{label}</span><strong>{data.application_stage_counts[stage] || 0}</strong></div>)}</div>
        {data.recent_applications.length > 0 && <div className="dashboard-recent">{data.recent_applications.slice(0, 1).map((application) => <Link to={`/applications/${application.id}`} key={application.id}><strong>{application.company_name}</strong><span>{application.position} · {stageLabels[application.current_stage]}</span></Link>)}</div>}
      </Card>

      <Card className="dashboard-content-card" title="작성 중인 문서" action={<Link className="text-link" to="/documents">문서 관리</Link>}>
        {writingDocuments.length === 0 ? <p className="dashboard-empty">작성 중인 문서가 없습니다.</p> : <div className="dashboard-recent">{writingDocuments.slice(0, 3).map((document) => <Link to={`/documents/${document.id}`} key={document.id}><div><strong>{document.title}</strong><Badge tone={documentStatusTones[document.status]}>{documentStatusLabels[document.status]}</Badge></div><span>{documentTypeLabels[document.document_type]} · {new Date(document.updated_at).toLocaleDateString('ko-KR')} 수정</span></Link>)}</div>}
      </Card>
    </div>

    <TodoFormModal open={todoOpen} editing={null} form={todoForm} setForm={setTodoForm} jobs={jobs} applications={applications} saving={todoSaving} error={todoError} onClose={() => setTodoOpen(false)} onSubmit={submitTodo} />
    <PersonalEventFormModal open={eventOpen} editing={false} form={eventForm} setForm={setEventForm} jobs={jobs} applications={applications} saving={eventSaving} error={eventError} onClose={() => setEventOpen(false)} onSubmit={submitEvent} />
  </section>
}

export default HomePage
