import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  PageHeader, StatCard, Card, CardHeader, CardBody, Spinner, Badge, EmptyState, Button,
  CountUp, DashboardSkeleton,
} from '../components/ui'
import { Icons, Sparkline } from '../components/ui/Icons'
import { analyticsAPI } from '../api/endpoints'
import { useEntityTranslation } from '../i18n/entities'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'

export default function Dashboard() {
  const { t } = useTranslation()
  const { tCrop, tDomain, tDynamic } = useEntityTranslation()
  const [overview, setOverview] = useState(null)
  const [insights, setInsights] = useState([])
  const [selectedCropId, setSelectedCropId] = useState(null)
  const [quickTrend, setQuickTrend] = useState([])
  const [trendLoading, setTrendLoading] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [dashRes, insightRes] = await Promise.allSettled([
          analyticsAPI.dashboard(),
          analyticsAPI.insights({}),
        ])

        if (dashRes.status === 'fulfilled') {
          const data = dashRes.value.data
          setOverview(data)
          if (data.crop_snapshots?.length > 0) {
            setSelectedCropId(data.crop_snapshots[0].crop_id)
          }
        }
        if (insightRes.status === 'fulfilled') {
          setInsights(insightRes.value.data)
        }
      } catch (err) {
        console.error('Dashboard error:', err)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [])

  useEffect(() => {
    if (!selectedCropId) return
    let active = true
    setTrendLoading(true)
    analyticsAPI.trend({ crop_id: selectedCropId, date_range: '3m' })
      .then((res) => active && setQuickTrend(res.data))
      .catch(() => active && setQuickTrend([]))
      .finally(() => active && setTrendLoading(false))
    return () => { active = false }
  }, [selectedCropId])

  if (loading) {
    return (
      <div>
        <PageHeader title="Market Overview" subtitle="Loading latest Gujarat APMC telemetry..." />
        <DashboardSkeleton />
      </div>
    )
  }

  const fmtINR = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
  const snapshots = overview?.crop_snapshots || []
  const activeCrop = snapshots.find((c) => c.crop_id === selectedCropId)

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('dash.title')}
        subtitle={t('dash.subtitle')}
      >
        <Link to="/price-analysis">
          <Button variant="outline" size="sm">
            <Icons.Trend className="w-4 h-4" />
            {t('dash.exploreTrends')}
          </Button>
        </Link>
        <Link to="/forecast">
          <Button size="sm">
            <Icons.Forecast className="w-4 h-4" />
            {t('dash.runForecast')}
          </Button>
        </Link>
      </PageHeader>

      {/* Scrolling Live APMC Ticker Tape */}
      {snapshots.length > 0 && (
        <div className="rounded-2xl bg-[#05261d] text-white border border-emerald-900/70 overflow-hidden shadow-sm">
          <div className="flex items-center">
            <div className="px-3.5 py-2 bg-emerald-900/90 border-r border-emerald-800/80 text-[11px] font-bold uppercase tracking-wider text-emerald-300 shrink-0 flex items-center gap-2 z-10">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {t('dash.apmcFeed')}
            </div>
            <div className="overflow-hidden flex-1 py-2">
              <div className="animate-ticker gap-8 px-4">
                {[...snapshots, ...snapshots].map((c, idx) => {
                  const up = c.change_pct >= 0
                  return (
                    <button
                      type="button"
                      key={`${c.crop_id}-${idx}`}
                      onClick={() => setSelectedCropId(c.crop_id)}
                      className="inline-flex items-center gap-2 text-xs whitespace-nowrap cursor-pointer hover:opacity-80 transition-opacity"
                    >
                      <span className="font-semibold text-emerald-100">{tCrop(c.crop_name).toUpperCase()}</span>
                      <span className="font-bold tabular-nums text-white">{fmtINR(c.latest_price)}/{tDomain('unit', 'qtl')}</span>
                      <span className={`font-semibold tabular-nums ${up ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {up ? '▲' : '▼'} {c.change_pct > 0 ? '+' : ''}{c.change_pct}%
                      </span>
                      <span className="text-emerald-700 ml-2">•</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top KPI Cards with CountUp */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          className="animate-fade-up stagger-1"
          label={t('dash.trackedCrops')}
          value={<CountUp value={overview?.total_crops ?? 0} />}
          icon={<Icons.Crop className="w-5 h-5" />}
          color="emerald"
          trend={t('dash.cropsSub')}
        />
        <StatCard
          className="animate-fade-up stagger-2"
          label={t('dash.apmcMarkets')}
          value={<CountUp value={overview?.total_markets ?? 0} />}
          icon={<Icons.Markets className="w-5 h-5" />}
          color="blue"
          trend={t('dash.marketsSub')}
        />
        <StatCard
          className="animate-fade-up stagger-3"
          label={t('dash.priceRecords')}
          value={<CountUp value={overview?.total_price_records ?? 0} />}
          icon={<Icons.Database className="w-5 h-5" />}
          color="amber"
          trend={t('dash.recordsSub')}
        />
        <StatCard
          className="animate-fade-up stagger-4"
          label={t('dash.latestObs')}
          value={overview?.latest_update ?? '—'}
          icon={<Icons.Calendar className="w-5 h-5" />}
          color="slate"
          trend={t('dash.obsSub')}
        />
      </div>

      {/* Commodity Price Snapshot Strip with Sparklines */}
      {snapshots.length > 0 && (
        <Card className="animate-fade-up stagger-2">
          <CardHeader
            title={t('dash.snapshotTitle')}
            subtitle={t('dash.snapshotSub')}
          />
          <CardBody>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
              {snapshots.map((c, idx) => {
                const isSelected = c.crop_id === selectedCropId
                const up = c.change_pct >= 0
                return (
                  <div
                    key={c.crop_id}
                    onClick={() => setSelectedCropId(c.crop_id)}
                    style={{ animationDelay: `${idx * 45}ms` }}
                    className={`animate-fade-up rounded-xl p-2.5 border transition-all duration-200 cursor-pointer hover:-translate-y-0.5 ${
                      isSelected
                        ? 'bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-500/20 shadow-sm'
                        : 'bg-slate-50/60 border-slate-200 hover:border-slate-300 hover:bg-white hover:shadow-sm'
                    }`}
                  >
                    <div className="mb-1">
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-tight leading-none whitespace-nowrap">
                          {c.season ? tDomain('season', c.season) : '—'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 text-[10px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                            up ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {up ? <Icons.ArrowUpRight className="w-2.5 h-2.5" /> : <Icons.ArrowDownRight className="w-2.5 h-2.5" />}
                          {c.change_pct > 0 ? '+' : ''}{c.change_pct}%
                        </span>
                      </div>
                      <span className="font-semibold text-[13.5px] text-slate-900 block leading-snug truncate">
                        {tCrop(c.crop_name)}
                      </span>
                    </div>
                    <p className="text-lg font-bold text-slate-900 tabular-nums">
                      {fmtINR(c.latest_price)}
                      <span className="text-[11px] font-normal text-slate-500">/{tDomain('unit', 'qtl')}</span>
                    </p>
                    <div className="my-2">
                      <Sparkline data={c.sparkline} positive={up} className="w-full h-7" />
                    </div>
                    <Link
                      to={`/price-analysis?crop_id=${c.crop_id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="pt-2 border-t border-slate-200/70 flex items-center justify-between text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                    >
                      <span className="truncate">{t('dash.analyze')}</span>
                      <span className="shrink-0">→</span>
                    </Link>
                  </div>
                )
              })}
            </div>
          </CardBody>
        </Card>
      )}

      {/* Main Content Grid: Quick Trend + Smart Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 animate-fade-up stagger-3">
          <CardHeader
            title={activeCrop ? `${tCrop(activeCrop.crop_name)} — ${t('dash.trajectoryTitle')}` : t('dash.trajectoryTitle')}
            subtitle={t('dash.trajectorySub')}
            action={
              activeCrop && (
                <div className="flex flex-wrap gap-2">
                  <Link to={`/price-analysis?crop_id=${activeCrop.crop_id}`}>
                    <Button size="sm" variant="outline">{t('dash.fullAnalysis')}</Button>
                  </Link>
                  <Link to={`/forecast?crop_id=${activeCrop.crop_id}`}>
                    <Button size="sm" variant="secondary">{t('dash.forecastBtn')}</Button>
                  </Link>
                </div>
              )
            }
          />
          <CardBody>
            {trendLoading ? (
              <div className="h-72 flex items-center justify-center"><Spinner /></div>
            ) : quickTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height={288}>
                <AreaChart data={quickTrend}>
                  <defs>
                    <linearGradient id="dashPriceGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={24} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={['auto', 'auto']} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip
                    formatter={(v) => [fmtINR(v), t('dash.avgModal')]}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #064e3b',
                      backgroundColor: '#041d16',
                      color: '#f8fafc',
                      boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
                    }}
                    itemStyle={{ color: '#6ee7b7', fontWeight: 600 }}
                    labelStyle={{ color: '#cbd5e1', fontSize: 11 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="price"
                    stroke="#059669"
                    strokeWidth={2.4}
                    fill="url(#dashPriceGrad)"
                    animationDuration={650}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState message={t('dash.selectSnapshot')} icon={<Icons.Trend className="w-5 h-5" />} />
            )}
          </CardBody>
        </Card>

        <Card className="animate-fade-up stagger-4">
          <CardHeader title={t('dash.insightsTitle')} subtitle={t('dash.insightsSub')} />
          <CardBody>
            {insights.length > 0 ? (
              <div className="space-y-3">
                {insights.map((insight, i) => (
                  <div
                    key={i}
                    className={`p-3.5 rounded-xl border text-sm transition-transform duration-150 hover:translate-x-0.5 ${
                      insight.severity === 'positive'
                        ? 'bg-emerald-50/75 border-emerald-200 text-emerald-950'
                        : insight.severity === 'warning'
                        ? 'bg-amber-50/75 border-amber-200 text-amber-950'
                        : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  >
                    <p className="font-semibold text-[11px] uppercase tracking-wider mb-1">{tDynamic(insight.title)}</p>
                    <p className="text-xs leading-relaxed opacity-90">{tDynamic(insight.message)}</p>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState message={t('dash.noInsights')} icon={<Icons.Sparkles className="w-5 h-5" />} />
            )}
          </CardBody>
        </Card>
      </div>

      {/* Decision Support Workflow Shortcuts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { step: '01', title: t('nav.priceAnalysis'), desc: t('dash.step1Desc'), to: '/price-analysis', Icon: Icons.Trend },
          { step: '02', title: t('nav.forecast'), desc: t('dash.step2Desc'), to: '/forecast', Icon: Icons.Forecast },
          { step: '03', title: t('nav.profitPlanner'), desc: t('dash.step3Desc'), to: '/profit-planner', Icon: Icons.Profit },
          { step: '04', title: t('nav.whatIf'), desc: t('dash.step4Desc'), to: '/what-if', Icon: Icons.WhatIf },
        ].map(({ step, title, desc, to, Icon }, idx) => (
          <Link key={to} to={to} className="group">
            <Card className={`h-full hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md animate-fade-up stagger-${idx + 1}`}>
              <CardBody className="flex flex-col justify-between h-full">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                      {t('dash.step')} {step}
                    </span>
                    <Icon className="w-4 h-4 text-slate-400 group-hover:text-emerald-700 group-hover:scale-110 transition-all" />
                  </div>
                  <h4 className="font-semibold text-sm text-slate-900 group-hover:text-emerald-800">{title}</h4>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{desc}</p>
                </div>
              </CardBody>
            </Card>
          </Link>
        ))}
      </div>

      {/* Attribution Footer */}
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-slate-500 font-medium">{t('dash.sourceLabel')}</span>
            <Badge color="emerald">{overview?.data_source || 'AGMARKNET (data.gov.in)'}</Badge>
            <span className="text-slate-500">{t('dash.openGov')}</span>
            <Badge color="amber">{t('dash.histDataset')}</Badge>
          </div>
          <p className="text-xs text-slate-500">
            {t('dash.disclaimer')}
          </p>
        </CardBody>
      </Card>
    </div>
  )
}
