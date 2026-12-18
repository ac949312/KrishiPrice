// Authentication context — manages user state, token validation, and JWT lifecycle
import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { authAPI } from '../api/endpoints'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem('kp_token')
      const savedUser = localStorage.getItem('kp_user')
      if (token && savedUser) {
        try {
          setUser(JSON.parse(savedUser))
          const res = await authAPI.me()
          setUser(res.data)
          localStorage.setItem('kp_user', JSON.stringify(res.data))
        } catch {
          localStorage.removeItem('kp_token')
          localStorage.removeItem('kp_user')
          setUser(null)
        }
      }
      setLoading(false)
    }
    initAuth()
  }, [])

  const login = async (email, password) => {
    const res = await authAPI.login({ email, password })
    localStorage.setItem('kp_token', res.data.access_token)
    localStorage.setItem('kp_user', JSON.stringify(res.data.user))
    setUser(res.data.user)
    return res.data
  }

  const register = async (data) => {
    const res = await authAPI.register(data)
    localStorage.setItem('kp_token', res.data.access_token)
    localStorage.setItem('kp_user', JSON.stringify(res.data.user))
    setUser(res.data.user)
    return res.data
  }

  const logout = useCallback(() => {
    localStorage.removeItem('kp_token')
    localStorage.removeItem('kp_user')
    setUser(null)
  }, [])

  const updateUser = useCallback((nextUser) => {
    setUser(nextUser)
    localStorage.setItem('kp_user', JSON.stringify(nextUser))
  }, [])

  const isAdmin = user?.role === 'admin'

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser, isAdmin }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
