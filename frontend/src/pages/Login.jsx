import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { extractApiError } from '../api/axios'
import { Button, Input } from '../components/ui'
import { BrandWordmark, Icons, Sparkline } from '../components/ui/Icons'
import LanguageSelector from '../components/ui/LanguageSelector'
import { useEntityTranslation } from '../i18n/entities'

const PREVIEW_ROWS = [
  { crop: 'Groundnut', mandi: 'Anand APMC', price: '₹6,428', chg: '+2.4%', spark: [6120, 6190, 6240, 6210, 6310, 6380, 6428], up: true },
  { crop: 'Cotton', mandi: 'Rajkot APMC', price: '₹7,410', chg: '+1.8%', spark: [7180, 7220, 7250, 7210, 7330, 7385, 7410], up: true },
  { crop: 'Wheat', mandi: 'Unjha APMC', price: '₹2,540', chg: '-0.6%', spark: [2590, 2580, 2560, 2575, 2555, 2548, 2540], up: false },
]

export default function Login() {
  const { login } = useAuth()
  const { t } = useTranslation()
  const { tCrop, tMarket } = useEntityTranslation()
  const navigate = useNavigate()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(identifier, password)
      navigate('/dashboard')
    } catch (err) {
      setError(extractApiError(err, 'Invalid email/phone or password'))
    } finally {
      setLoading(false)
    }
  }

  const fillDemoAdmin = () => {
    setIdentifier('admin@krishiprice.in')
    setPassword('admin123')
    setError('')
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#f4f7f5]">
      {/* Left Photographic Enterprise Showcase Panel */}
      <div className="hidden lg:flex lg:col-span-7 flex-col justify-between text-white p-10 xl:p-12 relative overflow-hidden bg-[#041d16]">
        <img
          src="/images/farm-hero.jpg"
          alt="Gujarat irrigated agricultural farmland at sunrise"
          className="absolute inset-0 w-full h-full object-cover object-center scale-[1.02]"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#021812]/90 via-[#042b20]/78 to-[#031a13]/95" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#02140f] via-transparent to-[#02140f]/60" />

        <div className="relative z-10 flex items-center justify-between">
          <BrandWordmark dark />
          <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-emerald-200 border border-white/15">
            CAIT · AAU Anand
          </span>
        </div>

        <div className="relative z-10 max-w-xl space-y-5 animate-fade-up my-auto py-4">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 backdrop-blur-md border border-emerald-400/30 text-emerald-200 text-xs font-medium">
            <Icons.Sparkles className="w-3.5 h-3.5 text-amber-300" />
            {t('auth.heroBadge')}
          </span>

          <h2 className="font-display text-3xl xl:text-4xl font-extrabold leading-tight tracking-tight drop-shadow-sm">
            {t('auth.heroTitle')}
          </h2>

          <p className="text-emerald-100/90 text-sm leading-relaxed max-w-lg">
            {t('auth.heroDesc')}
          </p>

          {/* Dual Glass Card: Live Mandi Feed + Real APMC Yard Photo */}
          <div className="grid grid-cols-12 gap-3.5 pt-1">
            <div className="col-span-8 rounded-2xl bg-[#041f18]/80 border border-white/15 p-4 backdrop-blur-md shadow-2xl space-y-2.5">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                    {t('auth.mandiFeed')}
                  </span>
                </div>
                <span className="text-[10px] text-amber-300/90 font-mono">MYSQL · 10 YR</span>
              </div>
              <div className="space-y-2">
                {PREVIEW_ROWS.map((row) => (
                  <div key={row.crop} className="grid grid-cols-12 items-center gap-2 text-xs py-0.5">
                    <div className="col-span-5">
                      <p className="font-semibold text-white">{tCrop(row.crop)}</p>
                      <p className="text-[10px] text-emerald-200/70">{tMarket(row.mandi)}</p>
                    </div>
                    <div className="col-span-3">
                      <Sparkline data={row.spark} positive={row.up} className="w-full h-5" />
                    </div>
                    <div className="col-span-4 text-right tabular-nums">
                      <p className="font-bold text-white">{row.price}</p>
                      <p className={`text-[10px] font-semibold ${row.up ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {row.chg}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="col-span-4 rounded-2xl overflow-hidden border border-white/15 relative shadow-2xl">
              <img
                src="/images/apmc-mandi.jpg"
                alt="Indian APMC produce market yard"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent p-3 flex flex-col justify-end">
                <span className="text-[9px] font-bold uppercase tracking-widest text-amber-300">{t('auth.liveTelemetry')}</span>
                <p className="text-xs font-semibold text-white leading-tight mt-0.5">{t('auth.fiveYards')}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="p-3 rounded-xl bg-white/10 backdrop-blur-md border border-white/15">
              <p className="text-lg font-bold tabular-nums text-emerald-300">1,13,925</p>
              <p className="text-[11px] text-emerald-100/80">{t('auth.recordsStat')}</p>
            </div>
            <div className="p-3 rounded-xl bg-white/10 backdrop-blur-md border border-white/15">
              <p className="text-lg font-bold tabular-nums text-amber-300">{t('auth.sevenCrops')}</p>
              <p className="text-[11px] text-emerald-100/80">{t('auth.kharifRabi')}</p>
            </div>
            <div className="p-3 rounded-xl bg-white/10 backdrop-blur-md border border-white/15">
              <p className="text-lg font-bold tabular-nums text-white">~3.3%</p>
              <p className="text-[11px] text-emerald-100/80">{t('auth.avgMlError')}</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-emerald-100/75">
          <span>Data source: AGMARKNET (data.gov.in)</span>
          <span className="flex items-center gap-1.5">
            <Icons.Shield className="w-3.5 h-3.5 text-emerald-400" />
            PyJWT + MySQL Secured
          </span>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="lg:col-span-5 flex flex-col justify-between p-4 sm:p-10 bg-[#f4f7f5]">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="lg:hidden">
            <BrandWordmark />
          </div>
          <LanguageSelector />
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-5 space-y-5 animate-fade-up">
          {/* Mobile Real-World Photo Header */}
          <div className="lg:hidden relative h-28 rounded-2xl overflow-hidden shadow-sm border border-slate-200">
            <img src="/images/farm-hero.jpg" alt="Indian farmland" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#041d16]/85 to-transparent p-4 flex flex-col justify-end">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">{t('auth.mobileHeroTag')}</span>
              <p className="text-sm font-bold text-white">{t('auth.heroTitle')}</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-md border border-slate-200/90 overflow-hidden">
            <div className="h-1.5 bg-gradient-to-r from-emerald-700 via-emerald-500 to-amber-500" />
            <div className="p-5 sm:p-8">
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-slate-900">{t('auth.loginTitle')}</h2>
                <p className="text-sm text-slate-500 mt-1">{t('auth.loginSub')}</p>
              </div>

              {error && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  label={t('auth.identifierLabel')}
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={t('auth.identifierPlaceholder')}
                  required
                />
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide">
                      {t('auth.passwordLabel')}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                    >
                      {showPassword ? t('auth.hide') : t('auth.show')}
                    </button>
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  />
                </div>

                <Button type="submit" size="lg" className="w-full" disabled={loading}>
                  {loading ? t('auth.signingIn') : t('auth.signInBtn')}
                </Button>
              </form>

              <div className="mt-5 pt-5 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 bg-slate-50 rounded-xl p-3 border border-slate-200/70">
                  <div>
                    <span className="font-semibold text-slate-700 block">{t('auth.demoAdmin')}</span>
                    <span className="font-mono text-[11px]">admin@krishiprice.in / admin123</span>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={fillDemoAdmin}>
                    {t('auth.useDemo')}
                  </Button>
                </div>
              </div>

              <p className="text-sm text-slate-500 text-center mt-6">
                {t('auth.newUser')}{' '}
                <Link to="/register" className="text-emerald-700 hover:text-emerald-800 font-semibold">
                  {t('auth.createAccountLink')}
                </Link>
              </p>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-slate-400">
          AGMARKNET (data.gov.in) · Open Government License, India
        </p>
      </div>
    </div>
  )
}
