import { deadlineMeta, formatDeadline } from '../../utils/deadline.js'

function DeadlineBadge({ value, exact = false, showDate = true, className = '' }) {
  const meta = deadlineMeta(value, { exact })
  const dateLabel = value && showDate
    ? formatDeadline(value, exact ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' } : { year: 'numeric', month: 'short', day: 'numeric' })
    : ''

  return (
    <span className={`deadline-badge deadline-badge--${meta.level} ${className}`.trim()}>
      <strong>{meta.label}</strong>
      {dateLabel && <span>{dateLabel}</span>}
    </span>
  )
}

export default DeadlineBadge
