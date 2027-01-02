import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import {
  CheckCircle2,
  FileText,
  Lock,
  Megaphone,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react'

import { formatLongDate, type WorkspaceLoadable } from '@/lib/member-format'
import type { PortalConfig } from '@/data/portals'

export function PortalPageHead({
  portal,
  label,
  title,
  description,
  actions,
}: {
  portal: PortalConfig
  label: string
  title: string
  description: string
  actions?: ReactNode
}) {
  return (
    <header className="portal-head">
      <nav className="portal-breadcrumb" aria-label="Fil d’Ariane">
        <a href="#ecosysteme">Espace membre</a>
        <span aria-hidden="true">/</span>
        <a href={`#portail/${portal.slug}`}>{portal.name}</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{label}</span>
      </nav>
      <div className="portal-head__row">
        <div className="portal-head__main">
          <span className="portal-head__logo">
            <img src={portal.logo} alt={`Logo ${portal.name}`} width={58} height={58} />
          </span>
          <div>
            <span className="portal-eyebrow">{portal.name} · {portal.tagline}</span>
            <h1>{title}</h1>
            <p>{description}</p>
          </div>
        </div>
        {actions && <div className="portal-head__actions">{actions}</div>}
      </div>
    </header>
  )
}

export function PortalStat({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: LucideIcon
  label: string
  value: string | number
  note: string
}) {
  return (
    <div className="portal-stat">
      <span className="portal-stat__icon"><Icon size={18} aria-hidden="true" /></span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{note}</small>
      </div>
    </div>
  )
}

export function PortalNotice({
  tone = 'info',
  title,
  children,
  icon: Icon = ShieldAlert,
}: {
  tone?: 'info' | 'pending' | 'warning'
  title: string
  children: ReactNode
  icon?: LucideIcon
}) {
  return (
    <div className={`portal-notice portal-notice--${tone}`} role="note">
      <span className="portal-notice__icon"><Icon size={18} aria-hidden="true" /></span>
      <div>
        <strong>{title}</strong>
        <div className="portal-notice__body">{children}</div>
      </div>
    </div>
  )
}

export function PortalEmpty({
  icon: Icon = FileText,
  title,
  children,
}: {
  icon?: LucideIcon
  title: string
  children: ReactNode
}) {
  return (
    <div className="portal-empty">
      <span className="portal-empty__icon"><Icon size={22} aria-hidden="true" /></span>
      <strong>{title}</strong>
      <div>{children}</div>
    </div>
  )
}

export function PortalAccessDenied({ portal }: { portal: PortalConfig }) {
  return (
    <div className="portal-denied" role="alert">
      <span className="portal-denied__icon"><Lock size={24} aria-hidden="true" /></span>
      <h2>Accès non autorisé</h2>
      <p>
        Les contenus métier de {portal.name} sont réservés aux membres dont l’accès a été attribué par un responsable.
        Aucune donnée n’est chargée sans cette autorisation.
      </p>
      <p className="portal-muted">{portal.accessNote}</p>
      <div className="portal-link-row">
        <a className="portal-btn" href={`#portail/${portal.slug}/dashboard`}>Retour au tableau de bord</a>
        <a className="portal-btn portal-btn--ghost" href="#ecosysteme">Tous les portails</a>
      </div>
    </div>
  )
}

export function PortalCommunications({ workspace, portal }: { workspace: WorkspaceLoadable; portal: PortalConfig }) {
  const ws = workspace.kind === 'ready' ? workspace.data : null
  return (
    <>
      {workspace.kind === 'loading' && <div className="portal-loading" role="status">Chargement des communications…</div>}
      {workspace.kind === 'error' && <div className="portal-alert" role="alert">{workspace.message}</div>}
      {ws && (
        <section className="portal-panel">
          <div className="portal-panel__head">
            <div>
              <span className="portal-eyebrow">Communications</span>
              <h2>Annonces officielles ({ws.announcements.length})</h2>
            </div>
            <Megaphone size={18} aria-hidden="true" />
          </div>
          {ws.announcements.length === 0 ? (
            <PortalEmpty icon={Megaphone} title="Aucune annonce publiée">
              <p>Aucune communication officielle n’est disponible pour le moment.</p>
            </PortalEmpty>
          ) : (
            <ul className="portal-feed">
              {ws.announcements.map((announcement) => (
                <li key={announcement.id}>
                  <div>
                    <strong>{announcement.title}</strong>
                    <time dateTime={announcement.publishedAt}>{formatLongDate(announcement.publishedAt)}</time>
                  </div>
                  <p>{announcement.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <PortalNotice tone="pending" title="Notifications automatiques non activées" icon={Megaphone}>
        <p>
          Le centre de notifications personnelles (nouvelle leçon, échéance, alerte de sécurité) n’est pas encore relié.
          Seules les annonces officielles de {portal.name} sont affichées ici.
        </p>
      </PortalNotice>
    </>
  )
}

export function PortalDocumentsEmpty({ portal }: { portal: PortalConfig }) {
  return (
    <>
      <PortalEmpty icon={FileText} title="Bibliothèque documentaire non alimentée">
        <p>
          Aucun document n’est publié pour {portal.name} dans votre espace. Les documents déposés par les responsables
          apparaîtront ici avec leur date et leur statut.
        </p>
      </PortalEmpty>
      <PortalNotice tone="info" title="Dépôt de pièces non activé">
        <p>
          Le dépôt de documents (KYC, justificatifs, pièces de projet) n’est pas encore ouvert. Aucune pièce ne vous est
          demandée et aucun fichier n’est stocké depuis cet écran.
        </p>
      </PortalNotice>
    </>
  )
}

export function PortalLegalLinks() {
  return (
    <div className="portal-link-row">
      <Link className="portal-btn portal-btn--ghost" to="/conditions-utilisation">Conditions d’utilisation</Link>
      <Link className="portal-btn portal-btn--ghost" to="/politique-confidentialite">Politique de confidentialité</Link>
    </div>
  )
}

export function PortalDone({ children }: { children: ReactNode }) {
  return (
    <p className="portal-done"><CheckCircle2 size={15} aria-hidden="true" /> {children}</p>
  )
}
