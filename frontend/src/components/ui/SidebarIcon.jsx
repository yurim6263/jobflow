// 사이드바 메뉴별로 사용하는 단순 선형 SVG 아이콘을 제공합니다.

const iconPaths = {
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5.5 9.5V21h13V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </>
  ),
  jobs: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M3 12h18" />
      <path d="M10 12v2h4v-2" />
    </>
  ),
  inbox: (
    <>
      <path d="M4 5h16v14H4z" />
      <path d="M4 14h5l1.5 2h3L15 14h5" />
      <path d="M12 3v8M9 8l3 3 3-3" />
    </>
  ),
  applications: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4.5V3h6v1.5" />
      <path d="m8.5 12 2 2 5-5" />
    </>
  ),
  todos: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="m8 12 2.5 2.5L16.5 8" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4M17 3v4M3 10h18" />
      <path d="M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01" />
    </>
  ),
  documents: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v5h5M9 12h6M9 16h6" />
    </>
  ),
  career: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="m8 12 2.5 2.5L16.5 8" />
    </>
  ),
  interview: (
    <>
      <path d="M7 3h10l2 4-2 14H7L5 7z" />
      <path d="m9 7 3 4 3-4M12 11v6" />
    </>
  ),
  analytics: (
    <>
      <path d="M5 19v-6M9.5 19V9M14 19v-4M18.5 19V5" />
      <path d="M3 21h18" />
    </>
  ),
  components: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18h1.2a1.8 1.8 0 0 0 1.1-3.2l-.5-.4a1.5 1.5 0 0 1 .9-2.7H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3Z" />
      <path d="M7.5 10h.01M9.5 6.8h.01M14 6.5h.01M17 9h.01" />
    </>
  ),
}

function SidebarIcon({ name }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {iconPaths[name]}
    </svg>
  )
}

export default SidebarIcon
