import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import {
  PageHeader, Card, CardHeader, CardBody, Button, Input, Select,
  Badge, Spinner, EmptyState, Modal,
} from '../components/ui'
import { Icons } from '../components/ui/Icons'
import { cropAPI, marketAPI, priceAPI, authAPI } from '../api/endpoints'
import { extractApiError } from '../api/axios'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useEntityTranslation } from '../i18n/entities'

export default function Admin() {
  const { isAdmin, user: currentUser } = useAuth()
  const { t } = useTranslation()
  const { tCrop, tMarket, tDomain } = useEntityTranslation()
  const toast = useToast()

  const [tab, setTab] = useState('crops')
  const [crops, setCrops] = useState([])
  const [markets, setMarkets] = useState([])
  const [prices, setPrices] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)

  const [cropForm, setCropForm] = useState({ name: '', category: '', unit: 'quintal', season: '' })
  const [marketForm, setMarketForm] = useState({ name: '', district: '', state: 'Gujarat', market_code: '' })

  // Edit modals
  const [editingCrop, setEditingCrop] = useState(null)
  const [editingMarket, setEditingMarket] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)

  const fetchAll = useCallback(async () => {
    try {
      const [c, m, p, u] = await Promise.all([
        cropAPI.list(),
        marketAPI.list(),
        priceAPI.list({ limit: 30 }),
        authAPI.listUsers(),
      ])
      setCrops(c.data)
      setMarkets(m.data)
      setPrices(p.data)
      setUsers(u.data)
    } catch {
      toast.error('Failed to load admin console data')
    } finally {
      setLoading(false)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isAdmin) fetchAll()
    else setLoading(false)
  }, [isAdmin, fetchAll])

  if (!isAdmin) {
    return (
      <div>
        <PageHeader title="Admin Console" />
        <Card>
          <CardBody>
            <EmptyState message="Administrator privileges are required to view this console." icon={<Icons.Lock className="w-5 h-5" />} />
          </CardBody>
        </Card>
      </div>
    )
  }

  if (loading) return <div className="flex justify-center py-16"><Spinner size="lg" /></div>

  const handleAddCrop = async (e) => {
    e.preventDefault()
    try {
      await cropAPI.create(cropForm)
      setCropForm({ name: '', category: '', unit: 'quintal', season: '' })
      toast.success('Crop created')
      fetchAll()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to add crop'))
    }
  }

  const handleUpdateCrop = async (e) => {
    e.preventDefault()
    try {
      await cropAPI.update(editingCrop.id, {
        name: editingCrop.name,
        category: editingCrop.category,
        unit: editingCrop.unit,
        season: editingCrop.season,
      })
      setEditingCrop(null)
      toast.success('Crop updated')
      fetchAll()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update crop'))
    }
  }

  const handleAddMarket = async (e) => {
    e.preventDefault()
    try {
      await marketAPI.create(marketForm)
      setMarketForm({ name: '', district: '', state: 'Gujarat', market_code: '' })
      toast.success('Market created')
      fetchAll()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to add market'))
    }
  }

  const handleUpdateMarket = async (e) => {
    e.preventDefault()
    try {
      await marketAPI.update(editingMarket.id, {
        name: editingMarket.name,
        district: editingMarket.district,
        state: editingMarket.state,
        market_code: editingMarket.market_code,
      })
      setEditingMarket(null)
      toast.success('Market updated')
      fetchAll()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update market'))
    }
  }

  const executeDelete = async () => {
    if (!confirmDelete) return
    const { type, id } = confirmDelete
    try {
      if (type === 'crop') await cropAPI.delete(id)
      else if (type === 'market') await marketAPI.delete(id)
      else if (type === 'price') await priceAPI.delete(id)
      toast.success(`${type} deleted`)
      setConfirmDelete(null)
      fetchAll()
    } catch (err) {
      toast.error(extractApiError(err, `Failed to delete ${type}`))
      setConfirmDelete(null)
    }
  }

  const handleUserChange = async (userId, updates) => {
    try {
      await authAPI.updateUser(userId, updates)
      toast.success('User account updated')
      fetchAll()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update user'))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t('admin.title')} subtitle={t('admin.subtitle')} />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'crops', label: `${t('admin.cropsTab')} (${crops.length})` },
          { id: 'markets', label: `${t('admin.marketsTab')} (${markets.length})` },
          { id: 'prices', label: t('admin.pricesTab') },
          { id: 'users', label: `${t('admin.usersTab')} (${users.length})` },
        ].map((item) => (
          <Button
            key={item.id}
            variant={tab === item.id ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {/* CROPS TAB */}
      {tab === 'crops' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader title={t('admin.addCrop')} />
            <CardBody>
              <form onSubmit={handleAddCrop} className="space-y-3">
                <Input label={t('admin.cropNameLabel')} value={cropForm.name} onChange={(e) => setCropForm({ ...cropForm, name: e.target.value })} required />
                <div className="grid grid-cols-2 gap-3">
                  <Input label={t('admin.categoryLabel')} value={cropForm.category} onChange={(e) => setCropForm({ ...cropForm, category: e.target.value })} placeholder="Oilseed, Cereal..." />
                  <Input label={t('admin.seasonLabel')} value={cropForm.season} onChange={(e) => setCropForm({ ...cropForm, season: e.target.value })} placeholder="Kharif, Rabi..." />
                </div>
                <Input label={t('admin.unitLabel')} value={cropForm.unit} onChange={(e) => setCropForm({ ...cropForm, unit: e.target.value })} />
                <Button type="submit" size="sm">{t('admin.createCrop')}</Button>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('admin.regCrops')} />
            <CardBody>
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {crops.map((c) => (
                  <div key={c.id} className="flex items-center justify-between py-2.5 gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-slate-800">{tCrop(c.name)}</span>
                      {c.category && <Badge color="slate">{tDomain('category', c.category)}</Badge>}
                      {c.season && <Badge color="emerald">{tDomain('season', c.season)}</Badge>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button size="sm" variant="ghost" onClick={() => setEditingCrop({ ...c })}>
                        <Icons.Edit className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmDelete({ type: 'crop', id: c.id, name: tCrop(c.name) })}>
                        <Icons.Trash className="w-3.5 h-3.5 text-rose-600" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      {/* MARKETS TAB */}
      {tab === 'markets' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader title={t('admin.addMarket')} />
            <CardBody>
              <form onSubmit={handleAddMarket} className="space-y-3">
                <Input label={t('admin.marketNameLabel')} value={marketForm.name} onChange={(e) => setMarketForm({ ...marketForm, name: e.target.value })} required />
                <div className="grid grid-cols-2 gap-3">
                  <Input label={t('admin.districtLabel')} value={marketForm.district} onChange={(e) => setMarketForm({ ...marketForm, district: e.target.value })} />
                  <Input label={t('admin.stateLabel')} value={marketForm.state} onChange={(e) => setMarketForm({ ...marketForm, state: e.target.value })} />
                </div>
                <Input label={t('admin.marketCodeLabel')} value={marketForm.market_code} onChange={(e) => setMarketForm({ ...marketForm, market_code: e.target.value })} placeholder="e.g. SURAT" />
                <Button type="submit" size="sm">{t('admin.createMarket')}</Button>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('admin.regMarkets')} />
            <CardBody>
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {markets.map((m) => (
                  <div key={m.id} className="flex items-center justify-between py-2.5 gap-2">
                    <div>
                      <span className="font-semibold text-sm text-slate-800">{tMarket(m.name)}</span>
                      <span className="text-xs text-slate-500 ml-2">{tMarket(m.district)}, {tMarket(m.state)}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button size="sm" variant="ghost" onClick={() => setEditingMarket({ ...m })}>
                        <Icons.Edit className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmDelete({ type: 'market', id: m.id, name: tMarket(m.name) })}>
                        <Icons.Trash className="w-3.5 h-3.5 text-rose-600" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      {/* PRICES TAB */}
      {tab === 'prices' && (
        <Card>
          <CardHeader title={t('admin.recentPrices')} subtitle={t('admin.recentPricesSub')} />
          <CardBody className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="text-left py-2.5 px-4">{t('admin.dateCol')}</th>
                    <th className="text-left py-2.5 px-3">{t('admin.cropCol')}</th>
                    <th className="text-left py-2.5 px-3">{t('admin.marketCol')}</th>
                    <th className="text-right py-2.5 px-3">{t('admin.minCol')}</th>
                    <th className="text-right py-2.5 px-3">{t('admin.modalCol')}</th>
                    <th className="text-right py-2.5 px-3">{t('admin.maxCol')}</th>
                    <th className="text-right py-2.5 px-4">{t('admin.actionCol')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {prices.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2 px-4 tabular-nums text-xs">{p.date}</td>
                      <td className="py-2 px-3 font-medium">{tCrop(p.crop_name)}</td>
                      <td className="py-2 px-3 text-slate-600">{tMarket(p.market_name)}</td>
                      <td className="py-2 px-3 text-right tabular-nums">₹{p.min_price}</td>
                      <td className="py-2 px-3 text-right font-semibold tabular-nums">₹{p.modal_price}</td>
                      <td className="py-2 px-3 text-right tabular-nums">₹{p.max_price}</td>
                      <td className="py-2 px-4 text-right">
                        <Button size="sm" variant="ghost" onClick={() => setConfirmDelete({ type: 'price', id: p.id, name: `${tCrop(p.crop_name)} (${p.date})` })}>
                          <Icons.Trash className="w-3.5 h-3.5 text-rose-600" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      )}

      {/* USERS TAB */}
      {tab === 'users' && (
        <Card>
          <CardHeader title={t('admin.userAccounts')} subtitle={t('admin.userAccountsSub')} />
          <CardBody className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="text-left py-2.5 px-4">{t('admin.nameCol')}</th>
                    <th className="text-left py-2.5 px-3">{t('admin.emailCol')}</th>
                    <th className="text-left py-2.5 px-3">{t('admin.mobileCol')}</th>
                    <th className="text-left py-2.5 px-3">{t('admin.roleCol')}</th>
                    <th className="text-left py-2.5 px-3">{t('admin.statusCol')}</th>
                    <th className="text-right py-2.5 px-4">{t('admin.toggleActiveCol')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-medium text-slate-900">{u.name}</td>
                      <td className="py-2.5 px-3 text-slate-600 text-xs">{u.email}</td>
                      <td className="py-2.5 px-3 text-slate-600 text-xs tabular-nums">{u.phone || '—'}</td>
                      <td className="py-2.5 px-3">
                        <Select
                          value={u.role}
                          disabled={u.id === currentUser?.id}
                          onChange={(e) => handleUserChange(u.id, { role: e.target.value })}
                          className="py-1 text-xs"
                        >
                          <option value="farmer">{tDomain('role', 'farmer')}</option>
                          <option value="researcher">{tDomain('role', 'researcher')}</option>
                          <option value="admin">{tDomain('role', 'admin')}</option>
                        </Select>
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge color={u.is_active ? 'emerald' : 'red'}>
                          {u.is_active ? t('admin.activeStatus') : t('admin.disabledStatus')}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={u.id === currentUser?.id}
                          onClick={() => handleUserChange(u.id, { is_active: !u.is_active })}
                        >
                          {u.is_active ? t('admin.deactivate') : t('admin.activate')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Edit Crop Modal */}
      <Modal open={!!editingCrop} onClose={() => setEditingCrop(null)} title={t('admin.editCropTitle')}>
        {editingCrop && (
          <form onSubmit={handleUpdateCrop} className="space-y-3">
            <Input label={t('admin.cropNameLabel')} value={editingCrop.name} onChange={(e) => setEditingCrop({ ...editingCrop, name: e.target.value })} required />
            <Input label={t('admin.categoryLabel')} value={editingCrop.category || ''} onChange={(e) => setEditingCrop({ ...editingCrop, category: e.target.value })} />
            <Input label={t('admin.seasonLabel')} value={editingCrop.season || ''} onChange={(e) => setEditingCrop({ ...editingCrop, season: e.target.value })} />
            <Input label={t('admin.unitLabel')} value={editingCrop.unit || 'quintal'} onChange={(e) => setEditingCrop({ ...editingCrop, unit: e.target.value })} />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditingCrop(null)}>{t('admin.cancel')}</Button>
              <Button type="submit">{t('profile.saveChanges')}</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Market Modal */}
      <Modal open={!!editingMarket} onClose={() => setEditingMarket(null)} title={t('admin.editMarketTitle')}>
        {editingMarket && (
          <form onSubmit={handleUpdateMarket} className="space-y-3">
            <Input label={t('admin.marketNameLabel')} value={editingMarket.name} onChange={(e) => setEditingMarket({ ...editingMarket, name: e.target.value })} required />
            <Input label={t('admin.districtLabel')} value={editingMarket.district || ''} onChange={(e) => setEditingMarket({ ...editingMarket, district: e.target.value })} />
            <Input label={t('admin.stateLabel')} value={editingMarket.state || ''} onChange={(e) => setEditingMarket({ ...editingMarket, state: e.target.value })} />
            <Input label={t('admin.marketCodeLabel')} value={editingMarket.market_code || ''} onChange={(e) => setEditingMarket({ ...editingMarket, market_code: e.target.value })} />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditingMarket(null)}>{t('admin.cancel')}</Button>
              <Button type="submit">{t('profile.saveChanges')}</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Confirm Deletion">
        {confirmDelete && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Are you sure you want to delete <strong className="text-slate-900">{confirmDelete.name}</strong>? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirmDelete(null)}>{t('admin.cancel')}</Button>
              <Button type="button" variant="danger" onClick={executeDelete}>{t('admin.delete')}</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
