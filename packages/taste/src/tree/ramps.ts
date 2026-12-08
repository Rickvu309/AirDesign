import { counts } from "./block-props.js"

export const ramps = ["sequential", "diverging"] as const
export type Ramp = (typeof ramps)[number]

const step = counts({ first: 1, second: 2, third: 3, fourth: 4, fifth: 5 })
export const rampSteps = [step.first, step.second, step.third, step.fourth, step.fifth] as const
export type RampStep = (typeof rampSteps)[number]

export const strongSteps: Readonly<Record<Ramp, readonly RampStep[]>> = {
  sequential: [step.fourth, step.fifth],
  diverging: [step.first, step.fifth],
}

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
