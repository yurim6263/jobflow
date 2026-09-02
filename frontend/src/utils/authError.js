// Supabase 인증 오류를 사용자가 이해하기 쉬운 한글 문구로 변환합니다.

export function getAuthErrorMessage(error, fallback = '요청을 처리하지 못했습니다.') {
  const message = error?.message ?? ''
  const code = error?.code ?? ''

  if (code === 'user_already_exists' || /already registered|already exists/i.test(message)) {
    return '이미 가입된 이메일입니다. 로그인하거나 다른 이메일을 사용해주세요.'
  }
  if (code === 'over_email_send_rate_limit' || /email rate limit exceeded/i.test(message)) {
    return '인증 이메일 발송 횟수를 초과했습니다. 잠시 후 다시 시도해주세요.'
  }
  if (code === 'signup_disabled' || /signups? (?:are|is) disabled/i.test(message)) {
    return '현재 신규 회원가입이 비활성화되어 있습니다.'
  }
  if (code === 'email_address_invalid' || /invalid email|email address.*invalid/i.test(message)) {
    return '사용할 수 없는 이메일 주소입니다. 이메일 형식을 확인해주세요.'
  }
  if (code === 'email_provider_disabled') {
    return '이메일 회원가입 기능이 비활성화되어 있습니다.'
  }

  if (/password should be at least \d+ characters/i.test(message)) {
    const minimum = message.match(/at least (\d+) characters/i)?.[1] ?? '6'
    return `비밀번호는 ${minimum}자 이상이어야 합니다.`
  }
  if (/new password should be different/i.test(message)) {
    return '새 비밀번호는 현재 비밀번호와 다르게 입력해주세요.'
  }
  if (/same password/i.test(message)) {
    return '기존 비밀번호와 다른 비밀번호를 입력해주세요.'
  }
  if (code === 'weak_password' || /password should contain|password is known to be weak/i.test(message)) {
    return '비밀번호가 보안 조건을 충족하지 않습니다. 문자와 숫자를 조합해 더 안전하게 입력해주세요.'
  }

  return code ? `${fallback} (오류 코드: ${code})` : fallback
}
