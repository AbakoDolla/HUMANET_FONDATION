import { useMemo, useState } from 'react'
import {
  BookOpen,
  FileText,
  FolderKanban,
  Globe2,
  Info,
  Lock,
  Megaphone,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react'

import {
  AdminCard,
  AdminEmpty,
  AdminModal,
  ConfirmDialog,
  Pagination,
  StatusPill,
  formatDateTimeSafe,
} from '@/components/admin/admin-ui'
import type { RunAdminCommand } from '@/components/admin/types'
import type { AdminSnapshot } from '@/lib/admin-schema'
import { initials } from '@/lib/member-format'

const PAGE_SIZE = 8
const portalLabels: Record<string, string> = { save: 'SAVE', 'sci-di': 'SCI-DI', 'copro-ai': 'COPRO-HI' }

export function AdminEcosystemView({
  snapshot, run, busy,
}: {
  snapshot: AdminSnapshot
  run: RunAdminCommand
  busy: boolean
}) {
  const canManage = snapshot.admin.permissions.includes('ecosystem.manage')
  const canFormations = snapshot.admin.permissions.includes('formations.view')
  const canProjects = snapshot.admin.permissions.includes('projects.view')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pending, setPending] = useState<{ userId: string; name: string; portal: 'save' | 'sci-di' | 'copro-ai'; granted: boolean } | null>(null)

  const filtered = snapshot.members.filter((member) => {
    const term = search.trim().toLowerCase()
    if (!term) return true
    return [member.firstName, member.lastName, member.email, member.humanetId].some((value) => value.toLowerCase().includes(term))
  })
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const confirmAccess = async () => {
    if (!pending) return
    const ok = await run({ kind: 'access-change', userId: pending.userId, portal: pending.portal, granted: pending.granted })
    if (ok) setPending(null)
  }

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Operations</span>
          <h1>Écosystème</h1>
          <p>Disponibilité réelle des portails, activité enregistrée et gestion des accès des membres.</p>
        </div>
        <span className="ad-stat-chip"><Globe2 size={15} aria-hidden="true" /> {snapshot.ecosystem.filter((entry) => entry.configured).length} portail{snapshot.ecosystem.filter((entry) => entry.configured).length > 1 ? 'aux' : ''} configuré{snapshot.ecosystem.filter((entry) => entry.configured).length > 1 ? 's' : ''}</span>
      </header>

      <AdminCard title="Portails de l’écosystème" subtitle="Un portail est marqué configuré uniquement si son service existe réellement dans la base.">
        {snapshot.ecosystem.length > 0 ? (
          <div className="ad-eco-list">
            {snapshot.ecosystem.map((entry) => {
              const linkView = (entry.slug === 'save' || entry.slug === 'sci-di') && canFormations
                ? 'formations'
                : entry.slug === 'copro-ai' && canProjects
                  ? 'projets'
                  : null
              return (
                <article key={entry.slug} className={`ad-eco-card${entry.configured ? ' is-on' : ''}`}>
                  <div className="ad-eco-card__head">
                    <span className="ad-eco-tile">{entry.name.slice(0, 4).replace('+', '')}</span>
                    <div>
                      <h3>{entry.name}</h3>
                      <StatusPill tone={entry.configured ? 'green' : 'amber'}>{entry.configured ? 'Configuré' : 'Non configuré'}</StatusPill>
                    </div>
                  </div>
                  <p>{entry.note}</p>
                  {entry.configured ? (
                    <>
                      <dl className="ad-defs ad-defs--inline">
                        <div><dt>Activité enregistrée</dt><dd>{entry.activity}</dd></div>
                      </dl>
                      {linkView ? (
                        <a className="ad-btn ad-btn--ghost ad-btn--small" href={`#${linkView}`}>Ouvrir le module</a>
                      ) : (
                        <p className="ad-inline-note"><Info size={13} aria-hidden="true" /> Service configuré dans la base. Aucune interface d’administration dédiée dans ce centre.</p>
                      )}
                    </>
                  ) : (
                    <p className="ad-inline-note"><Lock size={13} aria-hidden="true" /> Non configuré : aucun service n’est disponible pour ce portail. Aucune donnée n’est simulée.</p>
                  )}
                </article>
              )
            })}
          </div>
        ) : (
          <AdminEmpty icon={Globe2} title="Aucun portail accessible">Votre rôle ne donne pas accès au module Écosystème.</AdminEmpty>
        )}
      </AdminCard>

      <AdminCard
        title="Accès des membres aux portails"
        subtitle="SAVE, SCI-DI et COPRO-HI · chaque modification est journalisée"
        action={(
          <div className="ad-input-icon">
            <Search size={15} aria-hidden="true" />
            <input className="ad-input" type="search" placeholder="Rechercher un membre…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} aria-label="Rechercher un membre pour gérer ses accès" />
          </div>
        )}
      >
        {!canManage && (
          <p className="ad-inline-note"><Lock size={13} aria-hidden="true" /> La gestion des accès nécessite la permission « Gérer les accès aux portails ».</p>
        )}
        {rows.length > 0 ? (
          <>
            <div className="ad-table-wrap">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Membre</th>
                    <th>SAVE</th>
                    <th>SCI-DI</th>
                    <th>COPRO-HI</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((member) => (
                    <tr key={member.userId}>
                      <td>
                        <div className="ad-person">
                          <span className="admin-avatar" aria-hidden="true">
                            {member.photoUrl ? <img src={member.photoUrl} alt={`Photo de ${member.firstName} ${member.lastName}`} /> : initials(member.firstName, member.lastName)}
                          </span>
                          <div><strong>{member.firstName} {member.lastName}</strong><small>{member.email}</small></div>
                        </div>
                      </td>
                      {(['save', 'sci-di', 'copro-ai'] as const).map((portal) => {
                        const granted = member.access.includes(portal)
                        return (
                          <td key={portal}>
                            <button
                              className={`ad-toggle${granted ? ' is-on' : ''}`}
                              type="button"
                              aria-pressed={granted}
                              disabled={!canManage || busy}
                              onClick={() => setPending({
                                userId: member.userId,
                                name: `${member.firstName} ${member.lastName}`,
                                portal,
                                granted: !granted,
                              })}
                            >
                              {granted ? 'Accordé' : 'Accorder'}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} />
          </>
        ) : (
          <AdminEmpty icon={Globe2} title={snapshot.members.length === 0 ? 'Aucun membre inscrit' : 'Aucun membre ne correspond à la recherche'}>
            {snapshot.members.length === 0 ? 'Les membres apparaîtront ici après leur inscription.' : 'Modifiez la recherche pour élargir les résultats.'}
          </AdminEmpty>
        )}
      </AdminCard>

      <ConfirmDialog
        open={pending !== null}
        title={pending?.granted ? 'Accorder l’accès au portail ?' : 'Retirer l’accès au portail ?'}
        description={pending
          ? `${pending.name} ${pending.granted ? 'pourra accéder au portail' : 'perdra l’accès au portail'} ${portalLabels[pending.portal]}.`
          : ''}
        confirmLabel={pending?.granted ? 'Accorder' : 'Retirer'}
        tone={pending?.granted ? 'primary' : 'danger'}
        busy={busy}
        onConfirm={() => { void confirmAccess() }}
        onCancel={() => setPending(null)}
      />
    </div>
  )
}

export function AdminFormationsView({
  snapshot, run, busy,
}: {
  snapshot: AdminSnapshot
  run: RunAdminCommand
  busy: boolean
}) {
  const canManage = snapshot.admin.permissions.includes('formations.manage')
  const learning = snapshot.learning
  const [portal, setPortal] = useState<'save' | 'sci-di'>('save')
  const [resourceTitle, setResourceTitle] = useState('')
  const [resourceBody, setResourceBody] = useState('')
  const [announcementTitle, setAnnouncementTitle] = useState('')
  const [announcementBody, setAnnouncementBody] = useState('')
  const [localError, setLocalError] = useState('')
  const [withdrawTarget, setWithdrawTarget] = useState<{ type: 'resource' | 'announcement'; id: string; title: string } | null>(null)

  if (!learning) {
    return <AdminEmpty icon={Lock} title="Formations non accessibles">Votre rôle ne donne pas accès au module Formations.</AdminEmpty>
  }

  const activeResources = learning.resources.filter((resource) => !resource.withdrawnAt)
  const activeAnnouncements = learning.announcements.filter((announcement) => !announcement.withdrawnAt)
  const activeFormations = learning.formations.filter((formation) => !formation.withdrawnAt)
  const activeExercises = learning.exercises.filter((exercise) => !exercise.withdrawnAt)

  const publishResource = async () => {
    setLocalError('')
    const title = resourceTitle.trim()
    const body = resourceBody.trim()
    if (title.length < 1 || title.length > 160) { setLocalError('Le titre de la ressource doit contenir entre 1 et 160 caractères.'); return }
    if (body.length < 1 || body.length > 1500) { setLocalError('Le texte de la ressource doit contenir entre 1 et 1500 caractères.'); return }
    const ok = await run({ kind: 'resource-publish', portal, title, body })
    if (ok) { setResourceTitle(''); setResourceBody('') }
  }

  const publishAnnouncement = async () => {
    setLocalError('')
    const title = announcementTitle.trim()
    const body = announcementBody.trim()
    if (title.length < 1 || title.length > 160) { setLocalError('Le titre de l’annonce doit contenir entre 1 et 160 caractères.'); return }
    if (body.length < 1 || body.length > 1500) { setLocalError('Le texte de l’annonce doit contenir entre 1 et 1500 caractères.'); return }
    const ok = await run({ kind: 'announcement-publish', title, body })
    if (ok) { setAnnouncementTitle(''); setAnnouncementBody('') }
  }

  const confirmWithdraw = async () => {
    if (!withdrawTarget) return
    const ok = withdrawTarget.type === 'resource'
      ? await run({ kind: 'resource-withdraw', resourceId: withdrawTarget.id })
      : await run({ kind: 'announcement-withdraw', announcementId: withdrawTarget.id })
    if (ok) setWithdrawTarget(null)
  }

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Operations</span>
          <h1>Formations</h1>
          <p>Formations, exercices, ressources et annonces réels des espaces SAVE et SCI-DI.</p>
        </div>
        <span className="ad-stat-chip"><BookOpen size={15} aria-hidden="true" /> {learning.formations.length} formation{learning.formations.length > 1 ? 's' : ''}</span>
      </header>

      <div className="ad-mini-stats">
        <div><span>Formations actives</span><strong>{activeFormations.length}</strong><small>{learning.enrollmentsCount} inscription{learning.enrollmentsCount > 1 ? 's' : ''} enregistrée{learning.enrollmentsCount > 1 ? 's' : ''}</small></div>
        <div><span>Exercices actifs</span><strong>{activeExercises.length}</strong><small>SAVE et SCI-DI</small></div>
        <div><span>Ressources actives</span><strong>{activeResources.length}</strong><small>Publiées aux membres</small></div>
        <div><span>Annonces actives</span><strong>{activeAnnouncements.length}</strong><small>Visibles par les membres</small></div>
      </div>

      {localError && <div className="ad-error-banner" role="alert">{localError}</div>}

      <AdminCard title="Catalogue des formations" subtitle="Lecture seule : les formations existantes de l’espace SAVE">
        {learning.formations.length > 0 ? (
          <ul className="ad-list">
            {learning.formations.map((formation) => (
              <li key={formation.id} className="ad-list__item">
                <div className="ad-list__head">
                  <strong>{formation.title}</strong>
                  <StatusPill tone={formation.withdrawnAt ? 'slate' : 'green'}>{formation.withdrawnAt ? 'Retirée' : 'Publiée'}</StatusPill>
                </div>
                <p>{formation.description}</p>
                <small>{formatDateTimeSafe(formation.publishedAt)} · {formation.enrolledCount} inscrit{formation.enrolledCount > 1 ? 's' : ''}</small>
                {formation.courseBody && (
                  <details className="ad-details">
                    <summary>Voir le contenu du cours</summary>
                    <p className="ad-pre">{formation.courseBody}</p>
                  </details>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <AdminEmpty icon={BookOpen} title="Aucune formation enregistrée">Les formations publiées dans SAVE apparaîtront ici.</AdminEmpty>
        )}
      </AdminCard>

      <AdminCard title="Exercices et évaluations" subtitle="Données réelles SAVE et SCI-DI">
        {learning.exercises.length > 0 ? (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Portail</th>
                  <th>Type</th>
                  <th>Titre</th>
                  <th>Réponses</th>
                  <th>Évaluations</th>
                  <th>Publication</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {learning.exercises.map((exercise) => (
                  <tr key={exercise.id}>
                    <td><StatusPill tone="cyan">{portalLabels[exercise.portal]}</StatusPill></td>
                    <td>{exercise.exerciseType === 'test' ? 'Test d’aptitude' : 'Exercice'}</td>
                    <td>{exercise.title}</td>
                    <td>{exercise.submissionsCount}</td>
                    <td>{exercise.evaluationsCount}</td>
                    <td>{formatDateTimeSafe(exercise.publishedAt)}</td>
                    <td><StatusPill tone={exercise.withdrawnAt ? 'slate' : 'green'}>{exercise.withdrawnAt ? 'Retiré' : 'Publié'}</StatusPill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <AdminEmpty icon={FileText} title="Aucun exercice enregistré">Les exercices publiés dans SAVE et SCI-DI apparaîtront ici.</AdminEmpty>
        )}
      </AdminCard>

      <div className="ad-grid ad-grid--two">
        <AdminCard title="Ressources pédagogiques" subtitle="Publiées aux membres autorisés">
          {learning.resources.length > 0 ? (
            <ul className="ad-list">
              {learning.resources.map((resource) => (
                <li key={resource.id} className="ad-list__item">
                  <div className="ad-list__head">
                    <strong>{resource.title}</strong>
                    <div className="ad-detail-badges">
                      <StatusPill tone="cyan">{portalLabels[resource.portal]}</StatusPill>
                      <StatusPill tone={resource.withdrawnAt ? 'slate' : 'green'}>{resource.withdrawnAt ? 'Retirée' : 'Active'}</StatusPill>
                    </div>
                  </div>
                  <p>{resource.body}</p>
                  <div className="ad-list__foot">
                    <small>{formatDateTimeSafe(resource.publishedAt)}</small>
                    {canManage && !resource.withdrawnAt && (
                      <button className="ad-btn ad-btn--danger ad-btn--small" type="button" onClick={() => setWithdrawTarget({ type: 'resource', id: resource.id, title: resource.title })} disabled={busy}>
                        <Trash2 size={14} aria-hidden="true" /> Retirer
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <AdminEmpty icon={BookOpen} title="Aucune ressource">Publiez une ressource pour les membres SAVE ou SCI-DI.</AdminEmpty>
          )}

          {canManage ? (
            <div className="ad-form ad-form--bordered">
              <h3><Plus size={15} aria-hidden="true" /> Publier une ressource</h3>
              <label className="ad-field">
                <span>Portail destinataire</span>
                <select className="ad-select" value={portal} onChange={(event) => setPortal(event.target.value as 'save' | 'sci-di')}>
                  <option value="save">SAVE</option>
                  <option value="sci-di">SCI-DI</option>
                </select>
              </label>
              <label className="ad-field">
                <span>Titre (160 caractères maximum)</span>
                <input className="ad-input" type="text" maxLength={160} value={resourceTitle} onChange={(event) => setResourceTitle(event.target.value)} />
              </label>
              <label className="ad-field">
                <span>Texte de la ressource (1500 caractères maximum)</span>
                <textarea className="ad-textarea" rows={4} maxLength={1500} value={resourceBody} onChange={(event) => setResourceBody(event.target.value)} />
              </label>
              <div className="ad-actions">
                <button className="ad-btn ad-btn--primary ad-btn--small" type="button" onClick={() => { void publishResource() }} disabled={busy || !resourceTitle.trim() || !resourceBody.trim()}>
                  <Send size={14} aria-hidden="true" /> {busy ? 'Publication…' : 'Publier la ressource'}
                </button>
                <span className="ad-muted">{resourceBody.trim().length} / 1500</span>
              </div>
            </div>
          ) : (
            <p className="ad-inline-note"><Lock size={13} aria-hidden="true" /> La publication nécessite la permission « Publier ou retirer ressources et annonces ».</p>
          )}
        </AdminCard>

        <AdminCard title="Annonces officielles" subtitle="Visibles par tous les membres dans leur espace">
          {learning.announcements.length > 0 ? (
            <ul className="ad-list">
              {learning.announcements.map((announcement) => (
                <li key={announcement.id} className="ad-list__item">
                  <div className="ad-list__head">
                    <strong><Megaphone size={14} aria-hidden="true" /> {announcement.title}</strong>
                    <StatusPill tone={announcement.withdrawnAt ? 'slate' : 'green'}>{announcement.withdrawnAt ? 'Retirée' : 'Active'}</StatusPill>
                  </div>
                  <p>{announcement.body}</p>
                  <div className="ad-list__foot">
                    <small>{formatDateTimeSafe(announcement.publishedAt)}</small>
                    {canManage && !announcement.withdrawnAt && (
                      <button className="ad-btn ad-btn--danger ad-btn--small" type="button" onClick={() => setWithdrawTarget({ type: 'announcement', id: announcement.id, title: announcement.title })} disabled={busy}>
                        <Trash2 size={14} aria-hidden="true" /> Retirer
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <AdminEmpty icon={Megaphone} title="Aucune annonce">Publiez une annonce officielle pour les membres.</AdminEmpty>
          )}

          {canManage && (
            <div className="ad-form ad-form--bordered">
              <h3><Plus size={15} aria-hidden="true" /> Publier une annonce</h3>
              <label className="ad-field">
                <span>Titre (160 caractères maximum)</span>
                <input className="ad-input" type="text" maxLength={160} value={announcementTitle} onChange={(event) => setAnnouncementTitle(event.target.value)} />
              </label>
              <label className="ad-field">
                <span>Texte de l’annonce (1500 caractères maximum)</span>
                <textarea className="ad-textarea" rows={4} maxLength={1500} value={announcementBody} onChange={(event) => setAnnouncementBody(event.target.value)} />
              </label>
              <div className="ad-actions">
                <button className="ad-btn ad-btn--primary ad-btn--small" type="button" onClick={() => { void publishAnnouncement() }} disabled={busy || !announcementTitle.trim() || !announcementBody.trim()}>
                  <Send size={14} aria-hidden="true" /> {busy ? 'Publication…' : 'Publier l’annonce'}
                </button>
                <span className="ad-muted">{announcementBody.trim().length} / 1500</span>
              </div>
            </div>
          )}
        </AdminCard>
      </div>

      <ConfirmDialog
        open={withdrawTarget !== null}
        title={withdrawTarget?.type === 'resource' ? 'Retirer cette ressource ?' : 'Retirer cette annonce ?'}
        description={withdrawTarget ? `« ${withdrawTarget.title} » ne sera plus visible par les membres. L’élément est conservé dans l’historique.` : ''}
        confirmLabel="Retirer"
        tone="danger"
        busy={busy}
        onConfirm={() => { void confirmWithdraw() }}
        onCancel={() => setWithdrawTarget(null)}
      />
    </div>
  )
}

export function AdminProjectsView({ snapshot }: { snapshot: AdminSnapshot }) {
  const canView = snapshot.admin.permissions.includes('projects.view')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const categories = useMemo(() => [...new Set(snapshot.projects.map((project) => project.category).filter(Boolean))].sort(), [snapshot.projects])
  const filtered = snapshot.projects.filter((project) => {
    if (categoryFilter !== 'all' && project.category !== categoryFilter) return false
    const term = search.trim().toLowerCase()
    if (!term) return true
    return [project.title, project.category, project.description, `${project.owner.firstName} ${project.owner.lastName}`]
      .some((value) => value.toLowerCase().includes(term))
  })
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const selected = snapshot.projects.find((project) => project.id === selectedId) ?? null
  const tasksTotal = snapshot.projects.reduce((sum, project) => sum + project.tasksTotal, 0)
  const tasksDone = snapshot.projects.reduce((sum, project) => sum + project.tasksDone, 0)
  const milestonesTotal = snapshot.projects.reduce((sum, project) => sum + project.milestones.length, 0)

  if (!canView) {
    return <AdminEmpty icon={Lock} title="Projets non accessibles">Votre rôle ne donne pas accès au module Projets.</AdminEmpty>
  }

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Operations</span>
          <h1>Projets</h1>
          <p>Projets réels enregistrés par les membres dans COPRO-HI, avec leurs tâches et jalons.</p>
        </div>
        <span className="ad-stat-chip"><FolderKanban size={15} aria-hidden="true" /> {snapshot.projects.length} projet{snapshot.projects.length > 1 ? 's' : ''}</span>
      </header>

      <div className="ad-mini-stats">
        <div><span>Projets</span><strong>{snapshot.projects.length}</strong><small>Enregistrés</small></div>
        <div><span>Tâches terminées</span><strong>{tasksDone} / {tasksTotal}</strong><small>Suivi réel</small></div>
        <div><span>Jalons</span><strong>{milestonesTotal}</strong><small>Tous projets</small></div>
        <div><span>Avec jalons</span><strong>{snapshot.projects.filter((project) => project.milestones.length > 0).length}</strong><small>Projets concernés</small></div>
      </div>

      <AdminCard
        title={`${filtered.length} projet${filtered.length > 1 ? 's' : ''}`}
        subtitle="La modification des projets par l’administration n’est pas activée : les porteurs gèrent leurs projets dans COPRO-HI."
        action={(
          <div className="ad-actions ad-actions--wrap">
            <div className="ad-input-icon">
              <Search size={15} aria-hidden="true" />
              <input className="ad-input" type="search" placeholder="Titre, porteur, description…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} aria-label="Rechercher un projet" />
            </div>
            <select className="ad-select" value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setPage(1) }} aria-label="Filtrer par catégorie">
              <option value="all">Toutes les catégories</option>
              {categories.map((category) => <option key={category} value={category}>{category}</option>)}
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
                    <th>Projet</th>
                    <th>Porteur</th>
                    <th>Catégorie</th>
                    <th>Tâches</th>
                    <th>Jalons</th>
                    <th>Mise à jour</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((project) => (
                    <tr key={project.id}>
                      <td><strong>{project.title}</strong><small>{project.description.slice(0, 70)}{project.description.length > 70 ? '…' : ''}</small></td>
                      <td>{project.owner.firstName} {project.owner.lastName}<small>{project.owner.humanetId}</small></td>
                      <td>{project.category || <span className="ad-muted">—</span>}</td>
                      <td>{project.tasksDone} / {project.tasksTotal}</td>
                      <td>{project.milestones.length}</td>
                      <td>{formatDateTimeSafe(project.updatedAt)}</td>
                      <td><button className="ad-btn ad-btn--ghost ad-btn--small" type="button" onClick={() => setSelectedId(project.id)}>Consulter</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} />
          </>
        ) : (
          <AdminEmpty icon={FolderKanban} title={snapshot.projects.length === 0 ? 'Aucun projet enregistré' : 'Aucun projet ne correspond aux filtres'}>
            {snapshot.projects.length === 0 ? 'Les projets créés par les membres dans COPRO-HI apparaîtront ici.' : 'Modifiez la recherche ou la catégorie pour élargir les résultats.'}
          </AdminEmpty>
        )}
      </AdminCard>

      {selected && (
        <AdminModal
          title={selected.title}
          subtitle={`${selected.owner.firstName} ${selected.owner.lastName} · ${selected.owner.humanetId} · ${selected.category || 'Sans catégorie'}`}
          onClose={() => setSelectedId(null)}
          wide
        >
          <div className="ad-subblock">
            <h3>Description</h3>
            <p>{selected.description}</p>
            {selected.objectives && (<><h4>Objectifs</h4><p className="ad-pre">{selected.objectives}</p></>)}
          </div>
          <dl className="ad-defs ad-defs--grid">
            <div><dt>Créé le</dt><dd>{formatDateTimeSafe(selected.createdAt)}</dd></div>
            <div><dt>Mis à jour le</dt><dd>{formatDateTimeSafe(selected.updatedAt)}</dd></div>
            <div><dt>Tâches terminées</dt><dd>{selected.tasksDone} / {selected.tasksTotal}</dd></div>
            <div><dt>Jalons</dt><dd>{selected.milestones.length}</dd></div>
          </dl>
          <div className="ad-subblock">
            <h3>Jalons</h3>
            {selected.milestones.length > 0 ? (
              <div className="ad-table-wrap">
                <table className="ad-table">
                  <thead><tr><th>Jalon</th><th>Échéance</th><th>Statut</th></tr></thead>
                  <tbody>
                    {selected.milestones.map((milestone) => (
                      <tr key={milestone.id}>
                        <td>{milestone.title}</td>
                        <td>{milestone.dueDate ?? '—'}</td>
                        <td><StatusPill tone="slate">{milestone.status || 'Non défini'}</StatusPill></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="ad-muted">Aucun jalon enregistré pour ce projet.</p>
            )}
          </div>
          <p className="ad-inline-note"><Info size={13} aria-hidden="true" /> Lecture seule : la modification des projets par l’administration n’est pas activée dans les services existants.</p>
        </AdminModal>
      )}
    </div>
  )
}
