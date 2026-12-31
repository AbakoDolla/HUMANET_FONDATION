import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight } from 'lucide-react'

import { PortalField } from '@/components/PortalField'
import { PortalFrame } from '@/components/PortalFrame'
import { useSession } from '@/components/SessionProvider'
import { emailOnlySchema, resetPasswordSchema, signInSchema } from '@/lib/member-schema'
import {
  PortalError,
  requestPasswordReset,
  resendConfirmation,
  resetPassword,
  signIn,
} from '@/lib/portal-api'

type Mode = 'signin' | 'forgot' | 'resend' | 'reset'

function SignInForm() {
  const navigate = useNavigate()
  const { markSignedIn } = useSession()
  const parameters = new URLSearchParams(window.location.search)
  const confirmation = parameters.get('confirmation')
  const recovery = parameters.get('recuperation')
  const [mode, setMode] = useState<Mode>(recovery === 'ok' ? 'reset' : 'signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmationPassword, setConfirmationPassword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const switchMode = (next: Mode) => {
    setMode(next)
    setError('')
    setMessage('')
    setPassword('')
    setNewPassword('')
    setConfirmationPassword('')
  }

  const submitSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')
    const parsed = signInSchema.safeParse({ email, password })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
      return
    }
    setBusy(true)
    try {
      await signIn(parsed.data.email, parsed.data.password)
      setPassword('')
      markSignedIn()
      await navigate({ to: '/espace-membre' })
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'La connexion a échoué. Réessayez.')
    } finally {
      setBusy(false)
    }
  }

  const submitEmailAction = async (event: FormEvent<HTMLFormElement>, action: 'forgot' | 'resend') => {
    event.preventDefault()
    setError('')
    setMessage('')
    const parsed = emailOnlySchema.safeParse({ email })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Indiquez une adresse électronique valide.')
      return
    }
    setBusy(true)
    try {
      if (action === 'forgot') {
        await requestPasswordReset(parsed.data.email)
        setMessage('Si cette adresse correspond à un compte, un message de réinitialisation vous sera envoyé. Ouvrez le lien dans l’e-mail pour choisir un nouveau mot de passe.')
      } else {
        await resendConfirmation(parsed.data.email)
        setMessage('Si cette adresse correspond à un compte non confirmé, un nouveau message vous sera envoyé. Ouvrez le lien dans l’e-mail pour confirmer votre adresse.')
      }
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'La demande n’a pas pu être envoyée. Réessayez.')
    } finally {
      setBusy(false)
    }
  }

  const submitReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')
    const parsed = resetPasswordSchema.safeParse({ password: newPassword })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Vérifiez le mot de passe saisi.')
      return
    }
    if (newPassword !== confirmationPassword) {
      setError('Les mots de passe ne correspondent pas.')
      return
    }
    setBusy(true)
    try {
      await resetPassword(parsed.data.password)
      setNewPassword('')
      setConfirmationPassword('')
      setPassword('')
      setMode('signin')
      setMessage('Votre mot de passe a été modifié. Connectez-vous avec votre nouveau mot de passe.')
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'Le mot de passe n’a pas pu être modifié. Réessayez.')
    } finally {
      setBusy(false)
    }
  }

  if (mode === 'reset') {
    return (
      <>
        <div className="portal-content__heading">
          <h2>Choisir un nouveau mot de passe</h2>
          <p>Votre lien de réinitialisation est actif. Définissez un nouveau mot de passe d’au moins 12 caractères.</p>
        </div>
        {error && <div className="portal-alert portal-alert--spaced" role="alert">{error}</div>}
        {message && <div className="portal-feedback portal-alert--spaced" role="status">{message}</div>}
        <form className="portal-form" onSubmit={submitReset} noValidate>
          <PortalField id="reset-password" label="Nouveau mot de passe" type="password" autoComplete="new-password" required
            hint="Au moins 12 caractères, et au maximum 72 octets."
            value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
          <PortalField id="reset-password-confirmation" label="Confirmer le mot de passe" type="password" autoComplete="new-password" required
            value={confirmationPassword} onChange={(event) => setConfirmationPassword(event.target.value)} />
          <button className="button button--primary" type="submit" disabled={busy}>
            {busy ? 'Enregistrement…' : 'Enregistrer le mot de passe'} <ArrowRight size={16} aria-hidden="true" />
          </button>
        </form>
        <button type="button" className="text-link portal-back" onClick={() => switchMode('signin')}>
          <ArrowLeft size={15} aria-hidden="true" /> Retour à la connexion
        </button>
      </>
    )
  }

  if (mode === 'forgot' || mode === 'resend') {
    const isForgot = mode === 'forgot'
    return (
      <>
        <div className="portal-content__heading">
          <h2>{isForgot ? 'Mot de passe oublié' : 'Renvoyer le courriel de confirmation'}</h2>
          <p>
            {isForgot
              ? 'Indiquez l’adresse de votre compte pour recevoir un lien de réinitialisation.'
              : 'Indiquez l’adresse utilisée à l’inscription pour recevoir un nouveau lien de confirmation.'}
          </p>
        </div>
        {error && <div className="portal-alert portal-alert--spaced" role="alert">{error}</div>}
        {message && <div className="portal-feedback portal-alert--spaced" role="status">{message}</div>}
        <form className="portal-form" onSubmit={(event) => { void submitEmailAction(event, mode) }} noValidate>
          <PortalField id={`${mode}-email`} label="Adresse électronique" type="email" autoComplete="email" required
            value={email} onChange={(event) => setEmail(event.target.value)} />
          <button className="button button--primary" type="submit" disabled={busy}>
            {busy ? 'Envoi en cours…' : isForgot ? 'Envoyer le lien' : 'Renvoyer le courriel'} <ArrowRight size={16} aria-hidden="true" />
          </button>
        </form>
        <button type="button" className="text-link portal-back" onClick={() => switchMode('signin')}>
          <ArrowLeft size={15} aria-hidden="true" /> Retour à la connexion
        </button>
      </>
    )
  }

  return (
    <>
      <div className="portal-content__heading">
        <h2>Se connecter</h2>
        <p>Retrouvez votre profil, votre réseau et le statut de votre candidature.</p>
      </div>
      {confirmation && (
        <div className="portal-notice portal-notice--compact" role="status">
          {confirmation === 'indisponible'
            ? 'La confirmation est momentanément indisponible. Réessayez plus tard.'
            : 'Le lien n’a pas pu être utilisé. Votre adresse est peut-être déjà confirmée : essayez de vous connecter.'}
        </div>
      )}
      {recovery === 'erreur' && (
        <div className="portal-alert portal-alert--spaced" role="alert">
          Le lien de réinitialisation est invalide ou expiré. Utilisez « Mot de passe oublié ? » pour demander un nouveau lien.
        </div>
      )}
      {message && <div className="portal-feedback portal-alert--spaced" role="status">{message}</div>}
      <form className="portal-form" onSubmit={submitSignIn} noValidate>
        {error && <div className="portal-alert" role="alert">{error}</div>}
        <PortalField id="signin-email" label="Adresse électronique" type="email" autoComplete="email" required
          value={email} onChange={(event) => setEmail(event.target.value)} />
        <PortalField id="signin-password" label="Mot de passe" type="password" autoComplete="current-password" required
          value={password} onChange={(event) => setPassword(event.target.value)} />
        <button className="button button--primary" type="submit" disabled={busy}>
          {busy ? 'Connexion en cours…' : 'Se connecter'} <ArrowRight size={16} aria-hidden="true" />
        </button>
      </form>
      <div className="portal-links">
        <button type="button" className="text-link" onClick={() => switchMode('forgot')}>Mot de passe oublié ?</button>
        <button type="button" className="text-link" onClick={() => switchMode('resend')}>Renvoyer le courriel de confirmation</button>
      </div>
      <p className="portal-switch">Vous n’avez pas encore de compte ? <Link to="/inscription">Créer un compte</Link></p>
    </>
  )
}

export function SignInPage() {
  return (
    <PortalFrame title="Ravi de vous retrouver." description="Connectez-vous pour consulter vos informations, votre réseau et suivre votre candidature au PDHF.">
      {() => <SignInForm />}
    </PortalFrame>
  )
}
