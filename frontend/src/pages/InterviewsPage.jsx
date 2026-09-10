// 면접 복기 목록을 검색·필터링하고 지원 기록과 연결해 새 면접을 등록합니다.

import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import Select from '../components/ui/Select.jsx'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { interviewFormats, interviewResults, interviewResultLabels, interviewResultTones, interviewStages, interviewStageLabels, interviewStatuses, interviewStatusLabels, interviewStatusTones } from '../data/interviewOptions.js'
import { createInterview, getApplications, getInterviews } from '../services/api.js'

const emptyForm = { application_id: '', interview_at: '', duration_minutes: '', stage: 'practical', format: 'in_person', status: 'scheduled', result: 'pending' }

function InterviewsPage() {
  const { session } = useAuth(); const token = session?.access_token; const navigate = useNavigate()
  const [items, setItems] = useState([]); const [total, setTotal] = useState(0); const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  const [searchInput, setSearchInput] = useState(''); const [search, setSearch] = useState(''); const [stage, setStage] = useState(''); const [status, setStatus] = useState(''); const [result, setResult] = useState('')
  const [applications, setApplications] = useState([]); const [open, setOpen] = useState(false); const [form, setForm] = useState(emptyForm); const [formError, setFormError] = useState(''); const [saving, setSaving] = useState(false)
  usePageHeader('면접 준비')

  const load = useCallback(async () => {
    if (!token) return
    setLoading(true); setError('')
    try { const response = await getInterviews(token, { search, stage, status, result, limit: 100, offset: 0 }); setItems(response.items); setTotal(response.total) }
    catch (e) { setError(e.message) } finally { setLoading(false) }
  }, [token, search, stage, status, result])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (token) getApplications(token, { limit: 100, offset: 0 }).then((response) => setApplications(response.items)).catch(() => {}) }, [token])

  function change(event) { const { name, value } = event.target; setForm((current) => ({ ...current, [name]: value })) }
  async function submit(event) {
    event.preventDefault(); setFormError('')
    if (!form.application_id || !form.interview_at) return setFormError('지원 기록과 면접 일시를 입력해주세요.')
    setSaving(true)
    try {
      const created = await createInterview(token, { ...form, interview_at: new Date(form.interview_at).toISOString(), duration_minutes: form.duration_minutes ? Number(form.duration_minutes) : null })
      setOpen(false); setForm(emptyForm); navigate(`/interview/${created.id}`)
    } catch (e) { setFormError(e.message) } finally { setSaving(false) }
  }

  return <section className="interviews-page">
    <Card className="jobs-toolbar"><form className="jobs-search" onSubmit={(e) => { e.preventDefault(); setSearch(searchInput.trim()) }}><input className="input" type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="회사명 또는 직무 검색" /><Button variant="secondary">검색</Button></form><div className="jobs-filters"><Select ariaLabel="면접 단계" options={[{ value: '', label: '전체 단계' }, ...interviewStages.map(([value, label]) => ({ value, label }))]} value={stage} onChange={setStage} /><Select ariaLabel="진행 상태" options={[{ value: '', label: '전체 상태' }, ...interviewStatuses.map(([value, label]) => ({ value, label }))]} value={status} onChange={setStatus} /><Select ariaLabel="면접 결과" options={[{ value: '', label: '전체 결과' }, ...interviewResults.map(([value, label]) => ({ value, label }))]} value={result} onChange={setResult} /></div></Card>
    <div className="list-heading"><span>총 {total}개의 면접 기록</span><Button onClick={() => { setFormError(''); setOpen(true) }}>+ 면접 등록</Button></div>
    {loading ? <Card><LoadingState message="면접 기록을 불러오는 중입니다." /></Card> : error ? <Card><ErrorState message={error} action={<Button onClick={load}>다시 시도</Button>} /></Card> : items.length === 0 ? <Card><EmptyState title="조건에 맞는 면접 기록이 없습니다." description="면접을 등록하고 실제 질문과 회고를 기록해보세요." action={<Button onClick={() => setOpen(true)}>면접 등록</Button>} /></Card> : <div className="interview-list">{items.map((item) => <Link className="interview-card-link" to={`/interview/${item.id}`} key={item.id}><article className="card interview-card"><div><div className="interview-card__title"><h2>{item.application?.company_name || '연결된 회사'}</h2><Badge tone="info">{interviewStageLabels[item.stage]}</Badge></div><p>{item.application?.position || '직무 정보 없음'}</p><time>{new Date(item.interview_at).toLocaleString('ko-KR')}</time></div><div className="interview-card__badges"><Badge tone={interviewStatusTones[item.status]}>{interviewStatusLabels[item.status]}</Badge><Badge tone={interviewResultTones[item.result]}>{interviewResultLabels[item.result]}</Badge></div></article></Link>)}</div>}
    <Modal isOpen={open} title="면접 등록" className="modal--wide" onClose={() => !saving && setOpen(false)}><form className="job-form" onSubmit={submit}><Select name="application_id" label="연결 지원 기록 *" options={[{ value: '', label: '지원 기록 선택' }, ...applications.map((item) => ({ value: item.id, label: `${item.company_name} · ${item.position}` }))]} value={form.application_id} onChange={(value) => setForm((current) => ({ ...current, application_id: value }))} required /><div className="form-grid form-grid--two"><Input name="interview_at" label="면접 일시 *" type="datetime-local" value={form.interview_at} onChange={change} required /><Input name="duration_minutes" label="소요 시간 (분)" type="number" min="1" max="1440" value={form.duration_minutes} onChange={change} /><Select name="stage" label="면접 단계" options={interviewStages.map(([value, label]) => ({ value, label }))} value={form.stage} onChange={(value) => setForm((current) => ({ ...current, stage: value }))} /><Select name="format" label="진행 방식" options={interviewFormats.map(([value, label]) => ({ value, label }))} value={form.format} onChange={(value) => setForm((current) => ({ ...current, format: value }))} /><Select name="status" label="진행 상태" options={interviewStatuses.map(([value, label]) => ({ value, label }))} value={form.status} onChange={(value) => setForm((current) => ({ ...current, status: value }))} /><Select name="result" label="결과" options={interviewResults.map(([value, label]) => ({ value, label }))} value={form.result} onChange={(value) => setForm((current) => ({ ...current, result: value }))} /></div>{formError && <p className="form-error">{formError}</p>}<div className="modal-actions"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>취소</Button><Button disabled={saving}>{saving ? '등록 중...' : '등록'}</Button></div></form></Modal>
  </section>
}

export default InterviewsPage
