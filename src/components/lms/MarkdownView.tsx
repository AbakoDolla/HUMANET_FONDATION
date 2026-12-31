import type { ReactNode } from 'react'

export type MarkdownAsset = { id: string; url: string; originalName?: string }

function renderInline(text: string, assets: Record<string, MarkdownAsset>, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const pattern = /(!\[[^\]]*\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|==[^=]+==|\[[^\]]+\]\([^)]+\))/g
  let last = 0
  let index = 0
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0
    if (start > last) nodes.push(text.slice(last, start))
    const token = match[0]
    const key = `${keyPrefix}-${index++}`
    if (token.startsWith('![')) {
      const parts = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(token)
      const alt = parts?.[1] ?? ''
      const target = parts?.[2]?.trim() ?? ''
      if (target.startsWith('asset:')) {
        const asset = assets[target.slice('asset:'.length)]
        if (asset) {
          nodes.push(<img key={key} className="lms-inline-image" src={asset.url} alt={alt || asset.originalName || 'Illustration'} loading="lazy" />)
        } else {
          nodes.push(<span key={key} className="lms-missing-image">[Image indisponible]</span>)
        }
      } else {
        nodes.push(<span key={key} className="lms-missing-image">[Image non autorisée]</span>)
      }
    } else if (token.startsWith('**')) {
      nodes.push(<strong key={key}>{renderInline(token.slice(2, -2), assets, key)}</strong>)
    } else if (token.startsWith('==')) {
      nodes.push(<mark key={key}>{renderInline(token.slice(2, -2), assets, key)}</mark>)
    } else if (token.startsWith('`')) {
      nodes.push(<code key={key} className="lms-inline-code">{token.slice(1, -1)}</code>)
    } else if (token.startsWith('*')) {
      nodes.push(<em key={key}>{renderInline(token.slice(1, -1), assets, key)}</em>)
    } else if (token.startsWith('[')) {
      const parts = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)
      const label = parts?.[1] ?? token
      const href = parts?.[2]?.trim() ?? ''
      if (/^https?:\/\//i.test(href)) {
        nodes.push(<a key={key} href={href} target="_blank" rel="noopener noreferrer">{label}</a>)
      } else {
        nodes.push(label)
      }
    } else {
      nodes.push(token)
    }
    last = start + token.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

function splitTableRow(line: string) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim())
}

export function MarkdownView({ content, images = [], className = '' }: {
  content: string
  images?: MarkdownAsset[]
  className?: string
}) {
  const assetMap: Record<string, MarkdownAsset> = {}
  for (const image of images) assetMap[image.id] = image
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let index = 0
  let blockKey = 0

  while (index < lines.length) {
    const line = lines[index]
    if (!line.trim()) { index += 1; continue }

    if (line.trimStart().startsWith('```')) {
      const code: string[] = []
      index += 1
      while (index < lines.length && !lines[index].trimStart().startsWith('```')) {
        code.push(lines[index])
        index += 1
      }
      if (index < lines.length) index += 1
      blocks.push(<pre key={blockKey++} className="lms-code-block"><code>{code.join('\n')}</code></pre>)
      continue
    }

    const heading = /^(#{1,3})\s+(.+)$/.exec(line)
    if (heading) {
      const level = heading[1].length
      const inline = renderInline(heading[2], assetMap, `h${blockKey++}`)
      if (level === 1) blocks.push(<h2 key={blockKey++}>{inline}</h2>)
      else if (level === 2) blocks.push(<h3 key={blockKey++}>{inline}</h3>)
      else blocks.push(<h4 key={blockKey++}>{inline}</h4>)
      index += 1
      continue
    }

    if (line.trimStart().startsWith('>')) {
      const quote: string[] = []
      while (index < lines.length && lines[index].trimStart().startsWith('>')) {
        quote.push(lines[index].trimStart().replace(/^>\s?/, ''))
        index += 1
      }
      blocks.push(<blockquote key={blockKey++}>{renderInline(quote.join(' '), assetMap, `q${blockKey}`)}</blockquote>)
      continue
    }

    if (line.includes('|') && index + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[index + 1])) {
      const header = splitTableRow(line)
      index += 2
      const rows: string[][] = []
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
        rows.push(splitTableRow(lines[index]))
        index += 1
      }
      blocks.push(
        <div key={blockKey++} className="lms-table-wrap">
          <table className="lms-table">
            <thead><tr>{header.map((cell, cellIndex) => <th key={cellIndex}>{renderInline(cell, assetMap, `th${blockKey}-${cellIndex}`)}</th>)}</tr></thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{renderInline(cell, assetMap, `td${blockKey}-${rowIndex}-${cellIndex}`)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>,
      )
      continue
    }

    const bullet = /^\s*[-*]\s+(.+)$/.exec(line)
    const ordered = /^\s*\d+[.)]\s+(.+)$/.exec(line)
    if (bullet || ordered) {
      const isOrdered = Boolean(ordered)
      const items: string[] = []
      while (index < lines.length) {
        const match = isOrdered ? /^\s*\d+[.)]\s+(.+)$/.exec(lines[index]) : /^\s*[-*]\s+(.+)$/.exec(lines[index])
        if (!match) break
        items.push(match[1])
        index += 1
      }
      const listItems = items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item, assetMap, `li${blockKey}-${itemIndex}`)}</li>)
      blocks.push(isOrdered
        ? <ol key={blockKey++} className="lms-list">{listItems}</ol>
        : <ul key={blockKey++} className="lms-list">{listItems}</ul>)
      continue
    }

    const paragraph: string[] = [line.trim()]
    index += 1
    while (index < lines.length && lines[index].trim()
      && !/^(#{1,3})\s+/.test(lines[index])
      && !lines[index].trimStart().startsWith('>')
      && !/^\s*[-*]\s+/.test(lines[index])
      && !/^\s*\d+[.)]\s+/.test(lines[index])
      && !lines[index].trimStart().startsWith('```')
      && !(lines[index].includes('|') && index + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[index + 1]))) {
      paragraph.push(lines[index].trim())
      index += 1
    }
    blocks.push(<p key={blockKey++}>{renderInline(paragraph.join(' '), assetMap, `p${blockKey}`)}</p>)
  }

  return <div className={`lms-markdown ${className}`.trim()}>{blocks.length > 0 ? blocks : <p className="lms-empty-text">Aucun contenu.</p>}</div>
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} o`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`
}

export function formatDuration(seconds: number | null | undefined) {
  const total = Math.max(0, Math.floor(seconds ?? 0))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60)
    return `${hours} h ${String(minutes % 60).padStart(2, '0')} min`
  }
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

export function MarkdownToolbar({ onInsert }: { onInsert: (before: string, after?: string, placeholder?: string) => void }) {
  const buttons: { label: string; title: string; before: string; after?: string; placeholder?: string }[] = [
    { label: 'H1', title: 'Titre 1', before: '# ', placeholder: 'Titre' },
    { label: 'H2', title: 'Titre 2', before: '## ', placeholder: 'Sous-titre' },
    { label: 'G', title: 'Gras', before: '**', after: '**', placeholder: 'texte en gras' },
    { label: 'I', title: 'Italique', before: '*', after: '*', placeholder: 'texte en italique' },
    { label: 'Surligner', title: 'Mise en évidence', before: '==', after: '==', placeholder: 'passage important' },
    { label: '• Liste', title: 'Liste à puces', before: '- ', placeholder: 'élément' },
    { label: '1. Liste', title: 'Liste numérotée', before: '1. ', placeholder: 'élément' },
    { label: 'Citation', title: 'Citation', before: '> ', placeholder: 'citation' },
    { label: 'Code', title: 'Bloc de code', before: '```\n', after: '\n```', placeholder: 'code' },
    { label: 'Lien', title: 'Lien hypertexte', before: '[', after: '](https://exemple.org)', placeholder: 'texte du lien' },
    { label: 'Tableau', title: 'Tableau', before: '| Colonne 1 | Colonne 2 |\n| --- | --- |\n| ', after: ' |  |', placeholder: 'valeur' },
  ]
  return (
    <div className="lms-toolbar" role="toolbar" aria-label="Mise en forme du texte">
      {buttons.map((button) => (
        <button key={button.label} type="button" className="lms-toolbar__btn" title={button.title} aria-label={button.title} onClick={() => onInsert(button.before, button.after, button.placeholder)}>
          {button.label}
        </button>
      ))}
    </div>
  )
}

