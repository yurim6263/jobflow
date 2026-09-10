// 실제 지원 분석 화면을 다섯 가지 디자인 후보로 비교합니다.
import { useEffect, useRef, useState } from 'react'

const concepts = [
  ['neumorphic', '02', '뉴모피즘 · 입체 UI', '계기판과 돌출 패널로 분석 수치를 직접 조작하는 느낌'],
  ['glass', '08', '소프트 글래스 · 프로스티드 UI', '옅은 배경 위에 반투명 분석 패널이 여러 층으로 떠 있는 스타일'],
  ['hybrid', '07', 'JobFlow 추천 혼합형', '현재 JobFlow 구조에 AI 인사이트와 깊이감을 더한 현실적인 후보'],
  ['signature', '09', 'JobFlow 시그니처', '혼합형 구조에 소프트 글래스 AI 영역과 뉴모피즘 조작감을 결합한 제안'],
]
const periods = ['30일', '3개월', '6개월', '1년', '전체']
const stats = [['서류 진행률','72%','+8%p'],['면접 도달률','38%','+5%p'],['최종 합격률','24%','+4%p'],['평균 결과 소요일','18일','-2일']]

function Periods({ value, onChange }) { return <div className="compare-periods">{periods.map((period) => <button className={value === period ? 'is-active' : ''} type="button" key={period} onClick={() => onChange(period)}>{period}</button>)}</div> }
function LineChart() { return <svg className="compare-line-chart" viewBox="0 0 500 170" role="img" aria-label="임시 지원 추이 그래프"><g className="grid"><path d="M25 25H485M25 65H485M25 105H485M25 145H485" /></g><path className="area" d="M28 125 105 107 181 116 258 70 334 87 410 42 482 53V146H28Z" /><path className="line" d="M28 125 105 107 181 116 258 70 334 87 410 42 482 53" /><g className="dots"><circle cx="28" cy="125" r="5"/><circle cx="105" cy="107" r="5"/><circle cx="181" cy="116" r="5"/><circle cx="258" cy="70" r="5"/><circle cx="334" cy="87" r="5"/><circle cx="410" cy="42" r="5"/><circle cx="482" cy="53" r="5"/></g></svg> }
function Bars() { return <div className="compare-bars">{[['지원 준비',12,100],['서류 심사',8,67],['면접',4,34],['최종 결과',3,25]].map(([label,count,width]) => <div key={label}><span>{label}</span><i><b style={{width:`${width}%`}} /></i><strong>{count}</strong></div>)}</div> }
function Funnel() { return <div className="compare-funnel">{[['지원','12','100%'],['서류','8','67%'],['면접','4','33%'],['합격','2','17%']].map(([label,count,rate]) => <div key={label}><span>{label}</span><strong>{count}</strong><small>{rate}</small></div>)}</div> }
function Risks() { return <div className="compare-risks">{[['기한 지난 할 일','3'],['7일 내 마감','4'],['예정된 면접','2'],['작성 중 문서','5']].map(([label,count]) => <button type="button" key={label}><span>{label}</span><strong>{count}</strong></button>)}</div> }
function Insight() { return <div className="compare-insight"><span>✦ 핵심 인사이트</span><p>최근 3개월간 지원 수와 면접 도달률이 함께 상승했습니다. 서류 단계에서 프로젝트 성과 수치를 강조한 지원서의 전환율이 더 높아요.</p><small>이전 기간보다 실제 지원 3건 증가 · 면접 도달률 5%p 상승</small></div> }
function Stats() { return <div className="compare-stats">{stats.map(([label,value,delta]) => <div key={label}><span>{label}</span><strong>{value}</strong><small>{delta}</small></div>)}</div> }

function Frame({ meta, children }) {
  const ref = useRef(null); const [visible,setVisible] = useState(false)
  useEffect(() => { const observer = new IntersectionObserver(([entry]) => { if(entry.isIntersecting){setVisible(true);observer.disconnect()} },{threshold:.1}); if(ref.current) observer.observe(ref.current); return () => observer.disconnect() },[])
  return <article ref={ref} className={`style-showcase analytics-concept analytics-concept--${meta[0]} ${visible?'is-visible':''}`}><header className="style-showcase__heading"><span>{meta[1]}</span><div><h2>{meta[2]}</h2><p>{meta[3]}</p></div></header>{children}</article>
}

function Neumorphic({ period,onPeriod,feedback,onAction }) { return <div className="analysis-demo analysis-neo">
  <header><div><small>JOBFLOW ANALYTICS</small><h3>지원 분석</h3><p>지원 흐름과 병목을 확인해 보세요.</p></div><Periods value={period} onChange={onPeriod} /></header>
  <Stats />
  <main><section className="neo-analysis-dial"><div><strong>68</strong><small>FLOW SCORE</small></div><h4>전환 흐름</h4><Funnel /></section><section className="neo-analysis-chart"><header><div><small>APPLICATION TREND</small><h4>실제 지원 추이</h4></div><button type="button" onClick={onAction}>분석 새로고침</button></header><LineChart /><Insight /></section></main>
  <section className="neo-analysis-bottom"><div><h4>현재 전형 단계</h4><Bars /></div><div><h4>준비 위험 신호</h4><Risks /></div></section><p className="analysis-feedback">{feedback}</p>
</div> }

function Glass({ period,onPeriod,feedback,onAction }) { return <div className="analysis-demo analysis-glass">
  <aside><header><span>YR</span><div><small>GOOD MORNING,</small><b>유림 님</b></div></header><div className="glass-side-title"><span>핵심 지표</span><button type="button" onClick={onAction}>＋</button></div><Stats /><section><h4>준비 위험 신호</h4><Risks /></section><footer><span>마지막 업데이트</span><b>오늘 09:30</b></footer></aside>
  <main><header><div><small>APPLICATION ANALYTICS</small><h3>지원 분석</h3></div><Periods value={period} onChange={onPeriod} /></header><section className="glass-overview"><div><header><div><small>ACTIVITY</small><h4>실제 지원 추이</h4></div><span>+18%</span></header><LineChart /></div><Insight /></section><section className="glass-lower"><div><header><small>CURRENT STATUS</small><h4>현재 전형 단계</h4></header><Bars /></div><div><header><small>CONVERSION</small><h4>지원 전환 흐름</h4></header><Funnel /></div></section></main><p className="analysis-feedback">{feedback}</p>
</div> }

function Cute({ period,onPeriod,feedback,onAction }) { return <div className="analysis-demo analysis-cute">
  <header><div><span>📊</span><div><small>MY CAREER REPORT</small><h3>유림 님의 지원 리포트</h3><p>이번 달에도 조금씩 성장하고 있어요!</p></div></div><button type="button" onClick={onAction}>리포트 저장 ♡</button></header><Periods value={period} onChange={onPeriod} />
  <main><section className="cute-analytics-stats"><Stats /></section><section className="cute-trend-card"><header><b>지원 리듬</b><span>지난 기간보다 +18% 🌱</span></header><LineChart /></section><section className="cute-insight-card"><Insight /><i>✨</i></section><section className="cute-stage-card"><header><b>지금 어디쯤?</b><span>12 applications</span></header><Bars /></section><section className="cute-funnel-card"><b>나의 지원 여정</b><Funnel /></section><section className="cute-risk-card"><b>잊지 말아요!</b><Risks /></section></main><p className="analysis-feedback">{feedback}</p>
</div> }

function Warm({ period,onPeriod,feedback,onAction }) { return <div className="analysis-demo analysis-warm">
  <header><div><strong>JobFlow Report</strong><span>나의 취업 준비 기록</span></div><time>September 09, 2026</time></header>
  <section className="warm-report-title"><div><small>THREE MONTH REVIEW</small><h3>지원의 흐름을<br />천천히 돌아보는 시간</h3><p>숫자 사이에서 내가 잘해온 것과 다음에 챙길 것을 발견합니다.</p></div><div><span>조회 기간</span><Periods value={period} onChange={onPeriod} /></div></section>
  <main><section className="warm-report-numbers"><span>이번 기록의 숫자</span><Stats /></section><section className="warm-report-chart"><header><h4>지원의 흐름</h4><i>꾸준히 상승 중</i></header><LineChart /><p>7월 중순부터 지원 횟수가 늘었고, 면접으로 이어지는 흐름도 함께 좋아졌어요.</p></section><section className="warm-report-note"><span>EDITOR’S NOTE</span><Insight /><button type="button" onClick={onAction}>이 조언을 오늘의 할 일로 남기기 →</button></section><section className="warm-report-detail"><div><h4>단계별 기록</h4><Bars /></div><div><h4>다가오는 준비</h4><Risks /></div></section></main><p className="analysis-feedback">{feedback}</p>
</div> }

function Minimal({ period,onPeriod,feedback,onAction }) { return <div className="analysis-demo analysis-minimal">
  <header><div><strong>JF</strong><span>Analytics / Application overview</span></div><div><Periods value={period} onChange={onPeriod} /><button type="button" onClick={onAction}>Export</button></div></header>
  <Stats /><section className="minimal-analysis-grid"><div className="minimal-trend"><header><h3>Application trend</h3><span>Weekly · 12 total</span></header><LineChart /></div><div className="minimal-stage"><header><h3>Current stage</h3><span>Count</span></header><Bars /></div><div className="minimal-table"><header><h3>Conversion</h3><span>Last updated 09:30</span></header><Funnel /></div><div className="minimal-insight"><Insight /></div></section><section className="minimal-risk"><header><b>Risk monitor</b><span>4 categories</span></header><Risks /></section><p className="analysis-feedback">{feedback}</p>
</div> }

function Hybrid({ period,onPeriod,feedback,onAction }) { return <div className="analysis-demo analysis-hybrid">
  <header><div><small>JOBFLOW INSIGHT</small><h3>지원 분석</h3><p>지원 흐름을 이해하고 다음 행동을 결정하세요.</p></div><Periods value={period} onChange={onPeriod} /></header>
  <Stats /><Insight />
  <main><section className="hybrid-analysis-trend"><header><div><small>APPLICATION TREND</small><h4>실제 지원 추이</h4></div><button type="button" onClick={onAction}>✦ AI 분석 업데이트</button></header><LineChart /></section><section className="hybrid-analysis-stage"><header><small>CURRENT PIPELINE</small><h4>현재 전형 단계</h4></header><Bars /></section><section className="hybrid-analysis-funnel"><header><small>CONVERSION FLOW</small><h4>지원 전환 흐름</h4></header><Funnel /></section></main><section className="hybrid-analysis-risks"><header><div><small>ACTION REQUIRED</small><h4>준비 위험 신호</h4></div><span>우선순위 순</span></header><Risks /></section><p className="analysis-feedback">{feedback}</p>
</div> }

function Signature({ period,onPeriod,feedback,onAction }) { return <div className="analysis-demo analysis-signature">
  <header><div><span className="signature-mark">JF</span><div><small>JOBFLOW CAREER INTELLIGENCE</small><h3>지원 분석</h3><p>지원 데이터에서 다음 행동을 발견하세요.</p></div></div><div><Periods value={period} onChange={onPeriod} /><button className="signature-refresh" type="button" onClick={onAction}>분석 업데이트</button></div></header>
  <section className="signature-summary"><div className="signature-intro"><small>최근 3개월 성과</small><h4>지원 흐름이 안정적으로 <em>상승하고 있어요.</em></h4><p>지원 횟수와 면접 도달률이 함께 개선되었습니다.</p></div><Stats /></section>
  <div className="signature-ai-note"><div className="signature-ai-orb">✦</div><div><span>AI CAREER INSIGHT</span><h4>프로젝트 성과 수치를 지원서 첫 문단으로 끌어올려 보세요.</h4><p>성과를 구체적으로 작성한 지원서의 면접 전환율이 평균보다 14%p 높았습니다.</p></div><button type="button" onClick={onAction}>근거 경험 확인　→</button></div>
  <main className="signature-layout"><section className="signature-trend"><header><div><small>APPLICATION TREND</small><h4>실제 지원 추이</h4></div><span>이전 기간 대비 <b>+18%</b></span></header><LineChart /></section><aside className="signature-side"><section className="signature-stage"><header><small>CURRENT PIPELINE</small><h4>현재 전형 단계</h4></header><Bars /></section><section className="signature-funnel"><header><small>CONVERSION</small><h4>지원 전환 흐름</h4></header><Funnel /></section></aside></main>
  <section className="signature-risks"><header><div><small>NEXT ACTION</small><h4>지금 확인할 준비 항목</h4></div><span>중요도 순으로 정렬</span></header><Risks /></section><p className="analysis-feedback">{feedback}</p>
</div> }

const views={neumorphic:Neumorphic,glass:Glass,cute:Cute,warm:Warm,minimal:Minimal,hybrid:Hybrid,signature:Signature}
function StyleComparisonPage(){const[selected,setSelected]=useState({});const[feedback,setFeedback]=useState({});return <section className="style-comparison-page"><div className="style-comparison-intro"><span>ANALYTICS DESIGN LAB</span><h1>지원 분석 스타일 비교</h1><p>동일한 임시 분석 데이터를 다섯 가지 디자인 언어로 구성했습니다. 기간 버튼과 동작 버튼을 직접 눌러보며 정보 전달 방식과 조작감을 비교해보세요.</p></div><div className="style-showcase-list">{concepts.map(meta=>{const View=views[meta[0]];return <Frame key={meta[0]} meta={meta}><View period={selected[meta[0]]||'3개월'} onPeriod={value=>setSelected(state=>({...state,[meta[0]]:value}))} feedback={feedback[meta[0]]||'버튼을 눌러 반응을 확인해보세요.'} onAction={()=>setFeedback(state=>({...state,[meta[0]]:'비교용 버튼을 눌렀습니다. 실제 데이터는 변경되지 않아요.'}))}/></Frame>})}</div></section>}
export default StyleComparisonPage
