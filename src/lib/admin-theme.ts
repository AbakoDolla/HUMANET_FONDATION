export type AdminTheme = 'dark' | 'light'

const STORAGE_KEY = 'humanet-admin-theme'

export function readAdminTheme(): AdminTheme {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function applyAdminTheme(theme: AdminTheme) {
  document.documentElement.dataset.adminTheme = theme
  try {
    window.localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Le thème reste actif pour la session en cours.
  }
}

export function initAdminTheme() {
  applyAdminTheme(readAdminTheme())
}
