import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { apiFetch, getToken, setToken } from '../lib/api'
import type { ProfileCompletion, User } from '../lib/types'

interface AuthContextValue {
  user: User | null
  completion: ProfileCompletion | null
  loading: boolean
  login: (email: string, password: string) => Promise<User>
  signup: (fullName: string, email: string, password: string) => Promise<User>
  logout: () => void
  refreshUser: () => Promise<void>
  setUserDirect: (user: User, completion?: ProfileCompletion | null) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [completion, setCompletion] = useState<ProfileCompletion | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshUser = useCallback(async () => {
    if (!getToken()) {
      setUser(null)
      setCompletion(null)
      setLoading(false)
      return
    }
    try {
      const data = await apiFetch<{ user: User; completion: ProfileCompletion }>('/api/auth/me')
      setUser(data.user)
      setCompletion(data.completion)
    } catch {
      setToken('')
      setUser(null)
      setCompletion(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshUser()
  }, [refreshUser])

  const login = async (email: string, password: string) => {
    const res = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    setToken(res.token)
    setUser(res.user)
    await refreshUser()
    return res.user
  }

  const signup = async (fullName: string, email: string, password: string) => {
    const res = await apiFetch<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ full_name: fullName, email, password }),
    })
    setToken(res.token)
    setUser(res.user)
    await refreshUser()
    return res.user
  }

  const logout = () => {
    setToken('')
    setUser(null)
    setCompletion(null)
  }

  const setUserDirect = (u: User, comp?: ProfileCompletion | null) => {
    setUser(u)
    if (comp !== undefined) setCompletion(comp)
  }

  return (
    <AuthContext.Provider value={{ user, completion, loading, login, signup, logout, refreshUser, setUserDirect }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
