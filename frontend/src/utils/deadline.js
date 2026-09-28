function localDate(value) {
  if (!value) return null
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number)
    return new Date(year, month - 1, day)
  }
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function startOfDay(value) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate())
}

export function deadlineMeta(value, { exact = false, now = new Date() } = {}) {
  const due = localDate(value)
  if (!due) return { level: 'none', label: '마감일 미정', days: null }

  const dayMs = 24 * 60 * 60 * 1000
  const days = Math.round((startOfDay(due) - startOfDay(now)) / dayMs)
  const overdue = exact ? due < now : days < 0

  if (overdue && days === 0) return { level: 'overdue', label: '마감 시간 지남', days }
  if (overdue) return { level: 'overdue', label: `기한 지남 · D+${Math.abs(days)}`, days }
  if (days === 0) return { level: 'today', label: '오늘 마감', days }
  if (days <= 3) return { level: 'soon', label: `마감 D-${days}`, days }
  if (days <= 7) return { level: 'week', label: `마감 D-${days}`, days }
  return { level: 'safe', label: `마감 D-${days}`, days }
}

export function formatDeadline(value, options = {}) {
  const due = localDate(value)
  if (!due) return ''
  return new Intl.DateTimeFormat('ko-KR', options).format(due)
}
