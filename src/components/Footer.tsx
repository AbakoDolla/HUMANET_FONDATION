import { Link } from '@tanstack/react-router'
import { MapPin } from 'lucide-react'

import { useAvailability } from '@/components/availability-context'
import { Brand } from '@/components/Brand'
import { usePortal } from '@/components/portal-context'
import { entities } from '@/data/entities'

const copyrightYear = new Date().getFullYear()

export function Footer() {
  const showNotice = useAvailability()
  const portal = usePortal()
  const documents = !portal.loading && portal.configuration.available ? portal.configuration : null

  const showPending = (title: string) =>
    showNotice({
      title,
      description:
        'Cette information n’a pas encore été fournie pour cet aperçu. Elle sera publiée après confirmation par HUMANET FOUNDATION.',
    })

  return (
    <footer className="site-footer" id="contact">
      <div className="shell">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link to="/" aria-label="Accueil de HUMANET FOUNDATION">
              <Brand inverse />
            </Link>
            <p>Un écosystème mondial pour l’éducation, l’innovation et le développement.</p>
            <div className="social-links" aria-label="Réseaux sociaux">
              <button
                type="button"
                aria-label="Informations sur la chaîne YouTube"
                onClick={() => showPending('Chaîne YouTube')}
              >
                <span aria-hidden="true">▶</span>
              </button>
              <button
                type="button"
                aria-label="Informations sur la page LinkedIn"
                onClick={() => showPending('Page LinkedIn')}
              >
                <span aria-hidden="true">in</span>
              </button>
              <button
                type="button"
                aria-label="Informations sur le compte X"
                onClick={() => showPending('Compte X')}
              >
                <span aria-hidden="true">𝕏</span>
              </button>
              <button
                type="button"
                aria-label="Informations sur la page Facebook"
                onClick={() => showPending('Page Facebook')}
              >
                <span aria-hidden="true">f</span>
              </button>
            </div>
          </div>
          <div className="footer-column">
            <h2>Liens utiles</h2>
            <a href="/#home">Accueil</a>
            <a href="/#about">À propos</a>
            <a href="/#team">Notre équipe</a>
            <Link to="/program">Programme PDHF</Link>
            <a href="/#entities">Nos entités</a>
            <a href="/#projects">Nos projets</a>
            <Link to="/ecosysteme">Notre écosystème</Link>
          </div>
          <div className="footer-column footer-entities">
            <h2>Nos entités</h2>
            <div>
              {entities.map((entity) => (
                <Link
                  key={entity.slug}
                  to="/entities/$slug"
                  params={{ slug: entity.slug }}
                >
                  {entity.name}
                </Link>
              ))}
            </div>
          </div>
          <div className="footer-column">
            <h2>Nous contacter</h2>
            <button
              type="button"
              onClick={() => showPending('Coordonnées')}
            >
              Coordonnées à venir
            </button>
            <p className="footer-location"><MapPin size={14} /> Réseau mondial</p>
          </div>
          <div className="footer-column">
            <h2>Mentions légales</h2>
            {documents ? (
              <>
                <a href={documents.termsUrl} target="_blank" rel="noreferrer">Conditions d’utilisation</a>
                <a href={documents.privacyUrl} target="_blank" rel="noreferrer">Politique de confidentialité</a>
              </>
            ) : (
              <>
                <button type="button" onClick={() => showPending('Conditions d’utilisation')}>Conditions d’utilisation</button>
                <button type="button" onClick={() => showPending('Politique de confidentialité')}>Politique de confidentialité</button>
              </>
            )}
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {copyrightYear} HUMANET FOUNDATION.</span>
          <span className="footer-preview">Les services sont soumis à leur mise en service et aux conditions applicables.</span>
          <strong>IL SUFFIT D’Y CROIRE.</strong>
        </div>
      </div>
    </footer>
  )
}
