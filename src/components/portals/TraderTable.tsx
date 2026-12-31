import { useEffect, useMemo, useState } from 'react'
import { GitFork, Network, RefreshCw, Route, Users } from 'lucide-react'

import { GenerationsBarChart } from '@/components/portals/HtradeCharts'
import { PortalEmpty, PortalNotice, PortalPageHead, PortalStat } from '@/components/portals/PortalKit'
import { formatLongDate, type Loadable } from '@/lib/member-format'
import type { GenealogySnapshot } from '@/lib/genealogy-schema'
import { getGenealogy, PortalError } from '@/lib/portal-api'
import type { PortalConfig } from '@/data/portals'

const generationScale = 'H9G = 10 H8G = 10 H7G = 10 H6G = 10 H5G = 10 H4G = 10 H3G = 10 H2G = 10 H1G = 10 H-TRADE'

function generationLabel(depth: number) {
  return depth <= 9 ? `H${depth}G` : `Au-delà de H9G (niveau ${depth})`
}

function useGenealogy() {
  const [state, setState] = useState<Loadable<GenealogySnapshot>>({ kind: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  useEffect(() => {
    let active = true
    setState({ kind: 'loading' })
    getGenealogy()
      .then((data) => { if (active) setState({ kind: 'ready', data }) })
      .catch((failure: unknown) => {
        if (active) {
          setState({
            kind: 'error',
            message: failure instanceof PortalError ? failure.message : 'Votre réseau est momentanément indisponible.',
          })
        }
      })
    return () => { active = false }
  }, [reloadKey])
  return { state, reload: () => setReloadKey((value) => value + 1) }
}

export function TraderTable({ portal }: { portal: PortalConfig }) {
  const { state, reload } = useGenealogy()

  const table = useMemo(() => {
    if (state.kind !== 'ready') return null
    const data = state.data
    const childrenBySponsor = new Map<string, number>()
    const parentByUser = new Map<string, string | null>()
    for (const member of data.downline) {
      parentByUser.set(member.userId, member.sponsorUserId)
      if (member.sponsorUserId) {
        childrenBySponsor.set(member.sponsorUserId, (childrenBySponsor.get(member.sponsorUserId) ?? 0) + 1)
      }
    }
    const branchByUser = new Map<string, number>()
    for (const member of data.downline) {
      const seen = new Set<string>()
      let parent = member.sponsorUserId
      while (parent && parent !== data.profile.userId && !seen.has(parent)) {
        seen.add(parent)
        branchByUser.set(parent, (branchByUser.get(parent) ?? 0) + 1)
        parent = parentByUser.get(parent) ?? null
      }
    }
    const sorted = [...data.downline].sort((a, b) => a.depth - b.depth || a.joinedAt.localeCompare(b.joinedAt) || a.humanetId.localeCompare(b.humanetId))
    return { data, childrenBySponsor, branchByUser, sorted }
  }, [state])

  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Tableau trader"
        title="Tableau trader du réseau"
        description="Vue des activités réelles de votre réseau : membres par génération H1G à H9G, filleuls directs et activité de branche."
        actions={(
          <button className="portal-btn portal-btn--ghost" type="button" onClick={reload}>
            <RefreshCw size={14} aria-hidden="true" /> Actualiser
          </button>
        )}
      />

      <PortalNotice tone="info" title="Données réelles du réseau uniquement">
        <p>
          Ce tableau est construit avec la généalogie réelle de votre compte. Aucune donnée de marché, aucun cours et
          aucune performance de trading ne sont simulés. Les membres n’affichent que les informations déjà visibles
          dans votre généalogie : nom, matricule, génération, inscription et statut du compte.
        </p>
      </PortalNotice>

      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Système générationnel</span>
            <h2>Échelle H1G à H9G</h2>
          </div>
          <GitFork size={18} aria-hidden="true" />
        </div>
        <p className="mc-scale">{generationScale}</p>
        <p className="portal-muted">
          Chaque génération compte dix fois le niveau inférieur. Chaque membre de votre réseau est rattaché à une
          génération selon sa distance de parrainage par rapport à vous.
        </p>
      </section>

      {state.kind === 'loading' && <div className="portal-loading" role="status">Chargement des activités du réseau…</div>}
      {state.kind === 'error' && (
        <div className="portal-alert" role="alert">
          {state.message}
          <button className="portal-btn portal-btn--ghost" type="button" onClick={reload}>Réessayer</button>
        </div>
      )}

      {table && (
        <>
          <div className="portal-stats">
            <PortalStat icon={Users} label="Membres du réseau" value={table.data.totalDownline} note="Toutes générations confondues" />
            <PortalStat icon={Network} label="Filleuls directs" value={table.data.directCount} note="Génération H1G" />
            <PortalStat icon={Route} label="Générations actives" value={new Set(table.sorted.map((member) => member.depth)).size} note="Parmi H1G à H9G et au-delà" />
            <PortalStat icon={GitFork} label="Branches indirectes" value={table.data.indirectCount} note="Hors filleuls directs" />
          </div>

          <section className="portal-panel">
            <div className="portal-panel__head">
              <div>
                <span className="portal-eyebrow">Graphique</span>
                <h2>Répartition du réseau par génération</h2>
              </div>
              <GitFork size={18} aria-hidden="true" />
            </div>
            <p className="portal-muted">
              Source : votre généalogie réelle · Période : situation actuelle · Unité : membres.
            </p>
            <GenerationsBarChart downline={table.sorted} />
          </section>

          <section className="portal-panel">
            <div className="portal-panel__head">
              <div>
                <span className="portal-eyebrow">Trader</span>
                <h2>Tableau des activités du réseau ({table.sorted.length + 1})</h2>
              </div>
              <Users size={18} aria-hidden="true" />
            </div>
            <div className="portal-table-wrap">
              <table className="portal-table trader-table">
                <thead>
                  <tr>
                    <th>Trader</th>
                    <th>Matricule</th>
                    <th>Génération</th>
                    <th>Filleuls directs</th>
                    <th>Branche réseau</th>
                    <th>Inscription</th>
                    <th>Statut</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <strong>{table.data.profile.firstName} {table.data.profile.lastName}</strong>
                      <small>Vous · compte de départ</small>
                    </td>
                    <td>#{table.data.profile.humanetId}</td>
                    <td><span className="portal-tag">H-TRADE (base)</span></td>
                    <td>{table.childrenBySponsor.get(table.data.profile.userId) ?? 0}</td>
                    <td>{table.data.totalDownline}</td>
                    <td>{formatLongDate(table.data.profile.joinedAt)}</td>
                    <td><span className="mc-status mc-status--actif">Actif</span></td>
                  </tr>
                  {table.sorted.map((member) => (
                    <tr key={member.userId}>
                      <td>
                        <strong>{member.firstName} {member.lastName}</strong>
                        <small>Niveau {member.positionLevel}</small>
                      </td>
                      <td>#{member.humanetId}</td>
                      <td><span className="portal-tag">{generationLabel(member.depth)}</span></td>
                      <td>{table.childrenBySponsor.get(member.userId) ?? 0}</td>
                      <td>{table.branchByUser.get(member.userId) ?? 0}</td>
                      <td>{formatLongDate(member.joinedAt)}</td>
                      <td>
                        <span className={`mc-status mc-status--${member.accountStatus === 'active' ? 'actif' : 'utilise'}`}>
                          {member.accountStatus === 'active' ? 'Actif' : 'Suspendu'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {table.sorted.length === 0 && (
              <PortalEmpty icon={Users} title="Aucun membre dans votre réseau">
                <p>
                  Les membres de vos générations H1G à H9G apparaîtront dans ce tableau dès qu’ils seront rattachés à
                  votre réseau. Partez de votre code de parrainage dans LIFEBANK pour inviter vos filleuls.
                </p>
              </PortalEmpty>
            )}
            <p className="portal-hint">
              Colonnes « Filleuls directs » et « Branche réseau » : nombre de filleuls directs et nombre total de
              membres situés sous chaque personne. Aucun gain ni commission n’est calculé à partir de ce tableau.
            </p>
          </section>
        </>
      )}
    </>
  )
}
