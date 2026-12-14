/**
 * Bilingual / trilingual UI plumbing.
 *
 * Two tracks share ONE database and ONE set of exercises:
 *   /ru/...  -> Russian above, Chinese below
 *   /en/...  -> English above, Chinese below
 *
 * The track is derived from the first path segment, so the existing absolute
 * links (`/student`, `/teacher`) automatically become `/en/student`,
 * `/en/teacher` thanks to React Router's `basename`.
 */
import { createContext, useContext } from 'react'
import EN from './en.js'

export const DEFAULT_LOCALE = 'ru'

/** @param {string} pathname window.location.pathname */
export function detectRoute(pathname = '') {
  const first = String(pathname).split('/').filter(Boolean)[0]
  if (first === 'en') return { locale: 'en', basename: '/en' }
  if (first === 'ru') return { locale: 'ru', basename: '/ru' }
  // Legacy links without a prefix stay Russian.
  return { locale: DEFAULT_LOCALE, basename: '/' }
}

export const LocaleContext = createContext(DEFAULT_LOCALE)

export function LocaleProvider({ locale = DEFAULT_LOCALE, children }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
}

export function useLocale() {
  return useContext(LocaleContext)
}

/**
 * Translate a Russian UI string into English.
 * `explicit` wins (for strings with interpolation); otherwise the dictionary is
 * consulted; otherwise the Russian text is returned unchanged.
 */
export function translate(ru, locale, explicit) {
  if (locale !== 'en') return ru
  if (explicit) return explicit
  return EN[ru] ?? ru
}

/** Convenience hook: `const t = useT()` then `t('Войти')`. */
export function useT() {
  const locale = useLocale()
  return (ru, explicit) => translate(ru, locale, explicit)
}

/**
 * Pick a value from a localized object ({ ru, en, zh }) for the current track.
 * Plain strings are returned unchanged, so old content keeps working.
 */
export function localizedField(value, locale = 'ru') {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  return value[locale] ?? value.ru ?? value.en ?? value.zh ?? ''
}

/** Same picker for content loaded from the database (e.g. title_ru / title_en). */
export function localizedRow(row, base, locale = 'ru') {
  if (!row) return ''
  // Russian track keeps using the primary column (title_ru), English uses title_en.
  if (locale === 'en') return row[`${base}_en`] ?? row[`${base}_ru`] ?? row[base] ?? ''
  return row[`${base}_ru`] ?? row[`${base}_en`] ?? row[base] ?? ''
}

/** Pick a value per track: pick({ ru: '...', en: '...' }). */
export function usePick() {
  const locale = useLocale()
  return (values) => (locale === 'en' ? (values.en ?? values.ru) : values.ru)
}

/** Full URL for a track entry point, e.g. entryUrl('login', 'en'). */
export function entryUrl(path, locale) {
  const prefix = locale === 'en' ? '/en' : '/ru'
  return `${prefix}${path.startsWith('/') ? path : `/${path}`}`
}
