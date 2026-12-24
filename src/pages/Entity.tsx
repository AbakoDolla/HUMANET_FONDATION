import { Link, useParams } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, CheckCircle2, Network } from 'lucide-react'

import { useAvailability } from '@/components/availability-context'
import { EntityLogo } from '@/components/EntityLogo'
import { entities } from '@/data/entities'

export function EntityPage() {
  const { slug } = useParams({ strict: false })
  const entity = entities.find((item) => item.slug === slug)
  const showNotice = useAvailability()

  if (!entity) {
    return (
      <div className="subpage-shell">
        <h1>Entité introuvable.</h1>
        <p>Cette entité ne fait pas partie de l’aperçu HUMANET actuel.</p>
        <Link className="button button--primary" to="/">
          Retour à l’accueil <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    )
  }

  const hasMemberWorkspace = ['save', 'sci-di', 'copro-ai'].includes(entity.slug)

  return (
    <div className="subpage-shell entity-page">
      <a className="back-link" href="/#entities">
        <ArrowLeft size={16} aria-hidden="true" /> Retour aux entités
      </a>
      <div className="entity-page__hero">
        <div>
          <span className="subpage-label"><Network size={16} /> {entity.position}</span>
          <h1>{entity.name}</h1>
          <p className="entity-page__fullname">{entity.fullName}</p>
          <p className="subpage-lead">{entity.description}</p>
          <p>{entity.overview}</p>
          {hasMemberWorkspace ? (
            <Link className="button button--primary button--large" to="/espace-membre">
              Accéder à mon espace <ArrowRight size={16} aria-hidden="true" />
            </Link>
          ) : (
            <button
              type="button"
              className="button button--primary button--large"
              onClick={() =>
                showNotice({
                  title: `Le portail ${entity.name} n’est pas encore actif`,
                  description:
                    'Cette page présente le rôle et les services prévus de l’entité. Son portail sécurisé et ses fonctionnalités restent à développer.',
                })
              }
            >
              Informations sur le portail <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="entity-page__logo">
          <EntityLogo entity={entity} large />
        </div>
      </div>
      <div className="entity-page__details">
        <section>
          <h2>Son rôle dans l’écosystème</h2>
          <p>{entity.connection}</p>
          <Link className="text-link" to="/ecosysteme">
            Comprendre les liens entre les entités <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
        <section>
          <h2>Fonctionnalités prévues</h2>
          <p>{hasMemberWorkspace
            ? 'Seules les ressources ou la gestion de projet accessibles sur autorisation sont développées ; les autres services restent à mettre en place.'
            : 'Ces services décrivent le projet et ne sont pas encore activés.'}</p>
          <ul className="entity-capabilities">
            {entity.capabilities.map((capability) => (
              <li key={capability}>
                <CheckCircle2 size={19} aria-hidden="true" />
                <span>{capability}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {entity.note && (
        <aside className="entity-page__notice">
          <strong>À prendre en compte</strong>
          <p>{entity.note}</p>
        </aside>
      )}
    </div>
  )
}
