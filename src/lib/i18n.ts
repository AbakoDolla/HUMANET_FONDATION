import { useSyncExternalStore } from 'react'

import { englishTranslations } from '@/lib/translations-en'

export type Locale = 'fr' | 'en'

const manualOverrides: Record<string, string> = {
  'Accueil': 'Home',
  'Projets': 'Projects',
  'Partenaires': 'Partners',
  'Actualités': 'News',
  'Contact': 'Contact',
  'Candidatures': 'Applications',
  'Rapports': 'Reports',
  'Toutes les entités': 'All entities',
  'IL VOUS': 'JUST',
  'SUFFIT D’Y': 'BELIEVE',
  'CROIRE.': 'IT.',
  'Le programme PDHF': 'The PDHF program',
  'Ravi de vous revoir.': 'Nice to see you again.',
  'Se connecter': 'Log in',
  'Espace membre': 'Member area',
  'Retour au site public': 'Back to the public site',
  'Espace réservé. Aucun lien public ne mène à cette page.': 'Private area. No public link leads to this page.',
  'CTO — Directeur technique de HUMANET FOUNDATION.': 'CTO — Chief Technology Officer of HUMANET FOUNDATION.',
  'Niveau SAVE': 'SAVE level',
  'Architecture du programme': 'Program architecture',
  'Paliers ambassadeurs': 'Ambassador tiers',
  'La SAVE : Paliers ambassadeurs': 'SAVE: Ambassador tiers',
  'LifeBank : Assistants & Secrétariat': 'LifeBank: Assistants & Secretariat',
  'LifeBank : Direction & Principal': 'LifeBank: Direction & Principal',
  'Pôles CDHF : Formation & Stratégie': 'CDHF hubs: Training & Strategy',
  'Rôles et responsabilités — détail du document': 'Roles and responsibilities — document details',
  'Document détaillé': 'Detailed document',
  'Circuit des paiements': 'Payment circuit',
  'Taux du débit MindCoin': 'MindCoin debit rates',
  'Chaîne de transmission': 'Transmission chain',
  'Points clés de gouvernance': 'Key governance points',
  'Calendrier des paiements FRT': 'FRT payment calendar',
  'Conditions de progression': 'Progression conditions',
  'Conditions de passage': 'Passage conditions',
  'Vue d’ensemble': 'Overview',
  'Entité': 'Entity',
  'Bénéficiaires': 'Beneficiaries',
  'Fréquence': 'Frequency',
  'Flux MindCoin': 'MindCoin flow',
  'Votre niveau SAVE et son évolution': 'Your SAVE level and its progression',
  'Niveau SAVE calculé sur votre arbre réel': 'SAVE level calculated on your real tree',
  'Niveau SAVE actuel': 'Current SAVE level',
  'Grade de l’espace membre': 'Member area grade',
  'Niveaux actifs': 'Active levels',
}

const dictionary: Record<string, string> = { ...englishTranslations, ...manualOverrides }

const STORAGE_KEY = 'humanet-locale'
const ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt'] as const
const SKIP_SELECTOR = 'script,style,noscript,textarea,code,pre,[data-no-translate],.tradingview-widget-container'

function readLocale(): Locale {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'fr'
  } catch {
    return 'fr'
  }
}

let locale: Locale = typeof window === 'undefined' ? 'fr' : readLocale()
const subscribers = new Set<() => void>()
let observer: MutationObserver | null = null
const textOriginals = new Map<Text, { fr: string; en: string }>()
const attributeOriginals = new Map<Element, Map<string, { fr: string; en: string }>>()
let titleOriginal: string | null = null

function normalize(value: string) {
  return value.replace(/\s+/g, ' ').trim()
}

function patternTranslate(core: string): string | undefined {
  let match: RegExpExecArray | null
  if ((match = /^Bonjour, (.+)$/.exec(core))) return `Hello, ${match[1]}`
  if ((match = /^Bienvenue dans votre espace membre HUMANET FOUNDATION · (.+)$/.exec(core))) return `Welcome to your HUMANET FOUNDATION member area · ${match[1]}`
  if ((match = /^(\d+) suspendu$/.exec(core))) return `${match[1]} suspended`
  if ((match = /^(\d+(?:,\d+)? %) des inscrits$/.exec(core))) return `${match[1]} of members`
  if ((match = /^(\d+) étapes? PDHF validées?$/.exec(core))) return `${match[1]} PDHF stage(s) validated`
  if ((match = /^(\d+) dossiers? au total$/.exec(core))) return `${match[1]} application(s) in total`
  if ((match = /^Niveau (\d+)$/.exec(core))) return `Level ${match[1]}`
  if ((match = /^Niveau (\d+) · Racine de la branche$/.exec(core))) return `Level ${match[1]} · Branch root`
  if ((match = /^Profondeur (\d+)$/.exec(core))) return `Depth ${match[1]}`
  if ((match = /^Page (\d+) \/ (\d+)$/.exec(core))) return `Page ${match[1]} / ${match[2]}`
  if ((match = /^(\d+) membres?$/.exec(core))) return `${match[1]} ${core.endsWith('s') ? 'members' : 'member'}`
  if ((match = /^(\d+) filleuls?$/.exec(core))) return `${match[1]} ${core.endsWith('s') ? 'referrals' : 'referral'}`
  if ((match = /^(\d+) parrain(?:s)?$/.exec(core))) return `${match[1]} ${core.endsWith('s') ? 'sponsors' : 'sponsor'}`
  if ((match = /^(\d+) niveau(?:x)?$/.exec(core))) return `${match[1]} ${core.endsWith('x') ? 'levels' : 'level'}`
  if ((match = /^Niveau (\d+) (.*)$/.exec(core))) {
    const rest = dictionary[match[2]] ?? match[2]
    return `Level ${match[1]} ${rest}`
  }
  if ((match = /^Envoyé le (.+)$/.exec(core))) return `Sent on ${match[1]}`
  if ((match = /^Inscrit le (.+)$/.exec(core))) return `Joined on ${match[1]}`
  if ((match = /^Délivré le (.+)$/.exec(core))) return `Issued on ${match[1]}`
  if ((match = /^Expire le (.+)$/.exec(core))) return `Expires on ${match[1]}`
  if ((match = /^Suspendu depuis le (.+)$/.exec(core))) return `Suspended since ${match[1]}`
  if ((match = /^Rapport généré le (.+)$/.exec(core))) return `Report generated on ${match[1]}`
  if ((match = /^(\d+) apprenant\(s\) en cours$/.exec(core))) return `${match[1]} learner(s) in progress`
  return undefined
}

function translateValue(raw: string): string | null {
  if (!raw.trim()) return null
  const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw)
  if (!match) return null
  const [, lead, body, trail] = match
  const key = normalize(body)
  if (!key) return null
  const translated = dictionary[key] ?? patternTranslate(key)
  if (!translated || translated === key) return null
  return `${lead}${translated}${trail}`
}

function skipNode(node: Node): boolean {
  const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
  if (!element) return false
  return element.closest(SKIP_SELECTOR) !== null
}

function applyTextNode(node: Text) {
  const current = node.nodeValue
  if (current === null || !current.trim()) return
  if (locale === 'en') {
    if (skipNode(node)) return
    const record = textOriginals.get(node)
    if (record && current === record.en) return
    const translated = translateValue(current)
    if (translated === null || translated === current) {
      if (record) textOriginals.delete(node)
      return
    }
    node.nodeValue = translated
    textOriginals.set(node, { fr: current, en: translated })
    return
  }
  const record = textOriginals.get(node)
  if (record) {
    if (current === record.en) node.nodeValue = record.fr
    textOriginals.delete(node)
  }
}

function applyAttribute(element: Element, name: string) {
  if (!ATTRIBUTES.includes(name as (typeof ATTRIBUTES)[number])) return
  if (skipNode(element)) return
  const current = element.getAttribute(name)
  let records = attributeOriginals.get(element)
  if (locale === 'en') {
    if (current === null || !current.trim()) return
    const record = records?.get(name)
    if (record && current === record.en) return
    const translated = translateValue(current)
    if (translated === null || translated === current) {
      if (record && records) records.delete(name)
      return
    }
    element.setAttribute(name, translated)
    if (!records) {
      records = new Map()
      attributeOriginals.set(element, records)
    }
    records.set(name, { fr: current, en: translated })
    return
  }
  const record = records?.get(name)
  if (record) {
    if (current === record.en) element.setAttribute(name, record.fr)
    records?.delete(name)
  }
}

function applyElement(element: Element) {
  for (const name of ATTRIBUTES) {
    if (element.hasAttribute(name)) applyAttribute(element, name)
  }
}

function applyTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    applyTextNode(root as Text)
    return
  }
  if (root.nodeType === Node.ELEMENT_NODE) {
    applyElement(root as Element)
    if (skipNode(root)) return
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
  let node = walker.nextNode()
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) applyTextNode(node as Text)
    else applyElement(node as Element)
    node = walker.nextNode()
  }
}

function applyTitle() {
  const current = document.title
  if (locale === 'en') {
    if (titleOriginal === null || current !== titleOriginal) titleOriginal = current
    const translated = translateValue(current)
    if (translated && translated !== current) document.title = translated
    return
  }
  if (titleOriginal !== null) {
    document.title = titleOriginal
    titleOriginal = null
  }
}

function restoreTexts() {
  for (const [node, record] of textOriginals) {
    if (node.isConnected && node.nodeValue === record.en) node.nodeValue = record.fr
  }
  textOriginals.clear()
  for (const [element, records] of attributeOriginals) {
    if (!element.isConnected) continue
    for (const [name, record] of records) {
      if (element.getAttribute(name) === record.en) element.setAttribute(name, record.fr)
    }
  }
  attributeOriginals.clear()
  applyTitle()
}

function startObserver() {
  if (observer || typeof MutationObserver === 'undefined') return
  observer = new MutationObserver((mutations) => {
    if (locale !== 'en') return
    for (const mutation of mutations) {
      if (mutation.type === 'childList') {
        for (const added of mutation.addedNodes) {
          if (added.nodeType === Node.TEXT_NODE || added.nodeType === Node.ELEMENT_NODE) applyTree(added)
        }
      } else if (mutation.type === 'characterData') {
        if (mutation.target.nodeType === Node.TEXT_NODE) applyTextNode(mutation.target as Text)
      } else if (mutation.type === 'attributes' && mutation.target.nodeType === Node.ELEMENT_NODE) {
        applyAttribute(mutation.target as Element, mutation.attributeName ?? '')
      }
    }
  })
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...ATTRIBUTES],
  })
}

function stopObserver() {
  observer?.disconnect()
  observer = null
}

export function getLocale(): Locale {
  return locale
}

export function subscribeLocale(listener: () => void) {
  subscribers.add(listener)
  return () => { subscribers.delete(listener) }
}

export function useLocale(): Locale {
  return useSyncExternalStore(subscribeLocale, getLocale, () => 'fr' as Locale)
}

export function setLocale(next: Locale) {
  if (next === locale) return
  locale = next
  try {
    window.localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // Le choix reste actif pour la session en cours.
  }
  document.documentElement.lang = next
  if (next === 'en') {
    applyTitle()
    if (document.body) applyTree(document.body)
    startObserver()
  } else {
    stopObserver()
    restoreTexts()
  }
  subscribers.forEach((listener) => listener())
}

export function initI18n() {
  document.documentElement.lang = locale
  if (locale === 'en') {
    applyTitle()
    if (document.body) applyTree(document.body)
    startObserver()
  }
}
