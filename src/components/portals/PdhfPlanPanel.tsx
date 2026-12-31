import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Award, CheckCircle2, Circle, Coins, GitFork, Layers, Network, ScrollText, Users, type LucideIcon } from 'lucide-react'

import { PortalNotice, PortalPageHead, PortalStat } from '@/components/portals/PortalKit'
import { gradeLabels } from '@/data/badges'
import {
  pdhfArchitecture,
  pdhfGovernance,
  pdhfLexicon,
  pdhfLevels,
  pdhfMindcoinRates,
  pdhfPaymentCalendar,
  pdhfPaymentCircuit,
  pdhfPresentationGroups,
  pdhfPresentationSource,
  pdhfReference,
  pdhfTransmissionChain,
  pdhfTransmissionRelays,
  pdhfWorkPathSource,
  pdhfWorkRoles,
} from '@/data/pdhf'
import type { PortalConfig } from '@/data/portals'
import type { Loadable } from '@/lib/member-format'
import type { GenealogySnapshot } from '@/lib/genealogy-schema'
import type { NetworkSnapshot } from '@/lib/network-schema'
import { getGenealogy, PortalError } from '@/lib/portal-api'
import { computeSaveRanks, saveRankRule } from '@/lib/save-rank'

type PdhfMode = 'plan' | 'work'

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
  const ranks = !onGenealogy ? null : genealogy.kind === 'ready' ? computeSaveRanks(genealogy.data) : null
  const myInfo = ranks?.me ?? null
  const myRank = myInfo ? saveRankRule(myInfo.code) : null
  const direct = myInfo?.direct ?? gen1
  const maxDepth = myInfo?.depth ?? 0
  const maxGeneration = [...data.generations].reverse().find((item) => item.count > 0)?.generation ?? 0

  return (
    <>
      <div className="portal-stats">
        <PortalStat icon={Users} label="Filleuls directs" value={direct} note="Génération 1" />
        <PortalStat icon={Network} label="Réseau total (N)" value={data.total} note="Neuf générations" />
        <PortalStat icon={GitFork} label="Génération la plus profonde" value={maxGeneration > 0 ? `G${maxGeneration}` : '—'} note={myInfo ? `Profondeur ${maxDepth}` : 'Selon votre réseau réel'} />
        <PortalStat icon={Award} label="Niveau SAVE" value={myRank ? myRank.code : '—'} note={myRank ? myRank.name : 'Calculé sur votre arbre'} />
        <PortalStat icon={Award} label="Grade HUMANET" value={gradeLabels[data.grade]} note="Grade de l’espace membre" />
      </div>

      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Niveau SAVE calculé sur votre arbre réel</span>
            <h2>Votre niveau SAVE et son évolution</h2>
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
          <CheckLine ok={direct >= 1}>
            <strong>LBB.A</strong> — au moins 1 filleul direct ({direct} actuellement).
          </CheckLine>
          <CheckLine ok={maxDepth >= 2}>
            <strong>LBS.A</strong> — au moins 1 filleul direct ayant lui-même au moins 1 filleul direct.
          </CheckLine>
          <CheckLine ok={maxDepth >= 3}>
            <strong>LBG.A</strong> — au moins 1 filleul direct ayant un filleul direct qui a lui-même au moins 1 filleul direct.
          </CheckLine>
          <CheckLine ok={(myInfo?.directGold ?? 0) >= 2}>
            <strong>LB.A1</strong> — au moins 2 LBG.A référés ou parrainés ({myInfo?.directGold ?? 0} filleul{(myInfo?.directGold ?? 0) > 1 ? 's' : ''} direct{(myInfo?.directGold ?? 0) > 1 ? 's' : ''} au niveau LBG.A).
          </CheckLine>
        </ul>
        {myRank && (
          <p className="portal-hint">
            <strong>Niveau actuel : {myRank.code} — {myRank.name}.</strong> {myRank.condition} {myRank.next}
          </p>
        )}
        <p className="portal-hint">
          Ce niveau est calculé automatiquement à partir des liens de parrainage réels de {portal.name}.
          À l’inscription, chaque nouveau participant entre comme SAVER. Il devient ensuite LBB.A, LBS.A puis LBG.A
          quand la chaîne de parrainage sous lui s’agrandit. Le grade de l’espace membre reste attribué par les
          responsables. Les conditions des paliers au-dessus de LB.A1 dépendent du niveau de vos filleuls
          (LB.S2, LB.P2, IDR, FRT) et du paiement des tranches ; elles ne sont pas vérifiées automatiquement.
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
  const [saveGroup, lifebankSupport, lifebankDirection, cdhfGroup] = pdhfPresentationGroups
  return (
    <>
      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Vue d’ensemble</span>
            <h2>Architecture du programme</h2>
          </div>
          <Layers size={18} aria-hidden="true" />
        </div>
        <div className="pdhf-arch-grid">
          {pdhfArchitecture.map((item) => (
            <article className="pdhf-arch-card" key={item.n}>
              <span className="pdhf-arch-card__n">{item.n}.</span>
              <strong>{item.title}</strong>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <PresentationGroup group={saveGroup} icon={Award} />
      <PresentationGroup group={lifebankSupport} icon={Coins} />
      <PresentationGroup group={lifebankDirection} icon={Coins} />

      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Flux MindCoin</span>
            <h2>Taux du débit MindCoin</h2>
          </div>
          <Coins size={18} aria-hidden="true" />
        </div>
        <div className="pdhf-rates">
          {pdhfMindcoinRates.map((row) => (
            <div className="pdhf-rate" key={row.label}>
              <span className="pdhf-rate__label">{row.label}</span>
              <span className="pdhf-rate__track" aria-hidden="true"><span style={{ width: `${row.width}%` }} /></span>
              <strong>{row.rate}</strong>
            </div>
          ))}
        </div>
        <p className="portal-hint">N = nombre total d’inscrits par réseau.</p>
      </section>

      <PresentationGroup group={cdhfGroup} icon={Layers} />

      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Organigramme 1</span>
            <h2>Circuit des paiements</h2>
          </div>
          <Coins size={18} aria-hidden="true" />
        </div>
        <p className="portal-muted">Ordre de la base SAVE au sommet H-TRADE. Les flèches indiquent qui finance qui.</p>
        <div className="pdhf-split">
          <ol className="pdhf-stack" aria-label="Circuit des paiements, du sommet à la base">
            {pdhfPaymentCircuit.stack.map((item) => (
              <li key={item} className={stackTone(item)}>{item}</li>
            ))}
          </ol>
          <div className="pdhf-split__side">
            {pdhfPaymentCircuit.payers.map((payer) => (
              <article className="pdhf-relay" key={payer.entity}>
                <strong>{payer.entity} · {payer.label}</strong>
                <p>{payer.beneficiaries}</p>
              </article>
            ))}
            <p className="portal-hint">{pdhfPaymentCircuit.cycle}</p>
          </div>
        </div>
      </section>

      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Organigramme 2</span>
            <h2>Chaîne de transmission</h2>
          </div>
          <Network size={18} aria-hidden="true" />
        </div>
        <p className="portal-muted">Du sommet H-TRADE jusqu’à la SAVE, puis remontée des informations.</p>
        <ol className="pdhf-stack pdhf-stack--compact" aria-label="Chaîne de transmission, du sommet à la base">
          {pdhfTransmissionChain.map((item) => (
            <li key={item} className={stackTone(item)}>{item}</li>
          ))}
        </ol>
        <div className="pdhf-arch-grid pdhf-relays">
          {pdhfTransmissionRelays.map((relay) => (
            <article className="pdhf-relay" key={relay.role}>
              <strong>{relay.role}</strong>
              <ul className="portal-bullets">
                {relay.items.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Calendrier des paiements</span>
            <h2>Calendrier des paiements FRT</h2>
          </div>
          <Coins size={18} aria-hidden="true" />
        </div>
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Entité</th>
                <th>Bénéficiaires</th>
                <th>Fréquence</th>
              </tr>
            </thead>
            <tbody>
              {pdhfPaymentCalendar.map((row) => (
                <tr key={row.entity}>
                  <td><strong>{row.entity}</strong></td>
                  <td>{row.beneficiaries}</td>
                  <td>{row.frequency}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="portal-hint">Source : {pdhfWorkPathSource} et {pdhfPresentationSource}.</p>
      </section>

      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Gouvernance</span>
            <h2>Points clés de gouvernance</h2>
          </div>
          <ScrollText size={18} aria-hidden="true" />
        </div>
        <ol className="pdhf-gov">
          {pdhfGovernance.map((item, index) => (
            <li key={item}><span>0{index + 1}</span>{item}</li>
          ))}
        </ol>
      </section>

      <section className="portal-panel">
        <details className="pdhf-details">
          <summary>
            <span>
              <span className="portal-eyebrow">Document détaillé</span>
              <strong>Rôles et responsabilités — détail du document</strong>
            </span>
            <Users size={18} aria-hidden="true" />
          </summary>
          {groups.map(([group, roles]) => (
            <div className="pdhf-details__group" key={group}>
              <strong>{group}</strong>
              <div className="pdhf-role-grid">
                {roles.map((role) => (
                  <article className="pdhf-role" key={role.code}>
                    <header>
                      <span className="portal-tag">{role.code}</span>
                      <h3>{role.title}</h3>
                    </header>
                    {role.summary && <p className="pdhf-role__summary">{role.summary}</p>}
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
            </div>
          ))}
        </details>
      </section>
    </>
  )
}

function PresentationGroup({ group, icon: Icon }: {
  group: (typeof pdhfPresentationGroups)[number]
  icon: LucideIcon
}) {
  return (
    <section className="portal-panel">
      <div className="portal-panel__head">
        <div>
          <span className="portal-eyebrow">{group.eyebrow}</span>
          <h2>{group.title}</h2>
        </div>
        <Icon size={18} aria-hidden="true" />
      </div>
      <div className="pdhf-arch-grid pdhf-arch-grid--four">
        {group.cards.map((card) => (
          <article className="pdhf-arch-card" key={card.code}>
            <strong>{card.label}</strong>
            <p>{card.text}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

function stackTone(item: string) {
  if (item === 'H-TRADE') return 'is-top'
  if (item === 'FRT 3') return 'is-frt is-frt-hot'
  if (item.startsWith('FRT')) return 'is-frt'
  if (item === 'COPRO-HI' || item === 'AW+' || item === 'SCI-DI' || item === 'IDR') return 'is-cdhf'
  if (item.startsWith('LB.')) return 'is-lifebank'
  if (item === 'LBG.A' || item === 'LBS.A' || item === 'LBB.A') return 'is-amb'
  if (item === 'SAVE') return 'is-save'
  return ''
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
          ? 'Architecture du programme, paliers ambassadeurs, LifeBank, pôles CDHF, circuit des paiements, chaîne de transmission et gouvernance.'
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
