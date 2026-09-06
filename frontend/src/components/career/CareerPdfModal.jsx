import { useMemo, useState } from 'react'
import Button from '../ui/Button.jsx'
import Modal from '../ui/Modal.jsx'
import { exportCareerDocument } from '../../services/api.js'

const outputFormats = [
  ['pdf', 'PDF', '제출하거나 인쇄하기 좋은 고정 문서입니다.'],
  ['word', 'Word', '내용과 서식을 직접 수정할 수 있는 문서입니다.'],
  ['markdown', 'Markdown', 'AI에게 전달하거나 바로 복사하기 좋은 텍스트입니다.'],
]
const templates = [
  ['basic', '기본형', '대부분의 기업에 어울리는 단정한 구성'],
  ['modern', '모던형', '연한 파란색 포인트를 사용한 IT 친화적 구성'],
  ['bright', '라이트형', '밝은 민트색 포인트를 사용한 산뜻한 구성'],
]

const documentTypes = [
  ['summary', '요약 이력서', '핵심 정보를 1~2페이지로 간결하게 구성합니다.'],
  ['detailed', '상세 경력기술서', '담당 업무와 주요 성과를 중심으로 자세히 구성합니다.'],
  ['integrated', '통합 이력서', '기본 정보와 상세 경력을 한 문서에 담습니다.'],
]
const profileOptions = [
  ['photo','취업사진','photo_storage_path'], ['birth_date','생년월일','birth_date'], ['phone','휴대전화','phone'], ['email','이메일','email'],
  ['address','거주지','address'], ['address_detail','상세 주소','address_detail'], ['target_role','희망 직무','target_role'],
  ['github_url','GitHub','github_url'], ['linkedin_url','LinkedIn','linkedin_url'], ['portfolio_url','포트폴리오','portfolio_url'],
]
const sections = [
  ['educations','education_ids','학력',(x) => `${x.school_name} · ${x.major || ''}`],
  ['experiences','experience_ids','경력',(x) => `${x.company_name} · ${x.position}`],
  ['projects','project_ids','프로젝트',(x) => x.name],
  ['activities','activity_ids','교육·활동',(x) => x.name],
  ['certifications','certification_ids','자격증',(x) => x.name], ['awards','award_ids','수상',(x) => x.title],
  ['skills','skill_ids','보유 기술',(x) => x.name],
]
const presetFields = {
  summary: ['photo','birth_date','phone','email','address','target_role','github_url','portfolio_url'],
  detailed: ['phone','email','target_role','github_url','portfolio_url'],
  integrated: ['photo','birth_date','phone','email','address','target_role','github_url','linkedin_url','portfolio_url'],
}

function makePreset(type, data) {
  const included = new Set(sections.map(([key]) => key))
  const result = {
    document_type: type,
    profile_fields: presetFields[type].filter((field) => Boolean(data.profile?.[profileOptions.find((item) => item[0] === field)?.[2]])),
    experience_fields: type === 'summary' ? [] : ['responsibilities','achievements'].filter((field) => data.experiences.some((item) => item[field])),
    project_fields: (type === 'summary' ? ['technologies'] : ['description','technologies','achievements']).filter((field) => data.projects.some((item) => Array.isArray(item[field]) ? item[field].length : item[field])),
    activity_fields: (type === 'summary' ? [] : ['description','achievements']).filter((field) => data.activities.some((item) => item[field])),
  }
  sections.forEach(([key, requestKey]) => { result[requestKey] = included.has(key) ? data[key].map((x) => String(x.id)) : [] })
  return result
}

export default function CareerPdfModal({ open, onClose, token, data }) {
  const [format, setFormat] = useState('pdf'); const [template, setTemplate] = useState('basic'); const [type, setType] = useState('summary'); const [options, setOptions] = useState(() => makePreset('summary', data)); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('')
  const profile = data.profile || {}
  const selectedCount = useMemo(() => sections.reduce((sum, [, requestKey]) => sum + options[requestKey].length, 0), [options])

  function changeType(next) { const preset = makePreset(next, data); if (format === 'markdown') preset.profile_fields = preset.profile_fields.filter((field) => field !== 'photo'); setType(next); setOptions(preset); setError(''); setNotice('') }
  function changeFormat(next) {
    setFormat(next); setError(''); setNotice('')
    const preset = makePreset(type, data)
    if (next === 'markdown') preset.profile_fields = preset.profile_fields.filter((field) => field !== 'photo')
    setOptions(preset)
  }
  function toggleList(requestKey, id) { setOptions((current) => ({ ...current, [requestKey]: current[requestKey].includes(id) ? current[requestKey].filter((x) => x !== id) : [...current[requestKey], id] })) }
  function toggleSection(key, requestKey) { const ids = data[key].map((x) => String(x.id)); setOptions((current) => ({ ...current, [requestKey]: current[requestKey].length === ids.length ? [] : ids })) }
  function toggleField(field) { setOptions((current) => ({ ...current, profile_fields: current.profile_fields.includes(field) ? current.profile_fields.filter((x) => x !== field) : [...current.profile_fields, field] })) }
  async function download() {
    setBusy(true); setError(''); setNotice('')
    try { const result = await exportCareerDocument(token, format, { ...options, template }); const url = URL.createObjectURL(result.blob); const link = document.createElement('a'); link.href = url; link.download = result.fileName; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url) }
    catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  async function copyMarkdown() {
    setBusy(true); setError(''); setNotice('')
    try { const result = await exportCareerDocument(token, 'markdown', { ...options, template }); await navigator.clipboard.writeText(await result.blob.text()); setNotice('Markdown 내용을 클립보드에 복사했습니다.') }
    catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const formatLabel = outputFormats.find(([value]) => value === format)?.[1]
  return <Modal isOpen={open} title="문서 만들기" className="modal--pdf" closeDisabled={busy} onClose={() => !busy && onClose()}>
    <div className="pdf-export" aria-busy={busy}>
      <div className="pdf-export__body">
      <div className="pdf-option-section"><h3>출력 형식</h3><div className="document-choice-grid">{outputFormats.map(([value,label,description]) => <button type="button" className={format === value ? 'active' : ''} key={value} onClick={() => changeFormat(value)}><strong>{label}</strong><span>{description}</span></button>)}</div></div>
      <div className="pdf-option-section"><h3>문서 종류</h3><div className="pdf-type-grid">{documentTypes.map(([value,label,description]) => <button type="button" className={type === value ? 'active' : ''} key={value} onClick={() => changeType(value)}><strong>{label}</strong><span>{description}</span></button>)}</div></div>
      <div className={`pdf-option-section document-template-section ${format === 'markdown' ? 'is-disabled' : ''}`} aria-disabled={format === 'markdown'}><div className="pdf-option-heading"><h3>디자인 템플릿</h3>{format === 'markdown' && <small>Markdown은 디자인 템플릿을 사용하지 않습니다.</small>}</div><div className="document-choice-grid">{templates.map(([value,label,description]) => <button type="button" disabled={format === 'markdown'} className={template === value ? 'active' : ''} key={value} onClick={() => setTemplate(value)}><strong>{label}</strong><span>{description}</span></button>)}</div></div>
      <div className="pdf-option-section"><div className="pdf-option-heading"><h3>기본 정보</h3><Button type="button" variant="secondary" onClick={() => { const preset = makePreset(type, data); if (format === 'markdown') preset.profile_fields = preset.profile_fields.filter((field) => field !== 'photo'); setOptions(preset) }}>추천 설정으로 초기화</Button></div><div className="pdf-check-grid">{profileOptions.map(([field,label,key]) => { const unsupported = format === 'markdown' && field === 'photo'; const available = Boolean(profile[key]) && !unsupported; return <label className={!available ? 'is-unavailable' : ''} key={field}><input type="checkbox" disabled={!available} checked={available && options.profile_fields.includes(field)} onChange={() => toggleField(field)} /><span>{label}</span>{!available && <small>{unsupported ? 'Markdown에서 제외' : '입력된 정보 없음'}</small>}</label> })}</div></div>
      {sections.map(([key,requestKey,label,titleOf]) => <div className="pdf-option-section" key={key}><div className="pdf-option-heading"><label><input type="checkbox" disabled={!data[key].length} checked={data[key].length > 0 && options[requestKey].length === data[key].length} onChange={() => toggleSection(key, requestKey)} /><h3>{label}</h3><span>{options[requestKey].length}/{data[key].length}</span></label>{!data[key].length && <small>등록된 정보 없음</small>}</div>{data[key].length > 0 && <div className="pdf-item-list">{data[key].map((item) => <label key={item.id}><input type="checkbox" checked={options[requestKey].includes(String(item.id))} onChange={() => toggleList(requestKey, String(item.id))} /><span>{titleOf(item)}</span></label>)}</div>}</div>)}
      {(type === 'detailed' || type === 'integrated') && <div className="pdf-option-section"><h3>상세 내용</h3><div className="pdf-check-grid">{[['experience_fields','responsibilities','담당 업무','experiences'],['experience_fields','achievements','경력 주요 성과','experiences'],['project_fields','description','프로젝트 설명','projects'],['project_fields','technologies','사용 기술','projects'],['project_fields','achievements','프로젝트 주요 성과','projects'],['activity_fields','description','교육·활동 주요 내용','activities'],['activity_fields','achievements','교육·활동 주요 성과','activities']].map(([key,value,label,group]) => { const available = data[group].some((item) => Array.isArray(item[value]) ? item[value].length : item[value]); return <label className={!available ? 'is-unavailable' : ''} key={`${key}-${value}`}><input type="checkbox" disabled={!available} checked={available && options[key].includes(value)} onChange={() => setOptions((current) => ({ ...current, [key]: current[key].includes(value) ? current[key].filter((x) => x !== value) : [...current[key], value] }))} /><span>{label}</span>{!available && <small>입력된 정보 없음</small>}</label> })}</div></div>}
      </div>
      <div className="pdf-export__footer">
        <p className="pdf-selection-summary">기본 정보 {options.profile_fields.filter((field) => profile[profileOptions.find((x) => x[0] === field)?.[2]]).length}개 · 경력 자료 {selectedCount}개 선택</p>
        {notice && <p className="form-notice">{notice}</p>}{error && <p className="form-error">{error}</p>}<div className="modal-actions"><Button type="button" variant="secondary" disabled={busy} onClick={onClose}>취소</Button>{format === 'markdown' && <Button type="button" variant="secondary" disabled={busy || (!selectedCount && !options.profile_fields.length)} onClick={copyMarkdown}>내용 복사</Button>}<Button type="button" disabled={busy || (!selectedCount && !options.profile_fields.length)} onClick={download}>{formatLabel} 다운로드</Button></div>
      </div>
      {busy && <div className="pdf-export__loading" role="status"><span className="pdf-loading-spinner" aria-hidden="true" /><strong>{formatLabel} 문서를 생성하고 있습니다.</strong><small>잠시만 기다려 주세요.</small></div>}
    </div>
  </Modal>
}
