// 희망 직무와 경력·프로젝트·학력·자격증·수상·기술 정보를 한곳에서 관리합니다.

import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import Select from '../components/ui/Select.jsx'
import FileDropZone from '../components/ui/FileDropZone.jsx'
import CareerFileManager from '../components/career/CareerFileManager.jsx'
import CareerPdfModal from '../components/career/CareerPdfModal.jsx'
import { ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { createCareerEntry, deleteCareerEntry, getCareer, saveCareerProfile, updateCareerEntry } from '../services/api.js'
import { queryKeys } from '../services/queryClient.js'
import { supabase } from '../services/supabase.js'
import { downloadStorageFile } from '../utils/downloadStorageFile.js'

const initialData = { profile: null, educations: [], experiences: [], projects: [], activities: [], skills: [], certifications: [], awards: [] }
const proficiencyLabels = { beginner: '입문', basic: '기초', practical: '실무 활용', advanced: '고급' }
const educationStatusLabels = { attending: '재학', graduated: '졸업', completed: '수료', leave: '휴학', withdrawn: '중퇴' }
const activityTypeLabels = { education: '교육', academy: '아카데미', bootcamp: '부트캠프', hackathon: '해커톤', seminar: '세미나', other: '기타' }

function formatPhoneNumber(value) {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.startsWith('02')) {
    if (digits.length <= 2) return digits
    if (digits.length <= 5) return `${digits.slice(0, 2)}-${digits.slice(2)}`
    if (digits.length <= 9) return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`
    return `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6)}`
  }
  if (digits.length <= 3) return digits
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`
  return `${digits.slice(0, 3)}-${digits.slice(3, digits.length - 4)}-${digits.slice(-4)}`
}

const sections = {
  educations: { title: '학력', add: '학력 추가', fields: [
    ['school_name', '학교명', 'text', true], ['major', '전공'], ['degree', '학위'], ['start_date', '입학일', 'date'], ['end_date', '졸업(예정)일', 'date'], ['status', '상태', 'educationStatus'], ['description', '추가 설명', 'textarea'],
  ], titleOf: (x) => x.school_name, detailOf: (x) => [x.major, x.degree].filter(Boolean).join(' · ') },
  experiences: { title: '경력', add: '경력 추가', fields: [
    ['company_name', '회사명', 'text', true], ['position', '직무·직책', 'text', true], ['start_date', '시작일', 'date', true], ['end_date', '종료일', 'date'], ['is_current', '현재 재직 중', 'checkbox'], ['responsibilities', '담당 업무', 'textarea'], ['achievements', '주요 성과', 'textarea'],
  ], titleOf: (x) => `${x.company_name} · ${x.position}`, detailOf: (x) => x.responsibilities },
  projects: { title: '프로젝트', add: '프로젝트 추가', fields: [
    ['name', '프로젝트명', 'text', true], ['role', '담당 역할'], ['start_date', '시작일', 'date'], ['end_date', '종료일', 'date'], ['technologies', '사용 기술 (쉼표로 구분)', 'tags'], ['project_url', '프로젝트 URL', 'url'], ['description', '프로젝트 설명', 'textarea'], ['achievements', '주요 성과', 'textarea'],
  ], titleOf: (x) => x.name, detailOf: (x) => x.role || x.description },
  activities: { title: '교육·활동', add: '교육·활동 추가', fields: [
    ['activity_type', '활동 구분', 'activityType', true], ['name', '교육·활동명', 'text', true], ['organizer', '주관 기관'], ['start_date', '시작일', 'date'], ['end_date', '종료일', 'date'], ['role', '참여 역할'], ['activity_url', '관련 URL', 'url'], ['description', '주요 내용', 'textarea'], ['achievements', '주요 성과', 'textarea'],
  ], titleOf: (x) => x.name, detailOf: (x) => [activityTypeLabels[x.activity_type], x.organizer, x.role].filter(Boolean).join(' · ') },
  certifications: { title: '자격증', add: '자격증 추가', fields: [
    ['name', '자격증명', 'text', true], ['issuer', '발급 기관'], ['acquired_date', '취득일', 'date'], ['expires_at', '만료일', 'date'], ['credential_id', '자격 번호'], ['credential_url', '확인 URL', 'url'],
  ], titleOf: (x) => x.name, detailOf: (x) => x.issuer },
  awards: { title: '수상', add: '수상 추가', fields: [
    ['title', '수상명', 'text', true], ['issuer', '수여 기관'], ['awarded_date', '수상일', 'date'], ['credential_url', '확인 URL', 'url'], ['description', '수상 내용', 'textarea'],
  ], titleOf: (x) => x.title, detailOf: (x) => x.issuer },
  skills: { title: '보유 기술', add: '기술 추가', fields: [
    ['name', '기술명', 'text', true], ['category', '분류'], ['proficiency', '숙련도', 'proficiency'], ['months_experience', '사용 기간', 'duration'], ['description', '활용 경험', 'textarea'],
  ], titleOf: (x) => x.name, detailOf: (x) => [x.category, proficiencyLabels[x.proficiency]].filter(Boolean).join(' · ') },
}

function emptyFor(section) {
  const result = {}
  sections[section].fields.forEach(([name, , type]) => { result[name] = type === 'checkbox' ? false : '' })
  if (section === 'skills') { result.proficiency = 'beginner'; result.months_experience = 0 }
  if (section === 'educations') result.status = 'graduated'
  if (section === 'activities') result.activity_type = 'education'
  return result
}

function dateRange(item) {
  const start = item.start_date || item.acquired_date || item.awarded_date
  const end = item.is_current ? '현재' : item.end_date || item.expires_at
  if (!start && !end) return ''
  return [start, end].filter(Boolean).join(' ~ ')
}

function CareerPage() {
  const { session, user } = useAuth(); const token = session?.access_token
  const [actionError, setActionError] = useState('')
  const profileInitializedRef = useRef(false)
  const emptyProfile = { full_name: '', birth_date: '', phone: '', email: '', address: '', address_detail: '', target_role: '', github_url: '', linkedin_url: '', portfolio_url: '', photo_storage_path: null, photo_file_name: null, photo_mime_type: null }
  const [profile, setProfile] = useState(emptyProfile); const [profileSaving, setProfileSaving] = useState(false)
  const [photoUrl, setPhotoUrl] = useState(''); const [photoBusy, setPhotoBusy] = useState(false)
  const [editor, setEditor] = useState(null); const [deleteTarget, setDeleteTarget] = useState(null); const [saving, setSaving] = useState(false); const [formError, setFormError] = useState('')
  const [pdfOpen, setPdfOpen] = useState(false)
  usePageHeader('경력 관리')

  const careerQuery = useQuery({ queryKey: queryKeys.career(user?.id), queryFn: () => getCareer(token), enabled: Boolean(token && user?.id) })
  const data = careerQuery.data ?? initialData
  const loading = careerQuery.isPending
  const error = actionError || careerQuery.error?.message || ''
  useEffect(() => { profileInitializedRef.current = false }, [user?.id])
  useEffect(() => {
    if (careerQuery.data && !profileInitializedRef.current) {
      setProfile({ ...emptyProfile, email: user?.email || '', ...(careerQuery.data.profile || {}) })
      profileInitializedRef.current = true
    }
  }, [careerQuery.data, user?.email])
  async function refreshCareer() {
    const result = await careerQuery.refetch()
    if (result.data) setProfile({ ...emptyProfile, email: user?.email || '', ...(result.data.profile || {}) })
  }
  useEffect(() => {
    if (!profile.photo_storage_path) { setPhotoUrl(''); return }
    supabase.storage.from('career-files').createSignedUrl(profile.photo_storage_path, 3600).then(({ data }) => setPhotoUrl(data?.signedUrl || ''))
  }, [profile.photo_storage_path])

  const skillNames = useMemo(() => new Set(data.skills.map((skill) => skill.name.toLowerCase())), [data.skills])
  async function submitProfile(event) {
    event.preventDefault(); setProfileSaving(true); setActionError('')
    try { await saveCareerProfile(token, Object.fromEntries(Object.entries(profile).map(([key, value]) => [key, typeof value === 'string' ? value.trim() || null : value]))); await refreshCareer() }
    catch (e) { setActionError(e.message) } finally { setProfileSaving(false) }
  }
  async function uploadPhoto(file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setActionError('사진은 JPG, PNG, WebP 파일만 사용할 수 있습니다.'); return }
    if (file.size > 5 * 1024 * 1024) { setActionError('사진 크기는 5MB 이하여야 합니다.'); return }
    const path = `${user.id}/profile/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    setPhotoBusy(true); setActionError('')
    try {
      const oldPath = profile.photo_storage_path
      const { error: uploadError } = await supabase.storage.from('career-files').upload(path, file)
      if (uploadError) throw uploadError
      await saveCareerProfile(token, { ...profile, photo_storage_path: path, photo_file_name: file.name, photo_mime_type: file.type })
      if (oldPath) await supabase.storage.from('career-files').remove([oldPath])
      await refreshCareer()
    } catch (e) { await supabase.storage.from('career-files').remove([path]); setActionError(e.message) } finally { setPhotoBusy(false) }
  }
  async function downloadPhoto() {
    try { await downloadStorageFile(supabase, 'career-files', profile.photo_storage_path, profile.photo_file_name || 'profile-photo') }
    catch (e) { setActionError(e.message || '사진 다운로드에 실패했습니다.') }
  }
  async function deletePhoto() {
    setPhotoBusy(true)
    try { const path = profile.photo_storage_path; await saveCareerProfile(token, { ...profile, photo_storage_path: null, photo_file_name: null, photo_mime_type: null }); if (path) await supabase.storage.from('career-files').remove([path]); await refreshCareer() }
    catch (e) { setActionError(e.message) } finally { setPhotoBusy(false) }
  }
  function openEditor(section, item = null) {
    const values = item ? { ...emptyFor(section), ...item, technologies: (item.technologies || []).join(', ') } : emptyFor(section)
    if (section === 'skills' && values.months_experience == null) values.months_experience = 0
    setEditor({ section, item, values }); setFormError('')
  }
  function changeEditor(event) {
    const { name, value, type, checked } = event.target
    setEditor((current) => ({ ...current, values: { ...current.values, [name]: type === 'checkbox' ? checked : value, ...(name === 'is_current' && checked ? { end_date: '' } : {}) } }))
  }
  function changeEditorValue(name, value) {
    setEditor((current) => ({ ...current, values: { ...current.values, [name]: value } }))
  }
  function adjustMonths(amount) {
    setEditor((current) => ({ ...current, values: { ...current.values, months_experience: Math.min(1200, Math.max(0, Number(current.values.months_experience || 0) + amount)) } }))
  }
  async function submitEntry(event) {
    event.preventDefault(); setSaving(true); setFormError('')
    const { section, item, values } = editor
    const body = {}; sections[section].fields.forEach(([name, , type]) => { let value = values[name]; if (type === 'tags') value = value.split(',').map((x) => x.trim()).filter(Boolean); else if (type === 'number') value = value === '' ? null : Number(value); else if (type !== 'checkbox' && value === '') value = null; body[name] = value })
    try { if (item) await updateCareerEntry(token, section, item.id, body); else await createCareerEntry(token, section, body); setEditor(null); await refreshCareer() }
    catch (e) { setFormError(e.message) } finally { setSaving(false) }
  }
  async function confirmDelete() {
    setSaving(true); setFormError('')
    try { await deleteCareerEntry(token, deleteTarget.section, deleteTarget.item.id); setDeleteTarget(null); await refreshCareer() }
    catch (e) { setFormError(e.message) } finally { setSaving(false) }
  }

  if (loading) return <Card><LoadingState message="경력 정보를 불러오는 중입니다." /></Card>
  if (error && !data.profile && !data.experiences.length) return <Card><ErrorState message={error} action={<Button onClick={() => careerQuery.refetch()}>다시 시도</Button>} /></Card>
  return <section className="career-page">
    <div className="career-page__toolbar"><Button onClick={() => setPdfOpen(true)}>문서 만들기</Button></div>
    <Card title="기본 정보"><div className="career-profile-layout">
      <div className="career-photo-panel">
        <FileDropZone className="file-drop-zone--photo" accept=".jpg,.jpeg,.png,.webp" disabled={photoBusy} onFile={uploadPhoto}>{photoUrl ? <img src={photoUrl} alt="취업사진" /> : <><strong>취업사진</strong><span>사진을 끌어 놓거나 선택</span></>}</FileDropZone>
        {photoUrl && <><Button type="button" variant="secondary" disabled={photoBusy} onClick={downloadPhoto}>사진 다운로드</Button><Button type="button" variant="danger" disabled={photoBusy} onClick={deletePhoto}>사진 삭제</Button></>}
      </div>
      <form className="career-profile-form" onSubmit={submitProfile}>
        <Input label="이름" value={profile.full_name || ''} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} />
        <Input label="생년월일" type="date" value={profile.birth_date || ''} onChange={(e) => setProfile({ ...profile, birth_date: e.target.value })} />
        <Input label="휴대전화" type="tel" inputMode="numeric" value={profile.phone || ''} onChange={(e) => setProfile({ ...profile, phone: formatPhoneNumber(e.target.value) })} placeholder="010-0000-0000" />
        <Input label="이메일" type="email" value={profile.email || ''} onChange={(e) => setProfile({ ...profile, email: e.target.value })} />
        <Input label="거주지" value={profile.address || ''} onChange={(e) => setProfile({ ...profile, address: e.target.value })} placeholder="예: 서울특별시 강남구" />
        <Input label="상세 주소" value={profile.address_detail || ''} onChange={(e) => setProfile({ ...profile, address_detail: e.target.value })} />
        <Input label="희망 직무" value={profile.target_role || ''} onChange={(e) => setProfile({ ...profile, target_role: e.target.value })} placeholder="예: 프론트엔드 개발자" />
        <Input label="GitHub" type="url" value={profile.github_url || ''} onChange={(e) => setProfile({ ...profile, github_url: e.target.value })} />
        <Input label="LinkedIn" type="url" value={profile.linkedin_url || ''} onChange={(e) => setProfile({ ...profile, linkedin_url: e.target.value })} />
        <Input label="포트폴리오 URL" type="url" value={profile.portfolio_url || ''} onChange={(e) => setProfile({ ...profile, portfolio_url: e.target.value })} />
        {error && <p className="form-error career-profile-form__wide">{error}</p>}<div className="career-profile-form__actions"><Button disabled={profileSaving}>{profileSaving ? '저장 중...' : '기본 정보 저장'}</Button></div>
      </form>
    </div></Card>
    {Object.entries(sections).map(([key, config]) => <Card key={key} className="career-section" title={`${config.title} ${data[key].length}`} action={<Button variant="secondary" onClick={() => openEditor(key)}>+ {config.add}</Button>}>
      {data[key].length === 0 ? <p className="career-empty">등록된 {config.title} 정보가 없습니다.</p> : <div className="career-list">{data[key].map((item) => <article className="career-item" key={item.id}>
        <div className="career-item__main">
          <div className="career-item__body">
            <div className="career-item__title"><h3>{config.titleOf(item)}</h3>{key === 'skills' && <Badge tone="info">{proficiencyLabels[item.proficiency]}</Badge>}</div>
            {config.detailOf(item) && <p>{config.detailOf(item)}</p>}
            {dateRange(item) && <span className="career-item__date">{dateRange(item)}</span>}
            {item.technologies?.length > 0 && <div className="career-tags">{item.technologies.map((technology) => <Badge key={technology} tone={skillNames.has(technology.toLowerCase()) ? 'success' : 'default'}>{technology}</Badge>)}</div>}
          </div>
          <div className="career-item__actions"><Button variant="secondary" onClick={() => openEditor(key, item)}>수정</Button><Button variant="danger" onClick={() => setDeleteTarget({ section: key, item, title: config.titleOf(item) })}>삭제</Button></div>
        </div>
        {(key === 'certifications' || key === 'awards' || key === 'activities') && <CareerFileManager token={token} userId={user.id} section={key} item={item} onChanged={refreshCareer} />}
      </article>)}</div>}
    </Card>)}
    <Modal isOpen={Boolean(editor)} title={editor ? `${sections[editor.section].title} ${editor.item ? '수정' : '추가'}` : ''} className="modal--wide" onClose={() => !saving && setEditor(null)}>{editor && <form className="job-form" onSubmit={submitEntry}><div className="form-grid form-grid--two">{sections[editor.section].fields.map(([name, label, type = 'text', required]) => type === 'textarea' ? <label className="field form-field--wide" key={name}><span className="field__label">{label}</span><textarea name={name} className="input textarea" value={editor.values[name] || ''} onChange={changeEditor} /></label> : type === 'checkbox' ? <label className="career-checkbox form-field--wide" key={name}><input name={name} type="checkbox" checked={Boolean(editor.values[name])} onChange={changeEditor} /> {label}</label> : type === 'proficiency' || type === 'educationStatus' || type === 'activityType' ? <Select key={name} name={name} label={label} options={Object.entries(type === 'proficiency' ? proficiencyLabels : type === 'educationStatus' ? educationStatusLabels : activityTypeLabels).map(([value, text]) => ({ value, label: text }))} value={editor.values[name]} onChange={(value) => changeEditorValue(name, value)} /> : type === 'duration' ? <label className="field" key={name}><span className="field__label">{label}</span><span className="month-stepper"><button type="button" onClick={() => adjustMonths(-1)} disabled={Number(editor.values[name] || 0) === 0} aria-label="사용 기간 1개월 줄이기">−</button><strong>{Number(editor.values[name] || 0)}</strong><button type="button" onClick={() => adjustMonths(1)} aria-label="사용 기간 1개월 늘리기">＋</button><span>개월</span></span></label> : <Input key={name} name={name} label={`${label}${required ? ' *' : ''}`} type={type === 'tags' ? 'text' : type} value={editor.values[name] ?? ''} onChange={changeEditor} required={required} disabled={name === 'end_date' && editor.values.is_current} />)}</div>{formError && <p className="form-error">{formError}</p>}<div className="modal-actions"><Button type="button" variant="secondary" onClick={() => setEditor(null)}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '저장'}</Button></div></form>}</Modal>
    <Modal isOpen={Boolean(deleteTarget)} title="정보 삭제" onClose={() => !saving && setDeleteTarget(null)}>{deleteTarget && <div><p><strong>{deleteTarget.title}</strong> 정보를 삭제할까요?</p>{formError && <p className="form-error">{formError}</p>}<div className="modal-actions"><Button variant="secondary" onClick={() => setDeleteTarget(null)}>취소</Button><Button variant="danger" onClick={confirmDelete} disabled={saving}>{saving ? '삭제 중...' : '삭제'}</Button></div></div>}</Modal>
    <CareerPdfModal open={pdfOpen} onClose={() => setPdfOpen(false)} token={token} data={data} />
  </section>
}

export default CareerPage
