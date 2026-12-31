export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className={`brand${inverse ? ' brand--inverse' : ''}`}>
      <span className="brand__logo">
        <img
          src="/assets/logos/humanet.png"
          alt="Logo officiel de HUMANET"
          width="640"
          height="479"
        />
      </span>
      <span className="brand__copy">
        <strong>HUMANET</strong>
        <span>FOUNDATION</span>
        <small>IL SUFFIT D’Y CROIRE.</small>
      </span>
    </span>
  )
}
