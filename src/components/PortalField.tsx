import type { InputHTMLAttributes } from 'react'

export function PortalField({
  id,
  label,
  hint,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  id: string
  label: string
  hint?: string
  error?: string
}) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined

  return (
    <div className="portal-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...props} />
      {hint && <p className="portal-field__hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="portal-field__error" id={`${id}-error`}>{error}</p>}
    </div>
  )
}
