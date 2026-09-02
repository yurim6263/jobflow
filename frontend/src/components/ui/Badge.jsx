// 공고 상태를 짧은 글과 색상으로 보여주는 표시입니다.
// 기본, 진행, 성공, 주의, 위험 색상을 사용할 수 있습니다.

function Badge({ children, tone = 'default' }) {
  return <span className={`badge badge--${tone}`}>{children}</span>
}

export default Badge
