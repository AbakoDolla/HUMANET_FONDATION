import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import { ArrowRight, ChevronDown, LogIn, Menu, UsersRound, X } from 'lucide-react'

import { Brand } from '@/components/Brand'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { entities } from '@/data/entities'

const navigation = [
  { label: 'Accueil', id: 'home' },
  { label: 'À propos', id: 'about' },
  { label: 'Équipe', id: 'team' },
  { label: 'Programme PDHF', id: 'program' },
  { label: 'Nos entités', id: 'entities' },
  { label: 'Projets', id: 'projects' },
  { label: 'Partenaires', id: 'partners' },
  { label: 'Actualités', id: 'news' },
  { label: 'Contact', id: 'contact' },
]

function EntitiesMenu({
  active = false,
  mobile = false,
  onNavigate,
}: {
  active?: boolean
  mobile?: boolean
  onNavigate?: () => void
}) {
  const closeOnEscape = (event: ReactKeyboardEvent<HTMLDetailsElement>) => {
    if (event.key !== 'Escape') return
    event.currentTarget.open = false
    event.currentTarget.querySelector('summary')?.focus()
    event.stopPropagation()
  }

  return (
    <details
      className={`nav-entities${mobile ? ' nav-entities--mobile' : ''}`}
      onKeyDown={closeOnEscape}
    >
      <summary
        className={!mobile && active ? 'nav-link nav-link--active' : 'nav-link'}
        aria-current={active ? 'location' : undefined}
      >
        Nos entités <ChevronDown size={14} aria-hidden="true" />
      </summary>
      <div className="entities-menu">
        <a
          href="/#entities"
          onClick={(event) => {
            event.currentTarget.closest('details')?.removeAttribute('open')
            onNavigate?.()
          }}
        >
          Toutes les entités
        </a>
        {entities.map((entity) => (
          <Link
            key={entity.slug}
            to="/entities/$slug"
            params={{ slug: entity.slug }}
            onClick={(event) => {
              event.currentTarget.closest('details')?.removeAttribute('open')
              onNavigate?.()
            }}
          >
            {entity.name}
          </Link>
        ))}
      </div>
    </details>
  )
}

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [active, setActive] = useState('home')
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const routePath = pathname.replace(/\/+$/, '') || '/'
  const currentActive =
    routePath === '/program'
      ? 'program'
      : routePath === '/ecosysteme' || routePath.startsWith('/entities/')
        ? 'entities'
        : routePath === '/' ? active : ''

  useEffect(() => {
    const sections = navigation
      .map(({ id }) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null)

    if (sections.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActive(visible[0].target.id)
      },
      { rootMargin: '-15% 0px -70% 0px', threshold: 0 },
    )

    sections.forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [pathname])

  useEffect(() => {
    if (!menuOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [menuOpen])

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      document.querySelectorAll<HTMLDetailsElement>('.nav-entities[open]').forEach((menu) => {
        if (!menu.contains(target)) menu.open = false
      })
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [])

  return (
    <header className="site-header">
      <div className="header-shell">
        <Link to="/" className="header-brand" aria-label="Accueil de HUMANET FOUNDATION">
          <Brand />
        </Link>

        <nav className="desktop-nav" aria-label="Navigation principale">
          {navigation.map((item) => (
            item.id === 'entities' ? (
              <EntitiesMenu
                key={item.id}
                active={currentActive === item.id}
              />
            ) : (
              <a
                key={item.id}
                href={item.id === 'program' ? '/program' : `/#${item.id}`}
                className={currentActive === item.id ? 'nav-link nav-link--active' : 'nav-link'}
                aria-current={currentActive === item.id ? (routePath === '/' ? 'location' : 'page') : undefined}
              >
                {item.label}
              </a>
            )
          ))}
        </nav>

        <div className="header-actions">
          <LanguageSwitcher />
          <Link className="header-member" to="/espace-membre">
            <UsersRound size={15} aria-hidden="true" />
            Espace membre
          </Link>
          <Link className="header-signin" to="/connexion">
            <LogIn size={15} aria-hidden="true" />
            Se connecter
          </Link>
        </div>

        <button
          type="button"
          className="mobile-menu-toggle"
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>

      {menuOpen && (
        <nav id="mobile-navigation" className="mobile-nav" aria-label="Navigation mobile">
          {navigation.map((item) => (
            item.id === 'entities' ? (
              <EntitiesMenu
                key={item.id}
                mobile
                active={currentActive === item.id}
                onNavigate={() => setMenuOpen(false)}
              />
            ) : (
              <a
                key={item.id}
                href={item.id === 'program' ? '/program' : `/#${item.id}`}
                aria-current={currentActive === item.id ? (routePath === '/' ? 'location' : 'page') : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
                <ArrowRight size={16} aria-hidden="true" />
              </a>
            )
          ))}
          <div className="mobile-nav__actions">
            <Link className="button button--gold" to="/espace-membre" onClick={() => setMenuOpen(false)}>
              Espace membre
            </Link>
            <Link className="button button--primary" to="/connexion" onClick={() => setMenuOpen(false)}>
              Se connecter
            </Link>
          </div>
        </nav>
      )}
    </header>
  )
}
