import type { AxisPlace, Scale } from "../model/layout.js"
import type { Draw } from "./placeholder-words.js"

export type Axes = { readonly x?: Rescale; readonly y?: Rescale }
export type Rescale = { readonly from: Linear; readonly to: Linear }
export type Linear = { readonly min: number; readonly max: number }

const decimalsOf = (value: number): number => {
  const written = String(value)
  const dot = written.indexOf(".")
  return written.includes("e") || dot < 0 ? 0 : Math.min(6, written.length - dot - 1)
}

function sameDigits(value: number, draw: Draw): number {
  if (value === 0) return 0
  const decimals = decimalsOf(value)
  const whole = String(Math.trunc(Math.abs(value))).length
  const digits = Array.from({ length: whole + decimals }, (_, at) =>
    String(at === 0 && whole > 1 ? 1 + Math.floor(draw() * 9) : Math.floor(draw() * 10)),
  ).join("")
  const made = Number(`${digits.slice(0, whole)}${decimals > 0 ? `.${digits.slice(whole)}` : ""}`)
  return Math.sign(value) * made
}

export function rescaleOf(scale: Scale, draw: Draw): Rescale | undefined {
  if (scale.kind !== "linear") return undefined
  const [low, high] = [sameDigits(scale.min, draw), sameDigits(scale.max, draw)].sort((left, right) => left - right)
  const to = { min: low!, max: high! > low! ? high! : low! + Math.max(1, Math.abs(low!)) }
  return { from: scale, to }
}

function placedOn(rescale: Rescale | undefined, value: number, draw: Draw): number {
  if (rescale === undefined || value === 0) return value
  if (value === rescale.from.min) return rescale.to.min
  if (value === rescale.from.max) return rescale.to.max
  const step = 10 ** decimalsOf(value)
  return Math.round((rescale.to.min + draw() * (rescale.to.max - rescale.to.min)) * step) / step
}

export function axisPlace(
  place: AxisPlace | undefined,
  rescale: Rescale | undefined,
  draw: Draw,
): AxisPlace | undefined {
  if (typeof place === "number") return placedOn(rescale, place, draw)
  if (Array.isArray(place)) {
    const [from, to] = [placedOn(rescale, place[0]!, draw), placedOn(rescale, place[1]!, draw)]
    return [Math.min(from, to), Math.max(from, to)]
  }
  return place
}

const pathToken = /[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g
const pairCommands = new Set("MmLlTtCcSsQq")
const yAt = (command: string, index: number): boolean => {
  if (pairCommands.has(command)) return index % 2 === 1
  if (command === "V" || command === "v") return true
  if (command === "A" || command === "a") return index % 7 === 6
  return false
}

export function dataPath(d: string, draw: Draw): string {
  const tokens = d.match(pathToken) ?? []
  const numbers = tokens.filter((token) => !/^[A-Za-z]$/.test(token)).map(Number)
  if (numbers.length === 0 || numbers.some((value) => value < 0 || value > 1)) return d
  let command = ""
  let index = 0
  const marked = tokens.map((token) => {
    if (/^[A-Za-z]$/.test(token)) {
      command = token
      index = 0
      return { token, y: false }
    }
    const y = yAt(command, index)
    index += 1
    return { token, y }
  })
  return marked
    .map(({ token, y }) => {
      if (!y || Number(token) === 0 || Number(token) === 1) return token
      return String(Math.round(draw() * 10_000) / 10_000)
    })
    .join(" ")
}
