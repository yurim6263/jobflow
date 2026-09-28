// 채용공고 목록을 검색·필터링하고 공고를 등록하거나 즐겨찾기합니다.

import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import DeadlineBadge from '../components/ui/DeadlineBadge.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import Select from '../components/ui/Select.jsx'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { createJob, getJobs, updateJob } from '../services/api.js'
import { queryKeys } from '../services/queryClient.js'
import { formatListLocation } from '../utils/location.js'

const PAGE_SIZE = 10
export const statusOptions = [
  ['interested', '검토 중'], ['preparing', '지원 준비'], ['applied', '지원 완료'],
]
export const statusMeta = {
  interested: { label: '검토 중', tone: 'info' }, preparing: { label: '지원 준비', tone: 'warning' },
  applied: { label: '지원 완료', tone: 'info' },
}
const initialForm = {
  company_name: '', position: '', location: '', employment_type: '', experience_level: '',
  description: '', required_skills: '', preferred_skills: '', source_url: '', deadline: '',
  is_favorite: false, application_status: 'interested',
}

function SelectField({ id, label, options, value, onChange, name }) {
  return <Select id={id} label={label} options={options} value={value} name={name} onChange={onChange} />
}

function JobsPage() {
  const { session, user } = useAuth()
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [form, setForm] = useState(initialForm)
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [favoriteOnly, setFavoriteOnly] = useState(false)
  const [sortOption, setSortOption] = useState('deadline:asc')
  const [page, setPage] = useState(1)
  const [favoriteUpdatingId, setFavoriteUpdatingId] = useState(null)
  const [favoriteError, setFavoriteError] = useState('')

  usePageHeader('관심 공고')

  const accessToken = session?.access_token
  const [sort, order] = sortOption.split(':')
  const queryParams = useMemo(() => ({
    search, application_status: statusFilter, is_favorite: favoriteOnly ? true : undefined,
    sort, order, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE,
  }), [search, statusFilter, favoriteOnly, sort, order, page])
  const jobsQuery = useQuery({
    queryKey: queryKeys.jobs(user?.id, queryParams),
    queryFn: () => getJobs(accessToken, queryParams),
    enabled: Boolean(accessToken && user?.id),
    placeholderData: (previousData) => previousData,
  })
  const jobs = jobsQuery.data?.items ?? []
  const total = jobsQuery.data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const loading = jobsQuery.isPending
  const error = jobsQuery.error?.message || ''

  useEffect(() => { setPage(1) }, [search, statusFilter, favoriteOnly, sortOption])

  const resultDescription = useMemo(() => total === 0 ? '등록된 공고가 없습니다.' : `총 ${total}개의 공고`, [total])

  function updateForm(event) {
    const { name, value, type, checked } = event.target
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  function handleSearch(event) {
    event.preventDefault()
    setSearch(searchInput.trim())
  }

  async function handleCreate(event) {
    event.preventDefault()
    setFormError('')
    if (!form.company_name.trim() || !form.position.trim()) {
      setFormError('회사명과 직무명은 필수입니다.')
      return
    }
    const toSkills = (value) => value.split(',').map((skill) => skill.trim()).filter(Boolean)
    const payload = {
      ...form,
      company_name: form.company_name.trim(), position: form.position.trim(),
      location: form.location.trim() || null, employment_type: form.employment_type || null,
      experience_level: form.experience_level || null, description: form.description.trim() || null,
      required_skills: toSkills(form.required_skills), preferred_skills: toSkills(form.preferred_skills),
      source_url: form.source_url.trim() || null, deadline: form.deadline || null,
    }
    setSubmitting(true)
    try {
      await createJob(accessToken, payload)
      setForm(initialForm)
      setIsModalOpen(false)
      setPage(1)
    } catch (requestError) {
      setFormError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function toggleFavorite(job) {
    setFavoriteUpdatingId(job.id)
    setFavoriteError('')
    try {
      await updateJob(accessToken, job.id, { is_favorite: !job.is_favorite })
      await jobsQuery.refetch()
    } catch (requestError) {
      setFavoriteError(requestError.message)
    } finally {
      setFavoriteUpdatingId(null)
    }
  }

  return (
    <section className="jobs-page">
      <Card className="jobs-toolbar">
        <form className="jobs-search" onSubmit={handleSearch}>
          <input className="input" type="search" placeholder="회사명 또는 직무명 검색" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
          <Button type="submit" variant="secondary">검색</Button>
        </form>
        <div className="jobs-filters">
          <div className="jobs-filter-group">
            <Select ariaLabel="지원 상태 필터" options={[{ value: '', label: '전체 상태' }, ...statusOptions.map(([value, label]) => ({ value, label }))]} value={statusFilter} onChange={setStatusFilter} placeholder="전체 상태" />
            <Select ariaLabel="정렬" options={[{ value: 'deadline:asc', label: '마감일 빠른순' }, { value: 'deadline:desc', label: '마감일 늦은순' }, { value: 'created_at:desc', label: '최근 등록순' }, { value: 'created_at:asc', label: '오래된 등록순' }, { value: 'company_name:asc', label: '회사명순' }]} value={sortOption} onChange={setSortOption} />
            <button className={`favorite-filter ${favoriteOnly ? 'favorite-filter--active' : ''}`} type="button" aria-pressed={favoriteOnly} onClick={() => setFavoriteOnly((current) => !current)}><span aria-hidden="true">{favoriteOnly ? '★' : '☆'}</span> 즐겨찾기</button>
          </div>
        </div>
      </Card>

      <div className="list-heading"><span>{resultDescription}</span><Button onClick={() => setIsModalOpen(true)}>+ 관심 공고 등록</Button></div>
      {favoriteError && <p className="form-error jobs-action-error" role="alert">{favoriteError}</p>}
      {loading ? <Card><LoadingState message="채용공고를 불러오는 중입니다." /></Card> :
        error ? <Card><ErrorState message={error} action={<Button variant="secondary" onClick={() => jobsQuery.refetch()}>다시 시도</Button>} /></Card> :
          jobs.length === 0 ? <Card><EmptyState title={search || statusFilter || favoriteOnly ? '조건에 맞는 공고가 없습니다.' : '아직 등록된 공고가 없습니다.'} description="새 공고를 등록해 지원 준비를 시작해보세요." action={<Button onClick={() => setIsModalOpen(true)}>관심 공고 등록</Button>} /></Card> :
            <div className="jobs-list">{jobs.map((job) => {
              const meta = statusMeta[job.application_status] ?? statusMeta.interested
              return <article className="card job-card" key={job.id}>
                <Link className="job-card-link" to={`/jobs/${job.id}`}>
                  <div className="job-card__main">
                    <div className="job-card__title-row"><div><p className="job-card__company">{job.company_name}</p><h2>{job.position}</h2></div></div>
                    <div className="job-card__badges"><Badge tone={meta.tone}>{meta.label}</Badge>{job.employment_type && <Badge>{job.employment_type}</Badge>}{job.experience_level && <Badge>{job.experience_level}</Badge>}</div>
                    {job.required_skills.length > 0 && <div className="job-card__skills">{job.required_skills.slice(0, 5).map((skill) => <span key={skill}>#{skill}</span>)}</div>}
                  </div>
                </Link>
                <div className="job-card__aside">
                  <button className={`favorite-button ${job.is_favorite ? 'favorite-button--active' : ''}`} type="button" disabled={favoriteUpdatingId === job.id} onClick={() => toggleFavorite(job)} aria-label={job.is_favorite ? '즐겨찾기 해제' : '즐겨찾기 추가'} aria-pressed={job.is_favorite}>{job.is_favorite ? '★' : '☆'}</button>
                  <Link className="job-card__meta" to={`/jobs/${job.id}`}><span className="job-card__location">{formatListLocation(job.location)}</span><DeadlineBadge value={job.deadline} /></Link>
                </div>
              </article>
            })}</div>}

      {!loading && !error && totalPages > 1 && <nav className="pagination" aria-label="채용공고 페이지"><Button variant="secondary" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>이전</Button><span>{page} / {totalPages}</span><Button variant="secondary" disabled={page === totalPages} onClick={() => setPage((current) => current + 1)}>다음</Button></nav>}

      <Modal isOpen={isModalOpen} title="관심 공고 등록" className="modal--wide" onClose={() => !submitting && setIsModalOpen(false)}>
        <form className="job-form" onSubmit={handleCreate}>
          <div className="form-grid form-grid--two">
            <Input id="job-company" name="company_name" label="회사명 *" value={form.company_name} onChange={updateForm} required />
            <Input id="job-position" name="position" label="직무명 *" value={form.position} onChange={updateForm} required />
            <Input id="job-location" name="location" label="지역" value={form.location} onChange={updateForm} />
            <SelectField id="job-employment" name="employment_type" label="고용 형태" value={form.employment_type} onChange={(value)=>setForm((current)=>({...current,employment_type:value}))} options={['','정규직','계약직','인턴','프리랜서','파견직','기타'].map((value)=>({value,label:value||'선택 안 함'}))} />
            <SelectField id="job-experience" name="experience_level" label="경력 수준" value={form.experience_level} onChange={(value)=>setForm((current)=>({...current,experience_level:value}))} options={['','신입','경력','경력 무관'].map((value)=>({value,label:value||'선택 안 함'}))} />
            <Input id="job-deadline" name="deadline" label="마감일" type="date" value={form.deadline} onChange={updateForm} />
          </div>
          <Input id="job-required-skills" name="required_skills" label="필수 기술" placeholder="React, Python처럼 쉼표로 구분" value={form.required_skills} onChange={updateForm} />
          <Input id="job-preferred-skills" name="preferred_skills" label="우대 기술" placeholder="AWS, Docker처럼 쉼표로 구분" value={form.preferred_skills} onChange={updateForm} />
          <Input id="job-source-url" name="source_url" label="공고 원문 URL" type="url" placeholder="https://example.com/job" value={form.source_url} onChange={updateForm} />
          <label className="field" htmlFor="job-description"><span className="field__label">공고 설명</span><textarea id="job-description" className="input textarea" name="description" rows="4" value={form.description} onChange={updateForm} /></label>
          <div className="form-grid form-grid--two form-grid--end"><SelectField id="job-status" name="application_status" label="지원 상태" value={form.application_status} onChange={(value)=>setForm((current)=>({...current,application_status:value}))} options={statusOptions.map(([value,label])=>({value,label}))} /><label className="checkbox-field checkbox-field--form"><input name="is_favorite" type="checkbox" checked={form.is_favorite} onChange={updateForm} /> 즐겨찾기에 추가</label></div>
          {formError && <p className="form-error" role="alert">{formError}</p>}
          <div className="modal-actions"><Button type="button" variant="secondary" disabled={submitting} onClick={() => setIsModalOpen(false)}>취소</Button><Button type="submit" disabled={submitting}>{submitting ? '등록 중...' : '등록'}</Button></div>
        </form>
      </Modal>
    </section>
  )
}

export default JobsPage
