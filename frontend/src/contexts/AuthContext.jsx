// Supabase 로그인 세션과 프로필을 앱 전체에서 공유하고 인증 기능을 제공합니다.

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { queryClient } from '../services/queryClient.js'
import { supabase } from '../services/supabase.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const activeUserIdRef = useRef(undefined)

  useEffect(() => {
    let mounted = true
    const applySession = (nextSession) => {
      const nextUserId = nextSession?.user?.id ?? null
      if (activeUserIdRef.current !== undefined && activeUserIdRef.current !== nextUserId) {
        queryClient.clear()
      }
      activeUserIdRef.current = nextUserId
      setSession(nextSession)
      setLoading(false)
    }

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) applySession(data.session)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      applySession(nextSession)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  async function refreshProfile(userId = session?.user?.id, authUser = session?.user) {
    if (!userId) {
      setProfile(null)
      return
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('id, display_name')
      .eq('id', userId)
      .maybeSingle()

    if (error) return

    let nextProfile = data
    const providers = authUser?.app_metadata?.providers ?? []
    const isGoogleUser = authUser?.app_metadata?.provider === 'google' || providers.includes('google')
    const googleName = authUser?.user_metadata?.full_name || authUser?.user_metadata?.name

    if (data && !data.display_name && isGoogleUser && googleName?.trim()) {
      const displayName = Array.from(googleName.trim()).slice(0, 10).join('')
      const { data: updatedProfile, error: updateError } = await supabase
        .from('profiles')
        .update({ display_name: displayName })
        .eq('id', userId)
        .select('id, display_name')
        .maybeSingle()

      if (!updateError && updatedProfile) nextProfile = updatedProfile
    }

    setProfile(nextProfile)
  }

  useEffect(() => {
    refreshProfile(session?.user?.id, session?.user)
  }, [session?.user?.id])

  const value = useMemo(() => ({
    session,
    user: session?.user ?? null,
    profile,
    loading,
    refreshProfile,
    signOut: async () => {
      queryClient.clear()
      return supabase.auth.signOut()
    },
  }), [session, profile, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider.')
  return context
}
