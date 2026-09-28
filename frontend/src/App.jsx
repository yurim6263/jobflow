import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './layouts/AppLayout.jsx'
import ProtectedRoute from './components/auth/ProtectedRoute.jsx'
import { LoadingState } from './components/ui/PageState.jsx'

const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage.jsx'))
const ApplicationDetailPage = lazy(() => import('./pages/ApplicationDetailPage.jsx'))
const ApplicationsPage = lazy(() => import('./pages/ApplicationsPage.jsx'))
const CalendarPage = lazy(() => import('./pages/CalendarPage.jsx'))
const CareerPage = lazy(() => import('./pages/CareerPage.jsx'))
const DocumentDetailPage = lazy(() => import('./pages/DocumentDetailPage.jsx'))
const DocumentsPage = lazy(() => import('./pages/DocumentsPage.jsx'))
const HomePage = lazy(() => import('./pages/HomePage.jsx'))
const InterviewDetailPage = lazy(() => import('./pages/InterviewDetailPage.jsx'))
const InterviewsPage = lazy(() => import('./pages/InterviewsPage.jsx'))
const JobDetailPage = lazy(() => import('./pages/JobDetailPage.jsx'))
const JobInboxPage = lazy(() => import('./pages/JobInboxPage.jsx'))
const JobsPage = lazy(() => import('./pages/JobsPage.jsx'))
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'))
const MyPage = lazy(() => import('./pages/MyPage.jsx'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'))
const SignupPage = lazy(() => import('./pages/SignupPage.jsx'))
const TodosPage = lazy(() => import('./pages/TodosPage.jsx'))
const UiGuidePage = lazy(() => import('./pages/UiGuidePage.jsx'))

function ProtectedPage({ children }) {
  return <ProtectedRoute>{children}</ProtectedRoute>
}

function App() {
  return (
    <Suspense fallback={<LoadingState message="화면을 불러오는 중입니다." />}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<ProtectedPage><HomePage /></ProtectedPage>} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/jobs" element={<ProtectedPage><JobsPage /></ProtectedPage>} />
          <Route path="/jobs/:jobId" element={<ProtectedPage><JobDetailPage /></ProtectedPage>} />
          <Route path="/job-inbox" element={<ProtectedPage><JobInboxPage /></ProtectedPage>} />
          <Route path="/applications" element={<ProtectedPage><ApplicationsPage /></ProtectedPage>} />
          <Route path="/applications/:applicationId" element={<ProtectedPage><ApplicationDetailPage /></ProtectedPage>} />
          <Route path="/todos" element={<ProtectedPage><TodosPage /></ProtectedPage>} />
          <Route path="/calendar" element={<ProtectedPage><CalendarPage /></ProtectedPage>} />
          <Route path="/documents" element={<ProtectedPage><DocumentsPage /></ProtectedPage>} />
          <Route path="/documents/:documentId" element={<ProtectedPage><DocumentDetailPage /></ProtectedPage>} />
          <Route path="/career" element={<ProtectedPage><CareerPage /></ProtectedPage>} />
          <Route path="/interview" element={<ProtectedPage><InterviewsPage /></ProtectedPage>} />
          <Route path="/interview/:interviewId" element={<ProtectedPage><InterviewDetailPage /></ProtectedPage>} />
          <Route path="/analytics" element={<ProtectedPage><AnalyticsPage /></ProtectedPage>} />
          <Route path="/mypage" element={<ProtectedPage><MyPage /></ProtectedPage>} />
          <Route path="/ui-guide" element={<ProtectedPage><UiGuidePage /></ProtectedPage>} />
          <Route path="/404" element={<NotFoundPage />} />
          <Route path="*" element={<Navigate to="/404" replace />} />
        </Route>
      </Routes>
    </Suspense>
  )
}

export default App
