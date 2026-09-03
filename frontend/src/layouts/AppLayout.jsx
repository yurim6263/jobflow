// 공통 사이드바와 상단바를 배치하고 현재 페이지 내용을 표시합니다.

import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import Button from '../components/ui/Button.jsx'
import SidebarIcon from '../components/ui/SidebarIcon.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { PageHeaderProvider } from '../contexts/PageHeaderContext.jsx'

function defaultPageTitle(pathname) {
  if (pathname === '/') return '취업 준비 워크스페이스'
  if (pathname.startsWith('/jobs/')) return '공고 상세'
  if (pathname === '/jobs') return '채용공고 관리'
  if (pathname === '/job-inbox') return '공고 수집함'
  if (pathname.startsWith('/applications/')) return '지원 상세'
  if (pathname === '/applications') return '지원 관리'
  if (pathname === '/todos') return 'Todo'
  if (pathname === '/calendar') return 'Calendar'
  if (pathname.startsWith('/documents/')) return '문서 상세'
  if (pathname === '/documents') return 'Documents'
  if (pathname === '/career') return 'Career'
  if (pathname === '/interview') return 'Interview'
  if (pathname === '/analytics') return 'Analytics'
  if (pathname === '/mypage') return '마이페이지'
  if (pathname === '/ui-guide') return '공통 UI'
  if (pathname === '/login') return '로그인'
  if (pathname === '/signup') return '회원가입'
  return 'JobFlow'
}

function AppLayout() {
  const { user, profile, loading, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [pageHeader, setPageHeader] = useState(null)
  const nickname = profile?.display_name || user?.user_metadata?.display_name
  const accountLabel = nickname ? `${nickname} 님` : user?.email

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <NavLink className="logo" to="/" aria-label="JobFlow 홈">
          <img src="/assets/jobflow-logo.png" alt="JobFlow" />
        </NavLink>
        <nav className="nav-list" aria-label="주요 메뉴">
          <div className="nav-group"><NavLink to="/"><SidebarIcon name="home" /><span>Home</span></NavLink><NavLink to="/jobs"><SidebarIcon name="jobs" /><span>Jobs</span></NavLink><NavLink to="/job-inbox"><SidebarIcon name="inbox" /><span>Job Inbox</span></NavLink><NavLink to="/applications"><SidebarIcon name="applications" /><span>Applications</span></NavLink><NavLink to="/todos"><SidebarIcon name="todos" /><span>Todo</span></NavLink><NavLink to="/calendar"><SidebarIcon name="calendar" /><span>Calendar</span></NavLink></div>
          <div className="nav-group"><span className="nav-section-title">CAREER</span><NavLink to="/documents"><SidebarIcon name="documents" /><span>Documents</span></NavLink><NavLink to="/career"><SidebarIcon name="career" /><span>Career</span></NavLink><NavLink to="/interview"><SidebarIcon name="interview" /><span>Interview</span></NavLink></div>
          <div className="nav-group"><span className="nav-section-title">INSIGHTS</span><NavLink to="/analytics"><SidebarIcon name="analytics" /><span>Analytics</span></NavLink></div>
        </nav>
      </aside>
      <div className="page-area">
        <header className="header">
          <strong className="header__title">{pageHeader?.title || defaultPageTitle(location.pathname)}</strong>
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
        <PageHeaderProvider setPageHeader={setPageHeader}>
          <main className="main-content"><Outlet /></main>
        </PageHeaderProvider>
      </div>
    </div>
  )
}

export default AppLayout
