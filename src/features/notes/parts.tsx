// Piccoli componenti condivisi da Liste & Note, Homepage e Calendario.
import { Check, Circle, CircleDot, Repeat } from 'lucide-react'
import type { Priority, Recurrence, Status } from '@/types'
import { cn } from '@/lib/utils'
import { PRIORITY_META, STATUS_META, nextStatus } from '@/lib/notes'
import { diffDays, fmtDate, todayStr } from '@/lib/dates'
import { RECURRENCE_LABEL } from '@/lib/recurrence'

/** Pulsante tondo stile checkbox a 3 stati: TBD ○ → In Corso ◐ → Done ✓ */
export function StatusDot({ status, onChange, size = 20 }: { status: Status; onChange: (s: Status) => void; size?: number }) {
  return (
    <button
      type="button"
      onClick={() => onChange(nextStatus(status))}
      title={`${STATUS_META[status].label} — clic per cambiare`}
      aria-label={`Stato: ${STATUS_META[status].label}`}
      className={cn(
        'grid shrink-0 cursor-pointer place-items-center rounded-full border-2 transition active:scale-90',
        status === 'tbd' && 'border-muted/50 text-transparent hover:border-accent',
        status === 'doing' && 'border-warn text-warn',
        status === 'done' && 'border-ok bg-ok text-white',
      )}
      style={{ width: size, height: size }}
    >
      {status === 'done' ? <Check size={size * 0.62} strokeWidth={3.2} /> : status === 'doing' ? <CircleDot size={size * 0.6} strokeWidth={3} /> : <Circle size={size * 0.6} />}
    </button>
  )
}

/** Pillola di stato cliccabile (TBD / In Corso / Done). */
export function StatusPill({ status, onChange }: { status: Status; onChange?: (s: Status) => void }) {
  const m = STATUS_META[status]
  const cls = cn('chip cursor-default', m.cls)
  if (!onChange) return <span className={cls}>{m.label}</span>
  return (
    <button type="button" onClick={() => onChange(nextStatus(status))} className={cn(cls, 'cursor-pointer hover:brightness-95')} title="Clic per cambiare stato">
      {m.label}
    </button>
  )
}

export function PriorityBadge({ priority, compact }: { priority?: Priority; compact?: boolean }) {
  if (!priority) return null
  const m = PRIORITY_META[priority]
  return <span className={cn('chip', m.cls)}>{compact && priority === 'alta' ? 'Alta' : m.label}</span>
}

export function DueChip({ due, done }: { due?: string; done?: boolean }) {
  if (!due) return null
  const n = diffDays(todayStr(), due)
  const overdue = n < 0 && !done
  return (
    <span
      className={cn(
        'chip',
        overdue ? 'border-danger/30 bg-danger/10 text-danger' : n === 0 && !done ? 'border-accent/30 bg-accent/10 text-accent' : 'border-line bg-surface2 text-muted',
      )}
      title={due}
    >
      {fmtDate(due)}
      {!done && n === 0 && ' · oggi'}
      {!done && n === 1 && ' · domani'}
      {overdue && ' · scaduta'}
    </span>
  )
}

export function RecurrenceChip({ rule }: { rule?: Recurrence }) {
  if (!rule || rule === 'none') return null
  return (
    <span className="chip border-line bg-surface2 text-muted" title={RECURRENCE_LABEL[rule]}>
      <Repeat size={11} />
      {RECURRENCE_LABEL[rule].replace('Ogni ', '')}
    </span>
  )
}
