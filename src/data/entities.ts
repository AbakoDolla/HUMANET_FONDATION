export type EntityGroup = 'CFHF' | 'CDHF' | 'Transversal'

export interface Entity {
  slug: string
  name: string
  fullName: string
  description: string
  position: string
  overview: string
  capabilities: string[]
  connection: string
  group: EntityGroup
  logo: string | null
  accent: string
  note?: string
}

export const entities: Entity[] = [
  {
    slug: 'save',
    name: 'SAVE',
    fullName: 'Secret Analytical Vision of Environment',
    description: 'Formation théorique et vision entrepreneuriale.',
    position: 'Première étape du CFHF',
    overview:
      'SAVE accompagne le développement d’une vision entrepreneuriale par la formation théorique, les exercices et les tests d’aptitudes.',
    capabilities: [
      'Formations en économie, développement personnel et entrepreneuriat',
      'Cours, ressources pédagogiques et exercices pratiques',
      'Tests d’aptitudes, évaluations et suivi de progression',
    ],
    connection:
      'SAVE constitue la première étape du centre de formation CFHF, aux côtés de LIFEBANK.',
    group: 'CFHF',
    logo: '/assets/logos/save.png',
    accent: 'blue',
    note:
      'Les critères de validation et les éventuels avantages financiers doivent être définis par les responsables du programme.',
  },
  {
    slug: 'lifebank',
    name: 'LIFEBANK',
    fullName: 'Banque de l’écosystème HUMANET',
    description: 'Gestion financière interne et initiation financière.',
    position: 'Deuxième étape du CFHF',
    overview:
      'LIFEBANK est le socle financier interne envisagé pour l’écosystème et participe à l’initiation des membres à la gestion financière.',
    capabilities: [
      'Consultation des comptes et de l’historique des opérations autorisées',
      'Présentation de MINDCOIN (iC), unité mentionnée dans le projet',
      'Gestion des accès, des grades et des notifications financières',
    ],
    connection:
      'LIFEBANK fait partie du CFHF et doit constituer le socle financier auquel H · TRADE est relié.',
    group: 'CFHF',
    logo: '/assets/logos/lifebank.png',
    accent: 'red',
    note:
      'La nature juridique de MINDCOIN, les conditions d’utilisation et les autorisations financières doivent être validées avant toute mise en service.',
  },
  {
    slug: 'copro-ai',
    name: 'COPRO-AI',
    fullName: 'Coordination et programmation assistées par IA',
    description: 'Coordination, planification et accompagnement des projets.',
    position: 'Première entité opérationnelle du CDHF',
    overview:
      'COPRO-AI désigne l’interface technologique de coordination des projets ; COPRO-HI en représente la dimension humaine d’accompagnement au sein du PDHF.',
    capabilities: [
      'Enregistrement et planification des projets',
      'Accompagnement humain COPRO-HI et suivi des étapes',
      'Assistance par intelligence artificielle envisagée pour l’organisation et les rapports',
    ],
    connection:
      'Les informations autorisées d’un projet pourront être transmises aux autres entités concernées, notamment AW+, SCI-DI et H · TRADE.',
    group: 'CDHF',
    logo: '/assets/logos/copro-ai.png',
    accent: 'violet',
  },
  {
    slug: 'aw-plus',
    name: 'AW+',
    fullName: 'Architecture World Plus',
    description: 'Conception architecturale et visuelle des projets.',
    position: 'Entité de conception du CDHF',
    overview:
      'AW+ a pour vocation de transformer les idées et les projets en représentations architecturales et visuelles.',
    capabilities: [
      'Enregistrement et suivi des demandes de conception',
      'Plans architecturaux, études techniques et représentations visuelles',
      'Versions Classic 1, Beta 2, Ultra 3 et Black 4 à définir par l’administration',
    ],
    connection:
      'AW+ intervient dans le développement des projets du CDHF et doit être reliée au suivi financier H · TRADE.',
    group: 'CDHF',
    logo: '/assets/logos/aw-plus.png',
    accent: 'gold',
  },
  {
    slug: 'sci-di',
    name: 'SCI-DI',
    fullName: 'Science dimensionnelle',
    description: 'Formation et recherche en science dimensionnelle.',
    position: 'Entité scientifique et pédagogique du CDHF',
    overview:
      'SCI-DI propose un espace d’apprentissage et de recherche autour de la science dimensionnelle développée par le Centre de Recherche de la HUMANET FOUNDATION.',
    capabilities: [
      'Bibliothèque, cours et documents de recherche',
      'Exercices d’application et évaluations',
      'Suivi pédagogique et rapports de progression',
    ],
    connection:
      'SCI-DI contribue au parcours scientifique du CDHF et à l’application des connaissances aux projets.',
    group: 'CDHF',
    logo: '/assets/logos/sci-di.png',
    accent: 'cyan',
  },
  {
    slug: 'idr',
    name: 'IDR',
    fullName: 'Institut de Développement Révolutionnaire',
    description: 'Structuration et finalisation des projets et entreprises.',
    position: 'Phase de finalisation du CDHF',
    overview:
      'L’IDR accompagne la finalisation des parcours et la présentation des projets ou entreprises ayant satisfait aux exigences du programme.',
    capabilities: [
      'Vérification du parcours et attestations envisagées',
      'Affiliation et présentation des entreprises',
      'Mise en relation et suivi après le programme',
    ],
    connection:
      'L’IDR intervient à la sortie du PDHF et participe à la structuration des projets avant leur développement.',
    group: 'CDHF',
    logo: '/assets/logos/idr.png',
    accent: 'navy',
  },
  {
    slug: 'frt',
    name: 'FRT',
    fullName: 'Fraternité',
    description: 'Communauté, fraternité et partenariats.',
    position: 'Entité de cohésion et de partenariat',
    overview:
      'La FRT rassemble les membres, les entreprises et les institutions afin de favoriser les relations et les collaborations au sein de l’écosystème.',
    capabilities: [
      'Annuaire et espaces communautaires envisagés',
      'Propositions et suivi de partenariats',
      'Forums, rencontres et publications officielles',
    ],
    connection:
      'La FRT intervient de manière transversale pour renforcer la fraternité et développer les partenariats.',
    group: 'Transversal',
    logo: '/assets/logos/frt.png',
    accent: 'green',
  },
  {
    slug: 'h-trade',
    name: 'H+ TRADE',
    fullName: 'H · TRADE — suivi financier des activités',
    description: 'Suivi financier des activités et des projets.',
    position: 'Relais financier associé à LIFEBANK',
    overview:
      'H · TRADE est le portail financier envisagé pour le suivi des comptes et des activités, notamment pendant le développement des projets au CDHF.',
    capabilities: [
      'Consultation des comptes, soldes et historiques autorisés',
      'Suivi des débits et rapports financiers',
      'Outils avancés d’investissement envisagés progressivement',
    ],
    connection:
      'H · TRADE doit être relié à LIFEBANK et aux activités autorisées des autres entités.',
    group: 'Transversal',
    logo: '/assets/logos/h-trade.png',
    accent: 'orange',
    note:
      'Le cahier des charges utilise « H · TRADE » et le logo fourni « H+ TRADE ». Les fonctions de trading et d’investissement nécessitent une validation réglementaire avant activation.',
  },
  {
    slug: 'htel',
    name: 'HTEL',
    fullName: 'H-Télécom',
    description: 'Services de télécommunication destinés aux membres autorisés.',
    position: 'Service de télécommunication intégré',
    overview:
      'HTEL est le service de télécommunication prévu pour les membres autorisés de l’écosystème HUMANET.',
    capabilities: [
      'Demande et gestion envisagées des cartes SIM HUMANET',
      'Suivi des services et des niveaux de génération +H1G à +H9G',
      'Assistance et consultation du compte H',
    ],
    connection:
      'HTEL doit être relié à l’espace membre central et au compte H suivi par H · TRADE.',
    group: 'Transversal',
    logo: null,
    accent: 'blue',
    note:
      'Le logo officiel HTEL reste à fournir. La mise en service des cartes SIM nécessite un partenariat avec un opérateur télécom agréé.',
  },
]

export function getEntityBySlug(slug: string): Entity {
  const entity = entities.find((item) => item.slug === slug)
  if (!entity) throw new Error(`Entité inconnue dans la configuration : ${slug}`)
  return entity
}
