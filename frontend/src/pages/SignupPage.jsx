// 닉네임, 이메일, 비밀번호를 입력받아 새 계정을 생성합니다.

import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { supabase } from '../services/supabase.js'
import { getAuthErrorMessage } from '../utils/authError.js'

function SignupPage() {
  const { user, loading: authLoading } = useAuth()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const navigate = useNavigate()

  if (!authLoading && user) return <Navigate to="/" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')

    const nickname = displayName.trim()
    if (nickname.length < 1 || nickname.length > 10) {
      setError('닉네임은 1~10자로 입력해주세요.')
      return
    }
    if (password.length < 6) {
      setError('비밀번호는 6자 이상으로 입력해주세요.')
      return
    }
    if (password !== passwordConfirm) {
      setError('비밀번호가 서로 일치하지 않습니다.')
      return
    }

    setSubmitting(true)
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: nickname } },
    })
    setSubmitting(false)

    if (signUpError) {
      setError(getAuthErrorMessage(signUpError, '회원가입에 실패했습니다. 입력한 내용을 확인해주세요.'))
      return
    }
    if (data.session) {
      navigate('/', { replace: true })
      return
    }
    setNotice('가입 확인 이메일을 보냈습니다. 이메일 인증 후 로그인해주세요.')
  }

  return (
    <section className="auth-page">
      <form className="card auth-card" onSubmit={handleSubmit}>
        <div><h1>회원가입</h1><p className="page-description">JobFlow에서 채용공고 관리를 시작하세요.</p></div>
        <Input id="signup-nickname" label="닉네임" type="text" autoComplete="nickname" maxLength={10} value={displayName} onChange={(event) => setDisplayName(event.target.value)} required />
        <p className="field-hint">1~10자 이내로 입력해주세요.</p>
        <Input id="signup-email" label="이메일" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <Input id="signup-password" label="비밀번호" type="password" autoComplete="new-password" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required />
        <Input id="signup-password-confirm" label="비밀번호 확인" type="password" autoComplete="new-password" minLength={6} value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} required />
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="form-notice" role="status">{notice}</p>}
        <Button type="submit" disabled={submitting}>{submitting ? '가입 중...' : '회원가입'}</Button>
        <p className="auth-switch">이미 계정이 있나요? <Link to="/login">로그인</Link></p>
      </form>
    </section>
  )
}

export default SignupPage
