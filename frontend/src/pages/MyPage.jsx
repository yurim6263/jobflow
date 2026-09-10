// 닉네임과 비밀번호 변경 및 회원탈퇴를 관리하는 계정 화면입니다.

import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { deleteAccount } from '../services/api.js'
import { supabase } from '../services/supabase.js'
import { getAuthErrorMessage } from '../utils/authError.js'

function MyPage() {
  const { session, user, profile, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const [nickname, setNickname] = useState('')
  const [profileMessage, setProfileMessage] = useState('')
  const [profileError, setProfileError] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('')
  const [passwordMessage, setPasswordMessage] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const authProviders = user?.app_metadata?.providers ?? []
  const hasPasswordLogin = user?.app_metadata?.provider === 'email' || authProviders.includes('email')
  const isGoogleOnly = !hasPasswordLogin && (user?.app_metadata?.provider === 'google' || authProviders.includes('google'))

  useEffect(() => {
    setNickname(profile?.display_name ?? user?.user_metadata?.display_name ?? user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? '')
  }, [profile?.display_name, user?.user_metadata?.display_name, user?.user_metadata?.full_name, user?.user_metadata?.name])

  async function verifyPassword(password) {
    const { error } = await supabase.auth.signInWithPassword({
      email: user.email,
      password,
    })
    return !error
  }

  async function handleNicknameSubmit(event) {
    event.preventDefault()
    const nextNickname = nickname.trim()
    setProfileMessage('')
    setProfileError('')

    if (nextNickname.length < 1 || nextNickname.length > 10) {
      setProfileError('닉네임은 1~10자로 입력해주세요.')
      return
    }

    setSavingProfile(true)
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: nextNickname })
      .eq('id', user.id)

    if (!error) {
      await supabase.auth.updateUser({ data: { display_name: nextNickname } })
      await refreshProfile(user.id)
      setNickname(nextNickname)
      setProfileMessage('닉네임을 변경했습니다.')
    } else {
      setProfileError('닉네임을 변경하지 못했습니다.')
    }
    setSavingProfile(false)
  }

  async function handlePasswordSubmit(event) {
    event.preventDefault()
    setPasswordMessage('')
    setPasswordError('')

    if (newPassword.length < 6) {
      setPasswordError('새 비밀번호는 6자 이상으로 입력해주세요.')
      return
    }
    if (newPassword !== newPasswordConfirm) {
      setPasswordError('새 비밀번호가 서로 일치하지 않습니다.')
      return
    }

    setSavingPassword(true)
    if (!(await verifyPassword(currentPassword))) {
      setPasswordError('현재 비밀번호가 올바르지 않습니다.')
      setSavingPassword(false)
      return
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) {
      setPasswordError(getAuthErrorMessage(error, '비밀번호를 변경하지 못했습니다. 다시 시도해주세요.'))
    } else {
      setCurrentPassword('')
      setNewPassword('')
      setNewPasswordConfirm('')
      setPasswordMessage('비밀번호를 변경했습니다.')
    }
    setSavingPassword(false)
  }

  async function handleDeleteSubmit(event) {
    event.preventDefault()
    setDeleteError('')

    if (deleteConfirm !== '회원탈퇴') {
      setDeleteError('확인란에 회원탈퇴를 정확히 입력해주세요.')
      return
    }

    setDeleting(true)
    if (!isGoogleOnly && !(await verifyPassword(deletePassword))) {
      setDeleteError('현재 비밀번호가 올바르지 않습니다.')
      setDeleting(false)
      return
    }

    try {
      const { data } = await supabase.auth.getSession()
      const accessToken = data.session?.access_token ?? session?.access_token
      if (!accessToken) throw new Error('로그인 정보가 없습니다. 다시 로그인해주세요.')
      await deleteAccount(accessToken)
      await supabase.auth.signOut({ scope: 'local' })
      navigate('/login', { replace: true })
    } catch (error) {
      setDeleteError(error.message)
      setDeleting(false)
    }
  }

  return (
    <section className="mypage-page">
      <h1>마이페이지</h1>
      <p className="page-description">계정 정보와 보안 설정을 관리하세요.</p>

      <div className="settings-grid">
        <form className="card settings-card" onSubmit={handleNicknameSubmit}>
          <div><h2>프로필</h2><p>로그인 이메일: {user?.email}</p></div>
          <Input id="mypage-nickname" label="닉네임" maxLength={10} value={nickname} onChange={(event) => setNickname(event.target.value)} required />
          <p className="field-hint">1~10자 이내로 입력해주세요.</p>
          {profileError && <p className="form-error" role="alert">{profileError}</p>}
          {profileMessage && <p className="form-notice" role="status">{profileMessage}</p>}
          <Button type="submit" disabled={savingProfile}>{savingProfile ? '저장 중...' : '닉네임 저장'}</Button>
        </form>

        {hasPasswordLogin && (
          <form className="card settings-card" onSubmit={handlePasswordSubmit}>
            <div><h2>비밀번호 변경</h2><p>본인 확인을 위해 현재 비밀번호가 필요합니다.</p></div>
            <Input id="current-password" label="현재 비밀번호" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
            <Input id="new-password" label="새 비밀번호" type="password" autoComplete="new-password" minLength={6} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
            <Input id="new-password-confirm" label="새 비밀번호 확인" type="password" autoComplete="new-password" minLength={6} value={newPasswordConfirm} onChange={(event) => setNewPasswordConfirm(event.target.value)} required />
            {passwordError && <p className="form-error" role="alert">{passwordError}</p>}
            {passwordMessage && <p className="form-notice" role="status">{passwordMessage}</p>}
            <Button type="submit" disabled={savingPassword}>{savingPassword ? '변경 중...' : '비밀번호 변경'}</Button>
          </form>
        )}

        <form className="card settings-card settings-card--danger" onSubmit={handleDeleteSubmit}>
          <div><h2>회원탈퇴</h2><p>탈퇴하면 프로필과 모든 채용공고가 영구 삭제됩니다.{isGoogleOnly ? ' Google 계정 자체는 삭제되지 않습니다.' : ''}</p></div>
          {!isGoogleOnly && <Input id="delete-password" label="현재 비밀번호" type="password" autoComplete="current-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} required />}
          <Input id="delete-confirm" label="확인을 위해 ‘회원탈퇴’를 입력하세요" value={deleteConfirm} onChange={(event) => setDeleteConfirm(event.target.value)} required />
          {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
          <Button type="submit" variant="danger" disabled={deleting}>{deleting ? '탈퇴 처리 중...' : '회원탈퇴'}</Button>
        </form>
      </div>
    </section>
  )
}

export default MyPage
