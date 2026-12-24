type Model = string | null

export type CostScale = { readonly top: number; readonly ticks: readonly number[] }

const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
const smallestStep = 10_000_000

export function costScale(most: number): CostScale {
  const wanted = Math.max(smallestStep, most / 3)
  const size = 10 ** Math.floor(Math.log10(wanted))
  const step = Math.round((steps.find((each) => each * size >= wanted) ?? 10) * size)
  return { top: step * 3, ticks: [3, 2, 1, 0].map((at) => at * step) }
}

const families = [
  { name: "sonnet", color: "var(--primary-strong)" },
  { name: "opus", color: "var(--claude)" },
  { name: "haiku", color: "var(--navy)" },
] as const
const otherColor = "var(--faint)"
const strengths = [1, 0.5, 0.25]

export type ModelFill = { readonly backgroundColor: string; readonly opacity: number }

const version = new Intl.Collator("en", { numeric: true })

export function modelColors(models: readonly Model[]): ReadonlyMap<Model, ModelFill> {
  const colors = new Map<Model, ModelFill>()
  const newestFirst = [...models].sort((a, b) => version.compare(b ?? "", a ?? ""))
  const seen = new Map<string, number>()
  for (const model of newestFirst) {
    const family = families.find((each) => model?.includes(each.name))
    const color = family?.color ?? otherColor
    const older = seen.get(color) ?? 0
    seen.set(color, older + 1)
    colors.set(model, { backgroundColor: color, opacity: strengths[Math.min(older, strengths.length - 1)] ?? 1 })
  }
  return colors
}

export function labelledDays(count: number, narrow = false): (at: number) => boolean {
  const every = count <= 7 ? 1 : count <= 30 ? 5 : 15
  const step = narrow && count > 7 ? every * 2 : every
  return (at) => (count - 1 - at) % step === 0
}
