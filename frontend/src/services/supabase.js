// 프론트엔드에서 Supabase 로그인과 데이터를 연결하는 파일입니다.
// 공개해도 되는 주소와 키만 사용합니다.

import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublicKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabasePublicKey) {
  throw new Error('프론트엔드 Supabase 설정값이 필요합니다.')
}

export const supabase = createClient(supabaseUrl, supabasePublicKey)
