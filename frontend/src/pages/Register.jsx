import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { extractApiError } from '../api/axios'
import { useToast } from '../context/ToastContext'
import { Button, Input, Select } from '../components/ui'
import { BrandWordmark, Icons } from '../components/ui/Icons'
import LanguageSelector from '../components/ui/LanguageSelector'

export default function Register() {
  const { register } = useAuth()
  const { t } = useTranslation()
  const toast = useToast()
  const navigate = useNavigate()

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    role: 'farmer',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        role: form.role,
      })
      toast.success('Account created successfully!')
      navigate('/dashboard')
    } catch (err) {
      setError(extractApiError(err, 'Registration failed. Please check your details.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#f4f7f5]">
      {/* Left APMC Photographic Showcase */}
      <div className="hidden lg:flex lg:col-span-6 flex-col justify-between text-white p-10 xl:p-12 relative overflow-hidden bg-[#041d16]">
        <img
          src="/images/apmc-mandi.jpg"
          alt="Indian APMC wholesale produce market yard"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#021812]/90 via-[#042b20]/75 to-[#02140f]/95" />

        <div className="relative z-10 flex items-center justify-between">
          <BrandWordmark dark />
          <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-emerald-200 border border-white/15">
            Farmer & Researcher Access
          </span>
        </div>

        <div className="relative z-10 max-w-md space-y-5 animate-fade-up my-auto">
          <h2 className="font-display text-3xl xl:text-4xl font-extrabold leading-tight">
            Smart market decisions start before you leave the farm.
          </h2>
          <p className="text-sm text-emerald-100/85 leading-relaxed">
            Create your free KrishiPrice account with your mobile number to track mandi prices across Gujarat, forecast future trends, and save personalized crop profit plans.
          </p>

          <div className="space-y-3 pt-2">
            {[
              'Compare real-time historical modal prices across 5 major APMCs',
              'Run Random Forest ML forecasts with 15th–85th percentile bands',
              'Calculate break-even price & ROI in Hindi, Gujarati, and major Indian languages',
            ].map((point) => (
              <div key={point} className="flex items-start gap-2.5 text-xs text-emerald-100/90 bg-white/10 backdrop-blur-md border border-white/15 rounded-xl p-3">
                <Icons.Check className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                <span>{point}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 text-xs text-emerald-100/70">
          CAIT · Anand Agricultural University, Gujarat
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-6 flex flex-col justify-between p-4 sm:p-10">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="lg:hidden">
            <BrandWordmark />
          </div>
          <LanguageSelector />
        </div>

        <div className="w-full max-w-md mx-auto my-6 space-y-5 animate-fade-up">
          <div className="bg-white rounded-2xl shadow-md border border-slate-200/90 overflow-hidden">
            <div className="h-1.5 bg-gradient-to-r from-emerald-700 via-emerald-500 to-amber-500" />
            <div className="p-5 sm:p-8">
              <div className="mb-5">
                <h1 className="font-display text-2xl font-bold text-slate-900">{t('auth.registerTitle')}</h1>
                <p className="text-sm text-slate-500 mt-1">{t('auth.registerSub')}</p>
              </div>

              {error && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700 leading-relaxed">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <Input
                  label={t('auth.fullName')}
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="e.g. Rameshbhai Patel"
                  minLength={2}
                  required
                />
                <Input
                  label={t('auth.email')}
                  type="email"
                  name="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="name@example.com"
                  required
                />
                <div>
                  <Input
                    label={t('auth.phone')}
                    type="tel"
                    name="phone"
                    autoComplete="tel"
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="+91 98765 43210"
                    required
                  />
                  <p className="text-[11px] text-slate-400 mt-1">{t('auth.phoneHint')}</p>
                </div>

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
                    name="password"
                    autoComplete="new-password"
                    value={form.password}
                    onChange={handleChange}
                    placeholder="Minimum 6 characters"
                    minLength={6}
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  />
                </div>

                <Input
                  label={t('auth.confirmPassword')}
                  type={showPassword ? 'text' : 'password'}
                  name="confirmPassword"
                  autoComplete="new-password"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  placeholder="Re-enter password"
                  minLength={6}
                  required
                />

                <Select label={t('auth.role')} name="role" value={form.role} onChange={handleChange}>
                  <option value="farmer">{t('auth.roleFarmer')}</option>
                  <option value="researcher">{t('auth.roleResearcher')}</option>
                </Select>

                <Button type="submit" size="lg" className="w-full mt-2" disabled={loading}>
                  {loading ? t('auth.creatingAccount') : t('auth.createAccountBtn')}
                </Button>
              </form>

              <p className="text-sm text-slate-500 text-center mt-5">
                {t('auth.alreadyHave')}{' '}
                <Link to="/login" className="text-emerald-700 hover:text-emerald-800 font-semibold">
                  {t('nav.signIn')}
                </Link>
              </p>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-slate-400">
          KrishiPrice · CAIT, Anand Agricultural University
        </p>
      </div>
    </div>
  )
}
