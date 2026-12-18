import { useState, useEffect, useCallback } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  PageHeader, Card, CardHeader, CardBody, Input, Button, Spinner,
  EmptyState, Badge,
} from '../components/ui'
import { Icons } from '../components/ui/Icons'
import { whatIfAPI } from '../api/endpoints'
import { extractApiError } from '../api/axios'
import { useToast } from '../context/ToastContext'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, ReferenceLine,
} from 'recharts'

const EMPTY_SCENARIO = (label, price = '60') => ({
  label,
  price,
  production: '',
  fertilizer: '',
  labour: '',
  transportation: '',
})

export default function WhatIf() {
  const { t } = useTranslation()
  const location = useLocation()
  const toast = useToast()
  const incomingBase = location.state?.base

  const [base, setBase] = useState(
    incomingBase || {
      seed: '5000',
      fertilizer: '8000',
      pesticide: '3000',
      labour: '15000',
      irrigation: '2000',
      machinery: '4000',
      transportation: '2000',
      miscellaneous: '1000',
      production: '2000',
      price: '60',
    }
  )

  const initialPrice = parseFloat(incomingBase?.price || '60')
  const [scenarios, setScenarios] = useState([
    EMPTY_SCENARIO('Price -10%', String(Math.round(initialPrice * 0.9 * 100) / 100)),
    EMPTY_SCENARIO('Price +10%', String(Math.round(initialPrice * 1.1 * 100) / 100)),
    EMPTY_SCENARIO('Price -20%', String(Math.round(initialPrice * 0.8 * 100) / 100)),
  ])

  const [result, setResult] = useState(null)
  const [savedScenarios, setSavedScenarios] = useState([])
  const [saveName, setSaveName] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const loadSaved = useCallback(() => {
    whatIfAPI.listScenarios()
      .then((res) => setSavedScenarios(res.data))
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadSaved()
  }, [loadSaved])

  const handleBaseChange = (field, value) => setBase({ ...base, [field]: value })

  const handleScenarioChange = (idx, field, value) => {
    const updated = [...scenarios]
    updated[idx] = { ...updated[idx], [field]: value }
    setScenarios(updated)
  }

  const addScenario = () => {
    setScenarios([...scenarios, EMPTY_SCENARIO(`Scenario ${scenarios.length + 1}`, base.price || '60')])
  }

  const applyPreset = (type) => {
    const bp = parseFloat(base.price) || 60
    const bq = parseFloat(base.production) || 2000
    const bf = parseFloat(base.fertilizer) || 8000
    const bl = parseFloat(base.labour) || 15000

    if (type === 'boom') {
      setScenarios([...scenarios, EMPTY_SCENARIO('Price Boom (+15%)', String((bp * 1.15).toFixed(2)))])
    } else if (type === 'crash') {
      setScenarios([...scenarios, EMPTY_SCENARIO('Market Crash (-25%)', String((bp * 0.75).toFixed(2)))])
    } else if (type === 'drought') {
      setScenarios([
        ...scenarios,
        {
          label: 'Drought (-20% Yield)',
          price: String((bp * 1.05).toFixed(2)),
          production: String(Math.round(bq * 0.8)),
          fertilizer: '',
          labour: '',
          transportation: '',
        },
      ])
    } else if (type === 'inflation') {
      setScenarios([
        ...scenarios,
        {
          label: 'Input Cost Spike (+25%)',
          price: String(bp),
          production: '',
          fertilizer: String(Math.round(bf * 1.25)),
          labour: String(Math.round(bl * 1.25)),
          transportation: '',
        },
      ])
    }
  }

  const removeScenario = (idx) => setScenarios(scenarios.filter((_, i) => i !== idx))

  const buildPayload = () => {
    const bp = parseFloat(base.price)
    const bq = parseFloat(base.production)
    if (!bp || bp <= 0 || !bq || bq <= 0) {
      throw new Error('Base production and selling price must be greater than 0')
    }
    return {
      base_costs: {
        seed: parseFloat(base.seed) || 0,
        fertilizer: parseFloat(base.fertilizer) || 0,
        pesticide: parseFloat(base.pesticide) || 0,
        labour: parseFloat(base.labour) || 0,
        irrigation: parseFloat(base.irrigation) || 0,
        machinery: parseFloat(base.machinery) || 0,
        transportation: parseFloat(base.transportation) || 0,
        miscellaneous: parseFloat(base.miscellaneous) || 0,
      },
      base_production: bq,
      base_price: bp,
      scenarios: scenarios.map((s) => {
        const sp = parseFloat(s.price)
        if (!sp || sp <= 0) throw new Error(`Scenario "${s.label}" requires a valid positive price`)
        return {
          label: s.label.trim() || 'Scenario',
          selling_price: sp,
          expected_production: s.production ? parseFloat(s.production) : null,
          fertilizer: s.fertilizer !== '' ? parseFloat(s.fertilizer) : null,
          labour: s.labour !== '' ? parseFloat(s.labour) : null,
          transportation: s.transportation !== '' ? parseFloat(s.transportation) : null,
        }
      }),
    }
  }

  const handleCalculate = async () => {
    setLoading(true)
    setError('')
    try {
      const payload = buildPayload()
      const res = await whatIfAPI.calculate(payload)
      setResult(res.data)
    } catch (err) {
      const msg = extractApiError(err, 'What-if calculation failed')
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  const handleSaveScenario = async () => {
    if (!saveName.trim()) {
      toast.error('Please enter a name for this scenario set')
      return
    }
    setSaving(true)
    try {
      const payload = buildPayload()
      await whatIfAPI.saveScenario({ name: saveName.trim(), config: payload })
      setSaveName('')
      loadSaved()
      toast.success('Scenario set saved')
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save scenario'))
    } finally {
      setSaving(false)
    }
  }

  const handleLoadSaved = (item) => {
    const c = item.config
    setBase({
      seed: String(c.base_costs.seed),
      fertilizer: String(c.base_costs.fertilizer),
      pesticide: String(c.base_costs.pesticide),
      labour: String(c.base_costs.labour),
      irrigation: String(c.base_costs.irrigation),
      machinery: String(c.base_costs.machinery),
      transportation: String(c.base_costs.transportation),
      miscellaneous: String(c.base_costs.miscellaneous),
      production: String(c.base_production),
      price: String(c.base_price),
    })
    setScenarios(
      c.scenarios.map((s) => ({
        label: s.label,
        price: String(s.selling_price),
        production: s.expected_production != null ? String(s.expected_production) : '',
        fertilizer: s.fertilizer != null ? String(s.fertilizer) : '',
        labour: s.labour != null ? String(s.labour) : '',
        transportation: s.transportation != null ? String(s.transportation) : '',
      }))
    )
    setResult(item.result)
    toast.info(`Loaded "${item.name}"`)
  }

  const handleDeleteSaved = async (id) => {
    try {
      await whatIfAPI.deleteScenario(id)
      loadSaved()
      toast.success('Saved scenario deleted')
    } catch {
      toast.error('Failed to delete scenario')
    }
  }

  const fmtINR = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`

  const chartData = result
    ? [
        { name: result.base.label, profit: result.base.profit, roi: result.base.roi },
        ...result.scenarios.map((s) => ({ name: s.label, profit: s.profit, roi: s.roi })),
      ]
    : []

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('whatif.title')}
        subtitle={t('whatif.subtitle')}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Input Form */}
        <div className="lg:col-span-6 space-y-6">
          <Card>
            <CardHeader title={t('whatif.baseCase')} subtitle={t('whatif.baseSub')} />
            <CardBody>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Input label={`${t('profit.seed')} (₹)`} value={base.seed} onChange={(e) => handleBaseChange('seed', e.target.value)} type="number" min="0" />
                <Input label={`${t('profit.fertilizer')} (₹)`} value={base.fertilizer} onChange={(e) => handleBaseChange('fertilizer', e.target.value)} type="number" min="0" />
                <Input label={`${t('profit.pesticide')} (₹)`} value={base.pesticide} onChange={(e) => handleBaseChange('pesticide', e.target.value)} type="number" min="0" />
                <Input label={`${t('profit.labour')} (₹)`} value={base.labour} onChange={(e) => handleBaseChange('labour', e.target.value)} type="number" min="0" />
                <Input label={`${t('profit.irrigation')} (₹)`} value={base.irrigation} onChange={(e) => handleBaseChange('irrigation', e.target.value)} type="number" min="0" />
                <Input label={`${t('profit.machinery')} (₹)`} value={base.machinery} onChange={(e) => handleBaseChange('machinery', e.target.value)} type="number" min="0" />
                <Input label={`${t('profit.transport')} (₹)`} value={base.transportation} onChange={(e) => handleBaseChange('transportation', e.target.value)} type="number" min="0" />
                <Input label={`${t('profit.misc')} (₹)`} value={base.miscellaneous} onChange={(e) => handleBaseChange('miscellaneous', e.target.value)} type="number" min="0" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 pt-4 border-t border-slate-100">
                <Input label={t('whatif.baseProd')} value={base.production} onChange={(e) => handleBaseChange('production', e.target.value)} type="number" min="1" />
                <Input label={t('whatif.basePrice')} value={base.price} onChange={(e) => handleBaseChange('price', e.target.value)} type="number" step="0.01" min="0.01" />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={t('whatif.scenarios')}
              subtitle={t('whatif.scenariosSub')}
              action={<Button size="sm" variant="outline" onClick={addScenario}>{t('whatif.addScenario')}</Button>}
            />
            <CardBody className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="secondary" onClick={() => applyPreset('boom')}>{t('whatif.boomBtn')}</Button>
                <Button type="button" size="sm" variant="secondary" onClick={() => applyPreset('crash')}>{t('whatif.crashBtn')}</Button>
                <Button type="button" size="sm" variant="secondary" onClick={() => applyPreset('drought')}>{t('whatif.droughtBtn')}</Button>
                <Button type="button" size="sm" variant="secondary" onClick={() => applyPreset('inflation')}>{t('whatif.costSpikeBtn')}</Button>
              </div>

              <div className="space-y-3">
                {scenarios.map((s, idx) => (
                  <div key={idx} className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
                    <div className="flex items-center justify-between mb-3 gap-2">
                      <input
                        className="text-sm font-semibold text-slate-900 bg-transparent border-b border-transparent focus:border-emerald-500 outline-none flex-1 py-0.5"
                        value={s.label}
                        onChange={(e) => handleScenarioChange(idx, 'label', e.target.value)}
                      />
                      {scenarios.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeScenario(idx)}
                          className="text-xs text-rose-600 hover:text-rose-700 font-medium cursor-pointer"
                        >
                          {t('whatif.remove')}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      <Input label={t('whatif.priceKg')} value={s.price} onChange={(e) => handleScenarioChange(idx, 'price', e.target.value)} type="number" step="0.01" />
                      <Input label={t('whatif.prodKg')} value={s.production} onChange={(e) => handleScenarioChange(idx, 'production', e.target.value)} type="number" placeholder={t('whatif.sameAsBase')} />
                      <Input label={`${t('profit.fertilizer')} (₹)`} value={s.fertilizer} onChange={(e) => handleScenarioChange(idx, 'fertilizer', e.target.value)} type="number" placeholder={t('whatif.sameAsBase')} />
                      <Input label={`${t('profit.labour')} (₹)`} value={s.labour} onChange={(e) => handleScenarioChange(idx, 'labour', e.target.value)} type="number" placeholder={t('whatif.sameAsBase')} />
                      <Input label={`${t('profit.transport')} (₹)`} value={s.transportation} onChange={(e) => handleScenarioChange(idx, 'transportation', e.target.value)} type="number" placeholder={t('whatif.sameAsBase')} />
                    </div>
                  </div>
                ))}
              </div>

              <Button onClick={handleCalculate} disabled={loading} size="lg" className="w-full">
                <Icons.WhatIf className="w-4 h-4" />
                {loading ? t('whatif.running') : t('whatif.run')}
              </Button>
            </CardBody>
          </Card>
        </div>

        {/* Right: Results */}
        <div className="lg:col-span-6 space-y-6">
          {error && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>
          )}

          {loading ? (
            <Card><CardBody><div className="flex justify-center py-16"><Spinner size="lg" /></div></CardBody></Card>
          ) : result ? (
            <>
              <Card>
                <CardHeader title={t('whatif.profitComp')} subtitle={t('whatif.profitCompSub')} />
                <CardBody>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                      <ReferenceLine y={0} stroke="#64748b" strokeWidth={1.5} />
                      <Tooltip formatter={(v) => [fmtINR(v), t('whatif.profitCol')]} contentStyle={{ borderRadius: '12px' }} />
                      <Bar dataKey="profit" radius={[6, 6, 0, 0]}>
                        {chartData.map((item, i) => (
                          <Cell
                            key={i}
                            fill={i === 0 ? '#0284c7' : item.profit >= 0 ? '#059669' : '#e11d48'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </CardBody>
              </Card>

              <Card>
                <CardHeader title={t('whatif.breakdown')} />
                <CardBody className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                        <tr>
                          <th className="text-left py-2.5 px-4">{t('whatif.scenarioCol')}</th>
                          <th className="text-right py-2.5 px-3">{t('whatif.costCol')}</th>
                          <th className="text-right py-2.5 px-3">{t('whatif.revenueCol')}</th>
                          <th className="text-right py-2.5 px-3">{t('whatif.profitCol')}</th>
                          <th className="text-right py-2.5 px-4">ROI</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr className="bg-sky-50/50">
                          <td className="py-2.5 px-4 font-semibold text-slate-900">{result.base.label}</td>
                          <td className="text-right py-2.5 px-3 tabular-nums">{fmtINR(result.base.total_cost)}</td>
                          <td className="text-right py-2.5 px-3 tabular-nums">{fmtINR(result.base.revenue)}</td>
                          <td className="text-right py-2.5 px-3 font-bold tabular-nums text-sky-700">{fmtINR(result.base.profit)}</td>
                          <td className="text-right py-2.5 px-4"><Badge color="blue">{result.base.roi}%</Badge></td>
                        </tr>
                        {result.scenarios.map((s, i) => (
                          <tr key={i} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-medium text-slate-800">{s.label}</td>
                            <td className="text-right py-2.5 px-3 tabular-nums">{fmtINR(s.total_cost)}</td>
                            <td className="text-right py-2.5 px-3 tabular-nums">{fmtINR(s.revenue)}</td>
                            <td className={`text-right py-2.5 px-3 font-bold tabular-nums ${s.profit >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                              {fmtINR(s.profit)}
                            </td>
                            <td className="text-right py-2.5 px-4">
                              <Badge color={s.roi >= 0 ? 'emerald' : 'red'}>{s.roi}%</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardBody>
              </Card>

              <Card>
                <CardHeader title={t('whatif.saveSet')} subtitle={t('whatif.saveSetSub')} />
                <CardBody>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex-1">
                      <Input
                        value={saveName}
                        onChange={(e) => setSaveName(e.target.value)}
                        placeholder={t('whatif.savePlaceholder')}
                      />
                    </div>
                    <Button type="button" variant="outline" onClick={handleSaveScenario} disabled={saving}>
                      <Icons.Save className="w-4 h-4" />
                      {saving ? t('profit.saving') : t('whatif.saveBtn')}
                    </Button>
                  </div>
                </CardBody>
              </Card>
            </>
          ) : (
            <Card>
              <CardBody>
                <EmptyState
                  message={t('whatif.empty')}
                  icon={<Icons.WhatIf className="w-5 h-5" />}
                />
              </CardBody>
            </Card>
          )}
        </div>
      </div>

      {/* Saved Scenarios List */}
      <Card>
        <CardHeader title={t('whatif.savedTitle')} subtitle={t('whatif.savedSub')} />
        <CardBody>
          {savedScenarios.length === 0 ? (
            <p className="text-xs text-slate-500">{t('whatif.noSaved')}</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {savedScenarios.map((item) => (
                <div key={item.id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-slate-900 truncate">{item.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {item.config.scenarios.length} {t('whatif.scenariosWord')} · {t('whatif.baseWord')} {fmtINR(item.result.base.profit)}
                    </p>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <Button size="sm" variant="outline" onClick={() => handleLoadSaved(item)}>{t('whatif.loadBtn')}</Button>
                    <Button size="sm" variant="ghost" onClick={() => handleDeleteSaved(item.id)}>
                      <Icons.Trash className="w-3.5 h-3.5 text-rose-600" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
