import { entities, type Entity } from '../data/entities.ts'
import { platformPhases } from '../data/platform.ts'
import { participantJourney, programCenters } from '../data/program.ts'
import { projects } from '../data/projects.ts'
import { team } from '../data/team.ts'

export const SITE_URL = 'https://humanetfoundation.org'
export const SITE_NAME = 'HUMANET FOUNDATION'
export const SITE_SLOGAN = 'Il suffit d’y croire.'
export const CONTACT_EMAIL = 'contact@humanetfoundation.org'
export const DEFAULT_OG_IMAGE = '/assets/community-africa.jpg'
export const INDEXNOW_KEY = '8f3c1d7a6b9e42c5a1d0f4e7b2c96358'

export const INDEX_ROBOTS = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
export const NOINDEX_ROBOTS = 'noindex, nofollow'

const ORG_DESCRIPTION =
  'HUMANET FOUNDATION est une fondation internationale dédiée à l’éducation, à l’entrepreneuriat, à la recherche et au développement. Elle réunit neuf entités spécialisées et le programme PDHF (Programme de Développement de la HUMANET FOUNDATION).'

const PROGRAM_NAME = 'PDHF — Programme de Développement de la HUMANET FOUNDATION'
const PROGRAM_DESCRIPTION =
  'Le PDHF est le programme de développement de HUMANET FOUNDATION. Il accompagne les personnes porteuses de projets, de la formation théorique à la réalisation concrète, à travers deux centres : le CFHF (SAVE + LIFEBANK) et le CDHF (COPRO-HI + AW+ + SCI-DI + IDR), puis la FRT et H · TRADE. Le parcours du participant prévoit douze étapes.'

export interface RouteSeo {
  path: string
  title: string
  description: string
  image?: string
  robots: string
  changefreq?: 'daily' | 'weekly' | 'monthly' | 'yearly'
  priority?: number
  inSitemap: boolean
  body?: string
  graph?: Record<string, unknown>[]
}

function esc(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function absoluteUrl(path: string) {
  return path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`
}

function personId(id: string) {
  return `${SITE_URL}/fondateurs#${id}`
}

const founders = team.filter((member) => /^(Co)?fondateur/i.test(member.role))

function peopleNodes() {
  return team.map((member) => ({
    '@type': 'Person',
    '@id': personId(member.id),
    name: member.name,
    jobTitle: member.role.replace(/\.$/, ''),
    url: personId(member.id),
    image: `${SITE_URL}${member.image}`,
    worksFor: { '@id': `${SITE_URL}/#organization` },
  }))
}

function organizationNode() {
  return {
    '@type': 'NGO',
    '@id': `${SITE_URL}/#organization`,
    name: SITE_NAME,
    alternateName: ['HUMANET', 'HUMANET Foundation', 'Fondation HUMANET'],
    url: `${SITE_URL}/`,
    logo: {
      '@type': 'ImageObject',
      url: `${SITE_URL}/assets/logos/humanet-square.png`,
      width: 512,
      height: 512,
    },
    image: `${SITE_URL}${DEFAULT_OG_IMAGE}`,
    slogan: SITE_SLOGAN,
    description: ORG_DESCRIPTION,
    email: CONTACT_EMAIL,
    founder: founders.map((member) => ({ '@type': 'Person', '@id': personId(member.id) })),
    employee: team
      .filter((member) => !founders.includes(member))
      .map((member) => ({ '@type': 'Person', '@id': personId(member.id) })),
    areaServed: { '@type': 'Place', name: 'International' },
    knowsAbout: [
      'Éducation',
      'Formation professionnelle',
      'Entrepreneuriat',
      'Innovation',
      'Recherche',
      'Développement durable',
      'Intelligence artificielle',
      'Architecture',
      'Sciences dimensionnelles',
      'Gestion financière',
      'Télécommunications',
      'Développement international',
    ],
  }
}

function websiteNode() {
  return {
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    url: `${SITE_URL}/`,
    name: SITE_NAME,
    alternateName: 'HUMANET',
    description: ORG_DESCRIPTION,
    inLanguage: ['fr', 'en'],
    publisher: { '@id': `${SITE_URL}/#organization` },
  }
}

function programNode() {
  return {
    '@type': 'EducationalOccupationalProgram',
    '@id': `${SITE_URL}/program#pdhf`,
    name: PROGRAM_NAME,
    alternateName: ['PDHF', 'Programme de Développement de la HUMANET FOUNDATION'],
    description: PROGRAM_DESCRIPTION,
    url: `${SITE_URL}/program`,
    provider: { '@id': `${SITE_URL}/#organization` },
    programPrerequisites: 'Aucun prérequis publié à ce jour.',
    educationalProgramMode: 'hybrid',
  }
}

function entitiesItemList() {
  return {
    '@type': 'ItemList',
    '@id': `${SITE_URL}/ecosysteme#entities`,
    name: 'Les neuf entités de HUMANET FOUNDATION',
    numberOfItems: entities.length,
    itemListElement: entities.map((entity, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: entity.name,
      url: `${SITE_URL}/entities/${entity.slug}`,
    })),
  }
}

function projectsNodes() {
  return projects.map((project) => ({
    '@type': 'CreativeWork',
    '@id': `${SITE_URL}/#${project.id}`,
    name: project.name,
    description: `${project.description} ${project.details}`,
    url: absoluteUrl('/fondateurs') + `#${project.id}`,
    image: `${SITE_URL}${project.cover}`,
    creator: { '@type': 'Person', '@id': personId(project.ownerId) },
    publisher: { '@id': `${SITE_URL}/#organization` },
  }))
}

// Titles stay under 70 characters so Google shows them in full.
const ENTITY_SEO_TITLES: Record<string, string> = {
  save: 'SAVE — Formation et vision entrepreneuriale',
  lifebank: 'LIFEBANK — Banque de l’écosystème HUMANET',
  'copro-ai': 'COPRO-AI — Coordination et projets',
  'aw-plus': 'AW+ — Architecture World+',
  'sci-di': 'SCI-DI — Science dimensionnelle',
  idr: 'IDR — Institut de Développement Révolutionnaire',
  frt: 'FRT — Fraternité',
  'h-trade': 'H+ TRADE — Suivi financier des activités',
  htel: 'HTEL — H-Télécom',
}

function entitySeoTitle(entity: Entity) {
  return ENTITY_SEO_TITLES[entity.slug] ?? `${entity.name} — ${entity.fullName}`
}

function entityNode(entity: Entity) {
  return {
    '@type': 'Organization',
    '@id': `${SITE_URL}/entities/${entity.slug}#entity`,
    name: entity.name,
    alternateName: entity.fullName,
    description: `${entity.description} ${entity.overview}`,
    url: `${SITE_URL}/entities/${entity.slug}`,
    parentOrganization: { '@id': `${SITE_URL}/#organization` },
    knowsAbout: entity.capabilities,
  }
}

function breadcrumbNode(items: { name: string; path: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  }
}

function graph(nodes: Record<string, unknown>[]) {
  return {
    '@context': 'https://schema.org',
    '@graph': [{ '@id': `${SITE_URL}/#organization` }, { '@id': `${SITE_URL}/#website` }, ...nodes],
  }
}

// Override the minimal reference nodes with full definitions.
function fullGraph(nodes: Record<string, unknown>[]) {
  const result = graph(nodes)
  result['@graph'] = [organizationNode(), websiteNode(), ...nodes]
  return result
}

function entityLink(entity: Entity) {
  return `<li><a href="/entities/${entity.slug}"><strong>${esc(entity.name)}</strong></a> — ${esc(entity.description)}</li>`
}

function homeBody() {
  return [
    '<section id="home">',
    '<h1>HUMANET FOUNDATION — Harmoniser l’humain, la nature et la technologie</h1>',
    `<p>${esc(ORG_DESCRIPTION)}</p>`,
    '<p>Notre mission : libérer le potentiel humain. Notre vision : un progrès qui respecte l’humain et la nature. Nos valeurs : excellence, innovation, collaboration et solidarité.</p>',
    '</section>',
    '<section id="team">',
    '<h2>Fondateurs et équipe de HUMANET FOUNDATION</h2>',
    '<ul>',
    ...team.map(
      (member) =>
        `<li id="${member.id}"><a href="/fondateurs#${member.id}"><strong>${esc(member.name)}</strong></a> — ${esc(member.role)}</li>`,
    ),
    '</ul>',
    '<p><a href="/fondateurs">Découvrir les fondateurs et l’équipe</a></p>',
    '</section>',
    '<section id="entities">',
    '<h2>Neuf entités, une vision commune</h2>',
    '<ul>',
    ...entities.map(entityLink),
    '</ul>',
    '<p><a href="/ecosysteme">Comprendre notre écosystème</a></p>',
    '</section>',
    '<section id="program">',
    `<h2>${esc(PROGRAM_NAME)}</h2>`,
    `<p>${esc(PROGRAM_DESCRIPTION)}</p>`,
    '<ul>',
    ...programCenters.map(
      (center) =>
        `<li><a href="/program#${center.id}"><strong>${esc(center.acronym)}</strong> — ${esc(center.name)}</a> : ${esc(center.description)} (${esc(center.formula)})</li>`,
    ),
    '</ul>',
    '<p><a href="/program">Découvrir le parcours PDHF en douze étapes</a></p>',
    '</section>',
    '<section id="projects">',
    '<h2>Des projets portés par les fondateurs</h2>',
    '<ul>',
    ...projects.map(
      (project) =>
        `<li><strong>${esc(project.name)}</strong> — ${esc(project.description)} Porté par <a href="/fondateurs#${project.ownerId}">${esc(project.owner)}</a>.</li>`,
    ),
    '</ul>',
    '</section>',
  ].join('\n')
}

function programBody() {
  return [
    '<h1>Programme PDHF — Apprendre, construire, entreprendre</h1>',
    `<p>${esc(PROGRAM_DESCRIPTION)}</p>`,
    '<h2>Deux centres, un même parcours</h2>',
    '<ul>',
    ...programCenters.map(
      (center) =>
        `<li id="${center.id}"><strong>${esc(center.name)} (${esc(center.acronym)})</strong> — ${esc(center.description)} Formule : ${esc(center.formula)}.</li>`,
    ),
    '</ul>',
    '<h2>Le parcours du participant en douze étapes</h2>',
    '<ol>',
    ...participantJourney.map(
      (step) => `<li><strong>${esc(step.title)}</strong> — ${esc(step.description)} (${esc(step.phase)})</li>`,
    ),
    '</ol>',
    '<p><a href="/#inscription">Rejoindre le PDHF</a> · <a href="/fondateurs">Les fondateurs</a> · <a href="/ecosysteme">L’écosystème</a></p>',
  ].join('\n')
}

function ecosystemBody() {
  const groups: { label: string; items: Entity[] }[] = [
    { label: 'Centre de Formation (CFHF)', items: entities.filter((entity) => entity.group === 'CFHF') },
    { label: 'Centre de Développement (CDHF)', items: entities.filter((entity) => entity.group === 'CDHF') },
    { label: 'Services transversaux', items: entities.filter((entity) => entity.group === 'Transversal') },
  ]
  return [
    '<h1>Un seul écosystème. Neuf entités reliées.</h1>',
    '<p>La plateforme HUMANET FOUNDATION est conçue autour d’un accès central et de portails spécialisés, pour accompagner un même parcours de formation et de projet. Le PDHF relie le CFHF (SAVE + LIFEBANK) et le CDHF (COPRO-HI + AW+ + SCI-DI + IDR).</p>',
    ...groups.flatMap(({ label, items }) => [
      `<h2>${esc(label)}</h2>`,
      '<ul>',
      ...items.map(entityLink),
      '</ul>',
    ]),
    '<h2>Un développement progressif</h2>',
    '<ol>',
    ...platformPhases.map((phase) => `<li><strong>${esc(phase.title)}</strong> — ${esc(phase.description)}</li>`),
    '</ol>',
    '<p><a href="/program">Découvrir le parcours PDHF</a></p>',
  ].join('\n')
}

function foundersBody() {
  return [
    '<h1>Les fondateurs et l’équipe de HUMANET FOUNDATION</h1>',
    '<p>Découvrez les personnes à l’origine de HUMANET FOUNDATION, de son programme PDHF et des projets portés par la fondation.</p>',
    '<ul>',
    ...team.map(
      (member) =>
        `<li id="${member.id}"><strong>${esc(member.name)}</strong> — ${esc(member.role)}${member.project ? ` Projet : ${esc(member.project)}.` : ''}</li>`,
    ),
    '</ul>',
    '<h2>Projets portés par les fondateurs</h2>',
    '<ul>',
    ...projects.map(
      (project) => `<li id="${project.id}"><strong>${esc(project.name)}</strong> — ${esc(project.description)} Porté par ${esc(project.owner)}.</li>`,
    ),
    '</ul>',
    '<p><a href="/program">Découvrir le programme PDHF</a> · <a href="/ecosysteme">Comprendre l’écosystème</a></p>',
  ].join('\n')
}

function entityBody(entity: Entity) {
  return [
    `<h1>${esc(entity.name)} — ${esc(entity.fullName)}</h1>`,
    `<p>${esc(entity.position)}. Entité de HUMANET FOUNDATION, groupe ${esc(entity.group === 'Transversal' ? 'Écosystème' : entity.group)}.</p>`,
    `<p>${esc(entity.description)} ${esc(entity.overview)}</p>`,
    '<h2>Fonctionnalités prévues</h2>',
    '<ul>',
    ...entity.capabilities.map((capability) => `<li>${esc(capability)}</li>`),
    '</ul>',
    `<h2>Son rôle dans l’écosystème</h2><p>${esc(entity.connection)}</p>`,
    `<p><a href="/ecosysteme">Comprendre les liens entre les entités</a> · <a href="/program">Découvrir le programme PDHF</a></p>`,
  ].join('\n')
}

function legalBody(title: string, summary: string) {
  return [
    `<h1>${esc(title)}</h1>`,
    `<p>${esc(summary)}</p>`,
    '<p><a href="/">Retour à HUMANET FOUNDATION</a></p>',
  ].join('\n')
}

export function listSeoRoutes(): RouteSeo[] {
  const routes: RouteSeo[] = []

  routes.push({
    path: '/',
    title: `${SITE_NAME} — Programme PDHF, formation et développement`,
    description:
      'HUMANET FOUNDATION réunit neuf entités (SAVE, LIFEBANK, COPRO-AI, AW+, SCI-DI, IDR, FRT, H + TRADE, HTEL) et le programme PDHF pour l’éducation, l’entrepreneuriat et le développement. Découvrez la mission, les fondateurs et les projets.',
    robots: INDEX_ROBOTS,
    changefreq: 'weekly',
    priority: 1,
    inSitemap: true,
    body: homeBody(),
    graph: [
      ...peopleNodes(),
      programNode(),
      entitiesItemList(),
      ...projectsNodes(),
    ],
  })

  routes.push({
    path: '/program',
    title: `Programme PDHF — CFHF, CDHF et parcours | ${SITE_NAME}`,
    description:
      'Découvrez le PDHF, Programme de Développement de la HUMANET FOUNDATION : le CFHF (SAVE + LIFEBANK), le CDHF (COPRO-HI + AW+ + SCI-DI + IDR), les douze étapes du parcours et l’inscription.',
    robots: INDEX_ROBOTS,
    changefreq: 'weekly',
    priority: 0.9,
    inSitemap: true,
    body: programBody(),
    graph: [
      programNode(),
      ...peopleNodes(),
      { ...breadcrumbNode([{ name: 'Accueil', path: '/' }, { name: 'Programme PDHF', path: '/program' }]) },
    ],
  })

  routes.push({
    path: '/ecosysteme',
    title: `Notre écosystème — Neuf entités reliées | ${SITE_NAME}`,
    description:
      'Découvrez l’architecture de HUMANET FOUNDATION : le CFHF (SAVE, LIFEBANK), le CDHF (COPRO-AI / COPRO-HI, AW+, SCI-DI, IDR) et les services transversaux FRT, H + TRADE et HTEL.',
    robots: INDEX_ROBOTS,
    changefreq: 'weekly',
    priority: 0.8,
    inSitemap: true,
    body: ecosystemBody(),
    graph: [
      entitiesItemList(),
      ...entities.map(entityNode),
      breadcrumbNode([{ name: 'Accueil', path: '/' }, { name: 'Écosystème', path: '/ecosysteme' }]),
    ],
  })

  routes.push({
    path: '/fondateurs',
    title: 'Fondateurs et équipe HUMANET — Mashussi Kouo Cham Africus',
    description:
      'Découvrez les fondateurs de HUMANET FOUNDATION : Mashussi Kouo Cham Africus, fondateur et initiateur du PDHF ; Tsafack Yves Jordan, cofondateur ; Evans Abah, directeur technique. Et les projets SUN-Pi et Tension Energy.',
    robots: INDEX_ROBOTS,
    changefreq: 'weekly',
    priority: 0.8,
    inSitemap: true,
    body: foundersBody(),
    graph: [
      ...peopleNodes(),
      ...projectsNodes(),
      participantsProfileNode(),
      breadcrumbNode([{ name: 'Accueil', path: '/' }, { name: 'Fondateurs et équipe', path: '/fondateurs' }]),
    ],
  })

  for (const entity of entities) {
    routes.push({
      path: `/entities/${entity.slug}`,
      title: `${entitySeoTitle(entity)} | ${SITE_NAME}`,
      description: `${entity.name} (${entity.fullName}) : ${entity.description} ${entity.overview}`,
      robots: INDEX_ROBOTS,
      changefreq: 'monthly',
      priority: 0.7,
      inSitemap: true,
      body: entityBody(entity),
      graph: [
        entityNode(entity),
        breadcrumbNode([
          { name: 'Accueil', path: '/' },
          { name: 'Écosystème', path: '/ecosysteme' },
          { name: entity.name, path: `/entities/${entity.slug}` },
        ]),
      ],
    })
  }

  routes.push({
    path: '/inscription',
    title: `Créer un compte et rejoindre le PDHF | ${SITE_NAME}`,
    description:
      'Créez un compte personnel HUMANET pour candidater au programme PDHF et suivre votre parcours.',
    robots: INDEX_ROBOTS,
    changefreq: 'monthly',
    priority: 0.5,
    inSitemap: true,
  })

  routes.push({
    path: '/conditions-utilisation',
    title: `Conditions d’utilisation | ${SITE_NAME}`,
    description: 'Conditions d’utilisation du site et de l’espace membre HUMANET FOUNDATION.',
    robots: INDEX_ROBOTS,
    changefreq: 'yearly',
    priority: 0.2,
    inSitemap: true,
    body: legalBody(
      'Conditions d’utilisation',
      'Conditions d’utilisation du site de HUMANET FOUNDATION et de l’espace membre : compte personnel, parrainage, candidature au programme PDHF.',
    ),
  })

  routes.push({
    path: '/politique-confidentialite',
    title: `Politique de confidentialité | ${SITE_NAME}`,
    description: 'Politique de confidentialité et traitement des données personnelles de HUMANET FOUNDATION.',
    robots: INDEX_ROBOTS,
    changefreq: 'yearly',
    priority: 0.2,
    inSitemap: true,
    body: legalBody(
      'Politique de confidentialité',
      'Politique de confidentialité de HUMANET FOUNDATION : données collectées, finalités, hébergement, accès et droits des personnes.',
    ),
  })

  routes.push({
    path: '/connexion',
    title: `Connexion | ${SITE_NAME}`,
    description: 'Connectez-vous à votre espace personnel HUMANET.',
    robots: NOINDEX_ROBOTS,
    inSitemap: false,
  })

  routes.push({
    path: '/espace-membre',
    title: `Espace membre | ${SITE_NAME}`,
    description: 'Consultez votre profil et votre candidature au programme PDHF.',
    robots: NOINDEX_ROBOTS,
    inSitemap: false,
  })

  routes.push({
    path: '/humanet-control',
    title: `Administration privée | ${SITE_NAME}`,
    description: 'Espace d’administration privé de HUMANET FOUNDATION.',
    robots: NOINDEX_ROBOTS,
    inSitemap: false,
  })

  return routes
}

function participantsProfileNode() {
  return {
    '@type': 'ProfilePage',
    '@id': `${SITE_URL}/fondateurs#page`,
    name: 'Fondateurs et équipe de HUMANET FOUNDATION',
    url: `${SITE_URL}/fondateurs`,
    isPartOf: { '@id': `${SITE_URL}/#website` },
    about: { '@id': `${SITE_URL}/#organization` },
    mainEntity: founders.map((member) => ({ '@type': 'Person', '@id': personId(member.id) })),
  }
}

export function normalizePath(pathname: string) {
  const clean = pathname.split('?')[0].split('#')[0].replace(/\/+$/, '')
  return clean === '' ? '/' : clean
}

export function findSeoRoute(pathname: string): RouteSeo | null {
  const path = normalizePath(pathname)
  return listSeoRoutes().find((route) => route.path === path) ?? null
}

function metaTag(attribute: 'name' | 'property', key: string, content: string) {
  return `<meta ${attribute}="${key}" content="${esc(content)}" />`
}

function jsonForHtml(value: unknown) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
}

export function renderSeoHead(route: RouteSeo): string {
  const canonical = absoluteUrl(route.path)
  const image = `${SITE_URL}${route.image ?? DEFAULT_OG_IMAGE}`
  const graphData = fullGraph(route.graph ?? [])
  return [
    `<title>${esc(route.title)}</title>`,
    metaTag('name', 'description', route.description),
    metaTag('name', 'robots', route.robots),
    metaTag('name', 'googlebot', route.robots),
    `<link rel="canonical" href="${esc(canonical)}" />`,
    metaTag('property', 'og:type', 'website'),
    metaTag('property', 'og:site_name', SITE_NAME),
    metaTag('property', 'og:locale', 'fr_FR'),
    metaTag('property', 'og:locale:alternate', 'en_US'),
    metaTag('property', 'og:title', route.title),
    metaTag('property', 'og:description', route.description),
    metaTag('property', 'og:url', canonical),
    metaTag('property', 'og:image', image),
    metaTag('property', 'og:image:alt', `${SITE_NAME} — ${SITE_SLOGAN}`),
    metaTag('name', 'twitter:card', 'summary_large_image'),
    metaTag('name', 'twitter:title', route.title),
    metaTag('name', 'twitter:description', route.description),
    metaTag('name', 'twitter:image', image),
    `<script type="application/ld+json">${jsonForHtml(graphData)}</script>`,
  ].join('\n    ')
}

const HEAD_START = '<!-- seo:head:start -->'
const HEAD_END = '<!-- seo:head:end -->'
const BODY_MARKER = '<!-- seo:body -->'

export function renderSeoDocument(template: string, route: RouteSeo): string {
  let html = template
  const start = html.indexOf(HEAD_START)
  const end = html.indexOf(HEAD_END)
  if (start !== -1 && end !== -1 && end > start) {
    html = `${html.slice(0, start + HEAD_START.length)}\n    ${renderSeoHead(route)}\n    ${html.slice(end)}`
  }
  return html.replace(BODY_MARKER, route.body ?? '')
}

export function robotsTxt(): string {
  const agents = [
    '*',
    'GPTBot',
    'OAI-SearchBot',
    'ChatGPT-User',
    'ClaudeBot',
    'Claude-SearchBot',
    'PerplexityBot',
    'Google-Extended',
    'Applebot-Extended',
    'CCBot',
    'meta-externalagent',
  ]
  return [
    ...agents.map((agent) => `User-agent: ${agent}`),
    'Allow: /',
    'Disallow: /humanet-control',
    'Disallow: /espace-membre',
    'Disallow: /api/',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ].join('\n')
}

export function sitemapXml(lastmod: string): string {
  const urls = listSeoRoutes()
    .filter((route) => route.inSitemap)
    .map((route) => {
      const lines = [
        '  <url>',
        `    <loc>${esc(absoluteUrl(route.path))}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
      ]
      if (route.changefreq) lines.push(`    <changefreq>${route.changefreq}</changefreq>`)
      if (route.priority !== undefined) lines.push(`    <priority>${route.priority.toFixed(1)}</priority>`)
      lines.push('  </url>')
      return lines.join('\n')
    })
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n')
}

export function llmsTxt(): string {
  const lines: string[] = []
  lines.push(`# ${SITE_NAME}`)
  lines.push('')
  lines.push(
    `> Fondation internationale qui harmonise les rapports entre l’humain, la nature et la technologie par l’éducation, l’entrepreneuriat, la recherche et le développement. Devise : « ${SITE_SLOGAN} ». Site officiel : ${SITE_URL}/`,
  )
  lines.push('')
  lines.push('## Présentation')
  lines.push('')
  lines.push(ORG_DESCRIPTION)
  lines.push('')
  lines.push('Mission : libérer le potentiel humain. Vision : un progrès qui respecte l’humain et la nature. Valeurs : excellence, innovation, collaboration et solidarité.')
  lines.push('')
  lines.push('## Fondateurs et équipe')
  lines.push('')
  for (const member of team) {
    lines.push(
      `- [${member.name}](${SITE_URL}/fondateurs#${member.id}) : ${member.role.replace(/\.$/, '')}${member.project ? ` Projet : ${member.project}.` : ''}`,
    )
  }
  lines.push('')
  lines.push(`Page dédiée : [Fondateurs et équipe](${SITE_URL}/fondateurs)`)
  lines.push('')
  lines.push(`## ${PROGRAM_NAME}`)
  lines.push('')
  lines.push(PROGRAM_DESCRIPTION)
  lines.push('')
  for (const center of programCenters) {
    lines.push(`- ${center.acronym} — ${center.name} : ${center.description} Formule : ${center.formula}.`)
  }
  lines.push('')
  lines.push(`Parcours détaillé : [Programme PDHF](${SITE_URL}/program)`)
  lines.push('')
  lines.push('## Les neuf entités')
  lines.push('')
  for (const entity of entities) {
    lines.push(`- [${entity.name}](${SITE_URL}/entities/${entity.slug}) : ${entity.fullName}. ${entity.description}`)
  }
  lines.push('')
  lines.push(`Vue d’ensemble : [Écosystème](${SITE_URL}/ecosysteme)`)
  lines.push('')
  lines.push('## Projets portés par les fondateurs')
  lines.push('')
  for (const project of projects) {
    lines.push(`- ${project.name} — ${project.description} Porté par ${project.owner}.`)
  }
  lines.push('')
  lines.push('## Pages principales')
  lines.push('')
  lines.push(`- [Accueil](${SITE_URL}/) : présentation de la fondation, des fondateurs, du PDHF et des projets.`)
  lines.push(`- [Programme PDHF](${SITE_URL}/program) : centres CFHF et CDHF et douze étapes du parcours.`)
  lines.push(`- [Écosystème](${SITE_URL}/ecosysteme) : rôles et liens des neuf entités.`)
  lines.push(`- [Fondateurs et équipe](${SITE_URL}/fondateurs) : Mashussi Kouo Cham Africus, Tsafack Yves Jordan, Evans Abah.`)
  lines.push(`- [Inscription](${SITE_URL}/inscription) : création de compte pour candidater au PDHF.`)
  lines.push('')
  lines.push('## Contact')
  lines.push('')
  lines.push(`- E-mail : ${CONTACT_EMAIL}`)
  lines.push('')
  return lines.join('\n')
}
