// 주소에 맞는 페이지를 보여주는 파일입니다.
// 앞으로 새로운 화면을 만들 때 이곳에 주소를 추가합니다.

import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './layouts/AppLayout.jsx'
import ApplicationsPage from './pages/ApplicationsPage.jsx'
import AnalyticsPage from './pages/AnalyticsPage.jsx'
import ApplicationDetailPage from './pages/ApplicationDetailPage.jsx'
import CalendarPage from './pages/CalendarPage.jsx'
import CareerPage from './pages/CareerPage.jsx'
import DocumentsPage from './pages/DocumentsPage.jsx'
import DocumentDetailPage from './pages/DocumentDetailPage.jsx'
import ProtectedRoute from './components/auth/ProtectedRoute.jsx'
import HomePage from './pages/HomePage.jsx'
import JobsPage from './pages/JobsPage.jsx'
import JobDetailPage from './pages/JobDetailPage.jsx'
import JobInboxPage from './pages/JobInboxPage.jsx'
import InterviewsPage from './pages/InterviewsPage.jsx'
import InterviewDetailPage from './pages/InterviewDetailPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import MyPage from './pages/MyPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import SignupPage from './pages/SignupPage.jsx'
import StyleComparisonPage from './pages/StyleComparisonPage.jsx'
import TodosPage from './pages/TodosPage.jsx'
import UiGuidePage from './pages/UiGuidePage.jsx'

function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<ProtectedRoute><HomePage /></ProtectedRoute>} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/jobs" element={<ProtectedRoute><JobsPage /></ProtectedRoute>} />
        <Route path="/jobs/:jobId" element={<ProtectedRoute><JobDetailPage /></ProtectedRoute>} />
        <Route path="/job-inbox" element={<ProtectedRoute><JobInboxPage /></ProtectedRoute>} />
        <Route path="/applications" element={<ProtectedRoute><ApplicationsPage /></ProtectedRoute>} />
        <Route path="/applications/:applicationId" element={<ProtectedRoute><ApplicationDetailPage /></ProtectedRoute>} />
        <Route path="/todos" element={<ProtectedRoute><TodosPage /></ProtectedRoute>} />
        <Route path="/calendar" element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
        <Route path="/documents" element={<ProtectedRoute><DocumentsPage /></ProtectedRoute>} />
        <Route path="/documents/:documentId" element={<ProtectedRoute><DocumentDetailPage /></ProtectedRoute>} />
        <Route path="/career" element={<ProtectedRoute><CareerPage /></ProtectedRoute>} />
        <Route path="/interview" element={<ProtectedRoute><InterviewsPage /></ProtectedRoute>} />
        <Route path="/interview/:interviewId" element={<ProtectedRoute><InterviewDetailPage /></ProtectedRoute>} />
        <Route path="/analytics" element={<ProtectedRoute><AnalyticsPage /></ProtectedRoute>} />
        <Route path="/mypage" element={<ProtectedRoute><MyPage /></ProtectedRoute>} />
        <Route path="/ui-guide" element={<ProtectedRoute><UiGuidePage /></ProtectedRoute>} />
        <Route path="/style-comparison" element={<ProtectedRoute><StyleComparisonPage /></ProtectedRoute>} />
        <Route path="/404" element={<NotFoundPage />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
      </Route>
    </Routes>
  )
}

export default App
