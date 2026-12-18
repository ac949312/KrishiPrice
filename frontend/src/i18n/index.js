import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { enTranslations, hiTranslations, guTranslations } from './translations'
import { translateAPI } from '../api/endpoints'

const STORAGE_LANG_KEY = 'kp_language'
const STORAGE_CACHE_PREFIX = 'kp_i18n_cache_'

export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', native: 'English', rtl: false },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', rtl: false },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', rtl: false },
  { code: 'mr', name: 'Marathi', native: 'मराठी', rtl: false },
  { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', rtl: false },
  { code: 'bn', name: 'Bengali', native: 'বাংলা', rtl: false },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்', rtl: false },
  { code: 'te', name: 'Telugu', native: 'తెలుగు', rtl: false },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', rtl: false },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം', rtl: false },
]

export const SUPPORTED_LANG_CODES = new Set(SUPPORTED_LANGUAGES.map((l) => l.code))

const rawSavedLang = localStorage.getItem(STORAGE_LANG_KEY) || 'en'
const savedLang = SUPPORTED_LANG_CODES.has(rawSavedLang) ? rawSavedLang : 'en'
if (rawSavedLang !== savedLang) {
  localStorage.setItem(STORAGE_LANG_KEY, savedLang)
  document.documentElement.dir = 'ltr'
}

const STORAGE_DYNAMIC_PREFIX = 'kp_i18n_dyn_'

export function getDynamicBundle(langCode) {
  const code = (langCode || 'en').trim()
  if (code === 'en') return {}
  return i18n.getResourceBundle(code, 'dynamic') || {}
}

export function saveDynamicTranslations(langCode, entries) {
  const code = (langCode || 'en').trim()
  if (!code || code === 'en' || !entries || Object.keys(entries).length === 0) return
  const existing = getDynamicBundle(code)
  const merged = { ...existing, ...entries }
  i18n.addResourceBundle(code, 'dynamic', merged, true, true)
  try {
    localStorage.setItem(`${STORAGE_DYNAMIC_PREFIX}${code}`, JSON.stringify(merged))
  } catch {
    // Ignore quota errors
  }
}

const I18N_SCHEMA_KEY = 'kp_i18n_schema'
const I18N_SCHEMA_VER = '2'

if (localStorage.getItem(I18N_SCHEMA_KEY) !== I18N_SCHEMA_VER) {
  const stale = []
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (k && (k.startsWith(STORAGE_CACHE_PREFIX) || k.startsWith(STORAGE_DYNAMIC_PREFIX))) {
      stale.push(k)
    }
  }
  stale.forEach((k) => localStorage.removeItem(k))
  localStorage.setItem(I18N_SCHEMA_KEY, I18N_SCHEMA_VER)
}

function loadCachedBundles() {
  const resources = {
    en: { translation: enTranslations },
    hi: { translation: { ...hiTranslations } },
    gu: { translation: { ...guTranslations } },
  }

  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (k && k.startsWith(STORAGE_CACHE_PREFIX)) {
      const code = k.slice(STORAGE_CACHE_PREFIX.length)
      if (!SUPPORTED_LANG_CODES.has(code)) continue
      try {
        const parsed = JSON.parse(localStorage.getItem(k) || '{}')
        resources[code] = {
          ...(resources[code] || {}),
          translation: { ...(resources[code]?.translation || {}), ...parsed },
        }
      } catch {
        // Ignore corrupted cache
      }
    } else if (k && k.startsWith(STORAGE_DYNAMIC_PREFIX)) {
      const code = k.slice(STORAGE_DYNAMIC_PREFIX.length)
      if (!SUPPORTED_LANG_CODES.has(code)) continue
      try {
        const parsed = JSON.parse(localStorage.getItem(k) || '{}')
        resources[code] = {
          ...(resources[code] || {}),
          dynamic: { ...(resources[code]?.dynamic || {}), ...parsed },
        }
      } catch {
        // Ignore corrupted cache
      }
    }
  }
  return resources
}

i18n.use(initReactI18next).init({
  resources: loadCachedBundles(),
  lng: savedLang,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

export async function switchAppLanguage(langCode, rtl = false) {
  const raw = (langCode || 'en').trim()
  const code = SUPPORTED_LANG_CODES.has(raw) ? raw : 'en'
  localStorage.setItem(STORAGE_LANG_KEY, code)
  document.documentElement.dir = rtl ? 'rtl' : 'ltr'

  if (code === 'en') {
    await i18n.changeLanguage('en')
    return
  }

  const cacheKey = `${STORAGE_CACHE_PREFIX}${code}`
  const existing = i18n.getResourceBundle(code, 'translation') || {}
  const missingEntries = {}

  for (const [k, v] of Object.entries(enTranslations)) {
    if (!existing[k]) {
      missingEntries[k] = v
    }
  }

  // If pre-bundled or cached completely, switch immediately; fetch missing keys in dynamic batch
  if (Object.keys(missingEntries).length > 0) {
    try {
      const res = await translateAPI.batch(code, missingEntries)
      const merged = { ...existing, ...(res.data?.translations || {}) }
      i18n.addResourceBundle(code, 'translation', merged, true, true)
      localStorage.setItem(cacheKey, JSON.stringify(merged))
    } catch {
      // Fallback gracefully to any available local keys via fallbackLng: 'en'
    }
  }

  await i18n.changeLanguage(code)
}

// Self-heal stale caches on reload when new keys are added to enTranslations
if (savedLang !== 'en') {
  const bundle = i18n.getResourceBundle(savedLang, 'translation') || {}
  const hasMissing = Object.keys(enTranslations).some((k) => !bundle[k])
  if (hasMissing) {
    switchAppLanguage(savedLang, false)
  }
}

export default i18n
