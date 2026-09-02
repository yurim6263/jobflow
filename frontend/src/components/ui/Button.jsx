// 화면에서 함께 사용하는 버튼입니다.
// 버튼의 색상과 크기를 같은 모습으로 유지합니다.

function Button({ children, variant = 'primary', type, ...props }) {
  const resolvedType = type ?? (props.onClick ? 'button' : 'submit')
  return <button type={resolvedType} className={`button button--${variant}`} {...props}>{children}</button>
}

export default Button
