// 문서 목록을 검색·필터링하고 새 문서를 생성합니다.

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
import { documentStatuses, documentStatusLabels, documentStatusTones, documentTypes, documentTypeLabels } from '../data/documentOptions.js'
import { createDocument, getApplications, getDocuments, getJobs } from '../services/api.js'

const emptyForm = { title: '', document_type: 'cover_letter', status: 'draft', description: '', job_id: '', application_id: '' }

function DocumentsPage() {
  const { session } = useAuth(); const token = session?.access_token; const navigate = useNavigate()
  const [documents, setDocuments] = useState([]); const [total, setTotal] = useState(0); const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  const [searchInput, setSearchInput] = useState(''); const [search, setSearch] = useState(''); const [type, setType] = useState(''); const [status, setStatus] = useState('')
  const [open, setOpen] = useState(false); const [form, setForm] = useState(emptyForm); const [formError, setFormError] = useState(''); const [saving, setSaving] = useState(false)
  const [jobs, setJobs] = useState([]); const [applications, setApplications] = useState([])
  usePageHeader('지원 문서')
  const load = useCallback(async () => { if (!token) return; setLoading(true); setError(''); try { const result = await getDocuments(token, { search, document_type: type, status, limit: 100, offset: 0 }); setDocuments(result.items); setTotal(result.total) } catch (e) { setError(e.message) } finally { setLoading(false) } }, [token, search, type, status])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (!token) return; Promise.all([getJobs(token, { limit: 100 }), getApplications(token, { limit: 100 })]).then(([j, a]) => { setJobs(j.items); setApplications(a.items) }).catch(() => {}) }, [token])
  function changeValue(name, value) { setForm((current) => { if (name === 'application_id') { const selected = applications.find((item) => item.id === value); return { ...current, application_id: value, job_id: selected?.job_id || current.job_id } } if (name === 'job_id') return { ...current, job_id: value, application_id: '' }; return { ...current, [name]: value } }) }
  function change(event) { changeValue(event.target.name, event.target.value) }
  async function submit(event) { event.preventDefault(); if (!form.title.trim()) return setFormError('문서 제목을 입력해주세요.'); setSaving(true); setFormError(''); try { const created = await createDocument(token, { ...form, title: form.title.trim(), description: form.description.trim() || null, job_id: form.job_id || null, application_id: form.application_id || null }); setOpen(false); setForm(emptyForm); navigate(`/documents/${created.id}`) } catch (e) { setFormError(e.message) } finally { setSaving(false) } }
  return <section><Card className="jobs-toolbar"><form className="jobs-search" onSubmit={(e) => { e.preventDefault(); setSearch(searchInput.trim()) }}><input className="input" type="search" placeholder="문서 제목 검색" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} /><Button variant="secondary">검색</Button></form><div className="jobs-filters"><Select ariaLabel="문서 종류" options={[{ value: '', label: '전체 종류' }, ...documentTypes.map(([value, label]) => ({ value, label }))]} value={type} onChange={setType} /><Select ariaLabel="문서 상태" options={[{ value: '', label: '전체 상태' }, ...documentStatuses.map(([value, label]) => ({ value, label }))]} value={status} onChange={setStatus} /></div></Card><div className="list-heading"><span>총 {total}개의 문서</span><Button onClick={() => setOpen(true)}>+ 문서 등록</Button></div>{loading ? <Card><LoadingState message="문서를 불러오는 중입니다." /></Card> : error ? <Card><ErrorState message={error} action={<Button onClick={load}>다시 시도</Button>} /></Card> : documents.length === 0 ? <Card><EmptyState title="조건에 맞는 문서가 없습니다." description="새 문서를 만들고 항목과 답변을 작성해보세요." action={<Button onClick={() => setOpen(true)}>문서 등록</Button>} /></Card> : <div className="documents-list">{documents.map((doc) => <Link to={`/documents/${doc.id}`} className="document-card-link" key={doc.id}><article className="card document-card"><div><div className="document-card-title"><h2>{doc.title}</h2><Badge tone="info">{documentTypeLabels[doc.document_type]}</Badge><Badge tone={documentStatusTones[doc.status]}>{documentStatusLabels[doc.status]}</Badge></div><p>{doc.description || '설명 없음'}</p></div><div className="document-card-meta"><span>항목 {doc.item_count}개</span><span>{new Date(doc.updated_at).toLocaleDateString('ko-KR')} 수정</span></div></article></Link>)}</div>}
  <Modal isOpen={open} title="문서 등록" className="modal--wide" onClose={() => !saving && setOpen(false)}><form className="job-form" onSubmit={submit}><Input name="title" label="문서 제목 *" placeholder="예: ABC회사 EF직무 지원서류" value={form.title} onChange={change} required /><div className="form-grid form-grid--two"><Select name="document_type" label="문서 종류" options={documentTypes.map(([value, label]) => ({ value, label }))} value={form.document_type} onChange={(value) => changeValue('document_type', value)} /><Select name="status" label="작성 상태" options={documentStatuses.map(([value, label]) => ({ value, label }))} value={form.status} onChange={(value) => changeValue('status', value)} /></div><div className="form-grid form-grid--two"><Select name="job_id" label="연결 공고" options={[{ value: '', label: '연결 안 함' }, ...jobs.map((job) => ({ value: job.id, label: `${job.company_name} · ${job.position}` }))]} value={form.job_id} onChange={(value) => changeValue('job_id', value)} /><Select name="application_id" label="연결 지원 기록" options={[{ value: '', label: '연결 안 함' }, ...applications.map((application) => ({ value: application.id, label: `${application.company_name} · ${application.position}` }))]} value={form.application_id} onChange={(value) => changeValue('application_id', value)} /></div><label className="field"><span className="field__label">설명</span><textarea name="description" className="input textarea" value={form.description} onChange={change} /></label>{formError && <p className="form-error">{formError}</p>}<div className="modal-actions"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>취소</Button><Button disabled={saving}>{saving ? '생성 중...' : '생성'}</Button></div></form></Modal></section>
}
export default DocumentsPage
