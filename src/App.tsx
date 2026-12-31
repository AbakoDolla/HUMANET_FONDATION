import { useEffect } from 'react'
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Navigate,
  Outlet,
  RouterProvider,
  useRouterState,
} from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { AvailabilityProvider } from '@/components/Availability'
import { Footer } from '@/components/Footer'
import { Header } from '@/components/Header'
import { MemberShell } from '@/components/MemberShell'
import { PortalProvider } from '@/components/PortalProvider'
import { SessionProvider, useSession } from '@/components/SessionProvider'
import { entities } from '@/data/entities'
import { AdminPage } from '@/pages/Admin'
import { EcosystemPage } from '@/pages/Ecosystem'
import { EntityPage } from '@/pages/Entity'
import { Home } from '@/pages/Home'
import { PrivacyPage, TermsPage } from '@/pages/Legal'
import { MemberPage } from '@/pages/Member'
import { ProgramPage } from '@/pages/Program'
import { RegisterPage } from '@/pages/Register'
import { SignInPage } from '@/pages/SignIn'

function Layout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })

  useEffect(() => {
    if (!window.location.hash) window.scrollTo({ top: 0 })
  }, [pathname])

  useEffect(() => {
    const routePath = pathname.replace(/\/+$/, '') || '/'
    let title = 'HUMANET FOUNDATION — Il suffit d’y croire'
    let description =
      'HUMANET FOUNDATION réunit neuf entités et le programme PDHF pour harmoniser l’humain, la nature et la technologie.'

    if (routePath === '/program') {
      title = 'Programme PDHF — HUMANET FOUNDATION'
      description = 'Découvrez le PDHF, ses centres CFHF et CDHF et les douze étapes du parcours.'
    } else if (routePath === '/inscription') {
      title = 'Créer un compte — HUMANET FOUNDATION'
      description = 'Créez un compte personnel pour candidater au programme PDHF.'
    } else if (routePath === '/connexion') {
      title = 'Connexion — HUMANET FOUNDATION'
      description = 'Connectez-vous à votre espace personnel HUMANET.'
    } else if (routePath === '/humanet-control') {
      title = 'HUMANET CONTROL — Administration privée'
      description = 'Espace d’administration privé de HUMANET FOUNDATION.'
    } else if (routePath === '/espace-membre') {
      title = 'Espace membre — HUMANET FOUNDATION'
      description = 'Consultez votre profil et votre candidature au programme PDHF.'
    } else if (routePath === '/ecosysteme') {
      title = 'Notre écosystème — HUMANET FOUNDATION'
      description = 'Découvrez l’architecture prévue de la plateforme et les rôles des neuf entités.'
    } else if (routePath === '/conditions-utilisation') {
      title = 'Conditions d’utilisation — HUMANET FOUNDATION'
      description = 'Conditions d’utilisation du site et de l’espace membre HUMANET.'
    } else if (routePath === '/politique-confidentialite') {
      title = 'Politique de confidentialité — HUMANET FOUNDATION'
      description = 'Politique de confidentialité et traitement des données personnelles.'
    } else if (routePath.startsWith('/entities/')) {
      const entity = entities.find((item) => item.slug === routePath.slice('/entities/'.length))
      title = entity ? `${entity.name} — HUMANET FOUNDATION` : 'Entité introuvable — HUMANET FOUNDATION'
      if (entity) description = entity.description
    } else if (routePath !== '/') {
      title = 'Page introuvable — HUMANET FOUNDATION'
    }

    document.title = title
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    if (meta) meta.content = description
  }, [pathname])

  return (
    <PortalProvider>
      <AvailabilityProvider>
        <SessionProvider>
          <a className="skip-link" href="#main-content">Aller au contenu</a>
          <AppFrame pathname={pathname} />
        </SessionProvider>
      </AvailabilityProvider>
    </PortalProvider>
  )
}

function AppFrame({ pathname }: { pathname: string }) {
  const { status } = useSession()
  const routePath = pathname.replace(/\/+$/, '') || '/'
  const isAdminArea = routePath === '/humanet-control'
  const isMemberArea = routePath === '/espace-membre'
  const search = window.location.search
  const allowedWhileSignedIn = isMemberArea
    || routePath === '/conditions-utilisation'
    || routePath === '/politique-confidentialite'
    || (routePath === '/connexion' && new URLSearchParams(search).get('recuperation') === 'ok')

  if (isAdminArea) {
    return <Outlet />
  }

  if (isMemberArea) {
    if (status === 'loading') {
      return (
        <div className="member-app member-app--loading">
          <p role="status">Chargement de votre espace personnel…</p>
        </div>
      )
    }
    if (status === 'signed-out') return <Navigate to="/connexion" replace />
    return (
      <MemberShell>
        <Outlet />
      </MemberShell>
    )
  }

  if (status === 'signed-in' && !allowedWhileSignedIn) {
    return <Navigate to="/espace-membre" replace />
  }

  return (
    <>
      <Header />
      <main id="main-content" tabIndex={-1}><Outlet /></main>
      <Footer />
    </>
  )
}

function NotFound() {
  return (
    <div className="subpage-shell">
      <h1>Page introuvable.</h1>
      <p>Cette page ne fait pas partie de cet aperçu.</p>
      <Link className="button button--primary" to="/">
        Retour à l’accueil <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </div>
  )
}

const rootRoute = createRootRoute({
  component: Layout,
  notFoundComponent: NotFound,
})
const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: Home,
})
const entityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/entities/$slug',
  component: EntityPage,
})
const programRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/program',
  component: ProgramPage,
})
const ecosystemRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ecosysteme',
  component: EcosystemPage,
})
const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/inscription',
  component: RegisterPage,
})
const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/connexion',
  component: SignInPage,
})
const memberRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/espace-membre',
  component: MemberPage,
})
const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/humanet-control',
  component: AdminPage,
})
const termsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/conditions-utilisation',
  component: TermsPage,
})
const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/politique-confidentialite',
  component: PrivacyPage,
})

const router = createRouter({
  routeTree: rootRoute.addChildren([homeRoute, entityRoute, programRoute, ecosystemRoute, registerRoute, signInRoute, memberRoute, adminRoute, termsRoute, privacyRoute]),
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

export default function App() {
  return <RouterProvider router={router} />
}
