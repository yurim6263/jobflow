// 지원 단계와 최종 결과의 선택지, 화면 표시명, Badge 색상을 정의합니다.

export const applicationStages = [
  ['preparing', '지원 준비'],
  ['applied', '지원 완료'],
  ['screening', '서류 심사'],
  ['interview', '면접'],
  ['completed', '최종 결과'],
]

export const applicationStageMeta = {
  preparing: { label: '지원 준비', tone: 'warning' },
  applied: { label: '지원 완료', tone: 'info' },
  screening: { label: '서류 심사', tone: 'info' },
  interview: { label: '면접', tone: 'warning' },
  completed: { label: '최종 결과', tone: 'success' },
}

export const applicationResults = [
  ['pending', '결과 대기'],
  ['accepted', '합격'],
  ['rejected', '불합격'],
  ['withdrawn', '지원 철회'],
]

export const applicationResultMeta = {
  pending: { label: '결과 대기', tone: 'default' },
  accepted: { label: '합격', tone: 'success' },
  rejected: { label: '불합격', tone: 'danger' },
  withdrawn: { label: '지원 철회', tone: 'default' },
}
