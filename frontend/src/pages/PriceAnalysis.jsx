import { useState, useEffect, useCallback } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  PageHeader, Card, CardHeader, CardBody, Select, Button, Skeleton,
  ErrorState, EmptyState, StatCard, downloadBlob,
} from '../components/ui'
import { Icons } from '../components/ui/Icons'
import { cropAPI, marketAPI, analyticsAPI, exportAPI } from '../api/endpoints'
import { useToast } from '../context/ToastContext'
import { useEntityTranslation } from '../i18n/entities'
import {
  ComposedChart, Area, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
} from 'recharts'

const DARK_TOOLTIP = {
  borderRadius: '12px',
  border: '1px solid #064e3b',
  backgroundColor: '#041d16',
  color: '#f8fafc',
  boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
}

export default function PriceAnalysis() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { t, i18n } = useTranslation()
  const { tCrop, tMarket, tDomain, tDynamic, formatMonthShort } = useEntityTranslation()
  const toast = useToast()

  const [crops, setCrops] = useState([])
  const [markets, setMarkets] = useState([])
  const [selectedCrop, setSelectedCrop] = useState(searchParams.get('crop_id') || '')
  const [selectedMarket, setSelectedMarket] = useState(searchParams.get('market_id') || '')
  const [dateRange, setDateRange] = useState('3m')
  const [showArrivals, setShowArrivals] = useState(false)

  const [stats, setStats] = useState(null)
  const [trend, setTrend] = useState([])
  const [comparison, setComparison] = useState([])
  const [seasonal, setSeasonal] = useState([])
  const [insights, setInsights] = useState([])
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([cropAPI.list(), marketAPI.list()])
      .then(([c, m]) => {
        setCrops(c.data)
        setMarkets(m.data)
        if (!searchParams.get('crop_id') && c.data.length > 0) {
          setSelectedCrop(String(c.data[0].id))
        }
      })
      .catch(() => setError('Failed to load crops and markets'))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const updateFilter = (key, val) => {
    const next = new URLSearchParams(searchParams)
    if (val) next.set(key, val)
    else next.delete(key)
    setSearchParams(next, { replace: true })
  }

  const fetchData = useCallback(async () => {
    if (!selectedCrop) return
    setLoading(true)
    setError('')
    try {
      const commonParams = {
        crop_id: selectedCrop,
        date_range: dateRange,
        ...(selectedMarket ? { market_id: selectedMarket } : {}),
      }

      const [statsRes, trendRes, compRes, seasonRes, insightRes] = await Promise.allSettled([
        analyticsAPI.stats(commonParams),
        analyticsAPI.trend(commonParams),
        analyticsAPI.marketComparison({ crop_id: selectedCrop, date_range: dateRange }),
        analyticsAPI.seasonal({
          crop_id: selectedCrop,
          ...(selectedMarket ? { market_id: selectedMarket } : {}),
          date_range: '1y',
        }),
        analyticsAPI.insights({
          crop_id: selectedCrop,
          ...(selectedMarket ? { market_id: selectedMarket } : {}),
        }),
      ])

      setStats(statsRes.status === 'fulfilled' ? statsRes.value.data : null)
      setTrend(trendRes.status === 'fulfilled' ? trendRes.value.data : [])
      setComparison(compRes.status === 'fulfilled' ? compRes.value.data : [])
      setSeasonal(seasonRes.status === 'fulfilled' ? seasonRes.value.data : [])
      setInsights(insightRes.status === 'fulfilled' ? insightRes.value.data : [])
    } catch {
      setError('Failed to load analytics data')
    } finally {
      setLoading(false)
    }
  }, [selectedCrop, selectedMarket, dateRange])

  useEffect(() => {
    if (selectedCrop) fetchData()
  }, [selectedCrop, selectedMarket, dateRange, fetchData])

  const handleExport = async (kind) => {
    if (!selectedCrop) return
    const lang = i18n.language || 'en'
    setExporting(kind)
    try {
      if (kind === 'pdf') {
        const res = await exportAPI.reportPDF(selectedCrop, selectedMarket || undefined, lang)
        downloadBlob(res.data, `krishiprice_analysis_report_${lang}.pdf`)
      } else if (kind === 'csv') {
        const res = await exportAPI.pricesCSV({
          crop_id: selectedCrop,
          ...(selectedMarket ? { market_id: selectedMarket } : {}),
          lang,
        })
        downloadBlob(res.data, `krishiprice_prices_${lang}.csv`)
      } else {
        const res = await exportAPI.analyticsCSV(selectedCrop, lang)
        downloadBlob(res.data, `krishiprice_market_comparison_${lang}.csv`)
      }
      toast.success('Export downloaded')
    } catch {
      toast.error('Failed to generate export')
    } finally {
      setExporting('')
    }
  }

  const fmtINR = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

  const trendChartData = trend.map((pt) => ({
    ...pt,
    spread: pt.min_price != null && pt.max_price != null ? [pt.min_price, pt.max_price] : null,
  }))
  const comparisonChartData = comparison.map((c) => ({
    ...c,
    marketLabel: tMarket(c.market),
  }))
  const seasonalChartData = seasonal.map((s) => ({
    ...s,
    monthLabel: formatMonthShort(s.month_name),
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('analysis.title')}
        subtitle={t('analysis.subtitle')}
      >
        <Button variant="outline" size="sm" onClick={() => handleExport('csv')} disabled={!!exporting || !selectedCrop}>
          <Icons.Download className="w-4 h-4" />
          {exporting === 'csv' ? '...' : t('analysis.pricesCsv')}
        </Button>
        <Button variant="outline" size="sm" onClick={() => handleExport('pdf')} disabled={!!exporting || !selectedCrop}>
          <Icons.Download className="w-4 h-4" />
          {exporting === 'pdf' ? '...' : t('analysis.pdfReport')}
        </Button>
        {selectedCrop && (
          <Link to={`/forecast?crop_id=${selectedCrop}${selectedMarket ? `&market_id=${selectedMarket}` : ''}`}>
            <Button size="sm">
              <Icons.Forecast className="w-4 h-4" />
              {t('analysis.forecastCrop')}
            </Button>
          </Link>
        )}
      </PageHeader>

      {/* Filters */}
      <Card>
        <CardBody>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Select
              label={t('analysis.crop')}
              value={selectedCrop}
              onChange={(e) => {
                setSelectedCrop(e.target.value)
                updateFilter('crop_id', e.target.value)
              }}
            >
              {crops.map((c) => {
                const sub = c.season
                  ? tDomain('season', c.season)
                  : c.category
                  ? tDomain('category', c.category)
                  : t('forecast.crop')
                return (
                  <option key={c.id} value={c.id}>
                    {tCrop(c.name)} ({sub})
                  </option>
                )
              })}
            </Select>
            <Select
              label={t('analysis.market')}
              value={selectedMarket}
              onChange={(e) => {
                setSelectedMarket(e.target.value)
                updateFilter('market_id', e.target.value)
              }}
            >
              <option value="">{t('analysis.allMarkets')}</option>
              {markets.map((m) => (
                <option key={m.id} value={m.id}>
                  {tMarket(m.name)} ({tMarket(m.district)})
                </option>
              ))}
            </Select>
            <Select label={t('analysis.horizon')} value={dateRange} onChange={(e) => setDateRange(e.target.value)}>
              <option value="7d">{t('range.7d')}</option>
              <option value="30d">{t('range.30d')}</option>
              <option value="3m">{t('range.3m')}</option>
              <option value="6m">{t('range.6m')}</option>
              <option value="1y">{t('range.1y')}</option>
              <option value="2y">{t('range.2y')}</option>
              <option value="5y">{t('range.5y')}</option>
              <option value="all">{t('range.all')}</option>
            </Select>
          </div>
        </CardBody>
      </Card>

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-24" />)}
          </div>
          <Skeleton className="h-96" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={fetchData} />
      ) : (
        <div className="space-y-6">
          {/* Statistics Cards */}
          {stats && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
              <StatCard className="animate-fade-up stagger-1" label={t('analysis.avgModal')} value={fmtINR(stats.average_price)} icon={<Icons.Trend className="w-5 h-5" />} color="blue" />
              <StatCard className="animate-fade-up stagger-2" label={t('analysis.periodLow')} value={fmtINR(stats.min_price)} icon={<Icons.ArrowDownRight className="w-5 h-5" />} color="red" />
              <StatCard className="animate-fade-up stagger-3" label={t('analysis.periodHigh')} value={fmtINR(stats.max_price)} icon={<Icons.ArrowUpRight className="w-5 h-5" />} color="emerald" />
              <StatCard className="animate-fade-up stagger-4" label={t('analysis.latestRate')} value={fmtINR(stats.latest_price)} icon={<Icons.Profit className="w-5 h-5" />} color="amber" trend={stats.end_date} />
              <StatCard
                className="animate-fade-up stagger-5 col-span-2 sm:col-span-1"
                label={t('analysis.periodChange')}
                value={`${stats.price_change_pct > 0 ? '+' : ''}${stats.price_change_pct}%`}
                icon={stats.price_change_pct >= 0 ? <Icons.ArrowUpRight className="w-5 h-5" /> : <Icons.ArrowDownRight className="w-5 h-5" />}
                color={stats.price_change_pct >= 0 ? 'emerald' : 'red'}
                trend={`${stats.record_count.toLocaleString('en-IN')} ${t('analysis.recordsWord')}`}
              />
            </div>
          )}

          {/* Price Trend & Min-Max Corridor Chart */}
          <Card className="animate-fade-up stagger-2">
            <CardHeader
              title={showArrivals ? t('analysis.arrivalsTitle') : t('analysis.trendTitle')}
              subtitle={
                showArrivals
                  ? t('analysis.arrivalsSub')
                  : selectedMarket
                  ? t('analysis.corridorSubMarket')
                  : t('analysis.corridorSubAll')
              }
              action={
                <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setShowArrivals(false)}
                    className={`px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                      !showArrivals ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t('analysis.priceCorridorBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowArrivals(true)}
                    className={`px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                      showArrivals ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t('analysis.arrivalsBtn')}
                  </button>
                </div>
              }
            />
            <CardBody>
              {trendChartData.length > 0 ? (
                showArrivals ? (
                  <ResponsiveContainer width="100%" height={360}>
                    <BarChart data={trendChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={28} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip
                        formatter={(v) => [`${Number(v || 0).toLocaleString('en-IN')} ${tDomain('unit', 'qtl')}`, t('analysis.arrivalVol')]}
                        contentStyle={DARK_TOOLTIP}
                        itemStyle={{ color: '#93c5fd', fontWeight: 600 }}
                        labelStyle={{ color: '#cbd5e1', fontSize: 11 }}
                      />
                      <Bar dataKey="arrival_qty" fill="#0284c7" radius={[4, 4, 0, 0]} animationDuration={600} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height={360}>
                    <ComposedChart data={trendChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={28} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={['auto', 'auto']} tickFormatter={(v) => `₹${v}`} />
                      <Tooltip
                        formatter={(v, name) => {
                          if (Array.isArray(v)) return [`${fmtINR(v[0])} – ${fmtINR(v[1])}`, t('analysis.minMaxCorridor')]
                          return [fmtINR(v), name]
                        }}
                        labelFormatter={(lbl) => `${t('analysis.datePrefix')}: ${lbl}`}
                        contentStyle={DARK_TOOLTIP}
                        itemStyle={{ color: '#6ee7b7', fontWeight: 600 }}
                        labelStyle={{ color: '#cbd5e1', fontSize: 11 }}
                      />
                      <Legend />
                      <Area
                        type="monotone"
                        dataKey="spread"
                        stroke="none"
                        fill="#10b981"
                        fillOpacity={0.14}
                        name={t('analysis.minMaxSpread')}
                        animationDuration={650}
                      />
                      <Line
                        type="monotone"
                        dataKey="price"
                        stroke="#059669"
                        strokeWidth={2.4}
                        dot={false}
                        name={t('analysis.modalPrice')}
                        animationDuration={650}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                )
              ) : (
                <EmptyState message="No trend data available for selected filters" icon={<Icons.Trend className="w-5 h-5" />} />
              )}
            </CardBody>
          </Card>

          {/* Insights Strip */}
          {insights.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {insights.map((ins, idx) => (
                <div
                  key={idx}
                  className={`p-4 rounded-2xl border text-xs animate-fade-up ${
                    ins.severity === 'positive'
                      ? 'bg-emerald-50/75 border-emerald-200 text-emerald-950'
                      : ins.severity === 'warning'
                      ? 'bg-amber-50/75 border-amber-200 text-amber-950'
                      : 'bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  <p className="font-bold uppercase tracking-wider text-[11px] mb-1">{tDynamic(ins.title)}</p>
                  <p className="leading-relaxed opacity-90">{tDynamic(ins.message)}</p>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Market Comparison */}
            <Card className="animate-fade-up stagger-3">
              <CardHeader
                title={t('analysis.marketComp')}
                subtitle={t('analysis.marketCompSub')}
                action={
                  <Button size="sm" variant="ghost" onClick={() => handleExport('analytics')} disabled={!selectedCrop}>
                    <Icons.Download className="w-3.5 h-3.5" />
                    CSV
                  </Button>
                }
              />
              <CardBody>
                {comparisonChartData.length > 0 ? (
                  <>
                    <ResponsiveContainer width="100%" height={260}>
                      <BarChart data={comparisonChartData} layout="vertical" margin={{ left: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                        <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} domain={['auto', 'auto']} />
                        <YAxis type="category" dataKey="marketLabel" tick={{ fontSize: 11, fill: '#334155' }} width={92} />
                        <Tooltip
                          formatter={(v) => [fmtINR(v), t('analysis.avgPrice')]}
                          contentStyle={DARK_TOOLTIP}
                          itemStyle={{ color: '#93c5fd', fontWeight: 600 }}
                          labelStyle={{ color: '#cbd5e1', fontSize: 11 }}
                        />
                        <Bar dataKey="avg_price" fill="#0284c7" radius={[0, 6, 6, 0]} animationDuration={600} />
                      </BarChart>
                    </ResponsiveContainer>

                    <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
                      {comparison.map((c) => (
                        <button
                          type="button"
                          key={c.market}
                          onClick={() => {
                            const idStr = String(c.market_id)
                            setSelectedMarket(idStr)
                            updateFilter('market_id', idStr)
                          }}
                          className={`w-full flex flex-wrap items-center justify-between gap-2 py-2.5 px-2 text-xs rounded-lg transition-colors text-left cursor-pointer ${
                            String(c.market_id) === String(selectedMarket)
                              ? 'bg-emerald-50 text-emerald-900 font-semibold'
                              : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <span>{tMarket(c.market)} {t('markets.apmcTag')}</span>
                          <span className="tabular-nums">
                            {fmtINR(c.avg_price)}{' '}
                            <span className="text-slate-400 font-normal">({t('analysis.latestWord')} {fmtINR(c.latest_price)})</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <EmptyState message="No comparison data" icon={<Icons.Markets className="w-5 h-5" />} />
                )}
              </CardBody>
            </Card>

            {/* Seasonal Analysis */}
            <Card className="animate-fade-up stagger-4">
              <CardHeader title={t('analysis.seasonal')} subtitle={t('analysis.seasonalSub')} />
              <CardBody>
                {seasonalChartData.length > 0 ? (
                  <>
                    <ResponsiveContainer width="100%" height={260}>
                      <BarChart data={seasonalChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="monthLabel" tick={{ fontSize: 10, fill: '#64748b' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={['auto', 'auto']} />
                        <Tooltip
                          formatter={(v) => [fmtINR(v), t('analysis.monthlyAvg')]}
                          contentStyle={DARK_TOOLTIP}
                          itemStyle={{ color: '#fcd34d', fontWeight: 600 }}
                          labelStyle={{ color: '#cbd5e1', fontSize: 11 }}
                        />
                        <Bar dataKey="avg_price" fill="#f59e0b" radius={[6, 6, 0, 0]} animationDuration={600} />
                      </BarChart>
                    </ResponsiveContainer>
                    <div className="mt-4 p-3 bg-amber-50/75 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
                      <Icons.Alert className="w-4 h-4 shrink-0" />
                      <span>{t('analysis.seasonalNote')}</span>
                    </div>
                  </>
                ) : (
                  <EmptyState message="No seasonal data" icon={<Icons.Calendar className="w-5 h-5" />} />
                )}
              </CardBody>
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
