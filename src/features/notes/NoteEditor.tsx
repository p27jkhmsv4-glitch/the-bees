// Editor modale di una nota/lista. Salvataggio automatico (debounce) nello store: nessun pulsante "Salva".
// Le note nuove vengono create solo al primo contenuto: chiudere un editor vuoto non lascia nulla.
import { useEffect, useRef, useState } from 'react'
import { FolderOpen, Pin, Plus, Trash2 } from 'lucide-react'
import type { ListItem, Priority, Status } from '@/types'
import { actions, useCol } from '@/store/store'
import { Button, COLOR_PRESETS, Field, Modal, TagChip, Toggle } from '@/components/ui'
import { confirmDialog } from '@/components/ui/feedback'
import { cn } from '@/lib/utils'
import { type NoteDraft, PRIORITIES, PRIORITY_META, STATUS_META, STATUS_ORDER, noteStatus } from '@/lib/notes'
import { ListEditor } from './ListEditor'
import { MarkdownEditor } from './MarkdownEditor'

const isEmpty = (n: NoteDraft) => !n.title.trim() && !n.body.trim() && !n.items.some((i) => i.text.trim())

export function NoteEditor({ initial, onClose }: { initial: NoteDraft; onClose: () => void }) {
  const tags = useCol('tags')
  const folders = useCol('folders')
  const [note, setNote] = useState<NoteDraft>(initial)
  const latest = useRef(note)
  const dirty = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const [newTag, setNewTag] = useState('')
  const exists = useCol('notes').some((n) => n.id === initial.id)

  const flush = () => {
    clearTimeout(timer.current)
    if (dirty.current && !isEmpty(latest.current)) {
      actions().upsert('notes', latest.current)
      dirty.current = false
    }
  }
  const update = (patch: Partial<NoteDraft>) => {
    latest.current = { ...latest.current, ...patch }
    setNote(latest.current)
    dirty.current = true
    clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 350)
  }
  // Salva anche alla chiusura del componente (es. refresh / navigazione).
  useEffect(() => () => flush(), []) // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    flush()
    onClose()
  }

  const addTag = () => {
    const name = newTag.trim()
    if (!name) return
    const existing = tags.find((t) => t.name.toLowerCase() === name.toLowerCase())
    const id = existing?.id ?? actions().upsert('tags', { name, color: COLOR_PRESETS[(tags.length * 5 + 3) % COLOR_PRESETS.length] })
    if (!note.tagIds.includes(id)) update({ tagIds: [...note.tagIds, id] })
    setNewTag('')
  }

  const remove = async () => {
    const ok = await confirmDialog({ title: 'Eliminare?', message: `"${note.title || 'Senza titolo'}" verrà eliminata.`, confirmLabel: 'Elimina', danger: true })
    if (!ok) return
    clearTimeout(timer.current)
    dirty.current = false
    if (exists) actions().remove('notes', note.id)
    onClose()
  }

  const status = noteStatus({ ...note, updatedAt: 0 })

  return (
    <Modal
      open
      onClose={close}
      size="lg"
      title={note.kind === 'list' ? 'Lista' : 'Nota'}
      footer={
        <>
          {exists && (
            <Button variant="danger" className="mr-auto" onClick={remove}>
              <Trash2 size={15} /> Elimina
            </Button>
          )}
          <Button variant="primary" onClick={close}>Fatto</Button>
        </>
      }
    >
      <div className="space-y-5">
        <input
          autoFocus={!note.title && !exists}
          value={note.title}
          onChange={(e) => update({ title: e.target.value })}
          placeholder="Titolo"
          className="w-full bg-transparent text-2xl font-extrabold tracking-tight outline-none placeholder:text-muted/50"
        />

        {/* Metadati */}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Priorità">
            <select className="input" value={note.priority || ''} onChange={(e) => update({ priority: (e.target.value || undefined) as Priority | undefined })}>
              <option value="">Nessuna</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}
            </select>
          </Field>
          <Field label="Scadenza" hint={note.kind === 'list' ? 'Opzionale: ogni voce può avere la sua.' : 'Opzionale'}>
            <input type="date" className="input" value={note.due || ''} onChange={(e) => update({ due: e.target.value || undefined })} />
          </Field>
          <Field label="Cartella">
            <div className="flex items-center gap-1.5">
              <FolderOpen size={16} className="shrink-0 text-muted" />
              <select className="input" value={note.folderId || ''} onChange={(e) => update({ folderId: e.target.value || undefined })}>
                <option value="">Nessuna</option>
                {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </div>
          </Field>
        </div>

        {note.kind === 'note' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="label !mb-0">Stato</span>
            {STATUS_ORDER.map((s: Status) => (
              <button
                key={s}
                type="button"
                onClick={() => update({ status: s })}
                className={cn('chip cursor-pointer transition', STATUS_META[s].cls, status === s ? 'ring-2 ring-current' : 'opacity-60 hover:opacity-100')}
              >
                {STATUS_META[s].label}
              </button>
            ))}
          </div>
        )}

        {/* Tag */}
        <div>
          <div className="label">Tag</div>
          <div className="flex flex-wrap items-center gap-1.5">
            {tags.map((t) => (
              <TagChip
                key={t.id}
                tag={t}
                active={note.tagIds.includes(t.id)}
                onClick={() => update({ tagIds: note.tagIds.includes(t.id) ? note.tagIds.filter((x) => x !== t.id) : [...note.tagIds, t.id] })}
              />
            ))}
            <form
              className="flex items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault()
                addTag()
              }}
            >
              <input className="input !w-32 !rounded-full !py-1 text-xs" placeholder="Nuovo tag…" value={newTag} onChange={(e) => setNewTag(e.target.value)} />
              <button type="submit" className="icon-btn !size-7" aria-label="Aggiungi tag"><Plus size={15} /></button>
            </form>
          </div>
          {tags.some((t) => t.important && note.tagIds.includes(t.id)) && (
            <p className="mt-1.5 text-xs text-muted">Questa nota ha un tag importante: sale in cima all'elenco.</p>
          )}
        </div>

        {/* Contenuto */}
        {note.kind === 'list' ? (
          <ListEditor items={note.items} onChange={(items: ListItem[]) => update({ items })} />
        ) : (
          <MarkdownEditor value={note.body} onChange={(body) => update({ body })} startInPreview={exists && !!note.body.trim()} />
        )}

        {/* Homepage */}
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface2/60 px-4 py-3">
          <Pin size={17} className="text-accent" />
          <div className="flex-1">
            <div className="text-sm font-semibold">Mostra in Homepage</div>
            <div className="text-xs text-muted">Appare nel widget "Liste in evidenza" della dashboard.</div>
          </div>
          <Toggle checked={note.pinnedHome} onChange={(v) => update({ pinnedHome: v })} label="Mostra in Homepage" />
        </div>
      </div>
    </Modal>
  )
}
