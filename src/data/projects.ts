type ProjectImage = {
  src: string
  title: string
  alt: string
  kind: 'Illustration de présentation' | 'Plan indicatif'
  width: number
  height: number
  contain?: boolean
}

type Project = {
  id: string
  name: string
  logo: string
  logoWidth: number
  logoHeight: number
  cover: string
  coverAlt: string
  coverWidth: number
  coverHeight: number
  description: string
  details: string
  owner: string
  ownerId: string
  images: ProjectImage[]
}

export const projects: Project[] = [
  {
    id: 'sun-pi',
    name: 'SUN-Pi',
    logo: '/assets/projects/sun-pi-logo.jpg',
    logoWidth: 1280,
    logoHeight: 698,
    cover: '/assets/projects/sun-pi-entree.jpg',
    coverAlt: 'Illustration de l’entrée de SUN-Pi et de pyramides solaires',
    coverWidth: 1280,
    coverHeight: 853,
    description:
      'Un projet porté par Mashussi Kouo Cham Africus, présenté autour de l’énergie solaire et de la recherche.',
    details:
      'Les documents fournis évoquent des pyramides solaires, du stockage de l’énergie et des espaces de recherche et d’accueil.',
    owner: 'Mashussi Kouo Cham Africus',
    ownerId: 'mashussi-kouo-cham-africus',
    images: [
      {
        src: '/assets/projects/sun-pi-ensemble.jpg',
        title: 'Vue d’ensemble',
        alt: 'Illustration d’ensemble du complexe solaire imaginé pour SUN-Pi',
        kind: 'Illustration de présentation',
        width: 1280,
        height: 853,
      },
      {
        src: '/assets/projects/sun-pi-accueil.jpg',
        title: 'Espace d’accueil',
        alt: 'Illustration d’un espace d’accueil aux couleurs de SUN-Pi',
        kind: 'Illustration de présentation',
        width: 1280,
        height: 853,
      },
      {
        src: '/assets/projects/sun-pi-plan-site.jpg',
        title: 'Plan du site',
        alt: 'Plan indicatif des pyramides solaires et des espaces du site SUN-Pi',
        kind: 'Plan indicatif',
        width: 1264,
        height: 843,
      },
      {
        src: '/assets/projects/sun-pi-plan-fondations.jpg',
        title: 'Fondations et réseaux',
        alt: 'Plan indicatif des fondations et des réseaux souterrains de SUN-Pi',
        kind: 'Plan indicatif',
        width: 1264,
        height: 843,
      },
      {
        src: '/assets/projects/sun-pi-plan-masse.jpg',
        title: 'Plan de masse',
        alt: 'Plan de masse indicatif de SUN-Pi et de ses infrastructures',
        kind: 'Plan indicatif',
        width: 1264,
        height: 843,
      },
      {
        src: '/assets/projects/sun-pi-plan-coupe.jpg',
        title: 'Plan de coupe',
        alt: 'Plan de coupe indicatif des bâtiments et des pyramides de SUN-Pi',
        kind: 'Plan indicatif',
        width: 1264,
        height: 843,
      },
    ],
  },
  {
    id: 'tension-energy',
    name: 'Tension Energy',
    logo: '/assets/projects/tension-energy-logo.jpg',
    logoWidth: 1280,
    logoHeight: 1280,
    cover: '/assets/projects/tension-energy-batiment.jpg',
    coverAlt: 'Illustration d’un bâtiment Tension Energy équipé de panneaux solaires',
    coverWidth: 1080,
    coverHeight: 986,
    description:
      'Un projet sous la responsabilité de Tsafack Yves Jordan, présenté autour de l’énergie solaire et de solutions énergétiques durables.',
    details:
      'Les documents fournis rassemblent des vues d’espaces techniques et plusieurs plans de bâtiment.',
    owner: 'Tsafack Yves Jordan',
    ownerId: 'tsafack-yves-jordan',
    images: [
      {
        src: '/assets/projects/tension-energy-arriere.jpg',
        title: 'Vue arrière du bâtiment',
        alt: 'Illustration de la vue arrière du bâtiment Tension Energy',
        kind: 'Illustration de présentation',
        width: 1080,
        height: 720,
      },
      {
        src: '/assets/projects/tension-energy-entrepot.jpg',
        title: 'Espace de stockage',
        alt: 'Illustration d’un espace de stockage de matériel solaire Tension Energy',
        kind: 'Illustration de présentation',
        width: 1080,
        height: 720,
      },
      {
        src: '/assets/projects/tension-energy-technique.jpg',
        title: 'Espace technique',
        alt: 'Illustration d’un espace technique avec batteries et équipements électriques',
        kind: 'Illustration de présentation',
        width: 1080,
        height: 720,
      },
      {
        src: '/assets/projects/tension-energy-installation.jpg',
        title: 'Installation solaire',
        alt: 'Illustration d’une installation de panneaux solaires',
        kind: 'Illustration de présentation',
        width: 1080,
        height: 720,
      },
      {
        src: '/assets/projects/tension-energy-tenue.jpg',
        title: 'Tenue de travail',
        alt: 'Illustration d’une tenue de travail aux couleurs de Tension Energy',
        kind: 'Illustration de présentation',
        width: 720,
        height: 1080,
        contain: true,
      },
      {
        src: '/assets/projects/tension-energy-coupe.jpg',
        title: 'Coupe du bâtiment',
        alt: 'Plan de coupe indicatif du bâtiment Tension Energy',
        kind: 'Plan indicatif',
        width: 1080,
        height: 720,
      },
      {
        src: '/assets/projects/tension-energy-niveaux.jpg',
        title: 'Plan des niveaux',
        alt: 'Plans indicatifs des différents niveaux du bâtiment Tension Energy',
        kind: 'Plan indicatif',
        width: 1080,
        height: 720,
      },
      {
        src: '/assets/projects/tension-energy-fondations.jpg',
        title: 'Plan des fondations',
        alt: 'Plan indicatif des fondations du bâtiment Tension Energy',
        kind: 'Plan indicatif',
        width: 1080,
        height: 720,
      },
    ],
  },
]
