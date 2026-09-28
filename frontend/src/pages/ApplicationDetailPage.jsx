// 지원 기록의 상세정보를 확인하고 단계, 결과, 메모를 수정합니다.

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import DeadlineBadge from '../components/ui/DeadlineBadge.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import Select from '../components/ui/Select.jsx'
import PreparationTodoBox from '../components/todos/PreparationTodoBox.jsx'
import ApplicationQuickActions from '../components/applications/ApplicationQuickActions.jsx'
import { ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { applicationResultMeta, applicationResults, applicationStageMeta, applicationStages } from '../data/applicationOptions.js'
import { deleteApplication, getApplication, updateApplication } from '../services/api.js'
import { queryKeys } from '../services/queryClient.js'

function formatDate(value) {
  return value ? new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '-'
}

function formatShortDate(value) {
  return value ? new Intl.DateTimeFormat('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) : null
}

function ApplicationDetailPage() {
  const { applicationId } = useParams()
  const { session, user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const accessToken = session?.access_token
  const initializedIdRef = useRef(null)
  const [stage, setStage] = useState('preparing')
  const [result, setResult] = useState('pending')
  const [companyName, setCompanyName] = useState('')
  const [position, setPosition] = useState('')
  const [notes, setNotes] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const applicationQueryKey = queryKeys.application(user?.id, applicationId)
  const applicationQuery = useQuery({ queryKey: applicationQueryKey, queryFn: () => getApplication(accessToken, applicationId), enabled: Boolean(accessToken && user?.id && applicationId) })
  const application = applicationQuery.data
  const loading = applicationQuery.isPending
  const error = applicationQuery.error?.message || ''
  useEffect(() => {
    const data = applicationQuery.data
    if (data && initializedIdRef.current !== data.id) {
      setStage(data.current_stage)
      setResult(data.result)
      setCompanyName(data.company_name)
      setPosition(data.position)
      setNotes(data.notes ?? '')
      initializedIdRef.current = data.id
    }
  }, [applicationQuery.data])

  function handleStageChange(nextStage) {
    setStage(nextStage)
    setResult(nextStage === 'completed' ? (result === 'pending' ? 'accepted' : result) : 'pending')
  }

  async function handleSave(event) {
    event.preventDefault()
    setSaveError('')
    setSaveMessage('')
    if (!companyName.trim() || !position.trim()) {
      setSaveError('회사명과 직무명은 필수입니다.')
      return
    }
    setSaving(true)
    try {
      const updated = await updateApplication(accessToken, applicationId, {
        company_name: companyName.trim(), position: position.trim(), current_stage: stage,
        result: stage === 'completed' ? result : 'pending', notes: notes.trim() || null,
      })
      queryClient.setQueryData(applicationQueryKey, updated)
      setSaveMessage('지원 기록을 저장했습니다.')
    } catch (requestError) {
      setSaveError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteApplication(accessToken, applicationId)
      navigate('/applications', { replace: true })
    } catch (requestError) {
      setDeleteError(requestError.message)
      setDeleting(false)
    }
  }

  if (loading) return <Card><LoadingState message="지원 기록을 불러오는 중입니다." /></Card>
  if (error || !application) return <Card><ErrorState message={error || '지원 기록을 찾을 수 없습니다.'} action={<Link className="button button--secondary" to="/applications">목록으로</Link>} /></Card>

  const stageInfo = applicationStageMeta[application.current_stage]
  const resultInfo = applicationResultMeta[application.result]
  const summary = application.workspace_summary ?? {}
  const resultLabel = application.result === 'pending' ? '대기 중' : resultInfo.label
  const interviewSummary = summary.next_interview_at
    ? `${formatShortDate(summary.next_interview_at)} 예정`
    : summary.interviews_total ? `기록 ${summary.interviews_total}개` : '연결된 면접 없음'
  const readiness = application.readiness
  const nextAction = application.next_action

  return (
    <section className="application-detail-page">
      <Link className="back-link" to="/applications">← 지원 관리 목록</Link>
      <div className="detail-heading application-workspace-heading">
        <div className="application-workspace-heading__main"><h1>{application.company_name}</h1><p className="application-workspace-position">{application.position}</p><div className="detail-badges"><Badge tone={stageInfo.tone}>단계 · {stageInfo.label}</Badge><Badge tone={resultInfo.tone}>결과 · {resultLabel}</Badge>{application.job_id && <Badge>관심 공고 연결</Badge>}</div></div>
        <div className="detail-actions">{application.job_id && <Link className="button button--secondary" to={`/jobs/${application.job_id}?application_id=${application.id}`}>연결 공고</Link>}<Button variant="danger" onClick={() => setDeleteOpen(true)}>삭제</Button></div>
        <dl className="application-workspace-meta">
          <div><dt>공고 마감</dt><dd>{application.job_deadline ? <DeadlineBadge value={application.job_deadline} /> : '등록되지 않음'}</dd></div>
          <div><dt>지원 시작</dt><dd>{formatShortDate(application.started_at) || '-'}</dd></div>
          <div><dt>다음 면접</dt><dd>{summary.next_interview_at ? formatShortDate(summary.next_interview_at) : '예정 없음'}</dd></div>
        </dl>
      </div>

      <div className="application-workspace-links" aria-label="연결된 지원 준비 현황">
        <a className="application-workspace-link application-workspace-link--todo" href="#application-todos"><span>할 일</span><strong>{summary.todos_completed ?? 0} / {summary.todos_total ?? 0} 완료</strong><small>{summary.todos_total ? `남은 할 일 ${(summary.todos_total ?? 0) - (summary.todos_completed ?? 0)}개` : '연결된 할 일 없음'}</small></a>
        <Link className="application-workspace-link application-workspace-link--document" to={`/documents?application_id=${application.id}`}><span>지원 문서</span><strong>{summary.documents_total ?? 0}개</strong><small>{summary.documents_writing ? `작성 중 ${summary.documents_writing}개` : '작성 중인 문서 없음'}</small></Link>
        <Link className="application-workspace-link application-workspace-link--interview" to={`/interview?application_id=${application.id}`}><span>면접</span><strong>{summary.interviews_total ?? 0}개</strong><small>{interviewSummary}</small></Link>
      </div>

      <div className="application-execution-focus">
        <Card className="application-readiness-card">
          <div className="application-readiness-card__heading"><div><span>현재 준비도</span><strong>{readiness?.score ?? 0}<small>점</small></strong></div><Badge tone={(readiness?.score ?? 0) >= 85 ? 'success' : (readiness?.score ?? 0) >= 50 ? 'warning' : 'info'}>{readiness?.label ?? '계산 중'}</Badge></div>
          <div className="application-readiness-bar"><i style={{ width: `${readiness?.score ?? 0}%` }} /></div>
          <p>{readiness?.description}</p>
          <div className="application-readiness-items">{readiness?.items?.map((item) => <span className={item.completed ? 'is-complete' : ''} key={item.key}>{item.completed ? '✓' : '○'} {item.label}</span>)}</div>
        </Card>
        <Card className={`application-next-action application-next-action--${nextAction?.urgency ?? 'info'}`}>
          <span>지금 할 일</span><h2>{nextAction?.label ?? '준비 기록 확인'}</h2><p>{nextAction?.description}</p>
          {nextAction?.route && (nextAction.route.startsWith('#') ? <a className="button button--secondary" href={nextAction.route}>바로 확인</a> : <Link className="button button--secondary" to={nextAction.route}>바로 실행</Link>)}
        </Card>
      </div>

      <ApplicationQuickActions accessToken={accessToken} application={application} onCreated={() => applicationQuery.refetch()} />

      <div className="application-detail-grid">
        <Card title="지원 정보">
          <dl className="detail-list"><div><dt>준비 시작</dt><dd>{formatDate(application.started_at)}</dd></div><div><dt>지원 완료</dt><dd>{formatDate(application.applied_at)}</dd></div><div><dt>최종 결과</dt><dd>{formatDate(application.completed_at)}</dd></div><div><dt>최근 수정</dt><dd>{formatDate(application.updated_at)}</dd></div></dl>
        </Card>
        <Card title="진행 상황 및 메모">
          <form className="application-edit-form" onSubmit={handleSave}>
            <div className="form-grid form-grid--two"><Input id="detail-application-company" label="회사명" value={companyName} onChange={(event) => setCompanyName(event.target.value)} required /><Input id="detail-application-position" label="직무명" value={position} onChange={(event) => setPosition(event.target.value)} required /></div>
            <div className="form-grid form-grid--two">
              <Select id="detail-application-stage" label="전형 단계" options={applicationStages.map(([value,label]) => ({ value,label }))} value={stage} onChange={handleStageChange} />
              <Select id="detail-application-result" label="최종 결과" options={[{ value:'pending', label:'결과 대기' }, ...applicationResults.filter(([value]) => value !== 'pending').map(([value,label]) => ({ value,label }))]} value={result} disabled={stage !== 'completed'} onChange={setResult} />
            </div>
            <label className="field" htmlFor="detail-application-notes"><span className="field__label">메모</span><textarea id="detail-application-notes" className="input textarea application-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="지원 과정에서 기억할 내용을 작성하세요." /></label>
            {saveError && <p className="form-error" role="alert">{saveError}</p>}{saveMessage && <p className="form-notice" role="status">{saveMessage}</p>}
            <div className="modal-actions"><Button type="submit" disabled={saving}>{saving ? '저장 중...' : '변경사항 저장'}</Button></div>
          </form>
        </Card>
      </div>

      <div className="application-preparation-section" id="application-todos">
        <PreparationTodoBox accessToken={accessToken} application={application} />
      </div>

      <div className="application-learning-grid">
        <Card title="지원 단계 이력">
          {application.stage_history?.length ? <ol className="application-stage-history">{application.stage_history.map((item) => <li key={item.id}><i /><div><strong>{applicationStageMeta[item.stage]?.label}</strong><span>{formatDate(item.changed_at)}</span></div></li>)}</ol> : <p className="application-learning-empty">단계 변경 이력이 아직 없습니다.</p>}
        </Card>
        <Card title="이전 면접에서 가져올 교훈">
          {application.reusable_reflections?.length ? <div className="application-reflection-list">{application.reusable_reflections.map((item) => <Link to={`/interview/${item.interview_id}`} key={item.interview_id}><strong>{item.company_name} · {item.position}</strong><span>{item.improvements || item.weaknesses}</span></Link>)}</div> : <p className="application-learning-empty">완료한 면접의 회고를 작성하면 다음 지원에서 다시 보여드립니다.</p>}
        </Card>
      </div>

      <Modal isOpen={deleteOpen} title="지원 기록 삭제" onClose={() => !deleting && setDeleteOpen(false)}>
        <div className="delete-confirm"><p><strong>{application.company_name} · {application.position}</strong> 지원 기록을 삭제하시겠습니까?</p>{application.job_id && <p>연결된 공고는 삭제되지 않고 상태만 `검토 중`으로 돌아갑니다.</p>}{deleteError && <p className="form-error" role="alert">{deleteError}</p>}<div className="modal-actions"><Button variant="secondary" disabled={deleting} onClick={() => setDeleteOpen(false)}>취소</Button><Button variant="danger" disabled={deleting} onClick={handleDelete}>{deleting ? '삭제 중...' : '삭제'}</Button></div></div>
      </Modal>
    </section>
  )
}

export default ApplicationDetailPage
