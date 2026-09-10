import { useEffect, useId, useRef, useState } from 'react'

function Select({ label, options = [], value, onChange, placeholder = '선택하세요', disabled = false, required = false, error, name, id: providedId, ariaLabel }) {
  const generatedId = useId()
  const id = providedId || generatedId
  const menuId = `${id}-listbox`
  const errorId = error ? `${id}-error` : undefined
  const rootRef = useRef(null)
  const triggerRef = useRef(null)
  const optionRefs = useRef([])
  const [isOpen, setIsOpen] = useState(false)
  const selectedIndex = options.findIndex((option) => option.value === value)
  const selected = options[selectedIndex]

  useEffect(() => {
    optionRefs.current = optionRefs.current.slice(0, options.length)
  }, [options.length])

  useEffect(() => {
    if (!isOpen) return undefined
    const closeOnOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target)) setIsOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [isOpen])

  const openAndFocus = (index) => {
    if (disabled || options.length === 0) return
    setIsOpen(true)
    requestAnimationFrame(() => optionRefs.current[Math.max(0, index)]?.focus())
  }

  const closeAndFocusTrigger = () => {
    setIsOpen(false)
    requestAnimationFrame(() => triggerRef.current?.focus())
  }

  const selectOption = (option) => {
    if (option.disabled) return
    onChange?.(option.value)
    closeAndFocusTrigger()
  }

  const handleTriggerClick = () => {
    if (isOpen) return setIsOpen(false)
    openAndFocus(selectedIndex >= 0 ? selectedIndex : 0)
  }

  const handleKeyDown = (event) => {
    if (event.key === 'Escape' && isOpen) {
      event.preventDefault()
      closeAndFocusTrigger()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()

    const enabledIndexes = options.map((option, index) => option.disabled ? -1 : index).filter((index) => index >= 0)
    if (enabledIndexes.length === 0) return
    const focusedIndex = optionRefs.current.indexOf(document.activeElement)
    const currentIndex = focusedIndex >= 0 ? focusedIndex : selectedIndex
    const currentPosition = enabledIndexes.indexOf(currentIndex)
    let nextPosition = currentPosition >= 0 ? currentPosition : 0

    if (!isOpen) nextPosition = event.key === 'ArrowUp' || event.key === 'End' ? enabledIndexes.length - 1 : 0
    else if (event.key === 'ArrowDown') nextPosition = Math.min(enabledIndexes.length - 1, nextPosition + 1)
    else if (event.key === 'ArrowUp') nextPosition = Math.max(0, nextPosition - 1)
    else if (event.key === 'Home') nextPosition = 0
    else if (event.key === 'End') nextPosition = enabledIndexes.length - 1

    openAndFocus(enabledIndexes[nextPosition])
  }

  return <div className="field">
    {label && <label className="field__label" htmlFor={id}>{label}</label>}
    <div className={`custom-select ${isOpen ? 'is-open' : ''} ${disabled ? 'is-disabled' : ''} ${error ? 'has-error' : ''}`} ref={rootRef} onKeyDown={handleKeyDown}>
      <input type="hidden" name={name} value={value ?? ''} disabled={disabled} />
      <button ref={triggerRef} id={id} className="custom-select__trigger" type="button" aria-label={!label ? ariaLabel || placeholder : undefined} aria-haspopup="listbox" aria-controls={menuId} aria-expanded={isOpen} aria-invalid={Boolean(error)} aria-describedby={errorId} aria-required={required} disabled={disabled} onClick={handleTriggerClick}>
        <span className={selected ? '' : 'is-placeholder'}>{selected?.label || placeholder}</span><i aria-hidden="true" />
      </button>
      {isOpen && <div id={menuId} className="custom-select__menu" role="listbox" aria-label={label || ariaLabel || placeholder}>{options.map((option, index) => <button ref={(node) => { optionRefs.current[index] = node }} className={option.value === value ? 'is-selected' : ''} type="button" role="option" aria-selected={option.value === value} disabled={option.disabled} key={option.value} onClick={() => selectOption(option)}><span>{option.label}</span>{option.value === value && <b aria-hidden="true">✓</b>}</button>)}</div>}
    </div>
    {error && <span id={errorId} className="field__error">{error}</span>}
  </div>
}

export default Select
