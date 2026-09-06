// 지원 기록 목록을 검색·필터링하고 새 지원 기록을 등록합니다.

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { applicationResultMeta, applicationResults, applicationStageMeta, applicationStages } from '../data/applicationOptions.js'
import { createApplication, getApplications } from '../services/api.js'

const PAGE_SIZE = 10

function ApplicationsPage() {
  const { session } = useAuth()
  const accessToken = session?.access_token
  const [applications, setApplications] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState('')
  const [resultFilter, setResultFilter] = useState('')
  const [page, setPage] = useState(1)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [companyName, setCompanyName] = useState('')
  const [position, setPosition] = useState('')
  const [stage, setStage] = useState('preparing')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  usePageHeader('지원 현황')

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const loadApplications = useCallback(async () => {
    if (!accessToken) return
    setLoading(true)
    setError('')
    try {
      const response = await getApplications(accessToken, {
        search, current_stage: stageFilter, result: resultFilter,
        sort: 'updated_at', order: 'desc', limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE,
      })
      setApplications(response.items)
      setTotal(response.total)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [accessToken, search, stageFilter, resultFilter, page])

  useEffect(() => { loadApplications() }, [loadApplications])
  useEffect(() => { setPage(1) }, [search, stageFilter, resultFilter])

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
      await loadApplications()
    } catch (requestError) {
      setFormError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section>
      <Card className="jobs-toolbar">
        <form className="jobs-search" onSubmit={(event) => { event.preventDefault(); setSearch(searchInput.trim()) }}>
          <input className="input" type="search" placeholder="회사명 또는 직무명 검색" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
          <Button type="submit" variant="secondary">검색</Button>
        </form>
        <div className="jobs-filters">
          <select className="input select" value={stageFilter} onChange={(event) => setStageFilter(event.target.value)} aria-label="전형 단계"><option value="">전체 단계</option>{applicationStages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          <select className="input select" value={resultFilter} onChange={(event) => setResultFilter(event.target.value)} aria-label="최종 결과"><option value="">전체 결과</option>{applicationResults.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        </div>
      </Card>
      <div className="list-heading"><span>{total ? `총 ${total}개의 지원 기록` : '등록된 지원 기록이 없습니다.'}</span><Button onClick={() => setIsCreateOpen(true)}>+ 지원 기록</Button></div>
      {loading ? <Card><LoadingState message="지원 기록을 불러오는 중입니다." /></Card> :
        error ? <Card><ErrorState message={error} action={<Button onClick={loadApplications}>다시 시도</Button>} /></Card> :
          applications.length === 0 ? <Card><EmptyState title={search || stageFilter || resultFilter ? '조건에 맞는 지원 기록이 없습니다.' : '아직 지원 기록이 없습니다.'} description="관심 공고에서 지원 준비로 변경하거나 직접 지원 기록을 등록해보세요." action={<Button onClick={() => setIsCreateOpen(true)}>지원 기록 등록</Button>} /></Card> :
            <div className="applications-list">{applications.map((application) => {
              const stageInfo = applicationStageMeta[application.current_stage]
              const resultInfo = applicationResultMeta[application.result]
              return <Link className="application-card-link" to={`/applications/${application.id}`} key={application.id}><article className="card application-card"><div><p className="job-card__company">{application.company_name}</p><h2>{application.position}</h2><div className="job-card__badges"><Badge tone={stageInfo.tone}>{stageInfo.label}</Badge>{application.result !== 'pending' && <Badge tone={resultInfo.tone}>{resultInfo.label}</Badge>}{application.job_id && <Badge>관심 공고 연결</Badge>}</div></div><div className="application-card__date"><span>{application.applied_at ? '지원일' : '준비 시작'}</span><strong>{(application.applied_at || application.started_at).slice(0, 10)}</strong></div></article></Link>
            })}</div>}
      {!loading && !error && totalPages > 1 && <nav className="pagination"><Button variant="secondary" disabled={page === 1} onClick={() => setPage((value) => value - 1)}>이전</Button><span>{page} / {totalPages}</span><Button variant="secondary" disabled={page === totalPages} onClick={() => setPage((value) => value + 1)}>다음</Button></nav>}

      <Modal isOpen={isCreateOpen} title="지원 기록 직접 등록" onClose={() => !submitting && setIsCreateOpen(false)}>
        <form className="job-form" onSubmit={handleCreate}>
          <Input id="application-company" label="회사명 *" value={companyName} onChange={(event) => setCompanyName(event.target.value)} required />
          <Input id="application-position" label="직무명 *" value={position} onChange={(event) => setPosition(event.target.value)} required />
          <label className="field" htmlFor="application-stage"><span className="field__label">현재 단계</span><select id="application-stage" className="input select" value={stage} onChange={(event) => setStage(event.target.value)}><option value="preparing">지원 준비</option><option value="applied">지원 완료</option></select></label>
          <label className="field" htmlFor="application-notes"><span className="field__label">메모</span><textarea id="application-notes" className="input textarea" value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
          {formError && <p className="form-error" role="alert">{formError}</p>}
          <div className="modal-actions"><Button type="button" variant="secondary" disabled={submitting} onClick={() => setIsCreateOpen(false)}>취소</Button><Button type="submit" disabled={submitting}>{submitting ? '등록 중...' : '등록'}</Button></div>
        </form>
      </Modal>
    </section>
  )
}

export default ApplicationsPage
