import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import {
  BadgeCheck,
  Camera,
  Globe2,
  KeyRound,
  Pencil,
  ShieldCheck,
} from 'lucide-react'

import { gradeLabels } from '@/data/badges'
import {
  applicationStatusLabels,
  formatLongDate,
  initials,
  type NetworkLoadable,
} from '@/lib/member-format'
import { profileUpdateSchema, type Member } from '@/lib/member-schema'
import { getMember, PortalError, requestPasswordReset, resetPassword, updateProfile, uploadKycFile } from '@/lib/portal-api'

function memberGrade(network: NetworkLoadable) {
  return network.kind === 'ready' ? network.data.grade : null
}

function memberSponsor(network: NetworkLoadable) {
  return network.kind === 'ready' ? network.data.sponsor : null
}

export function ProfileView({
  member,
  network,
  onUpdated,
}: {
  member: Member
  network: NetworkLoadable
  onUpdated: (member: Member) => void
}) {
  const profile = member.profile
  const grade = memberGrade(network)
  const sponsor = memberSponsor(network)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [photoMessage, setPhotoMessage] = useState('')
  const [form, setForm] = useState({
    firstName: profile.firstName,
    lastName: profile.lastName,
    birthDate: profile.birthDate,
    country: profile.country,
    city: profile.city,
    phone: profile.phone,
  })
  const personalRows: [string, string][] = [
    ['Nom', profile.lastName],
    ['Prénom', profile.firstName],
    ['Date de naissance', formatLongDate(profile.birthDate)],
    ['Pays', profile.country],
    ['Ville', profile.city],
    ['Téléphone', profile.phone],
  ]
  const humanetRows: [string, string][] = [
    ['Matricule HUMANET', profile.humanetId],
    ['Adresse électronique', member.email],
    ['Statut actuel', member.application ? applicationStatusLabels[member.application.status] : 'Candidat · candidature à déposer'],
    ['Grade actuel', grade ? gradeLabels[grade] : 'Non disponible'],
    ['Date de candidature', member.application ? formatLongDate(member.application.submittedAt) : 'Aucune candidature déposée'],
    ['Code de parrainage', network.kind === 'ready' ? network.data.referralCode : 'Non disponible'],
    ['Parrain', sponsor ? `${sponsor.firstName} ${sponsor.lastName} (${sponsor.humanetId})` : 'Aucun parrain enregistré'],
  ]

  const changeProfilePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!file) return
    setPhotoError('')
    setPhotoMessage('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setPhotoError('Format non autorisé. Utilisez une image JPEG, PNG ou WebP.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('La photo ne doit pas dépasser 5 Mo.')
      return
    }
    setPhotoBusy(true)
    try {
      await uploadKycFile({ kind: 'profile-photo', file })
      const updated = await getMember()
      onUpdated(updated)
      setPhotoMessage('Votre photo de profil a été enregistrée.')
    } catch (failure) {
      setPhotoError(failure instanceof PortalError ? failure.message : 'La photo de profil n’a pas pu être envoyée.')
    } finally {
      setPhotoBusy(false)
    }
  }

  const openEdit = () => {
    setForm({
      firstName: member.profile.firstName,
      lastName: member.profile.lastName,
      birthDate: member.profile.birthDate,
      country: member.profile.country,
      city: member.profile.city,
      phone: member.profile.phone,
    })
    setError('')
    setMessage('')
    setEditing(true)
  }

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')
    const parsed = profileUpdateSchema.safeParse(form)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
      return
    }
    setBusy(true)
    try {
      const updated = await updateProfile(parsed.data)
      onUpdated(updated)
      setForm({
        firstName: updated.profile.firstName,
        lastName: updated.profile.lastName,
        birthDate: updated.profile.birthDate,
        country: updated.profile.country,
        city: updated.profile.city,
        phone: updated.profile.phone,
      })
      setEditing(false)
      setMessage('Votre profil a été mis à jour.')
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'Le profil n’a pas pu être mis à jour.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="m-page">
      <header className="m-page-head">
        <div>
          <span className="m-eyebrow">Identité</span>
          <h1>Mon profil</h1>
          <p>Retrouvez vos informations personnelles et vos informations HUMANET.</p>
        </div>
        <a className="m-pill-link m-pill-link--dark" href="#parametres">Sécurité du compte</a>
      </header>

      {message && <div className="portal-feedback" role="status">{message}</div>}
      {photoMessage && <div className="portal-feedback" role="status">{photoMessage}</div>}
      {photoError && <div className="portal-alert" role="alert">{photoError}</div>}

      <section className="m-card m-profile-head">
        <span className="m-avatar m-avatar--large" aria-hidden="true">
          {profile.photoUrl ? <img src={profile.photoUrl} alt="" /> : initials(profile.firstName, profile.lastName)}
        </span>
        <div>
          <h2>{profile.firstName} {profile.lastName}</h2>
          <p>HUMANET #{profile.humanetId}</p>
          <div className="m-chip-row">
            <span className="m-tag"><BadgeCheck size={14} aria-hidden="true" /> {grade ? gradeLabels[grade] : 'Membre'}</span>
            <span className="m-tag m-tag--muted"><Globe2 size={14} aria-hidden="true" /> {profile.city}, {profile.country}</span>
          </div>
        </div>
        <label className="button button--light m-photo-upload m-profile-photo-btn">
          <Camera size={15} aria-hidden="true" />
          {photoBusy ? 'Envoi…' : profile.photoUrl ? 'Changer ma photo' : 'Ajouter ma photo'}
          <input
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={photoBusy}
            onChange={(event) => { void changeProfilePhoto(event) }}
          />
        </label>
      </section>

      <div className="m-grid m-grid--two">
        <section className="m-card" aria-labelledby="profile-personal-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Informations personnelles</span>
              <h2 id="profile-personal-title">Mes coordonnées</h2>
            </div>
          </div>
          {editing ? (
            <form className="workspace-form" onSubmit={(event) => { void saveProfile(event) }}>
              {error && <div className="portal-alert" role="alert">{error}</div>}
              <label>
                Prénom
                <input type="text" autoComplete="given-name" maxLength={80} required value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} />
              </label>
              <label>
                Nom
                <input type="text" autoComplete="family-name" maxLength={80} required value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} />
              </label>
              <label>
                Date de naissance
                <input type="date" autoComplete="bday" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} required value={form.birthDate} onChange={(event) => setForm({ ...form, birthDate: event.target.value })} />
              </label>
              <label>
                Pays
                <input type="text" autoComplete="country-name" maxLength={100} required value={form.country} onChange={(event) => setForm({ ...form, country: event.target.value })} />
              </label>
              <label>
                Ville
                <input type="text" autoComplete="address-level2" maxLength={100} required value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} />
              </label>
              <label>
                Téléphone
                <input type="tel" autoComplete="tel" maxLength={25} required value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
              </label>
              <p className="portal-field__hint">L’adresse électronique et le matricule HUMANET ne sont pas modifiables depuis cet écran.</p>
              <div className="m-link-row">
                <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer les modifications'}</button>
                <button className="button button--light" type="button" disabled={busy} onClick={() => { setEditing(false); setError('') }}>Annuler</button>
              </div>
            </form>
          ) : (
            <dl className="m-detail-list">
              {personalRows.map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
          )}
        </section>

        <section className="m-card" aria-labelledby="profile-humanet-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Informations HUMANET</span>
              <h2 id="profile-humanet-title">Mon dossier</h2>
            </div>
          </div>
          <dl className="m-detail-list">
            {humanetRows.map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        </section>
      </div>

      <section className="m-card m-info-banner" aria-labelledby="profile-edit-title">
        <span className="m-info-banner__icon"><ShieldCheck size={18} aria-hidden="true" /></span>
        <div>
          <strong id="profile-edit-title">Modification du profil</strong>
          {error && !editing && <p className="portal-field__error" role="alert">{error}</p>}
          <p>
            Vous pouvez modifier vos coordonnées personnelles. Chaque changement est journalisé.
            Pour le mot de passe, ouvrez <a className="m-inline-link" href="#parametres">Paramètres</a>.
          </p>
        </div>
        {!editing && (
          <button className="button button--light" type="button" onClick={openEdit}>
            <Pencil size={15} aria-hidden="true" /> Modifier mon profil
          </button>
        )}
      </section>
    </div>
  )
}

export function SettingsView({ member, network, onUpdated }: { member: Member; network: NetworkLoadable; onUpdated: (member: Member) => void }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [linkMessage, setLinkMessage] = useState('')
  const [linkError, setLinkError] = useState('')
  const [linkBusy, setLinkBusy] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [photoMessage, setPhotoMessage] = useState('')

  const grade = memberGrade(network)
  const profilePhoto = member.profile.photoUrl

  const changePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!file) return
    setPhotoError('')
    setPhotoMessage('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setPhotoError('Format non autorisé. Utilisez une image JPEG, PNG ou WebP.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('La photo ne doit pas dépasser 5 Mo.')
      return
    }
    setPhotoBusy(true)
    try {
      await uploadKycFile({ kind: 'profile-photo', file })
      const updated = await getMember()
      onUpdated(updated)
      setPhotoMessage('Votre photo de profil a été enregistrée.')
    } catch (failure) {
      setPhotoError(failure instanceof PortalError ? failure.message : 'La photo de profil n’a pas pu être envoyée.')
    } finally {
      setPhotoBusy(false)
    }
  }

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')
    if (password.length < 12) {
      setError('Le mot de passe doit comporter au moins 12 caractères.')
      return
    }
    if (password !== confirm) {
      setError('Les deux mots de passe ne sont pas identiques.')
      return
    }
    setBusy(true)
    try {
      await resetPassword(password)
      setPassword('')
      setConfirm('')
      setMessage('Votre mot de passe a été modifié.')
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'Le mot de passe n’a pas pu être modifié.')
    } finally {
      setBusy(false)
    }
  }

  const sendLink = async () => {
    setLinkError('')
    setLinkMessage('')
    setLinkBusy(true)
    try {
      await requestPasswordReset(member.email)
      setLinkMessage('Si cette adresse correspond à un compte, un message de réinitialisation vous sera envoyé.')
    } catch (failure) {
      setLinkError(failure instanceof PortalError ? failure.message : 'Le message n’a pas pu être envoyé.')
    } finally {
      setLinkBusy(false)
    }
  }

  return (
    <div className="m-page">
      <header className="m-page-head">
        <div>
          <span className="m-eyebrow">Compte</span>
          <h1>Paramètres</h1>
          <p>Gérez votre photo de profil et la sécurité de votre compte.</p>
        </div>
      </header>

      {photoMessage && <div className="portal-feedback" role="status">{photoMessage}</div>}
      {photoError && <div className="portal-alert" role="alert">{photoError}</div>}

      <section className="m-card m-profile-photo" aria-labelledby="settings-photo-title">
        <div className="m-profile-photo__preview">
          {profilePhoto ? <img src={profilePhoto} alt="Photo de profil" /> : <span aria-hidden="true">{initials(member.profile.firstName, member.profile.lastName)}</span>}
        </div>
        <div className="m-profile-photo__copy">
          <span className="m-eyebrow">Identité</span>
          <h2 id="settings-photo-title">Photo de profil</h2>
          <p>
            La photo de profil est demandée à chaque membre. Elle est visible par l’administration et fait partie
            du dossier de vérification d’identité.
          </p>
          <label className="button button--light m-photo-upload">
            <Camera size={15} aria-hidden="true" />
            {photoBusy ? 'Envoi…' : profilePhoto ? 'Changer ma photo' : 'Ajouter ma photo'}
            <input
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={photoBusy}
              onChange={(event) => { void changePhoto(event) }}
            />
          </label>
          <p className="portal-field__hint">Formats JPEG, PNG ou WebP. 5 Mo maximum.</p>
        </div>
      </section>

      <div className="m-grid m-grid--two">
        <section className="m-card" aria-labelledby="settings-account-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Compte</span>
              <h2 id="settings-account-title">Informations du compte</h2>
            </div>
          </div>
          <dl className="m-detail-list">
            <div><dt>Adresse électronique</dt><dd>{member.email}</dd></div>
            <div><dt>Matricule HUMANET</dt><dd>{member.profile.humanetId}</dd></div>
            <div><dt>Grade</dt><dd>{grade ? gradeLabels[grade] : 'Non disponible'}</dd></div>
            <div><dt>Langue de l’espace</dt><dd>Français</dd></div>
          </dl>
        </section>

        <section className="m-card" aria-labelledby="settings-security-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Sécurité</span>
              <h2 id="settings-security-title"><KeyRound size={18} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} />Modifier mon mot de passe</h2>
              <p>Utilisez au moins 12 caractères. Votre session actuelle reste active.</p>
            </div>
          </div>
          {error && <div className="portal-alert" role="alert">{error}</div>}
          {message && <div className="portal-feedback" role="status">{message}</div>}
          <form className="workspace-form" onSubmit={(event) => { void changePassword(event) }}>
            <label>
              Nouveau mot de passe
              <input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} required />
            </label>
            <label>
              Confirmer le mot de passe
              <input type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} minLength={12} required />
            </label>
            <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer le mot de passe'}</button>
          </form>
          <div className="m-settings-alt">
            <p>Vous préférez recevoir un lien par e-mail ?</p>
            <button className="button button--light" type="button" onClick={() => { void sendLink() }} disabled={linkBusy}>
              {linkBusy ? 'Envoi…' : 'Recevoir un lien de réinitialisation'}
            </button>
            {linkError && <p className="portal-field__error" role="alert">{linkError}</p>}
            {linkMessage && <p className="portal-field__hint" role="status">{linkMessage}</p>}
          </div>
        </section>
      </div>

      <div className="m-grid m-grid--two">
        <section className="m-card" aria-labelledby="settings-privacy-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Confidentialité</span>
              <h2 id="settings-privacy-title">Documents légaux</h2>
            </div>
          </div>
          <p className="m-note">Consultez les documents en vigueur applicables à votre espace membre.</p>
          <div className="m-link-row">
            <Link className="button button--light" to="/conditions-utilisation">Conditions d’utilisation</Link>
            <Link className="button button--light" to="/politique-confidentialite">Politique de confidentialité</Link>
          </div>
        </section>

        <section className="m-card" aria-labelledby="settings-prefs-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Préférences</span>
              <h2 id="settings-prefs-title">Notifications et apparence</h2>
            </div>
          </div>
          <p className="m-empty">
            Les préférences de notifications, de thème et de langue ne sont pas encore disponibles.
            Aucun réglage n’est enregistré pour le moment.
          </p>
        </section>
      </div>
    </div>
  )
}
