// Gestione di tag colorati e cartelle.
import { useState } from 'react'
import { Plus, Star, Trash2 } from 'lucide-react'
import { actions, useCol } from '@/store/store'
import { Button, COLOR_PRESETS, ColorPicker, Modal, Toggle } from '@/components/ui'
import { confirmDialog } from '@/components/ui/feedback'

export function TagsManager({ open, onClose }: { open: boolean; onClose: () => void }) {
  const tags = useCol('tags')
  const folders = useCol('folders')
  const [name, setName] = useState('')
  const [folderName, setFolderName] = useState('')

  return (
    <Modal open={open} onClose={onClose} title="Tag e cartelle" size="lg" footer={<Button variant="primary" onClick={onClose}>Chiudi</Button>}>
      <div className="space-y-7">
        <section>
          <h4 className="mb-1 text-sm font-bold">Tag</h4>
          <p className="mb-3 text-xs text-muted">
            Le note con un tag <b>importante</b> (<Star size={11} className="inline" />) o con priorità Alta salgono automaticamente in cima. I tag delle sezioni (Università, Hobby…) filtrano i contenuti nelle rispettive pagine.
          </p>
          <ul className="space-y-2">
            {tags.map((t) => (
              <li key={t.id} className="rounded-2xl border border-line bg-surface2/50 p-3">
                <div className="flex items-center gap-2">
                  <span className="size-3 shrink-0 rounded-full" style={{ background: t.color }} />
                  <input className="input !py-1.5" value={t.name} onChange={(e) => actions().patch('tags', t.id, { name: e.target.value })} aria-label="Nome tag" />
                  <label className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-muted" title="Tag importante: fa salire le note in cima">
                    <Star size={14} className={t.important ? 'text-warn' : ''} />
                    <Toggle checked={!!t.important} onChange={(v) => actions().patch('tags', t.id, { important: v })} label="Importante" />
                  </label>
                  {t.section ? (
                    <span className="chip border-line text-muted" title="Tag di sistema collegato a una sezione">sezione</span>
                  ) : (
                    <button
                      type="button"
                      className="icon-btn hover:!text-danger"
                      aria-label="Elimina tag"
                      onClick={async () => {
                        if (await confirmDialog({ message: `Eliminare il tag "${t.name}"? Verrà rimosso dalle note.`, confirmLabel: 'Elimina', danger: true })) {
                          actions().remove('tags', t.id)
                        }
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
                <div className="mt-2.5">
                  <ColorPicker value={t.color} onChange={(c) => actions().patch('tags', t.id, { color: c })} />
                </div>
              </li>
            ))}
          </ul>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!name.trim()) return
              actions().upsert('tags', { name: name.trim(), color: COLOR_PRESETS[(tags.length * 5 + 3) % COLOR_PRESETS.length] })
              setName('')
            }}
          >
            <input className="input" placeholder="Nuovo tag…" value={name} onChange={(e) => setName(e.target.value)} />
            <Button type="submit"><Plus size={15} /> Aggiungi</Button>
          </form>
        </section>

        <section>
          <h4 className="mb-3 text-sm font-bold">Cartelle</h4>
          <ul className="space-y-2">
            {folders.map((f) => (
              <li key={f.id} className="flex items-center gap-2">
                <input className="input !py-1.5" value={f.name} onChange={(e) => actions().patch('folders', f.id, { name: e.target.value })} aria-label="Nome cartella" />
                <button
                  type="button"
                  className="icon-btn hover:!text-danger"
                  aria-label="Elimina cartella"
                  onClick={async () => {
                    if (await confirmDialog({ message: `Eliminare la cartella "${f.name}"? Le note restano, senza cartella.`, confirmLabel: 'Elimina', danger: true })) {
                      actions().remove('folders', f.id)
                    }
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
            {folders.length === 0 && <li className="text-sm text-muted">Nessuna cartella.</li>}
          </ul>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!folderName.trim()) return
              actions().upsert('folders', { name: folderName.trim() })
              setFolderName('')
            }}
          >
            <input className="input" placeholder="Nuova cartella…" value={folderName} onChange={(e) => setFolderName(e.target.value)} />
            <Button type="submit"><Plus size={15} /> Aggiungi</Button>
          </form>
        </section>
      </div>
    </Modal>
  )
}
