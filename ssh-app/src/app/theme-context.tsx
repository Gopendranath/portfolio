import type { ReactElement, ReactNode } from 'react'
import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { DEFAULT_THEME_ID, THEME_IDS, type Theme, type ThemeId, themes } from './theme.ts'

interface ThemeContextValue {
  readonly theme: Theme
  readonly themeId: ThemeId
  readonly setTheme: (themeId: ThemeId) => void
  readonly cycleTheme: (direction?: 1 | -1) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({
  children,
  initialTheme = DEFAULT_THEME_ID,
}: {
  readonly children: ReactNode
  readonly initialTheme?: ThemeId
}): ReactElement {
  const [themeId, setThemeId] = useState<ThemeId>(initialTheme)

  const cycleTheme = useCallback((direction: 1 | -1 = 1) => {
    setThemeId((current) => {
      const index = THEME_IDS.indexOf(current)
      return THEME_IDS[(index + direction + THEME_IDS.length) % THEME_IDS.length] ?? 'terminal'
    })
  }, [])

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: themes[themeId],
      themeId,
      setTheme: setThemeId,
      cycleTheme,
    }),
    [cycleTheme, themeId],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext)
  if (!value) {
    throw new Error('useTheme must be used inside ThemeProvider')
  }
  return value
}
