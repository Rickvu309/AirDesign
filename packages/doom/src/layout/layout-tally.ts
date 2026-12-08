export type Tally = { work: number; readonly limit: number }

const stopped = Symbol("stopped")

export function spend(tally: Tally, units: number): void {
  tally.work += units
  if (tally.work > tally.limit) throw stopped
}

export const wasStopped = (error: unknown): boolean => error === stopped
