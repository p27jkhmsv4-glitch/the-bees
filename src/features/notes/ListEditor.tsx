// Editor di liste interattive: voci annidate (sotto-attività) con stato, priorità, scadenza opzionale e ricorrenza.
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ListPlus, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react'
import type { ListItem, Priority, Recurrence } from '@/types'
import { cn } from '@/lib/utils'
import { PRIORITIES, PRIORITY_META, insertAfter, mapItem, newItem, setItemStatus } from '@/lib/notes'
import { RECURRENCE_LABEL } from '@/lib/recurrence'
import { DueChip, PriorityBadge, RecurrenceChip, StatusDot } from './parts'

interface Ctx {
  update: (id: string, fn: (i: ListItem) => ListItem | null) => void
  addChild: (parentId: string) => void
  addAfter: (id: string) => void
  focusId: string | null
  clearFocus: () => void
}

function ItemRow({ item, depth, ctx }: { item: ListItem; depth: number; ctx: Ctx }) {
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const { focusId, clearFocus } = ctx

  useEffect(() => {
    if (focusId === item.id) {
      inputRef.current?.focus()
      clearFocus()
    }
  }, [focusId, item.id, clearFocus])

  const set = (patch: Partial<ListItem>) => ctx.update(item.id, (i) => ({ ...i, ...patch }))
  const hasMeta = item.priority || item.due || (item.recurrence && item.recurrence !== 'none')

  return (
    <li>
      <div className="group flex items-start gap-2 rounded-xl py-1 pr-1 hover:bg-surface2/70" style={{ paddingLeft: depth * 22 + 4 }}>
        <div className="pt-[5px]">
          <StatusDot status={item.status} onChange={(s) => ctx.update(item.id, (i) => setItemStatus(i, s))} />
        </div>
        <div className="min-w-0 flex-1">
          <input
            ref={inputRef}
            value={item.text}
            placeholder={depth ? 'Sotto-attività…' : 'Voce…'}
            onChange={(e) => set({ text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                ctx.addAfter(item.id)
              } else if (e.key === 'Backspace' && !item.text && item.children.length === 0) {
                e.preventDefault()
                ctx.update(item.id, () => null)
              }
            }}
            className={cn('w-full bg-transparent py-1 text-sm outline-none placeholder:text-muted/60', item.status === 'done' && 'text-muted line-through')}
          />
          {hasMeta && !open && (
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              <PriorityBadge priority={item.priority} />
              <DueChip due={item.due} done={item.status === 'done'} />
              <RecurrenceChip rule={item.recurrence} />
              {!!item.completions && <span className="chip border-line bg-surface2 text-muted">×{item.completions}</span>}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <button type="button" className="icon-btn !size-7" title="Aggiungi sotto-attività" aria-label="Aggiungi sotto-attività" onClick={() => ctx.addChild(item.id)}>
            <ListPlus size={15} />
          </button>
          <button type="button" className={cn('icon-btn !size-7', open && 'bg-surface2 text-accent')} title="Priorità, scadenza, ricorrenza" aria-label="Dettagli voce" onClick={() => setOpen(!open)}>
            <SlidersHorizontal size={14} />
          </button>
          <button type="button" className="icon-btn !size-7 hover:!text-danger" title="Elimina voce" aria-label="Elimina voce" onClick={() => ctx.update(item.id, () => null)}>
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {open && (
        <div className="anim-fade my-1 space-y-3 rounded-xl border border-line bg-surface2/60 p-3" style={{ marginLeft: depth * 22 + 30 }}>
          <div>
            <div className="label">Priorità</div>
            <div className="flex flex-wrap gap-1.5">
              {PRIORITIES.map((p: Priority) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => set({ priority: item.priority === p ? undefined : p })}
                  className={cn('chip cursor-pointer transition', PRIORITY_META[p].cls, item.priority === p ? 'ring-2 ring-current' : 'opacity-60 hover:opacity-100')}
                >
                  {PRIORITY_META[p].label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="label">Scadenza (facoltativa)</div>
              <div className="flex gap-1.5">
                <input type="date" className="input" value={item.due || ''} onChange={(e) => set({ due: e.target.value || undefined, recurrence: e.target.value ? item.recurrence : undefined })} />
                {item.due && (
                  <button type="button" className="icon-btn" aria-label="Rimuovi scadenza" onClick={() => set({ due: undefined, recurrence: undefined })}>
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>
            <div>
              <div className="label">Ricorrenza</div>
              <select
                className="input"
                value={item.recurrence || 'none'}
                disabled={!item.due}
                title={item.due ? undefined : 'Imposta prima una scadenza'}
                onChange={(e) => set({ recurrence: e.target.value as Recurrence })}
              >
                {(Object.keys(RECURRENCE_LABEL) as Recurrence[]).map((r) => (
                  <option key={r} value={r}>{RECURRENCE_LABEL[r]}</option>
                ))}
              </select>
            </div>
          </div>
          <button type="button" className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-muted hover:text-fg" onClick={() => setOpen(false)}>
            <ChevronDown size={14} className="rotate-180" /> Chiudi dettagli
          </button>
        </div>
      )}

      {item.children.length > 0 && (
        <ul className="space-y-0.5">
          {item.children.map((c) => (
            <ItemRow key={c.id} item={c} depth={depth + 1} ctx={ctx} />
          ))}
        </ul>
      )}
    </li>
  )
}

export function ListEditor({ items, onChange }: { items: ListItem[]; onChange: (items: ListItem[]) => void }) {
  const [focusId, setFocusId] = useState<string | null>(null)
  const clearFocus = () => setFocusId(null)

  const ctx: Ctx = {
    focusId,
    clearFocus,
    update: (id, fn) => onChange(mapItem(items, id, fn)),
    addChild: (parentId) => {
      const n = newItem()
      onChange(mapItem(items, parentId, (i) => ({ ...i, children: [...i.children, n] })))
      setFocusId(n.id)
    },
    addAfter: (id) => {
      const n = newItem()
      onChange(insertAfter(items, id, n))
      setFocusId(n.id)
    },
  }

  return (
    <div>
      <ul className="space-y-0.5">
        {items.map((it) => (
          <ItemRow key={it.id} item={it} depth={0} ctx={ctx} />
        ))}
      </ul>
      <button
        type="button"
        className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm font-semibold text-muted transition hover:bg-surface2 hover:text-accent"
        onClick={() => {
          const n = newItem()
          onChange([...items, n])
          setFocusId(n.id)
        }}
      >
        <Plus size={16} /> Aggiungi voce
      </button>
    </div>
  )
}
