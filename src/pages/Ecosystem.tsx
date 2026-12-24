import { Link } from '@tanstack/react-router'
import { ArrowDown, ArrowLeft, ArrowRight, ChevronDown, LockKeyhole, Settings2 } from 'lucide-react'

import { EntityLogo } from '@/components/EntityLogo'
import { entities, getEntityBySlug } from '@/data/entities'
import { accessLevels, platformPhases } from '@/data/platform'
import { programCenters } from '@/data/program'

export function EcosystemPage() {
  const transversal = entities.filter((entity) => entity.group === 'Transversal')

  return (
    <div className="subpage-shell ecosystem-page">
      <a className="back-link" href="/#entities">
        <ArrowLeft size={16} aria-hidden="true" /> Retour aux entités
      </a>
      <div className="ecosystem-page__intro">
        <span className="subpage-label">ARCHITECTURE DE LA PLATEFORME</span>
        <h1>Un seul écosystème. <span>Neuf entités reliées.</span></h1>
        <p className="subpage-lead">
          La plateforme est conçue autour d’un accès central et de portails
          spécialisés, pour accompagner un même parcours de formation et de projet.
        </p>
        <p className="ecosystem-page__disclaimer">
          Schéma de l’architecture prévue : la connexion unique et les échanges
          entre les portails ne sont pas encore actifs.
        </p>
      </div>

      <section className="ecosystem-flow" aria-label="Schéma de la plateforme prévue">
        <div className="ecosystem-hub">
          <span>POINT D’ENTRÉE</span>
          <strong>HUMANET FOUNDATION</strong>
          <p>Site institutionnel et accès à l’écosystème</p>
        </div>
        <ArrowDown className="ecosystem-flow__arrow" size={25} aria-hidden="true" />
        <div className="ecosystem-hub ecosystem-hub--member">
          <span>ACCÈS CENTRAL PRÉVU</span>
          <strong>Espace membre unique</strong>
          <p>Identité, parcours et autorisations partagés</p>
        </div>
        <ArrowDown className="ecosystem-flow__arrow" size={25} aria-hidden="true" />
        <div className="ecosystem-centers">
          {programCenters.map((center) => (
            <section className="ecosystem-center" key={center.id}>
              <div className="ecosystem-center__heading">
                <span>{center.acronym}</span>
                <h2>{center.name}</h2>
              </div>
              <p>{center.description}</p>
              <strong>{center.formula}</strong>
              <div className="ecosystem-entities">
                {center.entities.map((slug) => {
                  const entity = getEntityBySlug(slug)
                  return (
                    <Link key={slug} to="/entities/$slug" params={{ slug }}>
                      <span className="ecosystem-entity__logo"><EntityLogo entity={entity} /></span>
                      <span>{slug === 'copro-ai' ? 'COPRO-AI / COPRO-HI' : entity.name}</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
        <section className="ecosystem-transversal">
          <div className="page-section-heading">
            <h2>Des services transversaux</h2>
            <p>Communauté, suivi financier et télécommunications complètent le parcours.</p>
          </div>
          <div className="ecosystem-transversal__grid">
            {transversal.map((entity) => (
              <Link key={entity.slug} to="/entities/$slug" params={{ slug: entity.slug }}>
                <span className="ecosystem-entity__logo"><EntityLogo entity={entity} /></span>
                <span><strong>{entity.name}</strong><small>{entity.description}</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      </section>

      <section className="ecosystem-access" aria-label="Espaces prévus">
        <article>
          <LockKeyhole size={25} aria-hidden="true" />
          <h2>Espace membre</h2>
          <p>Profil, progression PDHF, projets, notifications et accès autorisés aux entités.</p>
          <span>Fonctionnalités à développer</span>
        </article>
        <article>
          <Settings2 size={25} aria-hidden="true" />
          <h2>Administration centrale</h2>
          <p>Gestion des membres, validation des étapes, contenus et autorisations.</p>
          <span>Fonctionnalités à développer</span>
        </article>
      </section>
      <details className="ecosystem-permissions">
        <summary>
          Voir les niveaux d’accès prévus <ChevronDown size={18} aria-hidden="true" />
        </summary>
        <p>
          Les autorisations seront définies selon le statut, le grade et les
          responsabilités de chaque utilisateur. Ce système n’est pas encore actif.
        </p>
        <ul>
          {accessLevels.map((level) => <li key={level}>{level}</li>)}
        </ul>
      </details>
      <section className="ecosystem-roadmap" aria-labelledby="roadmap-title">
        <div className="page-section-heading">
          <h2 id="roadmap-title">Un développement progressif</h2>
          <p>
            Le cahier des charges prévoit cinq phases, de la fondation numérique
            aux services de télécommunication. Elles restent à réaliser.
          </p>
        </div>
        <ol>
          {platformPhases.map((phase, index) => (
            <li key={phase.title}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <div><h3>{phase.title}</h3><p>{phase.description}</p></div>
            </li>
          ))}
        </ol>
      </section>
      <Link to="/program" className="button button--primary button--large ecosystem-page__cta">
        Découvrir le parcours PDHF <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </div>
  )
}
