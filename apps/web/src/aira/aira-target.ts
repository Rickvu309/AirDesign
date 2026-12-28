import { fieldsOf } from "@/lib/fields-of"

export type AiraMoment = { readonly second: number; readonly beat: number }

export type AiraTarget = {
  readonly label: string
  readonly slides: readonly string[]
  readonly layers: readonly string[]
  readonly moment?: AiraMoment | undefined
}

export type AiraRequest = { readonly text: string; readonly target?: AiraTarget | undefined }

export function targetKey(target: AiraTarget): string {
  return JSON.stringify([...target.slides].sort()) + JSON.stringify([...target.layers].sort())
}

function readMoment(raw: unknown): AiraMoment | undefined {
  const { second, beat } = fieldsOf(raw) ?? {}
  return typeof second === "number" && typeof beat === "number" ? { second, beat } : undefined
}

export function readAiraTarget(raw: unknown): AiraTarget | undefined {
  const target = fieldsOf(raw)
  if (typeof target?.label !== "string") return undefined
  const { slides, layers } = target
  if (!Array.isArray(slides) || slides.length === 0 || !slides.every((id) => typeof id === "string")) return undefined
  if (!Array.isArray(layers) || !layers.every((id) => typeof id === "string")) return undefined
  const moment = readMoment(target.moment)
  return { label: target.label, slides, layers, ...(moment === undefined ? {} : { moment }) }
}
