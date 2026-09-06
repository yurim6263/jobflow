import { useRef, useState } from 'react'

export default function FileDropZone({ accept, disabled = false, onFile, className = '', children, label = '파일을 끌어 놓거나 선택', openOnClick = true }) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)

  function select(files) {
    const file = files?.[0]
    if (file && !disabled) onFile(file)
  }

  function handleDrop(event) {
    event.preventDefault(); setDragging(false)
    select(event.dataTransfer.files)
  }

  return <div
    className={`file-drop-zone ${dragging ? 'is-dragging' : ''} ${disabled ? 'is-disabled' : ''} ${className}`.trim()}
    role={openOnClick ? 'button' : undefined}
    tabIndex={openOnClick && !disabled ? 0 : undefined}
    aria-disabled={disabled}
    onClick={(event) => { if (event.target.closest('button, a, label')) return; if (openOnClick && !disabled) inputRef.current?.click() }}
    onKeyDown={(event) => { if (openOnClick && !disabled && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); inputRef.current?.click() } }}
    onDragEnter={(event) => { event.preventDefault(); if (!disabled) setDragging(true) }}
    onDragOver={(event) => event.preventDefault()}
    onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false) }}
    onDrop={handleDrop}
  >
    {children || <><strong>{label}</strong><span>클릭해서 파일을 선택할 수도 있습니다.</span></>}
    <input ref={inputRef} hidden type="file" accept={accept} disabled={disabled} onChange={(event) => { select(event.target.files); event.target.value = '' }} />
  </div>
}
