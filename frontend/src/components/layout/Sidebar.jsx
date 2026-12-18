// Sidebar — commercial Agritech navigation with full i18n translation
import { NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { BrandWordmark, Icons } from '../ui/Icons'

const navItems = [
  { to: '/dashboard', key: 'nav.dashboard', Icon: Icons.Dashboard, roles: ['farmer', 'researcher', 'admin'] },
  { to: '/markets', key: 'nav.markets', Icon: Icons.Markets, roles: ['farmer', 'researcher', 'admin'] },
  { to: '/price-analysis', key: 'nav.priceAnalysis', Icon: Icons.Trend, roles: ['farmer', 'researcher', 'admin'] },
  { to: '/forecast', key: 'nav.forecast', Icon: Icons.Forecast, roles: ['farmer', 'researcher', 'admin'] },
  { to: '/profit-planner', key: 'nav.profitPlanner', Icon: Icons.Profit, roles: ['farmer', 'researcher', 'admin'] },
  { to: '/what-if', key: 'nav.whatIf', Icon: Icons.WhatIf, roles: ['farmer', 'researcher', 'admin'] },
  { to: '/data-import', key: 'nav.dataImport', Icon: Icons.Upload, roles: ['admin'] },
  { to: '/admin', key: 'nav.admin', Icon: Icons.Admin, roles: ['admin'] },
  { to: '/profile', key: 'nav.profile', Icon: Icons.User, roles: ['farmer', 'researcher', 'admin'] },
]

export default function Sidebar({ mobileOpen, onClose }) {
  const { user } = useAuth()
  const { t } = useTranslation()
  const role = user?.role || 'farmer'
  const visibleItems = navItems.filter((item) => item.roles.includes(role))

  const sidebarContent = (
    <div className="w-64 bg-gradient-to-b from-[#05261d] to-[#041d16] text-emerald-50 h-full overflow-y-auto flex flex-col justify-between shrink-0 border-r border-emerald-900/60">
      <div>
        <div className="h-16 px-5 flex items-center justify-between border-b border-emerald-900/70">
          <BrandWordmark dark />
          {onClose && (
            <button
              onClick={onClose}
              className="lg:hidden text-emerald-200 hover:text-white p-1.5 rounded-lg hover:bg-emerald-900/60 cursor-pointer"
              aria-label="Close sidebar"
            >
              ✕
            </button>
          )}
        </div>

        <nav className="p-3 space-y-1">
          <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-emerald-400/65">
            {t('nav.platform')}
          </p>
          {visibleItems.map(({ to, key, Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onClose}
              className={({ isActive }) =>
                `group flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-emerald-500/20 text-white ring-1 ring-emerald-400/35 shadow-sm translate-x-0.5'
                    : 'text-emerald-100/75 hover:bg-emerald-900/50 hover:text-white hover:translate-x-0.5'
                }`
              }
            >
              <Icon className="w-[18px] h-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105" />
              <span>{t(key)}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="p-4 m-3 rounded-xl bg-emerald-950/75 border border-emerald-800/55">
        <div className="flex items-center gap-1.5 mb-1.5">
          <Icons.Shield className="w-3.5 h-3.5 text-emerald-400" />
          <p className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wider">
            {t('nav.verified')}
          </p>
        </div>
        <p className="text-[11px] text-emerald-200/70 leading-relaxed">
          CAIT · Anand Agricultural University
          <br />
          {t('nav.mysqlReady')} · 2015–2025
        </p>
      </div>
    </div>
  )

  return (
    <>
      <aside className="hidden lg:block h-full shrink-0">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]" onClick={onClose} />
          <div className="relative z-50 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  )
}
