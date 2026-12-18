import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  PageHeader, Card, CardHeader, CardBody, Select, Button, Spinner,
  EmptyState, StatCard, Badge, downloadBlob,
} from '../components/ui'
import { Icons } from '../components/ui/Icons'
import { cropAPI, marketAPI, analyticsAPI, forecastAPI, exportAPI } from '../api/endpoints'
import { extractApiError } from '../api/axios'
import { useToast } from '../context/ToastContext'
import { useEntityTranslation } from '../i18n/entities'
import {
  ComposedChart, Line, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceLine,
} from 'recharts'

export default function Forecast() {
  const [searchParams] = useSearchParams()
  const { t, i18n } = useTranslation()
  const { tCrop, tMarket, tDomain, tDynamic } = useEntityTranslation()
  const navigate = useNavigate()
  const toast = useToast()

  const [crops, setCrops] = useState([])
  const [markets, setMarkets] = useState([])
  const [selectedCrop, setSelectedCrop] = useState(searchParams.get('crop_id') || '')
  const [selectedMarket, setSelectedMarket] = useState(searchParams.get('market_id') || '')
  const [horizon, setHorizon] = useState(30)
  const [forceRetrain, setForceRetrain] = useState(false)

  const [historical, setHistorical] = useState([])
  const [forecast, setForecast] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const loadHistory = useCallback(() => {
    forecastAPI.history(8)
      .then((res) => setHistory(res.data))
      .catch(() => {})
  }, [])

  useEffect(() => {
    Promise.all([cropAPI.list(), marketAPI.list()])
      .then(([c, m]) => {
        setCrops(c.data)
        setMarkets(m.data)
        if (!searchParams.get('crop_id') && c.data.length > 0) setSelectedCrop(String(c.data[0].id))
        if (!searchParams.get('market_id') && m.data.length > 0) setSelectedMarket(String(m.data[0].id))
      })
    loadHistory()
  }, [loadHistory]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleForecast = async () => {
    if (!selectedCrop || !selectedMarket) return
    setLoading(true)
    setError('')

    try {
      const [histRes, fcRes] = await Promise.all([
        analyticsAPI.trend({ crop_id: selectedCrop, market_id: selectedMarket, date_range: '3m' }),
        forecastAPI.create({
          crop_id: parseInt(selectedCrop, 10),
          market_id: parseInt(selectedMarket, 10),
          horizon_days: horizon,
          force_retrain: forceRetrain,
        }),
      ])
      setHistorical(histRes.data)
      setForecast(fcRes.data)
      setForceRetrain(false)
      loadHistory()
      toast.success(`Forecast generated for ${tCrop(fcRes.data.crop_name) || 'selected crop'}`)
    } catch (err) {
      const msg = extractApiError(err, 'Forecast failed. Ensure enough price records exist.')
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  const loadCachedForecast = async (item) => {
    setLoading(true)
    setError('')
    setSelectedCrop(String(item.crop_id))
    setSelectedMarket(String(item.market_id))
    setHorizon(item.horizon_days)
    try {
      const [histRes, fcRes] = await Promise.all([
        analyticsAPI.trend({ crop_id: item.crop_id, market_id: item.market_id, date_range: '3m' }),
        forecastAPI.get(item.id),
      ])
      setHistorical(histRes.data)
      setForecast(fcRes.data)
    } catch {
      setError('Failed to load cached forecast')
    } finally {
      setLoading(false)
    }
  }

  // Seamlessly bridge last historical point to first forecast point so there's no line gap
  const chartData = []
  if (historical.length > 0) {
    historical.forEach((h, idx) => {
      const isLast = idx === historical.length - 1
      chartData.push({
        date: h.date,
        historical: h.price,
        forecast: isLast && forecast?.forecast?.length ? h.price : null,
        band: null,
      })
    })
  }
  if (forecast?.forecast?.length) {
    forecast.forecast.forEach((f) => {
      chartData.push({
        date: f.date,
        historical: null,
        forecast: f.price,
        band: f.ci_lower != null && f.ci_upper != null ? [f.ci_lower, f.ci_upper] : null,
      })
    })
  }

  const fmtINR = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
  const forecastStartDate = forecast?.forecast?.[0]?.date
  const avgPredicted = forecast?.forecast?.length
    ? forecast.forecast.reduce((a, b) => a + b.price, 0) / forecast.forecast.length
    : 0

  const sendToProfitPlanner = () => {
    navigate('/profit-planner', {
      state: {
        crop_id: forecast.crop_id,
        market_id: forecast.market_id,
        horizon_days: forecast.horizon_days,
        price_source: 'forecast',
      },
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('forecast.title')}
        subtitle={t('forecast.subtitle')}
      >
        {forecast && (
          <Button size="sm" onClick={sendToProfitPlanner}>
            <Icons.Profit className="w-4 h-4" />
            {t('forecast.useInProfit')}
          </Button>
        )}
      </PageHeader>

      {/* Controls */}
      <Card>
        <CardBody>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Select label={t('forecast.crop')} value={selectedCrop} onChange={(e) => setSelectedCrop(e.target.value)}>
              {crops.map((c) => <option key={c.id} value={c.id}>{tCrop(c.name)}</option>)}
            </Select>
            <Select label={t('forecast.market')} value={selectedMarket} onChange={(e) => setSelectedMarket(e.target.value)}>
              {markets.map((m) => <option key={m.id} value={m.id}>{tMarket(m.name)} ({tMarket(m.district)})</option>)}
            </Select>
            <Select label={t('forecast.horizon')} value={horizon} onChange={(e) => setHorizon(parseInt(e.target.value, 10))}>
              <option value={7}>7 {t('forecast.daysUnit')}</option>
              <option value={14}>14 {t('forecast.daysUnit')}</option>
              <option value={30}>30 {t('forecast.daysUnit')}</option>
              <option value={60}>60 {t('forecast.daysUnit')}</option>
              <option value={90}>90 {t('forecast.daysUnit')}</option>
            </Select>
            <div className="flex flex-col justify-end gap-2">
              <Button onClick={handleForecast} disabled={loading} className="w-full">
                <Icons.Forecast className="w-4 h-4" />
                {loading ? t('forecast.training') : t('forecast.generate')}
              </Button>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between flex-wrap gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={forceRetrain}
                onChange={(e) => setForceRetrain(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              {t('forecast.forceRetrain')}
            </label>
            <span className="text-[11px] text-slate-400">
              {t('forecast.modelsNote')}
            </span>
          </div>
        </CardBody>
      </Card>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>
      )}

      {loading ? (
        <Card><CardBody><div className="flex justify-center py-16"><Spinner size="lg" /></div></CardBody></Card>
      ) : forecast ? (
        <div className="space-y-6">
          {/* Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label={t('forecast.avgPredicted')}
              value={`${fmtINR(avgPredicted)}/${tDomain('unit', 'qtl')}`}
              icon={<Icons.Forecast className="w-5 h-5" />}
              color="amber"
              trend={`${forecast.horizon_days}-${t('forecast.dayProjection')}`}
            />
            <StatCard
              label={t('forecast.mape')}
              value={`${forecast.metrics.mape}%`}
              icon={<Icons.Trend className="w-5 h-5" />}
              color="emerald"
              trend={t('forecast.lowerBetter')}
            />
            <StatCard
              label={t('forecast.mae')}
              value={fmtINR(forecast.metrics.mae)}
              icon={<Icons.Database className="w-5 h-5" />}
              color="blue"
              trend={t('forecast.maeSub')}
            />
            <StatCard
              label={t('forecast.r2')}
              value={forecast.metrics.r2}
              icon={<Icons.Sparkles className="w-5 h-5" />}
              color="slate"
              trend={`RMSE ${fmtINR(forecast.metrics.rmse)}`}
            />
          </div>

          {/* Chart */}
          <Card>
            <CardHeader
              title={`${tCrop(forecast.crop_name) || t('forecast.crop')} — ${tMarket(forecast.market_name) || t('forecast.market')} ${t('dash.forecastBtn')}`}
              subtitle={t('forecast.chartSub')}
              action={
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      const lang = i18n.language || 'en'
                      try {
                        const res = await exportAPI.reportPDF(forecast.crop_id, forecast.market_id, lang, {
                          include_forecast: true,
                          horizon_days: forecast.horizon_days,
                        })
                        downloadBlob(res.data, `krishiprice_forecast_report_${lang}.pdf`)
                      } catch (err) {
                        toast.error(extractApiError(err, 'Failed to download PDF report'))
                      }
                    }}
                  >
                    <Icons.Download className="w-3.5 h-3.5" />
                    {t('analysis.pdfReport')}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      const lang = i18n.language || 'en'
                      try {
                        const res = await exportAPI.pricesCSV({
                          crop_id: forecast.crop_id,
                          market_id: forecast.market_id,
                          lang,
                        })
                        downloadBlob(res.data, `krishiprice_prices_${lang}.csv`)
                      } catch (err) {
                        toast.error(extractApiError(err, 'Failed to download CSV export'))
                      }
                    }}
                  >
                    <Icons.Download className="w-3.5 h-3.5" />
                    CSV
                  </Button>
                </div>
              }
            />
            <CardBody>
              <ResponsiveContainer width="100%" height={390}>
                <ComposedChart data={chartData} margin={{ top: 22, right: 16, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#64748b' }} minTickGap={24} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={['auto', 'auto']} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip
                    formatter={(v, name) => {
                      if (Array.isArray(v)) return [`${fmtINR(v[0])} – ${fmtINR(v[1])}`, t('forecast.bandCol')]
                      return v != null ? [fmtINR(v), name] : ['—', name]
                    }}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #064e3b',
                      backgroundColor: '#041d16',
                      color: '#f8fafc',
                      boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
                    }}
                    labelStyle={{ color: '#cbd5e1', fontSize: 11 }}
                  />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="band"
                    stroke="none"
                    fill="#f59e0b"
                    fillOpacity={0.18}
                    name={t('forecast.bandLegend')}
                  />
                  <Line type="monotone" dataKey="historical" stroke="#059669" strokeWidth={2.2} dot={false} name={t('forecast.historicalLine')} />
                  <Line type="monotone" dataKey="forecast" stroke="#d97706" strokeWidth={2.4} strokeDasharray="6 4" dot={false} name={t('forecast.forecastLine')} />
                  {forecastStartDate && (
                    <ReferenceLine
                      x={forecastStartDate}
                      stroke="#64748b"
                      strokeDasharray="3 3"
                      label={{ value: t('forecast.startLabel'), fontSize: 10, fill: '#475569', position: 'insideTopRight' }}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </CardBody>
          </Card>

          {/* Details + Daily Table */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader title={t('forecast.summaryTitle')} subtitle={`${t('forecast.trainedThrough')} ${forecast.trained_on}`} />
              <CardBody className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">{t('forecast.algorithm')}</span>
                  <Badge color="blue">{t('forecast.rfDesc')}</Badge>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">{t('forecast.firstDay')}</span>
                  <span className="font-semibold tabular-nums">{fmtINR(forecast.forecast[0]?.price)}/{tDomain('unit', 'qtl')}</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">{t('forecast.endHorizon')} ({forecast.horizon_days}d)</span>
                  <span className="font-semibold tabular-nums">{fmtINR(forecast.forecast[forecast.forecast.length - 1]?.price)}/{tDomain('unit', 'qtl')}</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">{t('forecast.horizonAvg')}</span>
                  <span className="font-bold text-emerald-700 tabular-nums">{fmtINR(avgPredicted)}/{tDomain('unit', 'qtl')}</span>
                </div>
                <div className="flex justify-between pb-1">
                  <span className="text-slate-500">{t('forecast.holdoutAcc')}</span>
                  <Badge color={forecast.metrics.mape < 5 ? 'emerald' : forecast.metrics.mape < 10 ? 'amber' : 'red'}>
                    {forecast.metrics.mape}% {t('forecast.errorWord')}
                  </Badge>
                </div>
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-start gap-2">
                  <Icons.Alert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{tDynamic(forecast.disclaimer)}</span>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('forecast.scheduleTitle')} subtitle={`${t('forecast.nextWord')} ${forecast.horizon_days} ${t('forecast.daysUnit')} ${t('forecast.rangeSub')}`} />
              <CardBody className="p-0">
                <div className="max-h-80 overflow-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="text-left py-2.5 px-4 font-semibold text-slate-600">{t('forecast.dateCol')}</th>
                        <th className="text-right py-2.5 px-4 font-semibold text-slate-600">{t('forecast.predictedCol')}</th>
                        <th className="text-right py-2.5 px-4 font-semibold text-slate-600">{t('forecast.bandCol')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {forecast.forecast.map((pt) => (
                        <tr key={pt.date} className="hover:bg-slate-50">
                          <td className="py-2 px-4 font-medium text-slate-700 tabular-nums">{pt.date}</td>
                          <td className="py-2 px-4 text-right font-bold text-slate-900 tabular-nums">{fmtINR(pt.price)}</td>
                          <td className="py-2 px-4 text-right text-slate-500 tabular-nums">
                            {pt.ci_lower != null ? `${fmtINR(pt.ci_lower)} – ${fmtINR(pt.ci_upper)}` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardBody>
            </Card>
          </div>
        </div>
      ) : (
        <Card>
          <CardBody>
            <EmptyState
              message={t('forecast.empty')}
              icon={<Icons.Forecast className="w-5 h-5" />}
            />
          </CardBody>
        </Card>
      )}

      {/* Recent Cached Forecasts */}
      {history.length > 0 && (
        <Card>
          <CardHeader title={t('forecast.recent')} subtitle={t('forecast.recentSub')} />
          <CardBody>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => loadCachedForecast(item)}
                  className="text-left p-3.5 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900">{tCrop(item.crop_name)}</span>
                    <Badge color="blue">{item.horizon_days}d</Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{tMarket(item.market_name)} {t('markets.apmcTag')}</p>
                  <div className="flex items-center justify-between mt-2 text-[11px] text-slate-400">
                    <span>MAPE: {item.metrics?.mape ?? '—'}%</span>
                    <span>{new Date(item.created_at).toLocaleDateString('en-IN')}</span>
                  </div>
                </button>
              ))}
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  )
}
