/**
 * Authentication context.
 *
 * Boot sequence:
 *   1. read the persisted Supabase session
 *   2. load the user's profile (role: teacher | student)
 *   3. bind/verify this browser as a device for that account
 *   4. expose either `ready`, `anon`, `blocked` (device limit) or `error`
 *
 * The device step happens on every page load, so a device that was revoked by
 * a teacher immediately loses access: RLS rejects its queries afterwards.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { env, toAuthEmail } from '../../config/env.js'
import { getDeviceContext } from '../devices/deviceId.js'
import { getSupabaseClient } from '../../services/supabase/client.js'
import { callFunction, FunctionError } from '../../services/supabase/functions.js'
import { useLocale } from '../../i18n/index.jsx'

const AuthContext = createContext(null)

const INITIAL = {
  status: env.isConfigured ? 'boot' : 'config-missing',
  session: null,
  profile: null,
  device: null,
  blocked: null,
  error: null,
}

export function AuthProvider({ children }) {
  const [state, setState] = useState(INITIAL)
  // Which entry link the learner opened (/ru or /en). Sent to the server so the
  // teacher can see the student's track.
  const locale = useLocale()
  // Prevents a concurrent SIGNED_OUT event from overwriting the device-block
  // screen with the anonymous screen.
  const blockedRef = useRef(null)

  const loadProfile = useCallback(async (session) => {
    const supabase = getSupabaseClient()
    if (!supabase || !session?.user) return null
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle()
    if (error) throw error
    return data
  }, [])

  /** Ask the server to bind this browser (or confirm an existing binding). */
  const ensureDevice = useCallback(async () => {
    const payload = { ...getDeviceContext(), locale }
    try {
      const result = await callFunction('register-device', { ...payload, action: 'login' })
      return { ok: true, device: result.device ?? { device_id: payload.device_id } }
    } catch (err) {
      if (err instanceof FunctionError && err.code === 'DEVICE_LIMIT') {
        return { ok: false, blocked: err.details ?? { device_id: payload.device_id } }
      }
      if (err instanceof FunctionError && err.code === 'DEVICE_REVOKED') {
        return {
          ok: false,
          blocked: { ...(err.details ?? {}), reason: 'revoked', device_id: payload.device_id },
        }
      }
      throw err
    }
  }, [locale])

  /** Full post-login bootstrap, shared by the boot effect and signIn(). */
  const bootstrap = useCallback(
    async (session) => {
      const profile = await loadProfile(session)
      if (!profile) {
        setState({
          status: 'error',
          session,
          profile: null,
          device: null,
          blocked: null,
          error:
            locale === 'en'
              ? 'Profile not found. Please contact your teacher. / 未找到用户资料，请联系教师。'
              : 'Профиль не найден. Обратитесь к преподавателю. / 未找到用户资料，请联系教师。',
        })
        return
      }

      // A student account is permanently tied to exactly one entry link.
      // Never bind a device or load data for a wrong-link login; report it
      // exactly like a non-existent account, as agreed with the owner.
      if (profile.role === 'student' && profile.locale !== locale) {
        const message =
          locale === 'en'
            ? 'User does not exist / 用户不存在'
            : 'Пользователь не существует / 用户不存在'
        blockedRef.current = null
        try {
          await getSupabaseClient().auth.signOut()
        } catch {
          /* ignore: the local session must not survive a wrong-link login */
        }
        setState({ ...INITIAL, status: 'anon', error: null })
        throw new Error(message)
      }

      const device = await ensureDevice()
      if (!device.ok) {
        blockedRef.current = device.blocked
        setState({
          status: 'blocked',
          session,
          profile,
          device: null,
          blocked: device.blocked,
          error: null,
        })
        return
      }

      blockedRef.current = null
      setState({
        status: 'ready',
        session,
        profile,
        device: device.device,
        blocked: null,
        error: null,
      })
    },
    [ensureDevice, loadProfile, locale],
  )

  // ---- initial boot ------------------------------------------------------
  // NOTE: intentionally no "already booted" ref. React StrictMode mounts the
  // effect twice in development; the first cleanup sets `cancelled`, and a
  // boot-once guard on the second mount would leave `status` stuck on 'boot'
  // forever (blank "loading profile" screen after a page refresh).
  // Bootstrapping twice is harmless: getSession is cheap and register-device
  // is idempotent (the DB serialises it with an advisory lock).
  useEffect(() => {
    if (!env.isConfigured) return

    let cancelled = false
    const supabase = getSupabaseClient()

    ;(async () => {
      try {
        const { data, error } = await supabase.auth.getSession()
        if (error) throw error
        if (cancelled) return
        if (!data.session) {
          setState({ ...INITIAL, status: 'anon' })
          return
        }
        await bootstrap(data.session)
      } catch (err) {
        if (cancelled) return
        setState({
          ...INITIAL,
          status: 'error',
          error:
            err?.message ||
            (locale === 'en'
              ? 'Could not load the session / 无法加载会话'
              : 'Не удалось загрузить сессию / 无法加载会话'),
        })
      }
    })()

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && !blockedRef.current) {
        setState({ ...INITIAL, status: 'anon' })
      }
    })

    return () => {
      cancelled = true
      sub?.subscription?.unsubscribe()
    }
  }, [bootstrap, locale])

  const signIn = useCallback(
    async (identifier, password) => {
      const supabase = getSupabaseClient()
      if (!supabase) throw new Error('Supabase is not configured')

      const email = toAuthEmail(identifier)
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) {
        // Normalise the most common Supabase auth errors to Russian+Chinese.
        const message = /invalid login credentials/i.test(error.message)
          ? locale === 'en'
            ? 'Incorrect username or password. / 用户名或密码错误。'
            : 'Неверный логин или пароль. / 用户名或密码错误。'
          : /email not confirmed/i.test(error.message)
            ? locale === 'en'
              ? 'Email not confirmed. / 邮箱未确认。'
              : 'Почта не подтверждена. / 邮箱未确认。'
            : error.message
        throw new Error(message)
      }

      await bootstrap(data.session)
    },
    [bootstrap, locale],
  )

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient()
    if (!supabase) return
    // Release this device slot first (best effort - never block a logout).
    try {
      await callFunction('register-device', { ...getDeviceContext(), action: 'logout' })
    } catch {
      /* ignore: the local session must still be cleared */
    }
    blockedRef.current = null
    await supabase.auth.signOut()
    setState({ ...INITIAL, status: 'anon' })
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!state.session) return
    const profile = await loadProfile(state.session)
    setState((prev) => ({ ...prev, profile }))
  }, [loadProfile, state.session])

  const value = useMemo(
    () => ({
      ...state,
      role: state.profile?.role ?? null,
      isTeacher: state.profile?.role === 'teacher',
      isStudent: state.profile?.role === 'student',
      isReady: state.status === 'ready',
      signIn,
      signOut,
      refreshProfile,
    }),
    [state, signIn, signOut, refreshProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
