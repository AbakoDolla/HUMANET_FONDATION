import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import {
  Ban,
  Camera,
  CheckCircle2,
  FileText,
  GraduationCap,
  Info,
  Lock,
  Network as NetworkIcon,
  RotateCcw,
  Search,
  Users,
} from 'lucide-react'

import {
  AdminCard,
  AdminEmpty,
  AdminModal,
  ConfirmDialog,
  Pagination,
  StatusPill,
  formatDateTimeSafe,
  formatLongDate,
} from '@/components/admin/admin-ui'
import type { RunAdminCommand } from '@/components/admin/types'
import type { AdminApplication, AdminMember, AdminSnapshot } from '@/lib/admin-schema'
import { kycStatusLabels, type AdminKycCommand, type KycStatus } from '@/lib/kyc-schema'
import { applicationStatusLabels, formatDateTime, initials } from '@/lib/member-format'
import { PortalError } from '@/lib/portal-api'
import { gradeLabels } from '@/data/badges'
import { participantJourney } from '@/data/program'

const PAGE_SIZE = 8
const portalLabels: Record<string, string> = { save: 'SAVE', 'sci-di': 'SCI-DI', 'copro-ai': 'COPRO-HI' }

function gradeLabel(grade: string) {
  return gradeLabels[grade as keyof typeof gradeLabels] ?? grade
}

function statusTone(status: AdminApplication['status']): 'blue' | 'amber' | 'green' | 'red' {
  if (status === 'acceptee') return 'green'
  if (status === 'refusee') return 'red'
  if (status === 'en_cours') return 'amber'
  return 'blue'
}

function kycTone(status: KycStatus): 'green' | 'red' | 'amber' | 'slate' {
  if (status === 'valide') return 'green'
  if (status === 'refuse') return 'red'
  if (status === 'en_attente') return 'amber'
  return 'slate'
}

export function AdminMembersView({
  snapshot, run, runKyc, uploadPhoto, busy,
}: {
  snapshot: AdminSnapshot
  run: RunAdminCommand
  runKyc: (command: AdminKycCommand) => Promise<boolean>
  uploadPhoto: (userId: string, file: File) => Promise<boolean>
  busy: boolean
}) {
  const canManage = snapshot.admin.permissions.includes('members.manage')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all')
  const [appFilter, setAppFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [confirmAction, setConfirmAction] = useState<'suspend' | 'reactivate' | null>(null)
  const [reason, setReason] = useState('')
  const [kycNote, setKycNote] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const kycByUser = useMemo(() => new Map((snapshot.kyc?.members ?? []).map((entry) => [entry.userId, entry])), [snapshot.kyc])

  useEffect(() => {
    setPhotoError('')
    setPhotoBusy(false)
  }, [selectedId])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return snapshot.members.filter((member) => {
      if (statusFilter === 'active' && member.suspendedAt) return false
      if (statusFilter === 'suspended' && !member.suspendedAt) return false
      if (appFilter !== 'all' && (member.applicationStatus ?? 'aucune') !== appFilter) return false
      if (!term) return true
      return [member.firstName, member.lastName, member.email, member.humanetId, member.country, member.city]
        .some((value) => value.toLowerCase().includes(term))
    })
  }, [snapshot.members, search, statusFilter, appFilter])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const selected = snapshot.members.find((member) => member.userId === selectedId) ?? null

  const closeModal = () => {
    if (busy) return
    setSelectedId(null)
    setConfirmAction(null)
    setReason('')
    setKycNote('')
    setPhotoError('')
  }

  const changeMemberPhoto = async (event: ChangeEvent<HTMLInputElement>, userId: string) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!file) return
    setPhotoError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setPhotoError('Format non autorisé. Utilisez une image JPEG, PNG ou WebP.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('La photo ne doit pas dépasser 5 Mo.')
      return
    }
    setPhotoBusy(true)
    try {
      const ok = await uploadPhoto(userId, file)
      if (!ok) setPhotoError('La photo de profil n’a pas pu être enregistrée.')
    } catch (failure) {
      setPhotoError(failure instanceof PortalError ? failure.message : 'La photo de profil n’a pas pu être envoyée.')
    } finally {
      setPhotoBusy(false)
    }
  }

  const confirmMemberAction = async () => {
    if (!selected || !confirmAction) return
    const ok = confirmAction === 'suspend'
      ? await run({ kind: 'member-suspend', userId: selected.userId, reason: reason.trim() || undefined })
      : await run({ kind: 'member-reactivate', userId: selected.userId })
    if (ok) {
      setConfirmAction(null)
      setReason('')
    }
  }

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Operations</span>
          <h1>Membres</h1>
          <p>Annuaire réel des membres, statut du compte, candidature, réseau et accès.</p>
        </div>
        <span className="ad-stat-chip"><Users size={15} aria-hidden="true" /> {snapshot.members.length} membre{snapshot.members.length > 1 ? 's' : ''}</span>
      </header>

      <AdminCard
        title={`${filtered.length} résultat${filtered.length > 1 ? 's' : ''}`}
        subtitle="Recherche et filtres appliqués aux données réelles"
        action={(
          <div className="ad-actions ad-actions--wrap">
            <div className="ad-input-icon">
              <Search size={15} aria-hidden="true" />
              <input className="ad-input" type="search" placeholder="Nom, e-mail, identifiant, pays…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} aria-label="Rechercher un membre" />
            </div>
            <select className="ad-select" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value as typeof statusFilter); setPage(1) }} aria-label="Filtrer par statut">
              <option value="all">Tous les statuts</option>
              <option value="active">Actifs</option>
              <option value="suspended">Suspendus</option>
            </select>
            <select className="ad-select" value={appFilter} onChange={(event) => { setAppFilter(event.target.value); setPage(1) }} aria-label="Filtrer par candidature">
              <option value="all">Toutes les candidatures</option>
              <option value="aucune">Sans candidature</option>
              <option value="soumise">{applicationStatusLabels.soumise}</option>
              <option value="en_cours">{applicationStatusLabels.en_cours}</option>
              <option value="acceptee">{applicationStatusLabels.acceptee}</option>
              <option value="refusee">{applicationStatusLabels.refusee}</option>
            </select>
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
                    <th>Contact</th>
                    <th>Statut</th>
                    <th>Grade</th>
                    <th>Candidature</th>
                    <th>Vérification</th>
                    <th>Réseau</th>
                    <th>Inscription</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((member) => {
                    const kyc = kycByUser.get(member.userId)
                    return (
                    <tr key={member.userId}>
                      <td>
                        <div className="ad-person">
                          <span className="admin-avatar" aria-hidden="true">
                            {member.photoUrl ? <img src={member.photoUrl} alt={`Photo de ${member.firstName} ${member.lastName}`} /> : initials(member.firstName, member.lastName)}
                          </span>
                          <div><strong>{member.firstName} {member.lastName}</strong><small>{member.humanetId}</small></div>
                        </div>
                      </td>
                      <td><span>{member.email}</span><small>{member.city}, {member.country}</small></td>
                      <td>{member.suspendedAt ? <StatusPill tone="red">Suspendu</StatusPill> : <StatusPill tone="green">Actif</StatusPill>}</td>
                      <td>{gradeLabel(member.grade)}</td>
                      <td>{member.applicationStatus ? <StatusPill tone={statusTone(member.applicationStatus)}>{applicationStatusLabels[member.applicationStatus]}</StatusPill> : <span className="ad-muted">Aucune</span>}</td>
                      <td><StatusPill tone={kycTone(kyc?.kycStatus ?? 'non_depose')}>{kycStatusLabels[kyc?.kycStatus ?? 'non_depose']}</StatusPill></td>
                      <td>{member.directCount} direct{member.directCount > 1 ? 's' : ''}</td>
                      <td>{formatDateTimeSafe(member.createdAt)}</td>
                      <td><button className="ad-btn ad-btn--ghost ad-btn--small" type="button" onClick={() => { setKycNote(''); setSelectedId(member.userId) }}>Consulter</button></td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} />
          </>
        ) : (
          <AdminEmpty icon={Users} title={snapshot.members.length === 0 ? 'Aucun membre inscrit' : 'Aucun membre ne correspond aux filtres'}>
            {snapshot.members.length === 0 ? 'Les membres apparaîtront ici après leur inscription confirmée.' : 'Modifiez la recherche ou les filtres pour élargir les résultats.'}
          </AdminEmpty>
        )}
      </AdminCard>

      {selected && (
        <AdminModal
          title={`${selected.firstName} ${selected.lastName}`}
          subtitle={`${selected.humanetId} · ${selected.email}`}
          onClose={closeModal}
          wide
        >
          <div className="ad-detail-head">
            <span className="admin-avatar admin-avatar--large" aria-hidden="true">
              {selected.photoUrl ? <img src={selected.photoUrl} alt={`Photo de ${selected.firstName} ${selected.lastName}`} /> : initials(selected.firstName, selected.lastName)}
            </span>
            <div>
              <div className="ad-detail-badges">
                {selected.suspendedAt ? <StatusPill tone="red">Suspendu</StatusPill> : <StatusPill tone="green">Actif</StatusPill>}
                <StatusPill tone="blue">{gradeLabel(selected.grade)}</StatusPill>
                {selected.applicationStatus && <StatusPill tone={statusTone(selected.applicationStatus)}>{applicationStatusLabels[selected.applicationStatus]}</StatusPill>}
              </div>
              {selected.suspendedAt && <p className="ad-muted">Suspendu depuis le {formatDateTimeSafe(selected.suspendedAt)}</p>}
            </div>
          </div>

          <dl className="ad-defs ad-defs--grid">
            <div><dt>Adresse électronique</dt><dd>{selected.email}</dd><div className="ad-inline-note">{selected.emailConfirmedAt ? 'Confirmée' : 'Non confirmée'}</div></div>
            <div><dt>Téléphone</dt><dd>{selected.phone}</dd></div>
            <div><dt>Date de naissance</dt><dd>{formatLongDate(selected.birthDate)}</dd></div>
            <div><dt>Pays et ville</dt><dd>{selected.country} · {selected.city}</dd></div>
            <div><dt>Inscription</dt><dd>{formatDateTimeSafe(selected.createdAt)}</dd></div>
            <div><dt>Dernière connexion</dt><dd>{selected.lastSignInAt ? formatDateTimeSafe(selected.lastSignInAt) : 'Jamais'}</dd></div>
            <div><dt>Parrain</dt><dd>{selected.sponsor ? `${selected.sponsor.firstName} ${selected.sponsor.lastName}` : 'Aucun'}</dd></div>
            <div><dt>Filleuls directs</dt><dd>{selected.directCount}</dd></div>
            <div><dt>Badges obtenus</dt><dd>{selected.badges.length}</dd></div>
            <div><dt>Candidature PDHF</dt><dd>{selected.applicationStatus ? `${applicationStatusLabels[selected.applicationStatus]} · ${formatDateTimeSafe(selected.applicationSubmittedAt)}` : 'Non déposée'}</dd></div>
            <div><dt>Étapes PDHF validées</dt><dd>{selected.stages.length} / 11</dd></div>
            <div><dt>Projets enregistrés</dt><dd>{selected.projectsCount}</dd></div>
          </dl>

          <div className="ad-subblock">
            <h3>Accès aux portails</h3>
            <div className="ad-chip-row">
              {selected.access.length > 0
                ? selected.access.map((portal) => <StatusPill tone="cyan" key={portal}>{portalLabels[portal]}</StatusPill>)
                : <span className="ad-muted">Aucun accès accordé.</span>}
            </div>
          </div>

          {(() => {
            const kyc = kycByUser.get(selected.userId) ?? null
            const kycStatus: KycStatus = kyc?.kycStatus ?? 'non_depose'
            return (
              <div className="ad-subblock">
                <h3>Photo de profil et vérification d’identité</h3>
                <div className="ad-detail-head">
                  <span className="admin-avatar admin-avatar--large" aria-hidden="true">
                    {selected.photoUrl ? <img src={selected.photoUrl} alt={`Photo de ${selected.firstName} ${selected.lastName}`} /> : initials(selected.firstName, selected.lastName)}
                  </span>
                  <div>
                    <p className="ad-muted">{selected.photoUrl ? 'Photo de profil enregistrée.' : 'Aucune photo de profil enregistrée.'}</p>
                    {canManage && (
                      <label className="ad-btn ad-btn--ghost ad-btn--small ad-photo-upload">
                        <Camera size={14} aria-hidden="true" />
                        {photoBusy ? 'Envoi…' : selected.photoUrl ? 'Changer la photo de profil' : 'Ajouter une photo de profil'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={busy || photoBusy}
                          onChange={(event) => { void changeMemberPhoto(event, selected.userId) }}
                        />
                      </label>
                    )}
                    {photoError && <p className="ad-error" role="alert">{photoError}</p>}
                  </div>
                </div>
                <dl className="ad-defs ad-defs--grid">
                  <div><dt>Statut de la vérification</dt><dd><StatusPill tone={kycTone(kycStatus)}>{kycStatusLabels[kycStatus]}</StatusPill></dd></div>
                  <div>
                    <dt>Pièce d’identité</dt>
                    <dd>
                      {kyc?.documentUrl
                        ? <a className="ad-link" href={kyc.documentUrl} target="_blank" rel="noreferrer">{kyc.documentType === 'passeport' ? 'Passeport' : 'Carte d’identité'} · ouvrir</a>
                        : <span className="ad-muted">Non déposée</span>}
                    </dd>
                  </div>
                  <div>
                    <dt>Photo faciale</dt>
                    <dd>
                      {kyc?.selfieUrl
                        ? <a className="ad-link" href={kyc.selfieUrl} target="_blank" rel="noreferrer">Ouvrir la photo faciale</a>
                        : <span className="ad-muted">Non déposée</span>}
                    </dd>
                  </div>
                  <div><dt>Envoyé le</dt><dd>{kyc?.submittedAt ? formatDateTimeSafe(kyc.submittedAt) : '—'}</dd></div>
                  <div><dt>Contrôlé le</dt><dd>{kyc?.reviewedAt ? formatDateTimeSafe(kyc.reviewedAt) : '—'}</dd></div>
                  <div><dt>Contrôlé par</dt><dd>{kyc?.reviewerName ?? '—'}</dd></div>
                </dl>
                {kyc?.reviewNote && <p className="ad-inline-note">Motif de refus : {kyc.reviewNote}</p>}
                {canManage ? (
                  kycStatus === 'en_attente' ? (
                    <div className="ad-form">
                      <label className="ad-field">
                        <span>Motif de refus (obligatoire pour un refus)</span>
                        <textarea className="ad-textarea" rows={2} maxLength={500} value={kycNote} onChange={(event) => setKycNote(event.target.value)} placeholder="Ex. : document illisible, photo faciale absente…" />
                      </label>
                      <div className="ad-actions ad-actions--wrap">
                        <button
                          className="ad-btn ad-btn--primary"
                          type="button"
                          disabled={busy || !selected.photoUrl || !kyc?.documentUrl || !kyc?.selfieUrl}
                          onClick={() => { void runKyc({ kind: 'kyc-validate', userId: selected.userId }) }}
                        >
                          <CheckCircle2 size={15} aria-hidden="true" /> Valider l’identité
                        </button>
                        <button
                          className="ad-btn ad-btn--danger"
                          type="button"
                          disabled={busy || kycNote.trim().length < 3}
                          onClick={() => { void runKyc({ kind: 'kyc-reject', userId: selected.userId, note: kycNote.trim() }) }}
                        >
                          Refuser le dossier
                        </button>
                      </div>
                      {(!selected.photoUrl || !kyc?.documentUrl || !kyc?.selfieUrl) && (
                        <p className="ad-muted">Le dossier est incomplet : photo de profil, pièce d’identité et photo faciale sont requises pour valider.</p>
                      )}
                    </div>
                  ) : (
                    <p className="ad-muted">
                      {kycStatus === 'valide' ? 'Identité vérifiée.' : kycStatus === 'refuse' ? 'Dossier refusé. Le membre peut envoyer de nouvelles pièces.' : 'Aucun dossier en attente de vérification.'}
                    </p>
                  )
                ) : (
                  <p className="ad-muted"><Lock size={13} aria-hidden="true" /> La validation nécessite la permission « Suspendre ou réactiver un membre ».</p>
                )}
              </div>
            )
          })()}

          <div className="ad-subblock">
            <h3>Actions autorisées</h3>
            {selected.userId === snapshot.admin.userId && (
              <p className="ad-muted">Vous ne pouvez pas suspendre votre propre compte.</p>
            )}
            {!canManage && (
              <p className="ad-muted"><Lock size={13} aria-hidden="true" /> La suspension et la réactivation nécessitent la permission « Gérer les membres ».</p>
            )}
            {canManage && selected.userId !== snapshot.admin.userId && (
              <div className="ad-actions">
                {selected.suspendedAt ? (
                  <button className="ad-btn ad-btn--primary" type="button" onClick={() => setConfirmAction('reactivate')} disabled={busy}>
                    <RotateCcw size={15} aria-hidden="true" /> Réactiver le membre
                  </button>
                ) : (
                  <button className="ad-btn ad-btn--danger" type="button" onClick={() => setConfirmAction('suspend')} disabled={busy}>
                    <Ban size={15} aria-hidden="true" /> Suspendre le membre
                  </button>
                )}
              </div>
            )}
            <p className="ad-inline-note">
              <Info size={13} aria-hidden="true" /> La modification des données personnelles n’est pas activée depuis ce centre. Les décisions de candidature se font dans Candidatures et les validations dans PDHF.
            </p>
          </div>

          <ConfirmDialog
            open={confirmAction !== null}
            title={confirmAction === 'suspend' ? 'Suspendre ce membre ?' : 'Réactiver ce membre ?'}
            description={confirmAction === 'suspend'
              ? `${selected.firstName} ${selected.lastName} perdra immédiatement l’accès à son espace membre et à ses portails. Ses données sont conservées.`
              : `${selected.firstName} ${selected.lastName} retrouvera l’accès à son espace membre.`}
            confirmLabel={confirmAction === 'suspend' ? 'Suspendre' : 'Réactiver'}
            tone={confirmAction === 'suspend' ? 'danger' : 'primary'}
            busy={busy}
            onConfirm={() => { void confirmMemberAction() }}
            onCancel={() => { setConfirmAction(null); setReason('') }}
          >
            {confirmAction === 'suspend' && (
              <label className="ad-field">
                <span>Motif interne (facultatif)</span>
                <textarea className="ad-textarea" rows={2} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Raison de la suspension, conservée dans le journal d’audit" />
              </label>
            )}
          </ConfirmDialog>
        </AdminModal>
      )}
    </div>
  )
}

function ApplicationModal({
  application, snapshot, run, busy, onClose,
}: {
  application: AdminApplication
  snapshot: AdminSnapshot
  run: RunAdminCommand
  busy: boolean
  onClose: () => void
}) {
  const canManage = snapshot.admin.permissions.includes('applications.manage')
  const [selectedStatus, setSelectedStatus] = useState<AdminApplication['status']>(application.status)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [note, setNote] = useState('')
  const [localError, setLocalError] = useState('')

  useEffect(() => {
    setSelectedStatus(application.status)
  }, [application.status])

  const submitStatus = async () => {
    const ok = await run({ kind: 'application-status', userId: application.userId, status: selectedStatus })
    if (ok) setConfirmOpen(false)
  }

  const submitNote = async () => {
    setLocalError('')
    const body = note.trim()
    if (body.length < 1 || body.length > 1500) {
      setLocalError('La note interne doit contenir entre 1 et 1500 caractères.')
      return
    }
    const ok = await run({ kind: 'application-note', userId: application.userId, body })
    if (ok) setNote('')
  }

  return (
    <AdminModal
      title={`Candidature de ${application.firstName} ${application.lastName}`}
      subtitle={`${application.humanetId} · ${application.email} · déposée le ${formatDateTime(application.submittedAt)}`}
      onClose={busy ? () => {} : onClose}
      wide
    >
      <div className="ad-detail-head">
        <span className="admin-avatar admin-avatar--large" aria-hidden="true">{initials(application.firstName, application.lastName)}</span>
        <div>
          <div className="ad-detail-badges">
            <StatusPill tone={statusTone(application.status)}>{applicationStatusLabels[application.status]}</StatusPill>
            <StatusPill tone="slate">{application.country} · {application.city}</StatusPill>
          </div>
          <p className="ad-muted">Né(e) le {formatLongDate(application.birthDate)} · {application.phone}</p>
        </div>
      </div>

      <dl className="ad-defs ad-defs--grid">
        <div><dt>Étapes PDHF validées</dt><dd>{application.stages.length} / 11</dd></div>
        <div><dt>Accès portails</dt><dd>{application.access.length > 0 ? application.access.map((portal) => portalLabels[portal]).join(', ') : 'Aucun'}</dd></div>
        <div><dt>Devise / centre</dt><dd>PDHF · HUMANET FOUNDATION</dd></div>
        <div><dt>Date de dépôt</dt><dd>{formatDateTimeSafe(application.submittedAt)}</dd></div>
      </dl>

      <div className="ad-subblock">
        <h3>Décision sur la candidature</h3>
        {canManage ? (
          <>
            <div className="ad-actions ad-actions--wrap">
              <label className="ad-field ad-field--inline">
                <span>Statut</span>
                <select className="ad-select" value={selectedStatus} onChange={(event) => setSelectedStatus(event.target.value as AdminApplication['status'])} aria-label="Nouveau statut de la candidature">
                  <option value="soumise">{applicationStatusLabels.soumise}</option>
                  <option value="en_cours">{applicationStatusLabels.en_cours}</option>
                  <option value="acceptee">{applicationStatusLabels.acceptee}</option>
                  <option value="refusee">{applicationStatusLabels.refusee}</option>
                </select>
              </label>
              <button className="ad-btn ad-btn--primary" type="button" onClick={() => setConfirmOpen(true)} disabled={busy || selectedStatus === application.status}>
                Enregistrer la décision
              </button>
            </div>
            {selectedStatus === application.status && <p className="ad-muted">Sélectionnez un nouveau statut pour enregistrer une décision.</p>}
            <p className="ad-inline-note"><Info size={13} aria-hidden="true" /> Chaque décision est enregistrée dans l’historique et le journal d’audit.</p>
          </>
        ) : (
          <p className="ad-muted"><Lock size={13} aria-hidden="true" /> La décision nécessite la permission « Décider et annoter les candidatures ».</p>
        )}
      </div>

      <div className="ad-subblock">
        <h3>Historique des statuts</h3>
        {application.history.length > 0 ? (
          <ol className="ad-timeline ad-timeline--compact">
            {application.history.map((entry, index) => (
              <li key={`${entry.changedAt}-${index}`}>
                <span className="ad-timeline__icon is-decision"><CheckCircle2 size={14} aria-hidden="true" /></span>
                <div>
                  <span className="ad-timeline__date">{formatDateTimeSafe(entry.changedAt)}</span>
                  <strong>{entry.previousStatus ? `${applicationStatusLabels[entry.previousStatus]} → ${applicationStatusLabels[entry.newStatus]}` : `Création : ${applicationStatusLabels[entry.newStatus]}`}</strong>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="ad-muted">Aucun historique disponible.</p>
        )}
      </div>

      <div className="ad-subblock">
        <h3>Commentaires internes protégés</h3>
        <p className="ad-inline-note"><Lock size={13} aria-hidden="true" /> Visibles uniquement par les administrateurs autorisés. Jamais exposés au membre.</p>
        {application.notes.length > 0 ? (
          <ul className="ad-notes">
            {application.notes.map((entry) => (
              <li key={entry.id}>
                <p>{entry.body}</p>
                <small>{entry.authorName} · {formatDateTimeSafe(entry.createdAt)}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ad-muted">Aucune note interne.</p>
        )}
        {canManage && (
          <div className="ad-form">
            <label className="ad-field">
              <span>Nouvelle note interne</span>
              <textarea className="ad-textarea" rows={3} maxLength={1500} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Observation interne sur le dossier" />
            </label>
            {localError && <p className="ad-error" role="alert">{localError}</p>}
            <div className="ad-actions">
              <button className="ad-btn ad-btn--primary ad-btn--small" type="button" onClick={() => { void submitNote() }} disabled={busy || note.trim().length === 0}>
                {busy ? 'Enregistrement…' : 'Ajouter la note'}
              </button>
              <span className="ad-muted">{note.trim().length} / 1500</span>
            </div>
          </div>
        )}
        {snapshot.admin.permissions.includes('pdhf.view') && (
          <p className="ad-inline-note">
            Les étapes PDHF et les accès portails se gèrent dans <a className="ad-link" href="#pdhf">PDHF</a>.
          </p>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirmer la décision ?"
        description={`Le statut de la candidature de ${application.firstName} ${application.lastName} passera de « ${applicationStatusLabels[application.status]} » à « ${applicationStatusLabels[selectedStatus]} ». Cette opération est journalisée.`}
        confirmLabel="Confirmer la décision"
        busy={busy}
        onConfirm={() => { void submitStatus() }}
        onCancel={() => setConfirmOpen(false)}
      />
    </AdminModal>
  )
}

export function AdminApplicationsView({
  snapshot, run, busy,
}: {
  snapshot: AdminSnapshot
  run: RunAdminCommand
  busy: boolean
}) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [countryFilter, setCountryFilter] = useState('all')
  const [dateFilter, setDateFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const countries = useMemo(() => [...new Set(snapshot.applications.map((application) => application.country))].sort(), [snapshot.applications])
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    const now = Date.now()
    return snapshot.applications.filter((application) => {
      if (statusFilter !== 'all' && application.status !== statusFilter) return false
      if (countryFilter !== 'all' && application.country !== countryFilter) return false
      if (dateFilter !== 'all') {
        const days = Number(dateFilter)
        if (now - new Date(application.submittedAt).getTime() > days * 24 * 60 * 60 * 1000) return false
      }
      if (!term) return true
      return [application.firstName, application.lastName, application.email, application.humanetId, application.country, application.city]
        .some((value) => value.toLowerCase().includes(term))
    })
  }, [snapshot.applications, search, statusFilter, countryFilter, dateFilter])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const selected = snapshot.applications.find((application) => application.userId === selectedId) ?? null

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Operations</span>
          <h1>Candidatures</h1>
          <p>Dossiers PDHF réels, suivi des étapes, décisions, historique et notes internes protégées.</p>
        </div>
        <span className="ad-stat-chip"><FileText size={15} aria-hidden="true" /> {snapshot.applications.length} dossier{snapshot.applications.length > 1 ? 's' : ''}</span>
      </header>

      <AdminCard
        title={`${filtered.length} candidature${filtered.length > 1 ? 's' : ''}`}
        subtitle="Filtres par statut, pays et date de dépôt"
        action={(
          <div className="ad-actions ad-actions--wrap">
            <div className="ad-input-icon">
              <Search size={15} aria-hidden="true" />
              <input className="ad-input" type="search" placeholder="Nom, e-mail, identifiant…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} aria-label="Rechercher une candidature" />
            </div>
            <select className="ad-select" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }} aria-label="Filtrer par statut">
              <option value="all">Tous les statuts</option>
              {Object.entries(applicationStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select className="ad-select" value={countryFilter} onChange={(event) => { setCountryFilter(event.target.value); setPage(1) }} aria-label="Filtrer par pays">
              <option value="all">Tous les pays</option>
              {countries.map((country) => <option key={country} value={country}>{country}</option>)}
            </select>
            <select className="ad-select" value={dateFilter} onChange={(event) => { setDateFilter(event.target.value); setPage(1) }} aria-label="Filtrer par date">
              <option value="all">Toutes les dates</option>
              <option value="7">7 derniers jours</option>
              <option value="30">30 derniers jours</option>
              <option value="90">90 derniers jours</option>
            </select>
          </div>
        )}
      >
        {rows.length > 0 ? (
          <>
            <div className="ad-table-wrap">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Candidat</th>
                    <th>Pays</th>
                    <th>Dépôt</th>
                    <th>Statut</th>
                    <th>Étapes</th>
                    <th>Notes</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((application) => (
                    <tr key={application.id}>
                      <td>
                        <div className="ad-person">
                          <span className="admin-avatar" aria-hidden="true">{initials(application.firstName, application.lastName)}</span>
                          <div><strong>{application.firstName} {application.lastName}</strong><small>{application.email}</small></div>
                        </div>
                      </td>
                      <td>{application.country}<small>{application.city}</small></td>
                      <td>{formatDateTimeSafe(application.submittedAt)}</td>
                      <td><StatusPill tone={statusTone(application.status)}>{applicationStatusLabels[application.status]}</StatusPill></td>
                      <td>{application.stages.length} / 11</td>
                      <td>{application.notes.length}</td>
                      <td><button className="ad-btn ad-btn--ghost ad-btn--small" type="button" onClick={() => setSelectedId(application.userId)}>Consulter</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} />
          </>
        ) : (
          <AdminEmpty icon={FileText} title={snapshot.applications.length === 0 ? 'Aucune candidature' : 'Aucune candidature ne correspond aux filtres'}>
            {snapshot.applications.length === 0 ? 'Les candidatures déposées par les membres apparaîtront ici.' : 'Modifiez les filtres pour élargir les résultats.'}
          </AdminEmpty>
        )}
      </AdminCard>

      {selected && (
        <ApplicationModal
          key={selected.userId + selected.notes.length}
          application={selected}
          snapshot={snapshot}
          run={run}
          busy={busy}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  )
}

export function AdminPdhfView({
  snapshot, run, busy,
}: {
  snapshot: AdminSnapshot
  run: RunAdminCommand
  busy: boolean
}) {
  const canStages = snapshot.admin.permissions.includes('pdhf.manage')
  const canAccess = snapshot.admin.permissions.includes('ecosystem.manage')
  const funnel = snapshot.dashboard?.funnel
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pendingAccess, setPendingAccess] = useState<{ portal: 'save' | 'sci-di' | 'copro-ai'; granted: boolean } | null>(null)
  const [page, setPage] = useState(1)

  const filtered = snapshot.applications.filter((application) => {
    const term = search.trim().toLowerCase()
    if (!term) return true
    return [application.firstName, application.lastName, application.email, application.humanetId]
      .some((value) => value.toLowerCase().includes(term))
  })
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const selected = snapshot.applications.find((application) => application.userId === selectedId) ?? null
  const selectedMember: AdminMember | null = snapshot.members.find((member) => member.userId === selectedId) ?? null
  const stages = selected?.stages ?? selectedMember?.stages ?? []
  const access = selected?.access ?? selectedMember?.access ?? []
  const withStages = snapshot.applications.filter((application) => application.stages.length > 0).length

  const toggleStage = async (stage: number) => {
    if (!selected) return
    await run({ kind: 'stage-change', userId: selected.userId, stage, validated: !stages.includes(stage) })
  }

  const toggleAccess = async () => {
    if (!selected || !pendingAccess) return
    const ok = await run({ kind: 'access-change', userId: selected.userId, portal: pendingAccess.portal, granted: pendingAccess.granted })
    if (ok) setPendingAccess(null)
  }

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Operations</span>
          <h1>PDHF</h1>
          <p>Participants, dossiers, validation des onze étapes et accès aux portails, à partir des données réelles.</p>
        </div>
        <span className="ad-stat-chip"><GraduationCap size={15} aria-hidden="true" /> {snapshot.applications.length} dossier{snapshot.applications.length > 1 ? 's' : ''}</span>
      </header>

      <div className="ad-mini-stats">
        <div><span>Admis</span><strong>{funnel?.accepted ?? '—'}</strong><small>Candidatures acceptées</small></div>
        <div><span>En attente</span><strong>{funnel?.pending ?? '—'}</strong><small>À étudier</small></div>
        <div><span>Étapes validées</span><strong>{funnel?.stages ?? '—'}</strong><small>Toutes candidatures</small></div>
        <div><span>Participants en parcours</span><strong>{withStages}</strong><small>Au moins une étape validée</small></div>
      </div>

      <AdminCard
        title="Participants et dossiers"
        subtitle="La validation des étapes et les accès sont journalisés"
        action={(
          <div className="ad-input-icon">
            <Search size={15} aria-hidden="true" />
            <input className="ad-input" type="search" placeholder="Rechercher un participant…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} aria-label="Rechercher un participant PDHF" />
          </div>
        )}
      >
        {rows.length > 0 ? (
          <>
            <div className="ad-table-wrap">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Participant</th>
                    <th>Statut candidature</th>
                    <th>Progression PDHF</th>
                    <th>Accès portails</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((application) => (
                    <tr key={application.id}>
                      <td>
                        <div className="ad-person">
                          <span className="admin-avatar" aria-hidden="true">{initials(application.firstName, application.lastName)}</span>
                          <div><strong>{application.firstName} {application.lastName}</strong><small>{application.humanetId}</small></div>
                        </div>
                      </td>
                      <td><StatusPill tone={statusTone(application.status)}>{applicationStatusLabels[application.status]}</StatusPill></td>
                      <td>
                        <div className="ad-progress">
                          <div className="ad-progress__track"><span style={{ width: `${(application.stages.length / 11) * 100}%` }} /></div>
                          <small>{application.stages.length} / 11 étapes</small>
                        </div>
                      </td>
                      <td>{application.access.length > 0 ? application.access.map((portal) => portalLabels[portal]).join(', ') : <span className="ad-muted">Aucun</span>}</td>
                      <td><button className="ad-btn ad-btn--ghost ad-btn--small" type="button" onClick={() => setSelectedId(application.userId)}>Ouvrir</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} />
          </>
        ) : (
          <AdminEmpty icon={GraduationCap} title={snapshot.applications.length === 0 ? 'Aucun participant PDHF' : 'Aucun participant ne correspond à la recherche'}>
            {snapshot.applications.length === 0 ? 'Les candidatures et les validations d’étapes apparaîtront ici.' : 'Modifiez la recherche pour élargir les résultats.'}
          </AdminEmpty>
        )}
      </AdminCard>

      {selected && (
        <AdminModal
          title={`${selected.firstName} ${selected.lastName}`}
          subtitle={`${selected.humanetId} · ${applicationStatusLabels[selected.status]}`}
          onClose={busy ? () => {} : () => { setSelectedId(null); setPendingAccess(null) }}
          wide
        >
          <div className="ad-subblock">
            <h3>Étapes du parcours PDHF <span className="ad-muted">({stages.length} / 11 validées)</span></h3>
            {!canStages && <p className="ad-inline-note"><Lock size={13} aria-hidden="true" /> La validation des étapes nécessite la permission « Valider les étapes PDHF ».</p>}
            <div className="ad-stage-grid">
              {participantJourney.slice(0, 11).map((stage, index) => {
                const number = index + 1
                const validated = stages.includes(number)
                return (
                  <button
                    key={number}
                    type="button"
                    className={`ad-stage${validated ? ' is-done' : ''}`}
                    onClick={() => { void toggleStage(number) }}
                    disabled={!canStages || busy}
                    aria-pressed={validated}
                    title={stage.title}
                  >
                    <span>{number}</span>
                    <small>{stage.title}</small>
                    {validated && <CheckCircle2 size={14} aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
            <p className="ad-inline-note"><Info size={13} aria-hidden="true" /> La douzième étape, liée au suivi financier, reste fermée.</p>
          </div>

          <div className="ad-subblock">
            <h3>Accès aux portails</h3>
            {!canAccess && <p className="ad-inline-note"><Lock size={13} aria-hidden="true" /> La gestion des accès nécessite la permission « Gérer les accès aux portails ».</p>}
            <div className="ad-access-grid">
              {(['save', 'sci-di', 'copro-ai'] as const).map((portal) => {
                const granted = access.includes(portal)
                return (
                  <div key={portal} className={`ad-access${granted ? ' is-on' : ''}`}>
                    <strong>{portalLabels[portal]}</strong>
                    <StatusPill tone={granted ? 'cyan' : 'slate'}>{granted ? 'Accès accordé' : 'Non accordé'}</StatusPill>
                    <button
                      className="ad-btn ad-btn--ghost ad-btn--small"
                      type="button"
                      disabled={!canAccess || busy}
                      onClick={() => setPendingAccess({ portal, granted: !granted })}
                    >
                      {granted ? 'Retirer l’accès' : 'Accorder l’accès'}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>

          <ConfirmDialog
            open={pendingAccess !== null}
            title={pendingAccess?.granted ? 'Accorder l’accès au portail ?' : 'Retirer l’accès au portail ?'}
            description={pendingAccess
              ? `${selected.firstName} ${selected.lastName} ${pendingAccess.granted ? 'pourra accéder au portail' : 'perdra l’accès au portail'} ${portalLabels[pendingAccess.portal]}.`
              : ''}
            confirmLabel={pendingAccess?.granted ? 'Accorder' : 'Retirer'}
            tone={pendingAccess?.granted ? 'primary' : 'danger'}
            busy={busy}
            onConfirm={() => { void toggleAccess() }}
            onCancel={() => setPendingAccess(null)}
          />
        </AdminModal>
      )}
    </div>
  )
}

export function AdminNetworkView({ snapshot }: { snapshot: AdminSnapshot }) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const { members, edges } = snapshot.network

  const computed = useMemo(() => {
    const children = new Map<string, string[]>()
    for (const edge of edges) {
      const list = children.get(edge.sponsorUserId) ?? []
      list.push(edge.memberUserId)
      children.set(edge.sponsorUserId, list)
    }
    const memberIds = new Set(members.map((member) => member.userId))
    const roots = members.filter((member) => !member.sponsorUserId || !memberIds.has(member.sponsorUserId))
    const depth = new Map<string, number>()
    const queue: { id: string; level: number }[] = roots.map((member) => ({ id: member.userId, level: 0 }))
    const visited = new Set<string>()
    while (queue.length > 0) {
      const current = queue.shift()!
      if (visited.has(current.id)) continue
      visited.add(current.id)
      depth.set(current.id, current.level)
      for (const child of children.get(current.id) ?? []) {
        if (!visited.has(child)) queue.push({ id: child, level: current.level + 1 })
      }
    }
    const total = new Map<string, number>()
    for (const member of members) {
      const seen = new Set<string>()
      const stack = [...(children.get(member.userId) ?? [])]
      while (stack.length > 0) {
        const next = stack.pop()!
        if (seen.has(next)) continue
        seen.add(next)
        stack.push(...(children.get(next) ?? []))
      }
      total.set(member.userId, seen.size)
    }
    const generationCounts = new Map<number, number>()
    for (const member of members) {
      const level = depth.get(member.userId) ?? 0
      generationCounts.set(level, (generationCounts.get(level) ?? 0) + 1)
    }
    return { children, roots, depth, total, generationCounts }
  }, [members, edges])

  const filtered = members.filter((member) => {
    const term = search.trim().toLowerCase()
    if (!term) return true
    return [member.firstName, member.lastName, member.humanetId].some((value) => value.toLowerCase().includes(term))
  })
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const memberById = new Map(members.map((member) => [member.userId, member]))
  const maxDepth = Math.max(0, ...computed.depth.values())

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Operations</span>
          <h1>Réseau et parrainage</h1>
          <p>Relations de parrainage réelles, niveaux et tailles de réseau calculés à partir des liens enregistrés.</p>
        </div>
        <span className="ad-stat-chip"><NetworkIcon size={15} aria-hidden="true" /> {members.length} membre{members.length > 1 ? 's' : ''}</span>
      </header>

      <div className="ad-mini-stats">
        <div><span>Membres</span><strong>{members.length}</strong><small>Dans le réseau</small></div>
        <div><span>Liens de parrainage</span><strong>{edges.length}</strong><small>Relations enregistrées</small></div>
        <div><span>Racines</span><strong>{computed.roots.length}</strong><small>Sans parrain</small></div>
        <div><span>Profondeur</span><strong>{maxDepth}</strong><small>Générations sous une racine</small></div>
      </div>

      <AdminCard title="Répartition par niveau" subtitle="Niveau déduit des liens de parrainage réels">
        {members.length > 0 ? (
          <div className="ad-bars">
            {[...computed.generationCounts.entries()].sort((a, b) => a[0] - b[0]).map(([level, count]) => (
              <div className="ad-bars__row" key={level}>
                <div className="ad-bars__label"><span>{level === 0 ? 'Racines (niveau 0)' : `Niveau ${level}`}</span><strong>{count} membre{count > 1 ? 's' : ''}</strong></div>
                <div className="ad-bars__track"><span style={{ width: `${(count / Math.max(1, members.length)) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        ) : (
          <AdminEmpty icon={NetworkIcon} title="Aucun membre dans le réseau">Les relations de parrainage apparaîtront après les inscriptions.</AdminEmpty>
        )}
      </AdminCard>

      <AdminCard
        title={`${filtered.length} membre${filtered.length > 1 ? 's' : ''}`}
        subtitle="Aucune commission n’est calculée ni simulée : le réseau est informatif."
        action={(
          <div className="ad-input-icon">
            <Search size={15} aria-hidden="true" />
            <input className="ad-input" type="search" placeholder="Rechercher un membre…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} aria-label="Rechercher un membre du réseau" />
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
                    <th>Parrain</th>
                    <th>Niveau</th>
                    <th>Filleuls directs</th>
                    <th>Réseau total</th>
                    <th>Depuis</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((member) => {
                    const sponsor = member.sponsorUserId ? memberById.get(member.sponsorUserId) : null
                    return (
                      <tr key={member.userId}>
                        <td>
                          <div className="ad-person">
                            <span className="admin-avatar" aria-hidden="true">{initials(member.firstName, member.lastName)}</span>
                            <div><strong>{member.firstName} {member.lastName}</strong><small>{member.humanetId}</small></div>
                          </div>
                        </td>
                        <td>{sponsor ? `${sponsor.firstName} ${sponsor.lastName}` : <span className="ad-muted">Aucun</span>}</td>
                        <td>{computed.depth.get(member.userId) ?? 0}</td>
                        <td>{(computed.children.get(member.userId) ?? []).length}</td>
                        <td>{computed.total.get(member.userId) ?? 0}</td>
                        <td>{formatDateTimeSafe(member.joinedAt)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} />
          </>
        ) : (
          <AdminEmpty icon={NetworkIcon} title={members.length === 0 ? 'Aucun membre' : 'Aucun membre ne correspond à la recherche'}>
            {members.length === 0 ? 'Aucune relation de réseau enregistrée.' : 'Modifiez la recherche pour élargir les résultats.'}
          </AdminEmpty>
        )}
      </AdminCard>
    </div>
  )
}
