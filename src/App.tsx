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
import { applyDocumentSeo } from '@/lib/seo-client'
import { AdminPage } from '@/pages/Admin'
import { EcosystemPage } from '@/pages/Ecosystem'
import { EntityPage } from '@/pages/Entity'
import { FoundersPage } from '@/pages/Founders'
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
    applyDocumentSeo(routePath)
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
const foundersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/fondateurs',
  component: FoundersPage,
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
  routeTree: rootRoute.addChildren([homeRoute, entityRoute, foundersRoute, programRoute, ecosystemRoute, registerRoute, signInRoute, memberRoute, adminRoute, termsRoute, privacyRoute]),
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

export default function App() {
  return <RouterProvider router={router} />
}
