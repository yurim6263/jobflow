// 만든 공통 UI를 한 화면에서 확인하는 페이지입니다.
// 개발 중 색상과 크기가 같은지 살펴볼 때 사용합니다.

import { useState } from 'react'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Modal from '../components/ui/Modal.jsx'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/PageState.jsx'

function UiGuidePage() {
  const [isModalOpen, setIsModalOpen] = useState(false)

  return (
    <section>
      <h1>공통 UI</h1>
      <p className="page-description">JobFlow에서 함께 사용할 화면 부품입니다.</p>
      <div className="ui-guide-grid">
        <Card title="버튼"><div className="ui-row"><Button>확인</Button><Button variant="secondary">취소</Button><Button variant="danger">삭제</Button></div></Card>
        <Card title="입력칸"><Input id="company" label="회사명" placeholder="회사명을 입력하세요" /></Card>
        <Card title="상태"><div className="ui-row"><Badge>관심</Badge><Badge tone="info">지원 준비</Badge><Badge tone="success">합격</Badge><Badge tone="warning">면접</Badge><Badge tone="danger">불합격</Badge></div></Card>
        <Card title="작은 창"><Button onClick={() => setIsModalOpen(true)}>창 열기</Button></Card>
        <Card title="안내 화면"><LoadingState /><EmptyState /><ErrorState /></Card>
      </div>
      <Modal isOpen={isModalOpen} title="공고 등록" onClose={() => setIsModalOpen(false)}><p>공고 입력 내용이 이곳에 들어갑니다.</p></Modal>
    </section>
  )
}

export default UiGuidePage
