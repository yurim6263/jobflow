// 글자를 입력하거나 검색할 때 사용하는 입력칸입니다.
// 제목과 오류 안내를 함께 보여줄 수 있습니다.

function Input({ id, label, error, ...props }) {
  return (
    <label className="field" htmlFor={id}>
      {label && <span className="field__label">{label}</span>}
      <input id={id} className={`input ${error ? 'input--error' : ''}`} {...props} />
      {error && <span className="field__error">{error}</span>}
    </label>
  )
}

export default Input
