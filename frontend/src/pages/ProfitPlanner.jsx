import { useState, useEffect, useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  PageHeader, Card, CardHeader, CardBody, Select, Input, Button, Spinner,
  StatCard, Badge, EmptyState, CountUp, downloadBlob,
} from '../components/ui'
import { Icons } from '../components/ui/Icons'
import { cropAPI, marketAPI, profitAPI, exportAPI } from '../api/endpoints'
import { extractApiError } from '../api/axios'
import { useToast } from '../context/ToastContext'
import { useEntityTranslation } from '../i18n/entities'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'

const COST_FIELDS = [
  { key: 'seed', tKey: 'profit.seed', color: '#059669' },
  { key: 'fertilizer', tKey: 'profit.fertilizer', color: '#0284c7' },
  { key: 'pesticide', tKey: 'profit.pesticide', color: '#8b5cf6' },
  { key: 'labour', tKey: 'profit.labour', color: '#f59e0b' },
  { key: 'irrigation', tKey: 'profit.irrigation', color: '#06b6d4' },
  { key: 'machinery', tKey: 'profit.machinery', color: '#ec4899' },
  { key: 'transportation', tKey: 'profit.transport', color: '#6366f1' },
  { key: 'miscellaneous', tKey: 'profit.misc', color: '#64748b' },
]

export default function ProfitPlanner() {
  const { t, i18n } = useTranslation()
  const { tCrop, tMarket, tDomain } = useEntityTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const incoming = location.state || {}

  const [crops, setCrops] = useState([])
  const [markets, setMarkets] = useState([])
  const [savedPlans, setSavedPlans] = useState([])
  const [planName, setPlanName] = useState('')
  const [savingPlan, setSavingPlan] = useState(false)

  const [form, setForm] = useState({
    crop_id: incoming.crop_id ? String(incoming.crop_id) : '',
    market_id: incoming.market_id ? String(incoming.market_id) : '',
    area: '2.5',
    expected_production: '2000',
    production_unit: 'kg',
    seed: '5000',
    fertilizer: '8000',
    pesticide: '3000',
    labour: '15000',
    irrigation: '2500',
    machinery: '4000',
    transportation: '2000',
    miscellaneous: '1500',
    selling_price: '60',
    price_source: incoming.price_source || 'manual',
    horizon_days: incoming.horizon_days || 30,
  })

  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [error, setError] = useState('')

  const loadPlans = useCallback(() => {
    profitAPI.listPlans()
      .then((res) => setSavedPlans(res.data))
      .catch(() => {})
  }, [])

  useEffect(() => {
    Promise.all([cropAPI.list(), marketAPI.list()]).then(([c, m]) => {
      setCrops(c.data)
      setMarkets(m.data)
      setForm((f) => ({
        ...f,
        crop_id: f.crop_id || (c.data[0] ? String(c.data[0].id) : ''),
        market_id: f.market_id || (m.data[0] ? String(m.data[0].id) : ''),
      }))
    })
    loadPlans()
  }, [loadPlans])

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => {
      const next = { ...prev, [name]: value }
      if (name === 'price_source' && value === 'forecast' && !prev.market_id && markets[0]) {
        next.market_id = String(markets[0].id)
      }
      return next
    })
  }

  const buildPayload = () => ({
    crop_id: parseInt(form.crop_id, 10),
    market_id: form.market_id ? parseInt(form.market_id, 10) : null,
    area: form.area ? parseFloat(form.area) : null,
    area_unit: 'acre',
    expected_production: parseFloat(form.expected_production),
    production_unit: form.production_unit,
    costs: {
      seed: parseFloat(form.seed) || 0,
      fertilizer: parseFloat(form.fertilizer) || 0,
      pesticide: parseFloat(form.pesticide) || 0,
      labour: parseFloat(form.labour) || 0,
      irrigation: parseFloat(form.irrigation) || 0,
      machinery: parseFloat(form.machinery) || 0,
      transportation: parseFloat(form.transportation) || 0,
      miscellaneous: parseFloat(form.miscellaneous) || 0,
    },
    selling_price: form.price_source === 'manual' ? parseFloat(form.selling_price) || 0 : 0,
    price_source: form.price_source,
    horizon_days: parseInt(form.horizon_days, 10) || 30,
  })

  const handleCalculate = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await profitAPI.calculate(buildPayload())
      setResult(res.data)
    } catch (err) {
      const msg = extractApiError(err, 'Calculation failed')
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  const handleSavePlan = async () => {
    if (!planName.trim()) {
      toast.error('Enter a plan name first')
      return
    }
    setSavingPlan(true)
    try {
      await profitAPI.savePlan({ ...buildPayload(), name: planName.trim() })
      setPlanName('')
      loadPlans()
      toast.success('Farm profit plan saved')
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save plan'))
    } finally {
      setSavingPlan(false)
    }
  }

  const handleLoadPlan = (plan) => {
    setForm({
      crop_id: String(plan.crop_id),
      market_id: plan.market_id ? String(plan.market_id) : '',
      area: plan.area != null ? String(plan.area) : '',
      expected_production: String(plan.expected_production),
      production_unit: plan.production_unit,
      seed: String(plan.costs.seed),
      fertilizer: String(plan.costs.fertilizer),
      pesticide: String(plan.costs.pesticide),
      labour: String(plan.costs.labour),
      irrigation: String(plan.costs.irrigation),
      machinery: String(plan.costs.machinery),
      transportation: String(plan.costs.transportation),
      miscellaneous: String(plan.costs.miscellaneous),
      selling_price: String(plan.selling_price),
      price_source: plan.price_source || 'manual',
      horizon_days: 30,
    })
    setResult(plan.result)
    toast.info(`Loaded "${plan.name}"`)
  }

  const handleDeletePlan = async (id) => {
    try {
      await profitAPI.deletePlan(id)
      loadPlans()
      toast.success('Saved plan deleted')
    } catch {
      toast.error('Failed to delete plan')
    }
  }

  const sendToWhatIf = () => {
    if (!result) return
    navigate('/what-if', {
      state: {
        base: {
          seed: form.seed || '0',
          fertilizer: form.fertilizer || '0',
          pesticide: form.pesticide || '0',
          labour: form.labour || '0',
          irrigation: form.irrigation || '0',
          machinery: form.machinery || '0',
          transportation: form.transportation || '0',
          miscellaneous: form.miscellaneous || '0',
          production: String(result.expected_production),
          price: String(result.selling_price),
        },
      },
    })
  }

  const handleDownloadProfitPDF = async () => {
    if (!result) return
    const lang = i18n.language || 'en'
    setExportingPdf(true)
    try {
      const res = await exportAPI.profitReportPDF(buildPayload(), lang)
      downloadBlob(res.data, `krishiprice_profit_plan_${lang}.pdf`)
      toast.success('Export downloaded')
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to download PDF report'))
    } finally {
      setExportingPdf(false)
    }
  }

  const fmtINR = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

  const costChartData = COST_FIELDS.map((f) => ({
    name: t(f.tKey),
    amount: parseFloat(form[f.key]) || 0,
    color: f.color,
  })).filter((item) => item.amount > 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('profit.title')}
        subtitle={t('profit.subtitle')}
      >
        {result && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={handleDownloadProfitPDF} disabled={exportingPdf}>
              <Icons.Download className="w-4 h-4" />
              {exportingPdf ? '...' : t('analysis.pdfReport')}
            </Button>
            <Button variant="outline" size="sm" onClick={sendToWhatIf}>
              <Icons.WhatIf className="w-4 h-4" />
              {t('profit.testWhatIf')}
            </Button>
          </div>
        )}
      </PageHeader>

      <form onSubmit={handleCalculate}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Form Inputs */}
          <div className="lg:col-span-6 space-y-6">
            <Card>
              <CardHeader title={t('profit.step1')} />
              <CardBody>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select label={t('forecast.crop')} name="crop_id" value={form.crop_id} onChange={handleChange} required>
                    {crops.map((c) => <option key={c.id} value={c.id}>{tCrop(c.name)}</option>)}
                  </Select>
                  <Input
                    label={t('profit.area')}
                    name="area"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={form.area}
                    onChange={handleChange}
                    placeholder="e.g. 2.5"
                  />
                  <Input
                    label={`${t('profit.production')} (${tDomain('unit', form.production_unit)})`}
                    name="expected_production"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={form.expected_production}
                    onChange={handleChange}
                    required
                  />
                  <Select label={t('profit.unit')} name="production_unit" value={form.production_unit} onChange={handleChange}>
                    <option value="kg">{t('profit.unitKg')}</option>
                    <option value="quintal">{t('profit.unitQtl')}</option>
                  </Select>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('profit.step2')} subtitle={t('profit.step2Sub')} />
              <CardBody>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {COST_FIELDS.map((cf) => (
                    <Input
                      key={cf.key}
                      label={t(cf.tKey)}
                      name={cf.key}
                      type="number"
                      min="0"
                      step="1"
                      value={form[cf.key]}
                      onChange={handleChange}
                    />
                  ))}
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('profit.step3')} />
              <CardBody className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select label={t('profit.priceSource')} name="price_source" value={form.price_source} onChange={handleChange}>
                    <option value="manual">{t('profit.sourceManual')}</option>
                    <option value="latest">{t('profit.sourceLatest')}</option>
                    <option value="average">{t('profit.sourceAverage')}</option>
                    <option value="forecast">{t('profit.sourceForecast')}</option>
                  </Select>

                  {form.price_source !== 'manual' ? (
                    <Select label={t('profit.targetMarket')} name="market_id" value={form.market_id} onChange={handleChange}>
                      {form.price_source !== 'forecast' && <option value="">{t('analysis.allMarkets')}</option>}
                      {markets.map((m) => <option key={m.id} value={m.id}>{tMarket(m.name)}</option>)}
                    </Select>
                  ) : (
                    <Input
                      label={`${t('profit.sellingPrice')} (₹/${tDomain('unit', form.production_unit)})`}
                      name="selling_price"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={form.selling_price}
                      onChange={handleChange}
                      required
                    />
                  )}
                </div>

                {form.price_source === 'forecast' && (
                  <Select label={t('profit.forecastHorizon')} name="horizon_days" value={form.horizon_days} onChange={handleChange}>
                    <option value={7}>7-{t('profit.dayAvgProj')}</option>
                    <option value={14}>14-{t('profit.dayAvgProj')}</option>
                    <option value={30}>30-{t('profit.dayAvgProj')}</option>
                    <option value={60}>60-{t('profit.dayAvgProj')}</option>
                    <option value={90}>90-{t('profit.dayAvgProj')}</option>
                  </Select>
                )}

                <Button type="submit" size="lg" className="w-full" disabled={loading}>
                  <Icons.Profit className="w-4 h-4" />
                  {loading ? t('profit.calculating') : t('profit.calculate')}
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
                <div className="grid grid-cols-2 gap-4">
                  <StatCard label={t('profit.totalCost')} value={<CountUp value={result.total_cost} prefix="₹" />} icon={<Icons.Database className="w-5 h-5" />} color="red" />
                  <StatCard label={t('profit.revenue')} value={<CountUp value={result.revenue} prefix="₹" />} icon={<Icons.Trend className="w-5 h-5" />} color="blue" />
                  <StatCard
                    label={t('profit.netProfit')}
                    value={<CountUp value={result.profit} prefix="₹" />}
                    icon={result.profit >= 0 ? <Icons.ArrowUpRight className="w-5 h-5" /> : <Icons.ArrowDownRight className="w-5 h-5" />}
                    color={result.profit >= 0 ? 'emerald' : 'red'}
                    trend={result.profit_per_acre != null ? `${fmtINR(result.profit_per_acre)} / ${t('profit.perAcre')}` : undefined}
                  />
                  <StatCard
                    label={t('profit.roi')}
                    value={<CountUp value={result.roi} suffix="%" decimals={1} />}
                    icon={<Icons.Sparkles className="w-5 h-5" />}
                    color={result.roi >= 0 ? 'emerald' : 'red'}
                    trend={`${t('profit.sourcePrefix')} ${result.price_source}`}
                  />
                </div>

                <Card>
                  <CardHeader
                    title={t('profit.summary')}
                    subtitle={`${tCrop(result.crop_name) || t('forecast.crop')} · ${tMarket(result.market_name) || t('analysis.allMarkets')}`}
                  />
                  <CardBody className="space-y-3 text-sm">
                    <div className="flex justify-between border-b border-slate-100 pb-2">
                      <span className="text-slate-500">{t('profit.appliedPrice')}</span>
                      <span className="font-semibold tabular-nums">{fmtINR(result.selling_price)} / {tDomain('unit', result.production_unit)}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 pb-2">
                      <span className="text-slate-500">{t('profit.breakEven')}</span>
                      <span className="font-bold text-amber-700 tabular-nums">{fmtINR(result.break_even_price)} / {tDomain('unit', result.production_unit)}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 pb-2">
                      <span className="text-slate-500">{t('profit.costPerKg')}</span>
                      <span className="font-medium tabular-nums">{fmtINR(result.cost_per_kg)} / {tDomain('unit', 'kg')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{t('profit.marginSafety')}</span>
                      <Badge color={result.selling_price > result.break_even_price ? 'emerald' : 'red'}>
                        {result.selling_price > result.break_even_price ? t('profit.profitable') : t('profit.belowBreakEven')}
                      </Badge>
                    </div>
                    {result.selling_price > 0 && (
                      <div className="pt-2">
                        <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                          <span>{t('profit.breakEvenCov')}</span>
                          <span className="font-semibold text-slate-700 tabular-nums">
                            {Math.round((result.selling_price / Math.max(result.break_even_price, 0.01)) * 100)}% {t('profit.ofCost')}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              result.profit >= 0 ? 'bg-emerald-600' : 'bg-rose-500'
                            }`}
                            style={{
                              width: `${Math.min(100, Math.round((result.revenue / Math.max(result.revenue + result.total_cost, 1)) * 140))}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </CardBody>
                </Card>

                {costChartData.length > 0 && (
                  <Card>
                    <CardHeader title={t('profit.costAlloc')} subtitle={t('profit.costAllocSub')} />
                    <CardBody className="space-y-4">
                      <div className="h-3 rounded-full overflow-hidden flex bg-slate-100">
                        {costChartData.map((entry, idx) => (
                          <div
                            key={idx}
                            title={`${entry.name}: ${fmtINR(entry.amount)}`}
                            style={{
                              width: `${(entry.amount / Math.max(result.total_cost, 1)) * 100}%`,
                              backgroundColor: entry.color,
                            }}
                            className="h-full transition-all duration-500"
                          />
                        ))}
                      </div>
                      <ResponsiveContainer width="100%" height={210}>
                        <BarChart data={costChartData}>
                          <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                          <Tooltip
                            formatter={(v) => [fmtINR(v), t('profit.expense')]}
                            contentStyle={{
                              borderRadius: '12px',
                              border: '1px solid #064e3b',
                              backgroundColor: '#041d16',
                              color: '#f8fafc',
                            }}
                            itemStyle={{ color: '#6ee7b7', fontWeight: 600 }}
                            labelStyle={{ color: '#cbd5e1', fontSize: 11 }}
                          />
                          <Bar dataKey="amount" radius={[6, 6, 0, 0]} animationDuration={550}>
                            {costChartData.map((entry, idx) => (
                              <Cell key={idx} fill={entry.color} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </CardBody>
                  </Card>
                )}

                {/* Save Plan Box */}
                <Card>
                  <CardHeader title={t('profit.saveCard')} subtitle={t('profit.saveCardSub')} />
                  <CardBody>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="flex-1">
                        <Input
                          value={planName}
                          onChange={(e) => setPlanName(e.target.value)}
                          placeholder={t('profit.planPlaceholder')}
                        />
                      </div>
                      <Button type="button" variant="outline" onClick={handleSavePlan} disabled={savingPlan}>
                        <Icons.Save className="w-4 h-4" />
                        {savingPlan ? t('profit.saving') : t('profit.saveBtn')}
                      </Button>
                    </div>
                  </CardBody>
                </Card>
              </>
            ) : (
              <Card>
                <CardBody>
                  <EmptyState
                    message={t('profit.empty')}
                    icon={<Icons.Profit className="w-5 h-5" />}
                  />
                </CardBody>
              </Card>
            )}
          </div>
        </div>
      </form>

      {/* Saved Farm Plans */}
      <Card>
        <CardHeader title={t('profit.savedTitle')} subtitle={t('profit.savedSub')} />
        <CardBody>
          {savedPlans.length === 0 ? (
            <p className="text-xs text-slate-500">{t('profit.noSaved')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                    <th className="text-left py-2.5 px-3">{t('profit.planNameCol')}</th>
                    <th className="text-left py-2.5 px-3">{t('profit.cropMarketCol')}</th>
                    <th className="text-right py-2.5 px-3">{t('profit.totalCost')}</th>
                    <th className="text-right py-2.5 px-3">{t('profit.netProfit')}</th>
                    <th className="text-right py-2.5 px-3">ROI</th>
                    <th className="text-right py-2.5 px-3">{t('profit.actionsCol')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {savedPlans.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-medium text-slate-900">{p.name}</td>
                      <td className="py-2.5 px-3 text-slate-600 text-xs">
                        {tCrop(p.crop_name)} · {p.market_name ? tMarket(p.market_name) : t('analysis.allMarkets')}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{fmtINR(p.result.total_cost)}</td>
                      <td className={`py-2.5 px-3 text-right font-bold tabular-nums ${p.result.profit >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {fmtINR(p.result.profit)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <Badge color={p.result.roi >= 0 ? 'emerald' : 'red'}>{p.result.roi}%</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <Button type="button" size="sm" variant="outline" onClick={() => handleLoadPlan(p)}>
                            {t('profit.loadBtn')}
                          </Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => handleDeletePlan(p.id)}>
                            <Icons.Trash className="w-3.5 h-3.5 text-rose-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
