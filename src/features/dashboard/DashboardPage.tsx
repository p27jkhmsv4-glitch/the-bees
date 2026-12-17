// Homepage a Bento Grid. Il layout è BLOCCATO di default: solo con "Modifica layout" i widget
// diventano trascinabili (@dnd-kit) / nascondibili / ridimensionabili. La configurazione viene salvata nelle impostazioni.
import { useMemo, useState } from 'react'
import {
  DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Check, Eye, EyeOff, GripVertical, LayoutGrid, Lock, Maximize2, RotateCcw, X } from 'lucide-react'
import type { WidgetId, WidgetLayout } from '@/types'
import { actions, useSettings } from '@/store/store'
import { DEFAULT_LAYOUT } from '@/lib/mock'
import { Button, IconButton, PageHeader } from '@/components/ui'
import { cn } from '@/lib/utils'
import { toast } from '@/components/ui/feedback'
import { WIDGETS, WIDGET_IDS } from './widgets'

/** Garantisce che il layout contenga tutti i widget noti (utile dopo aggiornamenti) e nessuno sconosciuto. */
function normalize(layout: WidgetLayout[]): WidgetLayout[] {
  const known = layout.filter((l) => WIDGETS[l.id])
  const missing = WIDGET_IDS.filter((id) => !known.some((l) => l.id === id)).map((id) => DEFAULT_LAYOUT.find((d) => d.id === id)!)
  return [...known, ...missing]
}

const SPAN_CLASS: Record<number, string> = {
  1: '',
  2: 'md:col-span-2',
  3: 'md:col-span-2 xl:col-span-3',
  4: 'md:col-span-2 xl:col-span-4',
}

function SortableWidget({
  item, editing, onHide, onResize,
}: { item: WidgetLayout; editing: boolean; onHide: () => void; onResize: () => void }) {
  const def = WIDGETS[item.id]
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled: !editing })
  const Body = def.Component
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined }}
      className={cn('relative min-w-0', SPAN_CLASS[item.span], isDragging && 'opacity-80')}
    >
      {editing && (
        <div className="absolute -top-3 right-3 z-10 flex items-center gap-0.5 rounded-xl border border-line bg-surface p-0.5 shadow-lg">
          <button
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Sposta ${def.title}`}
            title="Trascina per spostare"
            className="icon-btn size-8 cursor-grab touch-none active:cursor-grabbing"
          >
            <GripVertical size={17} />
          </button>
          {def.spans.length > 1 && (
            <IconButton label="Cambia larghezza" onClick={onResize}>
              <Maximize2 size={15} />
            </IconButton>
          )}
          <IconButton label="Nascondi widget" onClick={onHide}>
            <EyeOff size={16} />
          </IconButton>
        </div>
      )}
      {/* In modifica il contenuto non è cliccabile: niente azioni accidentali mentre si riordina. */}
      <div className={cn('h-full', editing && 'wiggle pointer-events-none rounded-card ring-2 ring-accent/50 ring-offset-2 ring-offset-bg')}>
        <Body />
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const saved = useSettings().layout
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<WidgetLayout[]>([])
  const layout = useMemo(() => (editing ? draft : normalize(saved)), [editing, draft, saved])

  const sensors = useSensors(
    // distance: evita che un semplice clic sulla maniglia inizi un drag
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const visible = layout.filter((l) => !l.hidden)
  const hidden = layout.filter((l) => l.hidden)

  const startEdit = () => {
    setDraft(normalize(saved))
    setEditing(true)
  }
  const save = () => {
    actions().setSettings({ layout: draft })
    setEditing(false)
    toast('Layout salvato')
  }
  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e
    if (!over || active.id === over.id) return
    setDraft((d) => {
      const from = d.findIndex((x) => x.id === active.id)
      const to = d.findIndex((x) => x.id === over.id)
      return arrayMove(d, from, to)
    })
  }
  const patch = (id: WidgetId, p: Partial<WidgetLayout>) => setDraft((d) => d.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const cycleSpan = (item: WidgetLayout) => {
    const spans = WIDGETS[item.id].spans
    patch(item.id, { span: spans[(spans.indexOf(item.span) + 1) % spans.length] ?? spans[0] })
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        actions={
          editing ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => setDraft(DEFAULT_LAYOUT)}>
                <RotateCcw size={15} /> Predefinito
              </Button>
              <Button size="sm" onClick={() => setEditing(false)}>
                <X size={15} /> Annulla
              </Button>
              <Button size="sm" variant="primary" onClick={save}>
                <Check size={15} /> Salva layout
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={startEdit} title="Il layout è bloccato: attiva la modifica per riordinare i widget">
              <Lock size={14} /> <span className="hidden sm:inline">Layout bloccato ·</span> Modifica
            </Button>
          )
        }
      />

      {editing && (
        <div className="anim-fade mb-4 flex items-center gap-2 rounded-2xl border border-accent/30 bg-accent/10 px-4 py-2.5 text-sm text-accent">
          <LayoutGrid size={16} className="shrink-0" />
          Modalità modifica: trascina dalla maniglia, cambia larghezza o nascondi i widget. Ricorda di salvare.
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={visible.map((v) => v.id)} strategy={rectSortingStrategy}>
          <div className="grid auto-rows-auto grid-flow-dense grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {visible.map((item) => (
              <SortableWidget key={item.id} item={item} editing={editing} onHide={() => patch(item.id, { hidden: true })} onResize={() => cycleSpan(item)} />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {editing && hidden.length > 0 && (
        <div className="anim-fade mt-6">
          <div className="eyebrow mb-2">Widget nascosti</div>
          <div className="flex flex-wrap gap-2">
            {hidden.map((h) => {
              const Icon = WIDGETS[h.id].icon
              return (
                <Button key={h.id} size="sm" onClick={() => patch(h.id, { hidden: false })}>
                  <Eye size={14} /> <Icon size={14} /> {WIDGETS[h.id].title}
                </Button>
              )
            })}
          </div>
        </div>
      )}
    </>
  )
}
