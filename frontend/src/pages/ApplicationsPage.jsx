// 지원 기록 목록을 검색·필터링하고 새 지원 기록을 등록합니다.

import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import Select from '../components/ui/Select.jsx'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { applicationResultMeta, applicationResults, applicationStageMeta, applicationStages } from '../data/applicationOptions.js'
import { createApplication, getApplications } from '../services/api.js'
import { queryKeys } from '../services/queryClient.js'
import { deadlineMeta, formatDeadline } from '../utils/deadline.js'

const PAGE_SIZE = 10

function ApplicationsPage() {
  const { session, user } = useAuth()
  const accessToken = session?.access_token
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState('')
  const [resultFilter, setResultFilter] = useState('')
  const [sortOption, setSortOption] = useState('priority:asc')
  const [page, setPage] = useState(1)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [companyName, setCompanyName] = useState('')
  const [position, setPosition] = useState('')
  const [stage, setStage] = useState('preparing')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  usePageHeader('지원 관리')

  const [sort, order] = sortOption.split(':')
  const queryParams = useMemo(() => ({ search, current_stage: stageFilter, result: resultFilter, sort, order, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }), [search, stageFilter, resultFilter, sort, order, page])
  const applicationsQuery = useQuery({ queryKey: queryKeys.applications(user?.id, queryParams), queryFn: () => getApplications(accessToken, queryParams), enabled: Boolean(accessToken && user?.id), placeholderData: (previousData) => previousData })
  const applications = applicationsQuery.data?.items ?? []
  const total = applicationsQuery.data?.total ?? 0
  const loading = applicationsQuery.isPending
  const error = applicationsQuery.error?.message || ''
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  useEffect(() => { setPage(1) }, [search, stageFilter, resultFilter, sortOption])

  async function handleCreate(event) {
    event.preventDefault()
    setFormError('')
    if (!companyName.trim() || !position.trim()) {
      setFormError('회사명과 직무명은 필수입니다.')
      return
    }
    setSubmitting(true)
    try {
      await createApplication(accessToken, {
        company_name: companyName.trim(), position: position.trim(), current_stage: stage,
        result: 'pending', notes: notes.trim() || null,
      })
      setCompanyName('')
      setPosition('')
      setStage('preparing')
      setNotes('')
      setIsCreateOpen(false)
      setPage(1)
    } catch (requestError) {
      setFormError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="applications-page">
      <Card className="jobs-toolbar">
        <form className="jobs-search" onSubmit={(event) => { event.preventDefault(); setSearch(searchInput.trim()) }}>
          <input className="input" type="search" placeholder="회사명 또는 직무명 검색" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
          <Button type="submit" variant="secondary">검색</Button>
        </form>
        <div className="jobs-filters jobs-filters--start">
          <Select ariaLabel="전형 단계" options={[{ value: '', label: '전체 단계' }, ...applicationStages.map(([value, label]) => ({ value, label }))]} value={stageFilter} onChange={setStageFilter} placeholder="전체 단계" />
          <Select ariaLabel="최종 결과" options={[{ value: '', label: '전체 결과' }, ...applicationResults.map(([value, label]) => ({ value, label }))]} value={resultFilter} onChange={setResultFilter} placeholder="전체 결과" />
          <Select ariaLabel="지원 기록 정렬" options={[{ value: 'priority:asc', label: '우선 확인순' }, { value: 'deadline:asc', label: '마감 임박순' }, { value: 'applied_at:desc', label: '지원일 최신순' }, { value: 'updated_at:desc', label: '최근 수정순' }]} value={sortOption} onChange={setSortOption} />
        </div>
      </Card>
      <div className="list-heading"><span>{total ? `총 ${total}개의 지원 기록` : '등록된 지원 기록이 없습니다.'}</span><Button onClick={() => setIsCreateOpen(true)}>+ 지원 기록</Button></div>
      {loading ? <Card><LoadingState message="지원 기록을 불러오는 중입니다." /></Card> :
        error ? <Card><ErrorState message={error} action={<Button onClick={() => applicationsQuery.refetch()}>다시 시도</Button>} /></Card> :
          applications.length === 0 ? <Card><EmptyState title={search || stageFilter || resultFilter ? '조건에 맞는 지원 기록이 없습니다.' : '아직 지원 기록이 없습니다.'} description="관심 공고에서 지원 준비로 변경하거나 직접 지원 기록을 등록해보세요." action={<Button onClick={() => setIsCreateOpen(true)}>지원 기록 등록</Button>} /></Card> :
            <div className="applications-list">{applications.map((application) => {
              const stageInfo = applicationStageMeta[application.current_stage]
              const resultInfo = applicationResultMeta[application.result]
              const deadline = application.current_stage === 'preparing' && application.job_deadline ? deadlineMeta(application.job_deadline) : null
              const dateLabel = application.current_stage === 'completed' ? '결과일' : application.applied_at ? '지원일' : '준비 시작'
              const dateValue = application.current_stage === 'completed' ? application.completed_at : application.applied_at || application.started_at
              const waitingDays = application.applied_at && !['preparing', 'completed'].includes(application.current_stage) ? Math.max(0, Math.floor((Date.now() - new Date(application.applied_at).getTime()) / 86400000)) : null
              return <Link className="application-card-link" to={`/applications/${application.id}`} key={application.id}><article className="card application-card"><div className="application-card__identity"><p className="job-card__company">{application.company_name}</p><h2>{application.position}</h2><div className="job-card__badges"><Badge tone={stageInfo.tone}>{stageInfo.label}</Badge>{application.result !== 'pending' && <Badge tone={resultInfo.tone}>{resultInfo.label}</Badge>}{application.job_id && <Badge>관심 공고 연결</Badge>}</div></div><div className="application-card__execution"><div><span>준비도 {application.readiness?.score ?? 0}%</span><i><b style={{ width: `${application.readiness?.score ?? 0}%` }} /></i></div><strong>{application.next_action?.label ?? '지원 기록 확인'}</strong><small>{application.next_action?.description}</small></div><div className={`application-card__date ${deadline ? `application-card__date--${deadline.level}` : ''}`}><span>{deadline ? '모집 마감' : waitingDays != null ? '결과 대기' : dateLabel}</span><strong>{deadline ? deadline.label : waitingDays != null ? `지원 후 ${waitingDays}일` : dateValue?.slice(0, 10)}</strong>{deadline && <small>{formatDeadline(application.job_deadline, { year: 'numeric', month: 'numeric', day: 'numeric' })}</small>}</div></article></Link>
            })}</div>}
      {!loading && !error && totalPages > 1 && <nav className="pagination"><Button variant="secondary" disabled={page === 1} onClick={() => setPage((value) => value - 1)}>이전</Button><span>{page} / {totalPages}</span><Button variant="secondary" disabled={page === totalPages} onClick={() => setPage((value) => value + 1)}>다음</Button></nav>}

      <Modal isOpen={isCreateOpen} title="지원 기록 직접 등록" onClose={() => !submitting && setIsCreateOpen(false)}>
        <form className="job-form" onSubmit={handleCreate}>
          <Input id="application-company" label="회사명 *" value={companyName} onChange={(event) => setCompanyName(event.target.value)} required />
          <Input id="application-position" label="직무명 *" value={position} onChange={(event) => setPosition(event.target.value)} required />
          <Select id="application-stage" label="현재 단계" options={[{ value:'preparing', label:'지원 준비' },{ value:'applied', label:'지원 완료' }]} value={stage} onChange={setStage} />
          <label className="field" htmlFor="application-notes"><span className="field__label">메모</span><textarea id="application-notes" className="input textarea" value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
          {formError && <p className="form-error" role="alert">{formError}</p>}
          <div className="modal-actions"><Button type="button" variant="secondary" disabled={submitting} onClick={() => setIsCreateOpen(false)}>취소</Button><Button type="submit" disabled={submitting}>{submitting ? '등록 중...' : '등록'}</Button></div>
        </form>
      </Modal>
    </section>
  )
}

export default ApplicationsPage
