import { useState } from 'react'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import Input from '../ui/Input.jsx'
import Modal from '../ui/Modal.jsx'
import Select from '../ui/Select.jsx'
import { createDocument, createInterview, createPersonalEvent } from '../../services/api.js'

function defaultDateTime(days = 1, hour = 10) {
  const value = new Date()
  value.setDate(value.getDate() + days)
  value.setHours(hour, 0, 0, 0)
  return new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export default function ApplicationQuickActions({ accessToken, application, onCreated }) {
  const [mode, setMode] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [document, setDocument] = useState({ title: `${application.company_name} ${application.position} 자기소개서`, document_type: 'cover_letter' })
  const [event, setEvent] = useState({ title: `${application.company_name} 지원 결과 확인`, start_at: defaultDateTime(3) })
  const [interview, setInterview] = useState({ interview_at: defaultDateTime(7, 14), stage: 'practical', format: 'video' })

  function open(nextMode) { setError(''); setMode(nextMode) }
  async function submit(e) {
    e.preventDefault(); setSaving(true); setError('')
    try {
      if (mode === 'document') await createDocument(accessToken, { ...document, status: 'draft', application_id: application.id, job_id: application.job_id })
      if (mode === 'schedule') await createPersonalEvent(accessToken, { title: event.title.trim(), start_at: new Date(event.start_at).toISOString(), application_id: application.id, job_id: application.job_id, is_all_day: false })
      if (mode === 'interview') await createInterview(accessToken, { ...interview, interview_at: new Date(interview.interview_at).toISOString(), application_id: application.id, status: 'scheduled', result: 'pending' })
      setMode(''); await onCreated?.()
    } catch (requestError) { setError(requestError.message) } finally { setSaving(false) }
  }

  return <>
    <Card className="application-quick-actions" title="이 지원에서 바로 준비하기">
      <p>연결 대상을 다시 선택하지 않고 이 지원에 바로 기록합니다.</p>
      <div><Button variant="secondary" onClick={() => open('document')}>+ 지원 문서</Button><Button variant="secondary" onClick={() => open('schedule')}>+ 확인 일정</Button><Button variant="secondary" onClick={() => open('interview')}>+ 면접 일정</Button></div>
    </Card>
    <Modal isOpen={Boolean(mode)} title={mode === 'document' ? '지원 문서 만들기' : mode === 'schedule' ? '확인 일정 만들기' : '면접 일정 만들기'} onClose={() => !saving && setMode('')}>
      <form className="job-form" onSubmit={submit}>
        {mode === 'document' && <><Input label="문서 제목 *" value={document.title} onChange={(e) => setDocument((value) => ({ ...value, title: e.target.value }))} required /><Select label="문서 종류" value={document.document_type} onChange={(value) => setDocument((current) => ({ ...current, document_type: value }))} options={[{value:'cover_letter',label:'자기소개서'},{value:'resume',label:'이력서'},{value:'portfolio',label:'포트폴리오'},{value:'other',label:'기타'}]} /></>}
        {mode === 'schedule' && <><Input label="일정 제목 *" value={event.title} onChange={(e) => setEvent((value) => ({ ...value, title: e.target.value }))} required /><Input type="datetime-local" label="확인 일시 *" value={event.start_at} onChange={(e) => setEvent((value) => ({ ...value, start_at: e.target.value }))} required /></>}
        {mode === 'interview' && <><Input type="datetime-local" label="면접 일시 *" value={interview.interview_at} onChange={(e) => setInterview((value) => ({ ...value, interview_at: e.target.value }))} required /><div className="form-grid form-grid--two"><Select label="면접 단계" value={interview.stage} onChange={(value) => setInterview((current) => ({ ...current, stage: value }))} options={[{value:'practical',label:'실무 면접'},{value:'culture',label:'컬처핏 면접'},{value:'executive',label:'임원 면접'},{value:'final',label:'최종 면접'},{value:'other',label:'기타'}]} /><Select label="진행 방식" value={interview.format} onChange={(value) => setInterview((current) => ({ ...current, format: value }))} options={[{value:'video',label:'화상'},{value:'in_person',label:'대면'},{value:'phone',label:'전화'},{value:'other',label:'기타'}]} /></div></>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions"><Button type="button" variant="secondary" disabled={saving} onClick={() => setMode('')}>취소</Button><Button type="submit" disabled={saving}>{saving ? '저장 중...' : '연결해서 저장'}</Button></div>
      </form>
    </Modal>
  </>
}
