// 이메일과 비밀번호로 로그인하는 화면을 제공합니다.

import { useEffect, useState } from 'react'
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
  const [oauthSubmitting, setOauthSubmitting] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const oauthError = query.get('error_description') || hash.get('error_description')
    if (!oauthError) return

    setError('Google 로그인이 취소되었거나 완료되지 않았습니다. 다시 시도해주세요.')
    window.history.replaceState({}, document.title, window.location.pathname)
  }, [])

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

  async function handleGoogleSignIn() {
    setError('')
    setOauthSubmitting(true)
    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/login` },
    })

    if (signInError) {
      setOauthSubmitting(false)
      setError('Google 로그인을 시작하지 못했습니다. 잠시 후 다시 시도해주세요.')
    }
  }

  return (
    <section className="auth-page">
      <form className="card auth-card" onSubmit={handleSubmit}>
        <div className="auth-heading"><h1>로그인</h1><p className="page-description">JobFlow에서 취업 준비를 이어가세요.</p></div>
        <Input id="login-email" label="이메일" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <Input id="login-password" label="비밀번호" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        {error && <p className="form-error" role="alert">{error}</p>}
        <Button type="submit" disabled={submitting}>{submitting ? '로그인 중...' : '로그인'}</Button>
        <p className="auth-switch">계정이 없나요? <Link to="/signup">회원가입</Link></p>
        <div className="auth-divider"><span>또는</span></div>
        <button className="button button--google" type="button" onClick={handleGoogleSignIn} disabled={oauthSubmitting || submitting}>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.07H12v3.92h5.38a4.6 4.6 0 0 1-2 3.02v2.54h3.24c1.9-1.74 2.98-4.31 2.98-7.41Z" />
            <path fill="#34A853" d="M12 22c2.7 0 4.97-.9 6.62-2.36l-3.24-2.54c-.9.6-2.05.96-3.38.96-2.6 0-4.81-1.76-5.6-4.13H3.06v2.62A10 10 0 0 0 12 22Z" />
            <path fill="#FBBC05" d="M6.4 13.93A6.02 6.02 0 0 1 6.08 12c0-.67.12-1.32.32-1.93V7.45H3.06A10 10 0 0 0 2 12c0 1.61.39 3.14 1.06 4.55l3.34-2.62Z" />
            <path fill="#EA4335" d="M12 5.94c1.47 0 2.79.5 3.82 1.5l2.87-2.87A9.63 9.63 0 0 0 12 2a10 10 0 0 0-8.94 5.45l3.34 2.62C7.19 7.7 9.4 5.94 12 5.94Z" />
          </svg>
          {oauthSubmitting ? 'Google로 이동 중...' : 'Google로 계속하기'}
        </button>
      </form>
    </section>
  )
}

export default LoginPage
