// 문서 종류와 작성 상태의 선택지 및 화면 표시 정보를 정의합니다.

export const documentTypes = [['cover_letter', '자기소개서'], ['resume', '이력서'], ['portfolio', '포트폴리오'], ['other', '기타']]
export const documentStatuses = [['draft', '초안'], ['writing', '작성 중'], ['completed', '완료']]
export const documentTypeLabels = Object.fromEntries(documentTypes)
export const documentStatusLabels = Object.fromEntries(documentStatuses)
export const documentStatusTones = { draft: undefined, writing: 'warning', completed: 'success' }
