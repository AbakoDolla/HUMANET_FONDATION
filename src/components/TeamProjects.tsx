import { ArrowRight, ChevronDown, ExternalLink } from 'lucide-react'

import { projects } from '@/data/projects'

const team = [
  {
    id: 'mashussi-kouo-cham-africus',
    name: 'Mashussi Kouo Cham Africus',
    role: 'Fondateur de HUMANET FOUNDATION et de son programme de développement, le PDHF.',
    image: '/assets/team/mashussi-kouo-cham-africus.jpg',
    width: 1200,
    height: 1200,
    project: 'SUN-Pi',
    projectId: 'sun-pi',
  },
  {
    id: 'tsafack-yves-jordan',
    name: 'Tsafack Yves Jordan',
    role: 'Cofondateur de HUMANET FOUNDATION et responsable du projet Tension Energy.',
    image: '/assets/team/tsafack-yves-jordan.jpg',
    width: 756,
    height: 1008,
    project: 'Tension Energy',
    projectId: 'tension-energy',
  },
  {
    id: 'evans-abah',
    name: 'Evans Abah',
    role: 'CTO — Directeur technique de HUMANET FOUNDATION.',
    image: '/assets/team/evans-abah.jpg',
    width: 904,
    height: 1206,
  },
]

export function Team() {
  return (
    <section className="team" id="team" aria-labelledby="team-title">
      <div className="section-shell">
        <div className="section-heading">
          <div>
            <h2 id="team-title">Les personnes derrière <span>notre vision.</span></h2>
            <p>Découvrez les personnes à l’origine de HUMANET FOUNDATION et les projets qu’elles portent.</p>
          </div>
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
                  <a className="text-link" href={`#${person.projectId}`}>
                    Découvrir {person.project} <ArrowRight size={16} aria-hidden="true" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

export function Projects() {
  return (
    <section className="section-shell projects" id="projects" aria-labelledby="projects-title">
      <div className="section-heading">
        <div>
          <h2 id="projects-title">Des projets pour <span>imaginer demain.</span></h2>
          <p>Découvrez deux initiatives présentées par les fondateurs de HUMANET FOUNDATION.</p>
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
                <img
                  className="project__logo"
                  src={project.logo}
                  alt=""
                  width={project.logoWidth}
                  height={project.logoHeight}
                  loading="lazy"
                  decoding="async"
                />
                <h3>{project.name}</h3>
                <p>{project.description}</p>
                <p>{project.details}</p>
                <a className="text-link" href={`#${project.ownerId}`}>
                  {project.owner} <ArrowRight size={16} aria-hidden="true" />
                </a>
              </div>
            </div>
            <details className="project-gallery">
              <summary aria-label={`Explorer les visuels et les plans de ${project.name} (${project.images.length} documents)`}>
                <span>Explorer les visuels et les plans <small>{project.images.length} documents</small></span>
                <ChevronDown size={20} aria-hidden="true" />
              </summary>
              <div className="project-gallery__content">
                <p>Ces documents sont indicatifs et ne confirment pas la réalisation du projet.</p>
                <div className="project-gallery__grid">
                  {project.images.map((image) => (
                    <a
                      className="project-gallery__item"
                      href={image.src}
                      key={image.src}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Ouvrir en grand : ${project.name}, ${image.title} (${image.kind}, nouvel onglet)`}
                    >
                      <figure>
                        <span className="project-gallery__image">
                          <img
                            className={image.kind === 'Plan indicatif' || image.contain ? 'project-gallery__image--contain' : undefined}
                            src={image.src}
                            alt={image.alt}
                            width={image.width}
                            height={image.height}
                            loading="lazy"
                            decoding="async"
                          />
                        </span>
                        <figcaption>
                          <strong>{image.title}</strong>
                          <span>{image.kind} · Voir en grand <ExternalLink size={13} aria-hidden="true" /></span>
                        </figcaption>
                      </figure>
                    </a>
                  ))}
                </div>
              </div>
            </details>
          </article>
        ))}
      </div>
    </section>
  )
}
