// Axios instance configured for both local dev proxy and Render production deployment
import axios from 'axios'

const rawHostOrUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '')
const normalizedApiUrl = rawHostOrUrl
  ? /^https?:\/\//i.test(rawHostOrUrl)
    ? rawHostOrUrl
    : `https://${rawHostOrUrl}`
  : ''
const baseURL = normalizedApiUrl ? `${normalizedApiUrl}/api` : '/api'

const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
})

// Request interceptor — attach JWT token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('kp_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Response interceptor — handle expired/invalid token cleanly
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const requestUrl = error.config?.url || ''
    const isAuthEndpoint =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/token')

    if (status === 401 && !isAuthEndpoint) {
      localStorage.removeItem('kp_token')
      localStorage.removeItem('kp_user')
      const path = window.location.pathname
      if (path !== '/login' && path !== '/register') {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

/**
 * Safely extract human-readable error strings from FastAPI / Pydantic responses
 * (handles both string `detail` and 422 validation error arrays).
 */
export function extractApiError(err, fallback = 'An unexpected error occurred') {
  const detail = err?.response?.data?.detail
  if (!detail) return err?.message || fallback
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (typeof item === 'string') return item
        const field = Array.isArray(item?.loc) ? item.loc[item.loc.length - 1] : ''
        return field ? `${field}: ${item.msg}` : item?.msg || JSON.stringify(item)
      })
      .join(' · ')
  }
  if (typeof detail === 'object') return detail.msg || JSON.stringify(detail)
  return String(detail)
}

export default api
