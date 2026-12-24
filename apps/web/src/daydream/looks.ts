export type LookName = "navy" | "pink" | "swiss" | "sun" | "blue" | "paper" | "sky" | "mint"

export type Look = {
  readonly name: LookName
  readonly font: string
  readonly weight: number
  readonly italic: boolean
  readonly tracking: number
  readonly leading: number
  readonly accent: "color" | "ink" | "white"
}

export const sans = '"Inter Variable", "Inter Fallback", system-ui, sans-serif'
export const serif = '"Daydream Serif", Georgia, serif'
const plainSerif = 'Georgia, "Times New Roman", serif'
const mono = 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace'

const bold = { font: sans, weight: 700, italic: false, tracking: -0.05, leading: 0.98, accent: "color" } as const
const book = { font: serif, weight: 400, tracking: -0.02, leading: 0.96, accent: "color" } as const

export const looks: { readonly [Name in LookName]: Look } = {
  navy: { ...bold, name: "navy", tracking: -0.045, leading: 1.02 },
  pink: { ...book, name: "pink", italic: true },
  swiss: { ...bold, name: "swiss" },
  sun: { ...bold, name: "sun", tracking: -0.055, leading: 0.96, accent: "ink" },
  blue: { ...bold, name: "blue", font: mono, weight: 600, leading: 1.08, accent: "white" },
  paper: { ...book, name: "paper", italic: false },
  sky: { ...bold, name: "sky", accent: "white" },
  mint: { ...bold, name: "mint" },
}

export const lookOrder: readonly LookName[] = ["navy", "pink", "swiss", "sun", "blue", "paper", "sky", "mint"]

export const tone = {
  paper: "var(--look-paper)",
  ink: "var(--look-ink)",
  quiet: "var(--look-quiet)",
  accent: "var(--look-accent)",
  onAccent: "var(--look-on-accent)",
  second: "var(--look-second)",
  faint: "var(--look-faint)",
  panel: "var(--look-panel)",
  onPanel: "var(--look-on-panel)",
} as const

const beyondSerif = /[^\t\n -\u024f\u2000-\u206f\u20ac]/

const joined = /\p{Script=Arabic}/u

export const lookFor = (look: Look, text: string): Look => ({
  ...look,
  font: look.font === serif && beyondSerif.test(text) ? plainSerif : look.font,
  tracking: joined.test(text) ? 0 : look.tracking,
})

export const figureFont = (look: Look): string => (look.font === serif ? sans : look.font)

export const loudInk = (look: Look): string => (look.accent === "white" ? tone.ink : tone.accent)

export const accentIsInk = (look: Look): boolean => look.accent === "ink" || look.name === "blue"
