// Navbar — enterprise header with LanguageSelector, live pulse indicator, and user shortcut
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { systemAPI } from '../../api/endpoints'
import { Icons, BrandLogo } from '../ui/Icons'
import LanguageSelector from '../ui/LanguageSelector'
import { useEntityTranslation } from '../../i18n/entities'

const ROUTE_KEYS = {
  '/dashboard': 'nav.dashboard',
  '/markets': 'nav.markets',
  '/price-analysis': 'nav.priceAnalysis',
  '/forecast': 'nav.forecast',
  '/profit-planner': 'nav.profitPlanner',
  '/what-if': 'nav.whatIf',
  '/data-import': 'nav.dataImport',
  '/admin': 'nav.admin',
  '/profile': 'nav.profile',
}

export default function Navbar({ onMenuClick }) {
  const { user, logout } = useAuth()
  const { t } = useTranslation()
  const { tDomain } = useEntityTranslation()
  const location = useLocation()
  const [healthy, setHealthy] = useState(null)

  useEffect(() => {
    let active = true
    systemAPI.health()
      .then(() => active && setHealthy(true))
      .catch(() => active && setHealthy(false))
    return () => { active = false }
  }, [])

  const sectionTitle = t(ROUTE_KEYS[location.pathname] || 'nav.dashboard')

  return (
    <header className="bg-white/95 backdrop-blur border-b border-slate-200/80 h-16 flex items-center justify-between px-3 sm:px-6 shrink-0 z-20 gap-2 sm:gap-3">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 -ml-1 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
          aria-label="Open menu"
        >
          <Icons.Menu className="w-5 h-5" />
        </button>

        <div className="lg:hidden flex items-center gap-1.5 min-w-0">
          <BrandLogo className="w-7 h-7 rounded-lg shrink-0" />
          <span className="font-display font-bold text-sm text-slate-900 truncate">KrishiPrice</span>
        </div>

        <div className="hidden lg:flex items-center gap-3 min-w-0">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">KrishiPrice</span>
          <span className="text-slate-300">/</span>
          <span className="text-sm font-semibold text-slate-800 truncate">{sectionTitle}</span>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        <LanguageSelector />

        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200/80 text-xs">
          <span className="relative flex h-2 w-2">
            {healthy === true && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex rounded-full h-2 w-2 ${
                healthy === true ? 'bg-emerald-500' : healthy === false ? 'bg-rose-500' : 'bg-amber-400'
              }`}
            />
          </span>
          <span className="font-medium text-slate-600">
            {healthy === true ? t('nav.online') : healthy === false ? t('nav.offline') : t('nav.connecting')}
          </span>
        </div>

        {user ? (
          <>
            <Link
              to="/profile"
              className="flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-slate-50 transition-colors"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-600 to-emerald-800 text-white flex items-center justify-center font-bold text-xs shadow-sm">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div className="text-left hidden sm:block">
                <p className="text-sm font-semibold text-slate-800 leading-tight">{user.name}</p>
                <p className="text-[11px] text-slate-400 capitalize leading-tight">{tDomain('role', user.role)}</p>
              </div>
            </Link>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <Icons.Logout className="w-4 h-4" />
              <span className="hidden sm:inline">{t('nav.signOut')}</span>
            </button>
          </>
        ) : (
          <Link to="/login" className="text-sm text-emerald-700 hover:text-emerald-800 font-semibold">
            {t('nav.signIn')}
          </Link>
        )}
      </div>
    </header>
  )
}
