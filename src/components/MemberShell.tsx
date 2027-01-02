import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeft,
  ChevronRight,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react'

import { Brand } from '@/components/Brand'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { useSession } from '@/components/SessionProvider'
import { memberViews, readMemberView, readPortalRoute, type MemberViewId, type PortalRoute } from '@/data/member-nav'
import { getPortal } from '@/data/portals'
import { PortalError, signOut } from '@/lib/portal-api'

export function MemberShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const { markSignedOut } = useSession()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [view, setView] = useState<MemberViewId>(() => readMemberView())
  const [portalRoute, setPortalRoute] = useState<PortalRoute | null>(() => readPortalRoute())
  const [collapsed, setCollapsed] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const portal = portalRoute ? getPortal(portalRoute.slug) : null

  useEffect(() => {
    const update = () => {
      setView(readMemberView())
      setPortalRoute(readPortalRoute())
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [menuOpen])

  const logout = async () => {
    setBusy(true)
    setError('')
    try {
      await signOut()
      markSignedOut()
      await navigate({ to: '/connexion', replace: true })
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'La déconnexion n’a pas pu être effectuée.')
      setBusy(false)
    }
  }

  return (
    <div
      className={`member-app${collapsed ? ' member-app--collapsed' : ''}${menuOpen ? ' member-app--menu-open' : ''}${portal ? ' member-app--portal' : ''}`}
      data-portal={portal ? portal.slug : undefined}
    >
      <aside className="member-app__sidebar" id="member-sidebar">
        <div className="member-app__brand-row">
          <Link to="/espace-membre" className="member-app__brand" aria-label="Accueil de votre espace membre HUMANET">
            <Brand inverse />
          </Link>
          <button className="member-app__close" type="button" onClick={() => setMenuOpen(false)} aria-label="Fermer le menu">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {portal ? (
          <>
            <div className="portal-nav-id">
              <img src={portal.icon ?? portal.logo} alt="" width={40} height={40} />
              <div>
                <strong>{portal.name}</strong>
                <span>{portal.tagline}</span>
              </div>
            </div>
            <nav className="member-app__nav" aria-label={`Navigation du portail ${portal.name}`}>
              {portal.sections.map((item) => {
                const Icon = item.icon
                const active = portalRoute?.section === item.id
                return (
                  <a
                    key={item.id}
                    className={`member-app__nav-link${active ? ' is-active' : ''}`}
                    href={`#portail/${portal.slug}/${item.id}`}
                    aria-current={active ? 'page' : undefined}
                    title={collapsed ? item.label : undefined}
                    onClick={() => setMenuOpen(false)}
                  >
                    <Icon size={19} aria-hidden="true" />
                    <span>{item.label}</span>
                    <ChevronRight className="member-app__nav-chevron" size={15} aria-hidden="true" />
                  </a>
                )
              })}
            </nav>
            <div className="member-app__nav-legal">
              <a className="portal-nav-back" href="#ecosysteme" onClick={() => setMenuOpen(false)}>
                <ArrowLeft size={14} aria-hidden="true" /> Tous les portails
              </a>
              <a className="portal-nav-back" href="#tableau-de-bord" onClick={() => setMenuOpen(false)}>
                Espace membre HUMANET
              </a>
              <Link to="/conditions-utilisation">Conditions d’utilisation</Link>
              <Link to="/politique-confidentialite">Politique de confidentialité</Link>
            </div>
          </>
        ) : (
          <>
            <p className="member-app__slogan">Innover • Connecter • Bâtir</p>

            <nav className="member-app__nav" aria-label="Navigation de l’espace membre">
              {memberViews.map((section) => {
                const Icon = section.icon
                const active = view === section.id
                return (
                  <a
                    key={section.id}
                    className={`member-app__nav-link${active ? ' is-active' : ''}`}
                    href={`#${section.id}`}
                    aria-current={active ? 'page' : undefined}
                    title={collapsed ? section.label : undefined}
                    onClick={() => setMenuOpen(false)}
                  >
                    <Icon size={19} aria-hidden="true" />
                    <span>{section.label}</span>
                    <ChevronRight className="member-app__nav-chevron" size={15} aria-hidden="true" />
                  </a>
                )
              })}
            </nav>

            <div className="member-app__nav-legal">
              <span>HUMANET FOUNDATION</span>
              <Link to="/conditions-utilisation">Conditions d’utilisation</Link>
              <Link to="/politique-confidentialite">Politique de confidentialité</Link>
            </div>
          </>
        )}
      </aside>

      <button
        className="member-app__overlay"
        type="button"
        aria-label="Fermer le menu"
        tabIndex={menuOpen ? 0 : -1}
        onClick={() => setMenuOpen(false)}
      />

      <div className="member-app__body">
        <header className="member-app__topbar">
          <button className="member-app__iconbtn member-app__menu" type="button" onClick={() => setMenuOpen(true)} aria-label="Ouvrir le menu">
            <Menu size={20} aria-hidden="true" />
          </button>
          <button
            className="member-app__iconbtn member-app__collapse"
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? 'Agrandir le menu' : 'Réduire le menu'}
            aria-pressed={collapsed}
          >
            {collapsed ? <PanelLeftOpen size={19} aria-hidden="true" /> : <PanelLeftClose size={19} aria-hidden="true" />}
          </button>
          <span className="member-app__badge">
            {portal && <img className="member-app__badge-logo" src={portal.icon ?? portal.logo} alt="" width={20} height={20} />}
            {portal ? `Portail ${portal.name}` : 'Espace membre'}
          </span>
          <LanguageSwitcher className="member-lang" />
          <button className="member-app__logout" type="button" onClick={() => { void logout() }} disabled={busy}>
            <LogOut size={16} aria-hidden="true" /> {busy ? 'Déconnexion…' : 'Se déconnecter'}
          </button>
        </header>
        {error && <p className="member-app__error" role="alert">{error}</p>}

        <main id="main-content" tabIndex={-1} className="member-app__main">{children}</main>

        <footer className="member-app__footer">
          <div className="member-app__footer-inner">
            <span>© {new Date().getFullYear()} HUMANET FOUNDATION · Espace réservé aux membres</span>
            <nav aria-label="Documents légaux">
              <Link to="/conditions-utilisation">Conditions d’utilisation</Link>
              <Link to="/politique-confidentialite">Politique de confidentialité</Link>
            </nav>
          </div>
        </footer>
      </div>
    </div>
  )
}
