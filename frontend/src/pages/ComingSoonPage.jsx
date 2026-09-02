// 아직 구현되지 않은 기능에 공통으로 사용하는 준비 중 화면입니다.

import Card from '../components/ui/Card.jsx'
import { usePageHeader } from '../contexts/PageHeaderContext.jsx'

function ComingSoonPage({ title, description }) {
  usePageHeader(title)
  return <Card className="coming-soon"><span className="coming-soon__icon">◇</span><h1>{title}</h1><p>{description}</p><span className="badge">준비 중</span></Card>
}

export default ComingSoonPage
