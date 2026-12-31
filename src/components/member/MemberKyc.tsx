import { useEffect, useState } from 'react'
import { Camera, CheckCircle2, FileText, ShieldCheck, Upload, UserRound } from 'lucide-react'

import { PortalNotice, PortalPageHead, PortalStat } from '@/components/portals/PortalKit'
import type { PortalConfig } from '@/data/portals'
import { kycStatusLabels, type KycSnapshot } from '@/lib/kyc-schema'
import { formatLongDate } from '@/lib/member-format'
import type { Member } from '@/lib/member-schema'
import { getKyc, PortalError, submitKyc, uploadKycFile } from '@/lib/portal-api'

const documentTypeLabels = { cni: 'Carte d’identité', passeport: 'Passeport' } as const

export function MemberKycView({ member, portal }: { member: Member; portal: PortalConfig }) {
  const [kyc, setKyc] = useState<KycSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState('')
  const [documentType, setDocumentType] = useState<'cni' | 'passeport'>('cni')
  const [documentFile, setDocumentFile] = useState<File | null>(null)
  const [selfieFile, setSelfieFile] = useState<File | null>(null)
  const [consent, setConsent] = useState(false)
  const [inputKey, setInputKey] = useState(0)

  const load = async () => {
    try {
      const data = await getKyc()
      setKyc(data)
      if (data.documentType) setDocumentType(data.documentType)
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'Votre dossier de vérification est momentanément indisponible.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    getKyc()
      .then((data) => {
        if (!active) return
        setKyc(data)
        if (data.documentType) setDocumentType(data.documentType)
      })
      .catch((failure: unknown) => {
        if (active) setError(failure instanceof PortalError ? failure.message : 'Votre dossier de vérification est momentanément indisponible.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const photoUrl = kyc?.profilePhotoUrl ?? member.profile.photoUrl ?? null
  const status = kyc?.status ?? 'non_depose'
  const hasPhoto = Boolean(photoUrl)
  const hasDocument = Boolean(kyc?.documentUrl)
  const hasSelfie = Boolean(kyc?.selfieUrl)
  const locked = status === 'valide' || status === 'en_attente' || loading

  const uploadPiece = async (kind: 'document' | 'selfie', file: File | null) => {
    setError('')
    setMessage('')
    if (!file) {
      setError('Choisissez d’abord un fichier.')
      return
    }
    const isPdf = kind === 'document' && file.type === 'application/pdf'
    const maxMb = isPdf ? 10 : 5
    if (file.size > maxMb * 1024 * 1024) {
      setError(`Le fichier ne doit pas dépasser ${maxMb} Mo.`)
      return
    }
    setBusy(kind)
    try {
      const result = await uploadKycFile({ kind, file, documentType: kind === 'document' ? documentType : undefined })
      setMessage(result.message)
      if (kind === 'document') setDocumentFile(null)
      else setSelfieFile(null)
      setInputKey((value) => value + 1)
      await load()
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'L’envoi du fichier a échoué.')
    } finally {
      setBusy('')
    }
  }

  const sendForReview = async () => {
    setError('')
    setMessage('')
    if (!hasPhoto) {
      setError('Ajoutez d’abord votre photo de profil dans les paramètres du compte.')
      return
    }
    if (!hasDocument) {
      setError('Ajoutez votre carte d’identité ou votre passeport.')
      return
    }
    if (!hasSelfie) {
      setError('Ajoutez votre photo faciale.')
      return
    }
    if (!consent) {
      setError('Confirmez votre accord avant d’envoyer le dossier.')
      return
    }
    setBusy('submit')
    try {
      await submitKyc()
      setConsent(false)
      setMessage('Votre dossier a été envoyé pour vérification.')
      await load()
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'Le dossier n’a pas pu être envoyé.')
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Inscription & KYC"
        title="Vérification d’identité"
        description="Ajoutez votre photo de profil, votre pièce d’identité et votre photo faciale, puis envoyez le dossier à l’administration."
      />
      <div className="portal-stats">
        <PortalStat
          icon={ShieldCheck}
          label="Statut du dossier"
          value={loading ? 'Chargement…' : kycStatusLabels[status]}
          note={kyc?.submittedAt ? `Envoyé le ${formatLongDate(kyc.submittedAt)}` : 'Photo, pièce et photo faciale'}
        />
        <PortalStat
          icon={UserRound}
          label="Photo de profil"
          value={hasPhoto ? 'Ajoutée' : 'Manquante'}
          note="Demandée sur chaque compte"
        />
        <PortalStat
          icon={FileText}
          label="Pièce d’identité"
          value={hasDocument ? documentTypeLabels[kyc?.documentType ?? 'cni'] : 'Non déposée'}
          note="Carte d’identité ou passeport"
        />
        <PortalStat icon={Camera} label="Photo faciale" value={hasSelfie ? 'Déposée' : 'Non déposée'} note="Photo récente du visage" />
      </div>

      {loading && <div className="portal-loading" role="status">Chargement de votre dossier…</div>}
      {error && <div className="portal-alert" role="alert">{error}</div>}
      {message && <div className="portal-feedback" role="status">{message}</div>}

      {!loading && status === 'valide' && (
        <div className="portal-feedback" role="status">
          Votre identité a été vérifiée{kyc?.reviewedAt ? ` le ${formatLongDate(kyc.reviewedAt)}` : ''}.
        </div>
      )}
      {!loading && status === 'en_attente' && (
        <PortalNotice tone="pending" title="Dossier en attente de vérification">
          <p>
            Un administrateur autorisé contrôle votre photo de profil, votre pièce d’identité et votre photo faciale.
            Les pièces ne peuvent pas être modifiées pendant ce contrôle.
          </p>
        </PortalNotice>
      )}
      {!loading && status === 'refuse' && (
        <PortalNotice tone="warning" title="Dossier refusé">
          <p>
            {kyc?.reviewNote ? `Motif : ${kyc.reviewNote}. ` : ''}
            Remplacez les pièces concernées puis envoyez de nouveau votre dossier.
          </p>
        </PortalNotice>
      )}

      {!loading && (
        <section className="portal-panel">
          <div className="portal-panel__head">
            <div>
              <span className="portal-eyebrow">Pièces à fournir</span>
              <h2>Mes pièces</h2>
            </div>
          </div>
          <div className="kyc-pieces">
            <div className="kyc-piece">
              <div>
                <strong>1. Photo de profil</strong>
                <p>{hasPhoto ? 'Votre photo de profil est enregistrée.' : 'Ajoutez votre photo dans les paramètres du compte.'}</p>
                {photoUrl && <img className="kyc-piece__thumb" src={photoUrl} alt="Photo de profil" />}
              </div>
              <a className="portal-btn portal-btn--ghost" href={portal.slug === 'lifebank' ? '#portail/lifebank/parametres' : '#parametres'}>Ouvrir les paramètres</a>
            </div>

            <div className="kyc-piece">
              <div>
                <strong>2. Pièce d’identité</strong>
                <p>{hasDocument ? `${documentTypeLabels[kyc?.documentType ?? 'cni']} enregistrée.` : 'Carte d’identité ou passeport, en PDF ou en photo.'}</p>
                {kyc?.documentUrl && <a className="portal-btn portal-btn--ghost" href={kyc.documentUrl} target="_blank" rel="noreferrer">Voir la pièce déposée</a>}
              </div>
              <div className="kyc-piece__form">
                <label>
                  Type de pièce
                  <select value={documentType} onChange={(event) => setDocumentType(event.target.value as 'cni' | 'passeport')} disabled={locked || busy !== ''}>
                    <option value="cni">Carte d’identité</option>
                    <option value="passeport">Passeport</option>
                  </select>
                </label>
                <label>
                  Fichier de la pièce
                  <input
                    key={`document-${inputKey}`}
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    disabled={locked || busy !== ''}
                    onChange={(event) => setDocumentFile(event.target.files?.[0] ?? null)}
                  />
                </label>
                <button className="portal-btn" type="button" disabled={locked || busy !== '' || !documentFile} onClick={() => { void uploadPiece('document', documentFile) }}>
                  <Upload size={14} aria-hidden="true" /> {busy === 'document' ? 'Envoi…' : hasDocument ? 'Remplacer la pièce' : 'Envoyer la pièce'}
                </button>
              </div>
            </div>

            <div className="kyc-piece">
              <div>
                <strong>3. Photo faciale</strong>
                <p>{hasSelfie ? 'Votre photo faciale est enregistrée.' : 'Photo récente et lisible de votre visage (JPEG, PNG ou WebP).'}</p>
                {kyc?.selfieUrl && <a className="portal-btn portal-btn--ghost" href={kyc.selfieUrl} target="_blank" rel="noreferrer">Voir la photo faciale</a>}
              </div>
              <div className="kyc-piece__form">
                <label>
                  Fichier de la photo faciale
                  <input
                    key={`selfie-${inputKey}`}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={locked || busy !== ''}
                    onChange={(event) => setSelfieFile(event.target.files?.[0] ?? null)}
                  />
                </label>
                <button className="portal-btn" type="button" disabled={locked || busy !== '' || !selfieFile} onClick={() => { void uploadPiece('selfie', selfieFile) }}>
                  <Upload size={14} aria-hidden="true" /> {busy === 'selfie' ? 'Envoi…' : hasSelfie ? 'Remplacer la photo' : 'Envoyer la photo'}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {!loading && status !== 'valide' && (
        <section className="portal-panel">
          <div className="portal-panel__head">
            <div>
              <span className="portal-eyebrow">Envoi du dossier</span>
              <h2>Demander la vérification</h2>
            </div>
          </div>
          <p>
            La vérification est réalisée par un administrateur autorisé de HUMANET FOUNDATION.
            Elle ne remplace pas un contrôle officiel de l’authenticité des documents.
          </p>
          <label className="kyc-consent">
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} disabled={locked} />
            <span>J’accepte que ma photo de profil, ma pièce d’identité et ma photo faciale soient contrôlées par l’administration de HUMANET FOUNDATION.</span>
          </label>
          <button
            className="portal-btn"
            type="button"
            disabled={locked || busy !== '' || !hasPhoto || !hasDocument || !hasSelfie || !consent}
            onClick={() => { void sendForReview() }}
          >
            <CheckCircle2 size={14} aria-hidden="true" /> {busy === 'submit' ? 'Envoi…' : 'Envoyer pour vérification'}
          </button>
          {(!hasPhoto || !hasDocument || !hasSelfie) && (
            <p className="portal-muted">
              Pour envoyer le dossier, ajoutez : {!hasPhoto ? 'la photo de profil ' : ''}{!hasDocument ? 'la pièce d’identité ' : ''}{!hasSelfie ? 'la photo faciale' : ''}.
            </p>
          )}
        </section>
      )}
    </>
  )
}
