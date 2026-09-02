// 각 페이지가 상단바 제목과 대표 동작을 AppLayout에 전달하도록 돕습니다.

import { createContext, useContext, useEffect, useRef } from 'react'

const PageHeaderContext = createContext(null)

export function PageHeaderProvider({ setPageHeader, children }) {
  return <PageHeaderContext.Provider value={setPageHeader}>{children}</PageHeaderContext.Provider>
}

export function usePageHeader(title, actionLabel, onAction) {
  const setPageHeader = useContext(PageHeaderContext)
  const actionRef = useRef(onAction)
  actionRef.current = onAction

  useEffect(() => {
    if (!setPageHeader) return undefined
    setPageHeader({
      title,
      actionLabel,
      onAction: actionLabel ? () => actionRef.current?.() : null,
    })
    return () => setPageHeader(null)
  }, [setPageHeader, title, actionLabel])
}
