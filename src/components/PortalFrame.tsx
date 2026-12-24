import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'

import { usePortal } from '@/components/portal-context'
import type { PublicConfiguration } from '@/lib/member-schema'

type OpenConfiguration = Extract<PublicConfiguration, { available: true }>

export function PortalFrame({
  title,
  description,
  unavailableAction,
  children,
}: {
  title: string
  description: string
  unavailableAction?: ReactNode
  children: (configuration: OpenConfiguration) => ReactNode
}) {
  const portal = usePortal()

  return (
    <div className="subpage-shell portal-page">
      <Link className="back-link" to="/program">
        <ArrowLeft size={16} aria-hidden="true" /> Le programme PDHF
      </Link>
      <div className="portal-layout">
        <div className="portal-intro">
          <h1>{title}</h1>
          <p>{description}</p>
          <div className="portal-intro__note">
            <ShieldCheck size={20} aria-hidden="true" />
            <span>Vos informations sont accessibles selon les autorisations accordées aux responsables.</span>
          </div>
          <ol className="portal-steps">
            <li><span>1</span> Créez votre compte</li>
            <li><span>2</span> Confirmez votre adresse électronique</li>
            <li><span>3</span> Déposez votre candidature au PDHF</li>
          </ol>
        </div>
        <div className="portal-content">
          {portal.loading ? (
            <div className="portal-notice" role="status">Vérification de la disponibilité du service…</div>
          ) : !portal.configuration.available ? (
            <div className="portal-notice" role="status">
              <h2>{portal.configuration.reason === 'closed' ? 'Le service membre n’est pas encore ouvert' : 'Le service est momentanément indisponible'}</h2>
              <p>
                {portal.configuration.reason === 'closed'
                  ? 'Les inscriptions ouvriront une fois le service sécurisé et les documents nécessaires validés. Aucune information n’est demandée pour le moment.'
                  : 'Veuillez réessayer plus tard. Aucune information ne vous est demandée tant que le service est indisponible.'}
              </p>
              <Link className="text-link" to="/program">
                Découvrir le programme <ArrowRight size={15} aria-hidden="true" />
              </Link>
              {unavailableAction}
            </div>
          ) : children(portal.configuration)}
        </div>
      </div>
    </div>
  )
}
