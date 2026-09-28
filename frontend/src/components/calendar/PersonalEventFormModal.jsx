import Button from '../ui/Button.jsx'
import Input from '../ui/Input.jsx'
import Modal from '../ui/Modal.jsx'
import Select from '../ui/Select.jsx'

export const emptyPersonalEventForm = { title: '', description: '', start_at: '', end_at: '', is_all_day: false, job_id: '', application_id: '' }

export function localDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export default function PersonalEventFormModal({ open, editing, form, setForm, jobs = [], applications = [], saving, error, onClose, onSubmit }) {
  function change(event) {
    const { name, value, type, checked } = event.target
    setForm((current) => {
      if (name === 'application_id') {
        const selected = applications.find((item) => item.id === value)
        return { ...current, application_id: value, job_id: selected?.job_id || current.job_id }
      }
      if (name === 'job_id' && value !== current.job_id) return { ...current, job_id: value, application_id: '' }
      return { ...current, [name]: type === 'checkbox' ? checked : value }
    })
  }

  return <Modal isOpen={open} title={editing ? '일정 수정' : '일정 등록'} className="modal--wide" onClose={() => !saving && onClose()}>
    <form className="job-form" onSubmit={onSubmit}>
      <Input id="calendar-title" name="title" label="제목 *" value={form.title} onChange={change} required />
      <label className="field" htmlFor="calendar-description"><span className="field__label">설명</span><textarea id="calendar-description" name="description" className="input textarea" value={form.description} onChange={change} /></label>
      <div className="form-grid form-grid--two"><Input id="calendar-start" name="start_at" label="시작 일시 *" type="datetime-local" value={form.start_at} onChange={change} required /><Input id="calendar-end" name="end_at" label="종료 일시" type="datetime-local" value={form.end_at} onChange={change} /></div>
      <div className="form-grid form-grid--two"><Select id="calendar-job" name="job_id" label="연결 공고" options={[{value:'',label:'연결 안 함'},...jobs.map((job)=>({value:job.id,label:`${job.company_name} · ${job.position}`}))]} value={form.job_id} onChange={(value)=>setForm((current)=>({...current,job_id:value,application_id:value===current.job_id?current.application_id:''}))}/><Select id="calendar-application" name="application_id" label="연결 지원 기록" options={[{value:'',label:'연결 안 함'},...applications.map((item)=>({value:item.id,label:`${item.company_name} · ${item.position}`}))]} value={form.application_id} onChange={(value)=>setForm((current)=>{const selected=applications.find((item)=>item.id===value);return {...current,application_id:value,job_id:selected?.job_id||current.job_id}})}/></div>
      <label className="checkbox-field"><input type="checkbox" name="is_all_day" checked={form.is_all_day} onChange={change} /> 종일 일정</label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><Button type="button" variant="secondary" disabled={saving} onClick={onClose}>취소</Button><Button type="submit" disabled={saving}>{saving ? '저장 중...' : '저장'}</Button></div>
    </form>
  </Modal>
}
