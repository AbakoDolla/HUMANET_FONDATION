import {
  DEFAULT_OG_IMAGE,
  NOINDEX_ROBOTS,
  SITE_NAME,
  SITE_URL,
  absoluteUrl,
  findSeoRoute,
} from './seo.ts'

function upsertMeta(attribute: 'name' | 'property', key: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`)
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attribute, key)
    document.head.appendChild(element)
  }
  element.setAttribute('content', content)
}

export function applyDocumentSeo(pathname: string) {
  const route = findSeoRoute(pathname)
  const title = route?.title ?? `Page introuvable — ${SITE_NAME}`
  const description = route?.description ?? 'Cette page n’existe pas ou plus sur le site de HUMANET FOUNDATION.'
  const robots = route?.robots ?? NOINDEX_ROBOTS
  document.title = title

  upsertMeta('name', 'description', description)
  upsertMeta('name', 'robots', robots)
  upsertMeta('name', 'googlebot', robots)
  upsertMeta('property', 'og:title', title)
  upsertMeta('property', 'og:description', description)
  upsertMeta('name', 'twitter:title', title)
  upsertMeta('name', 'twitter:description', description)

  if (route) {
    const canonical = absoluteUrl(route.path)
    const image = `${SITE_URL}${route.image ?? DEFAULT_OG_IMAGE}`
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!link) {
      link = document.createElement('link')
      link.setAttribute('rel', 'canonical')
      document.head.appendChild(link)
    }
    link.setAttribute('href', canonical)
    upsertMeta('property', 'og:url', canonical)
    upsertMeta('property', 'og:image', image)
    upsertMeta('name', 'twitter:image', image)
  }
}
