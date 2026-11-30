export const ramps = ["sequential", "diverging"] as const
export type Ramp = (typeof ramps)[number]

export const rampSteps = [1, 2, 3, 4, 5] as const
export type RampStep = (typeof rampSteps)[number]

export const strongSteps: Readonly<Record<Ramp, readonly RampStep[]>> = { sequential: [4, 5], diverging: [1, 5] }
