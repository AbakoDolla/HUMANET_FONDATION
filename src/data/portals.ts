import {
  Activity,
  Award,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Coins,
  Eye,
  Feather,
  FileText,
  FolderKanban,
  GitFork,
  Globe2,
  GraduationCap,
  Hammer,
  HandHeart,
  HeartHandshake,
  HelpCircle,
  Landmark,
  LayoutDashboard,
  Layers,
  Library,
  LineChart,
  Map,
  MessageSquare,
  Network,
  PenLine,
  Route,
  Scale,
  ScrollText,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export type PortalSlug = 'lifebank' | 'copro-hi' | 'aw-plus' | 'sci-di' | 'idr' | 'frt' | 'h-trade' | 'save'
export type PortalAccessKey = 'save' | 'sci-di' | 'copro-ai' | null

export type PortalSection = {
  id: string
  label: string
  icon: LucideIcon
  description: string
}

export type PortalConfig = {
  slug: PortalSlug
  name: string
  fullName: string
  tagline: string
  mission: string
  theme: string
  logo: string
  icon?: string
  entitySlug: string
  accessKey: PortalAccessKey
  accessNote: string
  sections: PortalSection[]
}

export const portals: PortalConfig[] = [
  {
    slug: 'lifebank',
    name: 'LifeBank',
    fullName: 'Portail d’affiliation et de suivi du réseau',
    tagline: 'Do it and you will see',
    mission: 'Affiliation, inscription, gestion du compte et suivi du réseau pour les niveaux 1 à 3.',
    theme: 'lifebank',
    logo: '/assets/logos/lifebank.png',
    entitySlug: 'lifebank',
    accessKey: null,
    accessNote: 'Portail ouvert à tout membre disposant d’un compte vérifié.',
    sections: [
      { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard, description: 'Vue d’ensemble de votre identité, de votre statut et de votre réseau.' },
      { id: 'identite', label: 'Mon identité HUMANET', icon: UserRound, description: 'Votre profil, votre matricule et vos coordonnées.' },
      { id: 'kyc', label: 'Inscription & KYC', icon: ShieldCheck, description: 'État réel de votre dossier d’inscription et de vérification.' },
      { id: 'reseau', label: 'Mon réseau', icon: Network, description: 'Votre code de parrainage et votre réseau sur neuf générations.' },
      { id: 'genealogie', label: 'Généalogie', icon: GitFork, description: 'Votre arbre de parrainage et votre branche descendante.' },
      { id: 'grades', label: 'Grades & ambassadeurs', icon: Award, description: 'Votre grade réel et les conditions de progression.' },
      { id: 'mindcoin', label: 'MindCoin / iC', icon: Coins, description: 'Vos gains MindCoin (iC), leur évolution dans le temps et le décaissement.' },
      { id: 'remuneration', label: 'Plan de rémunération', icon: ScrollText, description: 'Les six niveaux, les vingt paliers et les conditions officielles du PDHF.' },
      { id: 'chemin', label: 'Chemin de travail', icon: Route, description: 'Rôles, responsabilités et chaîne de transmission au sein du PDHF.' },
      { id: 'transactions', label: 'Transactions & justificatifs', icon: Wallet, description: 'Historique des opérations enregistrées et justificatifs.' },
      { id: 'notifications', label: 'Notifications', icon: Bell, description: 'Annonces officielles publiées par la fondation.' },
      { id: 'documents', label: 'Documents', icon: FileText, description: 'Documents disponibles dans votre espace.' },
      { id: 'assistance', label: 'Assistance', icon: HelpCircle, description: 'Questions fréquentes et aide sur votre espace membre.' },
      { id: 'parametres', label: 'Paramètres', icon: Settings, description: 'Sécurité du compte et documents légaux.' },
    ],
  },
  {
    slug: 'copro-hi',
    name: 'COPRO-HI',
    fullName: 'Consciousness Programming',
    tagline: 'Shape Your Reality',
    mission: 'Développement du potentiel humain, programmes de réflexion et suivi des projets d’entreprise.',
    theme: 'copro-hi',
    logo: '/assets/logos/copro-ai.png',
    entitySlug: 'copro-ai',
    accessKey: 'copro-ai',
    accessNote: 'Accès attribué par un responsable de la fondation.',
    sections: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, description: 'Vue d’ensemble des programmes et des projets.' },
      { id: 'reality-studio', label: 'Reality Studio', icon: BookOpen, description: 'Parcours, modules et ressources de formation.' },
      { id: 'projets', label: 'Mes quatre projets', icon: FolderKanban, description: 'Enregistrez et suivez vos projets avec leur plan de travail.' },
      { id: 'progression', label: 'Analyse de progression', icon: Activity, description: 'Métriques objectives calculées à partir de vos données réelles.' },
      { id: 'plan', label: 'Plan PDHF', icon: ScrollText, description: 'Rémunération, rôles et conditions de la division CDHF.' },
      { id: 'ressources', label: 'Ressources', icon: Layers, description: 'Ressources publiées pour cet espace.' },
      { id: 'documents', label: 'Documents', icon: FileText, description: 'Annonces et communications officielles.' },
      { id: 'parametres', label: 'Paramètres', icon: Settings, description: 'Sécurité du compte et documents légaux.' },
    ],
  },
  {
    slug: 'aw-plus',
    name: 'AW+',
    fullName: 'Architecture World +',
    tagline: 'Architecture, habitat et territoires durables',
    mission: 'Architecture, conception de logements, aménagement, infrastructures et développement territorial durable.',
    theme: 'aw-plus',
    logo: '/assets/logos/aw-plus.png',
    entitySlug: 'aw-plus',
    accessKey: null,
    accessNote: 'Espace membre de consultation et de dépôt de demandes. Le catalogue public et les chantiers sont administrés par AW+.',
    sections: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, description: 'Vue d’ensemble de vos demandes et de l’activité AW+.' },
      { id: 'catalogue', label: 'Catalogue habitat', icon: Building2, description: 'Projets habitat publiés par AW+.' },
      { id: 'projets', label: 'Mes demandes', icon: PenLine, description: 'Déposer et suivre une demande de conception architecturale ou territoriale.' },
      { id: 'urbanisme', label: 'Urbanisme & infrastructures', icon: Map, description: 'Opérations territoriales publiées.' },
      { id: 'chantiers', label: 'Suivi des chantiers', icon: Hammer, description: 'Chantiers, jalons et rapports de terrain.' },
      { id: 'reseau', label: 'Réseau AW+', icon: Network, description: 'Rôles et participation dans les projets.' },
      { id: 'plan', label: 'Plan PDHF', icon: ScrollText, description: 'Rémunération, rôles et conditions de la division CDHF.' },
      { id: 'documents', label: 'Documents', icon: FileText, description: 'Annonces et communications officielles.' },
      { id: 'parametres', label: 'Paramètres', icon: Settings, description: 'Sécurité du compte et documents légaux.' },
    ],
  },
  {
    slug: 'sci-di',
    name: 'SCI-DI',
    fullName: 'Sciences Dimensionnelles',
    tagline: 'Laboratoire, recherche et documentation',
    mission: 'Recherche scientifique, physique appliquée, innovation technologique, publications et simulation.',
    theme: 'sci-di',
    logo: '/assets/logos/sci-di.png',
    entitySlug: 'sci-di',
    accessKey: 'sci-di',
    accessNote: 'Accès attribué par un responsable de la fondation.',
    sections: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, description: 'Vue d’ensemble du laboratoire et de vos travaux.' },
      { id: 'laboratoire', label: 'Laboratoire de recherche', icon: BookOpen, description: 'Cours, ressources et exercices d’application.' },
      { id: 'publications', label: 'Publications & revues', icon: Library, description: 'Ressources publiées par l’équipe SCI-DI.' },
      { id: 'donnees', label: 'Base dimensionnelle', icon: Layers, description: 'Bibliothèque scientifique et documents.' },
      { id: 'validation', label: 'Validation réseau', icon: ShieldCheck, description: 'Critères de validation et pièces justificatives.' },
      { id: 'plan', label: 'Plan PDHF', icon: ScrollText, description: 'Rémunération, rôles et conditions de la division CDHF.' },
      { id: 'documents', label: 'Documents', icon: FileText, description: 'Annonces et communications officielles.' },
      { id: 'parametres', label: 'Paramètres', icon: Settings, description: 'Sécurité du compte et documents légaux.' },
    ],
  },
  {
    slug: 'idr',
    name: 'IDR',
    fullName: 'Institut de Développement Révolutionnaire',
    tagline: 'Bibliothèque, écriture et pensée',
    mission: 'Académie de pensée, rédaction de manifestes, chartes éthiques, doctrine, essais et réflexions sociétales.',
    theme: 'idr',
    logo: '/assets/logos/idr.png',
    entitySlug: 'idr',
    accessKey: null,
    accessNote: 'Espace membre de l’Institut : atelier d’écriture et académie de la pensée.',
    sections: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, description: 'Vue d’ensemble de vos travaux et de l’Institut.' },
      { id: 'bibliotheque', label: 'Bibliothèque', icon: Library, description: 'Textes fondateurs, manifestes et chartes publiés.' },
      { id: 'atelier', label: 'Atelier d’écriture', icon: Feather, description: 'Rédigez vos travaux, enregistrez des brouillons et soumettez-les.' },
      { id: 'soumissions', label: 'Mes soumissions', icon: Send, description: 'Suivez l’état de vos travaux soumis.' },
      { id: 'academie', label: 'Académie de la pensée', icon: GraduationCap, description: 'Parcours de formation : cours, leçons et quiz.' },
      { id: 'progression', label: 'Progression réseau', icon: Route, description: 'Parrainage et critères de progression.' },
      { id: 'documents', label: 'Documents', icon: FileText, description: 'Annonces et communications officielles.' },
      { id: 'parametres', label: 'Paramètres', icon: Settings, description: 'Sécurité du compte et documents légaux.' },
    ],
  },
  {
    slug: 'frt',
    name: 'FRT',
    fullName: 'Fraternité',
    tagline: 'Éthique, médiation et solidarité',
    mission: 'Arbitrage, justice communautaire, éthique, entraide et progression de fraternité.',
    theme: 'frt',
    logo: '/assets/logos/frt.png',
    entitySlug: 'frt',
    accessKey: null,
    accessNote: 'Espace membre FRT. Les dossiers déposés restent strictement privés.',
    sections: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, description: 'Statut du membre, dossiers et initiatives.' },
      { id: 'conseil', label: 'Conseil & éthique', icon: Scale, description: 'Charte de justice, principes et procédures.' },
      { id: 'dossiers', label: 'Dossiers & médiation', icon: MessageSquare, description: 'Déposer un dossier et suivre son traitement.' },
      { id: 'reseau', label: 'Réseau des Frères', icon: Users, description: 'Parrainage et progression de fraternité.' },
      { id: 'paliers', label: 'Paliers FRT', icon: Landmark, description: 'Paliers FRT 1 à FRT 4 et conditions.' },
      { id: 'solidarite', label: 'Fonds de solidarité', icon: HandHeart, description: 'Initiatives, contributions confirmées et rapports.' },
      { id: 'passerelle', label: 'Passerelle H-TRADE', icon: HeartHandshake, description: 'Prérequis et état des validations.' },
      { id: 'documents', label: 'Documents', icon: FileText, description: 'Annonces et communications officielles.' },
      { id: 'parametres', label: 'Paramètres', icon: Settings, description: 'Sécurité du compte et documents légaux.' },
    ],
  },
  {
    slug: 'h-trade',
    name: 'H-TRADE',
    fullName: 'Stock & Equity Branch',
    tagline: 'You Just Have to Believe',
    mission: 'Formation et activités liées aux marchés financiers et au trading d’indices synthétiques, selon les services réellement autorisés.',
    theme: 'h-trade',
    logo: '/assets/logos/h-trade.svg',
    icon: '/assets/logos/h-trade-icon.svg',
    entitySlug: 'h-trade',
    accessKey: null,
    accessNote: 'Espace membre de formation. Graphiques et cours réels fournis par TradingView. Aucun portefeuille et aucune opération financière ne sont connectés.',
    sections: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, description: 'État du compte, accès et activité de formation.' },
      { id: 'trader', label: 'Tableau trader', icon: LineChart, description: 'Activité réelle du réseau : membres, générations H1G à H9G et filleuls.' },
      { id: 'mindcoin', label: 'MindCoin / iC', icon: Coins, description: 'Vos gains MindCoin (iC), leur évolution dans le temps et le décaissement.' },
      { id: 'plan', label: 'Plan PDHF', icon: ScrollText, description: 'Rémunération H-TRADE, paliers FRT et conditions officielles.' },
      { id: 'terminal', label: 'Terminal boursier', icon: LineChart, description: 'Graphiques réels, cours et listes de suivi (source TradingView).' },
      { id: 'marches', label: 'Marchés', icon: Globe2, description: 'Marchés et instruments disponibles.' },
      { id: 'surveillance', label: 'Liste de surveillance', icon: Eye, description: 'Instruments suivis.' },
      { id: 'academie', label: 'Académie CDHF', icon: GraduationCap, description: 'Parcours pédagogique structuré en 14 étapes.' },
      { id: 'portefeuille', label: 'Portefeuille Equity', icon: Briefcase, description: 'Portefeuille, positions et commissions.' },
      { id: 'historique', label: 'Historique des opérations', icon: ScrollText, description: 'Opérations financières enregistrées.' },
      { id: 'documents', label: 'Documents', icon: FileText, description: 'Annonces et communications officielles.' },
      { id: 'support', label: 'Support', icon: HelpCircle, description: 'Aide et questions fréquentes.' },
    ],
  },
  {
    slug: 'save',
    name: 'SAVE',
    fullName: 'Secret Analytical Vision of the Environment',
    tagline: 'Formation continue et encadrement par des experts',
    mission: 'Portail transversal de formation continue : trading, art oratoire, intelligence artificielle, gestion d’entreprise et développement personnel.',
    theme: 'save',
    logo: '/assets/logos/save.png',
    entitySlug: 'save',
    accessKey: 'save',
    accessNote: 'Accès attribué par un responsable de la fondation.',
    sections: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, description: 'Vue d’ensemble de votre parcours de formation.' },
      { id: 'catalogue', label: 'Catalogue des formations', icon: BookOpen, description: 'Catalogue, lecteur de cours, progression et quiz.' },
      { id: 'domaines', label: 'Domaines de formation', icon: Sparkles, description: 'Les cinq domaines de formation SAVE.' },
      { id: 'plan', label: 'Plan PDHF', icon: ScrollText, description: 'Rémunération et conditions des ambassadeurs SAVE.' },
      { id: 'certifications', label: 'Mes certifications', icon: Award, description: 'Certificats réellement obtenus après réussite du quiz.' },
      { id: 'documents', label: 'Documents', icon: FileText, description: 'Annonces et communications officielles.' },
      { id: 'support', label: 'Support', icon: HelpCircle, description: 'Aide et questions fréquentes.' },
      { id: 'parametres', label: 'Paramètres', icon: Settings, description: 'Sécurité du compte et documents légaux.' },
    ],
  },
]

export const portalSlugs = portals.map((portal) => portal.slug)

export function isPortalSlug(value: string): value is PortalSlug {
  return portals.some((portal) => portal.slug === value)
}

export function getPortal(slug: PortalSlug): PortalConfig {
  const portal = portals.find((item) => item.slug === slug)
  if (!portal) throw new Error(`Portail inconnu : ${slug}`)
  return portal
}
