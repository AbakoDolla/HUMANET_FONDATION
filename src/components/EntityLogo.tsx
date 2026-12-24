import type { Entity } from '@/data/entities'

export function EntityLogo({ entity, large = false }: { entity: Entity; large?: boolean }) {
  if (entity.logo) {
    return <img src={entity.logo} alt={`Logo officiel de ${entity.name}`} loading="lazy" />
  }

  return (
    <span className={`logo-placeholder${large ? ' logo-placeholder--large' : ''}`}>
      <strong>{entity.name}</strong>
      <small>Logo officiel à fournir</small>
    </span>
  )
}
