import { useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, MailCheck } from 'lucide-react'

import { PortalField } from '@/components/PortalField'
import { PortalFrame } from '@/components/PortalFrame'
import { registrationSchema, sponsorCodeError, type PublicConfiguration } from '@/lib/member-schema'
import { PortalError, signUp } from '@/lib/portal-api'

const emptyFields = {
  firstName: '',
  lastName: '',
  birthDate: '',
  country: '',
  city: '',
  phone: '',
  email: '',
  password: '',
  confirmation: '',
  sponsorCode: '',
}

type OpenConfiguration = Extract<PublicConfiguration, { available: true }>

function RegisterForm({ configuration }: { configuration: OpenConfiguration }) {
  const [fields, setFields] = useState({
    ...emptyFields,
    sponsorCode: new URLSearchParams(window.location.search).get('parrain') ?? '',
  })
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  const change = (name: keyof typeof emptyFields, value: string) => {
    setFields((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: '' }))
  }

  const checkSponsorCode = () => {
    const value = fields.sponsorCode.trim().toUpperCase()
    if (value !== fields.sponsorCode) setFields((current) => ({ ...current, sponsorCode: value }))
    setErrors((current) => ({ ...current, sponsorCode: sponsorCodeError(value) }))
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setMessage('')
    const { confirmation, ...values } = fields
    const parsed = registrationSchema.safeParse({
      ...values,
      acceptedTerms,
      termsVersion: configuration.termsVersion,
      privacyVersion: configuration.privacyVersion,
    })
    const nextErrors: Record<string, string> = {}
    if (!parsed.success) {
      parsed.error.issues.forEach((issue) => {
        if (typeof issue.path[0] === 'string' && !nextErrors[issue.path[0]]) {
          nextErrors[issue.path[0]] = issue.message
        }
      })
    }
    if (fields.password !== confirmation) nextErrors.confirmation = 'Les mots de passe ne correspondent pas.'
    setErrors(nextErrors)
    if (!parsed.success || Object.keys(nextErrors).length > 0) {
      setMessage('Vérifiez les champs signalés avant de continuer.')
      return
    }

    setBusy(true)
    try {
      await signUp(parsed.data)
      setFields(emptyFields)
      setAcceptedTerms(false)
      setSent(true)
    } catch (error) {
      setMessage(error instanceof PortalError ? error.message : 'L’inscription n’a pas pu être effectuée. Réessayez.')
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <div className="portal-success" role="status">
        <MailCheck size={30} aria-hidden="true" />
        <h2>Vérifiez votre messagerie</h2>
        <p>Si cette adresse peut être utilisée, un message de confirmation vous sera envoyé. Ouvrez son lien dans le même navigateur que celui utilisé pour l’inscription, puis connectez-vous pour déposer votre candidature.</p>
        <p>Vous possédez déjà un compte ? Vous pouvez essayer de vous connecter.</p>
        <Link className="button button--primary" to="/connexion">
          Se connecter <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    )
  }

  return (
    <>
      <div className="portal-content__heading">
        <h2>Créer mon compte</h2>
        <p>Tous les champs sont nécessaires à la création de votre compte.</p>
      </div>
      <form className="portal-form" onSubmit={submit} noValidate>
        {message && <div className="portal-alert" role="alert">{message}</div>}
        <div className="portal-form__grid">
          <PortalField id="first-name" label="Prénom" autoComplete="given-name" required maxLength={80}
            value={fields.firstName} onChange={(event) => change('firstName', event.target.value)} error={errors.firstName} />
          <PortalField id="last-name" label="Nom" autoComplete="family-name" required maxLength={80}
            value={fields.lastName} onChange={(event) => change('lastName', event.target.value)} error={errors.lastName} />
          <PortalField id="birth-date" label="Date de naissance" type="date" autoComplete="bday" required
            value={fields.birthDate} onChange={(event) => change('birthDate', event.target.value)} error={errors.birthDate} />
          <PortalField id="country" label="Pays" autoComplete="country-name" required maxLength={100}
            value={fields.country} onChange={(event) => change('country', event.target.value)} error={errors.country} />
          <PortalField id="city" label="Ville" autoComplete="address-level2" required maxLength={100}
            value={fields.city} onChange={(event) => change('city', event.target.value)} error={errors.city} />
          <PortalField id="phone" label="Téléphone" type="tel" autoComplete="tel" required maxLength={25}
            value={fields.phone} onChange={(event) => change('phone', event.target.value)} error={errors.phone} />
          <PortalField id="email" label="Adresse électronique" type="email" autoComplete="email" required maxLength={254}
            value={fields.email} onChange={(event) => change('email', event.target.value)} error={errors.email} />
          <PortalField id="password" label="Mot de passe" type="password" autoComplete="new-password" required
            hint="Au moins 12 caractères, et au maximum 72 octets."
            value={fields.password} onChange={(event) => change('password', event.target.value)} error={errors.password} />
          <PortalField id="password-confirmation" label="Confirmer le mot de passe" type="password" autoComplete="new-password" required
            value={fields.confirmation} onChange={(event) => change('confirmation', event.target.value)} error={errors.confirmation} />
          <PortalField id="sponsor-code" label="Code de parrainage (facultatif)" autoComplete="off" maxLength={40}
            hint="Code HUMANET de la personne qui vous parraine, par exemple via son lien d’inscription."
            value={fields.sponsorCode} onChange={(event) => change('sponsorCode', event.target.value)}
            onBlur={checkSponsorCode} error={errors.sponsorCode} />
        </div>
        <div className="portal-consent">
          <label htmlFor="accepted-terms">
            <input id="accepted-terms" type="checkbox" required checked={acceptedTerms}
              aria-invalid={errors.acceptedTerms ? true : undefined}
              aria-describedby={errors.acceptedTerms ? 'accepted-terms-error' : undefined}
              onChange={(event) => {
                setAcceptedTerms(event.target.checked)
                setErrors((current) => ({ ...current, acceptedTerms: '' }))
              }} />
            <span>
              J’accepte les <a href={configuration.termsUrl} target="_blank" rel="noreferrer">conditions d’utilisation</a> et reconnais avoir pris connaissance de la <a href={configuration.privacyUrl} target="_blank" rel="noreferrer">politique de confidentialité</a>.
            </span>
          </label>
          {errors.acceptedTerms && <p className="portal-field__error" id="accepted-terms-error">{errors.acceptedTerms}</p>}
        </div>
        <button className="button button--primary" type="submit" disabled={busy}>
          {busy ? 'Création en cours…' : 'Créer mon compte'} <ArrowRight size={16} aria-hidden="true" />
        </button>
      </form>
      <p className="portal-switch">Vous avez déjà un compte ? <Link to="/connexion">Se connecter</Link></p>
    </>
  )
}

export function RegisterPage() {
  return (
    <PortalFrame title="Un compte pour votre parcours." description="Créez votre accès personnel à HUMANET FOUNDATION pour candidater au programme PDHF.">
      {(configuration) => <RegisterForm configuration={configuration} />}
    </PortalFrame>
  )
}
