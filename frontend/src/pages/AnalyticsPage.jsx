import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Card from '../components/ui/Card.jsx'
import { ErrorState, LoadingState } from '../components/ui/PageState.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'
import { getAnalyticsOverview } from '../services/api.js'
import { queryKeys } from '../services/queryClient.js'

const presets = [['30', '최근 30일'], ['90', '최근 3개월'], ['180', '최근 6개월'], ['365', '최근 1년'], ['all', '전체 기간'], ['custom', '직접 선택']]
const statusLabels = { applied: '지원 완료', screening: '서류 심사', interview: '면접 진행', pending: '결과 대기', accepted: '합격', rejected: '불합격', withdrawn: '지원 철회' }
const stageLabels = { preparing: '지원 준비', applied: '지원 완료', screening: '서류 심사', interview: '면접', completed: '최종 결과' }

function isoDate(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
function rangeFor(value) {
  const end = new Date(); const start = new Date(end)
  if (value === 'all') return { start: '', end: isoDate(end) }
  start.setDate(start.getDate() - Number(value) + 1)
  return { start: isoDate(start), end: isoDate(end) }
}
function display(value, suffix = '%') { return value == null ? '—' : `${value}${suffix}` }

function BarList({ items, labels }) {
  const max = Math.max(1, ...items.map((item) => item.count))
  return <div className="analytics-bars">{items.map((item) => <div className={`analytics-bar analytics-bar--${item.key}`} key={item.key}><span>{labels[item.key]}</span><div><i style={{ width: `${item.count / max * 100}%` }} /></div><strong>{item.count}</strong></div>)}</div>
}

function CompetencyRadar({ items }) {
  const size = 250
  const center = size / 2
  const radius = 78
  const pointAt = (index, percent = 100) => {
    const angle = -Math.PI / 2 + index * Math.PI * 2 / items.length
    const distance = radius * percent / 100
    return { x: center + Math.cos(angle) * distance, y: center + Math.sin(angle) * distance }
  }
  const polygon = (percent) => items.map((_, index) => { const point = pointAt(index, percent); return `${point.x},${point.y}` }).join(' ')
  const scorePoints = items.map((item, index) => pointAt(index, item.score))
  const weakest = [...items].sort((a, b) => a.score - b.score).slice(0, 3)

  return <div className="competency-panel">
    <svg className="competency-radar" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="취업 준비 데이터 완성도 그래프">
      {[25, 50, 75, 100].map((level) => <polygon key={level} points={polygon(level)} className="competency-grid" />)}
      {items.map((_, index) => { const end = pointAt(index); return <line key={index} x1={center} y1={center} x2={end.x} y2={end.y} className="competency-axis" /> })}
      <polygon points={scorePoints.map((point) => `${point.x},${point.y}`).join(' ')} className="competency-shape" />
      {scorePoints.map((point, index) => <circle key={items[index].key} cx={point.x} cy={point.y} r="4.5" className={items[index].score < 50 ? 'competency-dot competency-dot--low' : 'competency-dot'}><title>{items[index].label} {items[index].score}점 · {items[index].evidence}</title></circle>)}
      {items.map((item, index) => { const label = pointAt(index, 124); return <text key={item.key} x={label.x} y={label.y} textAnchor={label.x < center - 8 ? 'end' : label.x > center + 8 ? 'start' : 'middle'} dominantBaseline="middle">{item.label}<tspan x={label.x} dy="13">{item.needs_data ? '자료 부족' : `${item.score}점`}</tspan></text> })}
    </svg>
    <div className="competency-gaps"><strong>우선 보완할 준비 근거</strong>{weakest.map((item) => <div key={item.key}><span><b>{item.label}</b><em>{item.needs_data ? '자료 부족' : `${item.score}점`}</em></span><small>{item.evidence}</small></div>)}</div>
  </div>
}

function AnalyticsPage() {
  usePageHeader('지원 분석')
  const { session, user } = useAuth(); const token = session?.access_token
  const [preset, setPreset] = useState('90'); const [dates, setDates] = useState(() => rangeFor('90'))
  const analyticsQuery = useQuery({ queryKey: queryKeys.analytics(user?.id, dates.start, dates.end), queryFn: () => getAnalyticsOverview(token, dates.start, dates.end), enabled: Boolean(token && user?.id), placeholderData: (previousData) => previousData })
  const data = analyticsQuery.data; const loading = analyticsQuery.isPending; const error = analyticsQuery.error?.message || ''
  const summaryCards = useMemo(() => data ? [
    { label: '서류 진행률', value: display(data.summary.screening), description: '실제 지원 중 서류 단계 이상 도달', tone: 'application', icon: '↗' },
    { label: '면접 도달률', value: display(data.summary.interview), description: '실제 면접 기록과 지원 상태 기준', tone: 'interview', icon: '◇' },
    { label: '최종 합격률', value: display(data.summary.acceptance), description: '합격·불합격 결과가 나온 지원 기준', tone: 'success', icon: '✓' },
    { label: '평균 결과 소요일', value: display(data.summary.average_result_days, '일'), description: '지원일부터 최종 결과일까지', tone: 'todo', icon: '◷' },
  ] : [], [data])
  function selectPreset(value) { setPreset(value); if (value !== 'custom') setDates(rangeFor(value)) }

  return <section className="analytics-page">
    <div className="analytics-toolbar"><div><strong>지원 성과와 준비 근거를 함께 확인해 보세요.</strong><span>지원 성과는 실제 지원 기록으로, 준비도는 JobFlow에 등록한 근거의 완성도로 계산합니다.</span></div><div className="analytics-period">{presets.map(([value,label]) => <button type="button" className={preset === value ? 'active' : ''} key={value} onClick={() => selectPreset(value)}>{label}</button>)}</div></div>
    {preset === 'custom' && <Card className="analytics-custom-range"><label>시작일<input className="input" type="date" value={dates.start} max={dates.end} onChange={(e) => setDates((current) => ({ ...current, start: e.target.value }))} /></label><label>종료일<input className="input" type="date" value={dates.end} min={dates.start} onChange={(e) => setDates((current) => ({ ...current, end: e.target.value }))} /></label></Card>}
    {loading ? <Card><LoadingState message="지원 데이터를 분석하는 중입니다." /></Card> : error ? <Card><ErrorState message={error} /></Card> : data && <>
      <div className="analytics-summary">{summaryCards.map((item) => <Card className={`analytics-stat analytics-stat--${item.tone}`} key={item.label}><span className="analytics-stat__icon" aria-hidden="true">{item.icon}</span><span>{item.label}</span><strong>{item.value}</strong><small>{item.description}</small></Card>)}</div>
      <Card className="analytics-actions" title="바로 이어갈 행동"><div>{(data.recommendations || []).map((item) => <Link className={`analytics-action analytics-action--${item.tone}`} to={item.route} key={item.title}><span>{item.title}</span><small><b>원인</b>{item.cause}</small><strong>{item.action} →</strong></Link>)}</div></Card>
      <Card title="준비 위험 신호"><div className="analytics-risk-grid"><Link to="/todos"><span>기한이 지난 할 일</span><strong className={data.risks.overdue_todos ? 'is-warning' : ''}>{data.risks.overdue_todos}개</strong></Link><Link to="/todos"><span>미완료 중요 할 일</span><strong>{data.risks.high_priority_todos}개</strong></Link><Link to="/jobs"><span>7일 이내 마감 공고</span><strong>{data.risks.closing_jobs}개</strong></Link><Link to="/interview"><span>예정된 면접</span><strong>{data.risks.upcoming_interviews}개</strong></Link><Link to="/documents"><span>작성 중인 문서</span><strong>{data.risks.writing_documents}개</strong></Link></div></Card>
      <div className="analytics-grid">
        <Card title="지원 현황"><p className="analytics-card-note">진행 단계와 확정 결과를 중복 없이 한 번씩 집계합니다.</p><BarList items={data.status_distribution || []} labels={statusLabels} /></Card>
        <Card title="지원 전환 흐름"><p className="analytics-card-note">어느 단계에서 지원 흐름이 가장 많이 줄어드는지 보여줍니다.</p><div className="analytics-funnel">{data.funnel.map((item, index) => <div key={item.key}><span>{item.label}</span><strong>{item.count}건</strong><small>{item.rate == null ? '계산 불가' : `${item.rate}%`}</small>{index < data.funnel.length - 1 && <i>↓</i>}</div>)}</div></Card>
        <Card title="단계별 평균 체류 시간"><p className="analytics-card-note">단계 변경 이력으로 다음 단계까지 걸린 시간을 계산합니다.</p>{data.stage_timing?.length ? <div className="analytics-stage-timing">{data.stage_timing.map((item) => <div key={item.key}><span>{stageLabels[item.key]}</span><strong>{item.average_days}일</strong><small>{item.sample_count}건 기준</small></div>)}</div> : <p className="analytics-empty">단계 변경 이력이 쌓이면 소요 시간을 보여드립니다.</p>}</Card>
        <Card title="취업 준비 데이터 완성도"><p className="analytics-card-note">등록한 기술·경력·프로젝트·문서·면접 근거의 준비도이며 객관적인 직무 역량이나 합격 가능성 점수가 아닙니다.</p><CompetencyRadar items={data.competencies || []} /></Card>
      </div>
    </>}
  </section>
}

export default AnalyticsPage
