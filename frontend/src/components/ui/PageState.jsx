// 데이터를 기다리거나 문제가 생겼을 때 보여주는 안내 화면입니다.
// 로딩, 빈 화면, 오류 모습을 같은 방식으로 표시합니다.

export function LoadingState({ message = '불러오는 중입니다.' }) {
  return <div className="page-state"><span className="spinner" aria-hidden="true" /><p>{message}</p></div>
}

export function EmptyState({ title = '데이터가 없습니다.', description, action }) {
  return <div className="page-state"><h3>{title}</h3>{description && <p>{description}</p>}{action}</div>
}

export function ErrorState({ message = '문제가 발생했습니다.', action }) {
  return <div className="page-state page-state--error"><h3>{message}</h3>{action}</div>
}
