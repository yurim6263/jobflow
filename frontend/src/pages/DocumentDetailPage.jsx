// 문서 기본정보, 항목과 답변, 첨부파일을 상세하게 관리합니다.

import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { documentStatuses, documentStatusLabels, documentStatusTones, documentTypes, documentTypeLabels } from '../data/documentOptions.js'
import { addDocumentAttachment, addDocumentItem, deleteDocument, deleteDocumentAttachment, deleteDocumentItem, duplicateDocument, getApplications, getDocument, getJobs, reorderDocumentItems, updateDocument, updateDocumentItem } from '../services/api.js'
import { supabase } from '../services/supabase.js'

const allowedExtensions = ['pdf', 'hwp', 'hwpx', 'doc', 'docx', 'ppt', 'pptx']
const countCharacters = (value) => Array.from(value).length

function DocumentDetailPage() {
  const { documentId } = useParams(); const navigate = useNavigate(); const { session, user } = useAuth(); const token = session?.access_token
  const [document, setDocument] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [savingMeta, setSavingMeta] = useState(false)
  const [meta, setMeta] = useState(null); const [jobs, setJobs] = useState([]); const [applications, setApplications] = useState([])
  const [itemOpen, setItemOpen] = useState(false); const [newItem, setNewItem] = useState({ prompt: '', answer: '', limit_mode: 'none', custom_limit: '' }); const [itemError, setItemError] = useState(''); const [adding, setAdding] = useState(false)
  const [uploading, setUploading] = useState(false); const [fileError, setFileError] = useState('')
  const [itemToDelete, setItemToDelete] = useState(null); const [deletingItem, setDeletingItem] = useState(false)
  const load = useCallback(async () => { if (!token) return; setLoading(true); setError(''); try { const result = await getDocument(token, documentId); setDocument(result); setMeta({ title: result.title, document_type: result.document_type, status: result.status, description: result.description || '', job_id: result.job_id || '', application_id: result.application_id || '' }) } catch (e) { setError(e.message) } finally { setLoading(false) } }, [token, documentId])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (!token) return; Promise.all([getJobs(token, { limit: 100 }), getApplications(token, { limit: 100 })]).then(([j,a]) => { setJobs(j.items); setApplications(a.items) }).catch(() => {}) }, [token])
  function changeMeta(event) { const { name, value } = event.target; setMeta((current) => { if (name === 'application_id') { const selected = applications.find((a) => a.id === value); return { ...current, application_id: value, job_id: selected?.job_id || current.job_id } } if (name === 'job_id') return { ...current, job_id: value, application_id: '' }; return { ...current, [name]: value } }) }
  async function saveMeta(event) { event.preventDefault(); setSavingMeta(true); try { await updateDocument(token, documentId, { ...meta, title: meta.title.trim(), description: meta.description.trim() || null, job_id: meta.job_id || null, application_id: meta.application_id || null }); await load() } catch (e) { setError(e.message) } finally { setSavingMeta(false) } }
  async function addItem(event) { event.preventDefault(); const max = newItem.limit_mode === 'none' ? null : newItem.limit_mode === 'custom' ? Number(newItem.custom_limit) : Number(newItem.limit_mode); if (!newItem.prompt.trim()) return setItemError('항목을 입력해주세요.'); if (newItem.limit_mode === 'custom' && (!max || max < 1)) return setItemError('최대 글자 수를 입력해주세요.'); setAdding(true); try { await addDocumentItem(token, documentId, { prompt: newItem.prompt.trim(), answer: newItem.answer, max_characters: max }); setItemOpen(false); setNewItem({ prompt: '', answer: '', limit_mode: 'none', custom_limit: '' }); await load() } catch (e) { setItemError(e.message) } finally { setAdding(false) } }
  async function saveItem(item, values) { await updateDocumentItem(token, documentId, item.id, values); await load() }
  function removeItem(item) { setItemToDelete(item) }
  async function confirmRemoveItem() { if (!itemToDelete) return; setDeletingItem(true); try { await deleteDocumentItem(token, documentId, itemToDelete.id); setItemToDelete(null); await load() } catch (e) { setError(e.message); setItemToDelete(null) } finally { setDeletingItem(false) } }
  async function moveItem(index, amount) { const ids = document.items.map((item) => item.id); const next = index + amount; if (next < 0 || next >= ids.length) return; [ids[index], ids[next]] = [ids[next], ids[index]]; await reorderDocumentItems(token, documentId, ids); await load() }
  async function copyDocument() { const copy = await duplicateDocument(token, documentId); navigate(`/documents/${copy.id}`) }
  async function removeDocument() { if (!window.confirm('문서와 모든 항목 및 첨부파일을 삭제할까요?')) return; await deleteDocument(token, documentId); navigate('/documents') }
  async function uploadFile(event) { const file = event.target.files?.[0]; event.target.value = ''; if (!file) return; const extension = file.name.split('.').pop()?.toLowerCase(); if (!allowedExtensions.includes(extension)) return setFileError('PDF, HWP, HWPX, DOC, DOCX, PPT, PPTX 파일만 첨부할 수 있습니다.'); if (file.size > 10 * 1024 * 1024) return setFileError('파일 크기는 10MB 이하여야 합니다.'); setUploading(true); setFileError(''); const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_'); const path = `${user.id}/${documentId}/${crypto.randomUUID()}-${safeName}`; try { const { error: uploadError } = await supabase.storage.from('document-files').upload(path, file); if (uploadError) throw uploadError; try { await addDocumentAttachment(token, documentId, { file_name: file.name, storage_path: path, mime_type: file.type || null, file_size: file.size }) } catch (e) { await supabase.storage.from('document-files').remove([path]); throw e } await load() } catch (e) { setFileError(e.message || '파일 업로드에 실패했습니다.') } finally { setUploading(false) } }
  async function downloadFile(file) {
    setFileError('')
    try {
      const { data, error: signedError } = await supabase.storage.from('document-files').createSignedUrl(file.storage_path, 60)
      if (signedError) throw signedError
      const response = await fetch(data.signedUrl)
      if (!response.ok) throw new Error('파일을 내려받지 못했습니다.')
      const objectUrl = URL.createObjectURL(await response.blob())
      const link = window.document.createElement('a')
      link.href = objectUrl
      link.download = file.file_name
      window.document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(objectUrl)
    } catch (downloadError) {
      setFileError(downloadError.message || '파일 다운로드에 실패했습니다.')
    }
  }
  async function removeFile(file) { if (!window.confirm(`${file.file_name} 파일을 삭제할까요?`)) return; try { await deleteDocumentAttachment(token, documentId, file.id); await load() } catch (e) { setFileError(e.message) } }
  if (loading) return <Card><LoadingState message="문서를 불러오는 중입니다." /></Card>
  if (error || !document || !meta) return <Card><ErrorState message={error || '문서를 찾을 수 없습니다.'} action={<Link className="button button--secondary" to="/documents">목록으로</Link>} /></Card>
  return <section><Link className="back-link" to="/documents">← Documents 목록</Link><div className="detail-heading"><div><h1>{document.title}</h1><div className="detail-badges"><Badge tone="info">{documentTypeLabels[document.document_type]}</Badge><Badge tone={documentStatusTones[document.status]}>{documentStatusLabels[document.status]}</Badge></div></div><div className="detail-actions"><Button variant="secondary" onClick={copyDocument}>문서 복제</Button><Button variant="danger" onClick={removeDocument}>삭제</Button></div></div>
    <Card className="document-meta-card"><h2>기본정보</h2><form className="job-form" onSubmit={saveMeta}><Input name="title" label="문서 제목 *" value={meta.title} onChange={changeMeta} required /><div className="form-grid form-grid--two"><label className="field"><span className="field__label">문서 종류</span><select name="document_type" className="input select" value={meta.document_type} onChange={changeMeta}>{documentTypes.map(([v,l]) => <option value={v} key={v}>{l}</option>)}</select></label><label className="field"><span className="field__label">작성 상태</span><select name="status" className="input select" value={meta.status} onChange={changeMeta}>{documentStatuses.map(([v,l]) => <option value={v} key={v}>{l}</option>)}</select></label></div><div className="form-grid form-grid--two"><label className="field"><span className="field__label">연결 공고</span><select name="job_id" className="input select" value={meta.job_id} onChange={changeMeta}><option value="">연결 안 함</option>{jobs.map((j) => <option value={j.id} key={j.id}>{j.company_name} · {j.position}</option>)}</select></label><label className="field"><span className="field__label">연결 지원 기록</span><select name="application_id" className="input select" value={meta.application_id} onChange={changeMeta}><option value="">연결 안 함</option>{applications.map((a) => <option value={a.id} key={a.id}>{a.company_name} · {a.position}</option>)}</select></label></div><label className="field"><span className="field__label">설명</span><textarea name="description" className="input textarea" value={meta.description} onChange={changeMeta} /></label><div className="modal-actions">{document.job_id && <Link className="button button--secondary" to={`/jobs/${document.job_id}`}>연결 공고 보기</Link>}{document.application_id && <Link className="button button--secondary" to={`/applications/${document.application_id}`}>연결 지원 기록 보기</Link>}<Button disabled={savingMeta}>{savingMeta ? '저장 중...' : '기본정보 저장'}</Button></div></form></Card>
    <div className="document-section-heading"><div><h2>항목과 답변</h2><span>총 {document.items.length}개</span></div><Button onClick={() => { setItemError(''); setItemOpen(true) }}>+ 항목 추가</Button></div><div className="document-items">{document.items.map((item, index) => <DocumentItem key={item.id} item={item} index={index} total={document.items.length} onSave={saveItem} onDelete={removeItem} onMove={moveItem} />)}{document.items.length === 0 && <Card><EmptyState title="작성된 항목이 없습니다." description="항목을 추가하고 답변을 작성해보세요." /></Card>}</div>
    <div className="document-section-heading"><div><h2>첨부파일</h2><span>PDF, HWP, Word, PowerPoint · 파일당 최대 10MB</span></div><label className={`button button--secondary ${uploading ? 'is-disabled' : ''}`}>{uploading ? '업로드 중...' : '+ 파일 추가'}<input type="file" hidden disabled={uploading} accept=".pdf,.hwp,.hwpx,.doc,.docx,.ppt,.pptx" onChange={uploadFile} /></label></div>{fileError && <p className="form-error document-file-error">{fileError}</p>}<Card className="attachment-card">{document.attachments.length === 0 ? <p className="attachment-empty">첨부된 파일이 없습니다.</p> : <div className="attachment-list">{document.attachments.map((file) => <div className="attachment-item" key={file.id}><div><strong>{file.file_name}</strong><span>{(file.file_size / 1024 / 1024).toFixed(2)}MB · {new Date(file.created_at).toLocaleDateString('ko-KR')}</span></div><div><Button variant="secondary" onClick={() => downloadFile(file)}>다운로드</Button><Button variant="danger" onClick={() => removeFile(file)}>삭제</Button></div></div>)}</div>}</Card>
    <Modal isOpen={itemOpen} title="항목 추가" className="modal--wide" onClose={() => !adding && setItemOpen(false)}><form className="job-form" onSubmit={addItem}><Input label="항목 *" placeholder="예: 지원 동기" value={newItem.prompt} onChange={(e) => setNewItem((v) => ({ ...v, prompt: e.target.value }))} required /><label className="field"><span className="field__label">답변</span><textarea className="input textarea document-answer" value={newItem.answer} onChange={(e) => setNewItem((v) => ({ ...v, answer: e.target.value }))} /></label><div className="limit-row"><label className="field"><span className="field__label">글자 수 제한</span><select className="input select" value={newItem.limit_mode} onChange={(e) => setNewItem((v) => ({ ...v, limit_mode: e.target.value }))}><option value="none">제한 없음</option><option value="500">500자</option><option value="1000">1,000자</option><option value="custom">직접 입력</option></select></label>{newItem.limit_mode === 'custom' && <Input type="number" min="1" label="최대 글자 수" value={newItem.custom_limit} onChange={(e) => setNewItem((v) => ({ ...v, custom_limit: e.target.value }))} />}</div><NewItemCharacterCount item={newItem} />{itemError && <p className="form-error">{itemError}</p>}<div className="modal-actions"><Button type="button" variant="secondary" onClick={() => setItemOpen(false)}>취소</Button><Button disabled={adding}>{adding ? '추가 중...' : '추가'}</Button></div></form></Modal>
    <Modal isOpen={Boolean(itemToDelete)} title="항목 삭제" onClose={() => !deletingItem && setItemToDelete(null)}><div className="delete-confirm"><p><strong>{itemToDelete?.prompt}</strong> 항목을 삭제할까요?</p><p>작성한 답변도 함께 삭제되며 복구할 수 없습니다.</p><div className="modal-actions"><Button variant="secondary" disabled={deletingItem} onClick={() => setItemToDelete(null)}>취소</Button><Button variant="danger" disabled={deletingItem} onClick={confirmRemoveItem}>{deletingItem ? '삭제 중...' : '삭제'}</Button></div></div></Modal>
  </section>
}

function NewItemCharacterCount({ item }) {
  const count = countCharacters(item.answer)
  const max = item.limit_mode === 'none' ? null : item.limit_mode === 'custom' ? Number(item.custom_limit) || null : Number(item.limit_mode)
  const exceeded = max !== null && count > max
  const near = max !== null && count >= max * 0.9
  return <span className={`character-count ${exceeded ? 'character-count--over' : near ? 'character-count--near' : ''}`}>{max ? `${count.toLocaleString()} / ${max.toLocaleString()}자` : `현재 ${count.toLocaleString()}자`}</span>
}

function DocumentItem({ item, index, total, onSave, onDelete, onMove }) {
  const initialMode = item.max_characters == null ? 'none' : [500,1000].includes(item.max_characters) ? String(item.max_characters) : 'custom'
  const [prompt, setPrompt] = useState(item.prompt); const [answer, setAnswer] = useState(item.answer); const [mode, setMode] = useState(initialMode); const [custom, setCustom] = useState(initialMode === 'custom' ? String(item.max_characters) : ''); const [saving, setSaving] = useState(false)
  const max = mode === 'none' ? null : mode === 'custom' ? Number(custom) : Number(mode); const count = countCharacters(answer); const exceeded = max && count > max; const near = max && count >= max * .9
  async function save() { if (!prompt.trim() || (mode === 'custom' && (!max || max < 1))) return; setSaving(true); try { await onSave(item, { prompt: prompt.trim(), answer, max_characters: max }) } finally { setSaving(false) } }
  return <Card className="document-item"><div className="document-item-top"><span>항목 {index + 1}</span><div><Button variant="secondary" disabled={index === 0} onClick={() => onMove(index,-1)}>↑</Button><Button variant="secondary" disabled={index === total - 1} onClick={() => onMove(index,1)}>↓</Button><Button variant="danger" onClick={() => onDelete(item)}>삭제</Button></div></div><Input label="항목" value={prompt} onChange={(e) => setPrompt(e.target.value)} /><label className="field"><span className="field__label">답변</span><textarea className="input textarea document-answer" value={answer} onChange={(e) => setAnswer(e.target.value)} /></label><div className="document-item-footer"><div className="limit-inline"><select className="input select" value={mode} onChange={(e) => setMode(e.target.value)}><option value="none">제한 없음</option><option value="500">500자</option><option value="1000">1,000자</option><option value="custom">직접 입력</option></select>{mode === 'custom' && <input className="input" type="number" min="1" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="최대 글자 수" />}</div><span className={`character-count ${exceeded ? 'character-count--over' : near ? 'character-count--near' : ''}`}>{max ? `${count.toLocaleString()} / ${max.toLocaleString()}자` : `현재 ${count.toLocaleString()}자`}</span><Button disabled={saving} onClick={save}>{saving ? '저장 중...' : '저장'}</Button></div></Card>
}
export default DocumentDetailPage
