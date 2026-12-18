import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { PageHeader, Card, CardHeader, CardBody, Badge, Button, Input } from '../components/ui'
import { Icons } from '../components/ui/Icons'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { extractApiError } from '../api/axios'
import { authAPI, profitAPI, whatIfAPI } from '../api/endpoints'
import { useEntityTranslation } from '../i18n/entities'

export default function Profile() {
  const { user, updateUser } = useAuth()
  const { t } = useTranslation()
  const { tDomain } = useEntityTranslation()
  const toast = useToast()

  const [name, setName] = useState(user?.name || '')
  const [phone, setPhone] = useState(user?.phone || '')
  const [savingProfile, setSavingProfile] = useState(false)
  const [pwdForm, setPwdForm] = useState({ current_password: '', new_password: '', confirm_password: '' })
  const [savingPwd, setSavingPwd] = useState(false)
  const [counts, setCounts] = useState({ plans: 0, scenarios: 0 })

  useEffect(() => {
    if (!user) return
    setName(user.name)
    setPhone(user.phone || '')
    Promise.allSettled([profitAPI.listPlans(), whatIfAPI.listScenarios()]).then(([p, s]) => {
      setCounts({
        plans: p.status === 'fulfilled' ? p.value.data.length : 0,
        scenarios: s.status === 'fulfilled' ? s.value.data.length : 0,
      })
    })
  }, [user])

  if (!user) return null

  const handleProfileSave = async (e) => {
    e.preventDefault()
    setSavingProfile(true)
    try {
      const res = await authAPI.updateMe({ name: name.trim(), phone: phone.trim() || null })
      updateUser(res.data)
      toast.success('Profile updated')
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update profile'))
    } finally {
      setSavingProfile(false)
    }
  }

  const handlePasswordChange = async (e) => {
    e.preventDefault()
    if (pwdForm.new_password !== pwdForm.confirm_password) {
      toast.error('New passwords do not match')
      return
    }
    setSavingPwd(true)
    try {
      await authAPI.changePassword({
        current_password: pwdForm.current_password,
        new_password: pwdForm.new_password,
      })
      setPwdForm({ current_password: '', new_password: '', confirm_password: '' })
      toast.success('Password changed successfully')
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to change password'))
    } finally {
      setSavingPwd(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <CardBody className="space-y-5">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-2xl ring-1 ring-emerald-200">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 truncate">{user.name}</h2>
                <p className="text-xs text-slate-500 truncate">{user.email}</p>
                {user.phone && <p className="text-xs text-emerald-700 font-medium mt-0.5 tabular-nums">{user.phone}</p>}
                <div className="mt-1.5 flex gap-2">
                  <Badge color="emerald" className="capitalize">{tDomain('role', user.role)}</Badge>
                  <Badge color={user.is_active ? 'blue' : 'red'}>
                    {user.is_active ? t('admin.activeStatus') : t('admin.disabledStatus')}
                  </Badge>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-[11px] font-semibold text-slate-400 uppercase">{t('profile.savedPlans')}</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{counts.plans}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-[11px] font-semibold text-slate-400 uppercase">{t('profile.scenarios')}</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{counts.scenarios}</p>
              </div>
            </div>

            <div className="text-xs text-slate-500 pt-2 border-t border-slate-100 flex justify-between">
              <span>{t('profile.memberSince')}</span>
              <span className="font-medium text-slate-700">{new Date(user.created_at).toLocaleDateString('en-IN')}</span>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('profile.editDetails')} subtitle={t('profile.editSub')} />
          <CardBody>
            <form onSubmit={handleProfileSave} className="space-y-4">
              <Input label={t('auth.fullName')} value={name} onChange={(e) => setName(e.target.value)} required />
              <Input label={t('auth.phone')} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" />
              <Input label={t('auth.email')} value={user.email} disabled className="bg-slate-50 text-slate-500 cursor-not-allowed" />
              <Button type="submit" disabled={savingProfile}>
                <Icons.Save className="w-4 h-4" />
                {savingProfile ? 'Saving...' : t('profile.saveChanges')}
              </Button>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('profile.changePassword')} subtitle={t('profile.changePwdSub')} />
          <CardBody>
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <Input
                label={t('profile.currPwd')}
                type="password"
                value={pwdForm.current_password}
                onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
                required
              />
              <Input
                label={t('profile.newPwd')}
                type="password"
                minLength={6}
                value={pwdForm.new_password}
                onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
                required
              />
              <Input
                label={t('profile.confirmNewPwd')}
                type="password"
                minLength={6}
                value={pwdForm.confirm_password}
                onChange={(e) => setPwdForm({ ...pwdForm, confirm_password: e.target.value })}
                required
              />
              <Button type="submit" variant="outline" disabled={savingPwd}>
                <Icons.Lock className="w-4 h-4" />
                {savingPwd ? 'Updating...' : t('profile.updatePassword')}
              </Button>
            </form>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
