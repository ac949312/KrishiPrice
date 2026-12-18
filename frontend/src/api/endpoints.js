// API endpoint wrappers — aligned 1:1 with FastAPI backend routes
import api from './axios'

// ── Auth ─────────────────────────────────────────────
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  me: () => api.get('/auth/me'),
  updateMe: (data) => api.put('/auth/me', data),
  changePassword: (data) => api.post('/auth/change-password', data),
  listUsers: () => api.get('/auth/users'),
  updateUser: (id, data) => api.patch(`/auth/users/${id}`, data),
}

// ── Crops ────────────────────────────────────────────
export const cropAPI = {
  list: (params) => api.get('/crops/', { params }),
  create: (data) => api.post('/crops/', data),
  update: (id, data) => api.put(`/crops/${id}`, data),
  delete: (id) => api.delete(`/crops/${id}`),
}

// ── Markets ──────────────────────────────────────────
export const marketAPI = {
  list: (params) => api.get('/markets/', { params }),
  summary: () => api.get('/markets/summary'),
  create: (data) => api.post('/markets/', data),
  update: (id, data) => api.put(`/markets/${id}`, data),
  delete: (id) => api.delete(`/markets/${id}`),
}

// ── Prices ───────────────────────────────────────────
export const priceAPI = {
  list: (params) => api.get('/prices/', { params }),
  create: (data) => api.post('/prices/', data),
  delete: (id) => api.delete(`/prices/${id}`),
  importCSV: (file) => {
    const formData = new FormData()
    formData.append('file', file)
    return api.post('/prices/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
}

// ── Analytics ────────────────────────────────────────
export const analyticsAPI = {
  stats: (params) => api.get('/analytics/stats', { params }),
  trend: (params) => api.get('/analytics/price-trend', { params }),
  marketComparison: (params) => api.get('/analytics/market-comparison', { params }),
  seasonal: (params) => api.get('/analytics/seasonal', { params }),
  insights: (params) => api.get('/analytics/insights', { params }),
  dashboard: () => api.get('/analytics/dashboard'),
}

// ── Forecast ─────────────────────────────────────────
export const forecastAPI = {
  create: (data) => api.post('/forecast/', data),
  get: (id) => api.get(`/forecast/${id}`),
  history: (limit = 10) => api.get('/forecast/history', { params: { limit } }),
  models: () => api.get('/forecast/models'),
}

// ── Profit ───────────────────────────────────────────
export const profitAPI = {
  calculate: (data) => api.post('/profit/calculate', data),
  listPlans: () => api.get('/profit/plans'),
  savePlan: (data) => api.post('/profit/plans', data),
  deletePlan: (id) => api.delete(`/profit/plans/${id}`),
}

// ── What-If ──────────────────────────────────────────
export const whatIfAPI = {
  calculate: (data) => api.post('/what-if/', data),
  listScenarios: () => api.get('/what-if/scenarios'),
  saveScenario: (data) => api.post('/what-if/scenarios', data),
  deleteScenario: (id) => api.delete(`/what-if/scenarios/${id}`),
}

// ── Export ───────────────────────────────────────────
export const exportAPI = {
  pricesCSV: (params) => api.get('/export/prices.csv', { params, responseType: 'blob' }),
  analyticsCSV: (crop_id, lang = 'en') =>
    api.get('/export/analytics.csv', { params: { crop_id, lang }, responseType: 'blob' }),
  reportPDF: (crop_id, market_id, lang = 'en', extra = {}) =>
    api.get('/export/report.pdf', {
      params: { crop_id, ...(market_id ? { market_id } : {}), lang, ...extra },
      responseType: 'blob',
    }),
  profitReportPDF: (payload, lang = 'en') =>
    api.post('/export/profit-report.pdf', payload, {
      params: { lang },
      responseType: 'blob',
    }),
}

// ── Translation ──────────────────────────────────────
export const translateAPI = {
  languages: () => api.get('/translate/languages'),
  batch: (target_lang, texts) => api.post('/translate/batch', { target_lang, texts }),
}

// ── System ───────────────────────────────────────────
export const systemAPI = {
  health: () => api.get('/health'),
}
