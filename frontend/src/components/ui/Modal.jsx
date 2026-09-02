// 중요한 내용을 확인하거나 입력할 때 띄우는 작은 창입니다.
// 바깥 영역이나 닫기 버튼을 누르면 창을 닫습니다.

function Modal({ isOpen, title, children, onClose, className = '' }) {
  if (!isOpen) return null

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby="modal-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal__header">
          <h2 id="modal-title">{title}</h2>
          <button className="modal__close" type="button" onClick={onClose} aria-label="닫기">×</button>
        </div>
        {children}
      </section>
    </div>
  )
}

export default Modal
