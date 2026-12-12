export const THEME_IDS = ['default', 'terminal', 'paper', 'amber', 'mono'] as const

export type ThemeId = (typeof THEME_IDS)[number]

export interface Theme {
  readonly canvas: string | undefined
  readonly surface: string | undefined
  readonly elevated: string | undefined
  readonly ink: string | undefined
  readonly muted: string | undefined
  readonly line: string | undefined
  readonly accent: string | undefined
  readonly accentInk: string | undefined
}

export const themes: Record<ThemeId, Theme> = {
  default: {
    canvas: undefined,
    surface: undefined,
    elevated: undefined,
    ink: undefined,
    muted: 'gray',
    line: 'gray',
    accent: 'green',
    accentInk: undefined,
  },
  terminal: {
    canvas: '#08090a',
    surface: '#0e1012',
    elevated: '#14171a',
    ink: '#f2f4f3',
    muted: '#8a9290',
    line: '#262b2e',
    accent: '#c7f464',
    accentInk: '#0a0b0a',
  },
  paper: {
    canvas: '#f4f0e6',
    surface: '#fbf8f0',
    elevated: '#ffffff',
    ink: '#1c1a16',
    muted: '#6d675c',
    line: '#d5cebe',
    accent: '#1f6f43',
    accentInk: '#ffffff',
  },
  amber: {
    canvas: '#120d08',
    surface: '#1a120a',
    elevated: '#24180d',
    ink: '#f7e8cd',
    muted: '#b09a78',
    line: '#3d2c1a',
    accent: '#ffb000',
    accentInk: '#1a1200',
  },
  mono: {
    canvas: '#0b0c0d',
    surface: '#121416',
    elevated: '#181b1e',
    ink: '#e8e8e8',
    muted: '#8d949a',
    line: '#262b30',
    accent: '#b8c4cc',
    accentInk: '#0b0c0d',
  },
}

export const themeList: ReadonlyArray<{
  readonly id: ThemeId
  readonly label: string
  readonly description: string
}> = [
  {
    id: 'default',
    label: 'Default',
    description: "Inherits your terminal's own colors and background.",
  },
  {
    id: 'terminal',
    label: 'Terminal',
    description: 'The dark palette with the green accent.',
  },
  {
    id: 'paper',
    label: 'Paper',
    description: 'Warm light canvas with ink text and a deep green accent.',
  },
  {
    id: 'amber',
    label: 'Amber',
    description: 'Night-terminal warmth with an amber accent.',
  },
  {
    id: 'mono',
    label: 'Mono',
    description: 'Neutral gray palette with no color accent.',
  },
]

export const DEFAULT_THEME_ID: ThemeId = 'default'

export const glyphs = {
  bullet: '•',
  arrow: '→',
  divider: '─',
  active: '▸',
} as const

export const MIN_COLUMNS = 70
export const MIN_ROWS = 20
