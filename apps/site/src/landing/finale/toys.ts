export type Toy = {
  readonly picture: string
  readonly width: number
  readonly ratio: number
  readonly axis: number
  readonly radius: number
  readonly arm: number
}

export const toys: readonly Toy[] = [
  { picture: "burger", width: 0.25, ratio: 0.778, axis: 0, radius: 0.36, arm: 0.12 },
  { picture: "bottle", width: 0.115, ratio: 2.774, axis: 90, radius: 0.47, arm: 0.9 },
  { picture: "shoe", width: 0.26, ratio: 0.954, axis: 42, radius: 0.24, arm: 0.36 },
  { picture: "orange", width: 0.16, ratio: 1, axis: 0, radius: 0.49, arm: 0.02 },
  { picture: "flask", width: 0.095, ratio: 3.08, axis: 90, radius: 0.48, arm: 1.04 },
  { picture: "heel", width: 0.23, ratio: 0.782, axis: 24, radius: 0.27, arm: 0.24 },
  { picture: "mango", width: 0.13, ratio: 2.128, axis: 90, radius: 0.43, arm: 0.6 },
  { picture: "lime", width: 0.1, ratio: 1.025, axis: 0, radius: 0.49, arm: 0.02 },
  { picture: "cream", width: 0.23, ratio: 0.8675, axis: 0, radius: 0.38, arm: 0.08 },
  { picture: "passion", width: 0.1, ratio: 0.876, axis: 0, radius: 0.44, arm: 0.04 },
  { picture: "half", width: 0.13, ratio: 0.869, axis: 0, radius: 0.43, arm: 0.05 },
  { picture: "glasses", width: 0.27, ratio: 0.35, axis: 0, radius: 0.165, arm: 0.33 },
  { picture: "orange", width: 0.11, ratio: 1, axis: 0, radius: 0.49, arm: 0.02 },
  { picture: "bottle", width: 0.1, ratio: 2.774, axis: 90, radius: 0.47, arm: 0.9 },
  { picture: "lime", width: 0.12, ratio: 1.025, axis: 0, radius: 0.49, arm: 0.02 },
]

export const toysOnPhone = 12
