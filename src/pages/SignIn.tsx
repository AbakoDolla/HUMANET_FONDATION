import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { PortalField } from '@/components/PortalField'
import { PortalFrame } from '@/components/PortalFrame'
import { signInSchema } from '@/lib/member-schema'
import { PortalError, signIn } from '@/lib/portal-api'

function SignInForm() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const confirmation = new URLSearchParams(window.location.search).get('confirmation')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    const parsed = signInSchema.safeParse({ email, password })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
      return
    }
    setBusy(true)
    try {
      await signIn(parsed.data.email, parsed.data.password)
      setPassword('')
      await navigate({ to: '/espace-membre' })
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'La connexion a échoué. Réessayez.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="portal-content__heading">
        <h2>Se connecter</h2>
        <p>Retrouvez votre profil et le statut de votre candidature.</p>
      </div>
      {confirmation && (
        <div className="portal-notice portal-notice--compact" role="status">
          {confirmation === 'indisponible'
            ? 'La confirmation est momentanément indisponible. Réessayez plus tard.'
            : 'Le lien n’a pas pu être utilisé. Votre adresse est peut-être déjà confirmée : essayez de vous connecter.'}
        </div>
      )}
      <form className="portal-form" onSubmit={submit} noValidate>
        {error && <div className="portal-alert" role="alert">{error}</div>}
        <PortalField id="signin-email" label="Adresse électronique" type="email" autoComplete="email" required
          value={email} onChange={(event) => setEmail(event.target.value)} />
        <PortalField id="signin-password" label="Mot de passe" type="password" autoComplete="current-password" required
          value={password} onChange={(event) => setPassword(event.target.value)} />
        <button className="button button--primary" type="submit" disabled={busy}>
          {busy ? 'Connexion en cours…' : 'Se connecter'} <ArrowRight size={16} aria-hidden="true" />
        </button>
      </form>
      <p className="portal-switch">Vous n’avez pas encore de compte ? <Link to="/inscription">Créer un compte</Link></p>
    </>
  )
}

export function SignInPage() {
  return (
    <PortalFrame title="Ravi de vous retrouver." description="Connectez-vous pour consulter vos informations et suivre votre candidature au PDHF.">
      {() => <SignInForm />}
    </PortalFrame>
  )
}
