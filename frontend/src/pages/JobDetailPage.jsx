// 채용공고의 상세정보를 확인하고 수정, 삭제, 즐겨찾기를 처리합니다.

import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import { ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { deleteJob, getJob, updateJob } from '../services/api.js'
import { statusMeta, statusOptions } from './JobsPage.jsx'

function SelectField({ id, label, children, ...props }) {
  return <label className="field" htmlFor={id}><span className="field__label">{label}</span><select id={id} className="input select" {...props}>{children}</select></label>
}

function toEditForm(job) {
  return {
    company_name: job.company_name ?? '', position: job.position ?? '', location: job.location ?? '',
    employment_type: job.employment_type ?? '', experience_level: job.experience_level ?? '',
    description: job.description ?? '', required_skills: (job.required_skills ?? []).join(', '),
    preferred_skills: (job.preferred_skills ?? []).join(', '), source_url: job.source_url ?? '',
    deadline: job.deadline ?? '', application_status: job.application_status,
    is_favorite: job.is_favorite,
  }
}

function formatDateTime(value) {
  if (!value) return '-'
  return new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function JobDetailPage() {
  const { jobId } = useParams()
  const { session } = useAuth()
  const navigate = useNavigate()
  const accessToken = session?.access_token
  const [job, setJob] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [savingQuick, setSavingQuick] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editForm, setEditForm] = useState(null)
  const [editError, setEditError] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const loadJob = useCallback(async () => {
    if (!accessToken) return
    setLoading(true)
    setError('')
    try {
      setJob(await getJob(accessToken, jobId))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [accessToken, jobId])

  useEffect(() => { loadJob() }, [loadJob])

  async function patchQuick(changes) {
    setSavingQuick(true)
    setActionError('')
    try {
      setJob(await updateJob(accessToken, jobId, changes))
    } catch (requestError) {
      setActionError(requestError.message)
    } finally {
      setSavingQuick(false)
    }
  }

  function openEdit() {
    setEditForm(toEditForm(job))
    setEditError('')
    setIsEditOpen(true)
  }

  function updateEditForm(event) {
    const { name, value, type, checked } = event.target
    setEditForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  async function handleEdit(event) {
    event.preventDefault()
    setEditError('')
    if (!editForm.company_name.trim() || !editForm.position.trim()) {
      setEditError('회사명과 직무명은 필수입니다.')
      return
    }

    const toSkills = (value) => value.split(',').map((skill) => skill.trim()).filter(Boolean)
    const payload = {
      ...editForm,
      company_name: editForm.company_name.trim(), position: editForm.position.trim(),
      location: editForm.location.trim() || null, employment_type: editForm.employment_type || null,
      experience_level: editForm.experience_level || null, description: editForm.description.trim() || null,
      required_skills: toSkills(editForm.required_skills), preferred_skills: toSkills(editForm.preferred_skills),
      source_url: editForm.source_url.trim() || null, deadline: editForm.deadline || null,
    }

    setSavingEdit(true)
    try {
      setJob(await updateJob(accessToken, jobId, payload))
      setIsEditOpen(false)
    } catch (requestError) {
      setEditError(requestError.message)
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteJob(accessToken, jobId)
      navigate('/jobs', { replace: true })
    } catch (requestError) {
      setDeleteError(requestError.message)
      setDeleting(false)
    }
  }

  if (loading) return <Card><LoadingState message="채용공고 상세 정보를 불러오는 중입니다." /></Card>
  if (error || !job) return <Card><ErrorState message={error || '채용공고를 찾을 수 없습니다.'} action={<div className="ui-row"><Link className="button button--secondary" to="/jobs">목록으로</Link><Button onClick={loadJob}>다시 시도</Button></div>} /></Card>

  const status = statusMeta[job.application_status] ?? statusMeta.interested

  return (
    <section>
      <Link className="back-link" to="/jobs">← 관심 공고 목록</Link>
      <div className="detail-heading">
        <div><p className="detail-company">{job.company_name}</p><h1>{job.position}</h1><div className="detail-badges"><Badge tone={status.tone}>{status.label}</Badge>{job.employment_type && <Badge>{job.employment_type}</Badge>}{job.experience_level && <Badge>{job.experience_level}</Badge>}</div></div>
        <div className="detail-actions"><Button variant="secondary" disabled={savingQuick} onClick={() => patchQuick({ is_favorite: !job.is_favorite })}>{job.is_favorite ? '★ 즐겨찾기 해제' : '☆ 즐겨찾기 추가'}</Button><Button variant="secondary" onClick={openEdit}>수정</Button><Button variant="danger" onClick={() => setIsDeleteOpen(true)}>삭제</Button></div>
      </div>

      {actionError && <p className="form-error" role="alert">{actionError}</p>}

      <div className="detail-grid">
        <Card title="지원 현황">
          <SelectField id="detail-status" label="지원 상태" value={job.application_status} disabled={savingQuick} onChange={(event) => patchQuick({ application_status: event.target.value })}>{statusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
          <dl className="detail-list"><div><dt>지역</dt><dd>{job.location || '미정'}</dd></div><div><dt>마감일</dt><dd>{job.deadline || '미정'}</dd></div><div><dt>등록일</dt><dd>{formatDateTime(job.created_at)}</dd></div><div><dt>수정일</dt><dd>{formatDateTime(job.updated_at)}</dd></div></dl>
        </Card>

        <div className="detail-main-column">
          <Card title="기술 요건">
            <section className="skill-section"><h3>필수 기술</h3>{job.required_skills.length ? <div className="skill-tags">{job.required_skills.map((skill) => <span key={skill}>{skill}</span>)}</div> : <p>등록된 필수 기술이 없습니다.</p>}</section>
            <section className="skill-section"><h3>우대 기술</h3>{job.preferred_skills.length ? <div className="skill-tags skill-tags--preferred">{job.preferred_skills.map((skill) => <span key={skill}>{skill}</span>)}</div> : <p>등록된 우대 기술이 없습니다.</p>}</section>
          </Card>
          <Card title="공고 설명"><div className="job-description">{job.description || '등록된 설명이 없습니다.'}</div></Card>
          {job.source_url && <Card title="공고 원문"><a className="source-link" href={job.source_url} target="_blank" rel="noreferrer">원문 공고 열기 ↗</a></Card>}
        </div>
      </div>

      <Modal isOpen={isEditOpen} title="관심 공고 수정" className="modal--wide" onClose={() => !savingEdit && setIsEditOpen(false)}>
        {editForm && <form className="job-form" onSubmit={handleEdit}>
          <div className="form-grid form-grid--two">
            <Input id="edit-company" name="company_name" label="회사명 *" value={editForm.company_name} onChange={updateEditForm} required />
            <Input id="edit-position" name="position" label="직무명 *" value={editForm.position} onChange={updateEditForm} required />
            <Input id="edit-location" name="location" label="지역" value={editForm.location} onChange={updateEditForm} />
            <SelectField id="edit-employment" name="employment_type" label="고용 형태" value={editForm.employment_type} onChange={updateEditForm}><option value="">선택 안 함</option><option value="정규직">정규직</option><option value="계약직">계약직</option><option value="인턴">인턴</option><option value="프리랜서">프리랜서</option><option value="파견직">파견직</option><option value="기타">기타</option></SelectField>
            <SelectField id="edit-experience" name="experience_level" label="경력 수준" value={editForm.experience_level} onChange={updateEditForm}><option value="">선택 안 함</option><option value="신입">신입</option><option value="경력">경력</option><option value="경력 무관">경력 무관</option></SelectField>
            <Input id="edit-deadline" name="deadline" label="마감일" type="date" value={editForm.deadline} onChange={updateEditForm} />
          </div>
          <Input id="edit-required-skills" name="required_skills" label="필수 기술" value={editForm.required_skills} onChange={updateEditForm} />
          <Input id="edit-preferred-skills" name="preferred_skills" label="우대 기술" value={editForm.preferred_skills} onChange={updateEditForm} />
          <Input id="edit-source-url" name="source_url" label="공고 원문 URL" type="url" value={editForm.source_url} onChange={updateEditForm} />
          <label className="field" htmlFor="edit-description"><span className="field__label">공고 설명</span><textarea id="edit-description" className="input textarea" name="description" rows="4" value={editForm.description} onChange={updateEditForm} /></label>
          <div className="form-grid form-grid--two form-grid--end"><SelectField id="edit-status" name="application_status" label="지원 상태" value={editForm.application_status} onChange={updateEditForm}>{statusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField><label className="checkbox-field checkbox-field--form"><input name="is_favorite" type="checkbox" checked={editForm.is_favorite} onChange={updateEditForm} /> 즐겨찾기에 추가</label></div>
          {editError && <p className="form-error" role="alert">{editError}</p>}
          <div className="modal-actions"><Button type="button" variant="secondary" disabled={savingEdit} onClick={() => setIsEditOpen(false)}>취소</Button><Button type="submit" disabled={savingEdit}>{savingEdit ? '저장 중...' : '변경사항 저장'}</Button></div>
        </form>}
      </Modal>

      <Modal isOpen={isDeleteOpen} title="관심 공고 삭제" onClose={() => !deleting && setIsDeleteOpen(false)}>
        <div className="delete-confirm"><p><strong>{job.company_name} · {job.position}</strong> 공고를 삭제하시겠습니까?</p><p>삭제한 공고는 복구할 수 없습니다.</p>{deleteError && <p className="form-error" role="alert">{deleteError}</p>}<div className="modal-actions"><Button variant="secondary" disabled={deleting} onClick={() => setIsDeleteOpen(false)}>취소</Button><Button variant="danger" disabled={deleting} onClick={handleDelete}>{deleting ? '삭제 중...' : '삭제'}</Button></div></div>
      </Modal>
    </section>
  )
}

export default JobDetailPage
