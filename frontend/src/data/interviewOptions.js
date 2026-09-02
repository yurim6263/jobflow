// Interview 화면에서 사용하는 단계·방식·상태·결과 이름과 색상을 모아둡니다.

export const interviewStageLabels = { practical: '실무 면접', culture: '인성 면접', executive: '임원 면접', final: '최종 면접', other: '기타' }
export const interviewFormatLabels = { in_person: '대면', video: '화상', phone: '전화', other: '기타' }
export const interviewStatusLabels = { scheduled: '진행 예정', completed: '진행 완료', cancelled: '진행 취소' }
export const interviewResultLabels = { pending: '결과 대기', passed: '합격', failed: '불합격', on_hold: '보류' }
export const interviewStatusTones = { scheduled: 'info', completed: 'success', cancelled: 'default' }
export const interviewResultTones = { pending: 'warning', passed: 'success', failed: 'danger', on_hold: 'default' }

export const interviewStages = Object.entries(interviewStageLabels)
export const interviewFormats = Object.entries(interviewFormatLabels)
export const interviewStatuses = Object.entries(interviewStatusLabels)
export const interviewResults = Object.entries(interviewResultLabels)
