import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, ExternalLink } from 'lucide-react'

import { projects } from '@/data/projects'
import { team } from '@/data/team'

export function FoundersPage() {
  return (
    <div className="subpage-shell founders-page">
      <a className="back-link" href="/#team">
        <ArrowLeft size={16} aria-hidden="true" /> Retour à HUMANET
      </a>
      <div className="program-page__intro">
        <div>
          <span className="subpage-label">FONDATEURS ET ÉQUIPE</span>
          <h1>Les personnes derrière <span>notre vision.</span></h1>
          <p className="subpage-lead">
            Découvrez les fondateurs de HUMANET FOUNDATION, son équipe et les projets
            qu’ils portent pour harmoniser l’humain, la nature et la technologie.
          </p>
        </div>
      </div>

      <section aria-labelledby="founders-list-title">
        <div className="page-section-heading">
          <h2 id="founders-list-title">Fondateurs et direction</h2>
          <p>Les personnes à l’origine de HUMANET FOUNDATION et de son programme PDHF.</p>
        </div>
        <div className="team-grid">
          {team.map((person) => (
            <article className="team-person" id={person.id} key={person.id}>
              <img
                className="team-person__portrait"
                src={person.image}
                alt={`Portrait de ${person.name}`}
                width={person.width}
                height={person.height}
                loading="lazy"
                decoding="async"
              />
              <div className="team-person__copy">
                <h3>{person.name}</h3>
                <p>{person.role}</p>
                {person.projectId && (
                  <a className="text-link" href={`/#${person.projectId}`}>
                    Découvrir {person.project} <ArrowRight size={16} aria-hidden="true" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="section-shell projects" aria-labelledby="founders-projects-title">
        <div className="section-heading">
          <div>
            <h2 id="founders-projects-title">Des projets portés par <span>les fondateurs.</span></h2>
            <p>Deux initiatives présentées par les fondateurs de HUMANET FOUNDATION.</p>
          </div>
        </div>
        <div className="projects__list">
          {projects.map((project) => (
            <article className="project" id={project.id} key={project.id}>
              <div className="project__feature">
                <div className="project__cover">
                  <img
                    src={project.cover}
                    alt={project.coverAlt}
                    width={project.coverWidth}
                    height={project.coverHeight}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div className="project__copy">
                  <h3>{project.name}</h3>
                  <p>{project.description}</p>
                  <p>{project.details}</p>
                  <a className="text-link" href={`/#${project.ownerId}`}>
                    {project.owner} <ArrowRight size={16} aria-hidden="true" />
                  </a>
                  <Link className="text-link" to="/">
                    Voir la galerie sur l’accueil <ExternalLink size={14} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="founders-page__links">
        <Link className="button button--primary button--large" to="/program">
          Découvrir le programme PDHF <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link className="button button--light button--large" to="/ecosysteme">
          Comprendre l’écosystème <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </div>
  )
}
