// 로그인하지 않은 사용자가 보호된 페이지에 접근하면 로그인 화면으로 보냅니다.

import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext.jsx'

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <div className="page-state"><div className="spinner" /><p>로그인 상태를 확인하고 있습니다.</p></div>
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return children
}

export default ProtectedRoute
