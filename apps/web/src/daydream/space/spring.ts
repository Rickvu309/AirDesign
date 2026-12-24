export type Spring = { value: number; speed: number }

type Pull = { readonly stiffness: number; readonly damping: number }

export const still = (value = 0): Spring => ({ value, speed: 0 })

const longestStep = 1 / 120

export function pull(
  spring: Spring,
  target: number,
  { stiffness, damping }: Pull,
  seconds: number,
  rest: number,
): boolean {
  if (Math.abs(spring.value - target) + Math.abs(spring.speed) <= rest) {
    spring.value = target
    spring.speed = 0
    return false
  }
  for (let left = seconds; left > 0; left -= longestStep) {
    const step = Math.min(left, longestStep)
    spring.speed += (-stiffness * (spring.value - target) - damping * spring.speed) * step
    spring.value += spring.speed * step
  }
  return true
}
