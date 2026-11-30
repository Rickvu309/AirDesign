export const ramps = ["sequential", "diverging"] as const
export type Ramp = (typeof ramps)[number]

export const rampSteps = [1, 2, 3, 4, 5] as const
export type RampStep = (typeof rampSteps)[number]

export const strongSteps: Readonly<Record<Ramp, readonly RampStep[]>> = { sequential: [4, 5], diverging: [1, 5] }

export type RampFill = `${Ramp} ${RampStep}`

export const rampFill = (ramp: Ramp, step: RampStep): RampFill => `${ramp} ${String(step) as `${RampStep}`}`

export const rampFills: readonly RampFill[] = ramps.flatMap((ramp) => rampSteps.map((step) => rampFill(ramp, step)))

const strong: ReadonlySet<string> = new Set(
  ramps.flatMap((ramp) => strongSteps[ramp].map((step) => rampFill(ramp, step))),
)

export const isStrong = (fill: RampFill): boolean => strong.has(fill)

export const fillSettings = <const P extends string>(part: P) =>
  Object.fromEntries(rampFills.map((fill) => [fill, `{part.${part}.${fill.replace(" ", ".")}}`])) as Readonly<
    Record<RampFill, `{part.${P}.${string}}`>
  >
