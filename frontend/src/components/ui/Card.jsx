// 내용을 보기 좋게 묶어 보여주는 흰색 상자입니다.
// 제목과 오른쪽 버튼을 선택해서 넣을 수 있습니다.

function Card({ title, action, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && <div className="card__header"><h2>{title}</h2>{action}</div>}
      {children}
    </section>
  )
}

export default Card
