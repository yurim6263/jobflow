// 중요한 내용을 확인하거나 입력할 때 띄우는 작은 창입니다.
// 바깥 영역이나 닫기 버튼을 누르면 창을 닫습니다.

import { useEffect } from 'react'

function Modal({ isOpen, title, children, onClose, className = '', closeDisabled = false }) {
  useEffect(() => {
    if (!isOpen) return undefined
    const previousOverflow = document.body.style.overflow
    const previousPaddingRight = document.body.style.paddingRight
    const pageArea = document.querySelector('.page-area')
    const previousPageOverflow = pageArea?.style.overflowY
    const scrollbarWidth = pageArea ? 0 : window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    if (pageArea) pageArea.style.overflowY = 'hidden'
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`
    return () => {
      document.body.style.overflow = previousOverflow
      document.body.style.paddingRight = previousPaddingRight
      if (pageArea) pageArea.style.overflowY = previousPageOverflow || ''
    }
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby="modal-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal__header">
          <h2 id="modal-title">{title}</h2>
          <button className="modal__close" type="button" onClick={onClose} disabled={closeDisabled} aria-label="닫기">×</button>
        </div>
        <div className="modal__body">{children}</div>
      </section>
    </div>
  )
}

export default Modal
