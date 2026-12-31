import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Bell,
  ChevronDown,
  ChevronRight,
  Crown,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react'

import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { adminNavGroups, adminViewLabels, type AdminViewId } from '@/data/admin-nav'
import { applyAdminTheme, readAdminTheme, type AdminTheme } from '@/lib/admin-theme'
import type { AdminAlert, AdminPermission, AdminRole } from '@/lib/admin-schema'
import { roleLabels } from '@/lib/admin-schema'
import { initials } from '@/lib/member-format'

export function AdminShell({
  admin, view, alerts, onLogout, logoutBusy, children,
}: {
  admin: {
    firstName: string
    lastName: string
    email: string
    role: AdminRole
    permissions: AdminPermission[]
  }
  view: AdminViewId
  alerts: AdminAlert[]
  onLogout: () => void
  logoutBusy: boolean
  children: ReactNode
}) {
  const [collapsed, setCollapsed] = useState(false)
  const [theme, setTheme] = useState<AdminTheme>(() => readAdminTheme())
  const [menuOpen, setMenuOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const permissions = useMemo(() => new Set(admin.permissions), [admin.permissions])
  const fullName = `${admin.firstName} ${admin.lastName}`

  useEffect(() => {
    applyAdminTheme(theme)
  }, [theme])

  const allowedItems = useMemo(
    () => adminNavGroups.flatMap((group) => group.items).filter((item) => permissions.has(item.permission)),
    [permissions],
  )

  const results = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return allowedItems
    return allowedItems.filter((item) => {
      const group = adminNavGroups.find((entry) => entry.items.some((nav) => nav.id === item.id))
      return item.label.toLowerCase().includes(term) || (group?.title.toLowerCase().includes(term) ?? false)
    })
  }, [allowedItems, query])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
        setNotificationsOpen(false)
        setTimeout(() => searchRef.current?.focus(), 0)
      }
      if (event.key === 'Escape') {
        setSearchOpen(false)
        setNotificationsOpen(false)
        setMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    setMenuOpen(false)
    setNotificationsOpen(false)
    setSearchOpen(false)
  }, [view])

  const go = (id: string) => {
    window.location.hash = id
    setQuery('')
    setSearchOpen(false)
    setNotificationsOpen(false)
    setMenuOpen(false)
  }

  return (
    <div className={`admin-app${collapsed ? ' admin-app--collapsed' : ''}${menuOpen ? ' admin-app--menu-open' : ''}`} data-theme={theme}>
      <aside className="admin-side" id="admin-sidebar">
        <div className="admin-side__brand-row">
          <a className="admin-side__brand" href="#tableau-de-bord" aria-label="HUMANET CONTROL — Tableau de bord">
            <img src="/assets/logos/humanet.png" alt="" width="42" height="31" />
            <span>
              <strong>HUMANET</strong>
              <small>FOUNDATION</small>
            </span>
          </a>
          <button className="admin-side__close" type="button" onClick={() => setMenuOpen(false)} aria-label="Fermer le menu">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <p className="admin-side__slogan">Innover • Connecter • Bâtir</p>

        <div className="admin-side__control">
          <span>HUMANET CONTROL</span>
          <strong>Administration Center</strong>
          <em><ShieldCheck size={12} aria-hidden="true" /> Accès privé</em>
        </div>

        <nav className="admin-side__nav" aria-label="Navigation de l’administration">
          {adminNavGroups.map((group) => {
            const items = group.items.filter((item) => permissions.has(item.permission))
            if (items.length === 0) return null
            return (
              <div className="admin-side__group" key={group.title}>
                <span className="admin-side__group-title">{group.title}</span>
                {items.map((item) => {
                  const Icon = item.icon
                  const active = view === item.id
                  return (
                    <a
                      key={item.id}
                      className={`admin-side__link${active ? ' is-active' : ''}`}
                      href={`#${item.id}`}
                      aria-current={active ? 'page' : undefined}
                      title={collapsed ? item.label : undefined}
                      onClick={() => setMenuOpen(false)}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span>{item.label}</span>
                      <ChevronRight className="admin-side__chevron" size={14} aria-hidden="true" />
                    </a>
                  )
                })}
              </div>
            )
          })}
        </nav>

        <div className="admin-side__profile">
          <span className="admin-avatar admin-avatar--gold" aria-hidden="true">
            <Crown size={16} />
          </span>
          <div>
            <strong>{fullName}</strong>
            <small>{roleLabels[admin.role]}</small>
          </div>
          <button className="admin-side__logout" type="button" onClick={onLogout} disabled={logoutBusy}>
            <LogOut size={14} aria-hidden="true" /> {logoutBusy ? '…' : 'Déconnexion'}
          </button>
        </div>
      </aside>

      <button
        className="admin-side__overlay"
        type="button"
        aria-label="Fermer le menu"
        tabIndex={menuOpen ? 0 : -1}
        onClick={() => setMenuOpen(false)}
      />

      <div className="admin-app__body">
        <header className="admin-top">
          <button className="admin-iconbtn admin-top__menu" type="button" onClick={() => setMenuOpen(true)} aria-label="Ouvrir le menu">
            <Menu size={20} aria-hidden="true" />
          </button>
          <button
            className="admin-iconbtn admin-top__collapse"
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? 'Agrandir le menu' : 'Réduire le menu'}
            aria-pressed={collapsed}
          >
            {collapsed ? <PanelLeftOpen size={19} aria-hidden="true" /> : <PanelLeftClose size={19} aria-hidden="true" />}
          </button>

          <div className="admin-search">
            <Search size={17} aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => { setQuery(event.target.value); setSearchOpen(true) }}
              onFocus={() => setSearchOpen(true)}
              placeholder="Rechercher un module, une fonctionnalité… (Ctrl + K)"
              aria-label="Recherche globale dans les modules"
              aria-controls="admin-search-results"
              aria-expanded={searchOpen}
            />
            <kbd>Ctrl + K</kbd>
            {searchOpen && (
              <>
                <button className="admin-search__scrim" type="button" aria-label="Fermer la recherche" onClick={() => setSearchOpen(false)} />
                <div className="admin-search__results" id="admin-search-results" role="listbox">
                  {results.length === 0 && <p className="admin-search__empty">Aucun module autorisé ne correspond à cette recherche.</p>}
                  {results.map((item) => {
                    const Icon = item.icon
                    return (
                      <button key={item.id} type="button" role="option" aria-selected={view === item.id} onClick={() => go(item.id)}>
                        <Icon size={16} aria-hidden="true" />
                        <span>{item.label}</span>
                        <small>{adminViewLabels[item.id]}</small>
                      </button>
                    )
                  })}
                </div>
              </>
            )}
          </div>

          <div className="admin-top__status">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Système sécurisé</span>
          </div>

          <LanguageSwitcher className="admin-lang" />
          <button
            className="admin-iconbtn"
            type="button"
            onClick={() => setTheme((value) => (value === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? 'Passer au thème clair' : 'Passer au thème sombre'}
            title={theme === 'dark' ? 'Thème clair' : 'Thème sombre'}
            data-no-translate={undefined}
          >
            {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>

          <div className="admin-top__notifs">
            <button
              className="admin-iconbtn admin-bell"
              type="button"
              onClick={() => setNotificationsOpen((value) => !value)}
              aria-label={`Notifications : ${alerts.length} alerte${alerts.length > 1 ? 's' : ''}`}
              aria-expanded={notificationsOpen}
            >
              <Bell size={19} aria-hidden="true" />
              {alerts.length > 0 && <span>{alerts.length > 9 ? '9+' : alerts.length}</span>}
            </button>
            {notificationsOpen && (
              <div className="admin-notifs">
                <header>
                  <strong>Alertes importantes</strong>
                  <span>{alerts.length}</span>
                </header>
                {alerts.length === 0 && <p className="admin-notifs__empty">Aucune alerte active.</p>}
                {alerts.map((alert) => (
                  <button key={alert.id} type="button" className={`admin-notifs__item is-${alert.severity}`} onClick={() => go(alert.view)}>
                    <strong>{alert.title}</strong>
                    <small>{alert.detail}</small>
                  </button>
                ))}
              </div>
            )}
          </div>

          {permissions.has('admins.view') ? (
            <button className="admin-user" type="button" onClick={() => go('administrateurs')} aria-label="Profil administrateur">
              <span className="admin-avatar" aria-hidden="true">{initials(admin.firstName, admin.lastName)}</span>
              <span className="admin-user__copy">
                <strong>{fullName}</strong>
                <small>{roleLabels[admin.role]}</small>
              </span>
              <ChevronDown size={15} aria-hidden="true" />
            </button>
          ) : (
            <div className="admin-user">
              <span className="admin-avatar" aria-hidden="true">{initials(admin.firstName, admin.lastName)}</span>
              <span className="admin-user__copy">
                <strong>{fullName}</strong>
                <small>{roleLabels[admin.role]}</small>
              </span>
            </div>
          )}
        </header>

        <main id="main-content" tabIndex={-1} className="admin-main">{children}</main>

        <footer className="admin-foot">
          <span>HUMANET FOUNDATION © {new Date().getFullYear()}. Tous droits réservés.</span>
          <span>Innover • Connecter • Bâtir.</span>
          <span>Version 1.0.0 · <i className="admin-online" aria-hidden="true" /> Session active</span>
        </footer>
      </div>
    </div>
  )
}
