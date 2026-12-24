import { useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight } from 'lucide-react'

import { usePortal } from '@/components/portal-context'
import { getEntityBySlug } from '@/data/entities'
import { participantJourney, programCenters } from '@/data/program'

export function ProgramPage() {
  const portal = usePortal()

  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (id) window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView())
  }, [])

  return (
    <div className="subpage-shell program-page">
      <a className="back-link" href="/#program">
        <ArrowLeft size={16} aria-hidden="true" /> Retour à HUMANET
      </a>
      <div className="program-page__intro">
        <div>
          <span className="subpage-label">PROGRAMME DE DÉVELOPPEMENT</span>
          <h1>Apprendre, construire, <span>entreprendre.</span></h1>
          <p className="subpage-lead">
            Le PDHF accompagne la jeunesse et les personnes porteuses de projets
            à travers une formation théorique et un développement pratique.
          </p>
          <a className="button button--primary button--large" href="#parcours">
            Découvrir le parcours <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
        <div className="program-page__equation">
          <img src="/assets/education-reference.png" alt="" width="228" height="143" />
          <p>Programme de Développement</p>
          <strong>PDHF <span>=</span> CFHF <span>+</span> CDHF</strong>
        </div>
      </div>

      <section className="program-centers" aria-labelledby="centres-title">
        <div className="page-section-heading">
          <h2 id="centres-title">Deux centres, un même parcours.</h2>
          <p>Le programme relie la formation à la réalisation concrète des projets.</p>
        </div>
        <div className="program-centers__grid">
          {programCenters.map((center) => (
            <article className="center-detail" id={center.id} key={center.id}>
              <span className="center-detail__acronym">{center.acronym}</span>
              <h3>{center.name}</h3>
              <p>{center.description}</p>
              <strong className="center-detail__formula">{center.formula}</strong>
              <div className="center-detail__links">
                {center.entities.map((slug) => {
                  const entity = getEntityBySlug(slug)
                  return (
                    <Link key={slug} to="/entities/$slug" params={{ slug }}>
                      {slug === 'copro-ai' ? 'COPRO-AI / COPRO-HI' : entity.name}
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  )
                })}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="journey" id="parcours" aria-labelledby="journey-title">
        <div className="page-section-heading">
          <h2 id="journey-title">Le parcours du participant</h2>
          <p>
            Douze étapes sont prévues, de la découverte de la fondation au suivi
            du projet. Leur validation dépendra des critères définis par les
            responsables du programme.
          </p>
        </div>
        <ol className="journey-list">
          {participantJourney.map((step, index) => (
            <li className="journey-step" key={step.title}>
              <span className="journey-step__number">{String(index + 1).padStart(2, '0')}</span>
              <div>
                <span className="journey-step__phase">{step.phase}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
                {'entity' in step && (
                  <Link to="/entities/$slug" params={{ slug: step.entity }}>
                    Découvrir {getEntityBySlug(step.entity).name}
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="program-signup" id="inscription">
        <div>
          <h2>Rejoindre le PDHF</h2>
          <p>
            {portal.loading
              ? 'Vérification de la disponibilité des inscriptions…'
              : portal.configuration.available
                ? 'Créez votre compte personnel, confirmez votre adresse électronique, puis déposez et suivez votre candidature depuis votre espace membre.'
                : portal.configuration.reason === 'closed'
                  ? 'Les inscriptions ne sont pas encore ouvertes. Leur mise en service dépend du service sécurisé et des documents nécessaires.'
                  : 'Le service membre est momentanément indisponible. Veuillez réessayer plus tard.'}
          </p>
        </div>
        <Link className="button button--primary button--large" to="/espace-membre">
          Accéder à l’espace membre <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
    </div>
  )
}
