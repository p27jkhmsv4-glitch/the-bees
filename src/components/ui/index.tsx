// UI kit minimale in stile Bento: card, modal, progress, toggle, segmented, ring, chip…
import { useEffect, useRef, type ButtonHTMLAttributes, type ComponentType, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useFeedback } from './feedback'
import type { Tag } from '@/types'

type IconType = ComponentType<{ className?: string; size?: number | string; strokeWidth?: number | string }>

// ── Card ─────────────────────────────────────────────────────────────────────
export function Card({
  title, icon: Icon, action, children, className, bodyClassName, onClick,
}: {
  title?: ReactNode
  icon?: IconType
  action?: ReactNode
  children?: ReactNode
  className?: string
  bodyClassName?: string
  onClick?: () => void
}) {
  return (
    <section className={cn('card flex min-w-0 flex-col', className)} onClick={onClick}>
      {(title || action) && (
        <header className="flex items-center gap-2.5 px-4 pt-4 pb-1 sm:px-5 sm:pt-5">
          {Icon && (
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-accent/12 text-accent">
              <Icon size={17} />
            </span>
          )}
          <h2 className="min-w-0 flex-1 truncate text-[15px] font-bold tracking-tight">{title}</h2>
          {action}
        </header>
      )}
      <div className={cn('min-h-0 flex-1 p-4 sm:p-5', !!title && 'pt-3 sm:pt-3', bodyClassName)}>{children}</div>
    </section>
  )
}

// ── Button ───────────────────────────────────────────────────────────────────
export function Button({
  variant = 'default', size = 'md', className, ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'ghost' | 'danger'; size?: 'sm' | 'md' }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'btn',
        variant === 'primary' && 'btn-primary',
        variant === 'ghost' && 'btn-ghost',
        variant === 'danger' && 'btn-ghost btn-danger',
        size === 'sm' && 'btn-sm',
        className,
      )}
    />
  )
}

export function IconButton({ label, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} title={label} {...props} className={cn('icon-btn', className)} />
}

// ── Modal (bottom-sheet su mobile) ───────────────────────────────────────────
export function Modal({
  open, onClose, title, children, footer, size = 'md', bare,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** Senza padding interno nel corpo */
  bare?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ref.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  const width = { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' }[size]
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="anim-fade absolute inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={cn(
          'card anim-sheet sm:anim-pop relative flex max-h-[92dvh] w-full flex-col rounded-b-none outline-none sm:max-h-[88dvh] sm:rounded-b-card',
          width,
        )}
      >
        {title !== undefined && (
          <header className="flex items-center gap-2 border-b border-line px-5 py-3.5">
            <h3 className="min-w-0 flex-1 truncate text-base font-bold">{title}</h3>
            <IconButton label="Chiudi" onClick={onClose}>
              <X size={18} />
            </IconButton>
          </header>
        )}
        <div className={cn('min-h-0 flex-1 overflow-y-auto', !bare && 'p-5')}>{children}</div>
        {footer && <footer className="pb-safe flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>,
    document.body,
  )
}

// ── Progress ─────────────────────────────────────────────────────────────────
export function Progress({ value, color = 'var(--accent)', height = 8, className }: { value: number; color?: string; height?: number; className?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <div
      className={cn('w-full overflow-hidden rounded-full bg-fg/[0.07]', className)}
      style={{ height }}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="h-full rounded-full transition-[width,background-color] duration-500 ease-out" style={{ width: `${pct}%`, background: color }} />
    </div>
  )
}

/** Anello di avanzamento (SVG) con contenuto al centro. */
export function Ring({
  value, size = 96, stroke = 9, color = 'var(--accent)', children,
}: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.09} strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v)} className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}

// ── Toggle / Segmented ───────────────────────────────────────────────────────
export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition disabled:opacity-50',
        checked ? 'bg-accent' : 'bg-fg/20',
      )}
    >
      <span className={cn('inline-block size-[18px] rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[22px]' : 'translate-x-[3px]')} />
    </button>
  )
}

export function Segmented<T extends string>({
  options, value, onChange, className, size = 'md',
}: {
  options: { value: T; label: ReactNode; icon?: IconType }[]
  value: T
  onChange: (v: T) => void
  className?: string
  size?: 'sm' | 'md'
}) {
  return (
    <div className={cn('inline-flex rounded-xl border border-line bg-surface2 p-0.5', className)} role="tablist">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[10px] font-semibold transition',
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-[13px]',
              active ? 'bg-surface text-fg shadow-sm ring-1 ring-line' : 'text-muted hover:text-fg',
            )}
          >
            {o.icon && <o.icon size={14} />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

// ── Chip / Tag ───────────────────────────────────────────────────────────────
export function Chip({ children, className, style, onClick }: { children: ReactNode; className?: string; style?: React.CSSProperties; onClick?: () => void }) {
  const Comp = onClick ? 'button' : 'span'
  return (
    <Comp type={onClick ? 'button' : undefined} onClick={onClick} style={style} className={cn('chip', onClick && 'cursor-pointer', className)}>
      {children}
    </Comp>
  )
}

export function TagChip({ tag, onClick, active }: { tag: Pick<Tag, 'name' | 'color'>; onClick?: () => void; active?: boolean }) {
  return (
    <Chip
      onClick={onClick}
      className={cn('border-line bg-surface2 text-fg', active && 'ring-2')}
      style={{ ['--tw-ring-color' as string]: tag.color, borderColor: active ? tag.color : undefined }}
    >
      <span className="size-2 rounded-full" style={{ background: tag.color }} />
      {tag.name}
    </Chip>
  )
}

export const COLOR_PRESETS = ['#1e3a8a', '#2563eb', '#0891b2', '#059669', '#65a30d', '#d97706', '#ea580c', '#dc2626', '#db2777', '#9333ea', '#4f46e5', '#64748b']

export function ColorPicker({ value, onChange, presets = COLOR_PRESETS }: { value: string; onChange: (c: string) => void; presets?: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {presets.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Colore ${c}`}
          onClick={() => onChange(c)}
          className={cn('size-6 cursor-pointer rounded-full ring-offset-2 ring-offset-surface transition hover:scale-110', value.toLowerCase() === c ? 'ring-2 ring-fg' : '')}
          style={{ background: c }}
        />
      ))}
      <label className="relative size-6 cursor-pointer overflow-hidden rounded-full border border-dashed border-muted" title="Colore personalizzato">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute -inset-2 size-10 cursor-pointer opacity-0" />
        <span className="absolute inset-0 grid place-items-center text-[10px] font-bold text-muted">+</span>
      </label>
    </div>
  )
}

// ── Layout helper ────────────────────────────────────────────────────────────
export function Field({ label, children, className, hint }: { label: string; children: ReactNode; className?: string; hint?: string }) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}

export function EmptyState({ icon: Icon, children, action }: { icon?: IconType; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
      {Icon && <Icon size={22} className="opacity-60" />}
      <p className="max-w-xs">{children}</p>
      {action}
    </div>
  )
}

export function Stat({ label, value, sub, className }: { label: string; value: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="eyebrow">{label}</div>
      <div className="mt-0.5 text-2xl font-extrabold tracking-tight">{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-[28px]">{title}</h1>
        {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

// ── Host di toast e conferma (montato una volta in App) ──────────────────────
export function FeedbackHost() {
  const toasts = useFeedback((s) => s.toasts)
  const confirm = useFeedback((s) => s.confirm)
  const close = (v: boolean) => {
    confirm?.resolve(v)
    useFeedback.setState({ confirm: null })
  }
  return (
    <>
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6">
          {toasts.map((t) => (
            <div key={t.id} className="card anim-pop pointer-events-auto flex max-w-md items-center gap-2.5 px-4 py-2.5 text-sm font-medium">
              {t.kind === 'ok' ? <CheckCircle2 size={17} className="text-ok" /> : t.kind === 'error' ? <TriangleAlert size={17} className="text-danger" /> : <Info size={17} className="text-accent" />}
              {t.message}
            </div>
          ))}
        </div>,
        document.body,
      )}
      <Modal
        open={!!confirm}
        onClose={() => close(false)}
        size="sm"
        title={confirm?.title || 'Confermi?'}
        footer={
          <>
            <Button onClick={() => close(false)}>Annulla</Button>
            <Button variant="primary" className={confirm?.danger ? '!bg-danger !text-white' : ''} onClick={() => close(true)}>
              {confirm?.confirmLabel || 'Conferma'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">{confirm?.message}</p>
      </Modal>
    </>
  )
}
