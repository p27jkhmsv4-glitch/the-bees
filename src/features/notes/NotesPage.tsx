// Liste & Note: griglia stile Google Keep, ricerca istantanea, filtri per tag/stato/cartella,
// ordinamento automatico (priorità alta / tag importanti in cima).
import { useEffect, useMemo, useState } from 'react'
import { FileText, FolderOpen, ListChecks, NotebookPen, Plus, Search, Tags, X } from 'lucide-react'
import type { Status } from '@/types'
import { useCol } from '@/store/store'
import { useUi } from '@/store/ui'
import { Button, EmptyState, PageHeader, Segmented, TagChip } from '@/components/ui'
import { type NoteDraft, newNote, noteHaystack, noteScore, noteStatus, sortNotes, STATUS_META } from '@/lib/notes'
import { cn } from '@/lib/utils'
import { NoteCard } from './NoteCard'
import { NoteEditor } from './NoteEditor'
import { TagsManager } from './TagsManager'

export default function NotesPage() {
  const notes = useCol('notes')
  const tags = useCol('tags')
  const folders = useCol('folders')
  const [q, setQ] = useState('')
  const [type, setType] = useState<'all' | 'note' | 'list'>('all')
  const [status, setStatus] = useState<'all' | Status>('all')
  const [tagFilter, setTagFilter] = useState<string[]>([])
  const [folder, setFolder] = useState<string>('')
  const [editing, setEditing] = useState<NoteDraft | null>(null)
  const [manage, setManage] = useState(false)

  // Apertura diretta da altre sezioni (Homepage / Calendario).
  const openNoteId = useUi((s) => s.openNoteId)
  const setOpenNote = useUi((s) => s.setOpenNote)
  useEffect(() => {
    if (!openNoteId) return
    const n = notes.find((x) => x.id === openNoteId)
    if (n) setEditing(n)
    setOpenNote(null)
  }, [openNoteId, notes, setOpenNote])

  const tagsById = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags])

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const filtered = notes.filter((n) => {
      if (type !== 'all' && n.kind !== type) return false
      if (folder && n.folderId !== folder) return false
      if (tagFilter.length && !tagFilter.every((t) => n.tagIds.includes(t))) return false
      if (status !== 'all' && noteStatus(n) !== status) return false
      if (needle) {
        const hay = noteHaystack(n) + ' ' + n.tagIds.map((id) => tagsById.get(id)?.name || '').join(' ').toLowerCase()
        if (!hay.includes(needle)) return false
      }
      return true
    })
    return sortNotes(filtered, tags)
  }, [notes, tags, tagsById, q, type, status, tagFilter, folder])

  const hasFilters = !!q || type !== 'all' || status !== 'all' || tagFilter.length > 0 || !!folder
  const reset = () => {
    setQ('')
    setType('all')
    setStatus('all')
    setTagFilter([])
    setFolder('')
  }
  const toggleTag = (id: string) => setTagFilter((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]))

  return (
    <>
      <PageHeader
        title="Liste & Note"
        subtitle={`${notes.length} elementi`}
        actions={
          <>
            <Button size="sm" onClick={() => setManage(true)}><Tags size={15} /> Tag e cartelle</Button>
            <Button size="sm" onClick={() => setEditing(newNote('note'))}><FileText size={15} /> Nuova nota</Button>
            <Button size="sm" variant="primary" onClick={() => setEditing(newNote('list'))}><Plus size={15} /> Nuova lista</Button>
          </>
        }
      />

      {/* Barra di ricerca e filtri */}
      <div className="card mb-5 space-y-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input className="input !pl-9" placeholder="Cerca in titoli, testi, voci e tag…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca" />
          </div>
          <Segmented
            size="sm"
            value={type}
            onChange={setType}
            options={[
              { value: 'all', label: 'Tutto' },
              { value: 'note', label: 'Note', icon: FileText },
              { value: 'list', label: 'Liste', icon: ListChecks },
            ]}
          />
          <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value as 'all' | Status)} aria-label="Filtra per stato">
            <option value="all">Ogni stato</option>
            {(Object.keys(STATUS_META) as Status[]).map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
          </select>
          {folders.length > 0 && (
            <div className="flex items-center gap-1.5">
              <FolderOpen size={16} className="text-muted" />
              <select className="input !w-auto" value={folder} onChange={(e) => setFolder(e.target.value)} aria-label="Filtra per cartella">
                <option value="">Tutte le cartelle</option>
                {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </div>
          )}
          {hasFilters && (
            <Button size="sm" variant="ghost" onClick={reset}><X size={14} /> Azzera</Button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <TagChip key={t.id} tag={t} active={tagFilter.includes(t.id)} onClick={() => toggleTag(t.id)} />
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          action={hasFilters ? <Button size="sm" onClick={reset}>Azzera i filtri</Button> : <Button size="sm" variant="primary" onClick={() => setEditing(newNote('list'))}><Plus size={15} /> Crea la prima lista</Button>}
        >
          {hasFilters ? 'Nessun risultato con questi filtri.' : 'Ancora nessuna nota o lista.'}
        </EmptyState>
      ) : (
        <div className={cn('columns-1 gap-4 sm:columns-2 xl:columns-3 2xl:columns-4 [&>*]:mb-4')}>
          {list.map((n) => (
            <NoteCard key={n.id} note={n} tags={tags} onOpen={() => setEditing(n)} important={noteScore(n, tagsById) >= 60} />
          ))}
        </div>
      )}

      {editing && <NoteEditor key={editing.id} initial={editing} onClose={() => setEditing(null)} />}
      <TagsManager open={manage} onClose={() => setManage(false)} />
    </>
  )
}
