import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minus,
  Plus,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'

import { accountStatusLabel } from '@/lib/genealogy-schema'
import { formatLongDate, initials } from '@/lib/member-format'

export type GenealogyTreeNode = {
  userId: string
  humanetId: string
  firstName: string
  lastName: string
  photoUrl: string | null
  joinedAt: string
  accountStatus: 'active' | 'suspended'
  sponsorUserId: string | null
  positionLevel?: number | null
  relation?: string | null
  isRoot?: boolean
}

const NODE_W = 214
const NODE_H = 82
const GAP_X = 24
const GAP_Y = 86
const PAD = 32

function hasChildrenMap(nodes: GenealogyTreeNode[]) {
  const ids = new Set(nodes.map((node) => node.userId))
  const counts = new Map<string, number>()
  for (const node of nodes) {
    if (!node.sponsorUserId || node.sponsorUserId === node.userId || !ids.has(node.sponsorUserId)) continue
    counts.set(node.sponsorUserId, (counts.get(node.sponsorUserId) ?? 0) + 1)
  }
  return counts
}

function initialExpanded(nodes: GenealogyTreeNode[], meId: string | null) {
  const expanded = new Set<string>()
  const counts = hasChildrenMap(nodes)
  if (nodes.length <= 80) {
    for (const [id] of counts) expanded.add(id)
    return expanded
  }
  const byId = new Map(nodes.map((node) => [node.userId, node]))
  for (const node of nodes) {
    if (!node.sponsorUserId || !byId.has(node.sponsorUserId)) {
      if (counts.has(node.userId)) expanded.add(node.userId)
    }
  }
  let cursor = meId
  let guard = 0
  while (cursor && guard < 10000) {
    expanded.add(cursor)
    cursor = byId.get(cursor)?.sponsorUserId ?? null
    guard += 1
  }
  return expanded
}

export function GenealogyTree({
  nodes,
  meId = null,
  selectedId,
  onSelect,
  tone = 'light',
  showDetail = true,
  title,
  subtitle,
}: {
  nodes: GenealogyTreeNode[]
  meId?: string | null
  selectedId?: string | null
  onSelect?: (id: string) => void
  tone?: 'light' | 'dark'
  showDetail?: boolean
  title?: string
  subtitle?: string
}) {
  const nodeSignature = useMemo(
    () => nodes.map((node) => `${node.userId}:${node.sponsorUserId ?? ''}`).join('|'),
    [nodes],
  )
  const [expanded, setExpanded] = useState<Set<string>>(() => initialExpanded(nodes, meId))
  const [internalSelected, setInternalSelected] = useState<string | null>(meId)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const viewportRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null)

  useEffect(() => {
    setExpanded(initialExpanded(nodes, meId))
  }, [nodeSignature, meId])

  useEffect(() => {
    if (selectedId === undefined) setInternalSelected(meId)
  }, [meId, selectedId])

  const activeSelected = selectedId !== undefined ? selectedId : internalSelected
  const selectNode = (id: string) => {
    if (onSelect) onSelect(id)
    else setInternalSelected(id)
  }

  const { childCounts, childrenMap } = useMemo(() => {
    const byId = new Map(nodes.map((node) => [node.userId, node]))
    const children = new Map<string, string[]>()
    const counts = new Map<string, number>()
    for (const node of nodes) {
      if (!node.sponsorUserId || node.sponsorUserId === node.userId || !byId.has(node.sponsorUserId)) continue
      const list = children.get(node.sponsorUserId) ?? []
      list.push(node.userId)
      children.set(node.sponsorUserId, list)
      counts.set(node.sponsorUserId, (counts.get(node.sponsorUserId) ?? 0) + 1)
    }
    return { childCounts: counts, childrenMap: children }
  }, [nodes])

  const layout = useMemo(() => {
    const byId = new Map(nodes.map((node) => [node.userId, node]))
    const roots = nodes.filter((node) =>
      !node.sponsorUserId || node.sponsorUserId === node.userId || !byId.has(node.sponsorUserId))
    if (roots.length === 0 && nodes.length > 0) roots.push(nodes[0])

    const widths = new Map<string, number>()
    const subtreeWidth = (id: string, visiting: Set<string>): number => {
      const cached = widths.get(id)
      if (cached !== undefined) return cached
      if (visiting.has(id)) return NODE_W
      visiting.add(id)
      const kids = expanded.has(id) ? (childrenMap.get(id) ?? []) : []
      let total = 0
      let count = 0
      for (const kid of kids) {
        if (visiting.has(kid)) continue
        total += subtreeWidth(kid, visiting)
        count += 1
      }
      visiting.delete(id)
      const width = count > 0 ? Math.max(NODE_W, total + GAP_X * (count - 1)) : NODE_W
      widths.set(id, width)
      return width
    }

    const placed = new Map<string, { x: number; y: number }>()
    const place = (id: string, left: number, top: number, ancestors: Set<string>) => {
      if (placed.has(id)) return
      const width = widths.get(id) ?? subtreeWidth(id, new Set())
      const x = left + width / 2
      placed.set(id, { x, y: top })
      const kids = expanded.has(id) ? (childrenMap.get(id) ?? []) : []
      const valid = kids.filter((kid) => !ancestors.has(kid) && !placed.has(kid))
      if (valid.length === 0) return
      let total = 0
      for (const kid of valid) total += widths.get(kid) ?? subtreeWidth(kid, new Set())
      total += GAP_X * (valid.length - 1)
      let cursor = left + (width - total) / 2
      const nextAncestors = new Set(ancestors)
      nextAncestors.add(id)
      for (const kid of valid) {
        const kidWidth = widths.get(kid) ?? subtreeWidth(kid, new Set())
        place(kid, cursor, top + NODE_H + GAP_Y, nextAncestors)
        cursor += kidWidth + GAP_X
      }
    }

    let cursorX = PAD
    for (const root of roots) {
      if (placed.has(root.userId)) continue
      const width = subtreeWidth(root.userId, new Set())
      place(root.userId, cursorX, PAD, new Set())
      cursorX += width + GAP_X
    }
    for (const node of nodes) {
      if (placed.has(node.userId)) continue
      const width = subtreeWidth(node.userId, new Set())
      place(node.userId, cursorX, PAD, new Set())
      cursorX += width + GAP_X
    }

    const items = nodes
      .filter((node) => placed.has(node.userId))
      .map((node) => ({ ...node, ...placed.get(node.userId)! }))
    const maxY = items.reduce((max, item) => Math.max(max, item.y), PAD)
    const canvasWidth = Math.max(320, cursorX - GAP_X + PAD)
    const canvasHeight = Math.max(170, maxY + NODE_H + PAD)
    return { items, canvasWidth, canvasHeight, placed }
  }, [childrenMap, expanded, nodes])

  const { items, canvasWidth, canvasHeight, placed } = layout
  const layoutKey = useMemo(
    () => `${items.map((item) => `${item.userId}>${item.sponsorUserId ?? ''}`).join('|')}#${canvasWidth}x${canvasHeight}`,
    [items, canvasWidth, canvasHeight],
  )

  const fitAll = useCallback(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const rect = viewport.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const scale = Math.min((rect.width - 32) / canvasWidth, (rect.height - 32) / canvasHeight, 1)
    const nextZoom = Math.max(0.2, Math.min(1.25, scale))
    setZoom(nextZoom)
    setPan({
      x: (rect.width - canvasWidth * nextZoom) / 2,
      y: Math.max(12, (rect.height - canvasHeight * nextZoom) / 2),
    })
  }, [canvasHeight, canvasWidth])

  const focusOn = useCallback((focusId: string) => {
    const viewport = viewportRef.current
    const position = placed.get(focusId)
    if (!viewport || !position) return
    const rect = viewport.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    setPan({ x: rect.width / 2 - position.x * zoom, y: rect.height / 2 - position.y * zoom })
  }, [placed, zoom])

  useEffect(() => {
    fitAll()
  }, [layoutKey, fitAll])

  useEffect(() => {
    const onResize = () => fitAll()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [fitAll])

  const zoomBy = (delta: number) => {
    const viewport = viewportRef.current
    const rect = viewport?.getBoundingClientRect()
    const nextZoom = Math.max(0.2, Math.min(2.2, Number((zoom + delta).toFixed(2))))
    if (!rect) {
      setZoom(nextZoom)
      return
    }
    const centerX = rect.width / 2
    const centerY = rect.height / 2
    const ratio = nextZoom / zoom
    setPan((previous) => ({
      x: centerX - (centerX - previous.x) * ratio,
      y: centerY - (centerY - previous.y) * ratio,
    }))
    setZoom(nextZoom)
  }

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest('button')) return
    dragRef.current = { startX: event.clientX, startY: event.clientY, panX: pan.x, panY: pan.y }
    setDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    setPan({
      x: drag.panX + event.clientX - drag.startX,
      y: drag.panY + event.clientY - drag.startY,
    })
  }
  const endDrag = () => {
    dragRef.current = null
    setDragging(false)
  }
  const onWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    zoomBy(event.deltaY > 0 ? -0.12 : 0.12)
  }

  const toggle = (id: string) => {
    setExpanded((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const nodeById = useMemo(() => new Map(items.map((item) => [item.userId, item])), [items])
  const selectedNode = activeSelected ? nodeById.get(activeSelected) ?? null : null

  const edges = items.flatMap((item) => {
    if (!item.sponsorUserId) return []
    const parent = item.sponsorUserId === item.userId ? null : nodeById.get(item.sponsorUserId)
    if (!parent) return []
    const startX = parent.x
    const startY = parent.y + NODE_H
    const endX = item.x
    const endY = item.y
    const midY = startY + (endY - startY) / 2
    return [{
      key: `${parent.userId}-${item.userId}`,
      d: `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`,
    }]
  })

  return (
    <div className={`g-tree g-tree--${tone}`}>
      {(title || subtitle) && (
        <div className="g-tree__head">
          {title && <h3>{title}</h3>}
          {subtitle && <p>{subtitle}</p>}
        </div>
      )}
      <div className="g-tree__toolbar">
        <div className="g-tree__legend" aria-hidden="true">
          <span><i className="g-dot g-dot--me" /> Vous</span>
          <span><i className="g-dot g-dot--direct" /> Parrain direct</span>
          <span><i className="g-dot g-dot--ancestor" /> Ascendance</span>
          <span><i className="g-dot g-dot--downline" /> Descendance</span>
        </div>
        <div className="g-tree__controls">
          <button type="button" onClick={() => zoomBy(-0.15)} aria-label="Zoom arrière" title="Zoom arrière">
            <ZoomOut size={16} aria-hidden="true" />
          </button>
          <span className="g-tree__zoom" aria-live="polite">{Math.round(zoom * 100)} %</span>
          <button type="button" onClick={() => zoomBy(0.15)} aria-label="Zoom avant" title="Zoom avant">
            <ZoomIn size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => { if (meId) focusOn(meId); else fitAll() }}
            title={meId ? 'Recentrer sur moi' : 'Recentrer l’arbre'}
          >
            <Maximize2 size={15} aria-hidden="true" /> <span>Recentrer</span>
          </button>
        </div>
      </div>

      <div
        ref={viewportRef}
        className={`g-tree__viewport${dragging ? ' is-dragging' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onWheel={onWheel}
        role="application"
        aria-label="Arbre généalogique interactif. Glissez pour déplacer, utilisez les boutons de zoom."
      >
        {items.length === 0 ? (
          <p className="g-tree__empty">Aucun membre à afficher dans l’arbre.</p>
        ) : (
          <div
            className="g-tree__canvas"
            style={{
              width: canvasWidth,
              height: canvasHeight,
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            }}
          >
            <svg
              className="g-tree__edges"
              width={canvasWidth}
              height={canvasHeight}
              viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
              aria-hidden="true"
            >
              {edges.map((edge) => (
                <path key={edge.key} d={edge.d} fill="none" strokeWidth="2" strokeLinecap="round" />
              ))}
            </svg>
            {items.map((item) => {
              const isMe = item.userId === meId
              const isSelected = item.userId === activeSelected
              const isDirect = item.relation === 'Parrain direct'
              const isAncestor = Boolean(item.relation)
              const kids = childCounts.get(item.userId) ?? 0
              const isExpanded = expanded.has(item.userId)
              const meta = item.relation
                ?? (item.positionLevel ? `Niveau ${item.positionLevel}` : 'Membre du réseau')
              return (
                <div
                  key={item.userId}
                  className={[
                    'g-node',
                    isMe ? 'is-me' : '',
                    isSelected ? 'is-selected' : '',
                    isDirect ? 'is-direct' : '',
                    isAncestor && !isDirect ? 'is-ancestor' : '',
                    !isAncestor && !isMe ? 'is-downline' : '',
                    item.accountStatus === 'suspended' ? 'is-suspended' : '',
                    item.isRoot ? 'is-root' : '',
                  ].filter(Boolean).join(' ')}
                  style={{ left: item.x - NODE_W / 2, top: item.y, width: NODE_W, height: NODE_H }}
                >
                  <button
                    type="button"
                    className="g-node__main"
                    onClick={() => selectNode(item.userId)}
                    aria-pressed={isSelected}
                    aria-label={`${item.firstName} ${item.lastName}, ${item.humanetId}${isMe ? ', vous' : ''}${meta ? `, ${meta}` : ''}`}
                  >
                    <span className="g-node__avatar" aria-hidden="true">
                      {item.photoUrl
                        ? <img src={item.photoUrl} alt="" loading="lazy" />
                        : initials(item.firstName, item.lastName)}
                    </span>
                    <span className="g-node__copy">
                      <strong>{item.firstName} {item.lastName}</strong>
                      <small>{item.humanetId}</small>
                      <em>{isMe ? 'Vous · Position actuelle' : meta}</em>
                    </span>
                  </button>
                  {kids > 0 && (
                    <button
                      type="button"
                      className="g-node__toggle"
                      onClick={() => toggle(item.userId)}
                      aria-expanded={isExpanded}
                      aria-label={isExpanded
                        ? `Réduire la branche de ${item.firstName} ${item.lastName} (${kids} filleul${kids > 1 ? 's' : ''} direct${kids > 1 ? 's' : ''})`
                        : `Développer la branche de ${item.firstName} ${item.lastName} (${kids} filleul${kids > 1 ? 's' : ''} direct${kids > 1 ? 's' : ''})`}
                      title={isExpanded ? 'Réduire la branche' : 'Développer la branche'}
                    >
                      {isExpanded ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
                      <span>{kids}</span>
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
        <p className="g-tree__hint">
          <Minus size={12} aria-hidden="true" /> Glissez le fond pour déplacer · Ctrl + molette ou boutons pour zoomer
          <Plus size={12} aria-hidden="true" />
        </p>
      </div>

      {showDetail && selectedNode && (
        <div className="g-tree__detail" aria-live="polite">
          <span className="g-tree__detail-avatar" aria-hidden="true">
            {selectedNode.photoUrl
              ? <img src={selectedNode.photoUrl} alt="" loading="lazy" />
              : initials(selectedNode.firstName, selectedNode.lastName)}
          </span>
          <div>
            <strong>{selectedNode.firstName} {selectedNode.lastName}{selectedNode.userId === meId ? ' · Vous' : ''}</strong>
            <small>{selectedNode.humanetId}</small>
            <p>
              {selectedNode.relation ?? (selectedNode.positionLevel ? `Position : niveau ${selectedNode.positionLevel}` : 'Membre du réseau')}
              {' · '}Inscrit le {formatLongDate(selectedNode.joinedAt)}
              {' · '}Compte {accountStatusLabel(selectedNode.accountStatus).toLowerCase()}
            </p>
          </div>
        </div>
      )}
      {showDetail && !selectedNode && items.length > 0 && (
        <p className="g-tree__hint g-tree__hint--detail">Touchez un membre dans l’arbre pour afficher ses informations.</p>
      )}
    </div>
  )
}
