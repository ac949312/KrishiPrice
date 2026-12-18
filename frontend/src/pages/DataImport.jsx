import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { PageHeader, Card, CardHeader, CardBody, Button, Input, Select, EmptyState, downloadBlob } from '../components/ui'
import { Icons } from '../components/ui/Icons'
import { priceAPI, cropAPI, marketAPI } from '../api/endpoints'
import { extractApiError } from '../api/axios'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useEntityTranslation } from '../i18n/entities'

const SAMPLE_CSV = `date,crop,market,min_price,max_price,modal_price,arrival_qty,variety,source
2025-07-01,Groundnut,Anand,6100,6650,6400,245,Bold,AGMARKNET
2025-07-02,Groundnut,Anand,6150,6700,6450,260,Bold,AGMARKNET
`

export default function DataImport() {
  const { isAdmin } = useAuth()
  const { t } = useTranslation()
  const { tCrop, tMarket } = useEntityTranslation()
  const toast = useToast()

  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  // Single price entry state
  const [crops, setCrops] = useState([])
  const [markets, setMarkets] = useState([])
  const [singleForm, setSingleForm] = useState({
    crop_id: '',
    market_id: '',
    date: new Date().toISOString().slice(0, 10),
    min_price: '',
    modal_price: '',
    max_price: '',
    arrival_qty: '',
    variety: '',
  })
  const [addingSingle, setAddingSingle] = useState(false)

  useEffect(() => {
    if (!isAdmin) return
    Promise.all([cropAPI.list(), marketAPI.list()]).then(([c, m]) => {
      setCrops(c.data)
      setMarkets(m.data)
      setSingleForm((f) => ({
        ...f,
        crop_id: c.data[0] ? String(c.data[0].id) : '',
        market_id: m.data[0] ? String(m.data[0].id) : '',
      }))
    })
  }, [isAdmin])

  if (!isAdmin) {
    return (
      <div>
        <PageHeader title="Data Import" />
        <Card>
          <CardBody>
            <EmptyState message="Administrator access is required to import market price datasets." icon={<Icons.Lock className="w-5 h-5" />} />
          </CardBody>
        </Card>
      </div>
    )
  }

  const handleImport = async () => {
    if (!file) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const res = await priceAPI.importCSV(file)
      setResult(res.data)
      toast.success(`Imported ${res.data.imported} price record(s)`)
    } catch (err) {
      const msg = extractApiError(err, 'CSV import failed')
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  const handleSingleSubmit = async (e) => {
    e.preventDefault()
    setAddingSingle(true)
    try {
      await priceAPI.create({
        crop_id: parseInt(singleForm.crop_id, 10),
        market_id: parseInt(singleForm.market_id, 10),
        date: singleForm.date,
        min_price: parseFloat(singleForm.min_price),
        modal_price: parseFloat(singleForm.modal_price),
        max_price: parseFloat(singleForm.max_price),
        arrival_qty: singleForm.arrival_qty ? parseFloat(singleForm.arrival_qty) : null,
        variety: singleForm.variety.trim() || null,
      })
      toast.success('Price record added to database')
      setSingleForm((f) => ({ ...f, min_price: '', modal_price: '', max_price: '', arrival_qty: '', variety: '' }))
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to add price record'))
    } finally {
      setAddingSingle(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('import.title')}
        subtitle={t('import.subtitle')}
      >
        <Button
          variant="outline"
          size="sm"
          onClick={() => downloadBlob(SAMPLE_CSV, 'krishiprice_sample_import.csv')}
        >
          <Icons.Download className="w-4 h-4" />
          {t('import.sampleBtn')}
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Bulk CSV Upload */}
        <div className="space-y-6">
          <Card>
            <CardHeader
              title={t('import.bulkTitle')}
              subtitle="Required: date, crop, market, min_price, max_price, modal_price"
            />
            <CardBody className="space-y-4">
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center hover:border-emerald-500 hover:bg-emerald-50/30 transition-colors cursor-pointer">
                <Icons.Upload className="w-7 h-7 text-emerald-700 mb-2" />
                <span className="text-sm font-semibold text-slate-700">
                  {file ? file.name : 'Choose a .csv file to upload'}
                </span>
                <span className="text-xs text-slate-400 mt-1">
                  Supports YYYY-MM-DD, DD/MM/YYYY, or DD-MM-YYYY dates
                </span>
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>

              <div className="bg-slate-50 rounded-xl p-3.5 text-xs text-slate-600 border border-slate-200/70">
                <p className="font-semibold text-slate-700 mb-1.5">Expected CSV Header Format:</p>
                <pre className="font-mono text-[11px] overflow-x-auto text-slate-600">
{`date,crop,market,min_price,max_price,modal_price
2025-07-01,Groundnut,Anand,6100,6650,6400`}
                </pre>
              </div>

              <Button onClick={handleImport} disabled={!file || loading} className="w-full">
                <Icons.Upload className="w-4 h-4" />
                {loading ? 'Validating & Importing...' : t('import.bulkBtn')}
              </Button>
            </CardBody>
          </Card>

          {error && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>
          )}

          {result && (
            <Card>
              <CardHeader title="Import Summary" />
              <CardBody>
                <div className="grid grid-cols-3 gap-4 mb-4">
                  <div className="p-3 rounded-xl bg-slate-50 text-center">
                    <p className="text-2xl font-bold text-slate-900 tabular-nums">{result.total_records}</p>
                    <p className="text-xs text-slate-500">Total Rows</p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 text-center">
                    <p className="text-2xl font-bold text-emerald-700 tabular-nums">{result.imported}</p>
                    <p className="text-xs text-emerald-700">Imported</p>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50 text-center">
                    <p className="text-2xl font-bold text-rose-700 tabular-nums">{result.rejected}</p>
                    <p className="text-xs text-rose-700">Rejected</p>
                  </div>
                </div>
                {result.errors?.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 uppercase tracking-wide mb-2">
                      Validation Errors ({result.errors.length})
                    </p>
                    <div className="space-y-1 max-h-48 overflow-y-auto p-3 rounded-xl bg-rose-50/50 border border-rose-200">
                      {result.errors.map((err, i) => (
                        <p key={i} className="text-xs text-rose-700 font-mono">{err}</p>
                      ))}
                    </div>
                  </div>
                )}
              </CardBody>
            </Card>
          )}
        </div>

        {/* Single Entry Form */}
        <Card>
          <CardHeader title={t('import.singleTitle')} subtitle={t('import.singleSub')} />
          <CardBody>
            <form onSubmit={handleSingleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label={t('forecast.crop')}
                  value={singleForm.crop_id}
                  onChange={(e) => setSingleForm({ ...singleForm, crop_id: e.target.value })}
                  required
                >
                  {crops.map((c) => <option key={c.id} value={c.id}>{tCrop(c.name)}</option>)}
                </Select>
                <Select
                  label={t('forecast.market')}
                  value={singleForm.market_id}
                  onChange={(e) => setSingleForm({ ...singleForm, market_id: e.target.value })}
                  required
                >
                  {markets.map((m) => <option key={m.id} value={m.id}>{tMarket(m.name)}</option>)}
                </Select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label={t('import.obsDate')}
                  type="date"
                  value={singleForm.date}
                  onChange={(e) => setSingleForm({ ...singleForm, date: e.target.value })}
                  required
                />
                <Input
                  label={t('import.variety')}
                  value={singleForm.variety}
                  onChange={(e) => setSingleForm({ ...singleForm, variety: e.target.value })}
                  placeholder="e.g. Bold, Lokwan"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="Min (₹/qtl)"
                  type="number"
                  step="0.01"
                  min="1"
                  value={singleForm.min_price}
                  onChange={(e) => setSingleForm({ ...singleForm, min_price: e.target.value })}
                  required
                />
                <Input
                  label="Modal (₹/qtl)"
                  type="number"
                  step="0.01"
                  min="1"
                  value={singleForm.modal_price}
                  onChange={(e) => setSingleForm({ ...singleForm, modal_price: e.target.value })}
                  required
                />
                <Input
                  label="Max (₹/qtl)"
                  type="number"
                  step="0.01"
                  min="1"
                  value={singleForm.max_price}
                  onChange={(e) => setSingleForm({ ...singleForm, max_price: e.target.value })}
                  required
                />
              </div>

              <Input
                label={t('import.arrival')}
                type="number"
                step="0.1"
                min="0"
                value={singleForm.arrival_qty}
                onChange={(e) => setSingleForm({ ...singleForm, arrival_qty: e.target.value })}
                placeholder="e.g. 320"
              />

              <Button type="submit" disabled={addingSingle} className="w-full">
                {addingSingle ? t('profit.saving') : t('import.singleBtn')}
              </Button>
            </form>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
