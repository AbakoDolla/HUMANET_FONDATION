import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { FileText, Plus, Send, Trash2 } from 'lucide-react'

import { PortalEmpty, PortalNotice } from '@/components/portals/PortalKit'
import { formatDateTime, type Loadable } from '@/lib/member-format'
import {
  portalEntryStatusLabels,
  type PortalEntriesSnapshot,
  type PortalEntry,
  type PortalEntryCommand,
  type PortalEntryPortal,
} from '@/lib/portal-entries-schema'
import { getPortalEntries, PortalError, updatePortalEntries } from '@/lib/portal-api'

export type PortalEntryTypeOption = { value: string; label: string }

export type PortalEntriesController = {
  state: Loadable<PortalEntriesSnapshot>
  busy: boolean
  message: string
  error: string
  run: (command: PortalEntryCommand, successMessage?: string) => Promise<boolean>
  reload: () => Promise<void>
}

export function usePortalEntries(enabled: boolean): PortalEntriesController {
  const [state, setState] = useState<Loadable<PortalEntriesSnapshot>>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    try {
      setState({ kind: 'ready', data: await getPortalEntries() })
    } catch (failure) {
      setState({
        kind: 'error',
        message: failure instanceof PortalError ? failure.message : 'Vos documents sont momentanément indisponibles.',
      })
    }
  }, [])

  useEffect(() => {
    if (!enabled) {
      setState({ kind: 'ready', data: { generatedAt: '', entries: [] } })
      return
    }
    let active = true
    getPortalEntries()
      .then((data) => { if (active) setState({ kind: 'ready', data }) })
      .catch((failure: unknown) => {
        if (active) {
          setState({
            kind: 'error',
            message: failure instanceof PortalError ? failure.message : 'Vos documents sont momentanément indisponibles.',
          })
        }
      })
    return () => { active = false }
  }, [enabled])

  const run = useCallback(async (command: PortalEntryCommand, successMessage = 'La modification a été enregistrée.') => {
    if (busy) return false
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await updatePortalEntries(command)
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'La modification n’a pas pu être enregistrée.')
      setBusy(false)
      return false
    }
    await reload()
    setMessage(successMessage)
    setBusy(false)
    return true
  }, [busy, reload])

  return { state, busy, message, error, run, reload }
}

export function entriesForPortal(controller: PortalEntriesController, portal: PortalEntryPortal): PortalEntry[] {
  return controller.state.kind === 'ready'
    ? controller.state.data.entries.filter((entry) => entry.portal === portal)
    : []
}

export function PortalEntriesPanel({
  portal,
  types,
  controller,
  heading,
  intro,
  typeLabel = 'Type de document',
  titleLabel = 'Titre',
  bodyLabel = 'Contenu',
  placeholder,
  showForm = true,
  notice,
}: {
  portal: PortalEntryPortal
  types: PortalEntryTypeOption[]
  controller: PortalEntriesController
  heading: string
  intro: string
  typeLabel?: string
  titleLabel?: string
  bodyLabel?: string
  placeholder?: string
  showForm?: boolean
  notice?: string
}) {
  const [entryType, setEntryType] = useState(types[0]?.value ?? 'autre')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const entries = entriesForPortal(controller, portal)
  const drafts = entries.filter((entry) => entry.status === 'brouillon')
  const submitted = entries.filter((entry) => entry.status !== 'brouillon')

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const ok = await controller.run(
      { kind: 'entry-create', portal, entryType: entryType as PortalEntry['entryType'], title, body },
      'Le brouillon a été enregistré.',
    )
    if (ok) {
      setTitle('')
      setBody('')
    }
  }

  return (
    <>
      <header className="portal-head">
        <div>
          <span className="portal-eyebrow">Espace privé</span>
          <h1>{heading}</h1>
          <p>{intro}</p>
        </div>
      </header>

      {notice && <PortalNotice tone="warning" title="Confidentialité"><p>{notice}</p></PortalNotice>}
      {controller.error && <div className="portal-alert" role="alert">{controller.error}</div>}
      {controller.message && <p className="portal-done" role="status">{controller.message}</p>}
      {controller.state.kind === 'loading' && <div className="portal-loading" role="status">Chargement de vos documents…</div>}
      {controller.state.kind === 'error' && <div className="portal-alert" role="alert">{controller.state.message}</div>}

      {showForm && (
        <section className="portal-panel">
          <div className="portal-panel__head">
            <div>
              <span className="portal-eyebrow">Nouveau brouillon</span>
              <h2>Rédiger un document</h2>
            </div>
            <Plus size={18} aria-hidden="true" />
          </div>
          <p className="portal-muted">
            Le brouillon reste privé et modifiable. Vous pouvez le soumettre quand il est prêt. Un document soumis ne peut plus être modifié.
          </p>
          <form className="portal-form" onSubmit={(event) => { void create(event) }}>
            <label>
              {typeLabel}
              <select value={entryType} onChange={(event) => setEntryType(event.target.value)} disabled={controller.busy}>
                {types.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label>
              {titleLabel}
              <input type="text" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required disabled={controller.busy} />
            </label>
            <label>
              {bodyLabel}
              <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={8000} rows={8} required disabled={controller.busy} placeholder={placeholder} />
              <small className="portal-hint">{body.length} / 8 000 caractères</small>
            </label>
            <button className="portal-btn" type="submit" disabled={controller.busy}>{controller.busy ? 'Enregistrement…' : 'Enregistrer le brouillon'}</button>
          </form>
        </section>
      )}

      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Mes documents</span>
            <h2>Brouillons ({drafts.length})</h2>
          </div>
          <FileText size={18} aria-hidden="true" />
        </div>
        {drafts.length === 0 ? (
          <PortalEmpty icon={FileText} title="Aucun brouillon">
            <p>{showForm ? 'Rédigez votre premier document ci-dessus.' : 'Aucun brouillon enregistré.'}</p>
          </PortalEmpty>
        ) : (
          <ul className="portal-entries">
            {drafts.map((entry) => (
              <li key={entry.id}>
                <div className="portal-entries__head">
                  <div>
                    <span className="portal-tag">{portalEntryStatusLabels[entry.status]}</span>
                    <strong>{entry.title}</strong>
                  </div>
                  <div className="portal-link-row">
                    <button
                      className="portal-btn portal-btn--ghost"
                      type="button"
                      disabled={controller.busy}
                      onClick={() => { void controller.run({ kind: 'entry-submit', id: entry.id }, 'Le document a été soumis.') }}
                    >
                      <Send size={14} aria-hidden="true" /> Soumettre
                    </button>
                    <button
                      className="portal-btn portal-btn--danger"
                      type="button"
                      disabled={controller.busy}
                      onClick={() => { void controller.run({ kind: 'entry-delete', id: entry.id }, 'Le brouillon a été supprimé.') }}
                    >
                      <Trash2 size={14} aria-hidden="true" /> Supprimer
                    </button>
                  </div>
                </div>
                <p className="portal-entry-body">{entry.body}</p>
                <small className="portal-muted">Mis à jour le {formatDateTime(entry.updatedAt)}</small>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Suivi</span>
            <h2>Documents soumis ({submitted.length})</h2>
          </div>
          <Send size={18} aria-hidden="true" />
        </div>
        {submitted.length === 0 ? (
          <PortalEmpty icon={Send} title="Aucune soumission">
            <p>Les documents soumis apparaissent ici avec leur statut de traitement.</p>
          </PortalEmpty>
        ) : (
          <ul className="portal-entries">
            {submitted.map((entry) => (
              <li key={entry.id}>
                <div className="portal-entries__head">
                  <div>
                    <span className="portal-tag">{portalEntryStatusLabels[entry.status]}</span>
                    <strong>{entry.title}</strong>
                  </div>
                  <small className="portal-muted">Soumis le {formatDateTime(entry.updatedAt)}</small>
                </div>
                <p className="portal-entry-body">{entry.body}</p>
              </li>
            ))}
          </ul>
        )}
        <PortalNotice tone="pending" title="Traitement par le comité non activé">
          <p>
            Votre document est enregistré dans votre espace privé. L’instruction par un comité et les demandes de
            correction ne sont pas encore reliées à une interface d’administration.
          </p>
        </PortalNotice>
      </section>
    </>
  )
}
