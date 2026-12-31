import { useEffect, useMemo, useState } from 'react'
import {
  Check,
  Copy,
  RotateCw,
  Search,
  Share2,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react'

import { gradeLabels } from '@/data/badges'
import type { GenealogySnapshot } from '@/lib/genealogy-schema'
import type { NetworkLoadable } from '@/lib/member-format'
import { initials } from '@/lib/member-format'
import { getGenealogy } from '@/lib/portal-api'
import { computeSaveRanks } from '@/lib/save-rank'

export function MemberNetwork({ networkState, onRetry }: {
  networkState: NetworkLoadable
  onRetry: () => void
}) {
  const [copied, setCopied] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const [generationFilter, setGenerationFilter] = useState<number | 'all'>('all')
  const [genealogy, setGenealogy] = useState<GenealogySnapshot | null>(null)

  useEffect(() => {
    let active = true
    getGenealogy()
      .then((data) => { if (active) setGenealogy(data) })
      .catch(() => { /* le niveau SAVE reste masqué si l’arbre est indisponible */ })
    return () => { active = false }
  }, [])

  const ranks = useMemo(() => (genealogy ? computeSaveRanks(genealogy) : null), [genealogy])

  const allMembers = useMemo(() => {
    if (networkState.kind !== 'ready') return []
    return networkState.data.generations.flatMap((generation) =>
      generation.members.map((member) => ({ ...member, generation: generation.generation })),
    )
  }, [networkState])

  const filteredMembers = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return allMembers.filter((member) => {
      if (generationFilter !== 'all' && member.generation !== generationFilter) return false
      if (!needle) return true
      return `${member.firstName} ${member.lastName} ${member.humanetId}`.toLowerCase().includes(needle)
    })
  }, [allMembers, query, generationFilter])

  if (networkState.kind === 'loading') {
    return (
      <div className="m-page">
        <div className="m-card m-state" role="status">Chargement de votre réseau…</div>
      </div>
    )
  }
  if (networkState.kind === 'error') {
    return (
      <div className="m-page">
        <div className="m-card m-state" role="alert">
          <h1>Réseau indisponible</h1>
          <p>{networkState.message}</p>
          <button className="button button--primary" type="button" onClick={onRetry}>
            <RotateCw size={16} aria-hidden="true" /> Réessayer
          </button>
        </div>
      </div>
    )
  }

  const { data: network } = networkState
  const referralLink = `${window.location.origin}/inscription?parrain=${encodeURIComponent(network.referralCode)}`
  const direct = network.generations[0]?.count ?? 0
  const indirect = network.total - direct
  const activeGenerations = network.generations.filter((generation) => generation.count > 0).length
  const current = selected ?? (generationFilter !== 'all'
    ? generationFilter
    : (network.generations.find((generation) => generation.count > 0)?.generation ?? 1))
  const currentGeneration = network.generations.find((generation) => generation.generation === current) ?? network.generations[0]

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(referralLink)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const share = async () => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'HUMANET FOUNDATION', text: 'Rejoignez HUMANET FOUNDATION avec mon lien de parrainage.', url: referralLink })
        return
      } catch {
        return
      }
    }
    await copy()
  }

  const selectGeneration = (generation: number) => {
    if (currentGeneration.generation === generation && generationFilter === generation) {
      setSelected(null)
      setGenerationFilter('all')
      return
    }
    setSelected(generation)
    setGenerationFilter(generation)
  }

  return (
    <div className="m-page">
      <header className="m-page-head">
        <div>
          <span className="m-eyebrow">Réseau de parrainage</span>
          <h1>Mon réseau</h1>
          <p>Visualisez votre arbre sur neuf générations, de +H1G à +H9G, et retrouvez chaque membre.</p>
        </div>
        <span className="m-grade-pill">Niveau SAVE · {ranks ? ranks.me.code : '—'}</span>
      </header>

      <div className="network-stats">
        <div className="m-stat"><span className="m-stat__icon m-stat__icon--blue"><UserRound size={19} aria-hidden="true" /></span><div><span>Filleuls directs</span><strong>{direct}</strong><small>Génération +H1G</small></div></div>
        <div className="m-stat"><span className="m-stat__icon m-stat__icon--cyan"><Users size={19} aria-hidden="true" /></span><div><span>Membres indirects</span><strong>{indirect}</strong><small>Générations +H2G à +H9G</small></div></div>
        <div className="m-stat"><span className="m-stat__icon m-stat__icon--violet"><Sparkles size={19} aria-hidden="true" /></span><div><span>Total du réseau</span><strong>{network.total}</strong><small>{network.total > 1 ? 'membres inscrits' : 'membre inscrit'}</small></div></div>
        <div className="m-stat"><span className="m-stat__icon m-stat__icon--gold"><Users size={19} aria-hidden="true" /></span><div><span>Générations actives</span><strong>{activeGenerations} / 9</strong><small>niveaux avec au moins un membre</small></div></div>
      </div>

      <div className="network-layout">
        <section className="m-card network-pyramid-card" aria-labelledby="pyramid-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Arbre généalogique</span>
              <h2 id="pyramid-title">Pyramide du réseau</h2>
              <p>Touchez une génération pour voir ses membres. La largeur représente la taille du niveau.</p>
            </div>
          </div>

          <div className="network-pyramid">
            <div className="network-apex">
              <span className="network-apex__avatar">
                {network.photoUrl ? <img src={network.photoUrl} alt="" loading="lazy" /> : <UserRound size={20} aria-hidden="true" />}
              </span>
              <div><strong>Vous</strong><small>Point de départ du réseau</small></div>
            </div>
            <div className="network-levels" role="group" aria-label="Générations du réseau">
              {network.generations.map((generation) => {
                const width = 30 + (generation.generation - 1) * 8.75
                const isActive = current === generation.generation
                return (
                  <button
                    key={generation.generation}
                    type="button"
                    className={`network-tier${isActive ? ' network-tier--active' : ''}${generation.count === 0 ? ' network-tier--empty' : ''}`}
                    style={{ width: `${width}%` }}
                    aria-pressed={isActive}
                    aria-label={`Génération +H${generation.generation}G, ${generation.count} membre${generation.count > 1 ? 's' : ''}`}
                    onClick={() => selectGeneration(generation.generation)}
                  >
                    <span className="network-tier__label">+H{generation.generation}G</span>
                    <span className="network-tier__count">{generation.count}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="network-detail">
            <h3>+H{currentGeneration.generation}G · {currentGeneration.count} {currentGeneration.count > 1 ? 'membres' : 'membre'}</h3>
            {currentGeneration.members.length === 0 ? (
              <p className="network-empty">Aucun membre à cette génération pour le moment.</p>
            ) : (
              <ul className="network-member-list">
                {currentGeneration.members.map((member) => (
                  <li key={member.humanetId}>
                    <span className="network-member__avatar" aria-hidden="true">
                      {member.photoUrl ? <img src={member.photoUrl} alt="" loading="lazy" /> : initials(member.firstName, member.lastName)}
                    </span>
                    <span className="network-member__copy">
                      <strong>{member.firstName} {member.lastName}</strong>
                      <small>{member.humanetId}{ranks?.byHumanetId.get(member.humanetId) ? ` · ${ranks.byHumanetId.get(member.humanetId)?.code}` : ''}</small>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="m-card network-referral" aria-labelledby="referral-title">
          <div className="network-referral__head">
            <span className="network-referral__icon"><Share2 size={18} aria-hidden="true" /></span>
            <div>
              <h2 id="referral-title">Parrainage</h2>
              <p>Partagez votre lien personnel pour parrainer de nouveaux membres.</p>
            </div>
          </div>
          <label htmlFor="referral-link">Mon lien d’invitation</label>
          <div className="network-referral__row">
            <input id="referral-link" readOnly value={referralLink} onFocus={(event) => event.currentTarget.select()} />
            <button className="button button--primary" type="button" onClick={() => { void copy() }}>
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              {copied ? 'Copié' : 'Copier'}
            </button>
          </div>
          <button className="button button--light network-share" type="button" onClick={() => { void share() }}>
            <Share2 size={16} aria-hidden="true" /> Partager mon lien
          </button>
          <dl className="network-referral__meta">
            <div><dt>Code de parrainage</dt><dd>{network.referralCode}</dd></div>
            <div><dt>Grade de l’espace membre</dt><dd>{gradeLabels[network.grade]}</dd></div>
            <div>
              <dt>Mon parrain</dt>
              <dd>
                {network.sponsor
                  ? `${network.sponsor.firstName} ${network.sponsor.lastName} (${network.sponsor.humanetId})`
                  : 'Aucun parrain enregistré pour ce compte.'}
              </dd>
            </div>
          </dl>
          <p className="network-note">
            Le réseau compte les inscriptions sur neuf générations. Niveau SAVE : SAVER à l’inscription, LBB.A avec 1 filleul direct, LBS.A quand un filleul direct parraine à son tour, LBG.A quand la chaîne atteint 3 filleuls directs. Aucune commission ni paiement n’est calculé automatiquement.
          </p>
        </section>
      </div>

      <section className="m-card" aria-labelledby="directory-title">
        <div className="m-card__head">
          <div>
            <span className="m-eyebrow">Annuaire du réseau</span>
            <h2 id="directory-title">Membres de mon réseau</h2>
            <p>Seules les informations autorisées sont affichées : nom, matricule et génération.</p>
          </div>
        </div>
        <div className="network-filters">
          <label className="network-search">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Rechercher un membre</span>
            <input
              type="search"
              placeholder="Rechercher un nom ou un matricule"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="network-filter">
            <span>Génération</span>
            <select
              value={generationFilter === 'all' ? 'all' : String(generationFilter)}
              onChange={(event) => {
                const value = event.target.value
                if (value === 'all') {
                  setGenerationFilter('all')
                  setSelected(null)
                } else {
                  const generation = Number(value)
                  setGenerationFilter(generation)
                  setSelected(generation)
                }
              }}
            >
              <option value="all">Toutes les générations</option>
              {network.generations.map((generation) => (
                <option key={generation.generation} value={generation.generation}>+H{generation.generation}G ({generation.count})</option>
              ))}
            </select>
          </label>
        </div>
        {filteredMembers.length === 0 ? (
          <p className="m-empty">
            {allMembers.length === 0
              ? 'Votre réseau est vide pour le moment. Partagez votre lien d’invitation pour commencer.'
              : 'Aucun membre ne correspond à votre recherche.'}
          </p>
        ) : (
          <div className="network-table-wrap">
            <table className="network-table">
              <thead>
                <tr><th scope="col">Membre</th><th scope="col">Matricule</th><th scope="col">Génération</th><th scope="col">Niveau SAVE</th></tr>
              </thead>
              <tbody>
                {filteredMembers.map((member) => (
                  <tr key={member.humanetId}>
                    <td>
                      <span className="network-member__avatar" aria-hidden="true">
                        {member.photoUrl ? <img src={member.photoUrl} alt="" loading="lazy" /> : initials(member.firstName, member.lastName)}
                      </span>
                      <strong>{member.firstName} {member.lastName}</strong>
                    </td>
                    <td><code>{member.humanetId}</code></td>
                    <td><span className="m-tag">+H{member.generation}G</span></td>
                    <td><span className="m-tag">{ranks?.byHumanetId.get(member.humanetId)?.code ?? '—'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
