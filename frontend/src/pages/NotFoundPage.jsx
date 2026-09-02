// 없는 주소로 들어왔을 때 안내하는 페이지입니다.
// 사용자가 홈으로 다시 이동할 수 있게 합니다.

import { Link } from 'react-router-dom'

function NotFoundPage() {
  return <section className="card empty-state"><h1>페이지를 찾을 수 없습니다.</h1><Link to="/">홈으로 돌아가기</Link></section>
}

export default NotFoundPage
