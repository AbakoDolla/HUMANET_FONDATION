export interface TeamMember {
  id: string
  name: string
  role: string
  image: string
  width: number
  height: number
  project?: string
  projectId?: string
}

export const team: TeamMember[] = [
  {
    id: 'mashussi-kouo-cham-africus',
    name: 'Mashussi Kouo Cham Africus',
    role: 'Fondateur de HUMANET FOUNDATION et de son programme de développement, le PDHF.',
    image: '/assets/team/mashussi-kouo-cham-africus.jpg',
    width: 1200,
    height: 1200,
    project: 'SUN-Pi',
    projectId: 'sun-pi',
  },
  {
    id: 'tsafack-yves-jordan',
    name: 'Tsafack Yves Jordan',
    role: 'Cofondateur de HUMANET FOUNDATION et responsable du projet Tension Energy.',
    image: '/assets/team/tsafack-yves-jordan.jpg',
    width: 756,
    height: 1008,
    project: 'Tension Energy',
    projectId: 'tension-energy',
  },
  {
    id: 'evans-abah',
    name: 'Evans Abah',
    role: 'CTO — Directeur technique de HUMANET FOUNDATION.',
    image: '/assets/team/evans-abah.jpg',
    width: 904,
    height: 1206,
  },
]
