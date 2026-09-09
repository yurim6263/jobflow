import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Card from '../components/ui/Card.jsx'
import { ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { getAnalyticsOverview } from '../services/api.js'

const presets = [['30', '최근 30일'], ['90', '최근 3개월'], ['180', '최근 6개월'], ['365', '최근 1년'], ['all', '전체 기간'], ['custom', '직접 선택']]
const stageLabels = { preparing: '지원 준비', applied: '지원 완료', screening: '서류 심사', interview: '면접', completed: '최종 결과' }
const resultLabels = { pending: '진행 중', accepted: '합격', rejected: '불합격', withdrawn: '지원 철회' }

function isoDate(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
function rangeFor(value) {
  const end = new Date(); const start = new Date(end)
  if (value === 'all') return { start: '', end: isoDate(end) }
  start.setDate(start.getDate() - Number(value) + 1)
  return { start: isoDate(start), end: isoDate(end) }
}
function display(value, suffix = '%') { return value == null ? '—' : `${value}${suffix}` }

function TrendChart({ points }) {
  const max = Math.max(1, ...points.map((point) => point.count)); const width = 700; const height = 190; const padding = 24
  const coordinates = points.map((point, index) => ({ ...point, x: points.length === 1 ? width / 2 : padding + index * (width - padding * 2) / (points.length - 1), y: height - padding - point.count / max * (height - padding * 2) }))
  return <div className="analytics-trend"><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="기간별 실제 지원 추이"><line x1={padding} y1={height-padding} x2={width-padding} y2={height-padding} className="chart-axis" /><polyline points={coordinates.map((point) => `${point.x},${point.y}`).join(' ')} className="chart-line" />{coordinates.map((point) => <g key={point.key}><circle cx={point.x} cy={point.y} r="5" className="chart-dot"><title>{point.label} · {point.count}건</title></circle><text x={point.x} y={height-5} textAnchor="middle">{point.label}</text>{point.count > 0 && <text x={point.x} y={point.y-10} textAnchor="middle" className="chart-value">{point.count}</text>}</g>)}</svg></div>
}

function BarList({ items, labels }) {
  const max = Math.max(1, ...items.map((item) => item.count))
  return <div className="analytics-bars">{items.map((item) => <div className="analytics-bar" key={item.key}><span>{labels[item.key]}</span><div><i style={{ width: `${item.count / max * 100}%` }} /></div><strong>{item.count}</strong></div>)}</div>
}

function AnalyticsPage() {
  usePageHeader('지원 분석')
  const { session } = useAuth(); const token = session?.access_token
  const [preset, setPreset] = useState('90'); const [dates, setDates] = useState(() => rangeFor('90'))
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  const load = useCallback(async () => { if (!token) return; setLoading(true); setError(''); try { setData(await getAnalyticsOverview(token, dates.start, dates.end)) } catch (e) { setError(e.message) } finally { setLoading(false) } }, [token, dates.start, dates.end])
  useEffect(() => { load() }, [load])
  const summaryCards = useMemo(() => data ? [
    ['서류 진행률', display(data.summary.screening), '실제 지원 중 서류 단계 이상 도달'],
    ['면접 도달률', display(data.summary.interview), '실제 면접 기록과 지원 상태 기준'],
    ['최종 합격률', display(data.summary.acceptance), '합격·불합격 결과가 나온 지원 기준'],
    ['평균 결과 소요일', display(data.summary.average_result_days, '일'), '지원일부터 최종 결과일까지'],
  ] : [], [data])
  function selectPreset(value) { setPreset(value); if (value !== 'custom') setDates(rangeFor(value)) }

  return <section className="analytics-page">
    <div className="analytics-toolbar"><div><strong>기간별 지원 흐름과 병목을 확인해 보세요.</strong><span>지원 준비 상태는 전환율 계산에서 제외됩니다.</span></div><div className="analytics-period">{presets.map(([value,label]) => <button type="button" className={preset === value ? 'active' : ''} key={value} onClick={() => selectPreset(value)}>{label}</button>)}</div></div>
    {preset === 'custom' && <Card className="analytics-custom-range"><label>시작일<input className="input" type="date" value={dates.start} max={dates.end} onChange={(e) => setDates((current) => ({ ...current, start: e.target.value }))} /></label><label>종료일<input className="input" type="date" value={dates.end} min={dates.start} onChange={(e) => setDates((current) => ({ ...current, end: e.target.value }))} /></label></Card>}
    {loading ? <Card><LoadingState message="지원 데이터를 분석하는 중입니다." /></Card> : error ? <Card><ErrorState message={error} /></Card> : data && <>
      <div className="analytics-summary">{summaryCards.map(([label,value,description]) => <Card className="analytics-stat" key={label}><span>{label}</span><strong>{value}</strong><small>{description}</small></Card>)}</div>
      <Card className="analytics-insights" title="이번 기간 핵심 인사이트"><div>{data.insights.map((insight) => <p key={insight}>{insight}</p>)}</div>{data.comparison && <span>이전 동일 기간보다 실제 지원 <b>{Math.abs(data.comparison.applications_change)}건 {data.comparison.applications_change >= 0 ? '증가' : '감소'}</b>{data.comparison.interview_rate_change != null && <> · 면접 도달률 <b>{Math.abs(data.comparison.interview_rate_change)}%p {data.comparison.interview_rate_change >= 0 ? '상승' : '하락'}</b></>}</span>}</Card>
      <div className="analytics-grid">
        <Card title="실제 지원 추이"><p className="analytics-card-note">지원 완료일을 기준으로 주별·월별 흐름을 계산합니다.</p>{data.summary.actual_applications ? <TrendChart points={data.trend} /> : <p className="analytics-empty">선택한 기간에 실제 지원 기록이 없습니다.</p>}</Card>
        <Card title="현재 전형 단계 분포"><p className="analytics-card-note">해당 기간에 지원한 기록의 현재 위치입니다.</p><BarList items={data.stages} labels={stageLabels} /></Card>
        <Card title="지원 결과 분포"><p className="analytics-card-note">진행 중인 지원과 확정된 결과를 함께 비교합니다.</p><BarList items={data.results} labels={resultLabels} /></Card>
        <Card title="지원 전환 흐름"><p className="analytics-card-note">어느 단계에서 지원 흐름이 가장 많이 줄어드는지 보여줍니다.</p><div className="analytics-funnel">{data.funnel.map((item, index) => <div key={item.key}><span>{item.label}</span><strong>{item.count}건</strong><small>{item.rate == null ? '계산 불가' : `${item.rate}%`}</small>{index < data.funnel.length - 1 && <i>↓</i>}</div>)}</div></Card>
      </div>
      <Card title="준비 위험 신호"><div className="analytics-risk-grid"><Link to="/todos"><span>기한이 지난 할 일</span><strong className={data.risks.overdue_todos ? 'is-warning' : ''}>{data.risks.overdue_todos}개</strong></Link><Link to="/todos"><span>미완료 중요 할 일</span><strong>{data.risks.high_priority_todos}개</strong></Link><Link to="/jobs"><span>7일 이내 마감 공고</span><strong>{data.risks.closing_jobs}개</strong></Link><Link to="/interview"><span>예정된 면접</span><strong>{data.risks.upcoming_interviews}개</strong></Link><Link to="/documents"><span>작성 중인 문서</span><strong>{data.risks.writing_documents}개</strong></Link></div></Card>
    </>}
  </section>
}

export default AnalyticsPage
