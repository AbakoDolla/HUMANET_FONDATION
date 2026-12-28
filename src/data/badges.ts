import {
  Award,
  BookOpen,
  Briefcase,
  Crown,
  FileText,
  Flag,
  FlaskConical,
  FolderKanban,
  GraduationCap,
  Share2,
  UserRound,
  UsersRound,
} from 'lucide-react'

export const gradeLabels = {
  candidat: 'Candidat',
  participant: 'Participant PDHF',
  membre: 'Membre',
  ambassadeur: 'Ambassadeur',
} as const

export const badgeCatalog = [
  {
    id: 'bienvenue',
    label: 'Bienvenue',
    description: 'Compte créé et adresse électronique confirmée.',
    icon: UserRound,
  },
  {
    id: 'candidature',
    label: 'Candidat',
    description: 'Candidature au PDHF déposée.',
    icon: FileText,
  },
  {
    id: 'admis',
    label: 'Admis PDHF',
    description: 'Candidature acceptée au programme.',
    icon: GraduationCap,
  },
  {
    id: 'parrain',
    label: 'Parrain',
    description: 'Au moins un filleul dans le réseau.',
    icon: Share2,
  },
  {
    id: 'batisseur',
    label: 'Bâtisseur',
    description: 'Trois membres ou plus dans le réseau.',
    icon: UsersRound,
  },
  {
    id: 'formateur',
    label: 'Formateur SAVE',
    description: 'Accès à l’espace de formation SAVE.',
    icon: BookOpen,
  },
  {
    id: 'scientifique',
    label: 'Scientifique SCI-DI',
    description: 'Accès à l’espace SCI-DI.',
    icon: FlaskConical,
  },
  {
    id: 'entrepreneur',
    label: 'Entrepreneur',
    description: 'Accès à l’espace projets COPRO-HI.',
    icon: Briefcase,
  },
  {
    id: 'projet',
    label: 'Porteur de projet',
    description: 'Au moins un projet enregistré.',
    icon: FolderKanban,
  },
  {
    id: 'parcours',
    label: 'En parcours',
    description: 'Première étape du PDHF validée.',
    icon: Flag,
  },
  {
    id: 'mentor',
    label: 'Mentor',
    description: 'Au moins quatre étapes du PDHF validées.',
    icon: Award,
  },
  {
    id: 'expert',
    label: 'Expert',
    description: 'Au moins huit étapes du PDHF validées.',
    icon: Crown,
  },
] as const
