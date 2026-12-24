import { useEffect, useRef } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowDownRight,
  ArrowRight,
  Compass,
  Diamond,
  Eye,
  GraduationCap,
  Handshake,
  Heart,
  Network,
  Rocket,
  Sparkles,
  Star,
  UsersRound,
} from 'lucide-react'

import { useAvailability } from '@/components/availability-context'
import { EntityLogo } from '@/components/EntityLogo'
import { Globe } from '@/components/Globe'
import { Projects, Team } from '@/components/TeamProjects'
import { entities } from '@/data/entities'
import { programCenters } from '@/data/program'

const highlights = [
  { icon: Diamond, label: 'Une vision commune' },
  { icon: Network, label: 'Neuf entités spécialisées' },
  { icon: GraduationCap, label: 'Formation et développement' },
  { icon: UsersRound, label: 'L’humain au cœur du projet' },
]

function Hero() {
  const heroRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const hero = heroRef.current
    if (!hero) return

    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    const updateParallax = () => {
      if (preference.matches) {
        window.cancelAnimationFrame(frame)
        frame = 0
        hero.style.removeProperty('--hero-parallax')
        return
      }
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        hero.style.setProperty('--hero-parallax', `${Math.min(window.scrollY, 500) * 0.05}px`)
        frame = 0
      })
    }
    window.addEventListener('scroll', updateParallax, { passive: true })
    preference.addEventListener('change', updateParallax)
    return () => {
      window.removeEventListener('scroll', updateParallax)
      preference.removeEventListener('change', updateParallax)
      window.cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <section className="hero" id="home" ref={heroRef}>
      <div className="hero__ambient hero__ambient--one" aria-hidden="true" />
      <div className="hero__ambient hero__ambient--two" aria-hidden="true" />
      <div className="shell hero__layout">
        <div className="hero__copy">
          <div className="hero__badge">
            <Star size={14} fill="currentColor" aria-hidden="true" />
            UN ÉCOSYSTÈME DE POSSIBILITÉS
          </div>
          <h1>
            IL VOUS<br />
            SUFFIT D’Y<br />
            <span>CROIRE.</span>
          </h1>
          <div className="gold-rule" aria-hidden="true" />
          <p>
            Harmoniser les rapports entre l’humain, la nature et la technologie
            à travers un écosystème de développement intégré.
          </p>
          <div className="hero__actions">
            <a className="button button--primary button--large" href="#about">
              <Compass size={18} aria-hidden="true" />
              Découvrir HUMANET
              <ArrowRight size={17} aria-hidden="true" />
            </a>
            <a className="button button--light button--large" href="/program#inscription">
              Rejoindre le PDHF <ArrowRight size={17} aria-hidden="true" />
            </a>
          </div>
          <div className="hero__statement">
            <span aria-hidden="true" />
            UNE FONDATION · NEUF ENTITÉS · UNE VISION
          </div>
        </div>
        <div className="hero__visual">
          <div className="hero__halo" aria-hidden="true" />
          <div className="hero__platform" aria-hidden="true" />
          <Globe />
          <div className="hero__identity" aria-hidden="true">
            <img src="/assets/logos/humanet.png" alt="" width="119" height="129" />
            <span>FOUNDATION</span>
          </div>
          <div className="hero-photo hero-photo--education" aria-hidden="true">
            <img src="/assets/community.jpg" alt="" width="1400" height="933" />
            <span>ÉDUCATION</span>
          </div>
          <div className="hero-photo hero-photo--research" aria-hidden="true">
            <img src="/assets/research.jpg" alt="" width="700" height="467" />
            <span>RECHERCHE</span>
          </div>
          <div className="hero-photo hero-photo--technology" aria-hidden="true">
            <img src="/assets/community-africa.jpg" alt="" width="1200" height="800" />
            <span>TECHNOLOGIE</span>
          </div>
          <div className="hero-photo hero-photo--innovation" aria-hidden="true">
            <img src="/assets/innovation.jpg" alt="" width="900" height="600" />
            <span>INNOVATION</span>
          </div>
          <span className="hero__spark hero__spark--one" aria-hidden="true" />
          <span className="hero__spark hero__spark--two" aria-hidden="true" />
        </div>
      </div>
    </section>
  )
}

function Highlights() {
  return (
    <div className="shell highlights-wrap">
      <div className="highlights" aria-label="Notre écosystème en bref">
        {highlights.map(({ icon: Icon, label }) => (
          <div className="highlight" key={label}>
            <Icon size={27} strokeWidth={2} aria-hidden="true" />
            <span>{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function About() {
  const imageRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const image = imageRef.current
    if (!image) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        image.classList.add('about__image--visible')
        observer.disconnect()
      }
    }, { threshold: 0.15 })
    observer.observe(image)
    return () => observer.disconnect()
  }, [])

  return (
    <section className="about" id="about">
      <div className="section-shell about__layout">
        <div className="about__image" ref={imageRef}>
          <img
            src="/assets/community-africa.jpg"
            alt="De jeunes personnes collaborant sur un projet technologique"
            width="1200"
            height="800"
            loading="lazy"
          />
          <span className="about__image-tag">
            <Sparkles size={14} aria-hidden="true" /> IMAGE D’ILLUSTRATION
          </span>
        </div>
        <div className="about__copy">
          <h2>L’humain, la nature et la technologie <span>en équilibre.</span></h2>
          <p>
            HUMANET FOUNDATION réunit neuf entités autour de la formation, de
            l’entrepreneuriat, de la recherche et du développement. Sa vision :
            accompagner l’évolution technologique sans perdre le lien avec la nature.
          </p>
          <Link className="text-link" to="/ecosysteme">
            Comprendre notre écosystème <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="about__values" id="mission">
          <div className="value">
            <Rocket size={23} aria-hidden="true" />
            <div><h3>Notre mission</h3><p>Libérer le potentiel humain.</p></div>
          </div>
          <div className="value">
            <Eye size={23} aria-hidden="true" />
            <div><h3>Notre vision</h3><p>Un progrès qui respecte l’humain et la nature.</p></div>
          </div>
          <div className="value">
            <Heart size={23} fill="currentColor" aria-hidden="true" />
            <div><h3>Nos valeurs</h3><p>Excellence, innovation, collaboration et solidarité.</p></div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Entities() {
  return (
    <section className="entities section-shell" id="entities">
      <div className="section-heading">
        <div>
          <h2>Neuf entités, <span>une vision commune.</span></h2>
          <p>
            De la formation aux télécommunications, chaque entité contribue
            à une dimension du projet HUMANET.
          </p>
        </div>
        <Link className="text-link" to="/ecosysteme">
          Voir comment elles se relient <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className="entity-grid">
        {entities.map((entity) => (
          <Link
            key={entity.slug}
            className={`entity-card entity-card--${entity.accent}`}
            to="/entities/$slug"
            params={{ slug: entity.slug }}
            aria-label={`Découvrir ${entity.name} : ${entity.description}`}
          >
            <span className="entity-card__image"><EntityLogo entity={entity} /></span>
            <span className="entity-card__copy">
              <span className="entity-card__group">
                {entity.group === 'Transversal' ? 'Écosystème' : entity.group}
              </span>
              <strong className="entity-card__name">{entity.name}</strong>
              <span className="entity-card__description">{entity.description}</span>
              <span className="entity-card__link">Découvrir <ArrowRight size={15} /></span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

function Program() {
  return (
    <section className="section-shell program" id="program">
      <div className="program__header">
        <div className="program__intro">
          <span className="program__badge">PROGRAMME DE DÉVELOPPEMENT</span>
          <h2>Apprendre aujourd’hui.<br />Entreprendre demain.</h2>
          <p>
            Le PDHF accompagne les personnes porteuses de projets, de la
            formation théorique à la réalisation concrète.
          </p>
        </div>
        <div className="program__equation">
          <span>Deux centres, un seul parcours</span>
          <strong>PDHF <i>=</i> CFHF <i>+</i> CDHF</strong>
        </div>
      </div>
      <div className="program__centers">
        {programCenters.map((center) => (
          <a className="program-center" key={center.id} href={`/program#${center.id}`}>
            <span className="program-center__acronym">{center.acronym}</span>
            <span>
              <strong>{center.name}</strong>
              <span>{center.description}</span>
              <small>{center.formula}</small>
            </span>
            <ArrowRight size={20} aria-hidden="true" />
          </a>
        ))}
      </div>
      <div className="program__footer">
        <p>Les étapes du parcours sont soumises aux critères définis par les responsables du programme.</p>
        <Link className="button button--primary button--large" to="/program">
          Découvrir le parcours <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}

function Spotlight() {
  const showNotice = useAvailability()

  return (
    <section className="section-shell spotlight" aria-labelledby="spotlight-title">
      <div className="section-heading">
        <div>
          <h2 id="spotlight-title">Faire vivre <span>les idées.</span></h2>
          <p>Partenariats et actualités accompagneront le développement de la fondation.</p>
        </div>
      </div>
      <div className="spotlight__grid">
        <article className="spotlight-item" id="partners">
          <div className="spotlight-item__visual spotlight-item__visual--partners" aria-hidden="true">
            <Handshake size={42} strokeWidth={1.5} />
          </div>
          <div className="spotlight-item__copy">
            <h3>Nos partenaires</h3>
            <p>Construire des collaborations avec les institutions et les organisations.</p>
            <small>Les informations sur les partenaires restent à confirmer.</small>
            <button
              type="button"
              className="text-link"
              onClick={() =>
                showNotice({
                  title: 'Demandes de partenariat',
                  description:
                    'Les coordonnées pour les partenariats n’ont pas encore été fournies. Cet aperçu ne collecte ni n’envoie de demande.',
                })
              }
            >
              Devenir partenaire <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </article>
        <article className="spotlight-item" id="news">
          <img src="/assets/research.jpg" alt="" width="700" height="467" loading="lazy" />
          <div className="spotlight-item__copy">
            <h3>Actualités</h3>
            <p>Retrouvez les activités, formations et annonces de la fondation.</p>
            <small>Aucun article n’est connecté dans cet aperçu.</small>
            <button
              type="button"
              className="text-link"
              onClick={() =>
                showNotice({
                  title: 'Les actualités ne sont pas encore connectées',
                  description:
                    'Les articles et leurs dates de publication apparaîtront ici lorsque HUMANET FOUNDATION aura fourni ses actualités.',
                })
              }
            >
              Voir les actualités <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </article>
      </div>
    </section>
  )
}

function Join() {
  return (
    <section className="join">
      <div className="shell join__content">
        <h2>L’AVENIR COMMENCE AVEC <span>VOUS.</span></h2>
        <p>
          Croyez en votre potentiel. Découvrez un parcours pour apprendre,
          entreprendre et faire grandir vos projets.
        </p>
        <a className="button button--gold button--large" href="/program#inscription">
          Rejoindre le PDHF <ArrowRight size={17} aria-hidden="true" />
        </a>
        <ArrowDownRight className="join__detail" size={28} aria-hidden="true" />
      </div>
    </section>
  )
}

export function Home() {
  useEffect(() => {
    if (!window.location.hash) return
    const id = window.location.hash.slice(1)
    window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView())
  }, [])

  return (
    <>
      <Hero />
      <Highlights />
      <About />
      <Team />
      <Entities />
      <Program />
      <Projects />
      <Spotlight />
      <Join />
    </>
  )
}
