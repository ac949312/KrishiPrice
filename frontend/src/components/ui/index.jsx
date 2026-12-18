// Reusable UI components for KrishiPrice
import { useEffect, useState } from 'react'

export function CountUp({ value, prefix = '', suffix = '', decimals = 0, duration = 450 }) {
  const target = Number(value)
  const [display, setDisplay] = useState(Number.isFinite(target) ? target : 0)

  useEffect(() => {
    if (!Number.isFinite(target)) return
    let frameId
    const startVal = 0
    const startTime = performance.now()

    const tick = (now) => {
      const progress = Math.min((now - startTime) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(startVal + (target - startVal) * eased)
      if (progress < 1) {
        frameId = requestAnimationFrame(tick)
      }
    }

    frameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameId)
  }, [target, duration])

  if (!Number.isFinite(target)) return <>{value}</>
  const formatted = display.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  return (
    <>
      {prefix}
      {formatted}
      {suffix}
    </>
  )
}

export function Skeleton({ className = '' }) {
  return <div className={`animate-shimmer rounded-xl ${className}`} />
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
      <Skeleton className="h-44 w-full" />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Skeleton className="h-80 lg:col-span-2" />
        <Skeleton className="h-80" />
      </div>
    </div>
  )
}

export function Card({ children, className = '' }) {
  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-all duration-200 ${className}`}
    >
      {children}
    </div>
  )
}

export function CardHeader({ title, subtitle, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
      <div>
        <h3 className="text-sm font-semibold text-slate-900 tracking-tight">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export function CardBody({ children, className = '' }) {
  return <div className={`p-5 ${className}`}>{children}</div>
}

export function StatCard({ label, value, icon, trend, color = 'emerald', className = '' }) {
  const colorClasses = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70',
    blue: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/70',
    amber: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70',
    red: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/70',
    slate: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200/80',
  }

  return (
    <Card className={`hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300/90 ${className}`}>
      <CardBody className="flex items-center gap-3 p-4">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${colorClasses[color] || colorClasses.emerald}`}>
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] text-slate-500 font-semibold uppercase tracking-wide leading-snug">{label}</p>
          <p className="text-lg xl:text-xl font-bold text-slate-900 tabular-nums mt-0.5 leading-tight whitespace-nowrap">{value}</p>
          {trend && <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{trend}</p>}
        </div>
      </CardBody>
    </Card>
  )
}

export function Button({ children, variant = 'primary', size = 'md', className = '', ...props }) {
  const variants = {
    primary: 'bg-emerald-700 text-white hover:bg-emerald-800 shadow-sm hover:shadow',
    secondary: 'bg-slate-100 text-slate-700 hover:bg-slate-200',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm',
    outline: 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300',
    ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  }
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-sm',
  }

  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

export function Input({ label, error, className = '', ...props }) {
  return (
    <div>
      {label && <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">{label}</label>}
      <input
        className={`w-full px-3.5 py-2 rounded-xl border text-sm bg-white transition-all focus:outline-none focus:ring-2 ${
          error
            ? 'border-rose-300 focus:ring-rose-200'
            : 'border-slate-200 focus:ring-emerald-500/20 focus:border-emerald-600'
        } ${className}`}
        {...props}
      />
      {error && <p className="text-xs text-rose-600 mt-1">{error}</p>}
    </div>
  )
}

export function Select({ label, children, className = '', ...props }) {
  return (
    <div>
      {label && <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">{label}</label>}
      <select
        className={`w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white text-slate-800 transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 ${className}`}
        {...props}
      >
        {children}
      </select>
    </div>
  )
}

export function Badge({ children, color = 'slate', className = '' }) {
  const colors = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    blue: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
    amber: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    red: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
    slate: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
  }
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${colors[color] || colors.slate} ${className}`}>
      {children}
    </span>
  )
}

export function Spinner({ size = 'md' }) {
  const sizes = { sm: 'w-4 h-4 border-2', md: 'w-8 h-8 border-[3px]', lg: 'w-11 h-11 border-[3px]' }
  return (
    <div className="flex items-center justify-center">
      <div className={`${sizes[size]} border-slate-200 border-t-emerald-600 rounded-full animate-spin`} />
    </div>
  )
}

export function ErrorState({ message = 'Something went wrong', onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center px-4">
      <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-3">
        <span className="text-lg font-bold">!</span>
      </div>
      <p className="text-sm font-medium text-slate-700">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
          Try Again
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ message = 'No data available', icon, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center px-4">
      {icon && (
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
          {icon}
        </div>
      )}
      <p className="text-sm text-slate-500 max-w-md">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 sm:gap-4 mb-5 sm:mb-6 animate-fade-up">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">{title}</h1>
        {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-1">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

export function Modal({ open, onClose, title, children, maxWidth = 'max-w-md' }) {
  useEffect(() => {
    if (!open) return
    const handleKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className={`animate-modal-pop w-full ${maxWidth} bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

export function downloadBlob(blobData, filename) {
  const url = window.URL.createObjectURL(new Blob([blobData]))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => window.URL.revokeObjectURL(url), 1000)
}
