// Card di anteprima stile Google Keep: titolo, estratto o voci della lista (interattive), tag, priorità, scadenza.
import { useMemo } from 'react'
import { AlertTriangle, FileText, ListChecks, Pin } from 'lucide-react'
import type { Note, Tag } from '@/types'
import { cn } from '@/lib/utils'
import { flattenItems, itemProgress, noteStatus } from '@/lib/notes'
import { mdExcerpt } from '@/lib/markdown'
import { Progress, TagChip } from '@/components/ui'
import { DueChip, PriorityBadge, StatusDot, StatusPill } from './parts'
import { setStatus } from './actions'

export function NoteCard({ note, tags, onOpen, important }: { note: Note; tags: Tag[]; onOpen: () => void; important?: boolean }) {
  const noteTags = useMemo(() => note.tagIds.map((id) => tags.find((t) => t.id === id)).filter((t): t is Tag => !!t), [note.tagIds, tags])
  const rows = useMemo(() => flattenItems(note.items).filter((f) => f.item.text.trim()), [note.items])
  const prog = itemProgress(note.items)
  const shown = [...rows.filter((r) => r.item.status !== 'done'), ...rows.filter((r) => r.item.status === 'done')].slice(0, 6)
  const status = noteStatus(note)
  return (
    <article
      onClick={onOpen}
      className={cn(
        'card group cursor-pointer break-inside-avoid p-4 transition hover:-translate-y-0.5 hover:border-accent/40',
        status === 'done' && 'opacity-70',
        important && 'border-danger/40',
      )}
    >
      <div className="mb-2 flex items-start gap-2">
        <span className="mt-0.5 text-muted">{note.kind === 'list' ? <ListChecks size={16} /> : <FileText size={16} />}</span>
        <h3 className="min-w-0 flex-1 text-[15px] leading-snug font-bold break-words">{note.title || <span className="text-muted">Senza titolo</span>}</h3>
        {note.pinnedHome && <Pin size={14} className="mt-0.5 shrink-0 text-accent" aria-label="In Homepage" />}
        {important && <AlertTriangle size={14} className="mt-0.5 shrink-0 text-danger" aria-label="Importante" />}
      </div>

      {note.kind === 'note' ? (
        note.body.trim() && <p className="mb-2 line-clamp-5 text-[13px] leading-relaxed text-muted">{mdExcerpt(note.body, 260)}</p>
      ) : (
        <div className="mb-2" onClick={(e) => e.stopPropagation()}>
          {prog.total > 0 && (
            <div className="mb-2 flex items-center gap-2">
              <Progress value={prog.pct} height={5} className="flex-1" />
              <span className="text-[11px] font-semibold text-muted tabular-nums">{prog.done}/{prog.total}</span>
            </div>
          )}
          <ul className="space-y-1">
            {shown.map(({ item, depth }) => (
              <li key={item.id} className="flex items-center gap-2" style={{ paddingLeft: depth * 14 }}>
                <StatusDot status={item.status} size={17} onChange={(s) => setStatus(note.id, item.id, s)} />
                <span className={cn('min-w-0 flex-1 truncate text-[13px]', item.status === 'done' && 'text-muted line-through')}>{item.text}</span>
                {item.priority === 'alta' && item.status !== 'done' && <span className="size-2 shrink-0 rounded-full bg-danger" title="Priorità alta" />}
                {item.priority === 'bee' && <span title="Bee">🐝</span>}
              </li>
            ))}
            {rows.length > shown.length && <li className="pl-6 text-xs text-muted">+{rows.length - shown.length} altre</li>}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <PriorityBadge priority={note.priority} compact />
        <DueChip due={note.due} done={status === 'done'} />
        {note.kind === 'note' && note.status !== 'tbd' && <StatusPill status={note.status} />}
        {noteTags.map((t) => <TagChip key={t.id} tag={t} />)}
      </div>
    </article>
  )
}
