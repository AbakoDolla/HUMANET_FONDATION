import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Award, CheckCircle2, Circle, Coins, GitFork, Network, Route, ScrollText, Users } from 'lucide-react'

import { PortalNotice, PortalPageHead, PortalStat } from '@/components/portals/PortalKit'
import { gradeLabels } from '@/data/badges'
import { pdhfLexicon, pdhfLevels, pdhfProgressionConditions, pdhfReference, pdhfWorkPathSource, pdhfWorkRoles } from '@/data/pdhf'
import type { PortalConfig } from '@/data/portals'
import type { Loadable } from '@/lib/member-format'
import type { GenealogySnapshot } from '@/lib/genealogy-schema'
import type { NetworkSnapshot } from '@/lib/network-schema'
import { getGenealogy, PortalError } from '@/lib/portal-api'

type PdhfMode = 'plan' | 'work'

type StructuralCounts = {
  direct: number
  directWithChild: number
  directWithGrandchild: number
  maxDepth: number
}

function useGenealogy(enabled: boolean) {
  const [state, setState] = useState<Loadable<GenealogySnapshot>>({ kind: 'loading' })
  useEffect(() => {
    if (!enabled) {
      setState({ kind: 'ready', data: null as unknown as GenealogySnapshot })
      return
    }
    let active = true
    getGenealogy()
      .then((data) => { if (active) setState({ kind: 'ready', data }) })
      .catch((failure: unknown) => {
        if (active) {
          setState({
            kind: 'error',
            message: failure instanceof PortalError ? failure.message : 'Votre arbre de parrainage est momentanément indisponible.',
          })
        }
      })
    return () => { active = false }
  }, [enabled])
  return state
}

function structuralCounts(genealogy: GenealogySnapshot | null): StructuralCounts | null {
  if (!genealogy) return null
  const children = new Map<string, string[]>()
  for (const member of genealogy.downline) {
    if (!member.sponsorUserId) continue
    const list = children.get(member.sponsorUserId) ?? []
    list.push(member.userId)
    children.set(member.sponsorUserId, list)
  }
  const directUsers = children.get(genealogy.profile.userId) ?? []
  const directWithChild = directUsers.filter((userId) => (children.get(userId)?.length ?? 0) > 0).length
  const directWithGrandchild = directUsers.filter((userId) =>
    (children.get(userId) ?? []).some((childId) => (children.get(childId)?.length ?? 0) > 0),
  ).length
  const maxDepth = genealogy.downline.reduce((max, member) => Math.max(max, member.depth), 0)
  return { direct: directUsers.length, directWithChild, directWithGrandchild, maxDepth }
}

function CheckLine({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className={ok ? 'pdhf-check is-ok' : 'pdhf-check'}>
      {ok ? <CheckCircle2 size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}
      <span>{children}</span>
    </li>
  )
}

function PersonalPdhf({ portal, network, genealogy, onGenealogy }: {
  portal: PortalConfig
  network: Loadable<NetworkSnapshot>
  genealogy: Loadable<GenealogySnapshot>
  onGenealogy?: boolean
}) {
  if (network.kind === 'loading') return <div className="portal-loading" role="status">Chargement de vos compteurs réseau…</div>
  if (network.kind === 'error') return <div className="portal-alert" role="alert">{network.message}</div>

  const data = network.data
  const gen1 = data.generations.find((item) => item.generation === 1)?.count ?? 0
  const counts = !onGenealogy ? null : genealogy.kind === 'ready' ? structuralCounts(genealogy.data) : null
  const direct = counts?.direct ?? gen1
  const eligibleBronze = direct >= 1
  const eligibleSilver = counts ? counts.directWithChild >= 1 : false
  const eligibleGold = counts ? counts.directWithGrandchild >= 1 : false
  const maxGeneration = [...data.generations].reverse().find((item) => item.count > 0)?.generation ?? 0

  return (
    <>
      <div className="portal-stats">
        <PortalStat icon={Users} label="Filleuls directs" value={direct} note="Génération 1" />
        <PortalStat icon={Network} label="Réseau total (N)" value={data.total} note="Neuf générations" />
        <PortalStat icon={GitFork} label="Génération la plus profonde" value={maxGeneration > 0 ? `G${maxGeneration}` : '—'} note={counts ? `Profondeur ${counts.maxDepth}` : 'Selon votre réseau réel'} />
        <PortalStat icon={Award} label="Grade HUMANET" value={gradeLabels[data.grade]} note="Grade de l’espace membre" />
      </div>

      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Conditions SAVE calculées sur votre arbre réel</span>
            <h2>Accès aux paliers ambassadeurs</h2>
          </div>
          <Award size={18} aria-hidden="true" />
        </div>
        {onGenealogy && genealogy.kind === 'loading' && (
          <p className="portal-muted">Analyse de votre arbre de parrainage en cours…</p>
        )}
        {onGenealogy && genealogy.kind === 'error' && (
          <div className="portal-alert" role="alert">{genealogy.message}</div>
        )}
        <ul className="pdhf-checks">
          <CheckLine ok={eligibleBronze}>
            <strong>LBB.A</strong> — au moins 1 filleul direct ({direct} actuellement).
          </CheckLine>
          <CheckLine ok={eligibleSilver}>
            <strong>LBS.A</strong> — au moins 1 filleul direct ayant lui-même au moins 1 filleul direct ({counts?.directWithChild ?? '—'} actuellement).
          </CheckLine>
          <CheckLine ok={eligibleGold}>
            <strong>LBG.A</strong> — au moins 1 filleul direct ayant un filleul direct qui a lui-même au moins 1 filleul direct ({counts?.directWithGrandchild ?? '—'} actuellement).
          </CheckLine>
        </ul>
        <p className="portal-hint">
          Ces indicateurs sont calculés à partir des liens de parrainage réels de {portal.name}. Ils ne changent pas
          automatiquement votre grade : l’attribution reste faite par les responsables. Les conditions des paliers
          supérieurs dépendent du grade des filleuls (LBG.A, LB.S2, LB.P2, IDR, FRT) et ne sont pas vérifiables
          automatiquement avec les données actuelles.
        </p>
      </section>
    </>
  )
}

function PlanReference() {
  return (
    <section className="portal-panel">
      <div className="portal-panel__head">
        <div>
          <span className="portal-eyebrow">Référence officielle</span>
          <h2>Principe et valeurs de référence</h2>
        </div>
        <Coins size={18} aria-hidden="true" />
      </div>
      <div className="pdhf-formula">
        <span>SAVE = n</span>
        <span>∑ SAVE = N</span>
        <span>{pdhfReference.formula}</span>
      </div>
      <div className="pdhf-examples">
        {pdhfReference.examples.map((item) => (
          <div key={item.rate}>
            <strong>{item.rate}</strong>
            <span>{item.value}</span>
          </div>
        ))}
      </div>
      <p className="portal-muted">
        n = nouveau participant inscrit. N = nombre total de nouveaux participants inscrits par réseau.
        Source : {pdhfReference.source}.
      </p>
    </section>
  )
}

function LevelCard({ level, focus }: { level: (typeof pdhfLevels)[number]; focus?: number }) {
  const isFocus = focus === level.id
  return (
    <section className={isFocus ? 'portal-panel pdhf-level is-focus' : 'portal-panel pdhf-level'}>
      <div className="portal-panel__head">
        <div>
          <span className="portal-eyebrow">Niveau {level.id} · {level.division}</span>
          <h2>{level.name}</h2>
        </div>
        {isFocus ? <span className="portal-pill">Votre division</span> : <ScrollText size={18} aria-hidden="true" />}
      </div>
      <div className="pdhf-grade-grid">
        {level.grades.map((grade) => (
          <article className="pdhf-grade" key={grade.code}>
            <header>
              <span className="portal-tag">{grade.code}</span>
              <h3>{grade.name}</h3>
            </header>
            <p className="pdhf-grade__role">{grade.role}</p>
            <dl className="pdhf-grade__facts">
              <div>
                <dt>Rémunération</dt>
                <dd>{grade.remuneration}</dd>
              </div>
              <div>
                <dt>Exemple du document</dt>
                <dd>{grade.example}</dd>
              </div>
              <div>
                <dt>Paiement / transmission</dt>
                <dd>{grade.payment}</dd>
              </div>
            </dl>
            {grade.nextCondition && (
              <p className="pdhf-condition"><strong>Condition de passage :</strong> {grade.nextCondition}</p>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}

function WorkPath() {
  const groups = useMemo(() => {
    const map = new Map<string, typeof pdhfWorkRoles>()
    for (const role of pdhfWorkRoles) {
      const list = map.get(role.group) ?? []
      list.push(role)
      map.set(role.group, list)
    }
    return [...map.entries()]
  }, [])
  return (
    <>
      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Chaîne de transmission</span>
            <h2>Conditions de progression</h2>
          </div>
          <Route size={18} aria-hidden="true" />
        </div>
        <ul className="pdhf-conditions">
          {pdhfProgressionConditions.map((item) => (
            <li key={`${item.from}-${item.to}`}>
              <span className="portal-tag">{item.from} → {item.to}</span>
              <p>{item.condition}</p>
            </li>
          ))}
        </ul>
      </section>
      {groups.map(([group, roles]) => (
        <section className="portal-panel" key={group}>
          <div className="portal-panel__head">
            <div>
              <span className="portal-eyebrow">Rôles et responsabilités</span>
              <h2>{group}</h2>
            </div>
            <Users size={18} aria-hidden="true" />
          </div>
          <div className="pdhf-role-grid">
            {roles.map((role) => (
              <article className="pdhf-role" key={role.code}>
                <header>
                  <span className="portal-tag">{role.code}</span>
                  <h3>{role.title}</h3>
                </header>
                <ul className="portal-bullets">
                  {role.missions.map((mission) => <li key={mission}>{mission}</li>)}
                </ul>
                {role.transmission.length > 0 && (
                  <>
                    <strong className="pdhf-role__sub">Chaîne de transmission</strong>
                    <ul className="portal-bullets">
                      {role.transmission.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  </>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}
      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Calendrier des paiements</span>
            <h2>Responsables et périodes</h2>
          </div>
          <Coins size={18} aria-hidden="true" />
        </div>
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Payeur</th>
                <th>Bénéficiaires</th>
                <th>Période</th>
              </tr>
            </thead>
            <tbody>
              <tr><td><strong>FRT 1</strong></td><td>LBB.A, LBS.A, LBG.A</td><td>Chaque jour par semaine</td></tr>
              <tr><td><strong>FRT 2</strong></td><td>LB.A1, LB.A2, LB.S1, LB.S2, LB.D1, LB.D2, LB.P1, LB.P2</td><td>Chaque semaine par mois</td></tr>
              <tr><td><strong>FRT 3</strong></td><td>COPRO-HI, AW+, SCI-DI, IDR</td><td>Chaque mois par trimestre</td></tr>
              <tr><td><strong>FRT 4</strong></td><td>FRT 3</td><td>Chaque trimestre par an</td></tr>
              <tr><td><strong>H-TRADE</strong></td><td>FRT 4</td><td>Chaque année</td></tr>
            </tbody>
          </table>
        </div>
        <p className="portal-hint">Source : {pdhfWorkPathSource}.</p>
      </section>
    </>
  )
}

export function PdhfPlanPanel({
  portal,
  network,
  focus,
  mode,
}: {
  portal: PortalConfig
  network: Loadable<NetworkSnapshot>
  focus?: number
  mode: PdhfMode
}) {
  const needsGenealogy = network.kind === 'ready'
  const genealogy = useGenealogy(needsGenealogy)

  return (
    <>
      <PortalPageHead
        portal={portal}
        label={mode === 'work' ? 'Chemin de travail' : 'Plan de rémunération'}
        title={mode === 'work' ? 'Chemin de travail au sein du PDHF' : 'Plans de rémunération PDHF'}
        description={mode === 'work'
          ? 'Organisation, rôles et chaîne de transmission entre la SAVE, LIFEBANK, le CDHF, la FRT et H-TRADE.'
          : 'Six niveaux et vingt paliers de rémunération, avec les formules et conditions officielles du PDHF.'}
      />

      <PortalNotice tone="warning" title="Référence documentaire — aucun gain calculé automatiquement">
        <p>
          Les règles ci-dessous sont la transcription des documents officiels fournis. Aucun ticket, aucun solde
          MindCoin et aucun paiement ne sont crédités automatiquement par cet écran. Le document de rémunération retient
          une base <strong>iC = 1 500 $</strong>, alors que la section MindCoin affiche 1 iC = 1 $ = 1 h. Cette
          différence doit être confirmée par la fondation avant tout calcul réel.
        </p>
      </PortalNotice>

      <PersonalPdhf portal={portal} network={network} genealogy={genealogy} onGenealogy={needsGenealogy} />

      {mode === 'work' ? (
        <WorkPath />
      ) : (
        <>
          <PlanReference />
          {pDhfOrderedLevels(focus).map((level) => <LevelCard key={level.id} level={level} focus={focus} />)}
          <section className="portal-panel">
            <div className="portal-panel__head">
              <div>
                <span className="portal-eyebrow">Lexique</span>
                <h2>Termes et abréviations</h2>
              </div>
              <ScrollText size={18} aria-hidden="true" />
            </div>
            <dl className="pdhf-lexicon">
              {pdhfLexicon.map((item) => (
                <div key={item.term}>
                  <dt>{item.term}</dt>
                  <dd>{item.meaning}</dd>
                </div>
              ))}
            </dl>
          </section>
        </>
      )}
    </>
  )
}

function pDhfOrderedLevels(focus?: number) {
  if (!focus) return pdhfLevels
  return [...pdhfLevels].sort((a, b) => Number(b.id === focus) - Number(a.id === focus))
}
