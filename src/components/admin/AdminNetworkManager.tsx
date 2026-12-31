import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  GitFork,
  History,
  Info,
  Lock,
  Network,
  Pencil,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react'

import {
  AdminCard,
  AdminEmpty,
  AdminLoading,
  AdminModal,
  Pagination,
  StatusPill,
  formatDateTimeSafe,
} from '@/components/admin/admin-ui'
import type { RunAdminCommand } from '@/components/admin/types'
import { GenealogyTree, type GenealogyTreeNode } from '@/components/GenealogyTree'
import {
  accountStatusLabel,
  type AdminNetworkMember,
  type AdminNetworkSnapshot,
} from '@/lib/genealogy-schema'
import { initials } from '@/lib/member-format'

const PAGE_SIZE = 8

type Anomaly = {
  id: string
  severity: 'critical' | 'warning'
  memberId: string
  title: string
  detail: string
}

function detectAnomalies(members: AdminNetworkMember[]): Anomaly[] {
  const byId = new Map(members.map((member) => [member.userId, member]))
  const anomalies: Anomaly[] = []
  const seenIds = new Set<string>()
  const push = (item: Anomaly) => {
    if (seenIds.has(item.id)) return
    seenIds.add(item.id)
    anomalies.push(item)
  }

  for (const member of members) {
    if (member.sponsorUserId === member.userId) {
      push({
        id: `self-${member.userId}`,
        severity: 'critical',
        memberId: member.userId,
        title: 'Auto-parrainage',
        detail: `${member.firstName} ${member.lastName} est enregistré comme son propre parrain.`,
      })
    } else if (member.sponsorUserId && !byId.has(member.sponsorUserId)) {
      push({
        id: `missing-${member.userId}`,
        severity: 'critical',
        memberId: member.userId,
        title: 'Parrain introuvable',
        detail: `${member.firstName} ${member.lastName} référence un parrain qui n’existe pas dans les profils.`,
      })
    }
    if (member.relationStatus === 'revoked') {
      push({
        id: `revoked-${member.userId}`,
        severity: 'warning',
        memberId: member.userId,
        title: 'Relation marquée comme révoquée',
        detail: `${member.firstName} ${member.lastName} possède une relation de parrainage au statut révoqué.`,
      })
    }
    if (member.accountStatus === 'active' && member.sponsorUserId) {
      const sponsor = byId.get(member.sponsorUserId)
      if (sponsor && sponsor.accountStatus === 'suspended') {
        push({
          id: `suspended-sponsor-${member.userId}`,
          severity: 'warning',
          memberId: member.userId,
          title: 'Parrain suspendu',
          detail: `${member.firstName} ${member.lastName} est actif alors que son parrain ${sponsor.firstName} ${sponsor.lastName} est suspendu.`,
        })
      }
    }
  }

  const globallyVisited = new Set<string>()
  for (const member of members) {
    if (globallyVisited.has(member.userId)) continue
    const path: string[] = []
    const localIndex = new Map<string, number>()
    let cursor: string | null = member.userId
    let guard = 0
    while (cursor && byId.has(cursor) && guard < 10000) {
      if (localIndex.has(cursor)) {
        const cycle = path.slice(localIndex.get(cursor)!)
        const names = cycle.map((id) => {
          const person = byId.get(id)!
          return `${person.firstName} ${person.lastName} (${person.humanetId})`
        })
        push({
          id: `cycle-${[...cycle].sort().join('-')}`,
          severity: 'critical',
          memberId: cycle[0],
          title: 'Relation circulaire',
          detail: `Boucle de parrainage détectée : ${names.join(' → ')} → ${names[0]}.`,
        })
        break
      }
      if (globallyVisited.has(cursor)) break
      localIndex.set(cursor, path.length)
      path.push(cursor)
      cursor = byId.get(cursor)?.sponsorUserId ?? null
      guard += 1
    }
    for (const id of path) globallyVisited.add(id)
  }

  return anomalies
}

function computeTreeData(members: AdminNetworkMember[]) {
  const ids = new Set(members.map((member) => member.userId))
  const childMap = new Map<string, string[]>()
  for (const member of members) {
    if (!member.sponsorUserId || member.sponsorUserId === member.userId || !ids.has(member.sponsorUserId)) continue
    const list = childMap.get(member.sponsorUserId) ?? []
    list.push(member.userId)
    childMap.set(member.sponsorUserId, list)
  }
  const roots = members.filter((member) =>
    !member.sponsorUserId || member.sponsorUserId === member.userId || !ids.has(member.sponsorUserId))
  const depthMap = new Map<string, number>()
  const queue = roots.map((member) => ({ id: member.userId, level: 1 }))
  let guard = 0
  while (queue.length > 0 && guard < 10000) {
    const current = queue.shift()!
    guard += 1
    if (depthMap.has(current.id)) continue
    depthMap.set(current.id, current.level)
    for (const child of childMap.get(current.id) ?? []) {
      if (!depthMap.has(child)) queue.push({ id: child, level: current.level + 1 })
    }
  }
  for (const member of members) {
    if (!depthMap.has(member.userId)) depthMap.set(member.userId, 1)
  }
  return { childMap, roots, depthMap }
}

export function AdminNetworkManagerView({
  network, loading, error, commandError, run, busy, onRetry,
}: {
  network: AdminNetworkSnapshot | null
  loading: boolean
  error: string
  commandError?: string
  run: RunAdminCommand
  busy: boolean
  onRetry: () => void
}) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [correctOpen, setCorrectOpen] = useState(false)
  const [candidateQuery, setCandidateQuery] = useState('')
  const [newSponsorId, setNewSponsorId] = useState('')
  const [reason, setReason] = useState('')
  const [localError, setLocalError] = useState('')
  const [failed, setFailed] = useState(false)

  const members = useMemo(() => network?.members ?? [], [network])
  const memberById = useMemo(() => new Map(members.map((member) => [member.userId, member])), [members])

  useEffect(() => {
    if (!network) return
    setSelectedId((current) => {
      if (current && network.members.some((member) => member.userId === current)) return current
      const firstRoot = network.members.find((member) => !member.sponsorUserId)
      return firstRoot?.userId ?? network.members[0]?.userId ?? null
    })
  }, [network])

  const { childMap, roots, depthMap } = useMemo(() => computeTreeData(members), [members])
  const descendantCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const member of members) {
      const visited = new Set<string>([member.userId])
      const stack = [...(childMap.get(member.userId) ?? [])]
      let count = 0
      while (stack.length > 0) {
        const next = stack.pop()!
        if (visited.has(next)) continue
        visited.add(next)
        count += 1
        stack.push(...(childMap.get(next) ?? []))
      }
      counts.set(member.userId, count)
    }
    return counts
  }, [childMap, members])
  const anomalies = useMemo(() => detectAnomalies(members), [members])
  const selected = selectedId ? memberById.get(selectedId) ?? null : null

  const treeNodes = useMemo<GenealogyTreeNode[]>(() => members.map((member) => ({
    userId: member.userId,
    humanetId: member.humanetId,
    firstName: member.firstName,
    lastName: member.lastName,
    photoUrl: member.photoUrl,
    joinedAt: member.networkJoinedAt,
    accountStatus: member.accountStatus,
    sponsorUserId: member.sponsorUserId,
    positionLevel: depthMap.get(member.userId) ?? null,
    relation: null,
    isRoot: !member.sponsorUserId,
  })), [depthMap, members])

  const ancestors = useMemo(() => {
    if (!selected) return [] as { member: AdminNetworkMember; distance: number }[]
    const direct: { member: AdminNetworkMember; distance: number }[] = []
    const seen = new Set<string>([selected.userId])
    let cursor = selected.sponsorUserId
    let distance = 1
    let guard = 0
    while (cursor && memberById.has(cursor) && !seen.has(cursor) && guard < 10000) {
      seen.add(cursor)
      const sponsor = memberById.get(cursor)!
      direct.push({ member: sponsor, distance })
      cursor = sponsor.sponsorUserId
      distance += 1
      guard += 1
    }
    return direct.reverse()
  }, [memberById, selected])

  const descendants = useMemo(() => {
    if (!selected) return [] as { member: AdminNetworkMember; depth: number }[]
    const result: { member: AdminNetworkMember; depth: number }[] = []
    const visited = new Set<string>([selected.userId])
    const queue: { id: string; depth: number }[] = (childMap.get(selected.userId) ?? []).map((id) => ({ id, depth: 1 }))
    let guard = 0
    while (queue.length > 0 && guard < 10000) {
      const current = queue.shift()!
      guard += 1
      if (visited.has(current.id)) continue
      visited.add(current.id)
      const person = memberById.get(current.id)
      if (!person) continue
      result.push({ member: person, depth: current.depth })
      for (const child of childMap.get(current.id) ?? []) {
        if (!visited.has(child)) queue.push({ id: child, depth: current.depth + 1 })
      }
    }
    return result
  }, [childMap, memberById, selected])

  const selectedHistory = useMemo(
    () => (network?.history ?? []).filter((entry) => entry.memberId === selectedId),
    [network, selectedId],
  )

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return members
    return members.filter((member) => {
      const sponsor = member.sponsorUserId ? memberById.get(member.sponsorUserId) : null
      return [
        member.firstName, member.lastName, member.humanetId,
        sponsor?.firstName ?? '', sponsor?.lastName ?? '', sponsor?.humanetId ?? '',
      ].some((value) => value.toLowerCase().includes(term))
    })
  }, [memberById, members, search])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const candidates = useMemo(() => {
    const term = candidateQuery.trim().toLowerCase()
    return members.filter((member) => {
      if (!selected || member.userId === selected.userId) return false
      if (member.userId === selected.sponsorUserId) return false
      if (member.accountStatus !== 'active') return false
      if (!term) return true
      return `${member.firstName} ${member.lastName} ${member.humanetId}`.toLowerCase().includes(term)
    })
  }, [candidateQuery, members, selected])

  const openCorrection = () => {
    setCandidateQuery('')
    setNewSponsorId('')
    setReason('')
    setLocalError('')
    setFailed(false)
    setCorrectOpen(true)
  }

  const submitCorrection = async () => {
    if (!selected) return
    setLocalError('')
    const sponsorId = newSponsorId || null
    if (sponsorId === selected.sponsorUserId) {
      setLocalError('Choisissez un autre parrain ou aucune relation (racine).')
      return
    }
    if (reason.trim().length < 3) {
      setLocalError('Indiquez un motif de correction (3 caractères minimum).')
      return
    }
    if (sponsorId && sponsorId === selected.userId) {
      setLocalError('Un membre ne peut pas être son propre parrain.')
      return
    }
    const ok = await run({
      kind: 'network-sponsor-correct',
      memberId: selected.userId,
      sponsorId,
      reason: reason.trim(),
    })
    if (ok) {
      setCorrectOpen(false)
    } else {
      setFailed(true)
    }
  }

  if (loading && !network) {
    return <AdminLoading label="Chargement de la généalogie du réseau…" />
  }
  if (error && !network) {
    return (
      <div className="ad-page">
        <div className="ad-error-banner" role="alert">{error}</div>
        <button className="ad-btn ad-btn--primary" type="button" onClick={onRetry}>
          <RefreshCw size={15} aria-hidden="true" /> Réessayer
        </button>
      </div>
    )
  }
  if (!network || members.length === 0) {
    return (
      <div className="ad-page">
        <header className="ad-page-head">
          <div>
            <span className="ad-eyebrow">Operations</span>
            <h1>Network Management</h1>
            <p>Généalogie globale, chaînes ascendantes, branches descendantes et historique des relations.</p>
          </div>
        </header>
        <AdminCard>
          <AdminEmpty icon={Network} title="Aucun membre dans le réseau">
            Les relations de parrainage apparaîtront après les inscriptions confirmées.
          </AdminEmpty>
        </AdminCard>
      </div>
    )
  }

  const maxDepth = Math.max(0, ...depthMap.values())
  const linksCount = members.filter((member) => member.sponsorUserId).length
  const currentSponsor = selected?.sponsorUserId ? memberById.get(selected.sponsorUserId) ?? null : null

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Operations</span>
          <h1>Network Management</h1>
          <p>Arbre généalogique global, recherche d’un membre, ascendance, descendance, incohérences et historique. Aucune commission n’est calculée ici.</p>
        </div>
        <span className="ad-stat-chip"><GitFork size={15} aria-hidden="true" /> {members.length} membre{members.length > 1 ? 's' : ''}</span>
      </header>

      <div className="ad-mini-stats">
        <div><span>Membres</span><strong>{members.length}</strong><small>Profils réels</small></div>
        <div><span>Liens de parrainage</span><strong>{linksCount}</strong><small>Relations enregistrées</small></div>
        <div><span>Racines</span><strong>{roots.length}</strong><small>Sans parrain</small></div>
        <div><span>Profondeur maximale</span><strong>{maxDepth}</strong><small>Niveaux sous une racine</small></div>
      </div>

      <AdminCard
        title="Détection des incohérences"
        subtitle="Contrôle des relations réelles enregistrées"
        action={(
          <StatusPill tone={anomalies.length > 0 ? 'amber' : 'green'}>
            {anomalies.length > 0 ? `${anomalies.length} anomalie${anomalies.length > 1 ? 's' : ''}` : 'Aucune anomalie'}
          </StatusPill>
        )}
      >
        {anomalies.length === 0 ? (
          <div className="ad-empty">
            <span className="ad-empty__icon"><CheckCircle2 size={22} aria-hidden="true" /></span>
            <strong>Aucune incohérence détectée</strong>
            <p>Pas d’auto-parrainage, pas de relation circulaire, pas de parrain introuvable ni de relation révoquée.</p>
          </div>
        ) : (
          <ul className="ad-notes">
            {anomalies.map((anomaly) => (
              <li key={anomaly.id}>
                <p>
                  <ShieldAlert size={14} aria-hidden="true" /> <strong>{anomaly.title}</strong> · {anomaly.detail}
                </p>
                <button
                  className="ad-btn ad-btn--ghost ad-btn--small"
                  type="button"
                  onClick={() => setSelectedId(anomaly.memberId)}
                >
                  Étudier ce membre
                </button>
              </li>
            ))}
          </ul>
        )}
      </AdminCard>

      <AdminCard
        title={`${filtered.length} membre${filtered.length > 1 ? 's' : ''}`}
        subtitle="Recherche par nom, matricule ou parrain. Sélectionnez un membre pour ouvrir sa généalogie."
        action={(
          <div className="ad-input-icon">
            <Search size={15} aria-hidden="true" />
            <input
              className="ad-input"
              type="search"
              placeholder="Nom, matricule, parrain…"
              value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1) }}
              aria-label="Rechercher un membre dans le réseau"
            />
          </div>
        )}
      >
        {rows.length > 0 ? (
          <>
            <div className="ad-table-wrap">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Membre</th>
                    <th>Parrain direct</th>
                    <th>Niveau</th>
                    <th>Filleuls directs</th>
                    <th>Descendance</th>
                    <th>Compte</th>
                    <th>Inscription</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((member) => {
                    const sponsor = member.sponsorUserId ? memberById.get(member.sponsorUserId) : null
                    return (
                      <tr key={member.userId} className={member.userId === selectedId ? 'is-selected' : undefined}>
                        <td>
                          <div className="ad-person">
                            <span className="admin-avatar" aria-hidden="true">
                              {member.photoUrl ? <img src={member.photoUrl} alt={`Photo de ${member.firstName} ${member.lastName}`} /> : initials(member.firstName, member.lastName)}
                            </span>
                            <div><strong>{member.firstName} {member.lastName}</strong><small>{member.humanetId}</small></div>
                          </div>
                        </td>
                        <td>{sponsor ? `${sponsor.firstName} ${sponsor.lastName}` : <span className="ad-muted">Aucun (racine)</span>}</td>
                        <td>Niveau {depthMap.get(member.userId) ?? 1}</td>
                        <td>{(childMap.get(member.userId) ?? []).length}</td>
                        <td>{descendantCounts.get(member.userId) ?? 0}</td>
                        <td>
                          <StatusPill tone={member.accountStatus === 'active' ? 'green' : 'red'}>
                            {accountStatusLabel(member.accountStatus)}
                          </StatusPill>
                        </td>
                        <td>{formatDateTimeSafe(member.networkJoinedAt)}</td>
                        <td>
                          <button
                            className={`ad-btn ad-btn--small ${member.userId === selectedId ? 'ad-btn--primary' : 'ad-btn--ghost'}`}
                            type="button"
                            onClick={() => setSelectedId(member.userId)}
                          >
                            Étudier
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} />
          </>
        ) : (
          <AdminEmpty icon={Users} title="Aucun membre ne correspond à la recherche">
            Modifiez le nom, le matricule ou le parrain recherché.
          </AdminEmpty>
        )}
      </AdminCard>

      {selected && (
        <AdminCard
          title={`Généalogie de ${selected.firstName} ${selected.lastName}`}
          subtitle={`${selected.humanetId} · Niveau ${depthMap.get(selected.userId) ?? 1} · ${accountStatusLabel(selected.accountStatus)}`}
          action={(
            <div className="ad-actions ad-actions--wrap">
              {network.canManage ? (
                <button className="ad-btn ad-btn--primary ad-btn--small" type="button" onClick={openCorrection} disabled={busy}>
                  <Pencil size={14} aria-hidden="true" /> Corriger le parrain
                </button>
              ) : (
                <StatusPill tone="slate"><Lock size={12} aria-hidden="true" /> Permission réseau requise</StatusPill>
              )}
            </div>
          )}
        >
          <dl className="ad-defs ad-defs--grid">
            <div><dt>Parrain direct</dt><dd>{currentSponsor ? `${currentSponsor.firstName} ${currentSponsor.lastName} (${currentSponsor.humanetId})` : 'Aucun — racine de la branche'}</dd></div>
            <div><dt>Date d’inscription</dt><dd>{formatDateTimeSafe(selected.joinedAt)}</dd></div>
            <div><dt>Relation créée le</dt><dd>{formatDateTimeSafe(selected.networkJoinedAt)}</dd></div>
            <div><dt>Vérifiée le</dt><dd>{selected.verifiedAt ? formatDateTimeSafe(selected.verifiedAt) : '—'}</dd></div>
            <div><dt>Statut de la relation</dt><dd>{selected.relationStatus === 'active' ? 'Active' : 'Révoquée'}</dd></div>
            <div><dt>Filleuls directs / descendance</dt><dd>{(childMap.get(selected.userId) ?? []).length} direct{(childMap.get(selected.userId) ?? []).length > 1 ? 's' : ''} · {descendants.length} au total</dd></div>
          </dl>

          {!network.canManage && (
            <p className="ad-inline-note">
              <Lock size={13} aria-hidden="true" /> La correction d’une relation exige la permission spécifique « Corriger une relation de parrainage » (network.manage). La consultation reste disponible avec network.view.
            </p>
          )}

          <div className="ad-grid ad-grid--two" style={{ marginTop: 14 }}>
            <div className="ad-subblock" style={{ marginTop: 0 }}>
              <h3>Chaîne ascendante ({ancestors.length})</h3>
              {ancestors.length === 0 ? (
                <p className="ad-muted">Ce membre est à la racine de sa branche : aucun parrain enregistré.</p>
              ) : (
                <ol className="ad-notes">
                  {ancestors.map(({ member, distance }, index) => (
                    <li key={member.userId}>
                      <p>
                        <span className="ad-pill ad-pill--violet">Niveau {index + 1}</span>{' '}
                        <span className="admin-avatar admin-avatar--small" aria-hidden="true">
                          {member.photoUrl ? <img src={member.photoUrl} alt={`Photo de ${member.firstName} ${member.lastName}`} /> : initials(member.firstName, member.lastName)}
                        </span>{' '}
                        <strong>{member.firstName} {member.lastName}</strong>
                        {' · '}{member.humanetId}
                        {' · '}{distance === 1 ? 'Parrain direct' : 'Parrain indirect'}
                      </p>
                      <small>
                        Inscrit le {formatDateTimeSafe(member.joinedAt)} · Compte {accountStatusLabel(member.accountStatus).toLowerCase()}
                        {member.userId !== selected.userId && (
                          <> · <button className="ad-link" type="button" onClick={() => setSelectedId(member.userId)}>Ouvrir sa fiche</button></>
                        )}
                      </small>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="ad-subblock" style={{ marginTop: 0 }}>
              <h3>Branches descendantes ({descendants.length})</h3>
              {descendants.length === 0 ? (
                <p className="ad-muted">Aucun filleul enregistré sous ce membre.</p>
              ) : (
                <div className="ad-table-wrap">
                  <table className="ad-table">
                    <thead>
                      <tr><th>Membre</th><th>Profondeur</th><th>Compte</th><th /></tr>
                    </thead>
                    <tbody>
                      {descendants.map(({ member, depth }) => (
                        <tr key={member.userId}>
                          <td>
                            <div className="ad-person">
                              <span className="admin-avatar" aria-hidden="true">
                                {member.photoUrl ? <img src={member.photoUrl} alt={`Photo de ${member.firstName} ${member.lastName}`} /> : initials(member.firstName, member.lastName)}
                              </span>
                              <div><strong>{member.firstName} {member.lastName}</strong><small>{member.humanetId}</small></div>
                            </div>
                          </td>
                          <td>Niveau {depth}</td>
                          <td>{accountStatusLabel(member.accountStatus)}</td>
                          <td>
                            <button className="ad-btn ad-btn--ghost ad-btn--small" type="button" onClick={() => setSelectedId(member.userId)}>
                              Ouvrir
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="ad-subblock">
            <h3>Historique de parrainage de ce membre</h3>
            {selectedHistory.length === 0 ? (
              <p className="ad-muted">Aucune entrée d’historique pour ce membre.</p>
            ) : (
              <ol className="ad-notes">
                {selectedHistory.map((entry) => (
                  <li key={entry.id}>
                    <p>
                      {entry.action === 'created' ? 'Création à l’inscription' : 'Correction administrative'}
                      {' · '}{entry.previousSponsorName ?? 'Aucun parrain'} → {entry.newSponsorName ?? 'Aucun parrain (racine)'}
                    </p>
                    <small>
                      {formatDateTimeSafe(entry.createdAt)}
                      {entry.changedByName ? ` · Par ${entry.changedByName}` : ' · Système d’inscription'}
                      {entry.reason ? ` · Motif : ${entry.reason}` : ''}
                    </small>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </AdminCard>
      )}

      <AdminCard
        title="Arbre généalogique global"
        subtitle="Toutes les relations réelles. Cliquez sur un nœud pour ouvrir sa fiche, développez ou réduisez les branches, zoomez et déplacez la vue."
      >
        <GenealogyTree
          nodes={treeNodes}
          selectedId={selectedId}
          onSelect={setSelectedId}
          tone="dark"
          showDetail={false}
        />
      </AdminCard>

      <AdminCard
        title="Historique des relations de parrainage"
        subtitle="Créations à l’inscription et corrections administratives. Les 200 dernières entrées."
        action={<span className="ad-stat-chip"><History size={14} aria-hidden="true" /> {network.history.length}</span>}
      >
        {network.history.length === 0 ? (
          <AdminEmpty icon={History} title="Aucun historique">Les créations et corrections de relations apparaîtront ici.</AdminEmpty>
        ) : (
          <div className="ad-table-wrap">
            <table className="ad-table ad-table--audit">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Membre</th>
                  <th>Action</th>
                  <th>Ancien parrain</th>
                  <th>Nouveau parrain</th>
                  <th>Auteur</th>
                  <th>Motif</th>
                </tr>
              </thead>
              <tbody>
                {network.history.map((entry) => (
                  <tr key={entry.id}>
                    <td>{formatDateTimeSafe(entry.createdAt)}</td>
                    <td>
                      <strong>{entry.memberName}</strong>
                      <small>{entry.memberHumanetId}</small>
                    </td>
                    <td>
                      <StatusPill tone={entry.action === 'corrected' ? 'amber' : 'blue'}>
                        {entry.action === 'corrected' ? 'Correction' : 'Création'}
                      </StatusPill>
                    </td>
                    <td>{entry.previousSponsorName ?? <span className="ad-muted">Aucun</span>}</td>
                    <td>{entry.newSponsorName ?? <span className="ad-muted">Aucun (racine)</span>}</td>
                    <td>{entry.changedByName ?? (entry.action === 'created' ? 'Inscription' : 'Administration')}</td>
                    <td className="ad-table__details">{entry.reason ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>

      {correctOpen && selected && (
        <AdminModal
          title={`Corriger le parrain de ${selected.firstName} ${selected.lastName}`}
          subtitle="Action sensible : permission network.manage, motif obligatoire et journal d’audit."
          onClose={busy ? () => {} : () => setCorrectOpen(false)}
          wide
        >
          <div className="ad-error-banner" style={{ marginBottom: 12 }}>
            <Info size={14} aria-hidden="true" /> Parrain actuel : {currentSponsor ? `${currentSponsor.firstName} ${currentSponsor.lastName} (${currentSponsor.humanetId})` : 'aucun (racine)'}.
            La correction est refusée si elle crée un auto-parrainage ou une relation circulaire.
          </div>
          <div className="ad-form">
            <label className="ad-field">
              <span>Rechercher le nouveau parrain</span>
              <div className="ad-input-icon">
                <Search size={15} aria-hidden="true" />
                <input
                  className="ad-input"
                  type="search"
                  placeholder="Nom ou matricule du parrain"
                  value={candidateQuery}
                  onChange={(event) => setCandidateQuery(event.target.value)}
                />
              </div>
            </label>
            <label className="ad-field">
              <span>Nouveau parrain</span>
              <select
                className="ad-select"
                value={newSponsorId}
                onChange={(event) => setNewSponsorId(event.target.value)}
                aria-label="Nouveau parrain"
              >
                <option value="">Aucun parrain (racine de la branche)</option>
                {candidates.map((candidate) => (
                  <option key={candidate.userId} value={candidate.userId}>
                    {candidate.firstName} {candidate.lastName} · {candidate.humanetId}
                  </option>
                ))}
              </select>
            </label>
            {candidates.length === 0 && (
              <p className="ad-muted">Aucun autre membre actif ne correspond à cette recherche.</p>
            )}
            <label className="ad-field">
              <span>Motif de la correction (obligatoire)</span>
              <textarea
                className="ad-textarea"
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Expliquez la raison de cette correction. Ce motif est conservé dans l’historique et le journal d’audit."
              />
            </label>
            {(localError || (failed ? commandError : '')) && (
              <p className="ad-error" role="alert">{localError || commandError}</p>
            )}
            <div className="ad-actions ad-actions--wrap">
              <button
                className="ad-btn ad-btn--primary"
                type="button"
                onClick={() => { void submitCorrection() }}
                disabled={busy || reason.trim().length < 3 || (newSponsorId || null) === selected.sponsorUserId}
              >
                {busy ? 'Enregistrement…' : 'Confirmer la correction'}
              </button>
              <button className="ad-btn ad-btn--ghost" type="button" onClick={() => setCorrectOpen(false)} disabled={busy}>
                Annuler
              </button>
            </div>
          </div>
        </AdminModal>
      )}
    </div>
  )
}
