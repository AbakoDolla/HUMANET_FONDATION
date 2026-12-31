import { useLocale, setLocale } from '@/lib/i18n'

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const locale = useLocale()
  return (
    <div className={`lang-switch ${className}`.trim()} role="group" aria-label="Langue / Language">
      <button
        type="button"
        className={locale === 'fr' ? 'is-active' : ''}
        aria-pressed={locale === 'fr'}
        onClick={() => setLocale('fr')}
      >
        FR
      </button>
      <button
        type="button"
        className={locale === 'en' ? 'is-active' : ''}
        aria-pressed={locale === 'en'}
        onClick={() => setLocale('en')}
      >
        EN
      </button>
    </div>
  )
}
