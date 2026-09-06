// 지원 기록의 상세정보를 확인하고 단계, 결과, 메모를 수정합니다.

import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import PreparationTodoBox from '../components/todos/PreparationTodoBox.jsx'
import { ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { applicationResultMeta, applicationResults, applicationStageMeta, applicationStages } from '../data/applicationOptions.js'
import { deleteApplication, getApplication, updateApplication } from '../services/api.js'

function formatDate(value) {
  return value ? new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '-'
}

function ApplicationDetailPage() {
  const { applicationId } = useParams()
  const { session } = useAuth()
  const navigate = useNavigate()
  const accessToken = session?.access_token
  const [application, setApplication] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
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

  const loadApplication = useCallback(async () => {
    if (!accessToken) return
    setLoading(true)
    setError('')
    try {
      const data = await getApplication(accessToken, applicationId)
      setApplication(data)
      setStage(data.current_stage)
      setResult(data.result)
      setCompanyName(data.company_name)
      setPosition(data.position)
      setNotes(data.notes ?? '')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [accessToken, applicationId])

  useEffect(() => { loadApplication() }, [loadApplication])

  function handleStageChange(event) {
    const nextStage = event.target.value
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
      setApplication(updated)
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

  return (
    <section>
      <Link className="back-link" to="/applications">← 지원 현황 목록</Link>
      <div className="detail-heading">
        <div><p className="detail-company">{application.company_name}</p><h1>{application.position}</h1><div className="detail-badges"><Badge tone={stageInfo.tone}>{stageInfo.label}</Badge>{application.result !== 'pending' && <Badge tone={resultInfo.tone}>{resultInfo.label}</Badge>}{application.job_id && <Badge>관심 공고 연결</Badge>}</div></div>
        <div className="detail-actions">{application.job_id && <Link className="button button--secondary" to={`/jobs/${application.job_id}`}>연결 공고</Link>}<Button variant="danger" onClick={() => setDeleteOpen(true)}>삭제</Button></div>
      </div>

      <div className="application-detail-grid">
        <Card title="지원 정보">
          <dl className="detail-list"><div><dt>준비 시작</dt><dd>{formatDate(application.started_at)}</dd></div><div><dt>지원 완료</dt><dd>{formatDate(application.applied_at)}</dd></div><div><dt>최종 결과</dt><dd>{formatDate(application.completed_at)}</dd></div><div><dt>최근 수정</dt><dd>{formatDate(application.updated_at)}</dd></div></dl>
        </Card>
        <Card title="진행 상황 및 메모">
          <form className="application-edit-form" onSubmit={handleSave}>
            <div className="form-grid form-grid--two"><Input id="detail-application-company" label="회사명" value={companyName} onChange={(event) => setCompanyName(event.target.value)} required /><Input id="detail-application-position" label="직무명" value={position} onChange={(event) => setPosition(event.target.value)} required /></div>
            <div className="form-grid form-grid--two">
              <label className="field" htmlFor="detail-application-stage"><span className="field__label">전형 단계</span><select id="detail-application-stage" className="input select" value={stage} onChange={handleStageChange}>{applicationStages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="field" htmlFor="detail-application-result"><span className="field__label">최종 결과</span><select id="detail-application-result" className="input select" value={result} disabled={stage !== 'completed'} onChange={(event) => setResult(event.target.value)}><option value="pending">결과 대기</option>{applicationResults.filter(([value]) => value !== 'pending').map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            </div>
            <label className="field" htmlFor="detail-application-notes"><span className="field__label">메모</span><textarea id="detail-application-notes" className="input textarea application-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="지원 과정에서 기억할 내용을 작성하세요." /></label>
            {saveError && <p className="form-error" role="alert">{saveError}</p>}{saveMessage && <p className="form-notice" role="status">{saveMessage}</p>}
            <div className="modal-actions"><Button type="submit" disabled={saving}>{saving ? '저장 중...' : '변경사항 저장'}</Button></div>
          </form>
        </Card>
      </div>

      <div className="application-preparation-section">
        <PreparationTodoBox accessToken={accessToken} application={application} />
      </div>

      <Modal isOpen={deleteOpen} title="지원 기록 삭제" onClose={() => !deleting && setDeleteOpen(false)}>
        <div className="delete-confirm"><p><strong>{application.company_name} · {application.position}</strong> 지원 기록을 삭제하시겠습니까?</p>{application.job_id && <p>연결된 공고는 삭제되지 않고 상태만 `검토 중`으로 돌아갑니다.</p>}{deleteError && <p className="form-error" role="alert">{deleteError}</p>}<div className="modal-actions"><Button variant="secondary" disabled={deleting} onClick={() => setDeleteOpen(false)}>취소</Button><Button variant="danger" disabled={deleting} onClick={handleDelete}>{deleting ? '삭제 중...' : '삭제'}</Button></div></div>
      </Modal>
    </section>
  )
}

export default ApplicationDetailPage
