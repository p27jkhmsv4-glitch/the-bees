// Rendering Markdown sicuro: marked (GFM) + estensioni ==evidenziato== e callout `> [!NOTE|TIP|WARNING|IMPORTANT]`, poi DOMPurify.
import { marked, type TokenizerAndRendererExtension } from 'marked'
import DOMPurify from 'dompurify'

const highlight: TokenizerAndRendererExtension = {
  name: 'highlight',
  level: 'inline',
  start: (src) => src.indexOf('=='),
  tokenizer(src) {
    const m = /^==(?!\s)([^=\n]+?)==/.exec(src)
    if (!m) return undefined
    return { type: 'highlight', raw: m[0], text: m[1], tokens: this.lexer.inlineTokens(m[1]) }
  },
  renderer(token) {
    return `<mark>${this.parser.parseInline(token.tokens ?? [])}</mark>`
  },
}

marked.use({ gfm: true, breaks: true, extensions: [highlight] })

const CALLOUTS: Record<string, string> = { NOTE: 'note', TIP: 'tip', WARNING: 'warning', IMPORTANT: 'important' }

export function renderMarkdown(src: string): string {
  let html = marked.parse(src || '', { async: false }) as string
  // Callout stile GitHub: <blockquote><p>[!TIP]<br>testo</p></blockquote>
  html = html.replace(/<blockquote>\s*<p>\[!(NOTE|TIP|WARNING|IMPORTANT)\](?:<br\s*\/?>|\s)*/gi, (_m, kind: string) => {
    const k = CALLOUTS[kind.toUpperCase()]
    return `<blockquote class="callout callout-${k}"><p><strong class="callout-title">${kind[0]}${kind.slice(1).toLowerCase()}</strong><br>`
  })
  const clean = DOMPurify.sanitize(html, { ADD_ATTR: ['target', 'class'] })
  // Link esterni in nuova scheda
  return clean.replace(/<a /g, '<a target="_blank" rel="noopener noreferrer" ')
}

/** Testo semplice (per anteprime nelle card): rimuove i simboli Markdown principali. */
export function mdExcerpt(src: string, max = 160) {
  const t = src
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^>\s*\[!\w+\]\s*/gm, '')
    .replace(/[#>*_`~=\-\[\]()!]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return t.length > max ? `${t.slice(0, max)}…` : t
}
