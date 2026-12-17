// Editor Markdown pulito: textarea + barra strumenti (grassetto, elenchi, link, evidenziato, callout…) + anteprima.
import { useRef, useState } from 'react'
import { Bold, Code, Eye, Heading2, Highlighter, Italic, Link2, List, ListChecks, ListOrdered, MessageSquareQuote, Pencil, Quote } from 'lucide-react'
import { renderMarkdown } from '@/lib/markdown'
import { Segmented } from '@/components/ui'

export function MarkdownEditor({ value, onChange, startInPreview }: { value: string; onChange: (v: string) => void; startInPreview?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [mode, setMode] = useState<'write' | 'preview'>(startInPreview ? 'preview' : 'write')

  /** Applica una modifica al testo e ripristina la selezione dopo il re-render. */
  const apply = (next: string, selStart: number, selEnd: number) => {
    onChange(next)
    requestAnimationFrame(() => {
      const el = ref.current
      if (!el) return
      el.focus()
      el.setSelectionRange(selStart, selEnd)
    })
  }

  const wrap = (before: string, after = before, placeholder = 'testo') => {
    const el = ref.current
    if (!el) return
    const { selectionStart: s, selectionEnd: e } = el
    const sel = value.slice(s, e) || placeholder
    apply(value.slice(0, s) + before + sel + after + value.slice(e), s + before.length, s + before.length + sel.length)
  }

  /** Prefisso a inizio riga per tutte le righe selezionate. */
  const prefix = (pre: string | ((i: number) => string)) => {
    const el = ref.current
    if (!el) return
    const { selectionStart: s, selectionEnd: e } = el
    const lineStart = value.lastIndexOf('\n', s - 1) + 1
    const block = value.slice(lineStart, e)
    const lines = block.split('\n').map((l, i) => (typeof pre === 'function' ? pre(i) : pre) + l)
    const out = lines.join('\n')
    apply(value.slice(0, lineStart) + out + value.slice(e), s + (typeof pre === 'function' ? pre(0) : pre).length, lineStart + out.length)
  }

  const link = () => {
    const el = ref.current
    if (!el) return
    const { selectionStart: s, selectionEnd: e } = el
    const sel = value.slice(s, e) || 'testo del link'
    const url = 'https://'
    const text = `[${sel}](${url})`
    apply(value.slice(0, s) + text + value.slice(e), s + sel.length + 3, s + sel.length + 3 + url.length)
  }

  const tools = [
    { icon: Bold, label: 'Grassetto (⌘B)', run: () => wrap('**') },
    { icon: Italic, label: 'Corsivo (⌘I)', run: () => wrap('*') },
    { icon: Heading2, label: 'Titolo', run: () => prefix('## ') },
    { icon: Highlighter, label: 'Evidenzia', run: () => wrap('==', '==', 'evidenziato') },
    { icon: List, label: 'Elenco puntato', run: () => prefix('- ') },
    { icon: ListOrdered, label: 'Elenco numerato', run: () => prefix((i) => `${i + 1}. `) },
    { icon: ListChecks, label: 'Checklist', run: () => prefix('- [ ] ') },
    { icon: Quote, label: 'Citazione', run: () => prefix('> ') },
    { icon: MessageSquareQuote, label: 'Blocco evidenziato (callout)', run: () => wrap('> [!TIP]\n> ', '', 'Scrivi qui il suggerimento') },
    { icon: Code, label: 'Codice', run: () => wrap('`') },
    { icon: Link2, label: 'Link (⌘K)', run: link },
  ]

  const onKey = (e: React.KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey)) return
    const k = e.key.toLowerCase()
    if (k === 'b') { e.preventDefault(); wrap('**') }
    else if (k === 'i') { e.preventDefault(); wrap('*') }
    else if (k === 'k') { e.preventDefault(); link() }
  }

  return (
    <div className="rounded-2xl border border-line bg-surface2/50">
      <div className="flex flex-wrap items-center gap-1 border-b border-line px-2 py-1.5">
        <Segmented
          size="sm"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'write', label: 'Scrivi', icon: Pencil },
            { value: 'preview', label: 'Anteprima', icon: Eye },
          ]}
        />
        {mode === 'write' && (
          <div className="ml-1 flex flex-wrap items-center">
            {tools.map((t) => (
              <button key={t.label} type="button" title={t.label} aria-label={t.label} onClick={t.run} className="icon-btn !size-7">
                <t.icon size={15} />
              </button>
            ))}
          </div>
        )}
      </div>
      {mode === 'write' ? (
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKey}
          placeholder={'Scrivi in Markdown…\n\n# Titolo\n**grassetto**, *corsivo*, ==evidenziato==\n- elenchi, [link](https://…)\n> [!TIP] blocchi evidenziati'}
          className="block min-h-[260px] w-full resize-y rounded-b-2xl bg-transparent p-4 font-mono text-[13.5px] leading-relaxed outline-none placeholder:text-muted/60"
        />
      ) : (
        <div className="min-h-[260px] p-4">
          {value.trim() ? <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(value) }} /> : <p className="text-sm text-muted">Niente da mostrare: la nota è vuota.</p>}
        </div>
      )}
    </div>
  )
}
