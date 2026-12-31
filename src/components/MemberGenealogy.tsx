import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  GitFork,
  Info,
  Network,
  RotateCw,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react'

import { GenealogyTree, type GenealogyTreeNode } from '@/components/GenealogyTree'
import type { Loadable } from '@/lib/member-format'
import { formatLongDate, initials } from '@/lib/member-format'
import {
  accountStatusLabel,
  positionLabel,
  type GenealogyDownline,
  type GenealogySnapshot,
} from '@/lib/genealogy-schema'
import { getGenealogy, PortalError } from '@/lib/portal-api'
import { computeSaveRanks, saveRankRule } from '@/lib/save-rank'

function PersonAvatar({
  firstName, lastName, photoUrl, tone = 'blue',
}: {
  firstName: string
  lastName: string
  photoUrl: string | null
  tone?: 'blue' | 'gold' | 'navy' | 'cyan'
}) {
  return (
    <span className={`gen-avatar gen-avatar--${tone}`} aria-hidden="true">
      {photoUrl ? <img src={photoUrl} alt="" loading="lazy" /> : initials(firstName, lastName)}
    </span>
  )
}

function StatusBadge({ status }: { status: 'active' | 'suspended' }) {
  return (
    <span className={`gen-status ${status === 'active' ? 'is-active' : 'is-suspended'}`}>
      {accountStatusLabel(status)}
    </span>
  )
}

export function MemberGenealogy() {
  const [state, setState] = useState<Loadable<GenealogySnapshot>>({ kind: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  const [treeSelectedId, setTreeSelectedId] = useState<string | null>(null)
  const [relationFilter, setRelationFilter] = useState<'all' | 'direct' | 'indirect'>('all')
  const [depthFilter, setDepthFilter] = useState<'all' | number>('all')

  useEffect(() => {
    let active = true
    setState({ kind: 'loading' })
    getGenealogy()
      .then((data) => {
        if (!active) return
        setState({ kind: 'ready', data })
        setTreeSelectedId((current) =>
          current && (data.profile.userId === current || data.ancestors.some((a) => a.userId === current)
            || data.downline.some((d) => d.userId === current))
            ? current
            : data.profile.userId)
      })
      .catch((failure: unknown) => {
        if (!active) return
        setState({
          kind: 'error',
          message: failure instanceof PortalError ? failure.message : 'Votre généalogie est momentanément indisponible.',
        })
      })
    return () => { active = false }
  }, [reloadKey])

  const data = state.kind === 'ready' ? state.data : null
  const ranks = useMemo(() => (data ? computeSaveRanks(data) : null), [data])
  const myRank = ranks ? saveRankRule(ranks.me.code) : null

  const treeNodes = useMemo<GenealogyTreeNode[]>(() => {
    if (!data) return []
    const nodes: GenealogyTreeNode[] = data.ancestors.map((ancestor, index) => ({
      userId: ancestor.userId,
      humanetId: ancestor.humanetId,
      firstName: ancestor.firstName,
      lastName: ancestor.lastName,
      photoUrl: ancestor.photoUrl,
      joinedAt: ancestor.joinedAt,
      accountStatus: ancestor.accountStatus,
      sponsorUserId: index === 0 ? null : data.ancestors[index - 1].userId,
      positionLevel: ancestor.positionLevel,
      relation: ancestor.relation,
      isRoot: ancestor.isRoot,
    }))
    nodes.push({
      userId: data.profile.userId,
      humanetId: data.profile.humanetId,
      firstName: data.profile.firstName,
      lastName: data.profile.lastName,
      photoUrl: data.profile.photoUrl,
      joinedAt: data.profile.joinedAt,
      accountStatus: data.profile.accountStatus,
      sponsorUserId: data.ancestors.length > 0 ? data.ancestors[data.ancestors.length - 1].userId : null,
      positionLevel: data.profile.positionLevel,
      relation: null,
      isRoot: data.profile.isRoot,
    })
    for (const person of data.downline) {
      nodes.push({
        userId: person.userId,
        humanetId: person.humanetId,
        firstName: person.firstName,
        lastName: person.lastName,
        photoUrl: person.photoUrl,
        joinedAt: person.joinedAt,
        accountStatus: person.accountStatus,
        sponsorUserId: person.sponsorUserId,
        positionLevel: person.positionLevel,
        relation: null,
        isRoot: false,
      })
    }
    return nodes
  }, [data])

  const levels = useMemo(() => {
    if (!data) return [] as { depth: number; members: GenealogyDownline[] }[]
    const map = new Map<number, GenealogyDownline[]>()
    for (const person of data.downline) {
      const list = map.get(person.depth) ?? []
      list.push(person)
      map.set(person.depth, list)
    }
    return [...map.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([depth, members]) => ({ depth, members }))
  }, [data])

  const filteredDownline = useMemo(() => {
    if (!data) return []
    return data.downline.filter((person) => {
      if (relationFilter === 'direct' && person.depth !== 1) return false
      if (relationFilter === 'indirect' && person.depth === 1) return false
      if (depthFilter !== 'all' && person.depth !== depthFilter) return false
      return true
    })
  }, [data, relationFilter, depthFilter])

  const retry = () => setReloadKey((value) => value + 1)

  if (state.kind === 'loading') {
    return (
      <div className="m-page">
        <div className="m-card m-state" role="status">
          <span className="ad-spinner" aria-hidden="true" />
          <p>Chargement de votre position dans le réseau…</p>
        </div>
      </div>
    )
  }
  if (state.kind === 'error' || !data) {
    return (
      <div className="m-page">
        <div className="m-card m-state" role="alert">
          <h1>Généalogie indisponible</h1>
          <p>{state.kind === 'error' ? state.message : 'Votre généalogie est momentanément indisponible.'}</p>
          <button className="button button--primary" type="button" onClick={retry}>
            <RotateCw size={16} aria-hidden="true" /> Réessayer
          </button>
        </div>
      </div>
    )
  }

  const { profile, sponsor, ancestors } = data
  const directFirst = [...ancestors].reverse()
  const activeLevels = levels.length

  const locateInTree = (userId: string) => {
    setTreeSelectedId(userId)
    document.getElementById('arbre-genealogique')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="m-page gen-page">
      <header className="m-page-head">
        <div>
          <span className="m-eyebrow">HUMANET NETWORK GENEALOGY</span>
          <h1>Ma position dans le réseau</h1>
          <p>Position réelle dans la chaîne de parrainage, parrains, filleuls et arbre généalogique interactif.</p>
        </div>
        <span className="gen-position-pill"><GitFork size={15} aria-hidden="true" /> {positionLabel(profile.positionLevel, profile.isRoot)}</span>
      </header>

      <section className="m-card gen-profile-card" aria-labelledby="gen-position-title">
        <div className="gen-profile-head">
          <PersonAvatar firstName={profile.firstName} lastName={profile.lastName} photoUrl={profile.photoUrl} tone="navy" />
          <div>
            <span className="m-eyebrow" id="gen-position-title">Position personnelle</span>
            <h2>{profile.firstName} {profile.lastName}</h2>
            <p>Compte membre HUMANET FOUNDATION</p>
          </div>
          <StatusBadge status={profile.accountStatus} />
        </div>
        <dl className="gen-identity-grid">
          <div><dt>Nom et prénom</dt><dd>{profile.firstName} {profile.lastName}</dd></div>
          <div><dt>Matricule HUMANET</dt><dd><code>{profile.humanetId}</code></dd></div>
          <div className="gen-identity-wide">
            <dt>Identifiant du compte</dt>
            <dd>{profile.email}<small>{profile.userId}</small></dd>
          </div>
          <div><dt>Date d’inscription</dt><dd>{formatLongDate(profile.joinedAt)}</dd></div>
          <div>
            <dt>Niveau de positionnement</dt>
            <dd>{positionLabel(profile.positionLevel, profile.isRoot)}</dd>
          </div>
          <div>
            <dt>Niveau SAVE</dt>
            <dd>{myRank ? `${myRank.code} — ${myRank.name}` : '—'}</dd>
          </div>
          <div><dt>Statut du compte</dt><dd><StatusBadge status={profile.accountStatus} /></dd></div>
          <div className="gen-identity-wide">
            <dt>Parrain direct</dt>
            <dd>
              {sponsor
                ? <>{sponsor.firstName} {sponsor.lastName} <small>{sponsor.humanetId}</small></>
                : 'Aucun parrain enregistré — racine de la branche'}
            </dd>
          </div>
        </dl>
        <p className="gen-note">
          <Info size={14} aria-hidden="true" />
          Le niveau de positionnement décrit uniquement la place dans la chaîne de parrainage.
          Le niveau SAVE est calculé sur l’arbre réel : SAVER à l’inscription, LBB.A avec 1 filleul direct,
          LBS.A quand un filleul direct parraine à son tour, LBG.A quand la chaîne atteint 3 filleuls directs.
          Il est distinct du grade de l’espace membre et des droits à commission.
        </p>
      </section>

      <div className="gen-stats">
        <div className="gen-stat">
          <span className="gen-stat__icon gen-stat__icon--blue"><GitFork size={18} aria-hidden="true" /></span>
          <div><span>Position dans la chaîne</span><strong>{positionLabel(profile.positionLevel, profile.isRoot)}</strong><small>{profile.positionLevel - 1} parrain{profile.positionLevel - 1 > 1 ? 's' : ''} au-dessus</small></div>
        </div>
        <div className="gen-stat">
          <span className="gen-stat__icon gen-stat__icon--gold"><ArrowUpRight size={18} aria-hidden="true" /></span>
          <div><span>Parrain direct</span><strong>{sponsor ? `${sponsor.firstName} ${sponsor.lastName}` : 'Aucun'}</strong><small>{sponsor ? sponsor.humanetId : 'Racine de la branche'}</small></div>
        </div>
        <div className="gen-stat">
          <span className="gen-stat__icon gen-stat__icon--cyan"><Users size={18} aria-hidden="true" /></span>
          <div><span>Filleuls directs</span><strong>{data.directCount}</strong><small>Premier niveau sous vous</small></div>
        </div>
        <div className="gen-stat">
          <span className="gen-stat__icon gen-stat__icon--violet"><Network size={18} aria-hidden="true" /></span>
          <div><span>Réseau descendant</span><strong>{data.totalDownline}</strong><small>{data.indirectCount} filleul{data.indirectCount > 1 ? 's' : ''} indirect{data.indirectCount > 1 ? 's' : ''}</small></div>
        </div>
        <div className="gen-stat">
          <span className="gen-stat__icon gen-stat__icon--gold"><ShieldCheck size={18} aria-hidden="true" /></span>
          <div><span>Niveau SAVE</span><strong>{myRank ? myRank.code : '—'}</strong><small>{myRank ? myRank.name : 'Calculé sur l’arbre'}</small></div>
        </div>
      </div>

      <section className="m-card gen-section" aria-labelledby="gen-chain-title">
        <div className="m-card__head">
          <div>
            <span className="m-eyebrow">Chaîne ascendante</span>
            <h2 id="gen-chain-title">Tous les parrains au-dessus de vous</h2>
            <p>Affichage dynamique depuis la racine de la branche jusqu’au parrain direct, sans limite de profondeur.</p>
          </div>
          <span className="gen-count-pill"><ArrowUpRight size={14} aria-hidden="true" /> {ancestors.length} niveau{ancestors.length > 1 ? 'x' : ''} au-dessus</span>
        </div>

        {ancestors.length === 0 ? (
          <div className="gen-empty">
            <span className="gen-empty__icon"><ShieldCheck size={22} aria-hidden="true" /></span>
            <strong>Vous êtes à la racine de votre branche.</strong>
            <p>Aucun parrain n’est enregistré au-dessus de votre compte. Les membres qui s’inscriront avec votre lien apparaîtront sous vous.</p>
          </div>
        ) : (
          <ol className="gen-chain" aria-label="Chaîne ascendante du parrainage">
            {ancestors.map((ancestor) => (
              <li key={ancestor.userId} className={`gen-chain__step${ancestor.relation === 'Parrain direct' ? ' is-direct' : ''}`}>
                <div className="gen-chain__marker" aria-hidden="true">
                  <span>{ancestor.positionLevel}</span>
                </div>
                <article className="gen-person-card">
                  <PersonAvatar
                    firstName={ancestor.firstName}
                    lastName={ancestor.lastName}
                    photoUrl={ancestor.photoUrl}
                    tone={ancestor.relation === 'Parrain direct' ? 'gold' : ancestor.positionLevel === 1 ? 'navy' : 'blue'}
                  />
                  <div className="gen-person-card__copy">
                    <strong>{ancestor.firstName} {ancestor.lastName}</strong>
                    <code>{ancestor.humanetId}</code>
                    <div className="gen-person-card__meta">
                      <span>Niveau {ancestor.positionLevel}</span>
                      <span>{ancestor.relation}{ancestor.isRoot && ancestor.relation !== 'Racine de la branche' ? ' · Racine' : ''}</span>
                      <span><CalendarDays size={12} aria-hidden="true" /> {formatLongDate(ancestor.joinedAt)}</span>
                      <StatusBadge status={ancestor.accountStatus} />
                    </div>
                  </div>
                </article>
              </li>
            ))}
            <li className="gen-chain__step is-me">
              <div className="gen-chain__marker" aria-hidden="true"><span>{profile.positionLevel}</span></div>
              <article className="gen-person-card gen-person-card--me">
                <PersonAvatar firstName={profile.firstName} lastName={profile.lastName} photoUrl={profile.photoUrl} tone="cyan" />
                <div className="gen-person-card__copy">
                  <strong>{profile.firstName} {profile.lastName} · Vous</strong>
                  <code>{profile.humanetId}</code>
                  <div className="gen-person-card__meta">
                    <span>Position actuelle · Niveau {profile.positionLevel}</span>
                    <span><CalendarDays size={12} aria-hidden="true" /> {formatLongDate(profile.joinedAt)}</span>
                    <StatusBadge status={profile.accountStatus} />
                  </div>
                </div>
              </article>
            </li>
          </ol>
        )}
      </section>

      <section className="m-card gen-section" aria-labelledby="gen-tree-title">
        <div className="m-card__head">
          <div>
            <span className="m-eyebrow">Arbre généalogique interactif</span>
            <h2 id="gen-tree-title">Arbre de parrainage</h2>
            <p>Développez ou réduisez les branches, zoomez, déplacez la vue et touchez un membre pour voir ses informations.</p>
          </div>
        </div>
        <div id="arbre-genealogique" className="gen-tree-wrap">
          <GenealogyTree
            nodes={treeNodes}
            meId={profile.userId}
            selectedId={treeSelectedId}
            onSelect={setTreeSelectedId}
            tone="light"
          />
        </div>
      </section>

      <section className="m-card gen-section" aria-labelledby="gen-sponsors-title">
        <div className="m-card__head">
          <div>
            <span className="m-eyebrow">Mes parrains</span>
            <h2 id="gen-sponsors-title">Parrain direct et parrains indirects</h2>
            <p>Le parrain direct est distingué des parrains indirects de la chaîne ascendante.</p>
          </div>
        </div>
        {directFirst.length === 0 ? (
          <p className="m-empty">Aucun parrain enregistré pour votre compte.</p>
        ) : (
          <ul className="gen-sponsor-list">
            {directFirst.map((ancestor, index) => {
              const direct = index === 0
              return (
                <li key={ancestor.userId} className={direct ? 'is-direct' : 'is-indirect'}>
                  <span className={`gen-sponsor-indicator${direct ? ' is-direct' : ''}`} aria-hidden="true">
                    {direct ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
                  </span>
                  <PersonAvatar
                    firstName={ancestor.firstName}
                    lastName={ancestor.lastName}
                    photoUrl={ancestor.photoUrl}
                    tone={direct ? 'gold' : 'blue'}
                  />
                  <div className="gen-sponsor-copy">
                    <div className="gen-sponsor-title">
                      <strong>{ancestor.firstName} {ancestor.lastName}</strong>
                      <span className={`gen-relation-badge ${direct ? 'is-direct' : 'is-indirect'}`}>
                        {direct ? 'Parrain direct' : 'Parrain indirect'}
                      </span>
                    </div>
                    <code>{ancestor.humanetId}</code>
                    <small>
                      Niveau {ancestor.positionLevel} · {ancestor.relation}
                      {ancestor.isRoot ? ' · Racine de la branche' : ''}
                      {' · '}Inscrit le {formatLongDate(ancestor.joinedAt)}
                    </small>
                  </div>
                  <StatusBadge status={ancestor.accountStatus} />
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="m-card gen-section" aria-labelledby="gen-downline-title">
        <div className="m-card__head">
          <div>
            <span className="m-eyebrow">Mes filleuls</span>
            <h2 id="gen-downline-title">Filleuls directs et indirects</h2>
            <p>Membres réellement rattachés à votre branche, avec leur statut, leur date d’inscription et leur profondeur.</p>
          </div>
        </div>

        <div className="gen-downline-stats">
          <div><span>Filleuls directs</span><strong>{data.directCount}</strong></div>
          <div><span>Filleuls indirects</span><strong>{data.indirectCount}</strong></div>
          <div><span>Total descendants</span><strong>{data.totalDownline}</strong></div>
          <div><span>Niveaux actifs</span><strong>{activeLevels}</strong></div>
        </div>

        {levels.length > 0 && (
          <div className="gen-levels" aria-label="Nombre de membres par niveau sous vous">
            {levels.map((level) => (
              <button
                key={level.depth}
                type="button"
                className={`gen-level-chip${depthFilter === level.depth ? ' is-active' : ''}`}
                onClick={() => setDepthFilter((current) => current === level.depth ? 'all' : level.depth)}
                aria-pressed={depthFilter === level.depth}
              >
                <span>Profondeur {level.depth}</span>
                <strong>{level.members.length} membre{level.members.length > 1 ? 's' : ''}</strong>
              </button>
            ))}
          </div>
        )}

        {data.downline.length === 0 ? (
          <div className="gen-empty">
            <span className="gen-empty__icon"><Users size={22} aria-hidden="true" /></span>
            <strong>Aucun filleul enregistré pour le moment.</strong>
            <p>Partagez votre lien de parrainage depuis « Mon réseau ». Chaque nouvelle inscription validée apparaîtra ici automatiquement.</p>
          </div>
        ) : (
          <>
            <div className="gen-filters">
              <label className="gen-filter">
                <span>Type de filleul</span>
                <select
                  value={relationFilter}
                  onChange={(event) => setRelationFilter(event.target.value as typeof relationFilter)}
                >
                  <option value="all">Tous ({data.totalDownline})</option>
                  <option value="direct">Directs ({data.directCount})</option>
                  <option value="indirect">Indirects ({data.indirectCount})</option>
                </select>
              </label>
              <label className="gen-filter">
                <span>Profondeur</span>
                <select
                  value={depthFilter === 'all' ? 'all' : String(depthFilter)}
                  onChange={(event) => setDepthFilter(event.target.value === 'all' ? 'all' : Number(event.target.value))}
                >
                  <option value="all">Tous les niveaux</option>
                  {levels.map((level) => (
                    <option key={level.depth} value={level.depth}>Profondeur {level.depth} ({level.members.length})</option>
                  ))}
                </select>
              </label>
            </div>

            {filteredDownline.length === 0 ? (
              <p className="m-empty">Aucun filleul ne correspond à ces filtres.</p>
            ) : (
              <div className="gen-downline-table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Membre</th>
                      <th scope="col">Relation</th>
                      <th scope="col">Profondeur</th>
                      <th scope="col">Position</th>
                      <th scope="col">Niveau SAVE</th>
                      <th scope="col">Statut</th>
                      <th scope="col">Inscription</th>
                      <th scope="col"><span className="sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDownline.map((person) => (
                      <tr key={person.userId}>
                        <td>
                          <span className="gen-table-person">
                            <PersonAvatar
                              firstName={person.firstName}
                              lastName={person.lastName}
                              photoUrl={person.photoUrl}
                              tone={person.depth === 1 ? 'gold' : 'blue'}
                            />
                            <span>
                              <strong>{person.firstName} {person.lastName}</strong>
                              <code>{person.humanetId}</code>
                            </span>
                          </span>
                        </td>
                        <td>
                          <span className={`gen-relation-badge ${person.depth === 1 ? 'is-direct' : 'is-indirect'}`}>
                            {person.depth === 1 ? 'Filleul direct' : 'Filleul indirect'}
                          </span>
                        </td>
                        <td>Niveau {person.depth}</td>
                        <td>Niveau {person.positionLevel}</td>
                        <td><span className="m-tag">{ranks?.byUser.get(person.userId)?.code ?? '—'}</span></td>
                        <td><StatusBadge status={person.accountStatus} /></td>
                        <td>{formatLongDate(person.joinedAt)}</td>
                        <td>
                          <button className="gen-link-btn" type="button" onClick={() => locateInTree(person.userId)}>
                            Voir dans l’arbre
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>

      <p className="gen-footnote">
        <UserRound size={14} aria-hidden="true" />
        Seules les informations autorisées du réseau sont affichées : nom, matricule, photo si disponible, niveau,
        relation, statut du compte et date d’inscription. Aucun téléphone, e-mail d’un tiers, document ni donnée financière n’est exposé.
      </p>
    </div>
  )
}
