import { BlockPropertyError } from "./property-error.js"
import { leafFault, pathWords } from "./sent-paths.js"

function mostItems(list: readonly unknown[], accepts: (value: unknown) => boolean): number | undefined {
  let held = list.length
  let over = list.length
  while (held > 0 && !accepts(list.slice(0, held))) {
    over = held
    held = Math.floor(held / 2)
  }
  if (held === 0) return undefined
  while (over - held > 1) {
    const middle = Math.floor((held + over) / 2)
    if (accepts(list.slice(0, middle))) held = middle
    else over = middle
  }
  const shifted = [list.slice(1, held + 1), [...list.slice(0, held - 1), list[held]]]
  return held > 1 && shifted.every((window) => accepts(window)) ? held : undefined
}

export function refusedValue(
  name: string,
  key: string,
  property: {
    readonly type: string
    readonly accepts: (value: unknown) => boolean
    readonly fault?: (value: unknown) => { readonly path: string; readonly words: string } | undefined
  },
  value: unknown,
): BlockPropertyError {
  const leaf = property.fault?.(value)
  if (leaf !== undefined) {
    const at = `${key}.${leaf.path}`
    return new BlockPropertyError(at, `${name}: ${leaf.words.startsWith("has ") ? key : at} ${leaf.words}`)
  }
  const fault = leafFault(value, [key], (fixed) => property.accepts(fixed))
  if (fault !== undefined) return new BlockPropertyError(pathWords(fault.path), `${name}: ${fault.words}`)
  const count = Array.isArray(value) ? value.length : 0
  const most =
    Array.isArray(value) && !/\d/u.test(property.type)
      ? mostItems(value, (fixed) => property.accepts(fixed))
      : undefined
  return most === undefined
    ? new BlockPropertyError(key, `${name}: ${key} must be ${property.type}`)
    : new BlockPropertyError(
        key,
        `${name}: ${key} has ${count.toLocaleString("en-US")} items, and it holds at most ${most.toLocaleString("en-US")}. ${key} must be ${property.type}`,
      )
}
