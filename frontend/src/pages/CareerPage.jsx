// 희망 직무와 경력·프로젝트·학력·자격증·수상·기술 정보를 한곳에서 관리합니다.

import { useCallback, useEffect, useMemo, useState } from 'react'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import { ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { createCareerEntry, deleteCareerEntry, getCareer, saveCareerProfile, updateCareerEntry } from '../services/api.js'

const initialData = { profile: null, experiences: [], projects: [], educations: [], certifications: [], awards: [], skills: [] }
const proficiencyLabels = { beginner: '입문', basic: '기초', practical: '실무 활용', advanced: '고급' }
const educationStatusLabels = { attending: '재학', graduated: '졸업', completed: '수료', leave: '휴학', withdrawn: '중퇴' }

const sections = {
  experiences: { title: '경력', add: '경력 추가', fields: [
    ['company_name', '회사명', 'text', true], ['position', '직무·직책', 'text', true], ['start_date', '시작일', 'date', true], ['end_date', '종료일', 'date'], ['is_current', '현재 재직 중', 'checkbox'], ['responsibilities', '담당 업무', 'textarea'], ['achievements', '주요 성과', 'textarea'],
  ], titleOf: (x) => `${x.company_name} · ${x.position}`, detailOf: (x) => x.responsibilities },
  projects: { title: '프로젝트', add: '프로젝트 추가', fields: [
    ['name', '프로젝트명', 'text', true], ['role', '담당 역할'], ['start_date', '시작일', 'date'], ['end_date', '종료일', 'date'], ['technologies', '사용 기술 (쉼표로 구분)', 'tags'], ['project_url', '프로젝트 URL', 'url'], ['description', '프로젝트 설명', 'textarea'], ['achievements', '주요 성과', 'textarea'],
  ], titleOf: (x) => x.name, detailOf: (x) => x.role || x.description },
  educations: { title: '학력', add: '학력 추가', fields: [
    ['school_name', '학교명', 'text', true], ['major', '전공'], ['degree', '학위'], ['start_date', '시작일', 'date'], ['end_date', '종료일', 'date'], ['status', '상태', 'educationStatus'], ['description', '추가 설명', 'textarea'],
  ], titleOf: (x) => x.school_name, detailOf: (x) => [x.major, x.degree].filter(Boolean).join(' · ') },
  certifications: { title: '자격증', add: '자격증 추가', fields: [
    ['name', '자격증명', 'text', true], ['issuer', '발급 기관'], ['acquired_date', '취득일', 'date'], ['expires_at', '만료일', 'date'], ['credential_id', '자격 번호'], ['credential_url', '확인 URL', 'url'],
  ], titleOf: (x) => x.name, detailOf: (x) => x.issuer },
  awards: { title: '수상', add: '수상 추가', fields: [
    ['title', '수상명', 'text', true], ['issuer', '수여 기관'], ['awarded_date', '수상일', 'date'], ['description', '수상 내용', 'textarea'],
  ], titleOf: (x) => x.title, detailOf: (x) => x.issuer },
  skills: { title: '보유 기술', add: '기술 추가', fields: [
    ['name', '기술명', 'text', true], ['category', '분류'], ['proficiency', '숙련도', 'proficiency'], ['months_experience', '사용 기간 (개월)', 'number'], ['last_used_at', '최근 사용일', 'date'], ['description', '활용 경험', 'textarea'],
  ], titleOf: (x) => x.name, detailOf: (x) => [x.category, proficiencyLabels[x.proficiency]].filter(Boolean).join(' · ') },
}

function emptyFor(section) {
  const result = {}
  sections[section].fields.forEach(([name, , type]) => { result[name] = type === 'checkbox' ? false : '' })
  if (section === 'skills') result.proficiency = 'beginner'
  if (section === 'educations') result.status = 'graduated'
  return result
}

function dateRange(item) {
  const start = item.start_date || item.acquired_date || item.awarded_date
  const end = item.is_current ? '현재' : item.end_date || item.expires_at
  if (!start && !end) return ''
  return [start, end].filter(Boolean).join(' ~ ')
}

function CareerPage() {
  const { session } = useAuth(); const token = session?.access_token
  const [data, setData] = useState(initialData); const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  const [profile, setProfile] = useState({ target_role: '', summary: '', career_goal: '', interests: '' }); const [profileSaving, setProfileSaving] = useState(false)
  const [editor, setEditor] = useState(null); const [deleteTarget, setDeleteTarget] = useState(null); const [saving, setSaving] = useState(false); const [formError, setFormError] = useState('')
  usePageHeader('Career')

  const load = useCallback(async () => {
    if (!token) return
    setLoading(true); setError('')
    try {
      const result = await getCareer(token); setData(result)
      setProfile({ target_role: result.profile?.target_role || '', summary: result.profile?.summary || '', career_goal: result.profile?.career_goal || '', interests: (result.profile?.interests || []).join(', ') })
    } catch (e) { setError(e.message) } finally { setLoading(false) }
  }, [token])
  useEffect(() => { load() }, [load])

  const skillNames = useMemo(() => new Set(data.skills.map((skill) => skill.name.toLowerCase())), [data.skills])
  async function submitProfile(event) {
    event.preventDefault(); setProfileSaving(true); setError('')
    try { await saveCareerProfile(token, { ...profile, target_role: profile.target_role.trim() || null, summary: profile.summary.trim() || null, career_goal: profile.career_goal.trim() || null, interests: profile.interests.split(',').map((x) => x.trim()).filter(Boolean) }); await load() }
    catch (e) { setError(e.message) } finally { setProfileSaving(false) }
  }
  function openEditor(section, item = null) {
    const values = item ? { ...emptyFor(section), ...item, technologies: (item.technologies || []).join(', ') } : emptyFor(section)
    setEditor({ section, item, values }); setFormError('')
  }
  function changeEditor(event) {
    const { name, value, type, checked } = event.target
    setEditor((current) => ({ ...current, values: { ...current.values, [name]: type === 'checkbox' ? checked : value, ...(name === 'is_current' && checked ? { end_date: '' } : {}) } }))
  }
  async function submitEntry(event) {
    event.preventDefault(); setSaving(true); setFormError('')
    const { section, item, values } = editor
    const body = {}; sections[section].fields.forEach(([name, , type]) => { let value = values[name]; if (type === 'tags') value = value.split(',').map((x) => x.trim()).filter(Boolean); else if (type === 'number') value = value === '' ? null : Number(value); else if (type !== 'checkbox' && value === '') value = null; body[name] = value })
    try { if (item) await updateCareerEntry(token, section, item.id, body); else await createCareerEntry(token, section, body); setEditor(null); await load() }
    catch (e) { setFormError(e.message) } finally { setSaving(false) }
  }
  async function confirmDelete() {
    setSaving(true); setFormError('')
    try { await deleteCareerEntry(token, deleteTarget.section, deleteTarget.item.id); setDeleteTarget(null); await load() }
    catch (e) { setFormError(e.message) } finally { setSaving(false) }
  }

  if (loading) return <Card><LoadingState message="Career 정보를 불러오는 중입니다." /></Card>
  if (error && !data.profile && !data.experiences.length) return <Card><ErrorState message={error} action={<Button onClick={load}>다시 시도</Button>} /></Card>
  return <section className="career-page">
    <Card title="커리어 프로필"><form className="career-profile-form" onSubmit={submitProfile}>
      <Input label="희망 직무" value={profile.target_role} onChange={(e) => setProfile({ ...profile, target_role: e.target.value })} placeholder="예: 프론트엔드 개발자" />
      <label className="field"><span className="field__label">관심 분야 (쉼표로 구분)</span><input className="input" value={profile.interests} onChange={(e) => setProfile({ ...profile, interests: e.target.value })} placeholder="예: React, 데이터 시각화" /></label>
      <label className="field career-profile-form__wide"><span className="field__label">소개</span><textarea className="input textarea" value={profile.summary} onChange={(e) => setProfile({ ...profile, summary: e.target.value })} /></label>
      <label className="field career-profile-form__wide"><span className="field__label">경력 목표</span><textarea className="input textarea" value={profile.career_goal} onChange={(e) => setProfile({ ...profile, career_goal: e.target.value })} /></label>
      {error && <p className="form-error career-profile-form__wide">{error}</p>}<div className="career-profile-form__actions"><Button disabled={profileSaving}>{profileSaving ? '저장 중...' : '프로필 저장'}</Button></div>
    </form></Card>
    {Object.entries(sections).map(([key, config]) => <Card key={key} className="career-section" title={`${config.title} ${data[key].length}`} action={<Button variant="secondary" onClick={() => openEditor(key)}>+ {config.add}</Button>}>
      {data[key].length === 0 ? <p className="career-empty">등록된 {config.title} 정보가 없습니다.</p> : <div className="career-list">{data[key].map((item) => <article className="career-item" key={item.id}><div className="career-item__body"><div className="career-item__title"><h3>{config.titleOf(item)}</h3>{key === 'skills' && <Badge tone="info">{proficiencyLabels[item.proficiency]}</Badge>}</div>{config.detailOf(item) && <p>{config.detailOf(item)}</p>}{dateRange(item) && <span className="career-item__date">{dateRange(item)}</span>}{item.technologies?.length > 0 && <div className="career-tags">{item.technologies.map((technology) => <Badge key={technology} tone={skillNames.has(technology.toLowerCase()) ? 'success' : 'default'}>{technology}</Badge>)}</div>}</div><div className="career-item__actions"><Button variant="secondary" onClick={() => openEditor(key, item)}>수정</Button><Button variant="danger" onClick={() => setDeleteTarget({ section: key, item, title: config.titleOf(item) })}>삭제</Button></div></article>)}</div>}
    </Card>)}
    <Modal isOpen={Boolean(editor)} title={editor ? `${sections[editor.section].title} ${editor.item ? '수정' : '추가'}` : ''} className="modal--wide" onClose={() => !saving && setEditor(null)}>{editor && <form className="job-form" onSubmit={submitEntry}><div className="form-grid form-grid--two">{sections[editor.section].fields.map(([name, label, type = 'text', required]) => type === 'textarea' ? <label className="field form-field--wide" key={name}><span className="field__label">{label}</span><textarea name={name} className="input textarea" value={editor.values[name] || ''} onChange={changeEditor} /></label> : type === 'checkbox' ? <label className="career-checkbox form-field--wide" key={name}><input name={name} type="checkbox" checked={Boolean(editor.values[name])} onChange={changeEditor} /> {label}</label> : type === 'proficiency' || type === 'educationStatus' ? <label className="field" key={name}><span className="field__label">{label}</span><select name={name} className="input select" value={editor.values[name]} onChange={changeEditor}>{Object.entries(type === 'proficiency' ? proficiencyLabels : educationStatusLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label> : <Input key={name} name={name} label={`${label}${required ? ' *' : ''}`} type={type === 'tags' ? 'text' : type} value={editor.values[name] ?? ''} onChange={changeEditor} required={required} disabled={name === 'end_date' && editor.values.is_current} />)}</div>{formError && <p className="form-error">{formError}</p>}<div className="modal-actions"><Button type="button" variant="secondary" onClick={() => setEditor(null)}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '저장'}</Button></div></form>}</Modal>
    <Modal isOpen={Boolean(deleteTarget)} title="정보 삭제" onClose={() => !saving && setDeleteTarget(null)}>{deleteTarget && <div><p><strong>{deleteTarget.title}</strong> 정보를 삭제할까요?</p>{formError && <p className="form-error">{formError}</p>}<div className="modal-actions"><Button variant="secondary" onClick={() => setDeleteTarget(null)}>취소</Button><Button variant="danger" onClick={confirmDelete} disabled={saving}>{saving ? '삭제 중...' : '삭제'}</Button></div></div>}</Modal>
  </section>
}

export default CareerPage
