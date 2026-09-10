// 전체 화면 적용 전에 JobFlow 시그니처 디자인 시스템의 기본 요소를 검토합니다.
import { useState } from 'react'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import Select from '../components/ui/Select.jsx'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/PageState.jsx'

const colors = [
  ['Primary','#7C8FC4'],['Primary soft','#F0F3FA'],['Background','#F1F4F7'],['Surface','#FFFFFF'],
  ['Text','#263141'],['Secondary','#647084'],['Success','#639782'],['Warning','#C59453'],['Danger','#C26767'],
]

const applicationStages = ['지원 준비', '서류 심사', '면접', '최종 결과'].map((stage) => ({ value: stage, label: stage }))

function UiGuidePage() {
  const [isModalOpen,setIsModalOpen] = useState(false)
  const [toggle,setToggle] = useState(true)
  const [tab,setTab] = useState('지원 현황')
  const [notice,setNotice] = useState('')
  const [stage,setStage] = useState('서류 심사')

  return <section className="signature-ui-guide">
    <div className="signature-ui-guide__intro"><span>JOBFLOW DESIGN SYSTEM / DRAFT</span><h1>공통 UI</h1><p>09 시그니처 스타일을 전체 화면에 적용하기 전에 색상, 표면, 입력 요소와 반응 방식을 한곳에서 확인합니다.</p></div>

    <section className="signature-guide-section"><header><span>01</span><div><h2>Foundation</h2><p>색상과 글자, 모서리와 그림자의 기본 규칙</p></div></header>
      <div className="signature-guide-foundation"><Card title="Color palette" className="signature-guide-card"><div className="signature-color-grid">{colors.map(([name,color])=><div key={name}><i style={{background:color}}/><span>{name}</span><code>{color}</code></div>)}</div></Card><Card title="Typography" className="signature-guide-card signature-type-card"><h1>페이지 제목 28px</h1><h2>카드 제목 18px</h2><h3>영역 제목 15px</h3><p>본문은 정보를 편안하게 읽을 수 있는 14px을 사용합니다.</p><small>설명과 부가 정보는 12px · SECONDARY LABEL</small></Card><Card title="Surface & radius" className="signature-guide-card signature-surface-card"><div className="surface-sample surface-sample--base"><b>기본 카드</b><span>15px radius · soft shadow</span></div><div className="surface-sample surface-sample--raised"><b>상호작용 카드</b><span>hover 시 3px 상승</span></div><div className="surface-sample surface-sample--inset"><b>눌림 영역</b><span>버튼과 선택 제어에만 사용</span></div></Card></div>
    </section>

    <section className="signature-guide-section"><header><span>02</span><div><h2>Buttons & controls</h2><p>같은 형태를 유지하고 역할과 상태만 명확하게 구분</p></div></header>
      <Card className="signature-guide-card"><div className="signature-guide-block"><h3>버튼</h3><div className="ui-row"><Button onClick={()=>setNotice('기본 버튼을 눌렀습니다.')}>기본 버튼</Button><Button variant="secondary" onClick={()=>setNotice('보조 버튼을 눌렀습니다.')}>보조 버튼</Button><Button variant="danger" onClick={()=>setNotice('위험 버튼을 눌렀습니다.')}>삭제</Button><Button disabled>비활성</Button><button className="signature-icon-button" type="button" aria-label="추가" onClick={()=>setNotice('아이콘 버튼을 눌렀습니다.')}>＋</button></div>{notice&&<p className="signature-demo-feedback">{notice}</p>}</div><div className="signature-guide-block"><h3>선택과 토글</h3><div className="signature-control-row"><div className="signature-segment">{['지원 현황','일정','문서'].map(item=><button className={tab===item?'is-active':''} type="button" key={item} onClick={()=>setTab(item)}>{item}</button>)}</div><button className={`signature-switch ${toggle?'is-on':''}`} type="button" aria-pressed={toggle} onClick={()=>setToggle(value=>!value)}><span/><b>{toggle?'알림 켜짐':'알림 꺼짐'}</b></button><label className="signature-check"><input type="checkbox" defaultChecked/><span>중요 항목만 보기</span></label></div></div></Card>
    </section>

    <section className="signature-guide-section"><header><span>03</span><div><h2>Cards</h2><p>모든 카드는 같은 표면 규칙을 사용하고 배치와 내용으로 중요도를 표현</p></div></header>
      <div className="signature-card-examples"><Card title="기본 정보 카드" className="signature-guide-card"><p>관심 공고와 지원 문서처럼 일반 정보를 담습니다.</p><Button variant="secondary">자세히 보기</Button></Card><Card className="signature-guide-card signature-stat-example"><span>면접 도달률</span><strong>38%</strong><small>이전 기간보다 5%p 상승</small><div><i/></div></Card><Card className="signature-guide-card signature-ai-example"><span>✦ AI CAREER INSIGHT</span><h3>성과 수치를 지원서 첫 문단으로 끌어올려 보세요.</h3><p>분석 결과도 진한 배경 없이 같은 카드 체계를 유지합니다.</p><button type="button">근거 경험 확인 →</button></Card><Card className="signature-guide-card signature-action-example"><span>확인이 필요해요</span><strong>기한이 지난 할 일 3개</strong><small>위험 정보는 작은 색상과 문구로 강조합니다.</small></Card></div>
    </section>

    <section className="signature-guide-section"><header><span>04</span><div><h2>Forms</h2><p>입력 중인 정보와 오류를 명확하게 확인하는 폼 요소</p></div></header>
      <Card className="signature-guide-card"><div className="signature-form-grid"><Input id="guide-company" label="회사명" placeholder="회사명을 입력하세요"/><Select id="guide-stage" label="지원 단계" options={applicationStages} value={stage} onChange={setStage}/><Input id="guide-error" label="이메일" defaultValue="wrong-email" error="올바른 이메일 형식을 입력해주세요."/><label className="field signature-textarea"><span className="field__label">메모</span><textarea className="input" placeholder="지원 과정에서 기억할 내용을 작성하세요."/></label></div></Card>
    </section>

    <section className="signature-guide-section"><header><span>05</span><div><h2>Status & feedback</h2><p>상태, 성공, 경고와 오류를 색상만으로 구분하지 않음</p></div></header>
      <div className="signature-guide-feedback-grid"><Card title="배지" className="signature-guide-card"><div className="ui-row"><Badge>관심</Badge><Badge tone="info">지원 준비</Badge><Badge tone="success">합격</Badge><Badge tone="warning">면접 예정</Badge><Badge tone="danger">마감</Badge></div></Card><Card title="알림" className="signature-guide-card"><div className="signature-alert signature-alert--success"><b>저장 완료</b><span>변경사항을 저장했습니다.</span></div><div className="signature-alert signature-alert--warning"><b>일정 확인</b><span>3일 이내 마감 공고가 있습니다.</span></div><div className="signature-alert signature-alert--danger"><b>불러오기 실패</b><span>잠시 후 다시 시도해주세요.</span></div></Card></div>
    </section>

    <section className="signature-guide-section"><header><span>06</span><div><h2>Data & list</h2><p>취업 현황을 빠르게 읽는 통계, 진행률과 목록</p></div></header>
      <div className="signature-guide-data"><Card title="핵심 지표" className="signature-guide-card"><div className="signature-mini-stats"><div><span>진행 중 지원</span><strong>8</strong><small>이번 달 +3</small></div><div><span>서류 진행률</span><strong>72%</strong><small>+8%p</small></div><div><span>예정된 면접</span><strong>2</strong><small>이번 주</small></div></div></Card><Card title="지원 목록" className="signature-guide-card"><div className="signature-list-sample"><button type="button"><i>01</i><span><b>JobFlow · 프로덕트 직무</b><small>서류 심사 · D-3</small></span><Badge tone="info">진행 중</Badge></button><button type="button"><i>02</i><span><b>테크컴퍼니 · 서비스 기획</b><small>면접 예정 · 9월 12일</small></span><Badge tone="warning">면접</Badge></button></div></Card></div>
    </section>

    <section className="signature-guide-section"><header><span>07</span><div><h2>States & modal</h2><p>데이터가 없거나 처리 중일 때도 같은 분위기 유지</p></div></header>
      <div className="signature-guide-state-grid"><Card title="로딩" className="signature-guide-card"><LoadingState message="지원 데이터를 분석하는 중입니다."/></Card><Card title="빈 화면" className="signature-guide-card"><EmptyState title="아직 등록된 지원이 없습니다."/></Card><Card title="오류" className="signature-guide-card"><ErrorState message="데이터를 불러오지 못했습니다."/></Card><Card title="모달" className="signature-guide-card"><p>등록과 확인 창의 크기와 표면을 확인합니다.</p><Button onClick={()=>setIsModalOpen(true)}>모달 열기</Button></Card></div>
    </section>

    <Modal isOpen={isModalOpen} title="지원 정보 등록" onClose={()=>setIsModalOpen(false)}><div className="signature-modal-sample"><Input id="guide-modal-company" label="회사명" placeholder="회사명을 입력하세요"/><Input id="guide-modal-position" label="직무명" placeholder="직무명을 입력하세요"/><div className="modal-actions"><Button variant="secondary" onClick={()=>setIsModalOpen(false)}>취소</Button><Button onClick={()=>setIsModalOpen(false)}>저장</Button></div></div></Modal>
  </section>
}
export default UiGuidePage
