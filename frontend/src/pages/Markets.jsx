import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PageHeader, Card, CardBody, Badge, Button, Input, EmptyState, Skeleton, CountUp } from '../components/ui'
import { Icons } from '../components/ui/Icons'
import { marketAPI } from '../api/endpoints'
import { useEntityTranslation } from '../i18n/entities'

export default function Markets() {
  const { t } = useTranslation()
  const { tCrop, tMarket, tDomain } = useEntityTranslation()
  const [markets, setMarkets] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    marketAPI.summary()
      .then((res) => setMarkets(res.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const filtered = markets.filter((m) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      m.name.toLowerCase().includes(q) ||
      tMarket(m.name).toLowerCase().includes(q) ||
      (m.district || '').toLowerCase().includes(q) ||
      tMarket(m.district || '').toLowerCase().includes(q) ||
      (m.state || '').toLowerCase().includes(q) ||
      tMarket(m.state || '').toLowerCase().includes(q) ||
      (m.market_code || '').toLowerCase().includes(q)
    )
  })

  const totalRecords = markets.reduce((acc, m) => acc + (m.record_count || 0), 0)
  const fmtINR = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('markets.title')}
        subtitle={t('markets.subtitle')}
      >
        <div className="w-full sm:w-64">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('markets.searchPlaceholder')}
          />
        </div>
      </PageHeader>

      {/* Photographic APMC Network Summary Banner */}
      {!loading && markets.length > 0 && (
        <div className="relative rounded-2xl overflow-hidden text-white p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4 animate-fade-up shadow-md border border-emerald-900/50">
          <img
            src="/images/apmc-mandi.jpg"
            alt="Gujarat APMC wholesale market yard"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#031f17]/92 via-[#052e22]/85 to-[#031f17]/90" />
          <div className="relative z-10">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              {t('markets.regionalCoverage')}
            </span>
            <h2 className="text-lg sm:text-xl font-bold mt-0.5">{t('markets.coverageTitle')}</h2>
          </div>
          <div className="relative z-10 w-full sm:w-auto grid grid-cols-2 sm:flex gap-3 sm:gap-5 text-left sm:text-right">
            <div className="px-4 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/15">
              <p className="text-[10px] uppercase tracking-wider text-emerald-200/80">{t('markets.marketsLabel')}</p>
              <p className="text-xl font-bold tabular-nums"><CountUp value={markets.length} /></p>
            </div>
            <div className="px-4 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/15">
              <p className="text-[10px] uppercase tracking-wider text-emerald-200/80">{t('markets.totalRecords')}</p>
              <p className="text-xl font-bold tabular-nums"><CountUp value={totalRecords} /></p>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-72 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              message={search ? `No markets matching "${search}"` : 'No markets found. Ask an admin to add markets.'}
              icon={<Icons.Markets className="w-5 h-5" />}
            />
          </CardBody>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((m, idx) => (
            <Card
              key={m.id}
              className={`hover:-translate-y-0.5 hover:shadow-md hover:border-emerald-300 flex flex-col justify-between animate-fade-up stagger-${(idx % 6) + 1}`}
            >
              <CardBody className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-900 text-lg">
                        {tMarket(m.name)} {t('markets.apmcTag')}
                      </h3>
                      {m.market_code && <Badge color="slate">{m.market_code}</Badge>}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {m.district ? `${tMarket(m.district)} ${t('markets.districtWord')}, ` : ''}
                      {tMarket(m.state)}
                    </p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 ring-1 ring-emerald-200/60">
                    <Icons.Markets className="w-4 h-4" />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-100 text-center">
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-slate-400">{t('markets.cropsCol')}</p>
                    <p className="text-sm font-bold text-slate-800 tabular-nums">{m.crop_count}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-slate-400">{t('markets.recordsCol')}</p>
                    <p className="text-sm font-bold text-slate-800 tabular-nums">{m.record_count.toLocaleString('en-IN')}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-slate-400">{t('markets.latestCol')}</p>
                    <p className="text-xs font-semibold text-slate-700 tabular-nums mt-0.5">{m.latest_date || '—'}</p>
                  </div>
                </div>

                {m.top_crops?.length > 0 && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                      {t('markets.latestRates')}
                    </p>
                    <div className="space-y-1.5">
                      {m.top_crops.map((tc) => (
                        <div key={tc.crop_id} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-0">
                          <span className="font-medium text-slate-700">{tCrop(tc.crop_name)}</span>
                          <span className="font-semibold text-emerald-700 tabular-nums">
                            {fmtINR(tc.latest_price)}/{tDomain('unit', 'qtl')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-2 grid grid-cols-2 gap-2">
                  <Link to={`/price-analysis?market_id=${m.id}`}>
                    <Button variant="outline" size="sm" className="w-full px-2.5">
                      <Icons.Trend className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t('markets.priceAnalysis')}</span>
                    </Button>
                  </Link>
                  <Link to={`/forecast?market_id=${m.id}`}>
                    <Button size="sm" className="w-full px-2.5">
                      <Icons.Forecast className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t('dash.forecastBtn')}</span>
                    </Button>
                  </Link>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
