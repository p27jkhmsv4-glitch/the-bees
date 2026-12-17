// Pannelli riutilizzabili per Hobby / Volontariato / Personale / Università:
// note e liste filtrate per tag di sezione, prossime attività, segnalibri e traguardi.
import { useMemo, useState } from 'react'
import { Bookmark as BookmarkIcon, ExternalLink, FileText, Flag, Link2, ListChecks, ListTodo, Plus, Trash2 } from 'lucide-react'
import type { Milestone, SectionKey } from '@/types'
import { actions, useCol } from '@/store/store'
import { Button, Card, EmptyState, Progress } from '@/components/ui'
import { confirmDialog } from '@/components/ui/feedback'
import { cn } from '@/lib/utils'
import { fmtDate, todayStr } from '@/lib/dates'
import { PRIORITY_META, flattenItems, newNote, sortNotes, type NoteDraft } from '@/lib/notes'
import { NoteCard } from '../notes/NoteCard'
import { NoteEditor } from '../notes/NoteEditor'
import { DueChip, PriorityBadge, StatusDot } from '../notes/parts'
import { setStatus } from '../notes/actions'

export const sectionTagId = (s: SectionKey) => `tag-${s}`

/** Note e liste che hanno il tag della sezione. */
export function NotesPanel({ section, className }: { section: SectionKey; className?: string }) {
  const notes = useCol('notes')
  const tags = useCol('tags')
  const tagId = sectionTagId(section)
  const [editing, setEditing] = useState<NoteDraft | null>(null)
  const list = useMemo(() => sortNotes(notes.filter((n) => n.tagIds.includes(tagId)), tags), [notes, tags, tagId])
  const create = (kind: 'note' | 'list') => setEditing(newNote(kind, { tagIds: [tagId] }))
  return (
    <Card
      title="Note e liste"
      icon={ListChecks}
      className={className}
      action={
        <div className="flex gap-1.5">
          <Button size="sm" onClick={() => create('note')}><FileText size={14} /> Nota</Button>
          <Button size="sm" variant="primary" onClick={() => create('list')}><Plus size={14} /> Lista</Button>
        </div>
      }
    >
      {list.length === 0 ? (
        <EmptyState icon={ListChecks}>Nessuna nota in questa sezione. Quelle con il tag "{tags.find((t) => t.id === tagId)?.name}" compariranno qui in automatico.</EmptyState>
      ) : (
        <div className="columns-1 gap-3 sm:columns-2 [&>*]:mb-3">
          {list.map((n) => <NoteCard key={n.id} note={n} tags={tags} onOpen={() => setEditing(n)} />)}
        </div>
      )}
      {editing && <NoteEditor key={editing.id} initial={editing} onClose={() => setEditing(null)} />}
    </Card>
  )
}

/** Attività aperte delle liste con il tag di sezione, ordinate per scadenza/priorità. */
export function TasksPanel({ section, className }: { section: SectionKey; className?: string }) {
  const notes = useCol('notes')
  const tagId = sectionTagId(section)
  const rows = useMemo(() => {
    const out = notes
      .filter((n) => n.tagIds.includes(tagId))
      .flatMap((n) => flattenItems(n.items).filter((f) => f.item.text.trim() && f.item.status !== 'done').map((f) => ({ note: n, item: f.item })))
    return out
      .sort((a, b) => (a.item.due || '9999').localeCompare(b.item.due || '9999') || (PRIORITY_META[b.item.priority || 'bee'].rank - PRIORITY_META[a.item.priority || 'bee'].rank))
      .slice(0, 8)
  }, [notes, tagId])
  return (
    <Card title="Prossime attività" icon={ListTodo} className={className}>
      {rows.length === 0 ? (
        <EmptyState icon={ListTodo}>Nessuna attività aperta.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {rows.map(({ note, item }) => (
            <li key={item.id} className="flex items-center gap-2.5">
              <StatusDot status={item.status} onChange={(s) => setStatus(note.id, item.id, s)} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{item.text}</div>
                <div className="truncate text-xs text-muted">{note.title}</div>
              </div>
              <PriorityBadge priority={item.priority} compact />
              <DueChip due={item.due} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
const normUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`)

/** Segnalibri / link rapidi. */
export function BookmarksPanel({ section, className }: { section: SectionKey; className?: string }) {
  const all = useCol('bookmarks')
  const list = all.filter((b) => b.section === section)
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const submit = () => {
    if (!url.trim()) return
    actions().upsert('bookmarks', { section, title: title.trim() || host(normUrl(url.trim())), url: normUrl(url.trim()) })
    setTitle('')
    setUrl('')
    setAdding(false)
  }
  return (
    <Card title="Link rapidi" icon={Link2} className={className} action={<Button size="sm" onClick={() => setAdding(!adding)}><Plus size={14} /> Aggiungi</Button>}>
      {adding && (
        <form className="anim-fade mb-3 grid gap-2 rounded-2xl bg-surface2 p-3 sm:grid-cols-[1fr_1.4fr_auto]" onSubmit={(e) => { e.preventDefault(); submit() }}>
          <input className="input" placeholder="Titolo (facoltativo)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input autoFocus className="input" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
          <Button type="submit" variant="primary">Salva</Button>
        </form>
      )}
      {list.length === 0 ? (
        <EmptyState icon={BookmarkIcon}>Salva qui i link che usi più spesso.</EmptyState>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {list.map((b) => (
            <li key={b.id} className="group flex items-center gap-2.5 rounded-xl border border-line bg-surface2/50 p-2.5 transition hover:bg-surface2">
              <a href={b.url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent/12 text-xs font-extrabold text-accent uppercase">{b.title.slice(0, 1)}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{b.title}</span>
                  <span className="block truncate text-xs text-muted">{host(b.url)}</span>
                </span>
                <ExternalLink size={13} className="ml-auto shrink-0 text-muted opacity-0 transition group-hover:opacity-100" />
              </a>
              <button type="button" className="icon-btn !size-7 hover:!text-danger" aria-label="Elimina link" onClick={() => actions().remove('bookmarks', b.id)}>
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** Traguardi della sezione, con data facoltativa e avanzamento. */
export function MilestonesPanel({ section, className }: { section: SectionKey; className?: string }) {
  const all = useCol('milestones')
  const list = all.filter((m) => m.section === section).sort((a, b) => Number(a.done) - Number(b.done) || (a.date || '9999').localeCompare(b.date || '9999'))
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const done = list.filter((m) => m.done).length
  const add = () => {
    if (!title.trim()) return
    actions().upsert('milestones', { section, title: title.trim(), date: date || undefined, done: false })
    setTitle('')
    setDate('')
  }
  const toggle = (m: Milestone) => actions().patch('milestones', m.id, { done: !m.done })
  return (
    <Card title="Traguardi" icon={Flag} className={className} action={list.length ? <span className="chip border-line bg-surface2 text-muted tabular-nums">{done}/{list.length}</span> : undefined}>
      {list.length > 0 && <Progress value={done / list.length} height={6} className="mb-3" />}
      <ul className="space-y-1.5">
        {list.map((m) => (
          <li key={m.id} className="group flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => toggle(m)}
              aria-label={m.done ? 'Segna come da fare' : 'Segna come raggiunto'}
              className={cn('grid size-5 shrink-0 cursor-pointer place-items-center rounded-md border-2 transition', m.done ? 'border-ok bg-ok text-white' : 'border-muted/50 hover:border-accent')}
            >
              {m.done && <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M2 6.5l2.5 2.5L10 3" /></svg>}
            </button>
            <span className={cn('min-w-0 flex-1 truncate text-sm font-medium', m.done && 'text-muted line-through')}>{m.title}</span>
            {m.date && <span className={cn('chip', !m.done && m.date < todayStr() ? 'border-danger/30 bg-danger/10 text-danger' : 'border-line bg-surface2 text-muted')}>{fmtDate(m.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
            <button
              type="button"
              className="icon-btn !size-7 opacity-0 group-hover:opacity-100 hover:!text-danger"
              aria-label="Elimina traguardo"
              onClick={async () => { if (await confirmDialog({ message: `Eliminare "${m.title}"?`, confirmLabel: 'Elimina', danger: true })) actions().remove('milestones', m.id) }}
            >
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input className="input min-w-40 flex-1" placeholder="Nuovo traguardo…" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input type="date" className="input !w-auto" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Data obiettivo" />
        <Button type="submit"><Plus size={15} /></Button>
      </form>
    </Card>
  )
}
