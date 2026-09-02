// 이메일과 비밀번호로 로그인하는 화면을 제공합니다.

import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { supabase } from '../services/supabase.js'

function LoginPage() {
  const { user, loading: authLoading } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const navigate = useNavigate()

  if (!authLoading && user) return <Navigate to="/" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
    setSubmitting(false)
    if (signInError) {
      setError('이메일 또는 비밀번호를 확인해주세요.')
      return
    }
    navigate('/', { replace: true })
  }

  return (
    <section className="auth-page">
      <form className="card auth-card" onSubmit={handleSubmit}>
        <div><h1>로그인</h1><p className="page-description">내 채용공고를 이어서 관리하세요.</p></div>
        <Input id="login-email" label="이메일" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <Input id="login-password" label="비밀번호" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        {error && <p className="form-error" role="alert">{error}</p>}
        <Button type="submit" disabled={submitting}>{submitting ? '로그인 중...' : '로그인'}</Button>
        <p className="auth-switch">계정이 없나요? <Link to="/signup">회원가입</Link></p>
      </form>
    </section>
  )
}

export default LoginPage
