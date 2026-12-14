export type Side = "left" | "right"

const numbered = /^\s*(?:step\s+)?(\d{1,2})(?=[\s.):]|$)/i

export function stepsOf(labels: readonly string[]): readonly (number | undefined)[] {
  const steps = labels.map((label) => {
    const found = numbered.exec(label)
    return found ? Number(found[1]) : undefined
  })
  const given = steps.filter((step) => step !== undefined).toSorted((a, b) => a - b)
  const run = given.length >= 2 && given[0]! <= 1 && given.every((step, at) => step === given[0]! + at)
  return run ? steps : labels.map(() => undefined)
}

export function stepSplits(
  sides: readonly Side[],
  steps: readonly (number | undefined)[],
): readonly (readonly Side[])[] {
  const order = steps.flatMap((step, at) => (step === undefined ? [] : [at])).toSorted((a, b) => steps[a]! - steps[b]!)
  if (order.length < 2) return []
  return order
    .map((_, k) =>
      sides.map((side, at) => {
        const rank = order.indexOf(at)
        return rank < 0 ? side : rank < k ? "left" : "right"
      }),
    )
    .concat([sides.map((side, at) => (steps[at] === undefined ? side : "left"))])
}

export function stepOrder(byHeight: readonly number[], steps: readonly (number | undefined)[]) {
  const slots = byHeight.flatMap((at, k) => (steps[at] === undefined ? [] : [k]))
  const ranked = slots.map((k) => byHeight[k]!).toSorted((a, b) => steps[a]! - steps[b]!)
  const order = [...byHeight]
  slots.forEach((k, n) => (order[k] = ranked[n]!))
  return order
}

export const plainStep = (label: string) => label.replace(/^(\s*\d+)\.(?= )/, "$1\\.")

export const stepLabels = (labels: readonly string[]) => ({ steps: stepsOf(labels), texts: labels.map(plainStep) })
