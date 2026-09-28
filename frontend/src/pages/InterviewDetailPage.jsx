// 한 면접의 기본 정보, 실제 질문·답변, 회고와 자기평가를 상세 관리합니다.

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import Select from '../components/ui/Select.jsx'
import { ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { interviewFormats, interviewFormatLabels, interviewResults, interviewResultLabels, interviewResultTones, interviewStages, interviewStageLabels, interviewStatuses, interviewStatusLabels, interviewStatusTones } from '../data/interviewOptions.js'
import { addInterviewQuestion, deleteInterview, deleteInterviewQuestion, generateInterviewFeedback, generateInterviewMock, getDocuments, getInterview, reorderInterviewQuestions, updateInterview, updateInterviewQuestion } from '../services/api.js'
import { queryKeys } from '../services/queryClient.js'

function localDateTime(value) {
  if (!value) return ''
  const date = new Date(value); const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}
function formFrom(item) { return { interview_at: localDateTime(item.interview_at), duration_minutes: item.duration_minutes ?? '', stage: item.stage, format: item.format, status: item.status, result: item.result, interviewer_notes: item.interviewer_notes || '', atmosphere: item.atmosphere || '', difficulty: item.difficulty ?? '', strengths: item.strengths || '', weaknesses: item.weaknesses || '', improvements: item.improvements || '', overall_notes: item.overall_notes || '', self_rating: item.self_rating ?? '' } }

const feedbackScoreLabels = { relevance: '질문 관련성', structure: '답변 구조', specificity: '구체성', job_fit: '직무 적합성', overall: '종합' }

function AiFeedback({ feedback, generatedAt }) {
  if (!feedback) return <p className="career-empty">실제 면접 질문·답변이나 복기를 기록한 뒤 AI 평가를 생성해보세요.</p>
  return <div className="interview-ai-feedback">
    <div className="interview-ai-scores">{Object.entries(feedbackScoreLabels).map(([key, label]) => <div key={key}><span>{label}</span><strong>{feedback.scores?.[key] ?? '—'}</strong></div>)}</div>
    <p className="interview-ai-summary">{feedback.summary}</p>
    <div className="interview-ai-feedback-grid"><section><h3>강점</h3><ul>{(feedback.strengths || []).map((value) => <li key={value}>{value}</li>)}</ul></section><section><h3>개선점</h3><ul>{(feedback.improvements || []).map((value) => <li key={value}>{value}</li>)}</ul></section><section><h3>다음 준비 행동</h3><ul>{(feedback.next_actions || []).map((value) => <li key={value}>{value}</li>)}</ul></section></div>
    {feedback.question_feedback?.length > 0 && <div className="interview-ai-question-feedback"><h3>질문별 피드백</h3>{feedback.question_feedback.map((value) => <article key={value.question_id}><strong>{value.score}점</strong><p>{value.feedback}</p>{value.improved_answer && <details><summary>개선 답변 예시</summary><p>{value.improved_answer}</p></details>}</article>)}</div>}
    {generatedAt && <small className="interview-ai-generated-at">{new Date(generatedAt).toLocaleString('ko-KR')} 생성</small>}
  </div>
}

function InterviewDetailPage() {
  const { interviewId } = useParams(); const navigate = useNavigate(); const [urlParams] = useSearchParams(); const { session, user } = useAuth(); const token = session?.access_token; const queryClient = useQueryClient()
  const sourceApplicationId = urlParams.get('application_id') || ''
  const interviewListPath = sourceApplicationId ? `/interview?application_id=${sourceApplicationId}` : '/interview'
  const [form, setForm] = useState(null); const [actionError, setActionError] = useState(''); const [message, setMessage] = useState(''); const [saving, setSaving] = useState(false); const initializedIdRef = useRef(null)
  const [questionOpen, setQuestionOpen] = useState(false); const [questionForm, setQuestionForm] = useState({ question: '', answer: '', notes: '' }); const [editingQuestion, setEditingQuestion] = useState(null); const [deleteTarget, setDeleteTarget] = useState(null); const [deleteInterviewOpen, setDeleteInterviewOpen] = useState(false)
  const [aiDocumentId, setAiDocumentId] = useState(''); const [aiBusy, setAiBusy] = useState('')
  usePageHeader('면접 상세')
  const interviewQueryKey = queryKeys.interview(user?.id, interviewId)
  const interviewQuery = useQuery({ queryKey: interviewQueryKey, queryFn: () => getInterview(token, interviewId), enabled: Boolean(token && user?.id && interviewId) })
  const documentsQuery = useQuery({ queryKey: queryKeys.interviewDocuments(user?.id), queryFn: () => getDocuments(token, { limit: 100, offset: 0 }), enabled: Boolean(token && user?.id) })
  const item = interviewQuery.data; const documents = documentsQuery.data?.items ?? []; const loading = interviewQuery.isPending; const error = actionError || interviewQuery.error?.message || ''
  useEffect(() => { if (item && initializedIdRef.current !== item.id) { setForm(formFrom(item)); initializedIdRef.current = item.id } }, [item])
  useEffect(() => { if (item && !aiDocumentId) setAiDocumentId(item.ai_document_id || documents.find((document) => document.application_id === item.application_id || (item.application?.job_id && document.job_id === item.application.job_id))?.id || '') }, [item, documents, aiDocumentId])
  const refreshInterview = () => interviewQuery.refetch()
  function change(event) { const { name, value } = event.target; setForm((current) => ({ ...current, [name]: value })) }
  async function save(event) {
    event.preventDefault(); setSaving(true); setActionError(''); setMessage('')
    const body = { ...form, interview_at: new Date(form.interview_at).toISOString(), duration_minutes: form.duration_minutes ? Number(form.duration_minutes) : null, difficulty: form.difficulty ? Number(form.difficulty) : null, self_rating: form.self_rating ? Number(form.self_rating) : null }
    try { const response = await updateInterview(token, interviewId, body); queryClient.setQueryData(interviewQueryKey, response); setForm(formFrom(response)); setMessage('면접 복기를 저장했습니다.') } catch (e) { setActionError(e.message) } finally { setSaving(false) }
  }
  function openQuestion(question = null) { setEditingQuestion(question); setQuestionForm(question ? { question: question.question, answer: question.answer || '', notes: question.notes || '' } : { question: '', answer: '', notes: '' }); setActionError(''); setQuestionOpen(true) }
  async function saveQuestion(event) {
    event.preventDefault(); if (!questionForm.question.trim()) return setActionError('질문을 입력해주세요.')
    setSaving(true); setActionError('')
    try { if (editingQuestion) await updateInterviewQuestion(token, interviewId, editingQuestion.id, questionForm); else await addInterviewQuestion(token, interviewId, { ...questionForm, sort_order: item.questions.length }); setQuestionOpen(false); await refreshInterview() } catch (e) { setActionError(e.message) } finally { setSaving(false) }
  }
  async function removeQuestion() { setSaving(true); setActionError(''); try { await deleteInterviewQuestion(token, interviewId, deleteTarget.id); setDeleteTarget(null); await refreshInterview() } catch (e) { setActionError(e.message) } finally { setSaving(false) } }
  async function moveActualQuestion(question, direction) {
    const next = [...item.questions]
    const actualIndexes = next.map((value, index) => value.source === 'ai_mock' ? null : index).filter((index) => index != null)
    const visibleIndex = actualIndexes.findIndex((index) => next[index].id === question.id)
    const targetVisibleIndex = visibleIndex + direction
    if (targetVisibleIndex < 0 || targetVisibleIndex >= actualIndexes.length) return
    const currentIndex = actualIndexes[visibleIndex]; const targetIndex = actualIndexes[targetVisibleIndex]
    ;[next[currentIndex], next[targetIndex]] = [next[targetIndex], next[currentIndex]]
    queryClient.setQueryData(interviewQueryKey, (current) => ({ ...current, questions: next }))
    try { await reorderInterviewQuestions(token, interviewId, next.map((value) => value.id)) } catch (e) { setActionError(e.message); await refreshInterview() }
  }
  async function removeInterview() { setSaving(true); setActionError(''); try { await deleteInterview(token, interviewId); navigate(interviewListPath) } catch (e) { setActionError(e.message); setDeleteInterviewOpen(false) } finally { setSaving(false) } }
  async function createMockInterview() {
    if (!aiDocumentId) { setActionError('모의면접에 사용할 이력서 또는 자기소개서를 선택해주세요.'); return }
    const existingMock = item.questions.some((question) => question.source === 'ai_mock')
    if (existingMock && !window.confirm('기존 AI 모의면접 질문과 작성한 답변을 새 질문으로 교체할까요?')) return
    setAiBusy('mock'); setActionError(''); setMessage('')
    try { const response = await generateInterviewMock(token, interviewId, aiDocumentId, 7); queryClient.setQueryData(interviewQueryKey, response); setForm(formFrom(response)); setMessage('AI 모의면접 질문을 생성했습니다.') }
    catch (e) { setActionError(e.message) }
    finally { setAiBusy('') }
  }
  async function createAiFeedback() {
    setAiBusy('feedback'); setActionError(''); setMessage('')
    try { const response = await generateInterviewFeedback(token, interviewId, aiDocumentId || null); queryClient.setQueryData(interviewQueryKey, response); setForm(formFrom(response)); setMessage('실제 면접 기록에 대한 AI 평가를 생성했습니다.') }
    catch (e) { setActionError(e.message) }
    finally { setAiBusy('') }
  }

  if (loading) return <Card><LoadingState message="면접 복기를 불러오는 중입니다." /></Card>
  if (error && !item) return <Card><ErrorState message={error} action={<Button onClick={() => interviewQuery.refetch()}>다시 시도</Button>} /></Card>
  if (!item || !form || initializedIdRef.current !== item.id) return <Card><LoadingState message="면접 복기를 준비하는 중입니다." /></Card>
  const mockQuestions = item.questions.filter((question) => question.source === 'ai_mock')
  const actualQuestions = item.questions.filter((question) => question.source !== 'ai_mock')
  const documentOptions = [{ value: '', label: '지원 문서 선택' }, ...documents.map((document) => ({ value: document.id, label: `${document.title}${document.application_id === item.application_id || (item.application?.job_id && document.job_id === item.application.job_id) ? ' · 연결 문서' : ''}` }))]
  return <section className="interview-detail">
    <div className="detail-heading"><div><Link className="back-link" to={interviewListPath}>← {sourceApplicationId ? '지원별 면접 목록' : '면접 목록'}</Link><h1>{item.application?.company_name || '면접 기록'} · {item.application?.position || ''}</h1><div className="interview-detail__badges"><Badge tone="info">{interviewStageLabels[item.stage]}</Badge><Badge tone={interviewStatusTones[item.status]}>{interviewStatusLabels[item.status]}</Badge><Badge tone={interviewResultTones[item.result]}>{interviewResultLabels[item.result]}</Badge></div></div><div className="detail-actions">{item.application && <Button variant="secondary" onClick={() => navigate(`/applications/${item.application_id}`)}>지원 관리 보기</Button>}<Button variant="danger" onClick={() => setDeleteInterviewOpen(true)}>면접 기록 삭제</Button></div></div>
    <Card className="interview-ai-workspace" title="AI 면접 코치"><div className="interview-ai-controls"><Select label="분석에 사용할 지원 문서" options={documentOptions} value={aiDocumentId} onChange={setAiDocumentId} /><div><Button type="button" variant="secondary" disabled={Boolean(aiBusy) || !aiDocumentId} onClick={createMockInterview}>{aiBusy === 'mock' ? '질문 생성 중...' : mockQuestions.length ? '모의면접 다시 생성' : 'AI 모의면접 생성'}</Button><Button type="button" disabled={Boolean(aiBusy)} onClick={createAiFeedback}>{aiBusy === 'feedback' ? '평가 생성 중...' : item.ai_feedback ? 'AI 평가 다시 생성' : '실제 면접 AI 평가'}</Button></div></div><p className="interview-ai-help">연결 공고와 선택한 지원 문서로 예상 질문을 만들고, 실제 면접 기록에는 별도의 평가와 개선 피드백을 제공합니다.</p>{error && <p className="form-error">{error}</p>}{message && <p className="form-success">{message}</p>}</Card>
    <form className="interview-detail-form" onSubmit={save}>
      <Card title="면접 정보"><div className="form-grid form-grid--two"><Input name="interview_at" label="면접 일시 *" type="datetime-local" value={form.interview_at} onChange={change} required /><Input name="duration_minutes" label="소요 시간 (분)" type="number" min="1" max="1440" value={form.duration_minutes} onChange={change} /><Select name="stage" label="면접 단계" options={interviewStages.map(([value, label]) => ({ value, label }))} value={form.stage} onChange={(value) => setForm((current) => ({ ...current, stage: value }))} /><Select name="format" label="진행 방식" options={interviewFormats.map(([value, label]) => ({ value, label }))} value={form.format} onChange={(value) => setForm((current) => ({ ...current, format: value }))} /><Select name="status" label="진행 상태" options={interviewStatuses.map(([value, label]) => ({ value, label }))} value={form.status} onChange={(value) => setForm((current) => ({ ...current, status: value }))} /><Select name="result" label="면접 결과" options={interviewResults.map(([value, label]) => ({ value, label }))} value={form.result} onChange={(value) => setForm((current) => ({ ...current, result: value }))} /><label className="field form-field--wide"><span className="field__label">면접관 또는 참석자 메모</span><textarea className="input textarea" name="interviewer_notes" value={form.interviewer_notes} onChange={change} /></label></div></Card>
      <Card title="면접 분위기와 평가"><div className="form-grid form-grid--two"><Select name="difficulty" label="체감 난이도" options={[{ value: '', label: '선택 안 함' }, ...[1, 2, 3, 4, 5].map((score) => ({ value: String(score), label: `${score}점` }))]} value={String(form.difficulty ?? '')} onChange={(value) => setForm((current) => ({ ...current, difficulty: value }))} /><Select name="self_rating" label="자기평가" options={[{ value: '', label: '선택 안 함' }, ...[1, 2, 3, 4, 5].map((score) => ({ value: String(score), label: `${score}점` }))]} value={String(form.self_rating ?? '')} onChange={(value) => setForm((current) => ({ ...current, self_rating: value }))} /><label className="field form-field--wide"><span className="field__label">전체적인 분위기</span><textarea className="input textarea" name="atmosphere" value={form.atmosphere} onChange={change} /></label></div></Card>
      <Card title="면접 회고"><div className="interview-reflection-grid"><label className="field"><span className="field__label">잘한 점</span><textarea className="input textarea textarea--tall" name="strengths" value={form.strengths} onChange={change} /></label><label className="field"><span className="field__label">아쉬웠던 점</span><textarea className="input textarea textarea--tall" name="weaknesses" value={form.weaknesses} onChange={change} /></label><label className="field"><span className="field__label">다음 면접 개선사항</span><textarea className="input textarea textarea--tall" name="improvements" value={form.improvements} onChange={change} /></label><label className="field"><span className="field__label">전체 메모</span><textarea className="input textarea textarea--tall" name="overall_notes" value={form.overall_notes} onChange={change} /></label></div>{error && <p className="form-error">{error}</p>}{message && <p className="form-success">{message}</p>}<div className="interview-save-actions"><Button disabled={saving}>{saving ? '저장 중...' : '면접 복기 저장'}</Button></div></Card>
    </form>
    {mockQuestions.length > 0 && <Card className="interview-mock-card" title={`AI 모의면접 ${mockQuestions.length}문항`}><div className="interview-questions">{mockQuestions.map((question, index) => <article className="interview-question interview-question--mock" key={question.id}><div className="interview-question__number">AI {index + 1}</div><div className="interview-question__content"><h3>{question.question}</h3>{question.ai_intent && <div><strong>질문 의도</strong><p>{question.ai_intent}</p></div>}<div><strong>나의 답변</strong><p>{question.answer || '답변을 작성하고 텍스트 모의면접을 진행해보세요.'}</p></div>{question.ai_answer_guide && <details className="interview-answer-guide"><summary>답변 구성 가이드</summary><p>{question.ai_answer_guide}</p></details>}</div><div className="interview-question__actions"><Button variant="secondary" onClick={() => openQuestion(question)}>{question.answer ? '답변 수정' : '답변 작성'}</Button><Button variant="danger" onClick={() => setDeleteTarget(question)}>삭제</Button></div></article>)}</div></Card>}
    <Card title="실제 면접 AI 평가" action={<Button variant="secondary" disabled={Boolean(aiBusy)} onClick={createAiFeedback}>{item.ai_feedback ? '다시 평가' : '평가 생성'}</Button>}><AiFeedback feedback={item.ai_feedback} generatedAt={item.ai_feedback_generated_at} /></Card>
    <Card title={`실제로 받은 질문 ${actualQuestions.length}`} action={<Button onClick={() => openQuestion()}>+ 질문 추가</Button>}>{actualQuestions.length === 0 ? <p className="career-empty">등록된 실제 면접 질문이 없습니다.</p> : <div className="interview-questions">{actualQuestions.map((question, visibleIndex) => <article className="interview-question" key={question.id}><div className="interview-question__number">Q{visibleIndex + 1}</div><div className="interview-question__content"><h3>{question.question}</h3><div><strong>당시 답변</strong><p>{question.answer || '작성된 답변이 없습니다.'}</p></div>{question.notes && <div><strong>메모</strong><p>{question.notes}</p></div>}</div><div className="interview-question__actions"><Button variant="secondary" onClick={() => moveActualQuestion(question, -1)} disabled={visibleIndex === 0}>↑</Button><Button variant="secondary" onClick={() => moveActualQuestion(question, 1)} disabled={visibleIndex === actualQuestions.length - 1}>↓</Button><Button variant="secondary" onClick={() => openQuestion(question)}>수정</Button><Button variant="danger" onClick={() => setDeleteTarget(question)}>삭제</Button></div></article>)}</div>}</Card>
    <Modal isOpen={questionOpen} title={editingQuestion?.source === 'ai_mock' ? '모의면접 답변 작성' : editingQuestion ? '실제 질문 수정' : '실제 질문 추가'} className="modal--wide" onClose={() => !saving && setQuestionOpen(false)}><form className="job-form" onSubmit={saveQuestion}><label className="field"><span className="field__label">{editingQuestion?.source === 'ai_mock' ? 'AI 예상 질문' : '실제로 받은 질문 *'}</span><textarea className="input textarea" value={questionForm.question} readOnly={editingQuestion?.source === 'ai_mock'} onChange={(e) => setQuestionForm({ ...questionForm, question: e.target.value })} required /></label><label className="field"><span className="field__label">{editingQuestion?.source === 'ai_mock' ? '나의 모의답변' : '당시 답변 또는 답변 요약'}</span><textarea className="input textarea textarea--tall" value={questionForm.answer} onChange={(e) => setQuestionForm({ ...questionForm, answer: e.target.value })} /></label><label className="field"><span className="field__label">질문별 메모</span><textarea className="input textarea" value={questionForm.notes} onChange={(e) => setQuestionForm({ ...questionForm, notes: e.target.value })} /></label>{error && <p className="form-error">{error}</p>}<div className="modal-actions"><Button type="button" variant="secondary" onClick={() => setQuestionOpen(false)}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '저장'}</Button></div></form></Modal>
    <Modal isOpen={Boolean(deleteTarget)} title="질문 삭제" onClose={() => !saving && setDeleteTarget(null)}>{deleteTarget && <div><p><strong>{deleteTarget.question}</strong> 질문을 삭제할까요?</p><div className="modal-actions"><Button variant="secondary" onClick={() => setDeleteTarget(null)}>취소</Button><Button variant="danger" onClick={removeQuestion} disabled={saving}>삭제</Button></div></div>}</Modal>
    <Modal isOpen={deleteInterviewOpen} title="면접 기록 삭제" onClose={() => !saving && setDeleteInterviewOpen(false)}><div><p>이 면접 기록과 등록된 실제 질문을 모두 삭제할까요?</p><div className="modal-actions"><Button variant="secondary" onClick={() => setDeleteInterviewOpen(false)}>취소</Button><Button variant="danger" onClick={removeInterview} disabled={saving}>삭제</Button></div></div></Modal>
  </section>
}

export default InterviewDetailPage
