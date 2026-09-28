import Input from '../ui/Input.jsx'
import Select from '../ui/Select.jsx'

export const JOB_IMPORT_STATUS_LABELS = {
  new: '검토 전',
  saved: '관심 공고 저장 완료',
}

export const JOB_IMPORT_STATUS_TONES = { new: 'info', saved: 'success' }

const employmentTypes = ['', '정규직', '계약직', '인턴', '프리랜서', '파견직', '기타']

export const EMPTY_JOB_POSITION = {
  company_name: '',
  position: '',
  location: '',
  employment_type: '',
  experience_level: '',
  description: '',
  required_skills: '',
  preferred_skills: '',
  deadline: '',
}

export function toPositionForm(item = {}) {
  return {
    ...EMPTY_JOB_POSITION,
    ...item,
    required_skills: (item.required_skills || []).join(', '),
    preferred_skills: (item.preferred_skills || []).join(', '),
  }
}

export function toPositionPayload(item, sortOrder = 0) {
  const skills = (value) => value.split(',').map((skill) => skill.trim()).filter(Boolean)

  return {
    company_name: item.company_name.trim(),
    position: item.position.trim(),
    location: item.location.trim() || null,
    employment_type: item.employment_type || null,
    experience_level: item.experience_level.trim() || null,
    description: item.description.trim() || null,
    required_skills: skills(item.required_skills),
    preferred_skills: skills(item.preferred_skills),
    deadline: item.deadline || null,
    sort_order: sortOrder,
  }
}

export function PositionFields({ value, onChange, prefix = '' }) {
  const change = (event) => onChange({ ...value, [event.target.name]: event.target.value })

  return (
    <div className="form-grid form-grid--two">
      <Input name="company_name" label="계열사·회사명 *" value={value.company_name} onChange={change} required />
      <Input name="position" label="직무명 *" value={value.position} onChange={change} required />
      <Input name="location" label="지역" value={value.location} onChange={change} />
      <Select
        name="employment_type"
        label="고용 형태"
        options={employmentTypes.map((item) => ({ value: item, label: item || '선택 안 함' }))}
        value={value.employment_type}
        onChange={(employmentType) => onChange({ ...value, employment_type: employmentType })}
      />
      <Input name="experience_level" label="경력 조건" value={value.experience_level} onChange={change} />
      <Input name="deadline" label="마감일" type="date" value={value.deadline || ''} onChange={change} />
      <Input name="required_skills" label="필수 기술 (쉼표로 구분)" value={value.required_skills} onChange={change} />
      <Input name="preferred_skills" label="우대 기술 (쉼표로 구분)" value={value.preferred_skills} onChange={change} />
      <label className="field form-field--wide">
        <span className="field__label">{prefix}직무 설명</span>
        <textarea className="input textarea textarea--tall" name="description" value={value.description || ''} onChange={change} />
      </label>
    </div>
  )
}

export function SourceImageToggle({ rawData, showOcr = false }) {
  const imageUrl = rawData?.image_urls?.[0]
  if (!rawData?.image_type || !imageUrl) return null

  return (
    <details className="inbox-ocr-review inbox-source-image">
      <summary>원본 공고 이미지 보기</summary>
      <a href={imageUrl} target="_blank" rel="noreferrer">
        <img src={imageUrl} alt="수집한 원본 채용공고" />
      </a>
      {showOcr && rawData.ocr_text && (
        <>
          <p>OCR 내용은 자동 인식 결과이므로 원본 이미지와 비교해주세요.</p>
          <pre>{rawData.ocr_text}</pre>
        </>
      )}
    </details>
  )
}
