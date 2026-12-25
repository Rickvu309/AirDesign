import { clamp, easeInOut } from "../motion/curves"

const goSeconds = 0.7
const pressSeconds = { from: 0.68, to: 0.86 }
const changeSeconds = 0.76
const leaveSeconds = 1.15
const backSeconds = 0.8
const tripSeconds = leaveSeconds + backSeconds

export type Trip = { readonly seconds: number; readonly changed: boolean; readonly again: boolean }

export const newTrip: Trip = { seconds: 0, changed: false, again: false }

export function travel(trip: Trip, seconds: number): { trip: Trip | undefined; changesNow: boolean } {
  const reached = trip.seconds + seconds
  const changesNow = !trip.changed && reached > changeSeconds
  if (reached > tripSeconds) return { trip: trip.again ? newTrip : undefined, changesNow }
  return { trip: { ...trip, seconds: reached, changed: trip.changed || changesNow }, changesNow }
}

export function shareThere({ seconds }: Trip): number {
  if (seconds < goSeconds) return easeInOut(seconds / goSeconds)
  return seconds < leaveSeconds ? 1 : 1 - easeInOut(clamp((seconds - leaveSeconds) / backSeconds))
}

export const pressing = ({ seconds }: Trip) => seconds > pressSeconds.from && seconds < pressSeconds.to
