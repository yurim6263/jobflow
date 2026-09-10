// 공통 사이드바와 상단바를 배치하고 현재 페이지 내용을 표시합니다.

import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import Button from '../components/ui/Button.jsx'
import SidebarIcon from '../components/ui/SidebarIcon.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { PageHeaderProvider } from '../contexts/PageHeaderContext.jsx'

function defaultPageTitle(pathname) {
  if (pathname === '/') return '홈'
  if (pathname.startsWith('/jobs/')) return '공고 상세'
  if (pathname === '/jobs') return '관심 공고'
  if (pathname === '/job-inbox') return '공고 수집'
  if (pathname.startsWith('/applications/')) return '지원 상세'
  if (pathname === '/applications') return '지원 현황'
  if (pathname === '/todos') return '할 일'
  if (pathname === '/calendar') return '캘린더'
  if (pathname.startsWith('/documents/')) return '문서 상세'
  if (pathname === '/documents') return '지원 문서'
  if (pathname === '/career') return '경력 관리'
  if (pathname === '/interview') return '면접 준비'
  if (pathname === '/analytics') return '지원 분석'
  if (pathname === '/mypage') return '마이페이지'
  if (pathname === '/ui-guide') return '공통 UI'
  if (pathname === '/style-comparison') return '스타일 비교'
  if (pathname === '/login') return '로그인'
  if (pathname === '/signup') return '회원가입'
  return 'JobFlow'
}

function AppLayout() {
  const { user, profile, loading, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [pageHeader, setPageHeader] = useState(null)
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 640px)').matches)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => window.matchMedia('(max-width: 900px)').matches)
  const nickname = profile?.display_name || user?.user_metadata?.display_name || user?.user_metadata?.full_name || user?.user_metadata?.name
  const accountLabel = nickname ? `${nickname} 님` : user?.email

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 640px)')
    const compactQuery = window.matchMedia('(max-width: 900px)')
    const handleMobile = (event) => setIsMobile(event.matches)
    const handleCompact = (event) => { if (event.matches) setSidebarCollapsed(true) }
    mobileQuery.addEventListener('change', handleMobile)
    compactQuery.addEventListener('change', handleCompact)
    return () => {
      mobileQuery.removeEventListener('change', handleMobile)
      compactQuery.removeEventListener('change', handleCompact)
    }
  }, [])

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className={`app-layout ${sidebarCollapsed ? 'app-layout--sidebar-collapsed' : ''}`}>
      <header className="header">
        <div className="header__left">
          <button className="header__menu-toggle" type="button" aria-label={sidebarCollapsed ? '메뉴 열기' : '메뉴 닫기'} aria-expanded={!sidebarCollapsed} onClick={() => setSidebarCollapsed((value) => !value)}>
            <span /><span /><span />
          </button>
          <NavLink className="header__logo" to="/" aria-label="JobFlow 홈">
            <img src="/assets/jobflow-logo.png" alt="JobFlow" />
          </NavLink>
          <strong className="header__title">{pageHeader?.title || defaultPageTitle(location.pathname)}</strong>
        </div>
        <div className="header__right">
          {pageHeader?.actionLabel && <Button onClick={pageHeader.onAction}>{pageHeader.actionLabel}</Button>}
          {!loading && (
            <div className="header__auth">
              {user ? (
                <>
                  <span className="header__email">{accountLabel}</span>
                  <NavLink className="button button--secondary" to="/mypage">마이페이지</NavLink>
                  <Button variant="secondary" onClick={handleSignOut}>로그아웃</Button>
                </>
              ) : (
                <>
                  <NavLink className="button button--secondary" to="/login">로그인</NavLink>
                  <NavLink className="button button--primary" to="/signup">회원가입</NavLink>
                </>
              )}
            </div>
          )}
        </div>
      </header>
      <div className="app-body">
        <aside className={`sidebar ${sidebarCollapsed ? 'sidebar--collapsed' : ''}`}>
          <button className="sidebar-toggle" type="button" aria-label={sidebarCollapsed ? '사이드바 펼치기' : '사이드바 접기'} aria-expanded={!sidebarCollapsed} onClick={() => setSidebarCollapsed((value) => !value)}>
            <span /><span /><span />
          </button>
          <nav className="nav-list" aria-label="주요 메뉴" onClick={() => { if (isMobile) setSidebarCollapsed(true) }}>
          <div className="nav-group">
            <NavLink to="/" title="홈"><SidebarIcon name="home" /><span>홈</span></NavLink>
          </div>
          <div className="nav-group">
            <span className="nav-section-title">채용 관리</span>
            <NavLink to="/job-inbox" title="공고 수집"><SidebarIcon name="inbox" /><span>공고 수집</span></NavLink>
            <NavLink to="/jobs" title="관심 공고"><SidebarIcon name="jobs" /><span>관심 공고</span></NavLink>
            <NavLink to="/applications" title="지원 현황"><SidebarIcon name="applications" /><span>지원 현황</span></NavLink>
          </div>
          <div className="nav-group">
            <span className="nav-section-title">일정 관리</span>
            <NavLink to="/todos" title="할 일"><SidebarIcon name="todos" /><span>할 일</span></NavLink>
            <NavLink to="/calendar" title="캘린더"><SidebarIcon name="calendar" /><span>캘린더</span></NavLink>
          </div>
          <div className="nav-group">
            <span className="nav-section-title">취업 준비</span>
            <NavLink to="/career" title="경력 관리"><SidebarIcon name="career" /><span>경력 관리</span></NavLink>
            <NavLink to="/documents" title="지원 문서"><SidebarIcon name="documents" /><span>지원 문서</span></NavLink>
            <NavLink to="/interview" title="면접 준비"><SidebarIcon name="interview" /><span>면접 준비</span></NavLink>
          </div>
          <div className="nav-group">
            <span className="nav-section-title">인사이트</span>
            <NavLink to="/analytics" title="지원 분석"><SidebarIcon name="analytics" /><span>지원 분석</span></NavLink>
            <NavLink to="/style-comparison" title="스타일 비교"><SidebarIcon name="palette" /><span>스타일 비교</span></NavLink>
            <NavLink to="/ui-guide" title="공통 UI"><SidebarIcon name="components" /><span>공통 UI</span></NavLink>
          </div>
          </nav>
          {!loading && user && <div className="sidebar-mobile-account"><span>{accountLabel}</span><NavLink className="button button--secondary" to="/mypage" onClick={() => setSidebarCollapsed(true)}>마이페이지</NavLink><Button variant="secondary" onClick={handleSignOut}>로그아웃</Button></div>}
        </aside>
        {isMobile && !sidebarCollapsed && <button className="sidebar-backdrop" type="button" aria-label="메뉴 닫기" onClick={() => setSidebarCollapsed(true)} />}
        <div className="page-area">
        <PageHeaderProvider setPageHeader={setPageHeader}>
          <main className="main-content"><Outlet /></main>
        </PageHeaderProvider>
        </div>
      </div>
    </div>
  )
}

export default AppLayout
