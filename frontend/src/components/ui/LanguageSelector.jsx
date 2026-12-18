import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { translateAPI } from '../../api/endpoints'
import { SUPPORTED_LANGUAGES, switchAppLanguage } from '../../i18n'
import { useToast } from '../../context/ToastContext'

export default function LanguageSelector() {
  const { i18n, t } = useTranslation()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [languages, setLanguages] = useState(SUPPORTED_LANGUAGES)
  const [translating, setTranslating] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    translateAPI.languages()
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          setLanguages(res.data)
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const currentLang = languages.find((l) => l.code === i18n.language) || languages[0]

  const filtered = languages.filter((l) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      l.name.toLowerCase().includes(q) ||
      l.native.toLowerCase().includes(q) ||
      l.code.toLowerCase().includes(q)
    )
  })

  const handleSelect = async (lang) => {
    setOpen(false)
    setSearch('')
    setTranslating(true)
    try {
      await switchAppLanguage(lang.code, lang.rtl)
      const switchedText = i18n.getFixedT(lang.code)('lang.switched')
      toast.success(`${switchedText} ${lang.native}`)
    } finally {
      setTranslating(false)
    }
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={translating}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/90 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
        aria-label="Change language"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-4 h-4 text-emerald-700">
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
        <span className="max-w-[90px] truncate">
          {translating ? t('lang.translating') : currentLang?.native || 'English'}
        </span>
        <span className="text-[10px] text-slate-400">▾</span>
      </button>

      {open && (
        <div className="animate-modal-pop max-sm:fixed max-sm:inset-x-3 max-sm:top-16 sm:absolute sm:right-0 sm:mt-2 sm:w-72 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50">
          <div className="p-2.5 border-b border-slate-100 bg-slate-50/80">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('lang.search')}
              autoFocus
              className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
            />
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-50 p-1">
            {filtered.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">{t('lang.noResults')}</p>
            ) : (
              filtered.map((lang) => {
                const active = lang.code === i18n.language
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => handleSelect(lang)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-50 text-emerald-900 font-semibold'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div>
                      <span className="block font-medium">{lang.native}</span>
                      <span className="text-[10px] text-slate-400">{lang.name}</span>
                    </div>
                    <span className="text-[10px] font-mono uppercase text-slate-400">{lang.code}</span>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
