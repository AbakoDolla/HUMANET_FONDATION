export type PdhfGrade = {
  code: string
  name: string
  role: string
  remuneration: string
  example: string
  payment: string
  nextCondition?: string
}

export type PdhfLevel = {
  id: number
  name: string
  division: string
  grades: PdhfGrade[]
}

export const pdhfReference = {
  icBaseUsd: 1500,
  formula: 'iC = 1 500 $ (valeur unitaire de référence)',
  examples: [
    { rate: '2 % (iC) × n', value: '30 $ par inscription' },
    { rate: '3 % (iC) × n', value: '45 $ par inscription' },
    { rate: '5 % (iC) × n', value: '75 $ par inscription' },
    { rate: '30 % (iC) × N', value: '450 $ par inscription' },
  ],
  source: 'Plans de Rémunération MLM - HUMANET FOUNDATION (PDHF)',
} as const

const conditionToAssistant = 'SHADOW SAVER (n′) réfère ou parraine au moins 2 LBG.A pour passer au niveau LB.A1.'
const conditionToDirector = 'SHADOW SAVER (n′) réfère ou parraine au moins 2 LB.S2 pour passer au niveau LB.D1.'
const conditionToCopro = 'SHADOW SAVER (n′) réfère ou parraine au moins 2 LB.P2 ET paie la seconde tranche de l’inscription au PDHF (1 000 $ pour l’enregistrement de 4 projets) pour passer au niveau COPRO-HI.'
const conditionToFrt = 'SHADOW SAVER (n′) réfère ou parraine au moins 2 IDR pour passer au niveau FRT.'
const conditionToHTrade = 'SHADOW SAVER (n′) réfère ou parraine au moins 2 FRT ET paie la troisième tranche au PDHF (1 000 $) pour activer son compte H-TRADE.'

export const pdhfLevels: PdhfLevel[] = [
  {
    id: 1,
    name: 'Ambassadeurs LIFEBANK',
    division: 'SAVE / LIFEBANK',
    grades: [
      {
        code: 'LBB.A',
        name: 'LifeBank Bronze Ambassador',
        role: 'Ambassadeur de la SAVE. Condition d’accès : avoir déjà parrainé au moins 1 personne directement.',
        remuneration: 'LBB.A = 2 % (iC) × n',
        example: '30 $ par inscription sur une base iC = 1 500 $',
        payment: 'FRT 1 · chaque jour, par semaine',
      },
      {
        code: 'LBS.A',
        name: 'LifeBank Silver Ambassador',
        role: 'Ambassadeur de la SAVE. Condition d’accès : avoir parrainé au moins 1 personne directe qui a elle-même parrainé au moins 1 personne directement.',
        remuneration: 'LBS.A = 3 % (iC) × n ; le niveau LBB.A conserve 2 % (iC) × n',
        example: '45 $ par inscription pour LBS.A',
        payment: 'FRT 1 · chaque jour, par semaine',
      },
      {
        code: 'LBG.A',
        name: 'LifeBank Gold Ambassador',
        role: 'Ambassadeur de la SAVE. Condition d’accès : avoir parrainé au moins 1 personne directe qui a parrainé au moins 1 personne directe qui a elle-même parrainé au moins 1 personne directement.',
        remuneration: 'LBG.A = 5 % (iC) × n ; LBS.A 3 % et LBB.A 2 %',
        example: '75 $ par inscription pour LBG.A',
        payment: 'FRT 1 · chaque jour, par semaine',
        nextCondition: conditionToAssistant,
      },
    ],
  },
  {
    id: 2,
    name: 'Administration LIFEBANK',
    division: 'LIFEBANK',
    grades: [
      {
        code: 'LB.A1',
        name: 'LifeBank Assistant',
        role: 'Assiste les personnes dans leurs démarches au sein du PDHF (formation, achats en Chine, etc.). Transmet les informations de la chaîne de parrainage au LB.A2 et les informations des inscriptions au LB.S1.',
        remuneration: 'LB.A1 = 2 % (iC) × N ; sous LB.A1 : LBG.A 5 %, LBS.A 3 %, LBB.A 2 % (× n)',
        example: '30 $ par inscription sur une base iC = 1 500 $',
        payment: 'FRT 2 · chaque semaine, par mois',
      },
      {
        code: 'LB.A2',
        name: 'LifeBank Assistant Adjoint',
        role: 'Transfère aux LBB.A, LBS.A et LBG.A les tickets MindCoin des pourcentages du débit de la clé de financement associé (LBB.A = 2 %, LBS.A = 3 %, LBG.A = 5 %).',
        remuneration: 'LB.A2 = 2 % (iC) × N ; LB.A1 = 2 % (iC) × N',
        example: '30 $ par inscription sur une base iC = 1 500 $',
        payment: 'FRT 2 · chaque semaine, par mois',
      },
      {
        code: 'LB.S1',
        name: 'LifeBank Secrétaire',
        role: 'Fait la comptabilité des entrées durant la journée. Transmet la chaîne de parrainage au LB.S2 et les informations des inscriptions au LB.D1.',
        remuneration: 'LB.S1 = 2 % (iC) × N ; LB.A2 2 % et LB.A1 2 %',
        example: '30 $ par inscription sur une base iC = 1 500 $',
        payment: 'FRT 2 · chaque semaine, par mois',
      },
      {
        code: 'LB.S2',
        name: 'LifeBank Secrétaire Adjoint',
        role: 'Transfère aux LBB.A, LBS.A et LBG.A les reçus de décaissement contenant les informations du comptable FRT 1 journalier.',
        remuneration: 'LB.S2 = 2 % (iC) × N ; LB.S1 2 %, LB.A2 2 % et LB.A1 2 %',
        example: '30 $ par inscription sur une base iC = 1 500 $',
        payment: 'FRT 2 · chaque semaine, par mois',
        nextCondition: conditionToDirector,
      },
    ],
  },
  {
    id: 3,
    name: 'Direction LIFEBANK',
    division: 'LIFEBANK',
    grades: [
      {
        code: 'LB.D1',
        name: 'LifeBank Directeur',
        role: 'Fait la comptabilité des entrées durant la semaine. Transmet la chaîne de parrainage LifeBank au LB.D2, la comptabilité des inscriptions de la semaine au LB.P1 et la chaîne de parrainage du CDHF (COPRO-HI, AW+, SCI-DI, IDR) au LB.D2.',
        remuneration: 'LB.D1 = 3 % (iC) × N ; LB.S2 2 %, LB.S1 2 %, LB.A2 2 % et LB.A1 2 %',
        example: '45 $ par inscription pour LB.D1',
        payment: 'FRT 2 · chaque semaine, par mois',
      },
      {
        code: 'LB.D2',
        name: 'LifeBank Directeur Adjoint',
        role: 'Transfère aux LB.A1, LB.A2, LB.S1, LB.S2, LB.D1, LB.D2, LB.P1 et LB.P2 les tickets MindCoin (2 % × N pour LB.A1 à LB.S2, 3 % × N pour LB.D1 à LB.P2). Transfère aux COPRO-HI, AW+, SCI-DI et IDR les tickets MindCoin (2 % × N).',
        remuneration: 'LB.D2 = 3 % (iC) × N ; LB.D1 = 3 % (iC) × N',
        example: '45 $ par inscription pour LB.D2',
        payment: 'FRT 2 · chaque semaine, par mois',
      },
      {
        code: 'LB.P1',
        name: 'LifeBank Principal',
        role: 'Transfère la comptabilité des inscriptions de la semaine au COPRO-HI. Transfère la chaîne de parrainage du CDHF au LB.D1 et au LB.P2.',
        remuneration: 'LB.P1 = 3 % (iC) × N ; LB.D2 3 % et LB.D1 3 %',
        example: '45 $ par inscription pour LB.P1',
        payment: 'FRT 2 · chaque semaine, par mois',
      },
      {
        code: 'LB.P2',
        name: 'LifeBank Principal Adjoint',
        role: 'Transfère aux LB.A1 à LB.P2 les reçus de décaissement contenant les informations du comptable FRT 2 de la semaine. Transfère aux COPRO-HI, AW+, SCI-DI et IDR les reçus de décaissement du comptable FRT 3 mensuel.',
        remuneration: 'LB.P2 = 3 % (iC) × N ; LB.P1 3 %, LB.D2 3 % et LB.D1 3 %',
        example: '45 $ par inscription pour LB.P2',
        payment: 'FRT 2 · chaque semaine, par mois',
        nextCondition: conditionToCopro,
      },
    ],
  },
  {
    id: 4,
    name: 'Division CDHF',
    division: 'CDHF · COPRO-HI, AW+, SCI-DI, IDR',
    grades: [
      {
        code: 'COPRO-HI',
        name: 'Consciousness Programming',
        role: 'Transmet et dispense les formations (économie, développement personnel, entrepreneuriat, etc.) aux membres de la SAVE. Planifie les séances, enregistre et démarre les projets. Assure le bon fonctionnement de la LifeBank avec des réunions mensuelles en ligne.',
        remuneration: 'COPRO-HI = 2 % (iC) × N ; LB.P2 3 %, LB.P1 3 %, LB.D2 3 % et LB.D1 3 %',
        example: '30 $ par inscription pour COPRO-HI',
        payment: 'FRT 3 · chaque mois, par trimestre',
      },
      {
        code: 'AW+',
        name: 'Architecture World +',
        role: 'Développe le visuel architectural des projets grâce à l’IA. Forme et assiste les COPRO-HI sur la conception architecturale des projets avec l’IA.',
        remuneration: 'AW+ = 2 % (iC) × N ; COPRO-HI = 2 % (iC) × N',
        example: '30 $ par inscription pour AW+',
        payment: 'FRT 3 · chaque mois, par trimestre',
      },
      {
        code: 'SCI-DI',
        name: 'Science Dimensionnelle',
        role: 'Développe le mental par les séances de méditation, de visualisation, etc. Forme et assiste les COPRO-HI et AW+ sur le développement du mental.',
        remuneration: 'SCI-DI = 2 % (iC) × N ; AW+ 2 % et COPRO-HI 2 %',
        example: '30 $ par inscription pour SCI-DI',
        payment: 'FRT 3 · chaque mois, par trimestre',
      },
      {
        code: 'IDR',
        name: 'Institut de Développement Révolutionnaire',
        role: 'Forme et assiste les COPRO-HI, AW+ et SCI-DI sur le récapitulatif du développement d’un projet et le business plan. Publication des projets en phase opérationnelle.',
        remuneration: 'IDR = 2 % (iC) × N ; SCI-DI 2 %, AW+ 2 % et COPRO-HI 2 %',
        example: '30 $ par inscription pour IDR',
        payment: 'FRT 3 · chaque mois, par trimestre',
        nextCondition: conditionToFrt,
      },
    ],
  },
  {
    id: 5,
    name: 'Fraternité',
    division: 'FRT 1 à FRT 4',
    grades: [
      {
        code: 'FRT 1',
        name: 'Fraternité 1',
        role: 'Effectue les paiements des LBB.A, LBS.A et LBG.A, chaque jour par semaine.',
        remuneration: 'FRT 1 = 30 % de FRT 2 ; sous FRT 1 : IDR, SCI-DI, AW+, COPRO-HI à 2 % (iC) × N',
        example: 'La rémunération est indexée sur FRT 2 (30 %)',
        payment: 'Non précisé dans le document',
      },
      {
        code: 'FRT 2',
        name: 'Fraternité 2',
        role: 'Effectue les paiements des LB.A1, LB.A2, LB.S1, LB.S2, LB.D1, LB.D2, LB.P1 et LB.P2, chaque semaine par mois.',
        remuneration: 'FRT 2 = 30 % de FRT 3 ; FRT 1 = 30 % de FRT 2',
        example: 'La rémunération est indexée sur FRT 3 (30 %)',
        payment: 'Non précisé dans le document',
      },
      {
        code: 'FRT 3',
        name: 'Fraternité 3',
        role: 'Effectue les paiements des COPRO-HI, AW+, SCI-DI et IDR, chaque mois par trimestre.',
        remuneration: 'FRT 3 = 30 % de FRT 4 ; FRT 2 30 % de FRT 3 et FRT 1 30 % de FRT 2',
        example: 'La rémunération est indexée sur FRT 4 (30 %)',
        payment: 'FRT 4 · chaque trimestre, par an',
      },
      {
        code: 'FRT 4',
        name: 'Fraternité 4',
        role: 'Effectue les paiements des FRT 3, chaque trimestre par an.',
        remuneration: 'FRT 4 = 30 % de H-TRADE ; FRT 3 30 % de FRT 4, FRT 2 30 % de FRT 3 et FRT 1 30 % de FRT 2',
        example: 'La rémunération est indexée sur H-TRADE (30 %)',
        payment: 'H-TRADE · chaque année',
        nextCondition: conditionToHTrade,
      },
    ],
  },
  {
    id: 6,
    name: 'HUMANET TRADE',
    division: 'H-TRADE',
    grades: [
      {
        code: 'H-TRADE',
        name: 'Humanet Trade',
        role: 'Effectue les paiements des FRT 4, chaque année.',
        remuneration: 'H-TRADE = 30 % (iC) × N ; FRT 4 30 % de H-TRADE, puis FRT 3, FRT 2 et FRT 1 en cascade',
        example: '450 $ par inscription sur une base iC = 1 500 $',
        payment: 'Compte activé après les conditions FRT et la troisième tranche PDHF',
        nextCondition: 'Sommet du programme de rémunération.',
      },
    ],
  },
]

export const pdhfLexicon = [
  { term: 'PDHF', meaning: 'Programme de Développement de la HUMANET FOUNDATION.' },
  { term: 'SAVE', meaning: 'Secret Analytical Vision of Environnement.' },
  { term: 'n', meaning: 'Nouveau participant inscrit.' },
  { term: 'N', meaning: 'Nombre total de nouveaux participants inscrits par réseau.' },
  { term: 'n′', meaning: 'SHADOW SAVER : compte parrain en progression.' },
  { term: 'iC', meaning: 'Unité de référence MindCoin. Le document de rémunération retient iC = 1 500 $.' },
] as const

export type PdhfWorkRole = {
  code: string
  group: string
  title: string
  summary?: string
  missions: string[]
  transmission: string[]
}

export const pdhfWorkRoles: PdhfWorkRole[] = [
  {
    code: 'SAVER',
    group: 'SAVE',
    title: 'Nouveau (SAVER)',
    summary: 'Nouveau membre inscrit.',
    missions: ['Nouveau participant inscrit dans le réseau.'],
    transmission: [],
  },
  {
    code: 'LBB.A',
    group: 'SAVE',
    title: 'LifeBank Bronze Ambassador',
    summary: 'Parrainage direct niveau 1.',
    missions: ['Celui qui a déjà parrainé au moins 1 personne directement.'],
    transmission: [],
  },
  {
    code: 'LBS.A',
    group: 'SAVE',
    title: 'LifeBank Silver Ambassador',
    summary: 'Parrainage chaîne niveau 2.',
    missions: ['Celui qui a déjà parrainé au moins 1 personne directement qui a également parrainé 1 personne directement.'],
    transmission: [],
  },
  {
    code: 'LBG.A',
    group: 'SAVE',
    title: 'LifeBank Gold Ambassador',
    summary: 'Parrainage chaîne niveau 3.',
    missions: ['Celui qui a déjà parrainé au moins 1 personne directement qui a parrainé 1 personne directement qui a également parrainé 1 personne directement.'],
    transmission: [],
  },
  {
    code: 'LB.A1',
    group: 'LIFEBANK',
    title: 'LifeBank Assistant',
    summary: 'Assiste démarches et formations.',
    missions: ['Assister les personnes lors des démarches au sein du PDHF (formation, achats en Chine, etc.).'],
    transmission: [
      'Transmettre les informations de la chaîne de parrainage au LB.A2.',
      'Transmettre les informations des inscriptions au LB.S1.',
    ],
  },
  {
    code: 'LB.A2',
    group: 'LIFEBANK',
    title: 'LifeBank Assistant Adjoint',
    summary: 'Transfère tickets MindCoin (2 %, 3 %, 5 %).',
    missions: ['Transférer aux LBB.A, LBS.A et LBG.A les tickets MindCoin des pourcentages du débit de la clé de financement associé (LBB.A = 2 %, LBS.A = 3 %, LBG.A = 5 %).'],
    transmission: [],
  },
  {
    code: 'LB.S1',
    group: 'LIFEBANK',
    title: 'LifeBank Secrétaire',
    summary: 'Comptabilité quotidienne des entrées.',
    missions: ['Faire la comptabilité des entrées durant la journée.'],
    transmission: [
      'Transmettre les informations de la chaîne de parrainage au LB.S2.',
      'Transmettre les informations des inscriptions au LB.D1.',
    ],
  },
  {
    code: 'LB.S2',
    group: 'LIFEBANK',
    title: 'LifeBank Secrétaire Adjoint',
    summary: 'Transfère reçus journaliers FRT 1.',
    missions: ['Transférer aux LBB.A, LBS.A et LBG.A les reçus de décaissement contenant les informations du comptable FRT 1 journalier.'],
    transmission: [],
  },
  {
    code: 'LB.D1',
    group: 'LIFEBANK',
    title: 'LifeBank Directeur',
    summary: 'Comptabilité hebdomadaire des entrées.',
    missions: ['Faire la comptabilité des entrées durant la semaine.'],
    transmission: [
      'Transmettre les informations de la chaîne de parrainage de la LifeBank au LB.D2.',
      'Transmettre les informations de la comptabilité des inscriptions de la semaine au LB.P1.',
      'Transférer les informations de la chaîne de parrainage du CDHF (COPRO-HI, AW+, SCI-DI, IDR) au LB.D2.',
    ],
  },
  {
    code: 'LB.D2',
    group: 'LIFEBANK',
    title: 'LifeBank Directeur Adjoint',
    summary: 'Tickets MindCoin LifeBank et CDHF.',
    missions: [
      'Transférer aux LB.A1, LB.A2, LB.S1, LB.S2, LB.D1, LB.D2, LB.P1, LB.P2 les tickets MindCoin (LB.A1 = LB.A2 = LB.S1 = LB.S2 = 2 % × N ; LB.D1 = LB.D2 = LB.P1 = LB.P2 = 3 % × N).',
      'Transférer aux COPRO-HI, AW+, SCI-DI et IDR les tickets MindCoin (2 % × N chacun).',
    ],
    transmission: [],
  },
  {
    code: 'LB.P1',
    group: 'LIFEBANK',
    title: 'LifeBank Principal',
    summary: 'Liaison comptabilité vers COPRO-HI.',
    missions: [
      'Transférer les informations de la comptabilité des inscriptions de la semaine au COPRO-HI.',
      'Transférer les informations de la chaîne de parrainage du CDHF au LB.D1.',
      'Transférer les informations de la chaîne de parrainage du CDHF au LB.P2.',
    ],
    transmission: [],
  },
  {
    code: 'LB.P2',
    group: 'LIFEBANK',
    title: 'LifeBank Principal Adjoint',
    summary: 'Reçus FRT 2 et FRT 3.',
    missions: [
      'Transférer aux LB.A1 à LB.P2 les reçus de décaissement contenant les informations du comptable FRT 2 de la semaine.',
      'Transférer aux COPRO-HI, AW+, SCI-DI et IDR les reçus de décaissement contenant les informations du comptable FRT 3 mensuel.',
    ],
    transmission: [],
  },
  {
    code: 'COPRO-HI',
    group: 'CDHF',
    title: 'Consciousness Programming',
    summary: 'Formations économie et entrepreneuriat.',
    missions: [
      'Transmettre et dispenser les formations (économie, développement personnel, entrepreneuriat, etc.) aux membres de la SAVE (SAVER, LBB.A, LBS.A, LBG.A).',
      'Planifier les séances de formation des membres de la SAVE et les motiver.',
      'Enregistrer et démarrer le développement des projets.',
      'Assurer le bon fonctionnement de la LifeBank en planifiant les activités et en tenant des réunions mensuelles en ligne.',
    ],
    transmission: [],
  },
  {
    code: 'AW+',
    group: 'CDHF',
    title: 'Architecture World +',
    summary: 'Architecture visuelle via IA.',
    missions: [
      'Développer le visuel architectural des projets grâce à l’IA.',
      'Former et assister les COPRO-HI sur la conception architecturale des projets grâce à l’IA.',
    ],
    transmission: [],
  },
  {
    code: 'SCI-DI',
    group: 'CDHF',
    title: 'Science Dimensionnelle',
    summary: 'Développement mental et visualisation.',
    missions: [
      'Développer le mental pour mieux implémenter les projets par des séances de méditation, de visualisation, etc.',
      'Former et assister les COPRO-HI et AW+ sur le développement du mental.',
    ],
    transmission: [],
  },
  {
    code: 'IDR',
    group: 'CDHF',
    title: 'Institut de Développement Révolutionnaire',
    summary: 'Business plan et publication.',
    missions: [
      'Former et assister les COPRO-HI, AW+ et SCI-DI sur le récapitulatif du développement d’un projet et le business plan.',
      'Publication des projets en phase opérationnelle.',
    ],
    transmission: [],
  },
  {
    code: 'FRT 1',
    group: 'FRT',
    title: 'Fraternité 1',
    missions: ['Effectuer les paiements des LBB.A, LBS.A et LBG.A, chaque jour par semaine.'],
    transmission: [],
  },
  {
    code: 'FRT 2',
    group: 'FRT',
    title: 'Fraternité 2',
    missions: ['Effectuer les paiements des LB.A1, LB.A2, LB.S1, LB.S2, LB.D1, LB.D2, LB.P1 et LB.P2, chaque semaine par mois.'],
    transmission: [],
  },
  {
    code: 'FRT 3',
    group: 'FRT',
    title: 'Fraternité 3',
    missions: ['Effectuer les paiements des COPRO-HI, AW+, SCI-DI et IDR, chaque mois par trimestre.'],
    transmission: [],
  },
  {
    code: 'FRT 4',
    group: 'FRT',
    title: 'Fraternité 4',
    missions: ['Effectuer les paiements des FRT 3, chaque trimestre par an.'],
    transmission: [],
  },
  {
    code: 'H-TRADE',
    group: 'H-TRADE',
    title: 'Humanet Trade',
    missions: ['Effectuer les paiements des FRT 4, chaque année.'],
    transmission: [],
  },
]

export const pdhfProgressionConditions = [
  { from: 'LBG.A', to: 'LB.A1', condition: conditionToAssistant },
  { from: 'LB.S2', to: 'LB.D1', condition: conditionToDirector },
  { from: 'LB.P2', to: 'COPRO-HI', condition: conditionToCopro },
  { from: 'IDR', to: 'FRT', condition: conditionToFrt },
  { from: 'FRT', to: 'H-TRADE', condition: conditionToHTrade },
] as const

export const pdhfWorkPathSource = 'Chemin de Travail au sein du PDHF — Organisation, rôles et chaîne de transmission'

export const pdhfPresentationSource = 'Chemin de Travail au sein du PDHF — Architecture opérationnelle, flux MindCoin et organigrammes de gouvernance'

export const pdhfArchitecture = [
  { n: 1, title: 'La SAVE', text: 'Base des ambassadeurs.' },
  { n: 2, title: 'LifeBank', text: 'Gestion et comptabilité.' },
  { n: 3, title: 'Pôles CDHF', text: 'Formation et stratégie IA.' },
  { n: 4, title: 'FRT & H-TRADE', text: 'Paiements périodiques.' },
] as const

export const pdhfPresentationGroups = [
  {
    id: 'save',
    eyebrow: 'La SAVE',
    title: 'La SAVE : Paliers ambassadeurs',
    cards: [
      { code: 'SAVER', label: 'SAVER', text: 'Nouveau membre inscrit.' },
      { code: 'LBB.A', label: 'LBB.A (Bronze)', text: 'Parrainage direct niveau 1.' },
      { code: 'LBS.A', label: 'LBS.A (Silver)', text: 'Parrainage chaîne niveau 2.' },
      { code: 'LBG.A', label: 'LBG.A (Gold)', text: 'Parrainage chaîne niveau 3.' },
    ],
  },
  {
    id: 'lifebank-assistants',
    eyebrow: 'LifeBank',
    title: 'LifeBank : Assistants & Secrétariat',
    cards: [
      { code: 'LB.A1', label: 'LB.A1 (Assistant)', text: 'Assiste démarches et formations.' },
      { code: 'LB.A2', label: 'LB.A2 (Assistant Adjoint)', text: 'Transfère tickets MindCoin (2 %, 3 %, 5 %).' },
      { code: 'LB.S1', label: 'LB.S1 (Secrétaire)', text: 'Comptabilité quotidienne des entrées.' },
      { code: 'LB.S2', label: 'LB.S2 (Secrétaire Adjoint)', text: 'Transfère reçus journaliers FRT 1.' },
    ],
  },
  {
    id: 'lifebank-direction',
    eyebrow: 'LifeBank',
    title: 'LifeBank : Direction & Principal',
    cards: [
      { code: 'LB.D1', label: 'LB.D1 (Directeur)', text: 'Comptabilité hebdomadaire des entrées.' },
      { code: 'LB.D2', label: 'LB.D2 (Directeur Adjoint)', text: 'Tickets MindCoin LifeBank et CDHF.' },
      { code: 'LB.P1', label: 'LB.P1 (Principal)', text: 'Liaison comptabilité vers COPRO-HI.' },
      { code: 'LB.P2', label: 'LB.P2 (Principal Adjoint)', text: 'Reçus FRT 2 et FRT 3.' },
    ],
  },
  {
    id: 'cdhf',
    eyebrow: 'Pôles CDHF',
    title: 'Pôles CDHF : Formation & Stratégie',
    cards: [
      { code: 'COPRO-HI', label: 'COPRO-HI', text: 'Formations économie et entrepreneuriat.' },
      { code: 'AW+', label: 'AW+', text: 'Architecture visuelle via IA.' },
      { code: 'SCI-DI', label: 'SCI-DI', text: 'Développement mental et visualisation.' },
      { code: 'IDR', label: 'IDR', text: 'Business plan et publication.' },
    ],
  },
] as const

export const pdhfPaymentCircuit = {
  stack: [
    'H-TRADE',
    'FRT 4',
    'FRT 3',
    'FRT 2',
    'FRT 1',
    'IDR',
    'SCI-DI',
    'AW+',
    'COPRO-HI',
    'LB.P',
    'LB.D',
    'LB.S',
    'LB.A',
    'LBG.A',
    'LBS.A',
    'LBB.A',
    'SAVE',
  ],
  payers: [
    { entity: 'FRT 1', label: 'Finance (Journalier)', beneficiaries: 'LBG.A, LBS.A, LBB.A' },
    { entity: 'FRT 2', label: 'Finance (Hebdo)', beneficiaries: 'LB.P, LB.D, LB.S, LB.A' },
    { entity: 'FRT 3', label: 'Finance (Mensuel)', beneficiaries: 'IDR, SCI-DI, AW+, COPRO-HI' },
  ],
  cycle: 'Boucle H-TRADE → FRT 4. La base SAVE remonte vers H-TRADE. H-TRADE alimente FRT 4 à FRT 1.',
} as const

export const pdhfTransmissionChain = [
  'H-TRADE',
  'FRT 4',
  'FRT 3',
  'FRT 2',
  'FRT 1',
  'IDR',
  'SCI-DI',
  'AW+',
  'COPRO-HI',
  'LB.P1',
  'LB.D1',
  'LB.S1',
  'LB.A1',
  'SAVE',
] as const

export const pdhfTransmissionRelays = [
  {
    role: 'LB.S2 / LB.A2',
    items: ['→ LBB.A (2 %)', '→ LBS.A (3 %)', '→ LBG.A (5 %)'],
  },
  {
    role: 'LB.P2 / LB.D2',
    items: ['→ LB.P2 → LB.S2', '→ LB.P1 → LB.S1', '→ LB.D2 → LB.A2', '→ LB.D1 → LB.A1'],
  },
] as const

export const pdhfMindcoinRates = [
  { label: 'Ambassadeurs (LBG.A)', rate: '5 %', width: 100 },
  { label: 'Ambassadeurs (LBS.A)', rate: '3 %', width: 60 },
  { label: 'LB.D1/D2 & LB.P1/P2', rate: '3 % (× N)', width: 60 },
  { label: 'LBB.A / LB.A / LB.S', rate: '2 % (× N)', width: 40 },
  { label: 'Pôles CDHF (4 pôles)', rate: '2 % × N', width: 40 },
] as const

export const pdhfPaymentCalendar = [
  { entity: 'FRT 1', beneficiaries: 'LBB.A, LBS.A, LBG.A', frequency: 'Chaque jour / semaine' },
  { entity: 'FRT 2', beneficiaries: 'Équipe LifeBank (8 rôles)', frequency: 'Chaque semaine / mois' },
  { entity: 'FRT 3', beneficiaries: 'COPRO-HI, AW+, SCI-DI, IDR', frequency: 'Chaque mois / trimestre' },
  { entity: 'FRT 4', beneficiaries: 'Comptes FRT 3', frequency: 'Chaque trimestre / an' },
  { entity: 'H-TRADE', beneficiaries: 'Comptes FRT 4', frequency: 'Chaque an / an' },
] as const

export const pdhfGovernance = [
  'Séparation claire entre comptabilité et décaissement.',
  'Remontée structurée des données via LifeBank.',
  'Boucle financière continue vers H-TRADE.',
] as const
