export const programCenters = [
  {
    id: 'cfhf',
    acronym: 'CFHF',
    name: 'Centre de Formation de la HUMANET FOUNDATION',
    formula: 'CFHF = SAVE + LIFEBANK',
    description:
      'Une première étape consacrée à la formation théorique et à l’initiation à la gestion financière.',
    entities: ['save', 'lifebank'],
  },
  {
    id: 'cdhf',
    acronym: 'CDHF',
    name: 'Centre de Développement de la HUMANET FOUNDATION',
    formula: 'CDHF = COPRO-HI + AW+ + SCI-DI + IDR',
    description:
      'Une phase de développement pratique pour accompagner la conception, la structuration et la finalisation des projets.',
    entities: ['copro-ai', 'aw-plus', 'sci-di', 'idr'],
  },
] as const

export const participantJourney = [
  {
    title: 'Découvrir la fondation',
    description: 'Comprendre la vision, les entités et les objectifs de l’écosystème.',
    phase: 'Orientation',
  },
  {
    title: 'S’inscrire au PDHF',
    description: 'Déposer sa candidature depuis son espace personnel lorsque les inscriptions sont ouvertes.',
    phase: 'Orientation',
  },
  {
    title: 'Intégrer le CFHF',
    description: 'Rejoindre le Centre de Formation de la HUMANET FOUNDATION.',
    phase: 'CFHF',
  },
  {
    title: 'Se former avec SAVE',
    description: 'Suivre la formation théorique et développer sa vision entrepreneuriale.',
    phase: 'CFHF',
    entity: 'save',
  },
  {
    title: 'Découvrir la gestion financière avec LIFEBANK',
    description: 'S’initier à la gestion financière au sein de l’écosystème.',
    phase: 'CFHF',
    entity: 'lifebank',
  },
  {
    title: 'Passer au CDHF',
    description: 'Accéder au centre de développement après validation des étapes précédentes.',
    phase: 'CDHF',
  },
  {
    title: 'Planifier son projet avec COPRO-HI',
    description: 'Enregistrer et organiser son projet avec l’accompagnement humain COPRO-HI.',
    phase: 'CDHF',
    entity: 'copro-ai',
  },
  {
    title: 'Concevoir avec AW+',
    description: 'Donner une forme architecturale et visuelle à son projet.',
    phase: 'CDHF',
    entity: 'aw-plus',
  },
  {
    title: 'Appliquer les sciences avec SCI-DI',
    description: 'Approfondir la science dimensionnelle et ses applications.',
    phase: 'CDHF',
    entity: 'sci-di',
  },
  {
    title: 'Finaliser son projet avec l’IDR',
    description: 'Structurer et finaliser son projet ou son entreprise.',
    phase: 'CDHF',
    entity: 'idr',
  },
  {
    title: 'Rejoindre la FRT',
    description: 'Développer les relations et les partenariats au sein de la fraternité.',
    phase: 'Écosystème',
    entity: 'frt',
  },
  {
    title: 'Suivre son projet avec H · TRADE',
    description: 'Consulter le suivi financier associé au projet après mise en service des fonctions autorisées.',
    phase: 'Écosystème',
    entity: 'h-trade',
  },
] as const
