// 한 면접의 기본 정보, 실제 질문·답변, 회고와 자기평가를 상세 관리합니다.

import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import { ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { interviewFormats, interviewFormatLabels, interviewResults, interviewResultLabels, interviewResultTones, interviewStages, interviewStageLabels, interviewStatuses, interviewStatusLabels, interviewStatusTones } from '../data/interviewOptions.js'
import { addInterviewQuestion, deleteInterview, deleteInterviewQuestion, getInterview, reorderInterviewQuestions, updateInterview, updateInterviewQuestion } from '../services/api.js'

function localDateTime(value) {
  if (!value) return ''
  const date = new Date(value); const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}
function formFrom(item) { return { interview_at: localDateTime(item.interview_at), duration_minutes: item.duration_minutes ?? '', stage: item.stage, format: item.format, status: item.status, result: item.result, interviewer_notes: item.interviewer_notes || '', atmosphere: item.atmosphere || '', difficulty: item.difficulty ?? '', strengths: item.strengths || '', weaknesses: item.weaknesses || '', improvements: item.improvements || '', overall_notes: item.overall_notes || '', self_rating: item.self_rating ?? '' } }

function InterviewDetailPage() {
  const { interviewId } = useParams(); const navigate = useNavigate(); const { session } = useAuth(); const token = session?.access_token
  const [item, setItem] = useState(null); const [form, setForm] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [saving, setSaving] = useState(false)
  const [questionOpen, setQuestionOpen] = useState(false); const [questionForm, setQuestionForm] = useState({ question: '', answer: '', notes: '' }); const [editingQuestion, setEditingQuestion] = useState(null); const [deleteTarget, setDeleteTarget] = useState(null); const [deleteInterviewOpen, setDeleteInterviewOpen] = useState(false)
  usePageHeader('Interview 상세')
  const load = useCallback(async () => { if (!token) return; setLoading(true); setError(''); try { const response = await getInterview(token, interviewId); setItem(response); setForm(formFrom(response)) } catch (e) { setError(e.message) } finally { setLoading(false) } }, [token, interviewId])
  useEffect(() => { load() }, [load])
  function change(event) { const { name, value } = event.target; setForm((current) => ({ ...current, [name]: value })) }
  async function save(event) {
    event.preventDefault(); setSaving(true); setError(''); setMessage('')
    const body = { ...form, interview_at: new Date(form.interview_at).toISOString(), duration_minutes: form.duration_minutes ? Number(form.duration_minutes) : null, difficulty: form.difficulty ? Number(form.difficulty) : null, self_rating: form.self_rating ? Number(form.self_rating) : null }
    try { const response = await updateInterview(token, interviewId, body); setItem(response); setForm(formFrom(response)); setMessage('면접 복기를 저장했습니다.') } catch (e) { setError(e.message) } finally { setSaving(false) }
  }
  function openQuestion(question = null) { setEditingQuestion(question); setQuestionForm(question ? { question: question.question, answer: question.answer || '', notes: question.notes || '' } : { question: '', answer: '', notes: '' }); setError(''); setQuestionOpen(true) }
  async function saveQuestion(event) {
    event.preventDefault(); if (!questionForm.question.trim()) return setError('질문을 입력해주세요.')
    setSaving(true); setError('')
    try { if (editingQuestion) await updateInterviewQuestion(token, interviewId, editingQuestion.id, questionForm); else await addInterviewQuestion(token, interviewId, { ...questionForm, sort_order: item.questions.length }); setQuestionOpen(false); await load() } catch (e) { setError(e.message) } finally { setSaving(false) }
  }
  async function removeQuestion() { setSaving(true); setError(''); try { await deleteInterviewQuestion(token, interviewId, deleteTarget.id); setDeleteTarget(null); await load() } catch (e) { setError(e.message) } finally { setSaving(false) } }
  async function moveQuestion(index, direction) {
    const next = [...item.questions]; const target = index + direction; if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    setItem((current) => ({ ...current, questions: next }))
    try { await reorderInterviewQuestions(token, interviewId, next.map((question) => question.id)) } catch (e) { setError(e.message); await load() }
  }
  async function removeInterview() { setSaving(true); setError(''); try { await deleteInterview(token, interviewId); navigate('/interview') } catch (e) { setError(e.message); setDeleteInterviewOpen(false) } finally { setSaving(false) } }

  if (loading) return <Card><LoadingState message="면접 복기를 불러오는 중입니다." /></Card>
  if (error && !item) return <Card><ErrorState message={error} action={<Button onClick={load}>다시 시도</Button>} /></Card>
  return <section className="interview-detail">
    <div className="detail-heading"><div><Link className="back-link" to="/interview">← 면접 목록</Link><h1>{item.application?.company_name || '면접 기록'} · {item.application?.position || ''}</h1><div className="interview-detail__badges"><Badge tone="info">{interviewStageLabels[item.stage]}</Badge><Badge tone={interviewStatusTones[item.status]}>{interviewStatusLabels[item.status]}</Badge><Badge tone={interviewResultTones[item.result]}>{interviewResultLabels[item.result]}</Badge></div></div><div className="detail-actions">{item.application && <Button variant="secondary" onClick={() => navigate(`/applications/${item.application_id}`)}>연결 지원 기록 보기</Button>}<Button variant="danger" onClick={() => setDeleteInterviewOpen(true)}>면접 기록 삭제</Button></div></div>
    <form className="interview-detail-form" onSubmit={save}>
      <Card title="면접 정보"><div className="form-grid form-grid--two"><Input name="interview_at" label="면접 일시 *" type="datetime-local" value={form.interview_at} onChange={change} required /><Input name="duration_minutes" label="소요 시간 (분)" type="number" min="1" max="1440" value={form.duration_minutes} onChange={change} /><label className="field"><span className="field__label">면접 단계</span><select name="stage" className="input select" value={form.stage} onChange={change}>{interviewStages.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label><label className="field"><span className="field__label">진행 방식</span><select name="format" className="input select" value={form.format} onChange={change}>{interviewFormats.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label><label className="field"><span className="field__label">진행 상태</span><select name="status" className="input select" value={form.status} onChange={change}>{interviewStatuses.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label><label className="field"><span className="field__label">면접 결과</span><select name="result" className="input select" value={form.result} onChange={change}>{interviewResults.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label><label className="field form-field--wide"><span className="field__label">면접관 또는 참석자 메모</span><textarea className="input textarea" name="interviewer_notes" value={form.interviewer_notes} onChange={change} /></label></div></Card>
      <Card title="면접 분위기와 평가"><div className="form-grid form-grid--two"><label className="field"><span className="field__label">체감 난이도</span><select name="difficulty" className="input select" value={form.difficulty} onChange={change}><option value="">선택 안 함</option>{[1,2,3,4,5].map((v) => <option value={v} key={v}>{v}점</option>)}</select></label><label className="field"><span className="field__label">자기평가</span><select name="self_rating" className="input select" value={form.self_rating} onChange={change}><option value="">선택 안 함</option>{[1,2,3,4,5].map((v) => <option value={v} key={v}>{v}점</option>)}</select></label><label className="field form-field--wide"><span className="field__label">전체적인 분위기</span><textarea className="input textarea" name="atmosphere" value={form.atmosphere} onChange={change} /></label></div></Card>
      <Card title="면접 회고"><div className="interview-reflection-grid"><label className="field"><span className="field__label">잘한 점</span><textarea className="input textarea textarea--tall" name="strengths" value={form.strengths} onChange={change} /></label><label className="field"><span className="field__label">아쉬웠던 점</span><textarea className="input textarea textarea--tall" name="weaknesses" value={form.weaknesses} onChange={change} /></label><label className="field"><span className="field__label">다음 면접 개선사항</span><textarea className="input textarea textarea--tall" name="improvements" value={form.improvements} onChange={change} /></label><label className="field"><span className="field__label">전체 메모</span><textarea className="input textarea textarea--tall" name="overall_notes" value={form.overall_notes} onChange={change} /></label></div>{error && <p className="form-error">{error}</p>}{message && <p className="form-success">{message}</p>}<div className="interview-save-actions"><Button disabled={saving}>{saving ? '저장 중...' : '면접 복기 저장'}</Button></div></Card>
    </form>
    <Card title={`실제로 받은 질문 ${item.questions.length}`} action={<Button onClick={() => openQuestion()}>+ 질문 추가</Button>}>{item.questions.length === 0 ? <p className="career-empty">등록된 실제 면접 질문이 없습니다.</p> : <div className="interview-questions">{item.questions.map((question, index) => <article className="interview-question" key={question.id}><div className="interview-question__number">Q{index + 1}</div><div className="interview-question__content"><h3>{question.question}</h3><div><strong>당시 답변</strong><p>{question.answer || '작성된 답변이 없습니다.'}</p></div>{question.notes && <div><strong>메모</strong><p>{question.notes}</p></div>}</div><div className="interview-question__actions"><Button variant="secondary" onClick={() => moveQuestion(index, -1)} disabled={index === 0}>↑</Button><Button variant="secondary" onClick={() => moveQuestion(index, 1)} disabled={index === item.questions.length - 1}>↓</Button><Button variant="secondary" onClick={() => openQuestion(question)}>수정</Button><Button variant="danger" onClick={() => setDeleteTarget(question)}>삭제</Button></div></article>)}</div>}</Card>
    <Modal isOpen={questionOpen} title={editingQuestion ? '실제 질문 수정' : '실제 질문 추가'} className="modal--wide" onClose={() => !saving && setQuestionOpen(false)}><form className="job-form" onSubmit={saveQuestion}><label className="field"><span className="field__label">실제로 받은 질문 *</span><textarea className="input textarea" value={questionForm.question} onChange={(e) => setQuestionForm({ ...questionForm, question: e.target.value })} required /></label><label className="field"><span className="field__label">당시 답변 또는 답변 요약</span><textarea className="input textarea textarea--tall" value={questionForm.answer} onChange={(e) => setQuestionForm({ ...questionForm, answer: e.target.value })} /></label><label className="field"><span className="field__label">질문별 메모</span><textarea className="input textarea" value={questionForm.notes} onChange={(e) => setQuestionForm({ ...questionForm, notes: e.target.value })} /></label>{error && <p className="form-error">{error}</p>}<div className="modal-actions"><Button type="button" variant="secondary" onClick={() => setQuestionOpen(false)}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '저장'}</Button></div></form></Modal>
    <Modal isOpen={Boolean(deleteTarget)} title="질문 삭제" onClose={() => !saving && setDeleteTarget(null)}>{deleteTarget && <div><p><strong>{deleteTarget.question}</strong> 질문을 삭제할까요?</p><div className="modal-actions"><Button variant="secondary" onClick={() => setDeleteTarget(null)}>취소</Button><Button variant="danger" onClick={removeQuestion} disabled={saving}>삭제</Button></div></div>}</Modal>
    <Modal isOpen={deleteInterviewOpen} title="면접 기록 삭제" onClose={() => !saving && setDeleteInterviewOpen(false)}><div><p>이 면접 기록과 등록된 실제 질문을 모두 삭제할까요?</p><div className="modal-actions"><Button variant="secondary" onClick={() => setDeleteInterviewOpen(false)}>취소</Button><Button variant="danger" onClick={removeInterview} disabled={saving}>삭제</Button></div></div></Modal>
  </section>
}

export default InterviewDetailPage
